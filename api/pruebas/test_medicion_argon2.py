"""Medicion (opcional, lenta): latencia de /api/v1/salud durante una rafaga de ingresos fallidos.

No corre en la suite normal (se salta). Para medir, desde la raiz del repositorio (PowerShell):

    docker compose -f infra/docker-compose.yml run --rm -e MEDIR_ARGON2=1 api `
        pytest -q -s pruebas/test_medicion_argon2.py

Levanta Uvicorn en este mismo proceso (127.0.0.1, puerto libre) con la app de siempre, sobre la
base de PRUEBAS que recrea conftest.py (nunca la de desarrollo). Primero mide /salud en reposo;
despues lanza CLIENTES hilos que repiten POST /admin/login con un correo inexistente (cada intento
cuesta un Argon2id contra el hash ficticio) y, con la rafaga en curso, mide /salud REPETICIONES
veces seguidas. Imprime mediana, p95 y maximo, y cuantos ingresos se atendieron.

Variables opcionales: MEDIR_ARGON2_CLIENTES (60), MEDIR_ARGON2_REPETICIONES (30).
Sin limite propio, los ingresos ocupan el grupo de hilos por omision de anyio (40) y las
conexiones de la base mientras corre Argon2id, y /salud espera detras de ellos. Con el
CapacityLimiter del panel (app/panel/hilos.py) solo HILOS_ARGON2 ingresos usan Argon2id a la vez.
"""

import os
import socket
import statistics
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from collections.abc import Iterator

import pytest
import uvicorn

from app.principal import app
from pruebas.conftest import ORIGEN_PANEL

pytestmark = pytest.mark.skipif(
    os.environ.get("MEDIR_ARGON2") != "1",
    reason="medicion lenta: se activa con MEDIR_ARGON2=1",
)

CLIENTES = int(os.environ.get("MEDIR_ARGON2_CLIENTES", "60"))
REPETICIONES = int(os.environ.get("MEDIR_ARGON2_REPETICIONES", "30"))
EN_REPOSO = 20
CALENTAMIENTO_S = 2.0
TIEMPO_MAXIMO_S = 120


def _puerto_libre() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


@pytest.fixture
def servidor(administracion_vacia: object) -> Iterator[str]:
    puerto = _puerto_libre()
    configuracion = uvicorn.Config(
        app, host="127.0.0.1", port=puerto, log_level="warning", access_log=False
    )
    servidor_uvicorn = uvicorn.Server(configuracion)
    hilo = threading.Thread(target=servidor_uvicorn.run, daemon=True)
    hilo.start()
    limite = time.monotonic() + 20
    while not servidor_uvicorn.started:
        assert time.monotonic() < limite, "Uvicorn no arranco"
        time.sleep(0.05)
    yield f"http://127.0.0.1:{puerto}"
    servidor_uvicorn.should_exit = True
    hilo.join(timeout=30)


def _salud(base: str) -> float:
    inicio = time.perf_counter()
    with urllib.request.urlopen(base + "/api/v1/salud", timeout=TIEMPO_MAXIMO_S) as respuesta:
        assert respuesta.status == 200
        respuesta.read()
    return (time.perf_counter() - inicio) * 1000


def _resumen(nombre: str, muestras: list[float]) -> str:
    ordenadas = sorted(muestras)
    p95 = ordenadas[max(0, round(0.95 * len(ordenadas)) - 1)]
    return (
        f"{nombre}: n={len(ordenadas)} mediana={statistics.median(ordenadas):.1f} ms "
        f"p95={p95:.1f} ms max={ordenadas[-1]:.1f} ms"
    )


def test_latencia_de_salud_durante_una_rafaga_de_ingresos(servidor: str) -> None:
    reposo = [_salud(servidor) for _ in range(EN_REPOSO)]

    parar = threading.Event()
    estados: Counter[int | str] = Counter()
    candado = threading.Lock()
    cuerpo = urllib.parse.urlencode(
        {"correo": "nadie.carga@ejemplo.cl", "contrasena": "incorrecta-de-carga"}
    ).encode()

    def cliente() -> None:
        while not parar.is_set():
            peticion = urllib.request.Request(
                servidor + "/admin/login",
                data=cuerpo,
                headers={
                    "Origin": ORIGEN_PANEL,
                    "Content-Type": "application/x-www-form-urlencoded",
                },
            )
            try:
                with urllib.request.urlopen(peticion, timeout=TIEMPO_MAXIMO_S) as r:
                    estado: int | str = r.status
            except urllib.error.HTTPError as error:
                estado = error.code
            except OSError as error:
                estado = type(error).__name__
            with candado:
                estados[estado] += 1

    hilos = [threading.Thread(target=cliente, daemon=True) for _ in range(CLIENTES)]
    inicio = time.monotonic()
    for hilo in hilos:
        hilo.start()
    time.sleep(CALENTAMIENTO_S)
    carga = [_salud(servidor) for _ in range(REPETICIONES)]
    parar.set()
    for hilo in hilos:
        hilo.join(timeout=TIEMPO_MAXIMO_S)
    duracion = time.monotonic() - inicio

    print()
    print(f"Clientes de ingreso simultaneos: {CLIENTES}; CPU: {os.cpu_count()}")
    print(_resumen("/salud en reposo        ", reposo))
    print(_resumen("/salud durante la rafaga", carga))
    atendidos = sum(estados.values())
    print(f"Ingresos atendidos: {atendidos} en {duracion:.1f} s; estados: {dict(estados)}")
    assert len(carga) == REPETICIONES
