"""Guardias de la base de pruebas (incidente del 23-11-2026; ver 06_flujo_trabajo.md).

Cada prueba crea su PROPIA base temporal «guardia_<hex>» (nombre que NO termina en _pruebas), le
pone el esquema y filas centinela, intenta escribir en ella por el camino que cubre cada guardia y
comprueba que se detuvo antes de escribir (mismos conteos antes y despues). Al terminar borra esa
base, y la «guardia_<hex>_pruebas» si se hubiera creado, por su nombre exacto. Ninguna prueba de
este archivo se conecta a la base de desarrollo.

- Guardia 1 (pruebas/conftest.py, base_pruebas): una ejecucion de pytest cuya configuracion apunta
  a otra base se detiene con el codigo SALIDA_GUARDIA antes del DROP/CREATE y de migrar.
- Guardia 2 (app/bd.py y alembic/env.py): bajo pytest la app y Alembic no se conectan a una base
  que no sea de pruebas.
- Repeticiones: cada funcion de limpieza y cada _config_alembic de las pruebas de migracion
  comprueban la base antes de escribir.
"""

import importlib
import os
import subprocess
import sys
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, replace

import pytest
from alembic.script import ScriptDirectory
from sqlalchemy import URL, Engine, create_engine, text
from sqlalchemy.orm import Session
from sqlalchemy.pool import NullPool

from app.bd import ErrorBaseDePruebas, exigir_base_de_pruebas_bajo_pytest, obtener_motor
from app.config import obtener_configuracion
from app.modelos import Base
from pruebas.guardia_base import (
    RAIZ_API,
    SALIDA_GUARDIA,
    SUFIJO_PRUEBAS,
    config_alembic,
    exigir_base_de_pruebas,
)

PREFIJO = "guardia_"
HEAD = ScriptDirectory.from_config(config_alembic()).get_current_head()
SEMILLA = (
    "INSERT INTO usuario_admin (correo, hash_contrasena, activo) "
    "VALUES ('centinela@ejemplo.cl', 'x', true)",
    "INSERT INTO usuario_rol (id_usuario, rol, asignado_por, asignado_en) "
    "SELECT id_usuario, 'administrador', id_usuario, now() FROM usuario_admin",
    "INSERT INTO registro_auditoria (accion, entidad, id_entidad, ocurrido_en) "
    "VALUES ('crear', 'usuario_admin', '1', now())",
    "INSERT INTO version_recorrido (numero, estado, origen) VALUES (9, 'borrador', 'archivo')",
    "CREATE TABLE alembic_version (version_num varchar(32) NOT NULL PRIMARY KEY)",
)


def _motor_mantenimiento() -> Engine:
    """Conexion administrativa a la base de mantenimiento «postgres» (como la conftest)."""
    url = obtener_configuracion().url_bd("postgres")
    return create_engine(url, isolation_level="AUTOCOMMIT", poolclass=NullPool)


def _existe(nombre: str) -> bool:
    motor = _motor_mantenimiento()
    try:
        with motor.connect() as conexion:
            consulta = text("SELECT count(*) FROM pg_database WHERE datname = :n")
            return conexion.execute(consulta, {"n": nombre}).scalar_one() == 1
    finally:
        motor.dispose()


@dataclass
class BaseTemporal:
    nombre: str
    url: URL
    motor: Engine

    def huella(self) -> dict[str, object]:
        """Filas por tabla, revision de Alembic y si existe «<nombre>_pruebas»."""
        with self.motor.connect() as conexion:
            huella: dict[str, object] = {
                tabla.name: conexion.execute(
                    text(f'SELECT count(*) FROM "{tabla.name}"')
                ).scalar_one()
                for tabla in Base.metadata.sorted_tables
            }
            huella["alembic_version"] = conexion.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalar_one()
        huella["existe_base_pruebas"] = _existe(f"{self.nombre}{SUFIJO_PRUEBAS}")
        return huella


@pytest.fixture
def base_temporal() -> Iterator[BaseTemporal]:
    nombre = f"{PREFIJO}{uuid.uuid4().hex[:12]}"
    assert nombre.startswith(PREFIJO) and not nombre.endswith(SUFIJO_PRUEBAS)
    administracion = _motor_mantenimiento()
    with administracion.connect() as conexion:
        conexion.execute(text(f'CREATE DATABASE "{nombre}"'))
    url = obtener_configuracion().url_bd(nombre)
    motor = create_engine(url, poolclass=NullPool, hide_parameters=True)
    try:
        Base.metadata.create_all(motor)
        with motor.begin() as conexion:
            for sentencia in SEMILLA:
                conexion.execute(text(sentencia))
            conexion.execute(text("INSERT INTO alembic_version VALUES (:h)"), {"h": HEAD})
        base = BaseTemporal(nombre, url, motor)
        semilla = base.huella()
        assert semilla["usuario_admin"] == semilla["usuario_rol"] == 1
        assert semilla["registro_auditoria"] == semilla["version_recorrido"] == 1
        assert semilla["existe_base_pruebas"] is False
        yield base
    finally:
        motor.dispose()
        with administracion.connect() as conexion:
            # Solo las bases que creo esta prueba (o el subproceso sin guardia), por nombre exacto.
            for propia in (nombre, f"{nombre}{SUFIJO_PRUEBAS}"):
                assert propia.startswith(PREFIJO)
                conexion.execute(text(f'DROP DATABASE IF EXISTS "{propia}" WITH (FORCE)'))
        administracion.dispose()


def _ejecutar(guion: str, base: str, **marcas: str) -> subprocess.CompletedProcess[str]:
    """Python aparte con POSTGRES_DB=<base> y solo las marcas de pruebas indicadas."""
    entorno = {
        clave: valor
        for clave, valor in os.environ.items()
        if clave not in ("PYTEST_CURRENT_TEST", "PASAPORTE_PRUEBAS")
    }
    entorno["POSTGRES_DB"] = base
    entorno.update(marcas)
    return subprocess.run(
        [sys.executable, "-c", guion],
        cwd=RAIZ_API,
        env=entorno,
        capture_output=True,
        text=True,
        timeout=180,
        check=False,
    )


def _sin_secretos(salida: str) -> None:
    contrasena = obtener_configuracion().contrasena_bd
    # Sin contrasena configurada, «"" not in salida» fallaria siempre: "" esta en todo texto.
    if contrasena:
        assert contrasena not in salida
    assert "postgresql+psycopg://" not in salida


# ---------------------------------------------------------------------------
# Guardia 1: pytest completo se detiene antes de escribir
# ---------------------------------------------------------------------------
# La configuracion se lee ANTES de que pytest cargue la conftest: la app queda apuntando a
# POSTGRES_DB aunque la conftest cambie la variable (un camino posible del incidente).
GUION_PYTEST = """
import sys
from app.config import obtener_configuracion
obtener_configuracion()
import pytest
sys.exit(pytest.main(["-q", "pruebas/test_salud.py"]))
"""
# Lo mismo, pero sin la guardia de la app (como antes del incidente): solo la conftest lo detiene.
GUION_PYTEST_SIN_GUARDIA_APP = (
    "import app.bd\napp.bd.exigir_base_de_pruebas_bajo_pytest = lambda nombre_bd: None\n"
    + GUION_PYTEST
)


def test_pytest_se_detiene_entero_aun_sin_la_guardia_de_la_app(
    base_temporal: BaseTemporal,
) -> None:
    antes = base_temporal.huella()
    resultado = _ejecutar(GUION_PYTEST_SIN_GUARDIA_APP, base_temporal.nombre)
    salida = resultado.stdout + resultado.stderr
    assert resultado.returncode == SALIDA_GUARDIA, salida
    assert "GUARDIA DE LA BASE (configuración de la app)" in salida
    assert f"«{base_temporal.nombre}»" in salida
    assert " passed" not in salida  # no corrio ninguna prueba
    _sin_secretos(salida)
    # Nada escrito: ni filas, ni migracion, ni DROP/CREATE de «<base>_pruebas».
    assert base_temporal.huella() == antes


def test_pytest_con_la_app_apuntando_a_otra_base_no_escribe(base_temporal: BaseTemporal) -> None:
    """Con todas las guardias: la app se niega ya al importar la conftest (crea el motor)."""
    antes = base_temporal.huella()
    resultado = _ejecutar(GUION_PYTEST, base_temporal.nombre)
    salida = resultado.stdout + resultado.stderr
    assert resultado.returncode != 0, salida
    assert f"«{base_temporal.nombre}» no termina en «_pruebas»" in salida
    assert " passed" not in salida
    _sin_secretos(salida)
    assert base_temporal.huella() == antes


# ---------------------------------------------------------------------------
# Guardia 2: la app (app/bd.py) y Alembic (alembic/env.py) bajo pytest
# ---------------------------------------------------------------------------
GUION_BORRAR = """
from sqlalchemy import text
from app.bd import fabrica_sesiones
with fabrica_sesiones()() as bd:
    bd.execute(text("DELETE FROM usuario_rol"))
    bd.execute(text("DELETE FROM registro_auditoria"))
    bd.execute(text("DELETE FROM usuario_admin"))
    bd.commit()
print("ESCRIBIO")
"""
GUION_BASE_ACTUAL = """
from sqlalchemy import text
from app.bd import fabrica_sesiones
with fabrica_sesiones()() as bd:
    print("BASE=" + bd.execute(text("SELECT current_database()")).scalar_one())
"""
GUION_ALEMBIC = """
from alembic import command
from alembic.config import Config
from app.config import obtener_configuracion
configuracion = Config("alembic.ini")
configuracion.attributes["url"] = obtener_configuracion().url_bd()
command.stamp(configuracion, "0001")
print("ESCRIBIO")
"""
MARCAS = [{"PASAPORTE_PRUEBAS": "1"}, {"PYTEST_CURRENT_TEST": "simulada (call)"}]


def test_sin_marca_de_pruebas_el_guion_si_llega_a_la_base_temporal(
    base_temporal: BaseTemporal,
) -> None:
    """Control: el subproceso de verdad se conecta a la base temporal (solo lee)."""
    resultado = _ejecutar(GUION_BASE_ACTUAL, base_temporal.nombre)
    assert resultado.returncode == 0, resultado.stderr
    assert f"BASE={base_temporal.nombre}" in resultado.stdout


@pytest.mark.parametrize("marcas", MARCAS, ids=["PASAPORTE_PRUEBAS", "PYTEST_CURRENT_TEST"])
def test_la_app_bajo_pytest_no_se_conecta_a_otra_base(
    base_temporal: BaseTemporal, marcas: dict[str, str]
) -> None:
    antes = base_temporal.huella()
    resultado = _ejecutar(GUION_BORRAR, base_temporal.nombre, **marcas)
    salida = resultado.stdout + resultado.stderr
    assert resultado.returncode != 0, salida
    assert "ErrorBaseDePruebas" in salida
    assert f"«{base_temporal.nombre}» no termina en «_pruebas»" in salida
    assert "ESCRIBIO" not in salida
    _sin_secretos(salida)
    assert base_temporal.huella() == antes


@pytest.mark.parametrize("marcas", MARCAS, ids=["PASAPORTE_PRUEBAS", "PYTEST_CURRENT_TEST"])
def test_alembic_bajo_pytest_no_migra_otra_base(
    base_temporal: BaseTemporal, marcas: dict[str, str]
) -> None:
    antes = base_temporal.huella()
    resultado = _ejecutar(GUION_ALEMBIC, base_temporal.nombre, **marcas)
    salida = resultado.stdout + resultado.stderr
    assert resultado.returncode != 0, salida
    assert "ErrorBaseDePruebas" in salida
    assert "ESCRIBIO" not in salida
    _sin_secretos(salida)
    assert base_temporal.huella() == antes  # alembic_version sigue en head


def test_la_guardia_de_la_app_solo_actua_bajo_pytest(monkeypatch: pytest.MonkeyPatch) -> None:
    # Solo nombres: no se conecta a ninguna base.
    with pytest.raises(ErrorBaseDePruebas, match="«pasaporte» no termina en «_pruebas»"):
        exigir_base_de_pruebas_bajo_pytest("pasaporte")
    exigir_base_de_pruebas_bajo_pytest("pasaporte_pruebas")
    monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)
    monkeypatch.delenv("PASAPORTE_PRUEBAS", raising=False)
    exigir_base_de_pruebas_bajo_pytest("pasaporte")  # la app real (sin pytest) no cambia


def test_estas_pruebas_corren_en_la_base_de_pruebas(bd: Session) -> None:
    exigir_base_de_pruebas(bd)
    assert str(obtener_motor().url.database).endswith(SUFIJO_PRUEBAS)


# ---------------------------------------------------------------------------
# Repeticiones: cada funcion de limpieza y cada _config_alembic
# ---------------------------------------------------------------------------
LIMPIEZAS = [
    ("pruebas.conftest", "descartar_borradores"),
    ("pruebas.conftest", "vaciar_administracion"),
    ("pruebas.contenido_ayuda", "vaciar_todo"),
    ("pruebas.test_carga_contenido", "_vaciar"),
    ("pruebas.test_contenido_completitud", "_vaciar"),
    ("pruebas.test_contenido_inmutable", "_vaciar"),
    ("pruebas.test_contenido_serializacion", "_vaciar"),
    ("pruebas.test_migraciones", "_vaciar"),
    ("pruebas.test_migracion_0004", "_vaciar_en_0003"),
    ("pruebas.test_migracion_0005", "_vaciar"),
    ("pruebas.test_versiones", "_vaciar"),
]
MIGRACIONES = [
    "pruebas.test_migraciones",
    "pruebas.test_migracion_0004",
    "pruebas.test_migracion_0005",
]


@pytest.mark.parametrize(("modulo", "funcion"), LIMPIEZAS)
def test_cada_limpieza_se_detiene_antes_de_escribir(
    base_temporal: BaseTemporal, modulo: str, funcion: str
) -> None:
    limpiar = getattr(importlib.import_module(modulo), funcion)
    antes = base_temporal.huella()
    # Sesion sobre un motor propio (sin la guardia de app/bd.py): solo la repeticion la detiene.
    with Session(base_temporal.motor) as sesion, pytest.raises(pytest.exit.Exception) as salida:
        limpiar(sesion)
    assert salida.value.returncode == SALIDA_GUARDIA
    assert f"«{base_temporal.nombre}»" in salida.value.msg
    assert base_temporal.huella() == antes


@pytest.mark.parametrize("modulo", MIGRACIONES)
def test_cada_config_de_alembic_se_detiene_antes_de_migrar(
    base_temporal: BaseTemporal, modulo: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    pruebas_migracion = importlib.import_module(modulo)
    temporal = replace(obtener_configuracion(), nombre_bd=base_temporal.nombre)
    monkeypatch.setattr(pruebas_migracion, "obtener_configuracion", lambda: temporal)
    antes = base_temporal.huella()
    with pytest.raises(pytest.exit.Exception) as salida:
        pruebas_migracion._config_alembic()
    assert salida.value.returncode == SALIDA_GUARDIA
    assert f"«{base_temporal.nombre}»" in salida.value.msg
    assert base_temporal.huella() == antes
