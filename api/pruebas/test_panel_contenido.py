"""Vista «Contenido» del panel (HU16): lista, detalle y formularios del borrador por HTTP.

Las reglas del servicio se prueban en test_contenido_*.py; aqui, que el panel las use bien: rol,
auditoria de los POST negados, confirmaciones por pagina, mensajes en espanol, 404/409/422 sin 500,
normalizacion de \\r\\n y paginas sin codigo en linea.
"""

import re
from collections.abc import Iterator
from dataclasses import replace
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.contenido import huella_estacion, leer_version
from app.panel import vistas_contenido
from app.panel.vistas_contenido import VistaContenido
from app.principal import app
from app.servicio_contenido import ErrorContenidoPanel, editar_estacion
from pruebas.conftest import ORIGEN_PANEL, _contexto_panel
from pruebas.contenido_ayuda import Entorno, auditoria, datos_de
from pruebas.panel_ayuda import ingresar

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


def _borrador(entorno: Entorno, clientes: dict[str, TestClient]) -> int:
    respuesta = clientes["editor"].post("/admin/contenido/borrador/crear")
    assert respuesta.status_code == 303, respuesta.text
    pk = int(respuesta.headers["location"].rsplit("/", 1)[1])
    return pk


def _estacion(entorno: Entorno, pk: int, codigo: str):  # -> EstacionLeida
    entorno.bd.rollback()
    contenido = leer_version(entorno.bd, pk)
    assert contenido is not None
    return contenido.estacion(codigo)


def _formulario_estacion(html: str) -> dict[str, object]:
    """Lo que enviaria el navegador con el formulario tal como se mostro."""
    datos: dict[str, object] = {}
    for nombre, valor in re.findall(r'<input[^>]*name="([^"]+)"[^>]*value="([^"]*)"', html):
        if nombre in ("especies", "correcta"):
            continue
        datos[nombre] = valor.replace("&#34;", '"').replace("&amp;", "&")
    for nombre, valor in re.findall(
        r'<textarea[^>]*name="([^"]+)"[^>]*>(.*?)</textarea>', html, re.S
    ):
        datos[nombre] = valor.replace("&#34;", '"').replace("&amp;", "&").replace("&#39;", "'")
    datos["especies"] = re.findall(r'name="especies" type="checkbox" value="([^"]+)" checked', html)
    correcta = re.findall(r'name="correcta" type="radio" value="([^"]+)" checked', html)
    if correcta:
        datos["correcta"] = correcta[0]
    for casilla in ("autoguiada", "tiene_desafio", "quitar_imagen"):
        if not re.search(rf'name="{casilla}" type="checkbox" value="1" checked', html):
            datos.pop(casilla, None)
    return datos


# ---------------------------------------------------------------------------
# Lectura: lista y detalle
# ---------------------------------------------------------------------------
def test_editor_y_publicador_ven_las_versiones_los_demas_no(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    v3 = entorno.id_version(3)
    for actor in ("editor", "publicador"):
        lista = clientes[actor].get("/admin/contenido/list")
        assert lista.status_code == 200
        assert "Versión 3" in lista.text and ">Contenido</a>" in lista.text
        detalle = clientes[actor].get(f"/admin/contenido/details/{v3}")
        assert detalle.status_code == 200
        assert "EST-01" in detalle.text and "(correcta)" in detalle.text
        # Publicada: solo lectura para todos.
        assert "/contenido/estacion/editar/" not in detalle.text
    assert "Crear borrador" in clientes["editor"].get("/admin/contenido/list").text
    assert "Crear borrador" not in clientes["publicador"].get("/admin/contenido/list").text
    for actor in ("administrador", "encargado"):
        assert clientes[actor].get("/admin/contenido/list").status_code == 403
        assert clientes[actor].get(f"/admin/contenido/details/{v3}").status_code == 403
        assert ">Contenido</a>" not in clientes[actor].get("/admin/").text


def test_detalle_del_borrador_con_revision_y_acciones_segun_rol(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(entorno, clientes)
    editor = clientes["editor"].get(f"/admin/contenido/details/{pk}").text
    publicador = clientes["publicador"].get(f"/admin/contenido/details/{pk}").text
    for html in (editor, publicador):
        assert "Versión 4 (borrador)" in html and "Revisión del borrador" in html
        assert "Completo:" in html
    assert f"/admin/contenido/estacion/editar/{pk}/EST-01" in editor
    assert "Descartar el borrador" in editor and "Agregar estación" in editor
    assert "/contenido/estacion/editar/" not in publicador and "Descartar" not in publicador


def _enlace_boton(clase: str, ruta: str, texto: str) -> re.Pattern[str]:
    """Un enlace <a> con aspecto de boton (clase exacta), hacia `ruta` y con ese texto."""
    return re.compile(rf'<a class="{clase}" href="[^"]*{re.escape(ruta)}">{re.escape(texto)}</a>')


def test_editar_y_eliminar_del_borrador_son_botones_solo_para_el_editor(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(entorno, clientes)
    entorno.bd.rollback()
    contenido = leer_version(entorno.bd, pk)
    assert contenido is not None
    partes = [
        *(("estacion", e.codigo) for e in contenido.estaciones),
        *(("especie", s.codigo) for s in contenido.especies),
        *(("insignia", i.codigo) for i in contenido.insignias),
    ]
    assert {t for t, _ in partes} == {"estacion", "especie", "insignia"}
    editor = clientes["editor"].get(f"/admin/contenido/details/{pk}").text
    publicador = clientes["publicador"].get(f"/admin/contenido/details/{pk}").text
    for tipo, codigo in partes:
        editar = f"/admin/contenido/{tipo}/editar/{pk}/{codigo}"
        eliminar = f"/admin/contenido/{tipo}/eliminar/{pk}/{codigo}"
        # Editor: «Editar X» con la clase de boton y «Eliminar X» con la variante secundaria.
        assert _enlace_boton("boton", editar, f"Editar {codigo}").search(editor), codigo
        assert _enlace_boton("boton secundario", eliminar, f"Eliminar {codigo}").search(editor)
        # Publicador (solo lectura): ni los enlaces ni su texto.
        assert editar not in publicador and eliminar not in publicador
        assert f"Editar {codigo}<" not in publicador and f"Eliminar {codigo}<" not in publicador
    # Ningun enlace de edicion o eliminacion queda como texto sin clase de boton.
    assert not re.search(r'<a href="[^"]*/(editar|eliminar)/', editor)


@pytest.mark.parametrize(
    "ruta",
    [
        "/admin/contenido/details/0",
        "/admin/contenido/details/abc",
        "/admin/contenido/details/99999999999",
        "/admin/contenido/estacion/editar/{v}/EST-99",
        "/admin/contenido/estacion/editar/{v}/est-01",
        "/admin/contenido/especie/editar/{v}/ESP-1",
        "/admin/contenido/estacion/editar/{v}/EST-01%0A",
        "/admin/contenido/especie/editar/{v}/ESP-01%0A",
        "/admin/contenido/insignia/eliminar/{v}/INS-01%0A",
        "/admin/contenido/borrador/descartar/x",
    ],
)
def test_lo_que_no_existe_da_404(
    entorno: Entorno, clientes: dict[str, TestClient], ruta: str
) -> None:
    pk = _borrador(entorno, clientes)
    respuesta = clientes["editor"].get(ruta.format(v=pk))
    assert respuesta.status_code == 404 and '<html lang="es">' in respuesta.text


def test_las_rutas_crud_de_sqladmin_no_sirven(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    v3 = entorno.id_version(3)
    for metodo in ("GET", "POST"):
        for ruta in ("/admin/contenido/create", f"/admin/contenido/edit/{v3}"):
            assert clientes["editor"].request(metodo, ruta).status_code == 403
    assert (
        clientes["editor"].request("DELETE", f"/admin/contenido/delete?pks={v3}").status_code == 404
    )


# ---------------------------------------------------------------------------
# Escritura por formularios
# ---------------------------------------------------------------------------
def test_crear_borrador_y_segundo_borrador(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(entorno, clientes)
    respuesta = clientes["editor2"].post("/admin/contenido/borrador/crear")
    assert respuesta.status_code == 409
    assert "Ya existe un borrador" in respuesta.text
    lista = clientes["editor"].get("/admin/contenido/list").text
    assert "Ya hay un borrador" in lista and "Crear borrador" not in lista
    filas = [f for f in auditoria(entorno.bd) if f[2] == "version_recorrido" and f[1] == "crear"]
    assert [(f[0], f[3], f[4]) for f in filas] == [
        (entorno.editor.id_usuario, str(pk), "exito"),
        (entorno.editor2.id_usuario, str(pk), "rechazado"),
    ]


def test_editar_una_estacion_por_el_formulario(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(entorno, clientes)
    ruta = f"/admin/contenido/estacion/editar/{pk}/EST-03"
    formulario = clientes["editor2"].get(ruta)
    assert formulario.status_code == 200
    datos = _formulario_estacion(formulario.text)
    assert datos["huella"] == huella_estacion(_estacion(entorno, pk, "EST-03"))
    datos.update(nombre="  Nuevo nombre  ", texto="Uno\r\nDos\r\n", pos_x="12,5")
    respuesta = clientes["editor2"].post(ruta, data=datos)
    assert respuesta.status_code == 303, respuesta.text
    assert respuesta.headers["location"].endswith(f"/admin/contenido/details/{pk}")
    estacion = _estacion(entorno, pk, "EST-03")
    assert (estacion.nombre, estacion.texto, str(estacion.pos_x)) == (
        "Nuevo nombre",
        "Uno\nDos",
        "12.50",
    )
    assert auditoria(entorno.bd)[-1] == (
        entorno.editor2.id_usuario,
        "editar",
        "estacion",
        f"{pk}:EST-03",
        "exito",
    )
    # Reenviar el mismo formulario (huella vieja): 409 y se muestran los datos actuales.
    datos["nombre"] = "Otro"
    conflicto = clientes["editor"].post(ruta, data=datos)
    assert conflicto.status_code == 409
    assert "Otro editor cambió esta estación" in conflicto.text
    assert 'value="Nuevo nombre"' in conflicto.text
    assert _estacion(entorno, pk, "EST-03").nombre == "Nuevo nombre"


@pytest.mark.parametrize("conflicto", [True, False])
def test_el_panel_decide_el_conflicto_por_el_campo_no_por_el_texto(
    entorno: Entorno,
    clientes: dict[str, TestClient],
    monkeypatch: pytest.MonkeyPatch,
    conflicto: bool,
) -> None:
    """Con conflicto, los datos actuales; sin el, lo enviado. El texto del mensaje no importa."""
    pk = _borrador(entorno, clientes)
    ruta = f"/admin/contenido/estacion/editar/{pk}/EST-03"
    datos = _formulario_estacion(clientes["editor"].get(ruta).text)
    actual = _estacion(entorno, pk, "EST-03").nombre
    datos["nombre"] = "Enviado por el editor"

    def rechazar(*_a: object, **_k: object) -> None:
        # Mensaje sin «Otro editor cambió»: antes el panel lo detectaba por ese texto.
        raise ErrorContenidoPanel(409, "Rechazo de prueba.", conflicto=conflicto)

    monkeypatch.setattr(vistas_contenido, "editar_estacion", rechazar)
    respuesta = clientes["editor"].post(ruta, data=datos)
    assert respuesta.status_code == 409 and "Rechazo de prueba." in respuesta.text
    if conflicto:
        assert f'value="{actual}"' in respuesta.text
        assert 'value="Enviado por el editor"' not in respuesta.text
    else:
        assert 'value="Enviado por el editor"' in respuesta.text


@pytest.mark.parametrize(
    "cambios",
    [
        {"nombre": ""},
        {"nombre": "a\x00b"},
        {"pos_x": "12.345"},
        {"pos_x": "NaN"},
        {"orden": "999999999999999999999"},
        {"opcion_orden_1": "9"},
        {"especies": ["ESP-1"]},
        {"texto": "x" * 6000},
    ],
)
def test_campo_invalido_da_422_sin_guardar_ni_500(
    entorno: Entorno, clientes: dict[str, TestClient], cambios: dict[str, object]
) -> None:
    pk = _borrador(entorno, clientes)
    ruta = f"/admin/contenido/estacion/editar/{pk}/EST-02"
    datos = _formulario_estacion(clientes["editor"].get(ruta).text)
    antes = _estacion(entorno, pk, "EST-02")
    datos.update(cambios)
    respuesta = clientes["editor"].post(ruta, data=datos)
    assert respuesta.status_code == 422
    assert "Revise los campos marcados" in respuesta.text and "Error:" in respuesta.text
    assert _estacion(entorno, pk, "EST-02") == antes


def test_bytes_no_utf8_y_campos_raros_no_dan_500(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(entorno, clientes)
    cliente = clientes["editor"]
    for cuerpo in (b"nombre=%ED%A0%80&huella=x", b"\xff\xfe=\x00", b"especies=%00&codigo=EST-50"):
        for ruta in (
            f"/admin/contenido/estacion/editar/{pk}/EST-02",
            f"/admin/contenido/estacion/nueva/{pk}",
            f"/admin/contenido/especie/nueva/{pk}",
            f"/admin/contenido/insignia/editar/{pk}/INS-01",
            f"/admin/contenido/especie/eliminar/{pk}/ESP-01",
        ):
            respuesta = cliente.post(
                ruta,
                content=cuerpo,
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )
            assert respuesta.status_code in (409, 422), (ruta, cuerpo, respuesta.status_code)


def test_crear_especie_e_insignia_y_eliminar_con_confirmacion(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(entorno, clientes)
    c = clientes["editor"]
    assert c.get(f"/admin/contenido/especie/nueva/{pk}").status_code == 200
    especie = {
        "codigo": "esp-15",
        "nombre_comun": "Huemul [PRUEBA]",
        "nombre_cientifico": "Hippocamelus bisulcus",
        "grupo": "fauna",
        "descripcion": "Ciervo.",
    }
    assert c.post(f"/admin/contenido/especie/nueva/{pk}", data=especie).status_code == 303
    repetida = c.post(f"/admin/contenido/especie/nueva/{pk}", data=especie)
    assert repetida.status_code == 409 and "Ya existe una especie con ese código" in repetida.text
    insignia = {
        "codigo": "INS-05",
        "nombre": "N",
        "descripcion": "D",
        "tipo_regla": "estaciones_visitadas",
        "umbral": "9",
    }
    assert c.post(f"/admin/contenido/insignia/nueva/{pk}", data=insignia).status_code == 303
    detalle = c.get(f"/admin/contenido/details/{pk}").text
    assert "pide 9, pero la versión tiene 8 estaciones" in detalle  # advertencia, no bloquea
    assert "Especie que no aparece en ninguna estación (no se podría descubrir): ESP-15." in detalle

    # Eliminar: primero una pagina de confirmacion (GET), luego el POST.
    confirmar = c.get(f"/admin/contenido/especie/eliminar/{pk}/ESP-15")
    assert confirmar.status_code == 200 and "Sí, eliminar ESP-15" in confirmar.text
    huella = re.search(r'name="huella" value="([0-9a-f]{64})"', confirmar.text)
    assert huella
    assert (
        c.post(
            f"/admin/contenido/especie/eliminar/{pk}/ESP-15", data={"huella": huella[1]}
        ).status_code
        == 303
    )
    # Una especie en uso: la confirmacion lo advierte y el POST se rechaza con la lista.
    en_uso = c.get(f"/admin/contenido/especie/eliminar/{pk}/ESP-01")
    assert "La especie ESP-01 se usa en la estación EST-01.\nQuítela de esa estación" in en_uso.text
    huella = re.search(r'name="huella" value="([0-9a-f]{64})"', en_uso.text)
    assert huella
    rechazo = c.post(f"/admin/contenido/especie/eliminar/{pk}/ESP-01", data={"huella": huella[1]})
    assert rechazo.status_code == 409
    assert (
        "La especie ESP-01 se usa en la estación EST-01. Quítela de esa estación antes de "
        "eliminarla. No se eliminó nada." in rechazo.text
    )


def test_especie_en_varias_estaciones_se_nombra_en_plural(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(entorno, clientes)
    est = _estacion(entorno, pk, "EST-03")
    editar_estacion(
        entorno.bd,
        entorno.editor.id_usuario,
        pk,
        "EST-03",
        replace(datos_de(est), especies=("ESP-01", *est.especies)),
        huella_estacion(est),
    )
    c = clientes["editor"]
    en_uso = c.get(f"/admin/contenido/especie/eliminar/{pk}/ESP-01")
    assert (
        "La especie ESP-01 se usa en las estaciones EST-01, EST-03.\nQuítela de esas estaciones"
        in en_uso.text
    )
    huella = re.search(r'name="huella" value="([0-9a-f]{64})"', en_uso.text)
    assert huella
    rechazo = c.post(f"/admin/contenido/especie/eliminar/{pk}/ESP-01", data={"huella": huella[1]})
    assert rechazo.status_code == 409
    assert (
        "La especie ESP-01 se usa en las estaciones EST-01, EST-03. Quítela de esas estaciones "
        "antes de eliminarla. No se eliminó nada." in rechazo.text
    )


def test_descartar_con_confirmacion(entorno: Entorno, clientes: dict[str, TestClient]) -> None:
    pk = _borrador(entorno, clientes)
    c = clientes["editor2"]
    confirmar = c.get(f"/admin/contenido/borrador/descartar/{pk}")
    assert confirmar.status_code == 200 and "No se puede deshacer" in confirmar.text
    huella = re.search(r'name="huella" value="([0-9a-f]{64})"', confirmar.text)
    assert huella
    # Sin la huella vigente no se descarta.
    assert (
        c.post(f"/admin/contenido/borrador/descartar/{pk}", data={"huella": "0" * 64}).status_code
        == 409
    )
    respuesta = c.post(f"/admin/contenido/borrador/descartar/{pk}", data={"huella": huella[1]})
    assert respuesta.status_code == 303
    assert c.get(f"/admin/contenido/details/{pk}").status_code == 404
    # La publicada no ofrece descartar y el POST se rechaza (409).
    v3 = entorno.id_version(3)
    assert (
        c.post(f"/admin/contenido/borrador/descartar/{v3}", data={"huella": "x"}).status_code == 409
    )


# ---------------------------------------------------------------------------
# Rol: POST negados auditados, GET no
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("actor", ["publicador", "administrador", "encargado"])
def test_post_de_contenido_negado_por_rol_se_audita_y_da_403(
    entorno: Entorno, clientes: dict[str, TestClient], actor: str
) -> None:
    pk = _borrador(entorno, clientes)
    yo = getattr(entorno, actor).id_usuario
    casos = [
        ("/admin/contenido/borrador/crear", "crear", "version_recorrido", "-"),
        (f"/admin/contenido/borrador/descartar/{pk}", "eliminar", "version_recorrido", str(pk)),
        (f"/admin/contenido/estacion/nueva/{pk}", "crear", "estacion", str(pk)),
        (f"/admin/contenido/estacion/editar/{pk}/EST-01", "editar", "estacion", f"{pk}:EST-01"),
        (f"/admin/contenido/estacion/eliminar/{pk}/EST-01", "eliminar", "estacion", f"{pk}:EST-01"),
        (f"/admin/contenido/especie/editar/{pk}/ESP-01", "editar", "especie", f"{pk}:ESP-01"),
        (f"/admin/contenido/insignia/eliminar/{pk}/INS-01", "eliminar", "insignia", f"{pk}:INS-01"),
    ]
    antes = len(auditoria(entorno.bd))
    for ruta, *_ in casos:
        respuesta = clientes[actor].post(ruta, data={"nombre": "x", "huella": "x"})
        assert respuesta.status_code == 403, ruta
        assert "Sin permiso" in respuesta.text
    assert auditoria(entorno.bd)[antes:] == [
        (yo, accion, entidad, clave, "rechazado") for _r, accion, entidad, clave in casos
    ]
    # Los GET negados no se auditan.
    for ruta, *_ in casos[1:]:
        assert clientes[actor].get(ruta).status_code == 403
    assert len(auditoria(entorno.bd)) == antes + len(casos)
    # Nada cambio en el borrador.
    assert _estacion(entorno, pk, "EST-01") is not None


@pytest.mark.parametrize(
    ("tipo", "codigo", "esperado"),
    [
        ("estacion", "EST-01", "EST-01"),
        ("estacion", "EST-01\n", None),
        ("especie", "ESP-04\n", None),
        ("insignia", "INS-02\n", None),
        ("estacion", "EST-٠١", None),
    ],
)
def test_el_codigo_de_la_ruta_se_compara_completo(
    tipo: str, codigo: str, esperado: str | None
) -> None:
    """Con match y $, un codigo con salto de linea final pasaba (y llegaba asi a id_entidad)."""
    peticion = SimpleNamespace(path_params={"codigo": codigo})
    assert VistaContenido._codigo(peticion, tipo) == esperado  # type: ignore[arg-type]


def test_un_codigo_con_salto_de_linea_en_la_ruta_da_404_y_no_llega_a_la_auditoria(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(entorno, clientes)
    ruta = f"/admin/contenido/estacion/editar/{pk}/EST-01%0A"
    assert clientes["editor"].get(ruta).status_code == 404
    assert clientes["editor"].post(ruta, data={"nombre": "x", "huella": "x"}).status_code == 404
    assert clientes["publicador"].post(ruta, data={"nombre": "x"}).status_code in (403, 404)
    assert not any("\n" in fila[3] for fila in auditoria(entorno.bd))


def test_ninguna_pagina_del_contenido_tiene_codigo_en_linea(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(entorno, clientes)
    rutas = [
        "/admin/contenido/list",
        f"/admin/contenido/details/{pk}",
        f"/admin/contenido/estacion/nueva/{pk}",
        f"/admin/contenido/estacion/editar/{pk}/EST-01",
        f"/admin/contenido/estacion/eliminar/{pk}/EST-01",
        f"/admin/contenido/especie/nueva/{pk}",
        f"/admin/contenido/especie/editar/{pk}/ESP-01",
        f"/admin/contenido/especie/eliminar/{pk}/ESP-01",
        f"/admin/contenido/insignia/nueva/{pk}",
        f"/admin/contenido/insignia/editar/{pk}/INS-01",
        f"/admin/contenido/insignia/eliminar/{pk}/INS-01",
        f"/admin/contenido/borrador/descartar/{pk}",
    ]
    for ruta in rutas:
        html = clientes["editor"].get(ruta).text
        assert '<html lang="es">' in html, ruta
        assert not re.search(r"<script(?![^>]*\bsrc=)", html), ruta
        assert not re.search(r"\sstyle\s*=|<style", html, re.IGNORECASE), ruta
        assert not re.search(r"\son[a-z]+\s*=", html, re.IGNORECASE), ruta
        assert "confirm(" not in html, ruta


@pytest.mark.parametrize(
    ("ruta", "boton"),
    [
        ("/admin/contenido/estacion/editar/{v}/EST-01", "Guardar cambios"),
        ("/admin/contenido/especie/editar/{v}/ESP-01", "Guardar cambios"),
        ("/admin/contenido/insignia/editar/{v}/INS-01", "Guardar cambios"),
        ("/admin/contenido/estacion/nueva/{v}", "Agregar estación"),
        ("/admin/contenido/especie/nueva/{v}", "Agregar especie"),
        ("/admin/contenido/insignia/nueva/{v}", "Agregar insignia"),
    ],
)
def test_el_boton_de_guardar_solo_aparece_en_el_borrador(
    entorno: Entorno, clientes: dict[str, TestClient], ruta: str, boton: str
) -> None:
    pk = _borrador(entorno, clientes)
    en_borrador = clientes["editor"].get(ruta.format(v=pk))
    assert en_borrador.status_code == 200
    assert f'<button type="submit" class="boton">{boton}</button>' in en_borrador.text
    publicada = clientes["editor"].get(ruta.format(v=entorno.id_version(3)))
    assert publicada.status_code == 409
    assert '<button type="submit" class="boton">' not in publicada.text  # solo «Cerrar sesión»
    assert "Esta versión está publicada: no se puede guardar." in publicada.text
    assert "Volver a la versión" in publicada.text


def test_el_formulario_de_una_publicada_no_guarda(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    v3 = entorno.id_version(3)
    ruta = f"/admin/contenido/estacion/editar/{v3}/EST-01"
    pagina = clientes["editor"].get(ruta)
    assert (
        pagina.status_code == 409
        and "Solo se puede cambiar el contenido de un borrador" in pagina.text
    )
    datos = _formulario_estacion(pagina.text)
    datos["nombre"] = "x"
    assert clientes["editor"].post(ruta, data=datos).status_code == 409
    entorno.bd.rollback()
    assert (
        entorno.bd.execute(text("SELECT count(*) FROM estacion WHERE nombre = 'x'")).scalar_one()
        == 0
    )
