"""Publicar el borrador (HU17, CU-15, parte 6c): servicio app/servicio_publicacion.py.

CP-14 (el editor intenta publicar) y CP-15 (publicacion valida) por servicio; las negativas (P11,
historial incompleto, huella revisada, completitud, R4, tope, lock_timeout), la concurrencia con
hilos, la inmutabilidad posterior, RN01 en el servidor y los bytes identicos entre la carga por
archivo y el panel. Cada prueba parte de la v3 publicada (con imagen en EST-01 y ESP-01) y termina
sin contenido, borradores ni administracion (fixture `entorno`).
"""

import copy
import json
import threading
import time
from collections.abc import Callable, Iterator
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import contenido as modulo_contenido
from app import reloj, servicio_publicacion
from app.bd import fabrica_sesiones
from app.cargar_contenido import cargar_paquete
from app.contenido import generar_paquete, huella_version, leer_version
from app.contenido_campos import (
    DatosDesafio,
    DatosEspecie,
    DatosEstacion,
    DatosImagenFormulario,
    DatosInsignia,
    DatosOpcion,
)
from app.imagenes import validar_y_sanear
from app.servicio_contenido import (
    MENSAJE_HISTORIAL_INCOMPLETO,
    MENSAJE_NO_ES_BORRADOR,
    MENSAJE_SEPARACION_FUNCIONES,
    MENSAJE_SOLO_BORRADOR_SE_DESCARTA,
    ErrorContenidoPanel,
    crear_borrador,
    crear_especie,
    crear_estacion,
    crear_insignia,
    descartar_borrador,
    editar_insignia,
)
from app.servicio_publicacion import (
    MENSAJE_BORRADOR_CAMBIO,
    MENSAJE_CAMBIOS_EN_CURSO,
    MENSAJE_SIN_PERMISO_PUBLICAR,
    MENSAJE_SOLO_BORRADOR_SE_PUBLICA,
    Publicacion,
    mensaje_incompleto,
    publicar_borrador,
)
from pruebas.conftest import SesionPrueba
from pruebas.contenido_ayuda import RUTA_V3, Entorno, auditoria, vaciar_contenido
from pruebas.guardia_base import exigir_base_de_pruebas
from pruebas.panel_ayuda import UsuarioPrueba, crear_usuario

INSIGNIA = DatosInsignia("[PRUEBA] Explorador", "[PRUEBA] Visita dos", "estaciones_visitadas", 2)


# ---------------------------------------------------------------------------
# Ayudantes
# ---------------------------------------------------------------------------
def _borrador(entorno: Entorno) -> int:
    """Borrador (v4) creado por el editor y cambiado por editor2."""
    pk = crear_borrador(entorno.bd, entorno.editor.id_usuario)
    crear_insignia(entorno.bd, entorno.editor2.id_usuario, pk, "INS-09", INSIGNIA)
    return pk


def _huella(bd: Session, id_version: int) -> str:
    bd.rollback()
    contenido = leer_version(bd, id_version)
    assert contenido is not None
    return huella_version(contenido)


def _version(bd: Session, id_version: int) -> dict[str, Any]:
    bd.rollback()
    fila = bd.execute(
        text(
            "SELECT numero, estado, id_creador, id_publicador, huella_sha256, tamano_bytes, "
            "paquete, publicada_en FROM version_recorrido WHERE id_version = :v"
        ),
        {"v": id_version},
    ).one()
    return dict(fila._mapping)


def _estados(bd: Session) -> dict[int, str]:
    bd.rollback()
    filas = bd.execute(text("SELECT numero, estado FROM version_recorrido")).tuples().all()
    return {numero: estado for numero, estado in filas}


def _rechazo(
    bd: Session,
    actor: UsuarioPrueba,
    pk: int,
    huella: str,
    codigo: int,
    mensaje: str,
) -> ErrorContenidoPanel:
    """Publicar se niega con (codigo, mensaje), se audita como rechazado y no cambia nada."""
    antes = (_estados(bd), len(auditoria(bd)))
    with pytest.raises(ErrorContenidoPanel) as error:
        publicar_borrador(bd, actor.id_usuario, pk, huella)
    assert (error.value.codigo, error.value.mensaje) == (codigo, mensaje)
    assert _estados(bd) == antes[0]
    filas = auditoria(bd)
    assert len(filas) == antes[1] + 1
    assert filas[-1] == (actor.id_usuario, "publicar", "version_recorrido", str(pk), "rechazado")
    return error.value


@pytest.fixture
def ambos(entorno: Entorno) -> UsuarioPrueba:
    """Una cuenta con los roles editor y publicador."""
    return crear_usuario(
        entorno.bd, "ambos@ejemplo.cl", ("editor", "publicador"), hash_contrasena="x"
    )


# ---------------------------------------------------------------------------
# CP-15 y CP-14 por servicio
# ---------------------------------------------------------------------------
def test_cp15_publicacion_valida(entorno: Entorno, cliente: TestClient) -> None:
    bd = entorno.bd
    v3 = entorno.id_version(3)
    pk = _borrador(entorno)
    huella = _huella(bd, pk)
    # Una observacion pendiente se borra al publicar (P2).
    bd.execute(
        text(
            "INSERT INTO observacion_revision (id_version, id_autor, texto) "
            "VALUES (:v, :a, '[PRUEBA] revisar EST-03')"
        ),
        {"v": pk, "a": entorno.publicador.id_usuario},
    )
    bd.commit()

    resultado = publicar_borrador(bd, entorno.publicador.id_usuario, pk, huella)

    publicada = _version(bd, pk)
    contenido = leer_version(bd, pk)
    assert contenido is not None
    paquete = generar_paquete(contenido)
    assert resultado == Publicacion(pk, 4, huella, len(paquete), retirada=3)
    assert publicada["estado"] == "publicada" and publicada["numero"] == 4
    assert bytes(publicada["paquete"]) == paquete
    # La huella publicada es la que el publicador reviso.
    assert publicada["huella_sha256"] == huella and publicada["tamano_bytes"] == len(paquete)
    assert publicada["id_publicador"] == entorno.publicador.id_usuario
    assert publicada["id_creador"] == entorno.editor.id_usuario
    assert publicada["publicada_en"] is not None
    assert _estados(bd) == {3: "retirada", 4: "publicada"}
    assert bd.execute(text("SELECT count(*) FROM observacion_revision")).scalar_one() == 0
    assert auditoria(bd)[-2:] == [
        (entorno.publicador.id_usuario, "retirar", "version_recorrido", str(v3), "exito"),
        (entorno.publicador.id_usuario, "publicar", "version_recorrido", str(pk), "exito"),
    ]
    vigente = cliente.get("/api/v1/version-vigente").json()
    assert vigente == {"numero": 4, "tamano_bytes": len(paquete), "sha256": huella}
    respuesta = cliente.get("/api/v1/versiones/4/paquete")
    assert respuesta.content == paquete
    assert respuesta.headers["content-type"] == "application/json; charset=utf-8"


def test_cp15_sin_publicada_tambien_publica(entorno: Entorno) -> None:
    bd = entorno.bd
    exigir_base_de_pruebas(bd)
    bd.execute(
        text(
            "TRUNCATE version_recorrido, estacion, especie, estacion_especie, desafio, "
            "opcion, insignia, sesion_visita CASCADE"
        )
    )
    bd.commit()
    pk = crear_borrador(bd, entorno.editor.id_usuario)  # vacio, numero 1
    cargado = json.loads(RUTA_V3.read_bytes())
    _llenar(bd, entorno.editor.id_usuario, pk, cargado)
    resultado = publicar_borrador(bd, entorno.publicador.id_usuario, pk, _huella(bd, pk))
    assert (resultado.numero, resultado.retirada) == (1, None)
    assert _estados(bd) == {1: "publicada"}


def test_publicada_en_y_la_auditoria_usan_un_solo_reloj(
    entorno: Entorno, monkeypatch: pytest.MonkeyPatch
) -> None:
    """M2: publicada_en y las filas «retirar» y «publicar» llevan la misma hora, de reloj.ahora().

    El reloj falso avanza un segundo en cada lectura: si se leyera dos veces (o se usara now() de
    la base para publicada_en), las tres horas no coincidirian.
    """
    bd = entorno.bd
    v3 = entorno.id_version(3)
    pk = _borrador(entorno)
    huella = _huella(bd, pk)
    inicio = reloj.ahora()
    lecturas: list[datetime] = []

    def avanza() -> datetime:
        lecturas.append(inicio + timedelta(seconds=len(lecturas) + 1))
        return lecturas[-1]

    monkeypatch.setattr(reloj, "ahora", avanza)
    publicar_borrador(bd, entorno.publicador.id_usuario, pk, huella)
    monkeypatch.undo()

    publicada_en = _version(bd, pk)["publicada_en"]
    filas = dict(
        bd.execute(
            text(
                "SELECT accion, ocurrido_en FROM registro_auditoria WHERE resultado = 'exito' "
                "AND ((accion = 'publicar' AND id_entidad = :pk) "
                "OR (accion = 'retirar' AND id_entidad = :v3))"
            ),
            {"pk": str(pk), "v3": str(v3)},
        )
        .tuples()
        .all()
    )
    assert filas == {"retirar": publicada_en, "publicar": publicada_en}
    assert publicada_en in lecturas  # viene del reloj de la app, no de now() de la base


def test_cp14_el_editor_no_puede_publicar(entorno: Entorno) -> None:
    bd = entorno.bd
    pk = _borrador(entorno)
    _rechazo(bd, entorno.editor, pk, _huella(bd, pk), 403, MENSAJE_SIN_PERMISO_PUBLICAR)
    for actor in (entorno.administrador, entorno.encargado):
        _rechazo(bd, actor, pk, _huella(bd, pk), 403, MENSAJE_SIN_PERMISO_PUBLICAR)


def test_un_publicador_desactivado_no_publica(entorno: Entorno) -> None:
    bd = entorno.bd
    pk = _borrador(entorno)
    bd.execute(
        text("UPDATE usuario_admin SET activo = false WHERE id_usuario = :u"),
        {"u": entorno.publicador.id_usuario},
    )
    bd.commit()
    _rechazo(bd, entorno.publicador, pk, _huella(bd, pk), 403, MENSAJE_SIN_PERMISO_PUBLICAR)


# ---------------------------------------------------------------------------
# P11: quien creo o edito el borrador no lo publica
# ---------------------------------------------------------------------------
def test_p11_quien_creo_el_borrador_no_lo_publica(entorno: Entorno, ambos: UsuarioPrueba) -> None:
    bd = entorno.bd
    pk = crear_borrador(bd, ambos.id_usuario)
    _rechazo(bd, ambos, pk, _huella(bd, pk), 403, MENSAJE_SEPARACION_FUNCIONES)


def test_p11_quien_edito_despues_no_lo_publica(entorno: Entorno, ambos: UsuarioPrueba) -> None:
    bd = entorno.bd
    pk = _borrador(entorno)
    editar_insignia(
        bd,
        ambos.id_usuario,
        pk,
        "INS-09",
        DatosInsignia("[PRUEBA] Otro nombre", INSIGNIA.descripcion, INSIGNIA.tipo_regla, 2),
        _huella_insignia(bd, pk, "INS-09"),
    )
    _rechazo(bd, ambos, pk, _huella(bd, pk), 403, MENSAJE_SEPARACION_FUNCIONES)
    # Otro publicador que no lo toco si puede.
    publicar_borrador(bd, entorno.publicador.id_usuario, pk, _huella(bd, pk))


def test_p11_un_rechazo_no_cuenta_como_haber_tocado(entorno: Entorno, ambos: UsuarioPrueba) -> None:
    bd = entorno.bd
    pk = _borrador(entorno)
    # Un cambio rechazado (codigo repetido) y una publicacion rechazada (huella vieja) de «ambos».
    with pytest.raises(ErrorContenidoPanel):
        crear_insignia(bd, ambos.id_usuario, pk, "INS-09", INSIGNIA)
    _rechazo(bd, ambos, pk, "0" * 64, 409, MENSAJE_BORRADOR_CAMBIO)
    assert [f[4] for f in auditoria(bd) if f[0] == ambos.id_usuario] == ["rechazado"] * 2
    publicar_borrador(bd, ambos.id_usuario, pk, _huella(bd, pk))
    assert _estados(bd)[4] == "publicada"


def test_p11_la_base_respalda_la_separacion_de_funciones(
    entorno: Entorno, ambos: UsuarioPrueba, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Si la comprobacion por auditoria fallara, el CHECK de la base lo impide (mismo mensaje)."""
    from app.servicio_contenido import TocaronBorrador

    bd = entorno.bd
    pk = crear_borrador(bd, ambos.id_usuario)
    monkeypatch.setattr(
        servicio_publicacion,
        "usuarios_que_tocaron_borrador",
        lambda _bd, _v: TocaronBorrador(frozenset(), historial_completo=True),
    )
    _rechazo(bd, ambos, pk, _huella(bd, pk), 403, MENSAJE_SEPARACION_FUNCIONES)


def test_historial_incompleto_falla_cerrado(entorno: Entorno) -> None:
    """Sin la fila «crear» del borrador (purgada a los 90 dias) no se publica."""
    bd = entorno.bd
    pk = _borrador(entorno)
    bd.rollback()
    exigir_base_de_pruebas(bd)
    borradas = bd.execute(
        text(
            "DELETE FROM registro_auditoria WHERE accion = 'crear' AND "
            "entidad = 'version_recorrido' AND id_entidad = :v"
        ),
        {"v": str(pk)},
    ).rowcount
    bd.commit()
    assert borradas == 1
    # Ni siquiera alguien que no figura en lo que queda de la auditoria.
    _rechazo(bd, entorno.publicador, pk, _huella(bd, pk), 409, MENSAJE_HISTORIAL_INCOMPLETO)


# ---------------------------------------------------------------------------
# Huella revisada, completitud, R4 y tope
# ---------------------------------------------------------------------------
def _huella_insignia(bd: Session, pk: int, codigo: str) -> str:
    from app.contenido import huella_insignia

    bd.rollback()
    contenido = leer_version(bd, pk)
    assert contenido is not None
    insignia = contenido.insignia(codigo)
    assert insignia is not None
    return huella_insignia(insignia)


def test_solo_se_publica_lo_revisado(entorno: Entorno) -> None:
    bd = entorno.bd
    pk = _borrador(entorno)
    revisada = _huella(bd, pk)
    # Otro editor cambia el borrador despues de la revision.
    editar_insignia(
        bd,
        entorno.editor2.id_usuario,
        pk,
        "INS-09",
        DatosInsignia("[PRUEBA] Cambio tardío", INSIGNIA.descripcion, INSIGNIA.tipo_regla, 2),
        _huella_insignia(bd, pk, "INS-09"),
    )
    error = _rechazo(bd, entorno.publicador, pk, revisada, 409, MENSAJE_BORRADOR_CAMBIO)
    assert error.conflicto
    for huella in ("", "x", "0" * 64, revisada.upper()):
        _rechazo(bd, entorno.publicador, pk, huella, 409, MENSAJE_BORRADOR_CAMBIO)
    publicar_borrador(bd, entorno.publicador.id_usuario, pk, _huella(bd, pk))


def test_un_borrador_incompleto_no_se_publica(entorno: Entorno) -> None:
    bd = entorno.bd
    pk = _borrador(entorno)
    mal = DatosInsignia("[PRUEBA] Recorrido", "[PRUEBA] Todo", "recorrido_completo", 3)
    crear_insignia(bd, entorno.editor.id_usuario, pk, "INS-10", mal)
    _rechazo(bd, entorno.publicador, pk, _huella(bd, pk), 409, mensaje_incompleto(1))
    assert mensaje_incompleto(2) == (
        "El borrador está incompleto (2 puntos por resolver). No se publicó nada."
    )


def test_r4_el_numero_del_borrador_debe_ser_mayor_que_el_publicado(entorno: Entorno) -> None:
    bd = entorno.bd
    pk = _borrador(entorno)
    bd.execute(text("UPDATE version_recorrido SET numero = 2 WHERE id_version = :v"), {"v": pk})
    bd.commit()
    _rechazo(
        bd,
        entorno.publicador,
        pk,
        _huella(bd, pk),
        409,
        "El número del borrador (2) debe ser mayor que el de la versión publicada (3). "
        "No se publicó nada.",
    )


def test_el_tope_de_80_mb(entorno: Entorno, monkeypatch: pytest.MonkeyPatch) -> None:
    bd = entorno.bd
    pk = _borrador(entorno)
    monkeypatch.setattr(modulo_contenido, "TAMANO_MAXIMO_PAQUETE", 1000)
    with pytest.raises(ErrorContenidoPanel) as error:
        publicar_borrador(bd, entorno.publicador.id_usuario, pk, _huella(bd, pk))
    assert error.value.codigo == 409
    assert "supera el máximo de 0 MB (RNF12). No se publicó nada." in error.value.mensaje
    assert auditoria(bd)[-1][1:] == ("publicar", "version_recorrido", str(pk), "rechazado")
    assert _estados(bd) == {3: "publicada", 4: "borrador"}


def test_publicar_lo_que_ya_no_es_borrador_y_lo_que_no_existe(entorno: Entorno) -> None:
    bd = entorno.bd
    v3 = entorno.id_version(3)
    _rechazo(bd, entorno.publicador, v3, _huella(bd, v3), 409, MENSAJE_SOLO_BORRADOR_SE_PUBLICA)
    # Lo que no existe es 404 y no se audita (C4).
    antes = len(auditoria(bd))
    with pytest.raises(ErrorContenidoPanel) as error:
        publicar_borrador(bd, entorno.publicador.id_usuario, 999_999, "0" * 64)
    assert error.value.codigo == 404
    assert len(auditoria(bd)) == antes


def test_lock_timeout_da_409_auditado(entorno: Entorno, monkeypatch: pytest.MonkeyPatch) -> None:
    assert servicio_publicacion.LOCK_TIMEOUT == "5s"
    monkeypatch.setattr(servicio_publicacion, "LOCK_TIMEOUT", "300ms")
    bd = entorno.bd
    pk = _borrador(entorno)
    huella = _huella(bd, pk)
    with fabrica_sesiones()() as otra:
        # Otra transaccion con el borrador tomado (como un descarte en curso).
        otra.execute(
            text("SELECT 1 FROM version_recorrido WHERE id_version = :v FOR UPDATE"), {"v": pk}
        )
        inicio = time.monotonic()
        _rechazo(bd, entorno.publicador, pk, huella, 409, MENSAJE_CAMBIOS_EN_CURSO)
        assert time.monotonic() - inicio < 3
        otra.rollback()
    publicar_borrador(bd, entorno.publicador.id_usuario, pk, huella)


# ---------------------------------------------------------------------------
# Despues de publicar: inmutable; RN01 en el servidor
# ---------------------------------------------------------------------------
def test_la_version_publicada_queda_inmutable(entorno: Entorno) -> None:
    bd = entorno.bd
    pk = _borrador(entorno)
    huella_insignia = _huella_insignia(bd, pk, "INS-09")
    publicar_borrador(bd, entorno.publicador.id_usuario, pk, _huella(bd, pk))
    with pytest.raises(ErrorContenidoPanel) as error:
        editar_insignia(
            bd,
            entorno.editor.id_usuario,
            pk,
            "INS-09",
            DatosInsignia("[PRUEBA] x", INSIGNIA.descripcion, INSIGNIA.tipo_regla, 2),
            huella_insignia,
        )
    assert (error.value.codigo, error.value.mensaje) == (409, MENSAJE_NO_ES_BORRADOR)
    with pytest.raises(ErrorContenidoPanel) as error:
        descartar_borrador(bd, entorno.editor.id_usuario, pk, _huella(bd, pk))
    assert error.value.mensaje == MENSAJE_SOLO_BORRADOR_SE_DESCARTA
    for sql in (
        "UPDATE estacion SET nombre = 'x' WHERE id_version = :v",
        "UPDATE version_recorrido SET huella_sha256 = repeat('0', 64) WHERE id_version = :v",
        "UPDATE version_recorrido SET estado = 'borrador' WHERE id_version = :v",
    ):
        with pytest.raises(IntegrityError):
            bd.execute(text(sql), {"v": pk})
        bd.rollback()
    # Publicar otra vez lo mismo: ya no es borrador.
    _rechazo(bd, entorno.publicador, pk, _huella(bd, pk), 409, MENSAJE_SOLO_BORRADOR_SE_PUBLICA)


def test_rn01_una_sesion_en_la_version_anterior_sigue_valida(
    entorno: Entorno, cliente: TestClient
) -> None:
    bd = entorno.bd
    sesion = SesionPrueba(cliente, 3)
    pk = _borrador(entorno)
    publicar_borrador(bd, entorno.publicador.id_usuario, pk, _huella(bd, pk))
    respuesta = sesion.enviar([sesion.visita("EST-01"), sesion.respuesta("EST-02", 1, True)])
    assert respuesta.status_code == 200
    assert respuesta.json()["rechazados"] == []
    # La visita quedo en la estacion de la v3 (la de la sesion), no en la de la v4.
    bd.rollback()
    version_de_la_visita = bd.execute(
        text(
            "SELECT e.id_version FROM visita_estacion v JOIN estacion e USING (id_estacion) "
            "WHERE v.uuid_sesion = :s"
        ),
        {"s": sesion.uuid},
    ).scalar_one()
    assert version_de_la_visita == entorno.id_version(3)
    # Una sesion nueva puede ligarse a la retirada (RN01) y a la nueva.
    for numero in (3, 4):
        SesionPrueba(cliente, numero)


# ---------------------------------------------------------------------------
# Concurrencia (hilos)
# ---------------------------------------------------------------------------
def _en_hilos(*tareas: Callable[[], None]) -> None:
    hilos = [threading.Thread(target=t) for t in tareas]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join(30)
    assert not any(h.is_alive() for h in hilos)


def test_dos_publicadores_a_la_vez_publican_una_sola_vez(entorno: Entorno) -> None:
    bd = entorno.bd
    otro = crear_usuario(bd, "publicador2@ejemplo.cl", ("publicador",), hash_contrasena="x")
    pk = _borrador(entorno)
    huella = _huella(bd, pk)
    barrera = threading.Barrier(2)
    resultados: list[object] = []

    def publicar(id_actor: int) -> Callable[[], None]:
        def tarea() -> None:
            with fabrica_sesiones()() as sesion:
                barrera.wait(5)
                try:
                    resultados.append(publicar_borrador(sesion, id_actor, pk, huella).numero)
                except ErrorContenidoPanel as error:
                    resultados.append(error.mensaje)

        return tarea

    _en_hilos(publicar(entorno.publicador.id_usuario), publicar(otro.id_usuario))
    assert sorted(resultados, key=str) == sorted([4, MENSAJE_SOLO_BORRADOR_SE_PUBLICA], key=str)
    assert _estados(bd) == {3: "retirada", 4: "publicada"}
    # (la carga de la v3 por archivo tambien audita «publicar», sin usuario)
    publicaciones = [f[4] for f in auditoria(bd) if f[1] == "publicar" and f[0] is not None]
    assert sorted(publicaciones) == ["exito", "rechazado"]
    assert [f[1] for f in auditoria(bd)].count("retirar") == 1


@pytest.fixture
def publicacion_en_pausa(
    entorno: Entorno, monkeypatch: pytest.MonkeyPatch
) -> Iterator[tuple[int, threading.Event, threading.Event, list[object]]]:
    """Una publicacion que se detiene 0,8 s con todos sus bloqueos tomados.

    Devuelve (pk, tomada, terminada, resultado): `tomada` se activa cuando ya tiene los bloqueos;
    `terminada`, cuando confirmo. La pausa va en `revisar` (despues de tomar los bloqueos).
    """
    bd = entorno.bd
    pk = _borrador(entorno)
    huella = _huella(bd, pk)
    tomada, terminada = threading.Event(), threading.Event()
    resultado: list[object] = []
    revisar_real = servicio_publicacion.revisar

    def revisar_lento(contenido: Any) -> Any:
        tomada.set()
        time.sleep(0.8)
        return revisar_real(contenido)

    monkeypatch.setattr(servicio_publicacion, "revisar", revisar_lento)

    def publicar() -> None:
        with fabrica_sesiones()() as sesion:
            try:
                resultado.append(
                    publicar_borrador(sesion, entorno.publicador.id_usuario, pk, huella)
                )
            except ErrorContenidoPanel as error:
                resultado.append(error)
        terminada.set()

    hilo = threading.Thread(target=publicar)
    hilo.start()
    assert tomada.wait(10)
    yield pk, tomada, terminada, resultado
    hilo.join(30)


def test_publicar_y_guardar_a_la_vez(entorno: Entorno, publicacion_en_pausa) -> None:
    """El guardado espera a la publicacion (FOR SHARE contra FOR UPDATE) y luego se rechaza."""
    pk, _tomada, terminada, resultado = publicacion_en_pausa
    with fabrica_sesiones()() as sesion, pytest.raises(ErrorContenidoPanel) as error:
        editar_insignia(
            sesion,
            entorno.editor2.id_usuario,
            pk,
            "INS-09",
            DatosInsignia("[PRUEBA] Tarde", INSIGNIA.descripcion, INSIGNIA.tipo_regla, 2),
            "0" * 64,
        )
    assert terminada.is_set()  # espero a que la publicacion confirmara
    assert (error.value.codigo, error.value.mensaje) == (409, MENSAJE_NO_ES_BORRADOR)
    assert isinstance(resultado[0], Publicacion)


def test_publicar_y_descartar_a_la_vez(entorno: Entorno, publicacion_en_pausa) -> None:
    pk, _tomada, terminada, resultado = publicacion_en_pausa
    with fabrica_sesiones()() as sesion, pytest.raises(ErrorContenidoPanel) as error:
        descartar_borrador(sesion, entorno.editor.id_usuario, pk, "0" * 64)
    assert terminada.is_set()
    assert error.value.mensaje == MENSAJE_SOLO_BORRADOR_SE_DESCARTA
    assert isinstance(resultado[0], Publicacion)
    assert _estados(entorno.bd) == {3: "retirada", 4: "publicada"}


def test_publicar_y_crear_otro_borrador_a_la_vez(entorno: Entorno, publicacion_en_pausa) -> None:
    """Crear espera el mismo bloqueo; al seguir, copia la version recien publicada."""
    pk, _tomada, terminada, resultado = publicacion_en_pausa
    with fabrica_sesiones()() as sesion:
        nuevo = crear_borrador(sesion, entorno.editor.id_usuario)
    assert terminada.is_set()
    assert isinstance(resultado[0], Publicacion)
    assert _estados(entorno.bd) == {3: "retirada", 4: "publicada", 5: "borrador"}
    bd = entorno.bd
    publicada, copia = leer_version(bd, pk), leer_version(bd, nuevo)
    assert publicada is not None and copia is not None
    assert copia.insignia("INS-09") is not None  # la copia es de la v4 recien publicada
    assert generar_paquete(copia).replace(b'"numero":5', b'"numero":4') == generar_paquete(
        publicada
    )


def test_post_sesiones_no_espera_a_la_publicacion(
    entorno: Entorno, publicacion_en_pausa, cliente: TestClient
) -> None:
    """La publicada se toma FOR NO KEY UPDATE: la clave foranea de la sesion (FOR KEY SHARE) no
    espera, asi que registrar una sesion en la version vigente responde durante la publicacion."""
    _pk, _tomada, terminada, resultado = publicacion_en_pausa
    inicio = time.monotonic()
    sesion = SesionPrueba(cliente, 3)
    assert time.monotonic() - inicio < 0.6
    assert not terminada.is_set()  # la publicacion seguia en curso
    respuesta = sesion.enviar([sesion.visita("EST-03")])
    assert respuesta.json()["rechazados"] == []
    terminada.wait(10)
    assert isinstance(resultado[0], Publicacion)


# ---------------------------------------------------------------------------
# Bytes identicos: carga por archivo y publicacion del panel
# ---------------------------------------------------------------------------
def _llenar(bd: Session, id_actor: int, pk: int, datos: dict[str, Any]) -> None:
    """Escribe el contenido de `datos` (formato del paquete) en el borrador, por el servicio."""
    imagenes = {}
    for ruta in RUTA_V3.parent.joinpath("imagenes").glob("*.png"):
        imagen = validar_y_sanear(ruta.read_bytes(), permitir_metadatos=False)
        imagenes[imagen.sha256] = imagen

    def metadatos(elemento: dict[str, Any]) -> DatosImagenFormulario:
        return DatosImagenFormulario(
            elemento.get("licencia_imagen"),
            elemento.get("origen_imagen"),
            elemento.get("texto_alternativo"),
        )

    for e in datos["especies"]:
        crear_especie(
            bd,
            id_actor,
            pk,
            e["clave"],
            DatosEspecie(
                e["nombre_comun"],
                e["nombre_cientifico"],
                e["grupo"],
                e["estado_conservacion"],
                e["descripcion"],
                e["lugar_observacion"],
                metadatos(e),
            ),
            imagen_nueva=None if e["imagen"] is None else imagenes[e["imagen"]],
        )
    for e in datos["estaciones"]:
        desafio = e["desafio"]
        crear_estacion(
            bd,
            id_actor,
            pk,
            e["codigo"],
            DatosEstacion(
                nombre=e["nombre"],
                tema=e["tema"],
                orden=e["orden"],
                pos_x=Decimal(repr(e["pos_x"])),
                pos_y=Decimal(repr(e["pos_y"])),
                autoguiada=e["autoguiada"],
                texto=e["texto"],
                fuente=e["fuente"],
                especies=tuple(sorted(e["especies"])),
                desafio=None
                if desafio is None
                else DatosDesafio(
                    desafio["enunciado"],
                    desafio["retroalimentacion"],
                    tuple(
                        DatosOpcion(o["texto"], o["orden"], o["es_correcta"])
                        for o in desafio["opciones"]
                    ),
                ),
                imagen=metadatos(e),
            ),
            imagen_nueva=None if e["imagen"] is None else imagenes[e["imagen"]],
        )
    for i in datos["insignias"]:
        crear_insignia(
            bd,
            id_actor,
            pk,
            i["codigo"],
            DatosInsignia(i["nombre"], i["descripcion"], i["tipo_regla"], i["umbral"]),
        )


def test_bytes_identicos_entre_la_carga_por_archivo_y_el_panel(entorno: Entorno) -> None:
    """El mismo contenido da el mismo paquete (bytes y huella) por los dos caminos (C1)."""
    bd = entorno.bd
    datos = json.loads(RUTA_V3.read_bytes())
    vaciar_contenido(bd)

    # Panel: borrador vacio (numero 1) llenado por el editor y publicado por el publicador.
    pk = crear_borrador(bd, entorno.editor.id_usuario)
    _llenar(bd, entorno.editor.id_usuario, pk, datos)
    publicacion = publicar_borrador(bd, entorno.publicador.id_usuario, pk, _huella(bd, pk))
    del_panel = bytes(_version(bd, pk)["paquete"])

    # Archivo: el mismo contenido con el numero 1, en la base vacia (con otro orden de listas).
    vaciar_contenido(bd)
    archivo = copy.deepcopy(datos)
    archivo["version"]["numero"] = 1
    archivo["estaciones"].reverse()
    archivo["especies"].reverse()
    assert cargar_paquete(bd, json.dumps(archivo, indent=2).encode()).resultado == "cargada"
    bd.rollback()
    del_archivo = bytes(
        bd.execute(text("SELECT paquete FROM version_recorrido WHERE numero = 1")).scalar_one()
    )

    assert del_archivo == del_panel
    assert publicacion.huella_sha256 == _version(bd, entorno.id_version(1))["huella_sha256"]
