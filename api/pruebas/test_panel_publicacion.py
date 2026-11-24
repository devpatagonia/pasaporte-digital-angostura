"""Revisar y publicar desde el panel (HU17, CU-15, parte 6c) por HTTP.

Las reglas del servicio se prueban en test_publicacion.py; aqui, que el panel las use bien:
CP-14 por HTTP con el editor, CP-15 con el publicador, la huella oculta de lo revisado, el aviso
de P11, la antiguedad del borrador (P5), los mensajes 403/409 en espanol, Origin (CSRF) y la
accesibilidad basica del HTML.
"""

import re
from collections.abc import Iterator
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import reloj
from app.contenido import huella_version, leer_version
from app.principal import app
from app.servicio_contenido import MENSAJE_SEPARACION_FUNCIONES
from app.servicio_publicacion import MENSAJE_BORRADOR_CAMBIO, MENSAJE_SOLO_BORRADOR_SE_PUBLICA
from pruebas.conftest import ORIGEN_PANEL, _contexto_panel
from pruebas.contenido_ayuda import Entorno, auditoria
from pruebas.guardia_base import exigir_base_de_pruebas
from pruebas.panel_ayuda import crear_usuario, ingresar

ACTORES = ("editor", "editor2", "publicador", "administrador", "encargado")


@pytest.fixture
def clientes(entorno: Entorno) -> Iterator[dict[str, TestClient]]:
    registro = _contexto_panel().registro
    registro.vaciar()
    resultado = {}
    for actor in ACTORES:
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
    assert respuesta.status_code == 303, respuesta.text
    return int(respuesta.headers["location"].rsplit("/", 1)[1])


def _ruta(pk: int) -> str:
    return f"/admin/contenido/borrador/publicar/{pk}"


def _huella(html: str) -> str:
    encontrada = re.search(r'name="huella" value="([0-9a-f]{64})"', html)
    assert encontrada, "la pagina no trae la huella"
    return encontrada[1]


def _estados(entorno: Entorno) -> dict[int, str]:
    entorno.bd.rollback()
    filas = entorno.bd.execute(text("SELECT numero, estado FROM version_recorrido")).all()
    return {numero: estado for numero, estado in filas}


# ---------------------------------------------------------------------------
# CP-14 y CP-15 por HTTP
# ---------------------------------------------------------------------------
def test_cp14_el_editor_intenta_publicar_y_se_rechaza_y_audita(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(clientes)
    huella = _huella(clientes["publicador"].get(_ruta(pk)).text)
    antes = len(auditoria(entorno.bd))
    for actor in ("editor", "administrador", "encargado"):
        respuesta = clientes[actor].post(_ruta(pk), data={"huella": huella})
        assert respuesta.status_code == 403
        assert "Sin permiso" in respuesta.text
        # Ver la pagina tampoco (sin auditar: es un GET).
        assert clientes[actor].get(_ruta(pk)).status_code == 403
    ids = [getattr(entorno, a).id_usuario for a in ("editor", "administrador", "encargado")]
    assert auditoria(entorno.bd)[antes:] == [
        (i, "publicar", "version_recorrido", str(pk), "rechazado") for i in ids
    ]
    assert _estados(entorno) == {3: "publicada", 4: "borrador"}


def test_cp15_el_publicador_revisa_y_publica(
    entorno: Entorno, clientes: dict[str, TestClient], cliente: TestClient
) -> None:
    pk = _borrador(clientes)
    publicador = clientes["publicador"]
    ficha = publicador.get(f"/admin/contenido/details/{pk}").text
    assert f'href="{ORIGEN_PANEL}{_ruta(pk)}"' in ficha and "Revisar y publicar" in ficha
    revision = publicador.get(_ruta(pk))
    assert revision.status_code == 200
    html = revision.text
    assert "Revisar y publicar la versión 4 (borrador)" in html
    assert "Completo:" in html and "EST-08" in html and "(correcta)" in html
    assert '<button type="submit" class="boton">Publicar la versión 4</button>' in html
    respuesta = publicador.post(_ruta(pk), data={"huella": _huella(html)})
    assert respuesta.status_code == 303
    assert respuesta.headers["location"].endswith(f"/admin/contenido/details/{pk}")
    assert "Publicada (vigente)" in publicador.get(f"/admin/contenido/details/{pk}").text
    assert _estados(entorno) == {3: "retirada", 4: "publicada"}
    assert auditoria(entorno.bd)[-1] == (
        entorno.publicador.id_usuario,
        "publicar",
        "version_recorrido",
        str(pk),
        "exito",
    )
    vigente = cliente.get("/api/v1/version-vigente").json()
    assert (vigente["numero"], vigente["sha256"]) == (4, _huella(html))
    # Ya publicada: la pagina de revision lo dice y no ofrece publicar.
    otra_vez = publicador.get(_ruta(pk))
    assert otra_vez.status_code == 409
    assert MENSAJE_SOLO_BORRADOR_SE_PUBLICA in otra_vez.text
    assert 'name="huella"' not in otra_vez.text


def test_solo_el_publicador_ve_el_enlace_de_revisar(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(clientes)
    assert "Revisar y publicar" not in clientes["editor"].get(f"/admin/contenido/details/{pk}").text
    v3 = entorno.id_version(3)
    assert (
        "Revisar y publicar"
        not in clientes["publicador"].get(f"/admin/contenido/details/{v3}").text
    )


# ---------------------------------------------------------------------------
# Mensajes de las negativas
# ---------------------------------------------------------------------------
def test_quien_toco_el_borrador_ve_el_aviso_y_no_puede_publicar(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    ambos = crear_usuario(entorno.bd, "ambos@ejemplo.cl", ("editor", "publicador"))
    cliente = TestClient(
        app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
    )
    ingresar(cliente, ambos.correo)
    respuesta = cliente.post("/admin/contenido/borrador/crear")
    pk = int(respuesta.headers["location"].rsplit("/", 1)[1])
    pagina = cliente.get(_ruta(pk))
    assert pagina.status_code == 200
    assert "No puede publicar este borrador:" in pagina.text
    assert "Publicar la versión" not in pagina.text
    huella = clientes["publicador"].get(_ruta(pk)).text
    negada = cliente.post(_ruta(pk), data={"huella": _huella(huella)})
    assert negada.status_code == 403
    assert MENSAJE_SEPARACION_FUNCIONES in negada.text
    assert auditoria(entorno.bd)[-1][1:] == (
        "publicar",
        "version_recorrido",
        str(pk),
        "rechazado",
    )
    cliente.close()


def _editar_insignia_despues(clientes: dict[str, TestClient], pk: int) -> None:
    """Otro editor cambia una insignia despues de la revision del publicador."""
    ruta = f"/admin/contenido/insignia/editar/{pk}/INS-01"
    formulario = clientes["editor2"].get(ruta).text
    datos = {
        "nombre": "[PRUEBA] Nombre nuevo",
        "descripcion": "[PRUEBA] Descripción",
        "tipo_regla": "estaciones_visitadas",
        "umbral": "3",
        "huella": _huella(formulario),
    }
    assert clientes["editor2"].post(ruta, data=datos).status_code == 303


def test_huella_vieja_muestra_el_contenido_actual(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(clientes)
    revisada = _huella(clientes["publicador"].get(_ruta(pk)).text)
    _editar_insignia_despues(clientes, pk)
    respuesta = clientes["publicador"].post(_ruta(pk), data={"huella": revisada})
    assert respuesta.status_code == 409
    assert MENSAJE_BORRADOR_CAMBIO in respuesta.text
    assert "[PRUEBA] Nombre nuevo" in respuesta.text  # lo actual a la vista
    assert _huella(respuesta.text) != revisada
    assert _estados(entorno) == {3: "publicada", 4: "borrador"}


def test_se_publica_desde_la_pagina_del_409_por_huella_vieja(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    """El formulario de la pagina 409 lleva la huella actual: publicar desde ahi funciona.

    Si llevara la huella vieja (o cualquier otra), cada intento daria otro 409 y otra fila
    «rechazado», que es lo que se vio en la prueba manual.
    """
    pk = _borrador(clientes)
    publicador = clientes["publicador"]
    revisada = _huella(publicador.get(_ruta(pk)).text)
    _editar_insignia_despues(clientes, pk)
    antes = len(auditoria(entorno.bd))
    negada = publicador.post(_ruta(pk), data={"huella": revisada})
    assert negada.status_code == 409
    assert MENSAJE_BORRADOR_CAMBIO in negada.text
    assert "Publicar la versión 4" in negada.text  # la pagina 409 ofrece publicar lo actual
    # Se publica con la huella que trae ESA pagina, sin volver a pedir la revision.
    respuesta = publicador.post(_ruta(pk), data={"huella": _huella(negada.text)})
    assert respuesta.status_code == 303, respuesta.text
    assert respuesta.headers["location"].endswith(f"/admin/contenido/details/{pk}")
    assert _estados(entorno) == {3: "retirada", 4: "publicada"}
    id_publicador = entorno.publicador.id_usuario
    assert auditoria(entorno.bd)[antes:] == [
        (id_publicador, "publicar", "version_recorrido", str(pk), "rechazado"),
        (id_publicador, "retirar", "version_recorrido", str(entorno.id_version(3)), "exito"),
        (id_publicador, "publicar", "version_recorrido", str(pk), "exito"),
    ]


def test_reenviar_el_formulario_obsoleto_audita_cada_intento(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    """Doble clic o F5 sobre la respuesta del POST reenvian la huella vieja.

    Cada POST negado se audita: dos envios del mismo formulario obsoleto dejan dos filas
    «rechazado». Es lo esperado (un intento, una fila) y no publica nada.
    """
    pk = _borrador(clientes)
    publicador = clientes["publicador"]
    revisada = _huella(publicador.get(_ruta(pk)).text)
    _editar_insignia_despues(clientes, pk)
    antes = len(auditoria(entorno.bd))
    for _ in range(2):
        respuesta = publicador.post(_ruta(pk), data={"huella": revisada})
        assert respuesta.status_code == 409
        assert MENSAJE_BORRADOR_CAMBIO in respuesta.text
    rechazo = (entorno.publicador.id_usuario, "publicar", "version_recorrido", str(pk), "rechazado")
    assert auditoria(entorno.bd)[antes:] == [rechazo, rechazo]
    assert _estados(entorno) == {3: "publicada", 4: "borrador"}


def test_un_borrador_incompleto_no_ofrece_publicar(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(clientes)
    datos = {
        "codigo": "INS-09",
        "nombre": "[PRUEBA] Todo",
        "descripcion": "[PRUEBA] Todo",
        "tipo_regla": "recorrido_completo",
        "umbral": "3",
    }
    assert (
        clientes["editor"].post(f"/admin/contenido/insignia/nueva/{pk}", data=datos).status_code
        == 303
    )
    pagina = clientes["publicador"].get(_ruta(pk))
    assert "Incompleto:" in pagina.text and "No se puede publicar todavía" in pagina.text
    assert "Publicar la versión" not in pagina.text and 'name="huella"' not in pagina.text
    # Un POST directo con la huella vigente tambien se niega (lo decide el servicio).
    entorno.bd.rollback()
    contenido = leer_version(entorno.bd, pk)
    assert contenido is not None
    respuesta = clientes["publicador"].post(_ruta(pk), data={"huella": huella_version(contenido)})
    assert respuesta.status_code == 409
    assert (
        "El borrador está incompleto (1 punto por resolver). No se publicó nada." in respuesta.text
    )


def test_lo_que_no_existe_da_404_sin_auditar(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    antes = len(auditoria(entorno.bd))
    for ruta in (_ruta(999_999), "/admin/contenido/borrador/publicar/x1"):
        assert clientes["publicador"].get(ruta).status_code == 404
        assert clientes["publicador"].post(ruta, data={"huella": "0" * 64}).status_code == 404
    assert len(auditoria(entorno.bd)) == antes


def test_post_sin_origin_valido_no_publica_ni_audita(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(clientes)
    huella = _huella(clientes["publicador"].get(_ruta(pk)).text)
    antes = len(auditoria(entorno.bd))
    for cabeceras in ({"Origin": "https://otro.ejemplo"}, {"Origin": "null"}):
        respuesta = clientes["publicador"].post(
            _ruta(pk), data={"huella": huella}, headers=cabeceras
        )
        assert respuesta.status_code == 403
        assert "Solicitud rechazada" in respuesta.text
    assert len(auditoria(entorno.bd)) == antes
    assert _estados(entorno) == {3: "publicada", 4: "borrador"}


# ---------------------------------------------------------------------------
# P5: antiguedad del borrador
# ---------------------------------------------------------------------------
def _crear_hace(entorno: Entorno, pk: int, dias: int) -> None:
    """Mueve la fila «crear» del borrador `dias` atras (como si se hubiera creado entonces)."""
    entorno.bd.rollback()
    entorno.bd.execute(
        text(
            "UPDATE registro_auditoria SET ocurrido_en = :t WHERE accion = 'crear' AND "
            "entidad = 'version_recorrido' AND id_entidad = :v"
        ),
        {"t": reloj.ahora() - timedelta(days=dias, hours=1), "v": str(pk)},
    )
    entorno.bd.commit()


@pytest.mark.parametrize(("dias", "aviso"), [(0, False), (59, False), (60, True), (89, True)])
def test_la_ficha_muestra_la_antiguedad_y_avisa_desde_los_60_dias(
    entorno: Entorno, clientes: dict[str, TestClient], dias: int, aviso: bool
) -> None:
    pk = _borrador(clientes)
    _crear_hace(entorno, pk, dias)
    for actor in ("editor", "publicador"):
        html = clientes[actor].get(f"/admin/contenido/details/{pk}").text
        unidad = "día" if dias == 1 else "días"
        assert f"hace {dias} {unidad}" in html
        assert (f"este borrador tiene {dias} días" in html) is aviso
    revision = clientes["publicador"].get(_ruta(pk)).text
    assert ("Aviso:" in revision) is aviso
    assert "Publicar la versión 4" in revision  # el aviso no impide publicar


def test_sin_la_fila_crear_la_ficha_avisa_y_no_se_publica(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(clientes)
    huella = _huella(clientes["publicador"].get(_ruta(pk)).text)
    entorno.bd.rollback()
    exigir_base_de_pruebas(entorno.bd)
    entorno.bd.execute(
        text(
            "DELETE FROM registro_auditoria WHERE accion = 'crear' AND "
            "entidad = 'version_recorrido' AND id_entidad = :v"
        ),
        {"v": str(pk)},
    )
    entorno.bd.commit()
    for actor in ("editor", "publicador"):
        html = clientes[actor].get(f"/admin/contenido/details/{pk}").text
        assert "Historial incompleto:" in html
    revision = clientes["publicador"].get(_ruta(pk)).text
    assert "Publicar la versión" not in revision
    respuesta = clientes["publicador"].post(_ruta(pk), data={"huella": huella})
    assert respuesta.status_code == 409
    assert "su historial ya no está completo" in respuesta.text


# ---------------------------------------------------------------------------
# HTML: accesibilidad basica y sin codigo en linea
# ---------------------------------------------------------------------------
def test_la_pagina_de_revision_es_accesible_y_sin_codigo_en_linea(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(clientes)
    html = clientes["publicador"].get(_ruta(pk)).text
    assert '<html lang="es">' in html
    assert len(re.findall(r"<h1[ >]", html)) == 1
    assert "<title>Revisar la versión 4" in html
    assert 'href="#contenido"' in html  # saltar al contenido
    assert re.search(r'<p class="aviso exito" role="status">', html)
    assert not re.search(r"<script(?![^>]*\bsrc=)", html)
    assert not re.search(r"\sstyle\s*=|<style", html, re.IGNORECASE)
    assert not re.search(r"\son[a-z]+\s*=", html, re.IGNORECASE)
    assert "confirm(" not in html
    # Todo campo visible tiene su etiqueta.
    for campo in re.findall(
        r'<(?:input|textarea|select)(?![^>]*type="hidden")[^>]*id="([^"]+)"', html
    ):
        assert f'for="{campo}"' in html, campo


def test_la_pagina_de_roles_dice_que_solo_el_publicador_publica(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    html = clientes["administrador"].get("/admin/roles").text
    assert "revisar el borrador, devolverlo con observaciones y publicarlo" in html
    assert "no puede publicar un borrador que creó o editó" in html
