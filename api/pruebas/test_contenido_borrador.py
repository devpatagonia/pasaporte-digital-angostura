"""Crear el borrador (HU16, CU-14): copia fiel de la publicada, un solo borrador, auditado.

Servicio app/servicio_contenido.py. Cada prueba parte de la v3 publicada (con imagen y licencia en
EST-01 y ESP-01) y termina sin contenido, borradores ni administracion (fixture `entorno`).
"""

import hashlib
import threading
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import reloj, servicio_contenido
from app.auditoria import purgar
from app.bd import fabrica_sesiones
from app.contenido import leer_version, serializar
from app.contenido_campos import DatosInsignia
from app.servicio_contenido import (
    MENSAJE_HAY_BORRADOR,
    MENSAJE_HISTORIAL_INCOMPLETO,
    MENSAJE_SIN_PERMISO,
    ErrorContenidoPanel,
    TocaronBorrador,
    crear_borrador,
    crear_insignia,
    usuarios_que_tocaron_borrador,
)
from pruebas.conftest import cuerpo_sesion
from pruebas.contenido_ayuda import (
    IMAGEN,
    LICENCIA,
    ORIGEN_IMAGEN,
    TEXTO_ALTERNATIVO_ESP,
    TEXTO_ALTERNATIVO_EST,
    Entorno,
    auditoria,
    vaciar_todo,
)
from pruebas.guardia_base import exigir_base_de_pruebas

INSIGNIA = DatosInsignia("Explorador [PRUEBA]", "Visita dos estaciones", "estaciones_visitadas", 2)


def _version(entorno: Entorno, id_version: int) -> tuple:
    entorno.bd.rollback()
    return tuple(
        entorno.bd.execute(
            text(
                "SELECT numero, estado, origen, id_creador, id_publicador, paquete IS NULL, "
                "publicada_en IS NULL FROM version_recorrido WHERE id_version = :v"
            ),
            {"v": id_version},
        ).one()
    )


def test_crear_copia_fielmente_la_publicada(entorno: Entorno) -> None:
    bd = entorno.bd
    id_publicada = entorno.id_version(3)
    id_borrador = crear_borrador(bd, entorno.editor.id_usuario)
    assert _version(entorno, id_borrador) == (
        4,
        "borrador",
        "panel",
        entorno.editor.id_usuario,
        None,
        True,
        True,
    )
    publicada = leer_version(bd, id_publicada)
    borrador = leer_version(bd, id_borrador)
    assert publicada is not None and borrador is not None
    copia = serializar(borrador)
    original = serializar(publicada)
    assert copia["version"] == {"numero": 4}
    copia["version"] = original["version"]
    assert copia == original  # incluidas imagen, licencia y codigos de especie
    est01 = borrador.estacion("EST-01")
    esp01 = borrador.especie("ESP-01")
    assert est01 is not None and (
        est01.imagen_sha256,
        est01.licencia_imagen,
        est01.origen_imagen,
        est01.texto_alternativo,
    ) == (IMAGEN, LICENCIA, ORIGEN_IMAGEN, TEXTO_ALTERNATIVO_EST)
    assert esp01 is not None and (
        esp01.imagen_sha256,
        esp01.licencia_imagen,
        esp01.origen_imagen,
        esp01.texto_alternativo,
    ) == (IMAGEN, LICENCIA, ORIGEN_IMAGEN, TEXTO_ALTERNATIVO_ESP)
    # Filas nuevas, no las de la publicada.
    assert not {e.id_estacion for e in borrador.estaciones} & {
        e.id_estacion for e in publicada.estaciones
    }
    # Auditoria: «crear» de la version, con su id_version (nunca el numero).
    assert auditoria(bd)[-1] == (
        entorno.editor.id_usuario,
        "crear",
        "version_recorrido",
        str(id_borrador),
        "exito",
    )
    assert usuarios_que_tocaron_borrador(bd, id_borrador) == TocaronBorrador(
        frozenset({entorno.editor.id_usuario}), historial_completo=True
    )


def test_el_numero_es_el_mayor_mas_uno_contando_las_retiradas(entorno: Entorno) -> None:
    bd = entorno.bd
    crudo = b'{"version": {"numero": 20}}'
    bd.execute(
        text(
            "INSERT INTO version_recorrido (numero, estado, origen, paquete, tamano_bytes, "
            "huella_sha256) VALUES (20, 'retirada', 'archivo', :p, :t, :h)"
        ),
        {"p": crudo, "t": len(crudo), "h": hashlib.sha256(crudo).hexdigest()},
    )
    bd.commit()
    id_borrador = crear_borrador(bd, entorno.editor.id_usuario)
    assert _version(entorno, id_borrador)[0] == 21


def test_sin_publicada_el_borrador_queda_vacio(entorno: Entorno) -> None:
    bd = entorno.bd
    vaciar_todo(bd)
    entorno = Entorno(bd)
    id_borrador = crear_borrador(bd, entorno.editor.id_usuario)
    borrador = leer_version(bd, id_borrador)
    assert borrador is not None
    assert (borrador.numero, borrador.estaciones, borrador.especies, borrador.insignias) == (
        1,
        (),
        (),
        (),
    )


def test_el_borrador_no_cambia_lo_que_ve_la_app(entorno: Entorno, cliente: TestClient) -> None:
    antes = cliente.get("/api/v1/version-vigente")
    crear_borrador(entorno.bd, entorno.editor.id_usuario)
    despues = cliente.get("/api/v1/version-vigente")
    assert despues.json() == antes.json()
    assert despues.headers["etag"] == antes.headers["etag"]
    assert cliente.get("/api/v1/versiones/4/paquete").status_code == 404
    # Una sesion no se puede ligar al borrador (RN01: solo publicadas o retiradas).
    assert cliente.post("/api/v1/sesiones", json=cuerpo_sesion(4)).status_code == 422


def test_un_segundo_borrador_se_rechaza_y_se_audita(entorno: Entorno) -> None:
    bd = entorno.bd
    primero = crear_borrador(bd, entorno.editor.id_usuario)
    with pytest.raises(ErrorContenidoPanel) as error:
        crear_borrador(bd, entorno.editor2.id_usuario)
    assert (error.value.codigo, error.value.mensaje) == (409, MENSAJE_HAY_BORRADOR)
    assert auditoria(bd)[-1] == (
        entorno.editor2.id_usuario,
        "crear",
        "version_recorrido",
        str(primero),
        "rechazado",
    )
    assert bd.execute(text("SELECT count(*) FROM version_recorrido")).scalar_one() == 2
    # El rechazado no cuenta como haber tocado el borrador (P11).
    assert usuarios_que_tocaron_borrador(bd, primero).usuarios == {entorno.editor.id_usuario}


@pytest.mark.parametrize("rol", ["publicador", "administrador", "encargado"])
def test_solo_el_editor_crea_el_borrador(entorno: Entorno, rol: str) -> None:
    bd = entorno.bd
    actor = getattr(entorno, rol).id_usuario
    with pytest.raises(ErrorContenidoPanel) as error:
        crear_borrador(bd, actor)
    assert (error.value.codigo, error.value.mensaje) == (403, MENSAJE_SIN_PERMISO)
    assert auditoria(bd)[-1] == (actor, "crear", "version_recorrido", "-", "rechazado")
    assert bd.execute(text("SELECT count(*) FROM version_recorrido")).scalar_one() == 1


def test_dos_creaciones_simultaneas_dejan_un_solo_borrador(entorno: Entorno) -> None:
    barrera = threading.Barrier(2)
    resultados: list[object] = []

    def crear(id_actor: int) -> None:
        with fabrica_sesiones()() as sesion:
            barrera.wait(5)
            try:
                resultados.append(crear_borrador(sesion, id_actor))
            except ErrorContenidoPanel as error:
                resultados.append(error.codigo)

    hilos = [
        threading.Thread(target=crear, args=(u.id_usuario,))
        for u in (entorno.editor, entorno.editor2)
    ]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join(20)
    assert len(resultados) == 2 and resultados.count(409) == 1
    bd = entorno.bd
    bd.rollback()
    assert (
        bd.execute(
            text("SELECT count(*) FROM version_recorrido WHERE estado = 'borrador'")
        ).scalar_one()
        == 1
    )
    resultados_auditoria = sorted(
        f[4] for f in auditoria(bd) if f[1] == "crear" and f[2] == "version_recorrido"
    )
    assert resultados_auditoria == ["exito", "rechazado"]


def test_el_indice_respalda_la_regla_de_un_borrador(
    entorno: Entorno, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Si la comprobacion previa fallara, la base lo impide y se traduce sin SQL."""
    bd = entorno.bd
    crear_borrador(bd, entorno.editor.id_usuario)
    monkeypatch.setattr(servicio_contenido, "borrador_actual", lambda _bd: None)
    with pytest.raises(ErrorContenidoPanel) as error:
        crear_borrador(bd, entorno.editor2.id_usuario)
    assert (error.value.codigo, error.value.mensaje) == (409, MENSAJE_HAY_BORRADOR)
    assert auditoria(bd)[-1][1:] == ("crear", "version_recorrido", "-", "rechazado")


def test_si_falla_la_auditoria_no_queda_borrador(
    entorno: Entorno, monkeypatch: pytest.MonkeyPatch
) -> None:
    bd = entorno.bd
    antes = auditoria(bd)

    def fallar(*_a: object, **_k: object) -> None:
        raise RuntimeError("falla simulada de la auditoria")

    monkeypatch.setattr(servicio_contenido, "_auditar", fallar)
    with pytest.raises(RuntimeError):
        crear_borrador(bd, entorno.editor.id_usuario)
    bd.rollback()
    assert bd.execute(text("SELECT count(*) FROM version_recorrido")).scalar_one() == 1
    assert bd.execute(text("SELECT count(*) FROM estacion")).scalar_one() == 8
    assert auditoria(bd) == antes


# ---------------------------------------------------------------------------
# P11 con la auditoria purgada (90 dias): falla cerrado
# ---------------------------------------------------------------------------
def test_sin_la_fila_crear_el_historial_no_esta_completo(
    entorno: Entorno, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Un borrador de hace 91 dias pierde su fila «crear» en la purga: historial incompleto."""
    bd = entorno.bd
    hace_91_dias = reloj.ahora() - timedelta(days=91)
    with monkeypatch.context() as m:
        m.setattr(reloj, "ahora", lambda: hace_91_dias)
        id_borrador = crear_borrador(bd, entorno.editor.id_usuario)
    crear_insignia(bd, entorno.editor2.id_usuario, id_borrador, "INS-09", INSIGNIA)
    assert usuarios_que_tocaron_borrador(bd, id_borrador).historial_completo
    bd.rollback()
    exigir_base_de_pruebas(bd)
    assert purgar(bd) >= 1  # se lleva la fila «crear» del borrador
    tocaron = usuarios_que_tocaron_borrador(bd, id_borrador)
    # Quien lo creo ya no aparece: por eso la 6c no debe confiar en `usuarios`.
    assert tocaron == TocaronBorrador(
        frozenset({entorno.editor2.id_usuario}), historial_completo=False
    )
    # Un «crear» rechazado con el mismo id_entidad (segundo borrador) no cuenta como nacimiento.
    with pytest.raises(ErrorContenidoPanel):
        crear_borrador(bd, entorno.editor2.id_usuario)
    assert auditoria(bd)[-1] == (
        entorno.editor2.id_usuario,
        "crear",
        "version_recorrido",
        str(id_borrador),
        "rechazado",
    )
    assert not usuarios_que_tocaron_borrador(bd, id_borrador).historial_completo


def test_mensaje_del_historial_incompleto() -> None:
    assert MENSAJE_HISTORIAL_INCOMPLETO == (
        "El borrador tiene más de 90 días y su historial ya no está completo. "
        "Descártelo y cree uno nuevo."
    )
