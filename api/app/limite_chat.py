"""Cuotas del asistente (chat) en memoria, dentro del unico proceso de la API.

Protegen la cuenta del proveedor de IA: por dispositivo (un UUID aleatorio que la app genera para
el chat, sin relacion con la sesion ni con datos personales) y globales (por minuto y por dia).
No se guarda IP ni contenido.
"""

import os
from collections import deque
from math import ceil
from threading import Lock
from time import monotonic

from app.errores import MENSAJES_HTTP, ErrorApi

MINUTO = 60
DIA = 24 * 60 * 60
MAXIMO_CLIENTE_MINUTO = 8
MAXIMO_CLIENTE_DIA = 80
MAXIMO_GLOBAL_MINUTO = 60
TOPE_DIARIO_PREDETERMINADO = 1500
# La busqueda en la web se cobra aparte: cuotas propias, mas estrictas.
MAXIMO_WEB_CLIENTE_DIA = 15
MAXIMO_WEB_CLIENTE_MINUTO = 3
TOPE_WEB_DIARIO_PREDETERMINADO = 300

_candado = Lock()
_globales: deque[float] = deque()
_por_cliente: dict[str, deque[float]] = {}
_web_globales: deque[float] = deque()
_web_por_cliente: dict[str, deque[float]] = {}


def _tope_diario() -> int:
    try:
        return max(1, int(os.environ.get("CHAT_TOPE_DIARIO", TOPE_DIARIO_PREDETERMINADO)))
    except ValueError:
        return TOPE_DIARIO_PREDETERMINADO


def _tope_web_diario() -> int:
    try:
        return max(1, int(os.environ.get("CHAT_TOPE_WEB_DIARIO", TOPE_WEB_DIARIO_PREDETERMINADO)))
    except ValueError:
        return TOPE_WEB_DIARIO_PREDETERMINADO


def _podar(cola: deque[float], ahora: float, ventana: int) -> None:
    while cola and ahora - cola[0] >= ventana:
        cola.popleft()


def _en_ventana(cola: deque[float], ahora: float, ventana: int) -> list[float]:
    return [hora for hora in cola if ahora - hora < ventana]


def _rechazar(espera: float) -> ErrorApi:
    return ErrorApi(429, MENSAJES_HTTP[429], {"Retry-After": str(max(1, ceil(espera)))})


def limitar_chat(cliente: str) -> None:
    """Registra una consulta o lanza 429 con Retry-After si se llego al tope."""
    with _candado:
        ahora = monotonic()
        _podar(_globales, ahora, DIA)
        propias = _por_cliente.setdefault(cliente, deque())
        _podar(propias, ahora, DIA)
        # Los dispositivos sin consultas recientes se olvidan: la tabla no crece sin limite.
        for clave in [c for c, cola in _por_cliente.items() if not cola and c != cliente]:
            del _por_cliente[clave]

        if len(_globales) >= _tope_diario():
            raise _rechazar(DIA - (ahora - _globales[0]))
        globales_minuto = _en_ventana(_globales, ahora, MINUTO)
        if len(globales_minuto) >= MAXIMO_GLOBAL_MINUTO:
            raise _rechazar(MINUTO - (ahora - globales_minuto[0]))
        if len(propias) >= MAXIMO_CLIENTE_DIA:
            raise _rechazar(DIA - (ahora - propias[0]))
        propias_minuto = _en_ventana(propias, ahora, MINUTO)
        if len(propias_minuto) >= MAXIMO_CLIENTE_MINUTO:
            raise _rechazar(MINUTO - (ahora - propias_minuto[0]))

        _globales.append(ahora)
        propias.append(ahora)


def limitar_busqueda_web(cliente: str) -> None:
    """Cuota adicional de las preguntas con busqueda en la web (se suma a limitar_chat)."""
    with _candado:
        ahora = monotonic()
        _podar(_web_globales, ahora, DIA)
        propias = _web_por_cliente.setdefault(cliente, deque())
        _podar(propias, ahora, DIA)
        for clave in [c for c, cola in _web_por_cliente.items() if not cola and c != cliente]:
            del _web_por_cliente[clave]

        if len(_web_globales) >= _tope_web_diario():
            raise _rechazar(DIA - (ahora - _web_globales[0]))
        if len(propias) >= MAXIMO_WEB_CLIENTE_DIA:
            raise _rechazar(DIA - (ahora - propias[0]))
        propias_minuto = _en_ventana(propias, ahora, MINUTO)
        if len(propias_minuto) >= MAXIMO_WEB_CLIENTE_MINUTO:
            raise _rechazar(MINUTO - (ahora - propias_minuto[0]))
        _web_globales.append(ahora)
        propias.append(ahora)


def reiniciar() -> None:
    """Solo para pruebas."""
    with _candado:
        _globales.clear()
        _por_cliente.clear()
        _web_globales.clear()
        _web_por_cliente.clear()
