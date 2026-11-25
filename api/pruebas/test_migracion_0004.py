"""Migracion 0004: administracion del panel (resultado, debe_cambiar_contrasena, CHECK e indice).

Las pruebas que necesitan el estado anterior bajan la base de pruebas a 0003 y la dejan otra vez en
head al terminar, aunque fallen.
"""

from collections.abc import Iterator
from datetime import UTC, datetime

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from alembic import command
from app.config import obtener_configuracion
from app.modelos import ACCIONES_AUDITORIA, RESULTADOS_AUDITORIA, RegistroAuditoria, UsuarioAdmin
from pruebas.conftest import vaciar_administracion
from pruebas.guardia_base import config_alembic, config_alembic_de_pruebas, exigir_base_de_pruebas

AHORA = datetime(2026, 11, 22, 12, 0, tzinfo=UTC)


def _config_alembic() -> Config:
    # Guardia: comprueba (conectando) que la base es *_pruebas antes de cualquier upgrade/downgrade.
    return config_alembic_de_pruebas(obtener_configuracion().url_bd())


def _vaciar_en_0003(bd: Session) -> None:
    """Administracion vacia con la base en 0003 (sin borradores que descartar)."""
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(text("DELETE FROM registro_auditoria"))
    bd.execute(text("DELETE FROM usuario_admin"))
    bd.commit()


def _revision(bd: Session) -> str:
    bd.rollback()
    return bd.execute(text("SELECT version_num FROM alembic_version")).scalar_one()


def _restricciones(bd: Session) -> set[str]:
    bd.rollback()
    consulta = text(
        "SELECT conname FROM pg_constraint WHERE conrelid IN "
        "('usuario_admin'::regclass, 'registro_auditoria'::regclass)"
    )
    return set(bd.execute(consulta).scalars())


def _columnas(bd: Session, tabla: str) -> set[str]:
    bd.rollback()
    consulta = text("SELECT column_name FROM information_schema.columns WHERE table_name = :t")
    return set(bd.execute(consulta, {"t": tabla}).scalars())


def _indices(bd: Session) -> set[str]:
    bd.rollback()
    consulta = text("SELECT indexname FROM pg_indexes WHERE tablename = 'registro_auditoria'")
    return set(bd.execute(consulta).scalars())


@pytest.fixture
def limpia(bd: Session) -> Iterator[Session]:
    vaciar_administracion(bd)
    yield bd
    vaciar_administracion(bd)


@pytest.fixture
def en_0003(bd: Session) -> Iterator[Session]:
    vaciar_administracion(bd)  # sin transaccion abierta: el DDL no queda esperando un bloqueo
    command.downgrade(_config_alembic(), "0003")
    try:
        yield bd
    finally:
        vaciar_administracion(bd)
        command.upgrade(_config_alembic(), "head")


NUEVAS = {
    "ck_usuario_admin_correo_normalizado",
    "ck_registro_auditoria_resultado",
    "ck_registro_auditoria_accion",
}


def _migracion(revision: str):  # -> modulo de la migracion
    return ScriptDirectory.from_config(config_alembic()).get_revision(revision).module


HEAD = ScriptDirectory.from_config(config_alembic()).get_current_head()


def test_las_listas_del_modelo_coinciden_con_la_decision_del_guia() -> None:
    """La 0004 dejo 14 acciones; la 0005 agrega «eliminar», la 0007 «devolver» y la 0009
    «consultar» (el modelo sigue a la ultima)."""
    assert _migracion("0004").ACCIONES == (
        "crear",
        "editar",
        "publicar",
        "retirar",
        "exportar",
        "acceder",
        "desactivar",
        "reactivar",
        "desbloquear",
        "asignar_rol",
        "quitar_rol",
        "restablecer_contrasena",
        "cambiar_contrasena",
        "cambiar_pin",
    )
    assert set(ACCIONES_AUDITORIA) == {
        *_migracion("0004").ACCIONES,
        "eliminar",
        "devolver",
        "consultar",
    }
    assert ACCIONES_AUDITORIA == _migracion("0009").ACCIONES
    assert _migracion("0009").ACCIONES_0008 == _migracion("0007").ACCIONES
    assert _migracion("0007").ACCIONES_0006 == _migracion("0005").ACCIONES
    assert _migracion("0005").ACCIONES_0004 == _migracion("0004").ACCIONES
    assert RESULTADOS_AUDITORIA == ("exito", "fallo", "bloqueado", "rechazado")


def test_upgrade_desde_0003_conserva_las_filas_y_downgrade_las_deja_como_antes(
    en_0003: Session,
) -> None:
    bd = en_0003
    assert _revision(bd) == "0003"
    assert not (NUEVAS & _restricciones(bd))
    # Filas como las dejaba la etapa 5: un usuario y la auditoria de una carga por archivo.
    bd.execute(
        text(
            "INSERT INTO usuario_admin (correo, hash_contrasena, activo) "
            "VALUES ('existente@ejemplo.cl', 'x', true)"
        )
    )
    bd.execute(
        text(
            "INSERT INTO registro_auditoria (id_usuario, accion, entidad, id_entidad, ocurrido_en) "
            "VALUES (NULL, 'publicar', 'version_recorrido', '1', now())"
        )
    )
    bd.commit()

    command.upgrade(_config_alembic(), "0004")
    assert _revision(bd) == "0004"
    assert _restricciones(bd) >= NUEVAS
    assert "ix_registro_auditoria_ocurrido_en" in _indices(bd)
    assert bd.execute(text("SELECT resultado FROM registro_auditoria")).scalar_one() == "exito"
    assert (
        bd.execute(text("SELECT debe_cambiar_contrasena FROM usuario_admin")).scalar_one() is False
    )
    bd.rollback()  # sin transaccion abierta: el DDL del downgrade no queda esperando un bloqueo

    command.downgrade(_config_alembic(), "0003")
    assert _revision(bd) == "0003"
    assert not (NUEVAS & _restricciones(bd))
    assert "resultado" not in _columnas(bd, "registro_auditoria")
    assert "debe_cambiar_contrasena" not in _columnas(bd, "usuario_admin")
    assert "ix_registro_auditoria_ocurrido_en" not in _indices(bd)
    assert bd.execute(text("SELECT count(*) FROM registro_auditoria")).scalar_one() == 1


@pytest.mark.parametrize(
    ("sql", "detalle"),
    [
        (
            "INSERT INTO registro_auditoria (accion, entidad, id_entidad, ocurrido_en) "
            "VALUES ('borrar', 'x', '1', now())",
            "acciones no admitidas en registro_auditoria: borrar",
        ),
        (
            "INSERT INTO usuario_admin (correo, hash_contrasena, activo) "
            "VALUES (' Mayus@Ejemplo.cl', 'x', true)",
            "usuarios con el correo sin normalizar (id): ",
        ),
    ],
)
def test_0004_no_se_aplica_si_hay_filas_que_incumplen(
    en_0003: Session, sql: str, detalle: str
) -> None:
    bd = en_0003
    bd.execute(text(sql))
    bd.commit()
    with pytest.raises(RuntimeError, match="Migracion 0004 no aplicada") as error:
        command.upgrade(_config_alembic(), "0004")
    assert detalle in str(error.value)
    assert "Mayus@Ejemplo.cl" not in str(error.value)  # el correo no va en el mensaje
    assert _revision(bd) == "0003"
    assert not (NUEVAS & _restricciones(bd))
    # Se limpia aqui: la fixture vuelve a head y esa fila impediria la migracion.
    _vaciar_en_0003(bd)


@pytest.fixture
def en_head_limpia(bd: Session) -> Iterator[Session]:
    """En head y sin filas de administracion; al terminar vuelve a head aunque la prueba falle."""
    vaciar_administracion(bd)
    try:
        yield bd
    finally:
        vaciar_administracion(bd)
        command.upgrade(_config_alembic(), "head")


@pytest.mark.parametrize(
    ("sql", "detalle", "filas"),
    [
        (
            "INSERT INTO registro_auditoria (accion, entidad, id_entidad, ocurrido_en, resultado) "
            "VALUES ('acceder', 'usuario_admin', '-', now(), 'fallo'), "
            "('acceder', 'usuario_admin', '-', now(), 'bloqueado')",
            "2 fila(s) de registro_auditoria con resultado distinto de 'exito'",
            (2, 0),
        ),
        (
            "INSERT INTO usuario_admin (correo, hash_contrasena, activo, debe_cambiar_contrasena) "
            "VALUES ('temporal@ejemplo.cl', 'x', true, true)",
            "1 cuenta(s) de usuario_admin con debe_cambiar_contrasena = true",
            (0, 1),
        ),
    ],
)
def test_downgrade_no_se_aplica_si_perderia_informacion(
    en_head_limpia: Session, sql: str, detalle: str, filas: tuple[int, int]
) -> None:
    bd = en_head_limpia
    bd.execute(text(sql))
    bd.commit()
    with pytest.raises(RuntimeError, match="Reversa de la migracion 0004 no aplicada") as error:
        command.downgrade(_config_alembic(), "0003")
    assert detalle in str(error.value)
    assert "No se cambio nada." in str(error.value)
    assert "temporal@ejemplo.cl" not in str(error.value)  # solo conteos, sin datos
    # Alembic corre la bajada completa en una transaccion: tampoco se bajo la 0005.
    assert _revision(bd) == HEAD
    assert _restricciones(bd) >= NUEVAS
    assert "resultado" in _columnas(bd, "registro_auditoria")
    assert "debe_cambiar_contrasena" in _columnas(bd, "usuario_admin")
    assert "ix_registro_auditoria_ocurrido_en" in _indices(bd)
    # Las filas siguen ahi, intactas.
    assert (
        bd.execute(text("SELECT count(*) FROM registro_auditoria")).scalar_one(),
        bd.execute(text("SELECT count(*) FROM usuario_admin")).scalar_one(),
    ) == filas


def test_downgrade_sin_esas_filas_se_aplica(en_head_limpia: Session) -> None:
    bd = en_head_limpia
    bd.execute(
        text(
            "INSERT INTO usuario_admin (correo, hash_contrasena, activo, debe_cambiar_contrasena) "
            "VALUES ('normal@ejemplo.cl', 'x', true, false)"
        )
    )
    bd.execute(
        text(
            "INSERT INTO registro_auditoria (accion, entidad, id_entidad, ocurrido_en, resultado) "
            "VALUES ('publicar', 'version_recorrido', '1', now(), 'exito')"
        )
    )
    bd.commit()
    command.downgrade(_config_alembic(), "0003")
    assert _revision(bd) == "0003"
    assert "resultado" not in _columnas(bd, "registro_auditoria")
    assert "debe_cambiar_contrasena" not in _columnas(bd, "usuario_admin")
    assert bd.execute(text("SELECT count(*) FROM registro_auditoria")).scalar_one() == 1
    assert bd.execute(text("SELECT count(*) FROM usuario_admin")).scalar_one() == 1


def _auditoria(**cambios: object) -> RegistroAuditoria:
    datos: dict[str, object] = {
        "accion": "acceder",
        "entidad": "usuario_admin",
        "id_entidad": "-",
        "ocurrido_en": AHORA,
    }
    datos.update(cambios)
    return RegistroAuditoria(**datos)


def test_resultado_por_omision_es_exito(limpia: Session) -> None:
    limpia.add(_auditoria(accion="publicar"))
    limpia.commit()
    assert limpia.execute(text("SELECT resultado FROM registro_auditoria")).scalar_one() == "exito"


@pytest.mark.parametrize("accion", ACCIONES_AUDITORIA)
@pytest.mark.parametrize("resultado", RESULTADOS_AUDITORIA)
def test_acciones_y_resultados_admitidos(limpia: Session, accion: str, resultado: str) -> None:
    limpia.add(_auditoria(accion=accion, resultado=resultado))
    limpia.commit()


@pytest.mark.parametrize(
    ("cambios", "restriccion"),
    [
        ({"accion": "borrar"}, "ck_registro_auditoria_accion"),
        ({"accion": "Acceder"}, "ck_registro_auditoria_accion"),
        ({"resultado": "ok"}, "ck_registro_auditoria_resultado"),
    ],
)
def test_check_de_accion_y_resultado(
    limpia: Session, cambios: dict[str, str], restriccion: str
) -> None:
    limpia.add(_auditoria(**cambios))
    with pytest.raises(IntegrityError, match=restriccion):
        limpia.commit()
    limpia.rollback()


@pytest.mark.parametrize("correo", ["Mayus@ejemplo.cl", " espacio@ejemplo.cl", "fin@ejemplo.cl "])
def test_check_del_correo_normalizado(limpia: Session, correo: str) -> None:
    limpia.add(UsuarioAdmin(correo=correo, hash_contrasena="x", activo=True))
    with pytest.raises(IntegrityError, match="ck_usuario_admin_correo_normalizado"):
        limpia.commit()
    limpia.rollback()


def test_debe_cambiar_contrasena_por_omision_es_false(limpia: Session) -> None:
    limpia.add(UsuarioAdmin(correo="nuevo@ejemplo.cl", hash_contrasena="x", activo=True))
    limpia.commit()
    valor = limpia.execute(text("SELECT debe_cambiar_contrasena FROM usuario_admin")).scalar_one()
    assert valor is False
