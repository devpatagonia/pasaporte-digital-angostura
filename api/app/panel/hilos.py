"""Grupo de hilos propio del panel para Argon2id (ingreso, cambio de contrasena, crear y
restablecer usuarios).

Argon2id es costoso a proposito (64 MiB y 4 hilos por hash) y corre en un hilo para no detener el
bucle de eventos. Con anyio.to_thread.run_sync sin limitador usaria el grupo por omision de anyio
(40 hilos), el mismo de las rutas sincronas de /api/v1 (eventos, sesiones, salud): una rafaga de
ingresos fallidos ocupaba esos hilos y las conexiones de la base, y /api/v1/salud pasaba de unos
milisegundos a varios segundos (medicion en pruebas/test_medicion_argon2.py).

Aqui esas tareas pasan por un CapacityLimiter propio de HILOS_ARGON2 fichas: a lo mas cuatro
operaciones con Argon2id a la vez, y nunca toman fichas del grupo por omision. Las demas esperan en
la cola del panel. Un limite por IP queda para el piloto (06_flujo_trabajo.md, «Limitaciones
conocidas»).

El limitador vive en una RunVar (como el limitador por omision de anyio): uno por bucle de
eventos, asi que sirve igual con Uvicorn y con el TestClient de las pruebas.
"""

from collections.abc import Callable
from typing import Any

import anyio.to_thread
from anyio import CapacityLimiter
from anyio.lowlevel import RunVar

HILOS_ARGON2 = 4
HILOS_IMAGENES = 4

_limitador: RunVar[CapacityLimiter] = RunVar("limitador_argon2_panel")
_limitador_imagenes: RunVar[CapacityLimiter] = RunVar("limitador_imagenes_panel")


def limitador_argon2() -> CapacityLimiter:
    """El limitador del bucle de eventos actual (se crea en el primer uso)."""
    try:
        return _limitador.get()
    except LookupError:
        limitador = CapacityLimiter(HILOS_ARGON2)
        _limitador.set(limitador)
        return limitador


def limitador_imagenes() -> CapacityLimiter:
    """Limitador propio del panel para decodificacion y saneado de imagenes (Pillow)."""
    try:
        return _limitador_imagenes.get()
    except LookupError:
        limitador = CapacityLimiter(HILOS_IMAGENES)
        _limitador_imagenes.set(limitador)
        return limitador


async def en_hilo_argon2[T](funcion: Callable[..., T], *argumentos: Any) -> T:
    """Corre `funcion` (sincrona, con Argon2id) en un hilo bajo el limitador propio del panel."""
    return await anyio.to_thread.run_sync(funcion, *argumentos, limiter=limitador_argon2())


async def en_hilo_imagenes[T](funcion: Callable[..., T], *argumentos: Any) -> T:
    """Corre `funcion` (decodificacion/saneado Pillow) fuera del bucle de eventos."""
    return await anyio.to_thread.run_sync(funcion, *argumentos, limiter=limitador_imagenes())
