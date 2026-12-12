"""Especies e insignias del borrador (HU16, servicio): mismas reglas que las estaciones.

Codigo fijo al crear, huella de formulario (409), 404 si ya no existe, 409 por codigo repetido,
auditoria «<id_version>:ESP-NN» o «<id_version>:INS-NN», y eliminar una especie en uso se rechaza
con la lista de estaciones.
"""

from dataclasses import replace
from types import SimpleNamespace

import pytest
from sqlalchemy import text

from app import servicio_contenido, servicio_usuarios
from app.contenido import (
    ContenidoVersion,
    huella_especie,
    huella_estacion,
    huella_insignia,
    leer_version,
)
from app.contenido_campos import DatosEspecie, DatosImagenFormulario, DatosInsignia
from app.modelos import UsuarioAdmin
from app.servicio_contenido import (
    MENSAJE_ESPECIE_ELEGIDA_NO_EXISTE,
    MENSAJE_ESPECIE_EN_USO,
    MENSAJE_INTEGRIDAD,
    MENSAJE_NO_ES_BORRADOR,
    ErrorContenidoPanel,
    Intento,
    crear_borrador,
    crear_especie,
    crear_insignia,
    editar_especie,
    editar_estacion,
    editar_insignia,
    eliminar_especie,
    eliminar_insignia,
    traducir_integridad,
    usuarios_que_tocaron_borrador,
)
from pruebas.contenido_ayuda import Entorno, auditoria, datos_de
from pruebas.guardia_base import exigir_base_de_pruebas

ESPECIE = DatosEspecie("Coigüe [PRUEBA]", "Nothofagus dombeyi", "flora", None, "Árbol.", None)
INSIGNIA = DatosInsignia("Explorador [PRUEBA]", "Visita dos estaciones", "estaciones_visitadas", 2)


@pytest.fixture
def borrador(entorno: Entorno) -> int:
    return crear_borrador(entorno.bd, entorno.editor.id_usuario)


def _contenido(entorno: Entorno, v: int):  # -> ContenidoVersion
    entorno.bd.rollback()
    contenido = leer_version(entorno.bd, v)
    assert contenido is not None
    return contenido


def _datos_especie(entorno: Entorno, v: int, codigo: str) -> tuple[DatosEspecie, str]:
    e = _contenido(entorno, v).especie(codigo)
    assert e is not None
    datos = DatosEspecie(
        e.nombre_comun,
        e.nombre_cientifico,
        e.grupo,
        e.estado_conservacion,
        e.descripcion,
        e.lugar_observacion,
        DatosImagenFormulario(
            licencia_imagen=e.licencia_imagen,
            origen_imagen=e.origen_imagen,
            texto_alternativo=e.texto_alternativo,
        ),
    )
    return datos, huella_especie(e)


def _datos_insignia(entorno: Entorno, v: int, codigo: str) -> tuple[DatosInsignia, str]:
    i = _contenido(entorno, v).insignia(codigo)
    assert i is not None
    return DatosInsignia(i.nombre, i.descripcion, i.tipo_regla, i.umbral), huella_insignia(i)


# ---------------------------------------------------------------------------
# Especies
# ---------------------------------------------------------------------------
def test_crear_editar_y_eliminar_una_especie(entorno: Entorno, borrador: int) -> None:
    yo = entorno.editor2.id_usuario
    n = len(auditoria(entorno.bd))
    crear_especie(entorno.bd, yo, borrador, "ESP-15", ESPECIE)
    datos, huella = _datos_especie(entorno, borrador, "ESP-15")
    assert datos == ESPECIE
    editar_especie(entorno.bd, yo, borrador, "ESP-15", replace(datos, grupo="fauna"), huella)
    assert _contenido(entorno, borrador).especie("ESP-15").grupo == "fauna"  # type: ignore[union-attr]
    _, huella = _datos_especie(entorno, borrador, "ESP-15")
    eliminar_especie(entorno.bd, yo, borrador, "ESP-15", huella)
    assert _contenido(entorno, borrador).especie("ESP-15") is None
    assert [f[1:] for f in auditoria(entorno.bd)[n:]] == [
        ("crear", "especie", f"{borrador}:ESP-15", "exito"),
        ("editar", "especie", f"{borrador}:ESP-15", "exito"),
        ("eliminar", "especie", f"{borrador}:ESP-15", "exito"),
    ]
    assert yo in usuarios_que_tocaron_borrador(entorno.bd, borrador).usuarios


def test_eliminar_una_especie_en_uso_se_rechaza_con_la_lista(
    entorno: Entorno, borrador: int
) -> None:
    # ESP-01 queda en dos estaciones.
    est = _contenido(entorno, borrador).estacion("EST-03")
    assert est is not None
    editar_estacion(
        entorno.bd,
        entorno.editor.id_usuario,
        borrador,
        "EST-03",
        replace(datos_de(est), especies=("ESP-01", *est.especies)),
        huella_estacion(est),
    )
    _, huella = _datos_especie(entorno, borrador, "ESP-01")
    with pytest.raises(ErrorContenidoPanel) as error:
        eliminar_especie(entorno.bd, entorno.editor.id_usuario, borrador, "ESP-01", huella)
    assert error.value.codigo == 409
    assert error.value.mensaje == (
        "La especie ESP-01 se usa en las estaciones EST-01, EST-03. Quítela de esas estaciones "
        "antes de eliminarla. No se eliminó nada."
    )
    assert _contenido(entorno, borrador).especie("ESP-01") is not None
    assert auditoria(entorno.bd)[-1][1:] == (
        "eliminar",
        "especie",
        f"{borrador}:ESP-01",
        "rechazado",
    )


def test_eliminar_una_especie_en_una_sola_estacion_usa_el_singular(
    entorno: Entorno, borrador: int
) -> None:
    # ESP-02 solo esta en EST-01 (contenido de prueba).
    assert _contenido(entorno, borrador).estaciones_con_especie("ESP-02") == ("EST-01",)
    _, huella = _datos_especie(entorno, borrador, "ESP-02")
    with pytest.raises(ErrorContenidoPanel) as error:
        eliminar_especie(entorno.bd, entorno.editor.id_usuario, borrador, "ESP-02", huella)
    assert error.value.codigo == 409
    assert error.value.mensaje == (
        "La especie ESP-02 se usa en la estación EST-01. Quítela de esa estación antes de "
        "eliminarla. No se eliminó nada."
    )
    assert _contenido(entorno, borrador).especie("ESP-02") is not None


def test_especie_codigo_repetido_huella_vencida_y_404(entorno: Entorno, borrador: int) -> None:
    yo = entorno.editor.id_usuario
    with pytest.raises(ErrorContenidoPanel) as error:
        crear_especie(entorno.bd, yo, borrador, "ESP-01", ESPECIE)
    assert (error.value.codigo, error.value.mensaje) == (
        409,
        "Ya existe una especie con ese código en el borrador.",
    )
    assert not error.value.conflicto  # el panel muestra lo enviado, no los datos actuales
    datos, huella = _datos_especie(entorno, borrador, "ESP-02")
    editar_especie(entorno.bd, yo, borrador, "ESP-02", replace(datos, descripcion="Otra."), huella)
    with pytest.raises(ErrorContenidoPanel) as error:
        editar_especie(entorno.bd, yo, borrador, "ESP-02", replace(datos, grupo="flora"), huella)
    assert error.value.codigo == 409 and "esta especie" in error.value.mensaje
    # Edicion simultanea: el panel lo sabe por el campo, no por el texto del mensaje.
    assert error.value.conflicto
    with pytest.raises(ErrorContenidoPanel) as error:
        editar_especie(entorno.bd, yo, borrador, "ESP-77", datos, huella)
    assert error.value.codigo == 404


def test_especie_respaldo_del_codigo_unico(
    entorno: Entorno, borrador: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(servicio_contenido, "_existe_codigo", lambda *_a: False)
    with pytest.raises(ErrorContenidoPanel) as error:
        crear_especie(entorno.bd, entorno.editor.id_usuario, borrador, "ESP-01", ESPECIE)
    assert (error.value.codigo, error.value.mensaje) == (
        409,
        "Ya existe una especie con ese código en el borrador.",
    )


# ---------------------------------------------------------------------------
# Insignias
# ---------------------------------------------------------------------------
def test_crear_editar_y_eliminar_una_insignia(entorno: Entorno, borrador: int) -> None:
    yo = entorno.editor2.id_usuario
    n = len(auditoria(entorno.bd))
    crear_insignia(entorno.bd, yo, borrador, "INS-05", INSIGNIA)
    datos, huella = _datos_insignia(entorno, borrador, "INS-05")
    assert datos == INSIGNIA
    editar_insignia(entorno.bd, yo, borrador, "INS-05", replace(datos, umbral=3), huella)
    # Sin cambios: no audita.
    datos, huella = _datos_insignia(entorno, borrador, "INS-05")
    editar_insignia(entorno.bd, yo, borrador, "INS-05", datos, huella)
    eliminar_insignia(entorno.bd, yo, borrador, "INS-05", huella)
    assert [f[1:] for f in auditoria(entorno.bd)[n:]] == [
        ("crear", "insignia", f"{borrador}:INS-05", "exito"),
        ("editar", "insignia", f"{borrador}:INS-05", "exito"),
        ("eliminar", "insignia", f"{borrador}:INS-05", "exito"),
    ]


def test_insignia_codigo_repetido_huella_vencida_404_y_fuera_del_borrador(
    entorno: Entorno, borrador: int
) -> None:
    yo = entorno.editor.id_usuario
    with pytest.raises(ErrorContenidoPanel) as error:
        crear_insignia(entorno.bd, yo, borrador, "INS-01", INSIGNIA)
    assert error.value.codigo == 409 and "insignia con ese código" in error.value.mensaje
    datos, huella = _datos_insignia(entorno, borrador, "INS-02")
    editar_insignia(entorno.bd, yo, borrador, "INS-02", replace(datos, umbral=5), huella)
    with pytest.raises(ErrorContenidoPanel) as error:
        eliminar_insignia(entorno.bd, yo, borrador, "INS-02", huella)
    assert error.value.codigo == 409 and "esta insignia" in error.value.mensaje
    assert error.value.conflicto
    with pytest.raises(ErrorContenidoPanel) as error:
        eliminar_insignia(entorno.bd, yo, borrador, "INS-77", huella)
    assert error.value.codigo == 404
    v3 = entorno.id_version(3)
    datos, huella = _datos_insignia(entorno, v3, "INS-01")
    with pytest.raises(ErrorContenidoPanel) as error:
        editar_insignia(entorno.bd, yo, v3, "INS-01", replace(datos, umbral=2), huella)
    assert (error.value.codigo, error.value.mensaje) == (409, MENSAJE_NO_ES_BORRADOR)


# ---------------------------------------------------------------------------
# P11: la auditoria identifica con certeza a quien toco el borrador
# ---------------------------------------------------------------------------
def test_usuarios_que_tocaron_borrador_incluye_todo_cambio_y_excluye_lo_demas(
    entorno: Entorno, borrador: int
) -> None:
    bd = entorno.bd
    # Usuarios extra con rol editor, cada uno toca una sola parte.
    from pruebas.contenido_ayuda import _hash
    from pruebas.panel_ayuda import crear_usuario

    def editor(nombre: str) -> int:
        return crear_usuario(
            bd, f"{nombre}@ejemplo.cl", ("editor",), hash_contrasena=_hash()
        ).id_usuario

    estacion, desafio, opciones, especie, relacion, insignia, mirador, rechazado = (
        editor(n)
        for n in (
            "estacion",
            "desafio",
            "opciones",
            "especie",
            "relacion",
            "insignia",
            "mirador",
            "rechazado",
        )
    )
    c = _contenido(entorno, borrador)
    e1 = c.estacion("EST-01")
    assert e1 is not None
    editar_estacion(
        bd, estacion, borrador, "EST-01", replace(datos_de(e1), tema="T"), huella_estacion(e1)
    )
    e2 = _contenido(entorno, borrador).estacion("EST-02")
    assert e2 is not None and e2.desafio is not None
    d2 = datos_de(e2)
    editar_estacion(
        bd,
        desafio,
        borrador,
        "EST-02",
        replace(d2, desafio=replace(d2.desafio, enunciado="E")),  # type: ignore[type-var]
        huella_estacion(e2),
    )
    e3 = _contenido(entorno, borrador).estacion("EST-03")
    assert e3 is not None
    d3 = datos_de(e3)
    opcion = d3.desafio.opciones[0]  # type: ignore[union-attr]
    editar_estacion(
        bd,
        opciones,
        borrador,
        "EST-03",
        replace(
            d3,
            desafio=replace(
                d3.desafio, opciones=(replace(opcion, texto="O"), *d3.desafio.opciones[1:])
            ),
        ),  # type: ignore[union-attr, type-var]
        huella_estacion(e3),
    )
    datos, huella = _datos_especie(entorno, borrador, "ESP-04")
    editar_especie(bd, especie, borrador, "ESP-04", replace(datos, descripcion="D"), huella)
    e5 = _contenido(entorno, borrador).estacion("EST-05")
    assert e5 is not None
    editar_estacion(
        bd,
        relacion,
        borrador,
        "EST-05",
        replace(datos_de(e5), especies=("ESP-09",)),
        huella_estacion(e5),
    )
    datos_i, huella_i = _datos_insignia(entorno, borrador, "INS-03")
    editar_insignia(bd, insignia, borrador, "INS-03", replace(datos_i, umbral=2), huella_i)
    # Mirar no deja rastro; un intento rechazado no cuenta.
    leer_version(bd, borrador)
    with pytest.raises(ErrorContenidoPanel):
        editar_insignia(bd, rechazado, borrador, "INS-03", replace(datos_i, umbral=1), huella_i)

    tocaron = usuarios_que_tocaron_borrador(bd, borrador).usuarios
    assert tocaron == {
        entorno.editor.id_usuario,  # creo el borrador
        estacion,
        desafio,
        opciones,
        especie,
        relacion,
        insignia,
    }
    assert mirador not in tocaron and rechazado not in tocaron
    # Cambios en OTRA version (p. ej. un id que empieza igual) no cuentan.
    otra = usuarios_que_tocaron_borrador(bd, borrador * 10 + 1)
    assert otra.usuarios == set() and not otra.historial_completo


def test_crear_o_editar_la_cuenta_con_el_mismo_id_no_es_tocar_el_borrador(
    entorno: Entorno, borrador: int
) -> None:
    """La cuenta con id_usuario igual al id_version audita «usuario_admin», «<id>»: no cuenta."""
    bd = entorno.bd
    admin = entorno.administrador.id_usuario
    bd.rollback()
    cuenta = bd.get(UsuarioAdmin, borrador)
    if cuenta is None:
        # La proxima cuenta tendra id_usuario == id_version (solo en la base de pruebas).
        exigir_base_de_pruebas(bd)
        bd.execute(
            text("SELECT setval(pg_get_serial_sequence('usuario_admin', 'id_usuario'), :v, false)"),
            {"v": borrador},
        )
        bd.commit()
        creada = servicio_usuarios.crear_usuario(bd, admin, "cuenta@ejemplo.cl", ["encargado"])
        assert creada.id_usuario == borrador
        roles = ["encargado"]
    else:
        roles = [r.rol for r in cuenta.roles]
    servicio_usuarios.editar_usuario(bd, admin, borrador, "cuenta.editada@ejemplo.cl", roles)
    filas = [f for f in auditoria(bd) if f[0] == admin]
    assert (admin, "editar", "usuario_admin", str(borrador), "exito") in filas
    assert usuarios_que_tocaron_borrador(bd, borrador).usuarios == {entorno.editor.id_usuario}


# ---------------------------------------------------------------------------
# Respaldo de la llave foranea de la especie: mensaje segun lo que se intentaba
# ---------------------------------------------------------------------------
def test_llave_foranea_al_eliminar_una_especie_en_uso(
    entorno: Entorno, borrador: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Si la comprobacion previa fallara, la base impide borrarla: «todavía se usa»."""
    monkeypatch.setattr(ContenidoVersion, "estaciones_con_especie", lambda _c, _codigo: ())
    _, huella = _datos_especie(entorno, borrador, "ESP-02")
    with pytest.raises(ErrorContenidoPanel) as error:
        eliminar_especie(entorno.bd, entorno.editor.id_usuario, borrador, "ESP-02", huella)
    assert (error.value.codigo, error.value.mensaje) == (409, MENSAJE_ESPECIE_EN_USO)
    assert auditoria(entorno.bd)[-1][1:] == (
        "eliminar",
        "especie",
        f"{borrador}:ESP-02",
        "rechazado",
    )


def test_llave_foranea_al_guardar_una_estacion_con_una_especie_que_ya_no_existe(
    entorno: Entorno, borrador: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Otro editor elimino la especie entre la lectura y el guardado: no «todavía se usa»."""
    est = _contenido(entorno, borrador).estacion("EST-03")
    assert est is not None and "ESP-02" not in est.especies
    # Simula la carrera: la especie se busca, pero su id ya no existe al insertar la relacion.
    monkeypatch.setattr(
        servicio_contenido, "_ids_especie", lambda _bd, _v, codigos: dict.fromkeys(codigos, -1)
    )
    with pytest.raises(ErrorContenidoPanel) as error:
        editar_estacion(
            entorno.bd,
            entorno.editor.id_usuario,
            borrador,
            "EST-03",
            replace(datos_de(est), especies=tuple(sorted(("ESP-02", *est.especies)))),
            huella_estacion(est),
        )
    assert (error.value.codigo, error.value.mensaje) == (409, MENSAJE_ESPECIE_ELEGIDA_NO_EXISTE)
    assert "todavía se usa" not in error.value.mensaje
    assert auditoria(entorno.bd)[-1][1:] == (
        "editar",
        "estacion",
        f"{borrador}:EST-03",
        "rechazado",
    )
    assert _contenido(entorno, borrador).estacion("EST-03") == est  # no se guardo nada


@pytest.mark.parametrize(
    ("entidad", "mensaje"),
    [
        ("especie", MENSAJE_ESPECIE_EN_USO),
        ("estacion", MENSAJE_ESPECIE_ELEGIDA_NO_EXISTE),
        ("insignia", MENSAJE_INTEGRIDAD),
        (None, MENSAJE_INTEGRIDAD),
    ],
)
def test_traduccion_de_la_llave_foranea_segun_la_entidad(entidad: str | None, mensaje: str) -> None:
    error = SimpleNamespace(
        orig=SimpleNamespace(
            diag=SimpleNamespace(constraint_name="fk_estacion_especie_id_especie_especie")
        )
    )
    intento = None if entidad is None else Intento("editar", entidad, "1:X")
    assert traducir_integridad(error, intento) == (409, mensaje)  # type: ignore[arg-type]
