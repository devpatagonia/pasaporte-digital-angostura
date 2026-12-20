"""Cuotas del avatar en memoria, dentro del unico proceso de la API (patron de limite_chat.py).

- Creacion: 10 por IP por hora (y un tope global de 300 por hora, defensa contra llenar la base).
- Recuperacion: 10 intentos por IP en 15 minutos, contando fallidos y correctos.

Privacidad (RNF09): la IP nunca se guarda en la base, en los registros ni en memoria en claro.
Se reduce a un HMAC-SHA256 con una sal aleatoria del proceso (se pierde al reiniciar) y solo esa
huella vive en memoria, el tiempo de la ventana.
"""

import hashlib
import hmac
import secrets
from collections import deque
from math import ceil
from threading import Lock
from time import monotonic

from app.errores import MENSAJES_HTTP, ErrorApi

HORA = 60 * 60
VENTANA_RECUPERACION = 15 * 60
MAXIMO_CREACION_IP = 10
MAXIMO_CREACION_GLOBAL = 300
MAXIMO_RECUPERACION_IP = 10

_sal = secrets.token_bytes(32)
_candado = Lock()
_creaciones_globales: deque[float] = deque()
_creaciones: dict[str, deque[float]] = {}
_recuperaciones: dict[str, deque[float]] = {}


def huella_ip(ip: str) -> str:
    """Huella no reversible de la IP (sin la sal del proceso no se puede comprobar una IP)."""
    return hmac.new(_sal, ip.encode("utf-8", "replace"), hashlib.sha256).hexdigest()


def _podar(cola: deque[float], ahora: float, ventana: int) -> None:
    while cola and ahora - cola[0] >= ventana:
        cola.popleft()


def _rechazar(espera: float) -> ErrorApi:
    return ErrorApi(429, MENSAJES_HTTP[429], {"Retry-After": str(max(1, ceil(espera)))})


def _olvidar_inactivos(tabla: dict[str, deque[float]], ahora: float, ventana: int) -> None:
    # Las IP sin intentos recientes se olvidan: la tabla no crece sin limite.
    for clave in [c for c, cola in tabla.items() if not cola or ahora - cola[-1] >= ventana]:
        del tabla[clave]


def limitar_creacion(ip: str) -> None:
    """Registra una creacion o lanza 429 con Retry-After."""
    clave = huella_ip(ip)
    with _candado:
        ahora = monotonic()
        _podar(_creaciones_globales, ahora, HORA)
        _olvidar_inactivos(_creaciones, ahora, HORA)
        propias = _creaciones.setdefault(clave, deque())
        _podar(propias, ahora, HORA)
        if len(_creaciones_globales) >= MAXIMO_CREACION_GLOBAL:
            raise _rechazar(HORA - (ahora - _creaciones_globales[0]))
        if len(propias) >= MAXIMO_CREACION_IP:
            raise _rechazar(HORA - (ahora - propias[0]))
        _creaciones_globales.append(ahora)
        propias.append(ahora)


def limitar_recuperacion(ip: str) -> None:
    """Registra un intento de recuperacion (correcto o no) o lanza 429 con Retry-After."""
    clave = huella_ip(ip)
    with _candado:
        ahora = monotonic()
        _olvidar_inactivos(_recuperaciones, ahora, VENTANA_RECUPERACION)
        propias = _recuperaciones.setdefault(clave, deque())
        _podar(propias, ahora, VENTANA_RECUPERACION)
        if len(propias) >= MAXIMO_RECUPERACION_IP:
            raise _rechazar(VENTANA_RECUPERACION - (ahora - propias[0]))
        propias.append(ahora)


def reiniciar() -> None:
    """Solo para pruebas."""
    with _candado:
        _creaciones_globales.clear()
        _creaciones.clear()
        _recuperaciones.clear()
