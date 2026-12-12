"""Argon2id del panel en su propio grupo de hilos (CapacityLimiter de HILOS_ARGON2 fichas).

- El limitador deja a lo mas HILOS_ARGON2 tareas a la vez y no toma fichas del grupo por omision
  de anyio (el de las rutas sincronas de /api/v1).
- Ingreso, «Cambiar mi contrasena», crear usuario y restablecer verifican o generan hashes con una
  ficha del limitador propio tomada y sin ninguna del grupo por omision.
"""

import threading
import time
from collections.abc import Callable
from typing import Any

import anyio
import anyio.from_thread
import anyio.to_thread
import pytest
from anyio import NoEventLoopError
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app import contrasenas
from app.panel import hilos
from pruebas.panel_ayuda import CLAVE, crear_usuario, ingresar


def test_el_limitador_deja_cuatro_a_la_vez_sin_usar_el_grupo_por_omision() -> None:
    simultaneas = 0
    maximo = 0
    candado = threading.Lock()

    def trabajo() -> None:
        nonlocal simultaneas, maximo
        with candado:
            simultaneas += 1
            maximo = max(maximo, simultaneas)
        time.sleep(0.05)
        with candado:
            simultaneas -= 1

    async def principal() -> int:
        por_omision = anyio.to_thread.current_default_thread_limiter()
        prestadas: list[float] = []

        async def una() -> None:
            await hilos.en_hilo_argon2(trabajo)

        async with anyio.create_task_group() as grupo:
            for _ in range(12):
                grupo.start_soon(una)
            await anyio.sleep(0.02)
            prestadas.append(por_omision.borrowed_tokens)
            assert hilos.limitador_argon2().borrowed_tokens == hilos.HILOS_ARGON2
        return int(max(prestadas))

    assert hilos.HILOS_ARGON2 == 4
    assert anyio.run(principal) == 0
    assert maximo == hilos.HILOS_ARGON2


@pytest.fixture
def fichas(monkeypatch: pytest.MonkeyPatch) -> list[tuple[str, float, float]]:
    """(operacion, fichas propias prestadas, fichas por omision prestadas) en cada hash."""
    vistas: list[tuple[str, float, float]] = []

    def espiar(nombre: str, original: Callable[..., Any]) -> Callable[..., Any]:
        def envoltura(*argumentos: Any) -> Any:
            try:
                propias = anyio.from_thread.run_sync(
                    lambda: hilos.limitador_argon2().borrowed_tokens
                )
                por_omision = anyio.from_thread.run_sync(
                    lambda: anyio.to_thread.current_default_thread_limiter().borrowed_tokens
                )
            except NoEventLoopError:  # fuera de un hilo de anyio (la propia prueba, o un error)
                propias = por_omision = -1
            vistas.append((nombre, propias, por_omision))
            return original(*argumentos)

        return envoltura

    contrasenas.hash_ficticio()  # se calcula antes (queda en cache)
    monkeypatch.setattr(contrasenas, "verificar", espiar("verificar", contrasenas.verificar))
    monkeypatch.setattr(contrasenas, "hashear", espiar("hashear", contrasenas.hashear))
    return vistas


def test_las_rutas_con_argon2id_usan_el_limitador_propio(
    panel: TestClient, administracion_vacia: Session, fichas: list[tuple[str, float, float]]
) -> None:
    admin = crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    otro = crear_usuario(administracion_vacia, "otro@ejemplo.cl", ("editor",))
    fichas.clear()  # crear_usuario de la prueba no pasa por el panel

    # Ingreso fallido (hash ficticio) y correcto.
    assert (
        panel.post(
            "/admin/login", data={"correo": "nadie@ejemplo.cl", "contrasena": "x" * 12}
        ).status_code
        == 400
    )
    ingresar(panel, admin.correo)
    # Crear usuario (hashea la temporal) y restablecer otro (tambien).
    assert panel.post("/admin/usuarios/create", data={"correo": "n@ejemplo.cl"}).status_code == 200
    assert panel.post(f"/admin/usuarios/restablecer/{otro.id_usuario}").status_code == 200
    # Cambiar mi contrasena (verifica la actual y hashea la nueva).
    nueva = "nueva-clave-segura"
    respuesta = panel.post(
        "/admin/mi-contrasena", data={"actual": CLAVE, "nueva": nueva, "confirmacion": nueva}
    )
    assert respuesta.status_code == 200

    operaciones = [f[0] for f in fichas]
    assert operaciones.count("verificar") >= 3
    assert operaciones.count("hashear") >= 3
    for operacion, propias, por_omision in fichas:
        assert propias >= 1, operacion
        assert por_omision == 0, operacion
