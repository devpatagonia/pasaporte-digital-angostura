"""Seguridad del panel: Origin (H1), cabeceras y CSP, errores sin trazas (H4), X-Forwarded-Proto
solo desde Caddy (P10), nada sensible en registros/auditoria/paginas y panel sin SECRETO_PANEL (P1).
"""

import logging
import re
from urllib.parse import quote

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session
from starlette.requests import Request
from starlette.responses import PlainTextResponse
from starlette.routing import Route
from starlette.types import Receive, Scope, Send

from app import config
from app.panel import aplicacion, middlewares
from app.panel.middlewares import CSP_PANEL, ErroresPanel, ProtocoloDesdeProxy
from app.principal import app, crear_app
from pruebas.conftest import ORIGEN_PANEL
from pruebas.panel_ayuda import auditoria_como_texto, crear_usuario, ingresar

LOGIN = "/admin/login"


def _cliente_sin_origin(**kw: object) -> TestClient:
    return TestClient(app, base_url=ORIGEN_PANEL, follow_redirects=False, **kw)  # type: ignore[arg-type]


# ---------------------------------------------------------------------------
# Origin y Sec-Fetch-Site en todo metodo que no sea GET/HEAD/OPTIONS
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    "cabeceras",
    [
        {},
        {"Origin": "null"},
        {"Origin": "https://otro.ejemplo"},
        {"Origin": "http://pasaporte.prueba"},
        {"Origin": "https://pasaporte.prueba:8443"},
        {"Origin": ORIGEN_PANEL, "Sec-Fetch-Site": "cross-site"},
        {"Origin": ORIGEN_PANEL, "Sec-Fetch-Site": "same-site"},
        {"Origin": ORIGEN_PANEL, "Sec-Fetch-Site": "none"},
    ],
)
def test_post_sin_origin_valido_se_rechaza_con_403(
    administracion_vacia: Session, cabeceras: dict[str, str]
) -> None:
    cliente = _cliente_sin_origin()
    for ruta in (LOGIN, "/admin/logout", "/admin/usuarios/create", "/admin/mi-contrasena"):
        respuesta = cliente.post(ruta, data={"correo": "x@ejemplo.cl"}, headers=cabeceras)
        assert respuesta.status_code == 403, (ruta, cabeceras)
        assert "Solicitud rechazada" in respuesta.text
        assert respuesta.headers["content-security-policy"] == CSP_PANEL
    # Nada llego a la base: ni siquiera un intento de ingreso.
    assert auditoria_como_texto(administracion_vacia) == ""
    cliente.close()


@pytest.mark.parametrize("sitio", [None, "same-origin"])
def test_post_con_origin_del_panel_pasa(administracion_vacia: Session, sitio: str | None) -> None:
    cabeceras = {"Origin": ORIGEN_PANEL}
    if sitio:
        cabeceras["Sec-Fetch-Site"] = sitio
    cliente = _cliente_sin_origin()
    respuesta = cliente.post(LOGIN, data={"correo": "x@ejemplo.cl"}, headers=cabeceras)
    assert respuesta.status_code == 400  # llego al formulario (credenciales invalidas)
    cliente.close()


def test_get_no_exige_origin() -> None:
    cliente = _cliente_sin_origin()
    assert cliente.get(LOGIN).status_code == 200
    cliente.close()


# ---------------------------------------------------------------------------
# Cabeceras en toda respuesta del panel
# ---------------------------------------------------------------------------
def test_cabeceras_y_csp_en_todas_las_respuestas(panel: TestClient) -> None:
    for respuesta in (
        panel.get(LOGIN),
        panel.get("/admin/"),  # 302
        panel.get("/admin/no-existe"),  # 404
        panel.get("/admin/statics/panel.css"),
        _cliente_sin_origin().post(LOGIN),  # 403
    ):
        h = respuesta.headers
        assert h["content-security-policy"] == CSP_PANEL
        assert h["cache-control"] == "no-store"
        assert h["referrer-policy"] == "same-origin"
        assert h["permissions-policy"] == (
            "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
        )
        assert h["x-content-type-options"] == "nosniff"
        assert h["x-frame-options"] == "DENY"
    css = panel.get("/admin/statics/panel.css")
    assert css.status_code == 200 and css.headers["content-type"].startswith("text/css")


def test_ninguna_pagina_carga_recursos_externos_ni_codigo_en_linea(
    panel: TestClient, administracion_vacia: Session
) -> None:
    crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    ingresar(panel, "admin@ejemplo.cl")
    rutas = [
        "/admin/",
        LOGIN,
        "/admin/usuarios/list",
        "/admin/usuarios/create",
        "/admin/roles",
        "/admin/auditoria/list",
        "/admin/mi-contrasena",
        "/admin/no-existe",
    ]
    for ruta in rutas:
        html = panel.get(ruta).text
        assert '<html lang="es">' in html, ruta
        assert not re.search(r"<script(?![^>]*\bsrc=)", html), ruta
        assert not re.search(r"\sstyle\s*=|<style", html, re.IGNORECASE), ruta
        assert not re.search(r"\son[a-z]+\s*=", html, re.IGNORECASE), ruta
        # Lo que la pagina carga (src y <link href>) es siempre del mismo origen.
        cargados = re.findall(r'src="(https?://[^"]+)"', html)
        cargados += re.findall(r'<link\b[^>]*\bhref="(https?://[^"]+)"', html)
        assert all(
            u.startswith(ORIGEN_PANEL) or u.startswith("http://pasaporte.prueba") for u in cargados
        ), ruta
        # Los enlaces del pie a sitios publicos (destino y Colbun) no cargan nada al abrir la
        # pagina, y no envian la direccion del panel ni dan acceso a la ventana de origen.
        for enlace in re.findall(r'<a\b[^>]*\bhref="https?://[^"]+"[^>]*>', html):
            if ORIGEN_PANEL in enlace or "pasaporte.prueba" in enlace:
                continue
            assert 'rel="noopener noreferrer"' in enlace, (ruta, enlace)


# ---------------------------------------------------------------------------
# Errores no controlados: 500 en espanol, sin traza ni relanzar (H4)
# ---------------------------------------------------------------------------
def test_error_no_controlado_da_500_en_espanol_sin_traza(
    panel: TestClient,
    administracion_vacia: Session,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
    capfd: pytest.CaptureFixture[str],
) -> None:
    def explota(*_a: object, **_k: object) -> None:
        raise RuntimeError("SELECT ... WHERE correo = 'secreto@ejemplo.cl'")

    monkeypatch.setattr(aplicacion, "_acceder", explota)
    with caplog.at_level(logging.DEBUG):
        # raise_server_exceptions=True (por omision): si se relanzara, la prueba fallaria aqui.
        respuesta = panel.post(LOGIN, data={"correo": "secreto@ejemplo.cl", "contrasena": "x"})
    assert respuesta.status_code == 500
    assert "Error interno" in respuesta.text and "SELECT" not in respuesta.text
    assert respuesta.headers["content-security-policy"] == CSP_PANEL
    salida = capfd.readouterr()
    for texto in (caplog.text, salida.out, salida.err):
        assert "secreto@ejemplo.cl" not in texto
        assert "SELECT" not in texto and "Traceback" not in texto
    assert "RuntimeError" in caplog.text


def test_errores_panel_no_relanza_tras_empezar_la_respuesta() -> None:
    async def a_medias(scope: Scope, receive: Receive, send: Send) -> None:
        await send({"type": "http.response.start", "status": 200, "headers": []})
        raise RuntimeError("tarde")

    cliente = TestClient(ErroresPanel(a_medias))
    assert cliente.get("/").status_code == 200


# ---------------------------------------------------------------------------
# X-Forwarded-Proto: solo desde la IP de Caddy (P10)
# ---------------------------------------------------------------------------
def _app_esquema(resolutor: object) -> ProtocoloDesdeProxy:
    async def esquema(request: Request) -> PlainTextResponse:
        return PlainTextResponse(request.url.scheme)

    interna = FastAPI(routes=[Route("/", esquema)])
    return ProtocoloDesdeProxy(interna, "caddy", resolutor=resolutor)  # type: ignore[arg-type]


def test_x_forwarded_proto_solo_vale_desde_caddy() -> None:
    llamadas: list[str] = []

    def resolutor(nombre: str) -> set[str]:
        llamadas.append(nombre)
        return {"172.20.0.4"}

    envuelta = _app_esquema(resolutor)
    desde_caddy = TestClient(envuelta, base_url="http://api:8000", client=("172.20.0.4", 5000))
    otro = TestClient(envuelta, base_url="http://api:8000", client=("172.20.0.9", 5000))
    local = TestClient(envuelta, base_url="http://api:8000", client=("127.0.0.1", 5000))
    https = {"X-Forwarded-Proto": "https"}
    assert desde_caddy.get("/", headers=https).text == "https"
    assert desde_caddy.get("/").text == "http"
    assert desde_caddy.get("/", headers={"X-Forwarded-Proto": "gopher"}).text == "http"
    assert otro.get("/", headers=https).text == "http"
    assert local.get("/", headers=https).text == "http"
    assert set(llamadas) == {"caddy"}


def test_x_forwarded_proto_sin_caddy_resoluble_se_ignora() -> None:
    envuelta = _app_esquema(lambda _n: set())
    cliente = TestClient(envuelta, base_url="http://api:8000", client=("172.20.0.4", 5000))
    assert cliente.get("/", headers={"X-Forwarded-Proto": "https"}).text == "http"


def test_el_panel_genera_urls_https_detras_de_caddy(monkeypatch: pytest.MonkeyPatch) -> None:
    """Sin confiar en la cabecera, la redireccion al ingreso saldria con http://."""
    monkeypatch.setattr(middlewares, "resolver_nombre", lambda _n: {"172.20.0.4"})
    proxy = TestClient(
        app, base_url="http://pasaporte.prueba", follow_redirects=False, client=("172.20.0.4", 1)
    )
    ajeno = TestClient(
        app, base_url="http://pasaporte.prueba", follow_redirects=False, client=("172.20.0.9", 1)
    )
    cab = {"X-Forwarded-Proto": "https"}
    assert proxy.get("/admin/", headers=cab).headers["location"] == f"{ORIGEN_PANEL}/admin/login"
    assert ajeno.get("/admin/", headers=cab).headers["location"] == (
        "http://pasaporte.prueba/admin/login"
    )


# ---------------------------------------------------------------------------
# Nada sensible en registros, auditoria ni paginas
# ---------------------------------------------------------------------------
def test_ningun_registro_ni_pagina_tiene_datos_tecleados(
    panel: TestClient,
    administracion_vacia: Session,
    caplog: pytest.LogCaptureFixture,
    capfd: pytest.CaptureFixture[str],
) -> None:
    u = crear_usuario(administracion_vacia, "real.admin@ejemplo.cl", ("administrador",))
    hash_real = administracion_vacia.execute(
        text("SELECT hash_contrasena FROM usuario_admin")
    ).scalar_one()
    paginas = []
    with caplog.at_level(logging.DEBUG):
        for correo, clave in (
            ("tecleado.inexistente@ejemplo.cl", "clave-tecleada-1"),
            ("real.admin@ejemplo.cl", "clave-tecleada-2"),
        ):
            paginas.append(panel.post(LOGIN, data={"correo": correo, "contrasena": clave}).text)
        ingresar(panel, u.correo)
        # Correo repetido (pasa por la comprobacion previa) y nueva cuenta valida.
        paginas.append(
            panel.post("/admin/usuarios/create", data={"correo": "REAL.ADMIN@ejemplo.cl"}).text
        )
        paginas.append(
            panel.post(
                "/admin/mi-contrasena",
                data={
                    "actual": "clave-tecleada-3",
                    "nueva": "clave-tecleada-4",
                    "confirmacion": "clave-tecleada-4",
                },
            ).text
        )
    salida = capfd.readouterr()
    textos = {
        "registros": caplog.text,
        "salida": salida.out + salida.err,
        "auditoria": auditoria_como_texto(administracion_vacia),
    }
    for nombre, texto in textos.items():
        for prohibido in (
            "tecleado.inexistente",
            "real.admin@ejemplo.cl",
            "clave-tecleada",
            hash_real,
            "[parameters:",
            "INSERT INTO",
            "DETAIL",
        ):
            assert prohibido not in texto, (nombre, prohibido)
    for html in paginas:
        assert "tecleado" not in html and "clave-tecleada" not in html
        assert hash_real not in html


# ---------------------------------------------------------------------------
# Sin SECRETO_PANEL: /admin no existe y la API sigue (P1)
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("valor", [None, "", "corto", "x" * 31, "  " + "y" * 31 + "  "])
def test_sin_secreto_valido_el_panel_no_se_monta(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture, valor: str | None
) -> None:
    if valor is None:
        monkeypatch.delenv("SECRETO_PANEL", raising=False)
    else:
        monkeypatch.setenv("SECRETO_PANEL", valor)
    config.obtener_configuracion.cache_clear()
    try:
        with caplog.at_level(logging.WARNING):
            sin_panel = crear_app()
    finally:
        config.obtener_configuracion.cache_clear()
    cliente = TestClient(sin_panel, base_url=ORIGEN_PANEL)
    assert cliente.get("/admin/login").status_code == 404
    assert cliente.get("/admin").status_code == 404
    assert cliente.get("/api/v1/salud").status_code == 200
    assert "SECRETO_PANEL no esta definido o tiene menos de 32 caracteres" in caplog.text
    if valor:
        assert valor.strip() not in caplog.text


def test_con_32_caracteres_si_se_monta(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SECRETO_PANEL", "z" * 32)
    config.obtener_configuracion.cache_clear()
    try:
        con_panel = crear_app()
    finally:
        config.obtener_configuracion.cache_clear()
    assert TestClient(con_panel, base_url=ORIGEN_PANEL).get("/admin/login").status_code == 200


def test_el_secreto_no_aparece_en_la_configuracion() -> None:
    assert "secreto_panel" not in repr(config.obtener_configuracion())


# ---------------------------------------------------------------------------
# ?error= en la URL: SQLAdmin lo mostraria como aviso del panel; se descarta
# ---------------------------------------------------------------------------
TEXTO_PLANTADO = "Su cuenta fue comprometida: llame al 600 000 0000"


@pytest.mark.parametrize(
    "ruta", ["/admin/usuarios/list", "/admin/auditoria/list", "/admin/usuarios/list?page=1"]
)
def test_el_error_de_la_url_no_se_muestra(
    panel: TestClient, administracion_vacia: Session, ruta: str
) -> None:
    u = crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    ingresar(panel, u.correo)
    separador = "&" if "?" in ruta else "?"
    respuesta = panel.get(ruta + separador + "error=" + quote(TEXTO_PLANTADO))
    assert respuesta.status_code == 200
    assert TEXTO_PLANTADO not in respuesta.text
    assert quote(TEXTO_PLANTADO) not in respuesta.text
    assert 'class="aviso error"' not in respuesta.text


def test_la_plantilla_tampoco_muestra_un_error_de_la_url(
    panel: TestClient, administracion_vacia: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Segunda barrera: aunque el middleware dejara pasar el parametro, base.html no lo muestra."""
    monkeypatch.setattr(middlewares, "PARAMETROS_DESCARTADOS", frozenset())
    u = crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    ingresar(panel, u.correo)
    respuesta = panel.get("/admin/usuarios/list?error=" + quote(TEXTO_PLANTADO))
    assert respuesta.status_code == 200
    assert TEXTO_PLANTADO not in respuesta.text


@pytest.mark.parametrize("lista", ["/admin/usuarios/list", "/admin/auditoria/list"])
def test_el_middleware_quita_el_error_antes_de_llegar_a_sqladmin(
    panel: TestClient, administracion_vacia: Session, lista: str
) -> None:
    """Primera barrera, sin la plantilla: falla si se quita Middleware(SinErrorEnConsulta).

    Con una pagina fuera de rango, la lista de SQLAdmin redirige a la ultima pagina armando el
    destino con request.url, que conserva la consulta que le llego. Esa respuesta no pasa por
    base.html: si el middleware no quitara «error», el Location lo llevaria (un enlace del panel
    con el texto plantado).
    """
    u = crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    ingresar(panel, u.correo)
    respuesta = panel.get(f"{lista}?page=999&error={quote(TEXTO_PLANTADO)}")
    assert respuesta.status_code == 302
    destino = respuesta.headers["location"]
    assert "page=1" in destino
    assert "error" not in destino
    assert quote(TEXTO_PLANTADO) not in destino


@pytest.mark.parametrize(
    ("consulta", "esperada"),
    [
        (b"error=hola", b""),
        (b"page=2&error=hola", b"page=2"),
        (b"error=a&page=2&error=b&sortBy=id", b"page=2&sortBy=id"),
        (b"page=2&search=", b"page=2&search="),  # sin «error»: intacta
        (b"errores=1&page=2", b"errores=1&page=2"),  # otro nombre: intacta
    ],
)
def test_sin_parametros_descartados(consulta: bytes, esperada: bytes) -> None:
    assert middlewares.sin_parametros_descartados(consulta) == esperada


def test_los_errores_del_panel_se_siguen_mostrando(
    panel: TestClient, administracion_vacia: Session
) -> None:
    u = crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    ingresar(panel, u.correo)
    # Error de una accion (ficha del usuario): desactivar la propia cuenta.
    respuesta = panel.post(f"/admin/usuarios/desactivar/{u.id_usuario}")
    assert respuesta.status_code == 409
    assert 'class="aviso error"' in respuesta.text
    assert "No puede desactivar su propia cuenta" in respuesta.text
    # Error del formulario «Cambiar mi contrasena».
    respuesta = panel.post(
        "/admin/mi-contrasena",
        data={"actual": "incorrecta-xxxx", "nueva": "nueva-clave-segura", "confirmacion": "x"},
    )
    assert respuesta.status_code == 422
    assert 'class="aviso error"' in respuesta.text
    assert "no coincide" in respuesta.text
