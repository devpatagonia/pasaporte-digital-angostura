"""Motor de la base: los errores de SQLAlchemy nunca muestran los parametros (H4)."""

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.bd import obtener_motor
from pruebas.conftest import vaciar_administracion


def test_el_motor_oculta_los_parametros() -> None:
    assert obtener_motor().hide_parameters is True


def test_un_error_de_integridad_no_muestra_los_parametros(bd: Session) -> None:
    vaciar_administracion(bd)
    sql = text("INSERT INTO usuario_admin (correo, hash_contrasena, activo) VALUES (:c, :h, true)")
    bd.execute(sql, {"c": "parametro@ejemplo.cl", "h": "hash-secreto-1"})
    bd.commit()
    with pytest.raises(IntegrityError) as error:
        bd.execute(sql, {"c": "parametro@ejemplo.cl", "h": "hash-secreto-2"})
    bd.rollback()
    vaciar_administracion(bd)
    mensaje = str(error.value)
    assert "hash-secreto" not in mensaje
    assert "[SQL parameters hidden due to hide_parameters=True]" in mensaje
    # El texto de psycopg (DETAIL) si trae el valor: por eso el panel nunca muestra str(error)
    # y traduce la violacion por el nombre de la restriccion (servicio_usuarios).
