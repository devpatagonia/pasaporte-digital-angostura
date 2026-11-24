"""Migracion 0005 en la base: contenido solo en borrador, version publicada inmutable, un borrador.

- tg_contenido_solo_en_borrador (estacion, especie, insignia, desafio, opcion, estacion_especie):
  INSERT, UPDATE y DELETE solo si la version (o las dos versiones de la relacion) es borrador.
- tg_version_recorrido_inmutable: una publicada o retirada solo cambia de estado, no vuelve a
  borrador y no se borra.
- uq_version_recorrido_borrador: a lo sumo un borrador.
- TRUNCATE no dispara triggers de fila: las pruebas lo siguen usando para vaciar.

Cada prueba parte con el contenido vacio y la v3 cargada, y lo deja vacio al terminar (las demas
vuelven a cargar la v3 con la fixture `contenido`).
"""

import hashlib
import threading
import time
from collections.abc import Iterator
from pathlib import Path

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DataError, IntegrityError
from sqlalchemy.orm import Session

from app.bd import fabrica_sesiones
from app.cargar_contenido import cargar_archivo
from app.config import obtener_configuracion
from pruebas.conftest import vaciar_administracion
from pruebas.guardia_base import exigir_base_de_pruebas

RUTA_V3 = Path(obtener_configuracion().ruta_contenido)
SOLO_BORRADOR = "tg_contenido_solo_en_borrador"
INMUTABLE = "tg_version_recorrido_inmutable"
VACIAR = (
    "TRUNCATE version_recorrido, estacion, especie, estacion_especie, desafio, opcion, "
    "insignia, sesion_visita CASCADE"
)
ESTACIONES_DE = "SELECT id_estacion FROM estacion WHERE id_version = :v"
DESAFIOS_DE = f"SELECT id_desafio FROM desafio WHERE id_estacion IN ({ESTACIONES_DE})"


def _vaciar(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    vaciar_administracion(bd)
    bd.execute(text(VACIAR))
    bd.commit()


@pytest.fixture
def v3(bd: Session) -> Iterator[int]:
    """id_version de la v3 publicada (cargada por archivo)."""
    _vaciar(bd)
    cargar_archivo(bd, RUTA_V3)
    bd.rollback()
    yield bd.execute(text("SELECT id_version FROM version_recorrido")).scalar_one()
    _vaciar(bd)


def nuevo_borrador(bd: Session, numero: int = 50) -> int:
    return bd.execute(
        text(
            "INSERT INTO version_recorrido (numero, estado, origen) "
            "VALUES (:n, 'borrador', 'archivo') RETURNING id_version"
        ),
        {"n": numero},
    ).scalar_one()


def nueva_estacion(bd: Session, id_version: int, codigo: str = "EST-01") -> int:
    return bd.execute(
        text(
            "INSERT INTO estacion (id_version, codigo, nombre, tema, orden, pos_x, pos_y, "
            "autoguiada, texto, fuente) VALUES (:v, :c, 'n', 't', 1, 1, 1, true, 'x', 'f') "
            "RETURNING id_estacion"
        ),
        {"v": id_version, "c": codigo},
    ).scalar_one()


def nueva_especie(bd: Session, id_version: int, codigo: str = "ESP-01") -> int:
    return bd.execute(
        text(
            "INSERT INTO especie (id_version, codigo, nombre_comun, nombre_cientifico, grupo, "
            "descripcion) VALUES (:v, :c, 'n', 'c', 'flora', 'd') RETURNING id_especie"
        ),
        {"v": id_version, "c": codigo},
    ).scalar_one()


def _rechazo(error: pytest.ExceptionInfo[IntegrityError]) -> str | None:
    return error.value.orig.diag.constraint_name  # type: ignore[union-attr]


# ---------------------------------------------------------------------------
# Contenido de una version publicada: ni UPDATE, ni DELETE, ni INSERT
# ---------------------------------------------------------------------------
CAMBIOS_PUBLICADA = {
    "estacion": "UPDATE estacion SET nombre = 'x' WHERE id_version = :v",
    "especie": "UPDATE especie SET nombre_comun = 'x' WHERE id_version = :v",
    "insignia": "UPDATE insignia SET nombre = 'x' WHERE id_version = :v",
    "desafio": f"UPDATE desafio SET enunciado = 'x' WHERE id_estacion IN ({ESTACIONES_DE})",
    "opcion": f"UPDATE opcion SET texto = 'x' WHERE id_desafio IN ({DESAFIOS_DE})",
    "estacion_especie": (
        f"UPDATE estacion_especie SET id_especie = id_especie WHERE id_estacion IN "
        f"({ESTACIONES_DE})"
    ),
}
BORRADOS_PUBLICADA = {
    "opcion": f"DELETE FROM opcion WHERE id_desafio IN ({DESAFIOS_DE})",
    "estacion_especie": f"DELETE FROM estacion_especie WHERE id_estacion IN ({ESTACIONES_DE})",
    "insignia": "DELETE FROM insignia WHERE id_version = :v",
}
INSERCIONES_PUBLICADA = {
    "estacion": (
        "INSERT INTO estacion (id_version, codigo, nombre, tema, orden, pos_x, pos_y, autoguiada, "
        "texto, fuente) VALUES (:v, 'EST-99', 'n', 't', 99, 1, 1, true, 'x', 'f')"
    ),
    "especie": (
        "INSERT INTO especie (id_version, codigo, nombre_comun, nombre_cientifico, grupo, "
        "descripcion) VALUES (:v, 'ESP-99', 'n', 'c', 'flora', 'd')"
    ),
    "insignia": (
        "INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, umbral) "
        "VALUES (:v, 'INS-99', 'n', 'd', 'estaciones_visitadas', 1)"
    ),
    "desafio": (
        "INSERT INTO desafio (id_estacion, enunciado, retroalimentacion) SELECT id_estacion, "
        "'e', 'r' FROM estacion WHERE id_version = :v AND codigo = 'EST-08'"
    ),
    "opcion": (
        f"INSERT INTO opcion (id_desafio, orden, texto, es_correcta) SELECT id_desafio, 9, 't', "
        f"false FROM desafio WHERE id_desafio IN ({DESAFIOS_DE}) LIMIT 1"
    ),
    "estacion_especie": (
        "INSERT INTO estacion_especie (id_estacion, id_especie) SELECT e.id_estacion, "
        "s.id_especie FROM estacion e, especie s WHERE e.id_version = :v AND e.codigo = 'EST-08' "
        "AND s.id_version = :v LIMIT 1"
    ),
}


@pytest.mark.parametrize(
    "sql",
    [*CAMBIOS_PUBLICADA.values(), *BORRADOS_PUBLICADA.values(), *INSERCIONES_PUBLICADA.values()],
    ids=[
        *(f"update-{t}" for t in CAMBIOS_PUBLICADA),
        *(f"delete-{t}" for t in BORRADOS_PUBLICADA),
        *(f"insert-{t}" for t in INSERCIONES_PUBLICADA),
    ],
)
@pytest.mark.parametrize("estado", ["publicada", "retirada"])
def test_el_contenido_de_una_version_publicada_o_retirada_no_se_escribe(
    v3: int, bd: Session, sql: str, estado: str
) -> None:
    if estado == "retirada":
        bd.execute(text("UPDATE version_recorrido SET estado = 'retirada'"))
        bd.commit()
    exigir_base_de_pruebas(bd)  # algunas son DELETE
    with pytest.raises(IntegrityError) as error:
        bd.execute(text(sql), {"v": v3})
    assert _rechazo(error) == SOLO_BORRADOR
    assert error.value.orig.sqlstate == "23514"  # type: ignore[union-attr]
    bd.rollback()


def test_borrar_una_estacion_o_especie_publicada_tambien_se_rechaza(v3: int, bd: Session) -> None:
    # Sin hijos que lo impidan antes (el trigger corre antes de las claves foraneas).
    for sql in (
        "DELETE FROM estacion WHERE id_version = :v AND codigo = 'EST-08'",
        "DELETE FROM especie WHERE id_version = :v",
        f"DELETE FROM desafio WHERE id_estacion IN ({ESTACIONES_DE})",
    ):
        exigir_base_de_pruebas(bd)
        with pytest.raises(IntegrityError) as error:
            bd.execute(text(sql), {"v": v3})
        assert _rechazo(error) == SOLO_BORRADOR, sql
        bd.rollback()


def test_en_un_borrador_si_se_inserta_cambia_y_borra(v3: int, bd: Session) -> None:
    borrador = nuevo_borrador(bd)
    estacion = nueva_estacion(bd, borrador)
    especie = nueva_especie(bd, borrador)
    bd.execute(text("INSERT INTO estacion_especie VALUES (:e, :s)"), {"e": estacion, "s": especie})
    desafio = bd.execute(
        text(
            "INSERT INTO desafio (id_estacion, enunciado, retroalimentacion) "
            "VALUES (:e, 'e', 'r') RETURNING id_desafio"
        ),
        {"e": estacion},
    ).scalar_one()
    bd.execute(
        text(
            "INSERT INTO opcion (id_desafio, orden, texto, es_correcta) VALUES (:d, 1, 't', true)"
        ),
        {"d": desafio},
    )
    bd.execute(
        text(
            "INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, umbral) "
            "VALUES (:v, 'INS-01', 'n', 'd', 'estaciones_visitadas', 1)"
        ),
        {"v": borrador},
    )
    bd.commit()
    bd.execute(text("UPDATE estacion SET nombre = 'otro' WHERE id_estacion = :e"), {"e": estacion})
    bd.execute(text("UPDATE opcion SET texto = 'otro' WHERE id_desafio = :d"), {"d": desafio})
    bd.commit()
    for sql in (
        "DELETE FROM opcion WHERE id_desafio = :d",
        "DELETE FROM desafio WHERE id_desafio = :d",
        "DELETE FROM estacion_especie WHERE id_estacion = :e",
        "DELETE FROM estacion WHERE id_estacion = :e",
        "DELETE FROM especie WHERE id_especie = :s",
        "DELETE FROM insignia WHERE id_version = :v",
        "DELETE FROM version_recorrido WHERE id_version = :v",
    ):
        exigir_base_de_pruebas(bd)
        bd.execute(text(sql), {"d": desafio, "e": estacion, "s": especie, "v": borrador})
    bd.commit()
    assert bd.execute(text("SELECT count(*) FROM version_recorrido")).scalar_one() == 1


def test_la_relacion_no_cruza_versiones(v3: int, bd: Session) -> None:
    """Una estacion del borrador no se puede ligar a una especie de la version publicada."""
    borrador = nuevo_borrador(bd)
    estacion = nueva_estacion(bd, borrador)
    bd.commit()
    especie_publicada = bd.execute(
        text("SELECT id_especie FROM especie WHERE id_version = :v LIMIT 1"), {"v": v3}
    ).scalar_one()
    with pytest.raises(IntegrityError) as error:
        bd.execute(
            text("INSERT INTO estacion_especie VALUES (:e, :s)"),
            {"e": estacion, "s": especie_publicada},
        )
    assert _rechazo(error) == SOLO_BORRADOR
    bd.rollback()


def test_mover_una_estacion_de_version_se_rechaza(v3: int, bd: Session) -> None:
    borrador = nuevo_borrador(bd)
    estacion = nueva_estacion(bd, borrador, "EST-77")
    bd.commit()
    with pytest.raises(IntegrityError) as error:
        bd.execute(
            text("UPDATE estacion SET id_version = :p WHERE id_estacion = :e"),
            {"p": v3, "e": estacion},
        )
    assert _rechazo(error) == SOLO_BORRADOR
    bd.rollback()


# ---------------------------------------------------------------------------
# La version publicada o retirada solo cambia de estado
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    "sql",
    [
        "UPDATE version_recorrido SET estado = 'borrador'",
        "UPDATE version_recorrido SET numero = numero + 100",
        "UPDATE version_recorrido SET origen = 'panel', id_creador = NULL",
        "UPDATE version_recorrido SET publicada_en = now() - interval '1 day'",
        "DELETE FROM version_recorrido",
    ],
)
@pytest.mark.parametrize("estado", ["publicada", "retirada"])
def test_la_version_publicada_o_retirada_es_inmutable(
    v3: int, bd: Session, sql: str, estado: str
) -> None:
    if estado == "retirada":
        bd.execute(text("UPDATE version_recorrido SET estado = 'retirada'"))
        bd.commit()
    exigir_base_de_pruebas(bd)  # una es «DELETE FROM version_recorrido» sin WHERE
    with pytest.raises(IntegrityError) as error:
        bd.execute(text(sql))
    assert _rechazo(error) == INMUTABLE
    bd.rollback()


def test_retirar_solo_cambia_el_estado_y_la_retirada_no_vuelve_a_publicarse(
    v3: int, bd: Session
) -> None:
    """Migracion 0007 (P3): publicada -> retirada si; retirada es terminal."""
    bd.execute(text("UPDATE version_recorrido SET estado = 'retirada'"))
    bd.commit()
    with pytest.raises(IntegrityError) as error:
        bd.execute(text("UPDATE version_recorrido SET estado = 'publicada'"))
    assert _rechazo(error) == INMUTABLE
    bd.rollback()
    assert bd.execute(text("SELECT estado FROM version_recorrido")).scalar_one() == "retirada"


# ---------------------------------------------------------------------------
# Transiciones de estado (migracion 0007, P3): solo borrador -> publicada y publicada -> retirada
# ---------------------------------------------------------------------------
RETIRAR = "UPDATE version_recorrido SET estado = 'retirada' WHERE id_version = :v"
PAQUETE_50 = b'{"version": {"numero": 50}}'
PUBLICAR_50 = (
    "UPDATE version_recorrido SET estado = 'publicada', paquete = :p, tamano_bytes = :t, "
    "huella_sha256 = :h, publicada_en = now() WHERE id_version = :v"
)


def _con_paquete(id_version: int) -> dict[str, object]:
    return {
        "p": PAQUETE_50,
        "t": len(PAQUETE_50),
        "h": hashlib.sha256(PAQUETE_50).hexdigest(),
        "v": id_version,
    }


def _version_en(bd: Session, v3: int, estado: str) -> int:
    """id_version de una version en `estado`: un borrador nuevo, la v3 publicada o retirada."""
    if estado == "borrador":
        borrador = nuevo_borrador(bd)
        bd.commit()
        return borrador
    if estado == "retirada":
        bd.execute(text(RETIRAR), {"v": v3})
        bd.commit()
    return v3


@pytest.mark.parametrize(
    ("desde", "hacia"),
    [
        ("borrador", "retirada"),
        ("publicada", "borrador"),
        ("retirada", "publicada"),
        ("retirada", "borrador"),
    ],
)
def test_transiciones_de_estado_prohibidas_por_sql(
    v3: int, bd: Session, desde: str, hacia: str
) -> None:
    # retirada -> publicada: no queda otra publicada, asi que lo unico que lo impide es el trigger.
    version = _version_en(bd, v3, desde)
    with pytest.raises(IntegrityError) as error:
        # Con paquete, para que ningun CHECK lo rechace antes ni en lugar del trigger.
        bd.execute(
            text(
                "UPDATE version_recorrido SET estado = :e, paquete = coalesce(paquete, :p), "
                "tamano_bytes = coalesce(tamano_bytes, :t), "
                "huella_sha256 = coalesce(huella_sha256, :h) WHERE id_version = :v"
            ),
            {**_con_paquete(version), "e": hacia},
        )
    assert _rechazo(error) == INMUTABLE
    bd.rollback()
    estado = bd.execute(
        text("SELECT estado FROM version_recorrido WHERE id_version = :v"), {"v": version}
    ).scalar_one()
    assert estado == desde


def test_transiciones_de_estado_permitidas_por_sql(v3: int, bd: Session) -> None:
    borrador = nuevo_borrador(bd)
    bd.commit()
    bd.execute(text(RETIRAR), {"v": v3})
    bd.execute(text(PUBLICAR_50), _con_paquete(borrador))
    bd.commit()
    # Un UPDATE sin cambios no es una transicion (publicada -> publicada, retirada -> retirada).
    bd.execute(text("UPDATE version_recorrido SET estado = estado"))
    bd.commit()
    estados = dict(
        bd.execute(text("SELECT id_version, estado FROM version_recorrido")).tuples().all()
    )
    assert estados == {v3: "retirada", borrador: "publicada"}


# ---------------------------------------------------------------------------
# Observaciones de revision (migracion 0007): solo en un borrador; descartar las borra
# ---------------------------------------------------------------------------
def _usuario(bd: Session) -> int:
    return bd.execute(
        text(
            "INSERT INTO usuario_admin (correo, hash_contrasena, activo) "
            "VALUES ('observa@ejemplo.cl', 'x', true) RETURNING id_usuario"
        )
    ).scalar_one()


def _observar(bd: Session, id_version: int, autor: int, texto: str = "[PRUEBA] revisar") -> int:
    return bd.execute(
        text(
            "INSERT INTO observacion_revision (id_version, id_autor, texto) "
            "VALUES (:v, :a, :t) RETURNING id_observacion"
        ),
        {"v": id_version, "a": autor, "t": texto},
    ).scalar_one()


def _observaciones(bd: Session) -> int:
    bd.rollback()
    return bd.execute(text("SELECT count(*) FROM observacion_revision")).scalar_one()


@pytest.mark.parametrize("estado", ["publicada", "retirada"])
def test_una_observacion_solo_se_agrega_a_un_borrador(v3: int, bd: Session, estado: str) -> None:
    autor = _usuario(bd)
    bd.commit()
    version = _version_en(bd, v3, estado)
    with pytest.raises(IntegrityError) as error:
        _observar(bd, version, autor)
    assert _rechazo(error) == SOLO_BORRADOR
    bd.rollback()
    assert _observaciones(bd) == 0


def test_la_observacion_no_es_vacia_ni_supera_2000_caracteres(v3: int, bd: Session) -> None:
    autor = _usuario(bd)
    borrador = nuevo_borrador(bd)
    bd.commit()
    with pytest.raises(IntegrityError, match="ck_observacion_revision_texto"):
        _observar(bd, borrador, autor, "   ")
    bd.rollback()
    with pytest.raises(DataError):
        _observar(bd, borrador, autor, "x" * 2001)
    bd.rollback()
    _observar(bd, borrador, autor, "x" * 2000)
    bd.commit()
    assert _observaciones(bd) == 1


def test_descartar_el_borrador_borra_sus_observaciones_en_cascada(v3: int, bd: Session) -> None:
    autor = _usuario(bd)
    borrador = nuevo_borrador(bd)
    _observar(bd, borrador, autor)
    _observar(bd, borrador, autor, "[PRUEBA] otra")
    bd.commit()
    exigir_base_de_pruebas(bd)
    bd.execute(text("DELETE FROM version_recorrido WHERE id_version = :v"), {"v": borrador})
    bd.commit()
    assert _observaciones(bd) == 0


def test_un_borrador_con_observaciones_no_se_publica_sin_borrarlas(v3: int, bd: Session) -> None:
    """La base lo exige (P2): publicar borra las observaciones en la misma transaccion."""
    autor = _usuario(bd)
    borrador = nuevo_borrador(bd)
    observacion = _observar(bd, borrador, autor)
    bd.commit()
    bd.execute(text(RETIRAR), {"v": v3})
    with pytest.raises(IntegrityError) as error:
        bd.execute(text(PUBLICAR_50), _con_paquete(borrador))
    assert _rechazo(error) == INMUTABLE
    bd.rollback()
    # Borrandolas antes, en la misma transaccion, si se publica; despues ya no se tocan.
    exigir_base_de_pruebas(bd)
    bd.execute(text("DELETE FROM observacion_revision WHERE id_version = :v"), {"v": borrador})
    bd.execute(text(RETIRAR), {"v": v3})
    bd.execute(text(PUBLICAR_50), _con_paquete(borrador))
    bd.commit()
    assert _observaciones(bd) == 0
    with pytest.raises(IntegrityError) as error:
        bd.execute(
            text(
                "INSERT INTO observacion_revision (id_observacion, id_version, id_autor, texto) "
                "OVERRIDING SYSTEM VALUE VALUES (:o, :v, :a, 'x')"
            ),
            {"o": observacion, "v": borrador, "a": autor},
        )
    assert _rechazo(error) == SOLO_BORRADOR
    bd.rollback()


def test_un_solo_borrador(v3: int, bd: Session) -> None:
    nuevo_borrador(bd, 50)
    bd.commit()
    with pytest.raises(IntegrityError) as error:
        nuevo_borrador(bd, 51)
    assert _rechazo(error) == "uq_version_recorrido_borrador"
    bd.rollback()


@pytest.mark.parametrize(
    "sql",
    [
        "UPDATE version_recorrido SET origen = 'panel' WHERE id_version = :b",
        "UPDATE version_recorrido SET id_creador = 999999 WHERE id_version = :b",
    ],
)
def test_un_borrador_no_cambia_de_origen_ni_de_creador(v3: int, bd: Session, sql: str) -> None:
    """Migracion 0006: la rama del borrador tambien fija origen e id_creador."""
    borrador = nuevo_borrador(bd)
    bd.commit()
    with pytest.raises(IntegrityError) as error:
        bd.execute(text(sql), {"b": borrador})
    assert _rechazo(error) == INMUTABLE
    bd.rollback()
    # El resto del borrador si cambia (p. ej. su numero).
    bd.execute(
        text("UPDATE version_recorrido SET numero = 51 WHERE id_version = :b"), {"b": borrador}
    )
    bd.commit()


def test_los_triggers_no_se_dejan_suplantar_por_una_tabla_temporal(v3: int, bd: Session) -> None:
    """Migracion 0006: search_path fijo. Una tabla temporal version_recorrido (pg_temp va primero
    por omision) diria «borrador» para la publicada; el trigger debe seguir leyendo la real."""
    bd.execute(text("CREATE TEMP TABLE version_recorrido (id_version integer, estado text)"))
    bd.execute(text("INSERT INTO version_recorrido VALUES (:v, 'borrador')"), {"v": v3})
    with pytest.raises(IntegrityError) as error:
        bd.execute(text("UPDATE public.estacion SET nombre = 'x' WHERE id_version = :v"), {"v": v3})
    assert _rechazo(error) == SOLO_BORRADOR
    bd.rollback()  # la tabla temporal se crea en la transaccion y se va con el rollback


def test_las_funciones_de_los_triggers_fijan_search_path(bd: Session) -> None:
    configuracion = dict(
        bd.execute(
            text(
                "SELECT proname, array_to_string(proconfig, ';') FROM pg_proc WHERE proname IN "
                "('contenido_versiones', 'tg_contenido_solo_en_borrador', "
                "'tg_version_recorrido_inmutable')"
            )
        )
        .tuples()
        .all()
    )
    bd.rollback()
    assert set(configuracion) == {
        "contenido_versiones",
        "tg_contenido_solo_en_borrador",
        "tg_version_recorrido_inmutable",
    }
    assert all(c == "search_path=public, pg_temp" for c in configuracion.values()), configuracion


def test_truncate_no_lo_detienen_los_triggers(v3: int, bd: Session) -> None:
    exigir_base_de_pruebas(bd)
    bd.execute(text(VACIAR))
    bd.commit()
    assert bd.execute(text("SELECT count(*) FROM estacion")).scalar_one() == 0


# ---------------------------------------------------------------------------
# Una edicion espera a la publicacion en curso (FOR UPDATE) y luego se rechaza
# ---------------------------------------------------------------------------
def test_la_edicion_espera_a_la_publicacion_en_curso_y_luego_se_rechaza(
    v3: int, bd: Session
) -> None:
    borrador = nuevo_borrador(bd)
    nueva_estacion(bd, borrador)
    bd.commit()
    tomado = threading.Event()
    eventos: list[tuple[str, float]] = []
    errores: list[str | None] = []
    crudo = b'{"version": {"numero": 50}}'

    def publicar() -> None:
        with fabrica_sesiones()() as sesion:
            sesion.execute(
                text("SELECT 1 FROM version_recorrido WHERE id_version = :v FOR UPDATE"),
                {"v": borrador},
            )
            tomado.set()
            time.sleep(0.5)
            sesion.execute(
                text("UPDATE version_recorrido SET estado = 'retirada' WHERE id_version = :v"),
                {"v": v3},
            )
            sesion.execute(
                text(
                    "UPDATE version_recorrido SET estado = 'publicada', paquete = :p, "
                    "tamano_bytes = :t, huella_sha256 = :h, publicada_en = now() "
                    "WHERE id_version = :v"
                ),
                {
                    "p": crudo,
                    "t": len(crudo),
                    "h": hashlib.sha256(crudo).hexdigest(),
                    "v": borrador,
                },
            )
            sesion.commit()
            eventos.append(("publicada", time.monotonic()))

    def editar() -> None:
        tomado.wait(5)
        with fabrica_sesiones()() as sesion:
            inicio = time.monotonic()
            eventos.append(("edicion_inicia", inicio))
            try:
                sesion.execute(
                    text("UPDATE estacion SET nombre = 'y' WHERE id_version = :v"),
                    {"v": borrador},
                )
                sesion.commit()
                errores.append(None)
            except IntegrityError as error:
                sesion.rollback()
                errores.append(error.orig.diag.constraint_name)  # type: ignore[union-attr]
            eventos.append(("edicion_termina", time.monotonic()))

    hilos = [threading.Thread(target=publicar), threading.Thread(target=editar)]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join(10)
    momentos = dict(eventos)
    assert errores == [SOLO_BORRADOR]
    # La edicion espero a que la publicacion confirmara, y recien entonces se rechazo.
    assert momentos["edicion_termina"] >= momentos["publicada"]
    assert (
        bd.execute(
            text("SELECT nombre FROM estacion WHERE id_version = :v"), {"v": borrador}
        ).scalar_one()
        == "n"
    )
