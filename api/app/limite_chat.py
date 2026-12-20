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
MAXIMO_IMAGEN_CLIENTE_DIA = 15
MAXIMO_IMAGEN_CLIENTE_MINUTO = 3
TOPE_IMAGEN_DIARIO_PREDETERMINADO = 300
# Modo voz: cada turno transcribe un audio, ademas de responder (10_voz.md).
MAXIMO_VOZ_CLIENTE_DIA = 60
MAXIMO_VOZ_CLIENTE_MINUTO = 6
TOPE_VOZ_DIARIO_PREDETERMINADO = 600

_candado = Lock()
_globales: deque[float] = deque()
_por_cliente: dict[str, deque[float]] = {}
_web_globales: deque[float] = deque()
_web_por_cliente: dict[str, deque[float]] = {}
_imagen_globales: deque[float] = deque()
_imagen_por_cliente: dict[str, deque[float]] = {}
_voz_globales: deque[float] = deque()
_voz_por_cliente: dict[str, deque[float]] = {}


def _tope_diario() -> int:
    try:
        return max(1, int(os.environ.get("CHAT_TOPE_DIARIO", TOPE_DIARIO_PREDETERMINADO)))
    except ValueError:
        return TOPE_DIARIO_PREDETERMINADO


def _tope_adicional(variable: str, predeterminado: int) -> int:
    try:
        return max(1, int(os.environ.get(variable, predeterminado)))
    except ValueError:
        return predeterminado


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


def _limitar_adicional(
    cliente: str,
    globales: deque[float],
    por_cliente: dict[str, deque[float]],
    tope_diario: int,
    maximo_dia: int,
    maximo_minuto: int,
) -> None:
    with _candado:
        ahora = monotonic()
        _podar(globales, ahora, DIA)
        for clave in [c for c, cola in por_cliente.items() if ahora - cola[-1] >= DIA]:
            del por_cliente[clave]
        if len(globales) >= tope_diario:
            raise _rechazar(DIA - (ahora - globales[0]))
        propias = por_cliente.setdefault(cliente, deque())
        _podar(propias, ahora, DIA)
        if len(propias) >= maximo_dia:
            raise _rechazar(DIA - (ahora - propias[0]))
        propias_minuto = _en_ventana(propias, ahora, MINUTO)
        if len(propias_minuto) >= maximo_minuto:
            raise _rechazar(MINUTO - (ahora - propias_minuto[0]))
        globales.append(ahora)
        propias.append(ahora)


def limitar_busqueda_web(cliente: str) -> None:
    _limitar_adicional(
        cliente,
        _web_globales,
        _web_por_cliente,
        _tope_adicional("CHAT_TOPE_WEB_DIARIO", TOPE_WEB_DIARIO_PREDETERMINADO),
        MAXIMO_WEB_CLIENTE_DIA,
        MAXIMO_WEB_CLIENTE_MINUTO,
    )


def limitar_imagen(cliente: str) -> None:
    """Cuota de imágenes independiente de la web. Solo recibe el UUID del cliente."""
    _limitar_adicional(
        cliente,
        _imagen_globales,
        _imagen_por_cliente,
        _tope_adicional("CHAT_TOPE_IMAGEN_DIARIO", TOPE_IMAGEN_DIARIO_PREDETERMINADO),
        MAXIMO_IMAGEN_CLIENTE_DIA,
        MAXIMO_IMAGEN_CLIENTE_MINUTO,
    )


def limitar_voz(cliente: str) -> None:
    """Cuota del modo voz, ademas de la general del chat. Solo recibe el UUID del cliente."""
    _limitar_adicional(
        cliente,
        _voz_globales,
        _voz_por_cliente,
        _tope_adicional("CHAT_TOPE_VOZ_DIARIO", TOPE_VOZ_DIARIO_PREDETERMINADO),
        MAXIMO_VOZ_CLIENTE_DIA,
        MAXIMO_VOZ_CLIENTE_MINUTO,
    )


def reiniciar() -> None:
    """Solo para pruebas."""
    with _candado:
        _globales.clear()
        _por_cliente.clear()
        _web_globales.clear()
        _web_por_cliente.clear()
        _imagen_globales.clear()
        _imagen_por_cliente.clear()
        _voz_globales.clear()
        _voz_por_cliente.clear()
