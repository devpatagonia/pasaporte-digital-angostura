"""Descartar el borrador (HU16): borra todo, se audita «eliminar» y nunca toca una publicada."""

import threading
import time

import pytest
from sqlalchemy import text

from app.bd import fabrica_sesiones
from app.contenido import huella_version, leer_version
from app.servicio_contenido import (
    MENSAJE_BORRADOR_CAMBIO,
    MENSAJE_SIN_PERMISO,
    MENSAJE_SIN_VERSION,
    MENSAJE_SOLO_BORRADOR_SE_DESCARTA,
    ErrorContenidoPanel,
    crear_borrador,
    descartar_borrador,
    usuarios_que_tocaron_borrador,
)
from pruebas.contenido_ayuda import Entorno, auditoria

TABLAS = ("estacion", "especie", "estacion_especie", "desafio", "opcion", "insignia")


def _conteos(entorno: Entorno) -> dict[str, int]:
    entorno.bd.rollback()
    return {
        t: entorno.bd.execute(text(f"SELECT count(*) FROM {t}")).scalar_one()
        for t in (*TABLAS, "version_recorrido")
    }


def _huella(entorno: Entorno, id_version: int) -> str:
    entorno.bd.rollback()
    contenido = leer_version(entorno.bd, id_version)
    assert contenido is not None
    return huella_version(contenido)


def test_descartar_borra_todo_el_borrador_y_se_audita(entorno: Entorno) -> None:
    antes = _conteos(entorno)
    id_borrador = crear_borrador(entorno.bd, entorno.editor.id_usuario)
    assert _conteos(entorno)["estacion"] == 2 * antes["estacion"]
    descartar_borrador(
        entorno.bd, entorno.editor2.id_usuario, id_borrador, _huella(entorno, id_borrador)
    )
    assert _conteos(entorno) == antes  # la publicada queda intacta
    assert auditoria(entorno.bd)[-1] == (
        entorno.editor2.id_usuario,
        "eliminar",
        "version_recorrido",
        str(id_borrador),
        "exito",
    )
    assert usuarios_que_tocaron_borrador(entorno.bd, id_borrador).usuarios == {
        entorno.editor.id_usuario,
        entorno.editor2.id_usuario,
    }
    # Se puede crear otro (con el mismo numero, pero otro id_version).
    otro = crear_borrador(entorno.bd, entorno.editor.id_usuario)
    assert otro != id_borrador


def test_una_publicada_no_se_descarta(entorno: Entorno) -> None:
    id_publicada = entorno.id_version(3)
    antes = _conteos(entorno)
    with pytest.raises(ErrorContenidoPanel) as error:
        descartar_borrador(
            entorno.bd, entorno.editor.id_usuario, id_publicada, _huella(entorno, id_publicada)
        )
    assert (error.value.codigo, error.value.mensaje) == (409, MENSAJE_SOLO_BORRADOR_SE_DESCARTA)
    assert _conteos(entorno) == antes
    assert auditoria(entorno.bd)[-1] == (
        entorno.editor.id_usuario,
        "eliminar",
        "version_recorrido",
        str(id_publicada),
        "rechazado",
    )


def test_descartar_exige_la_huella_vigente_y_el_rol(entorno: Entorno) -> None:
    id_borrador = crear_borrador(entorno.bd, entorno.editor.id_usuario)
    with pytest.raises(ErrorContenidoPanel) as error:
        descartar_borrador(entorno.bd, entorno.editor.id_usuario, id_borrador, "0" * 64)
    assert (error.value.codigo, error.value.mensaje) == (409, MENSAJE_BORRADOR_CAMBIO)
    assert error.value.conflicto
    with pytest.raises(ErrorContenidoPanel) as error:
        descartar_borrador(
            entorno.bd,
            entorno.publicador.id_usuario,
            id_borrador,
            _huella(entorno, id_borrador),
        )
    assert (error.value.codigo, error.value.mensaje) == (403, MENSAJE_SIN_PERMISO)
    with pytest.raises(ErrorContenidoPanel) as error:
        descartar_borrador(entorno.bd, entorno.editor.id_usuario, 999_999, "0" * 64)
    assert (error.value.codigo, error.value.mensaje) == (404, MENSAJE_SIN_VERSION)
    assert [f[4] for f in auditoria(entorno.bd) if f[1] == "eliminar"] == [
        "rechazado",
        "rechazado",
    ]  # el 404 no se audita
    assert _conteos(entorno)["version_recorrido"] == 2


def test_descartar_espera_a_una_edicion_en_curso_y_ve_el_cambio(entorno: Entorno) -> None:
    """Un guardado en curso (FOR SHARE) hace esperar al descarte (FOR UPDATE), que luego ve el
    cambio y no descarta nada."""
    id_borrador = crear_borrador(entorno.bd, entorno.editor.id_usuario)
    huella = _huella(entorno, id_borrador)
    editando = threading.Event()
    momentos: dict[str, float] = {}
    errores: list[int] = []

    def editar() -> None:
        with fabrica_sesiones()() as sesion:
            sesion.execute(
                text("SELECT estado FROM version_recorrido WHERE id_version = :v FOR SHARE"),
                {"v": id_borrador},
            )
            sesion.execute(
                text("UPDATE estacion SET nombre = 'cambiado' WHERE id_version = :v AND orden = 1"),
                {"v": id_borrador},
            )
            editando.set()
            time.sleep(0.5)
            sesion.commit()
            momentos["edicion"] = time.monotonic()

    def descartar() -> None:
        editando.wait(5)
        with fabrica_sesiones()() as sesion:
            try:
                descartar_borrador(sesion, entorno.editor2.id_usuario, id_borrador, huella)
            except ErrorContenidoPanel as error:
                errores.append(error.codigo)
            momentos["descarte"] = time.monotonic()

    hilos = [threading.Thread(target=editar), threading.Thread(target=descartar)]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join(20)
    assert errores == [409]
    assert momentos["descarte"] >= momentos["edicion"]
    assert _conteos(entorno)["version_recorrido"] == 2
