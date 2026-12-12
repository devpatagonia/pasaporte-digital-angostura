"""Sesiones del panel: registro en memoria y cookie firmada (decision P9).

- La cookie `__Host-panel` lleva un identificador aleatorio (sid, 256 bits) firmado con
  SECRETO_PANEL (HMAC-SHA256, itsdangerous). Atributos: Secure, HttpOnly, SameSite=Strict, Path=/,
  sin Domain y sin Max-Age (se borra al cerrar el navegador).
- El servidor guarda cada sesion en memoria, indexada por el SHA-256 del sid (el sid en claro no
  queda en el diccionario): id del usuario, huella de su contrasena, inicio y ultima actividad.
- Vence tras 30 minutos sin actividad o 8 horas desde el ingreso, aunque haya actividad.
- REQUIERE UN SOLO PROCESO de Uvicorn (el Dockerfile no usa --workers): con varios procesos cada
  uno tendria su propio registro. Reiniciar la API cierra todas las sesiones (hay que volver a
  ingresar); no se pierde ningun dato.
- La hora sale de app.reloj (las pruebas la simulan).
"""

import hashlib
import secrets
import threading
from dataclasses import dataclass, replace
from datetime import datetime, timedelta

from itsdangerous import BadSignature, Signer
from starlette.requests import Request
from starlette.responses import Response

from app import reloj

NOMBRE_COOKIE = "__Host-panel"
INACTIVIDAD_MAXIMA = timedelta(minutes=30)
DURACION_MAXIMA = timedelta(hours=8)


@dataclass(frozen=True)
class SesionPanel:
    id_usuario: int
    huella: str
    iniciada_en: datetime
    ultima_actividad: datetime

    def vencida(self, ahora: datetime) -> bool:
        return (
            ahora - self.ultima_actividad > INACTIVIDAD_MAXIMA
            or ahora - self.iniciada_en > DURACION_MAXIMA
        )


def _clave(sid: str) -> str:
    return hashlib.sha256(sid.encode("ascii", "replace")).hexdigest()


class RegistroSesiones:
    def __init__(self) -> None:
        self._sesiones: dict[str, SesionPanel] = {}
        # Las rutas sincronas corren en hilos: el registro se protege con un candado.
        self._candado = threading.Lock()

    def crear(self, id_usuario: int, huella: str, iniciada_en: datetime | None = None) -> str:
        sid = secrets.token_urlsafe(32)
        ahora = reloj.ahora()
        with self._candado:
            self._purgar(ahora)
            self._sesiones[_clave(sid)] = SesionPanel(
                id_usuario, huella, iniciada_en or ahora, ahora
            )
        return sid

    def consultar(self, sid: str) -> SesionPanel | None:
        """La sesion vigente (y renueva su actividad), o None si no existe o vencio."""
        ahora = reloj.ahora()
        clave = _clave(sid)
        with self._candado:
            sesion = self._sesiones.get(clave)
            if sesion is None:
                return None
            if sesion.vencida(ahora):
                del self._sesiones[clave]
                return None
            sesion = replace(sesion, ultima_actividad=ahora)
            self._sesiones[clave] = sesion
            return sesion

    def revocar(self, sid: str) -> None:
        with self._candado:
            self._sesiones.pop(_clave(sid), None)

    def revocar_usuario(self, id_usuario: int, excepto: str | None = None) -> int:
        """Cierra todas las sesiones de un usuario (salvo `excepto`); devuelve cuantas."""
        conservar = _clave(excepto) if excepto else None
        with self._candado:
            claves = [
                c
                for c, s in self._sesiones.items()
                if s.id_usuario == id_usuario and c != conservar
            ]
            for c in claves:
                del self._sesiones[c]
        return len(claves)

    def rotar(self, sid: str, huella: str) -> str | None:
        """Reemplaza el sid (mismo usuario e inicio, nueva huella). None si ya no existia."""
        with self._candado:
            sesion = self._sesiones.pop(_clave(sid), None)
        if sesion is None:
            return None
        return self.crear(sesion.id_usuario, huella, iniciada_en=sesion.iniciada_en)

    def cantidad(self) -> int:
        with self._candado:
            return len(self._sesiones)

    def vaciar(self) -> None:
        with self._candado:
            self._sesiones.clear()

    def _purgar(self, ahora: datetime) -> None:
        for clave in [c for c, s in self._sesiones.items() if s.vencida(ahora)]:
            del self._sesiones[clave]


class FirmaCookie:
    """Firma y verifica el valor de la cookie (sid.firma) con SECRETO_PANEL."""

    def __init__(self, secreto: str) -> None:
        self._firmador = Signer(
            secreto, salt="pasaporte-panel-sesion", digest_method=hashlib.sha256
        )

    def firmar(self, sid: str) -> str:
        return self._firmador.sign(sid).decode("ascii")

    def leer(self, valor: str | None) -> str | None:
        if not valor:
            return None
        try:
            return self._firmador.unsign(valor).decode("ascii")
        except (BadSignature, UnicodeError):
            return None

    def sid_de(self, request: Request) -> str | None:
        return self.leer(request.cookies.get(NOMBRE_COOKIE))


def poner_cookie(respuesta: Response, valor: str) -> None:
    respuesta.set_cookie(
        NOMBRE_COOKIE, valor, path="/", secure=True, httponly=True, samesite="strict"
    )


def borrar_cookie(respuesta: Response) -> None:
    respuesta.delete_cookie(NOMBRE_COOKIE, path="/", secure=True, httponly=True, samesite="strict")
