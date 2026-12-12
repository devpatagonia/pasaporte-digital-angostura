"""Devolver el borrador con observaciones (SP2.2, HU17, parte 6c): servicio y panel.

El publicador deja una observacion (1 a 2000 caracteres) y se audita «devolver» sin el texto. El
editor la ve en la ficha del borrador (la mas nueva primero). Publicar la borra; descartar el
borrador, en cascada. Devolver NO cuenta como haber tocado el borrador (P11).
"""

import logging
import re
import secrets
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import servicio_publicacion
from app.contenido import huella_version, leer_version
from app.panel.vistas import MENSAJE_INTERNO
from app.principal import app
from app.servicio_contenido import (
    ErrorContenidoPanel,
    _Rechazo,
    crear_borrador,
    descartar_borrador,
    usuarios_que_tocaron_borrador,
)
from app.servicio_publicacion import (
    MENSAJE_CAMBIOS_EN_CURSO,
    MENSAJE_SIN_PERMISO_DEVOLVER,
    MENSAJE_SOLO_BORRADOR_SE_DEVUELVE,
    devolver_borrador,
    estado_revision,
    publicar_borrador,
)
from pruebas.conftest import ORIGEN_PANEL, _contexto_panel
from pruebas.contenido_ayuda import Entorno, auditoria
from pruebas.panel_ayuda import auditoria_como_texto, crear_usuario, ingresar

OBSERVACION = "[PRUEBA] Revisar el texto de EST-03.\nY la fuente de EST-05."


def _huella(entorno: Entorno, pk: int) -> str:
    entorno.bd.rollback()
    contenido = leer_version(entorno.bd, pk)
    assert contenido is not None
    return huella_version(contenido)


def _observaciones(entorno: Entorno) -> list[tuple[int, int, str]]:
    entorno.bd.rollback()
    filas = entorno.bd.execute(
        text("SELECT id_version, id_autor, texto FROM observacion_revision ORDER BY id_observacion")
    ).all()
    return [tuple(f) for f in filas]  # type: ignore[misc]


# ---------------------------------------------------------------------------
# Servicio
# ---------------------------------------------------------------------------
def test_devolver_guarda_la_observacion_y_audita_sin_el_texto(entorno: Entorno) -> None:
    bd = entorno.bd
    pk = crear_borrador(bd, entorno.editor.id_usuario)
    devolver_borrador(bd, entorno.publicador.id_usuario, pk, OBSERVACION)
    devolver_borrador(bd, entorno.publicador.id_usuario, pk, "[PRUEBA] Segunda")
    assert _observaciones(entorno) == [
        (pk, entorno.publicador.id_usuario, OBSERVACION),
        (pk, entorno.publicador.id_usuario, "[PRUEBA] Segunda"),
    ]
    assert (
        auditoria(bd)[-2:]
        == [(entorno.publicador.id_usuario, "devolver", "version_recorrido", str(pk), "exito")] * 2
    )
    assert "Revisar el texto" not in auditoria_como_texto(bd)
    # La mas nueva primero.
    estado = estado_revision(bd, pk, entorno.editor.id_usuario)
    assert [o.texto for o in estado.observaciones] == ["[PRUEBA] Segunda", OBSERVACION]


def test_devolver_no_cuenta_como_haber_tocado_el_borrador(entorno: Entorno) -> None:
    """P11: quien devolvio el borrador puede publicarlo despues (y las observaciones se van)."""
    bd = entorno.bd
    pk = crear_borrador(bd, entorno.editor.id_usuario)
    antes = usuarios_que_tocaron_borrador(bd, pk)
    devolver_borrador(bd, entorno.publicador.id_usuario, pk, OBSERVACION)
    assert usuarios_que_tocaron_borrador(bd, pk) == antes
    assert not estado_revision(bd, pk, entorno.publicador.id_usuario).tocado_por_mi
    publicar_borrador(bd, entorno.publicador.id_usuario, pk, _huella(entorno, pk))
    assert _observaciones(entorno) == []


def test_descartar_borra_las_observaciones(entorno: Entorno) -> None:
    bd = entorno.bd
    pk = crear_borrador(bd, entorno.editor.id_usuario)
    devolver_borrador(bd, entorno.publicador.id_usuario, pk, OBSERVACION)
    descartar_borrador(bd, entorno.editor.id_usuario, pk, _huella(entorno, pk))
    assert _observaciones(entorno) == []


@pytest.mark.parametrize("actor", ["editor", "administrador", "encargado"])
def test_solo_el_publicador_devuelve(entorno: Entorno, actor: str) -> None:
    bd = entorno.bd
    pk = crear_borrador(bd, entorno.editor.id_usuario)
    yo = getattr(entorno, actor).id_usuario
    with pytest.raises(ErrorContenidoPanel) as error:
        devolver_borrador(bd, yo, pk, OBSERVACION)
    assert (error.value.codigo, error.value.mensaje) == (403, MENSAJE_SIN_PERMISO_DEVOLVER)
    assert auditoria(bd)[-1] == (yo, "devolver", "version_recorrido", str(pk), "rechazado")
    assert _observaciones(entorno) == []


def test_una_version_publicada_no_se_devuelve(entorno: Entorno) -> None:
    bd = entorno.bd
    v3 = entorno.id_version(3)
    with pytest.raises(ErrorContenidoPanel) as error:
        devolver_borrador(bd, entorno.publicador.id_usuario, v3, OBSERVACION)
    assert (error.value.codigo, error.value.mensaje) == (409, MENSAJE_SOLO_BORRADOR_SE_DEVUELVE)
    assert auditoria(bd)[-1][1:] == ("devolver", "version_recorrido", str(v3), "rechazado")
    antes = len(auditoria(bd))
    with pytest.raises(ErrorContenidoPanel) as error:
        devolver_borrador(bd, entorno.publicador.id_usuario, 999_999, OBSERVACION)
    assert error.value.codigo == 404
    assert len(auditoria(bd)) == antes  # lo que no existe no se audita


@pytest.mark.parametrize("texto", ["", "   ", "x" * 2001, "a\x00b", "a‮b"])
def test_el_servicio_revalida_el_texto(entorno: Entorno, texto: str) -> None:
    bd = entorno.bd
    pk = crear_borrador(bd, entorno.editor.id_usuario)
    antes = len(auditoria(bd))
    with pytest.raises(ErrorContenidoPanel) as error:
        devolver_borrador(bd, entorno.publicador.id_usuario, pk, texto)
    assert error.value.codigo == 422
    assert len(auditoria(bd)) == antes and _observaciones(entorno) == []


# ---------------------------------------------------------------------------
# Panel
# ---------------------------------------------------------------------------
@pytest.fixture
def clientes(entorno: Entorno) -> Iterator[dict[str, TestClient]]:
    registro = _contexto_panel().registro
    registro.vaciar()
    resultado = {}
    for actor in ("editor", "publicador", "administrador", "encargado"):
        cliente = TestClient(
            app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
        )
        ingresar(cliente, getattr(entorno, actor).correo)
        resultado[actor] = cliente
    yield resultado
    for cliente in resultado.values():
        cliente.close()
    registro.vaciar()


def _borrador(clientes: dict[str, TestClient]) -> int:
    respuesta = clientes["editor"].post("/admin/contenido/borrador/crear")
    assert respuesta.status_code == 303
    return int(respuesta.headers["location"].rsplit("/", 1)[1])


def _ruta(pk: int) -> str:
    return f"/admin/contenido/borrador/devolver/{pk}"


def test_el_publicador_devuelve_y_el_editor_ve_las_observaciones(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(clientes)
    revision = clientes["publicador"].get(f"/admin/contenido/borrador/publicar/{pk}").text
    assert "No escriba datos personales" in revision
    assert '<label for="c-observacion">' in revision and 'maxlength="2000"' in revision
    for texto in ("[PRUEBA] Primera", OBSERVACION + "\r\n"):
        respuesta = clientes["publicador"].post(_ruta(pk), data={"observacion": texto})
        assert respuesta.status_code == 303
        assert respuesta.headers["location"].endswith(f"/admin/contenido/borrador/publicar/{pk}")
    # \r\n se normaliza y se quitan los espacios a los lados.
    assert _observaciones(entorno)[-1][2] == OBSERVACION
    ficha = clientes["editor"].get(f"/admin/contenido/details/{pk}").text
    assert "Observaciones del publicador" in ficha
    nueva, vieja = ficha.find("Y la fuente de EST-05."), ficha.find("[PRUEBA] Primera")
    assert 0 < nueva < vieja  # la mas nueva primero
    # Despues de publicar ya no aparecen (se borraron).
    huella = re.search(
        r'name="huella" value="([0-9a-f]{64})"',
        clientes["publicador"].get(f"/admin/contenido/borrador/publicar/{pk}").text,
    )
    assert huella
    clientes["publicador"].post(
        f"/admin/contenido/borrador/publicar/{pk}", data={"huella": huella[1]}
    )
    assert (
        "Observaciones del publicador"
        not in clientes["editor"].get(f"/admin/contenido/details/{pk}").text
    )


@pytest.mark.parametrize(
    ("texto", "error"),
    [
        ("", "Complete «Observación para el equipo editor»."),
        ("  \r\n ", "Complete «Observación para el equipo editor»."),
        ("x" * 2001, "«Observación para el equipo editor» admite hasta 2000 caracteres."),
        ("a b", "«Observación para el equipo editor» contiene caracteres no válidos."),
    ],
)
def test_observacion_invalida_da_422_sin_guardar_ni_auditar(
    entorno: Entorno, clientes: dict[str, TestClient], texto: str, error: str
) -> None:
    pk = _borrador(clientes)
    antes = len(auditoria(entorno.bd))
    respuesta = clientes["publicador"].post(_ruta(pk), data={"observacion": texto})
    assert respuesta.status_code == 422
    assert f"Error: {error}" in respuesta.text
    assert 'aria-invalid="true"' in respuesta.text
    assert len(auditoria(entorno.bd)) == antes and _observaciones(entorno) == []


def test_devolver_negado_por_rol_se_audita_y_da_403(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(clientes)
    for actor in ("editor", "administrador", "encargado"):
        respuesta = clientes[actor].post(_ruta(pk), data={"observacion": OBSERVACION})
        assert respuesta.status_code == 403 and "Sin permiso" in respuesta.text
        yo = getattr(entorno, actor).id_usuario
        assert auditoria(entorno.bd)[-1] == (
            yo,
            "devolver",
            "version_recorrido",
            str(pk),
            "rechazado",
        )
    assert _observaciones(entorno) == []
    assert clientes["publicador"].get(_ruta(pk)).status_code == 405


def test_devolver_una_publicada_da_409_y_sin_origin_403(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    v3 = entorno.id_version(3)
    respuesta = clientes["publicador"].post(_ruta(v3), data={"observacion": OBSERVACION})
    assert respuesta.status_code == 409
    assert MENSAJE_SOLO_BORRADOR_SE_DEVUELVE in respuesta.text
    pk = _borrador(clientes)
    antes = len(auditoria(entorno.bd))
    sin_origin = clientes["publicador"].post(
        _ruta(pk), data={"observacion": OBSERVACION}, headers={"Origin": "https://otro.ejemplo"}
    )
    assert sin_origin.status_code == 403 and "Solicitud rechazada" in sin_origin.text
    assert len(auditoria(entorno.bd)) == antes and _observaciones(entorno) == []


def test_la_observacion_no_llega_a_registros_ni_auditoria(
    entorno: Entorno,
    clientes: dict[str, TestClient],
    caplog: pytest.LogCaptureFixture,
    capfd: pytest.CaptureFixture[str],
) -> None:
    marcador = f"MARCADOROBS{secrets.token_hex(6)}"
    pk = _borrador(clientes)
    with caplog.at_level(logging.DEBUG):
        assert (
            clientes["publicador"].post(_ruta(pk), data={"observacion": marcador}).status_code
            == 303
        )
        # Rechazos con el marcador: por rol, por largo y sobre una publicada.
        clientes["editor"].post(_ruta(pk), data={"observacion": marcador})
        clientes["publicador"].post(_ruta(pk), data={"observacion": marcador * 200})
        clientes["publicador"].post(_ruta(entorno.id_version(3)), data={"observacion": marcador})
        assert marcador in clientes["editor"].get(f"/admin/contenido/details/{pk}").text
    salida = capfd.readouterr()
    for texto in (caplog.text, salida.out, salida.err, auditoria_como_texto(entorno.bd)):
        assert marcador not in texto


@pytest.mark.parametrize("falla", [409, 500])
def test_si_devolver_falla_la_pagina_conserva_el_texto_sin_registrarlo(
    entorno: Entorno,
    clientes: dict[str, TestClient],
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
    capfd: pytest.CaptureFixture[str],
    falla: int,
) -> None:
    """M4: con 409 (cambios en curso) o 500 el formulario vuelve con lo escrito.

    El texto no llega a los registros ni a la auditoria. Se simula la falla en el bloqueo de la
    version, dentro del servicio real: el 409 se audita «rechazado» (sin texto) y el 500 no deja
    auditoria; en ningun caso se guarda la observacion.
    """
    marcador = f"MARCADOROBS{secrets.token_hex(6)}"
    texto = f"[PRUEBA] Revisar EST-03 {marcador}"
    pk = _borrador(clientes)
    antes = len(auditoria(entorno.bd))

    def bloquear(*_argumentos: object, **_nombrados: object) -> str:
        if falla == 409:
            raise _Rechazo(409, MENSAJE_CAMBIOS_EN_CURSO)
        raise RuntimeError(f"falla simulada {marcador}")

    monkeypatch.setattr(servicio_publicacion, "bloquear_version", bloquear)
    with caplog.at_level(logging.DEBUG):
        respuesta = clientes["publicador"].post(_ruta(pk), data={"observacion": texto})
    monkeypatch.undo()
    assert respuesta.status_code == falla
    assert (MENSAJE_CAMBIOS_EN_CURSO if falla == 409 else MENSAJE_INTERNO) in respuesta.text
    area = re.search(r'<textarea id="c-observacion"[^>]*>(.*?)</textarea>', respuesta.text, re.S)
    assert area is not None and area[1] == texto
    assert _observaciones(entorno) == []
    filas = auditoria(entorno.bd)
    if falla == 409:
        assert filas[antes:] == [
            (entorno.publicador.id_usuario, "devolver", "version_recorrido", str(pk), "rechazado")
        ]
    else:
        assert len(filas) == antes
    salida = capfd.readouterr()
    for registro in (caplog.text, salida.out, salida.err, auditoria_como_texto(entorno.bd)):
        assert marcador not in registro


def test_un_publicador_con_rol_de_editor_que_devolvio_puede_publicar(
    entorno: Entorno,
) -> None:
    """Devolver no lo convierte en «quien toco el borrador», aunque tambien sea editor."""
    bd = entorno.bd
    ambos = crear_usuario(bd, "ambos@ejemplo.cl", ("editor", "publicador"), hash_contrasena="x")
    pk = crear_borrador(bd, entorno.editor.id_usuario)
    devolver_borrador(bd, ambos.id_usuario, pk, OBSERVACION)
    publicar_borrador(bd, ambos.id_usuario, pk, _huella(entorno, pk))
