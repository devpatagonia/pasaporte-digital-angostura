"""Cuotas de DELETE en memoria, dentro del unico proceso de la API."""

from collections import deque
from math import ceil
from threading import Lock
from time import monotonic

from app.errores import MENSAJES_HTTP, ErrorApi

MAXIMO_GLOBAL = 120
MAXIMO_CREDENCIAL = 5
VENTANA_SEGUNDOS = 60

_candado = Lock()
_solicitudes: deque[tuple[float, str | None]] = deque()


def limitar_borrado(huella: str | None) -> None:
    with _candado:
        ahora = monotonic()
        while _solicitudes and ahora - _solicitudes[0][0] >= VENTANA_SEGUNDOS:
            _solicitudes.popleft()
        if len(_solicitudes) >= MAXIMO_GLOBAL:
            primera = _solicitudes[0][0]
        else:
            propias = [
                hora for hora, clave in _solicitudes if huella is not None and clave == huella
            ]
            if len(propias) < MAXIMO_CREDENCIAL:
                _solicitudes.append((ahora, huella))
                return
            primera = propias[0]
        espera = ceil(VENTANA_SEGUNDOS - (ahora - primera))
        raise ErrorApi(429, MENSAJES_HTTP[429], {"Retry-After": str(espera)})
