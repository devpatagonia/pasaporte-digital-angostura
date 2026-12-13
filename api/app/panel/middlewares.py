"""Middlewares ASGI del panel /admin (solo se aplican a la aplicacion montada en /admin).

Orden (de afuera hacia adentro): CabecerasPanel -> ErroresPanel -> ProtocoloDesdeProxy ->
OrigenPanel -> SinErrorEnConsulta -> SQLAdmin.

- CabecerasPanel: CSP estricta, Cache-Control: no-store, Referrer-Policy: same-origin,
  Permissions-Policy (como /e), nosniff y DENY en TODA respuesta del panel (tambien en los errores).
- ErroresPanel (H4): una excepcion no controlada se convierte en una pagina 500 en espanol; se
  registra solo el tipo de error y la ruta (nunca el mensaje, que podria traer parametros SQL o el
  correo), y NO se relanza (asi tampoco la registra Uvicorn con su traza).
- ProtocoloDesdeProxy (P10): X-Forwarded-Proto se acepta SOLO si la conexion viene de Caddy, es
  decir, si la IP del cliente TCP es una de las que el DNS interno de Docker da para el servicio
  PROXY_CONFIABLE («caddy»). Cualquier otro cliente (el puerto 127.0.0.1:8000, otro contenedor, una
  prueba) no puede cambiar el esquema. No se usa FORWARDED_ALLOW_IPS='*'.
- OrigenPanel (H1): en todo metodo distinto de GET, HEAD y OPTIONS exige Origin igual a
  ORIGEN_PANEL (https://<DIRECCION_SITIO>; «null» nunca vale) y, si viene, Sec-Fetch-Site =
  same-origin. Si no, 403 en espanol. Es la defensa contra CSRF del panel (sin tokens).
- SinErrorEnConsulta: quita el parametro «error» de la consulta. La lista de SQLAdmin mostraria su
  texto como aviso de error del panel («/admin/usuarios/list?error=...»): un enlace armado por un
  tercero podria poner cualquier mensaje con la apariencia del panel. Su unico uso legitimo en
  SQLAdmin era la ruta de borrar, que el panel no ofrece. La plantilla base, ademas, no muestra un
  error cuyo texto venga de la URL.
"""

import logging
import socket
from collections.abc import Callable, Iterable
from urllib.parse import parse_qsl, urlencode

import anyio.to_thread
from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import RedirectResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.errores import solicitud_para_registro

registro = logging.getLogger("pasaporte.panel")

CSP_PANEL = (
    "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; "
    "img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; "
    "frame-ancestors 'none'"
)
PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
CABECERAS_PANEL = {
    "content-security-policy": CSP_PANEL,
    "cache-control": "no-store",
    "referrer-policy": "same-origin",
    "permissions-policy": PERMISSIONS_POLICY,
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
}
METODOS_SEGUROS = frozenset({"GET", "HEAD", "OPTIONS"})


def _pagina(titulo: str, mensaje: str) -> bytes:
    """Pagina minima sin estilos en linea ni scripts (cumple la CSP del panel)."""
    return (
        '<!doctype html><html lang="es"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        f"<title>{titulo} · Panel</title></head><body><main><h1>{titulo}</h1>"
        f'<p>{mensaje}</p><p><a href="/admin/">Volver al panel</a></p></main></body></html>'
    ).encode()


PAGINA_403 = _pagina(
    "Solicitud rechazada",
    "La solicitud no vino de una página del panel. Vuelva a abrir el panel y repita la acción.",
)
PAGINA_500 = _pagina(
    "Error interno",
    "No se pudo completar la acción por un error interno. Intente de nuevo en unos minutos.",
)


async def _responder(send: Send, estado: int, cuerpo: bytes) -> None:
    await send(
        {
            "type": "http.response.start",
            "status": estado,
            "headers": [
                (b"content-type", b"text/html; charset=utf-8"),
                (b"content-length", str(len(cuerpo)).encode()),
            ],
        }
    )
    await send({"type": "http.response.body", "body": cuerpo})


class CabecerasPanel:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def con_cabeceras(mensaje: Message) -> None:
            if mensaje["type"] == "http.response.start":
                cabeceras = MutableHeaders(scope=mensaje)
                for nombre, valor in CABECERAS_PANEL.items():
                    cabeceras[nombre] = valor
            await send(mensaje)

        await self.app(scope, receive, con_cabeceras)


class ErroresPanel:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        iniciada = False

        async def vigilar(mensaje: Message) -> None:
            nonlocal iniciada
            if mensaje["type"] == "http.response.start":
                iniciada = True
            await send(mensaje)

        try:
            await self.app(scope, receive, vigilar)
        except Exception as error:  # se convierte en 500 sin traza ni relanzar
            # El mensaje de la excepción podría traer parámetros SQL o datos tecleados.
            registro.error(
                "Error no controlado en el panel (%s): %s",
                solicitud_para_registro(scope),
                type(error).__name__,
            )
            if not iniciada:
                await _responder(send, 500, PAGINA_500)


Resolutor = Callable[[str], Iterable[str]]


def resolver_nombre(nombre: str) -> set[str]:
    try:
        return {str(info[4][0]) for info in socket.getaddrinfo(nombre, None)}
    except OSError:
        return set()


class ProtocoloDesdeProxy:
    """Aplica X-Forwarded-Proto solo a peticiones que llegan desde la IP de Caddy.

    La IP se consulta en cada peticion del panel que trae la cabecera (DNS interno de Docker, en un
    hilo): sin cache, sigue valiendo si Caddy se recrea con otra IP. El panel tiene poco trafico.
    """

    def __init__(self, app: ASGIApp, nombre_proxy: str, resolutor: Resolutor | None = None) -> None:
        self.app = app
        self.nombre_proxy = nombre_proxy
        self.resolutor = resolutor

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            proto = Headers(scope=scope).get("x-forwarded-proto")
            cliente = scope.get("client")
            if proto in ("https", "http") and cliente:
                resolutor = self.resolutor or resolver_nombre
                ips = await anyio.to_thread.run_sync(resolutor, self.nombre_proxy)
                if cliente[0] in set(ips):
                    scope = {**scope, "scheme": proto}
        await self.app(scope, receive, send)


class OrigenPanel:
    def __init__(self, app: ASGIApp, origen: str) -> None:
        self.app = app
        self.origen = origen

    def _permitido(self, cabeceras: Headers) -> bool:
        origen = cabeceras.get("origin")
        if origen is None or origen == "null" or origen != self.origen:
            return False
        sitio = cabeceras.get("sec-fetch-site")
        return sitio is None or sitio == "same-origin"

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        # Expo Go sincroniza por el túnel HTTP de desarrollo. El navegador necesita el
        # origen HTTPS configurado antes del ingreso y para reutilizar la cookie Secure.
        if (
            scope["type"] == "http"
            and scope["method"] in {"GET", "HEAD"}
            and scope["scheme"] == "http"
            and scope["path"] == "/admin/"
            and Headers(scope=scope).get("host", "").endswith(":8000")
        ):
            respuesta = RedirectResponse(f"{self.origen}/admin/", status_code=302)
            await respuesta(scope, receive, send)
            return
        if (
            scope["type"] == "http"
            and scope["method"] not in METODOS_SEGUROS
            and not self._permitido(Headers(scope=scope))
        ):
            await _responder(send, 403, PAGINA_403)
            return
        await self.app(scope, receive, send)


PARAMETROS_DESCARTADOS = frozenset({"error"})


def sin_parametros_descartados(consulta: bytes) -> bytes:
    """La consulta sin los parametros descartados; si no hay ninguno, la deja intacta.

    Se interpreta igual que Starlette (latin-1 y parse_qsl con valores vacios), asi que lo que la
    vista lee de request.query_params es exactamente lo que queda aqui.
    """
    pares = parse_qsl(consulta.decode("latin-1"), keep_blank_values=True)
    conservados = [(clave, valor) for clave, valor in pares if clave not in PARAMETROS_DESCARTADOS]
    if len(conservados) == len(pares):
        return consulta
    return urlencode(conservados).encode("latin-1")


class SinErrorEnConsulta:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http" and scope.get("query_string"):
            limpia = sin_parametros_descartados(scope["query_string"])
            if limpia != scope["query_string"]:
                scope = {**scope, "query_string": limpia}
        await self.app(scope, receive, send)
