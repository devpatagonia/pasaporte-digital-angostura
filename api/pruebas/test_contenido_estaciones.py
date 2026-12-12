"""Estaciones del borrador con su desafio, opciones y especies (HU16, servicio).

Huella de formulario (409 si otro editor cambio la estacion), 404 si ya no existe, 409 por codigo o
posicion repetidos, mover la opcion correcta y reordenar en una sola accion, auditoria en la misma
transaccion con id_entidad «<id_version>:EST-NN».
"""

import threading
from dataclasses import replace
from decimal import Decimal

import pytest
from sqlalchemy import text

from app import servicio_contenido
from app.bd import fabrica_sesiones
from app.contenido import huella_estacion, leer_version
from app.contenido_campos import DatosDesafio, DatosOpcion
from app.servicio_contenido import (
    MENSAJE_NO_ES_BORRADOR,
    ErrorContenidoPanel,
    crear_borrador,
    crear_estacion,
    editar_estacion,
    eliminar_estacion,
    usuarios_que_tocaron_borrador,
)
from pruebas.contenido_ayuda import Entorno, auditoria, datos_de

CONFLICTO = (
    "Otro editor cambió esta estación mientras usted la editaba; se muestran los datos actuales. "
    "No se guardó nada."
)


@pytest.fixture
def borrador(entorno: Entorno) -> int:
    return crear_borrador(entorno.bd, entorno.editor.id_usuario)


def _leida(entorno: Entorno, id_version: int, codigo: str):  # -> EstacionLeida
    entorno.bd.rollback()
    contenido = leer_version(entorno.bd, id_version)
    assert contenido is not None
    estacion = contenido.estacion(codigo)
    assert estacion is not None
    return estacion


def _editar(entorno: Entorno, v: int, codigo: str, actor: int | None = None, **cambios):
    leida = _leida(entorno, v, codigo)
    datos = replace(datos_de(leida), **cambios)
    editar_estacion(
        entorno.bd, actor or entorno.editor2.id_usuario, v, codigo, datos, huella_estacion(leida)
    )


def _nuevas(entorno: Entorno, desde: int) -> list[tuple]:
    return auditoria(entorno.bd)[desde:]


def test_editar_campos_audita_con_id_version(entorno: Entorno, borrador: int) -> None:
    n = len(auditoria(entorno.bd))
    _editar(entorno, borrador, "EST-03", nombre="Otro nombre", pos_x=Decimal("12.34"))
    leida = _leida(entorno, borrador, "EST-03")
    assert (leida.nombre, leida.pos_x) == ("Otro nombre", Decimal("12.34"))
    assert _nuevas(entorno, n) == [
        (entorno.editor2.id_usuario, "editar", "estacion", f"{borrador}:EST-03", "exito")
    ]
    tocaron = usuarios_que_tocaron_borrador(entorno.bd, borrador)
    assert entorno.editor2.id_usuario in tocaron.usuarios and tocaron.historial_completo
    # La publicada no cambio.
    publicada = _leida(entorno, entorno.id_version(3), "EST-03")
    assert publicada.nombre != "Otro nombre"


def test_guardar_sin_cambios_no_audita(entorno: Entorno, borrador: int) -> None:
    n = len(auditoria(entorno.bd))
    _editar(entorno, borrador, "EST-03")
    assert _nuevas(entorno, n) == []


def test_mover_la_opcion_correcta_y_reordenar_en_una_accion(
    entorno: Entorno, borrador: int
) -> None:
    leida = _leida(entorno, borrador, "EST-02")
    assert leida.desafio is not None
    opciones = leida.desafio.opciones
    correcta = next(o.orden for o in opciones if o.es_correcta)
    otra = next(o.orden for o in opciones if not o.es_correcta)
    # Invierte el orden de las opciones y marca como correcta otra.
    nuevas = tuple(
        DatosOpcion(o.texto, len(opciones) + 1 - o.orden, o.orden == otra) for o in opciones
    )
    n = len(auditoria(entorno.bd))
    _editar(
        entorno,
        borrador,
        "EST-02",
        desafio=DatosDesafio(leida.desafio.enunciado, leida.desafio.retroalimentacion, nuevas),
    )
    despues = _leida(entorno, borrador, "EST-02").desafio
    assert despues is not None
    assert [(o.orden, o.texto) for o in despues.opciones] == [
        (len(opciones) + 1 - o.orden, o.texto) for o in reversed(opciones)
    ]
    assert [o.texto for o in despues.opciones if o.es_correcta] == [
        next(o.texto for o in opciones if o.orden == otra)
    ]
    assert correcta != otra
    assert _nuevas(entorno, n) == [
        (entorno.editor2.id_usuario, "editar", "desafio", f"{borrador}:EST-02", "exito")
    ]


def test_quitar_y_agregar_opciones_y_desafio(entorno: Entorno, borrador: int) -> None:
    leida = _leida(entorno, borrador, "EST-01")
    assert leida.desafio is not None
    cuatro = (*datos_de(leida).desafio.opciones, DatosOpcion("Cuarta", 4, False))  # type: ignore[union-attr]
    _editar(entorno, borrador, "EST-01", desafio=replace(datos_de(leida).desafio, opciones=cuatro))  # type: ignore[type-var]
    assert len(_leida(entorno, borrador, "EST-01").desafio.opciones) == 4  # type: ignore[union-attr]
    n = len(auditoria(entorno.bd))
    _editar(entorno, borrador, "EST-01", desafio=None)
    assert _leida(entorno, borrador, "EST-01").desafio is None
    nuevo = DatosDesafio("¿P?", "R", (DatosOpcion("a", 1, True), DatosOpcion("b", 2, False)))
    _editar(entorno, borrador, "EST-08", desafio=nuevo)
    assert [f[1:4] for f in _nuevas(entorno, n)] == [
        ("eliminar", "desafio", f"{borrador}:EST-01"),
        ("crear", "desafio", f"{borrador}:EST-08"),
    ]
    entorno.bd.rollback()
    opciones = entorno.bd.execute(
        text(
            "SELECT count(*) FROM opcion o JOIN desafio d USING (id_desafio) JOIN estacion e "
            "USING (id_estacion) WHERE e.id_version = :v AND e.codigo = 'EST-01'"
        ),
        {"v": borrador},
    ).scalar_one()
    assert opciones == 0


def test_cambiar_las_especies_de_la_estacion(entorno: Entorno, borrador: int) -> None:
    n = len(auditoria(entorno.bd))
    _editar(entorno, borrador, "EST-03", especies=("ESP-05", "ESP-07"))
    assert _leida(entorno, borrador, "EST-03").especies == ("ESP-05", "ESP-07")
    assert [f[1:4] for f in _nuevas(entorno, n)] == [
        ("crear", "estacion_especie", f"{borrador}:EST-03:ESP-07"),
        ("eliminar", "estacion_especie", f"{borrador}:EST-03:ESP-06"),
    ]
    with pytest.raises(ErrorContenidoPanel) as error:
        _editar(entorno, borrador, "EST-03", especies=("ESP-99",))
    assert error.value.codigo == 409


def test_elegir_la_posicion_de_otra_estacion_las_intercambia(
    entorno: Entorno, borrador: int
) -> None:
    n = len(auditoria(entorno.bd))
    _editar(entorno, borrador, "EST-03", orden=5)
    assert (
        _leida(entorno, borrador, "EST-03").orden,
        _leida(entorno, borrador, "EST-05").orden,
    ) == (
        5,
        3,
    )
    assert sorted(f[3] for f in _nuevas(entorno, n)) == [
        f"{borrador}:EST-03",
        f"{borrador}:EST-05",
    ]
    # A una posicion libre simplemente se mueve.
    _editar(entorno, borrador, "EST-08", orden=9)
    assert _leida(entorno, borrador, "EST-08").orden == 9


def test_edicion_simultanea_da_409_y_no_guarda(entorno: Entorno, borrador: int) -> None:
    vieja = _leida(entorno, borrador, "EST-04")
    _editar(entorno, borrador, "EST-04", actor=entorno.editor.id_usuario, tema="Cambio de A")
    with pytest.raises(ErrorContenidoPanel) as error:
        editar_estacion(
            entorno.bd,
            entorno.editor2.id_usuario,
            borrador,
            "EST-04",
            replace(datos_de(vieja), nombre="Cambio de B"),
            huella_estacion(vieja),
        )
    assert (error.value.codigo, error.value.mensaje) == (409, CONFLICTO)
    assert error.value.conflicto
    actual = _leida(entorno, borrador, "EST-04")
    assert (actual.tema, actual.nombre) == ("Cambio de A", vieja.nombre)
    assert auditoria(entorno.bd)[-1] == (
        entorno.editor2.id_usuario,
        "editar",
        "estacion",
        f"{borrador}:EST-04",
        "rechazado",
    )


def test_dos_guardados_simultaneos_con_la_misma_huella(entorno: Entorno, borrador: int) -> None:
    leida = _leida(entorno, borrador, "EST-06")
    barrera = threading.Barrier(2)
    resultados: list[str | int] = []

    def guardar(actor: int, nombre: str) -> None:
        with fabrica_sesiones()() as sesion:
            barrera.wait(5)
            try:
                editar_estacion(
                    sesion,
                    actor,
                    borrador,
                    "EST-06",
                    replace(datos_de(leida), nombre=nombre),
                    huella_estacion(leida),
                )
                resultados.append(nombre)
            except ErrorContenidoPanel as error:
                resultados.append(error.codigo)

    hilos = [
        threading.Thread(target=guardar, args=(entorno.editor.id_usuario, "Nombre A")),
        threading.Thread(target=guardar, args=(entorno.editor2.id_usuario, "Nombre B")),
    ]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join(20)
    assert sorted(resultados, key=str)[0] == 409 and len(resultados) == 2
    ganador = next(r for r in resultados if r != 409)
    assert _leida(entorno, borrador, "EST-06").nombre == ganador


def test_eliminar_la_estacion_quita_su_desafio_opciones_y_relaciones(
    entorno: Entorno, borrador: int
) -> None:
    leida = _leida(entorno, borrador, "EST-02")
    n = len(auditoria(entorno.bd))
    eliminar_estacion(
        entorno.bd, entorno.editor2.id_usuario, borrador, "EST-02", huella_estacion(leida)
    )
    entorno.bd.rollback()
    contenido = leer_version(entorno.bd, borrador)
    assert contenido is not None and contenido.estacion("EST-02") is None
    assert len(contenido.estaciones) == 7
    assert _nuevas(entorno, n) == [
        (entorno.editor2.id_usuario, "eliminar", "estacion", f"{borrador}:EST-02", "exito")
    ]
    # Ya no existe: editar o eliminar de nuevo da 404 (sin auditar).
    for intento in (
        lambda: editar_estacion(
            entorno.bd, entorno.editor.id_usuario, borrador, "EST-02", datos_de(leida), "x"
        ),
        lambda: eliminar_estacion(entorno.bd, entorno.editor.id_usuario, borrador, "EST-02", "x"),
    ):
        with pytest.raises(ErrorContenidoPanel) as error:
            intento()
        assert error.value.codigo == 404
    assert len(auditoria(entorno.bd)) == n + 1


def test_crear_estacion_con_codigo_o_posicion_repetidos(entorno: Entorno, borrador: int) -> None:
    base = datos_de(_leida(entorno, borrador, "EST-08"))
    with pytest.raises(ErrorContenidoPanel) as error:
        crear_estacion(
            entorno.bd, entorno.editor.id_usuario, borrador, "EST-08", replace(base, orden=9)
        )
    assert error.value.codigo == 409 and "código" in error.value.mensaje
    with pytest.raises(ErrorContenidoPanel) as error:
        crear_estacion(entorno.bd, entorno.editor.id_usuario, borrador, "EST-09", base)
    assert error.value.codigo == 409 and "posición 8" in error.value.mensaje
    n = len(auditoria(entorno.bd))
    crear_estacion(
        entorno.bd,
        entorno.editor.id_usuario,
        borrador,
        "EST-09",
        replace(base, orden=9, especies=("ESP-01",)),
    )
    nueva = _leida(entorno, borrador, "EST-09")
    assert (nueva.orden, nueva.especies) == (9, ("ESP-01",))
    assert [f[1:4] for f in _nuevas(entorno, n)] == [
        ("crear", "estacion", f"{borrador}:EST-09"),
        ("crear", "estacion_especie", f"{borrador}:EST-09:ESP-01"),
    ]


def test_el_respaldo_de_la_base_para_el_codigo_repetido(
    entorno: Entorno, borrador: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Si la comprobacion previa fallara, la restriccion unica se traduce por su nombre."""
    base = datos_de(_leida(entorno, borrador, "EST-08"))
    monkeypatch.setattr(servicio_contenido, "_existe_codigo", lambda *_a: False)
    with pytest.raises(ErrorContenidoPanel) as error:
        crear_estacion(
            entorno.bd, entorno.editor.id_usuario, borrador, "EST-08", replace(base, orden=9)
        )
    assert error.value.codigo == 409
    assert error.value.mensaje == "Ya existe una estación con ese código en el borrador."


def test_fuera_del_borrador_se_rechaza(entorno: Entorno, borrador: int) -> None:
    v3 = entorno.id_version(3)
    leida = _leida(entorno, v3, "EST-01")
    with pytest.raises(ErrorContenidoPanel) as error:
        editar_estacion(
            entorno.bd,
            entorno.editor.id_usuario,
            v3,
            "EST-01",
            replace(datos_de(leida), nombre="x"),
            huella_estacion(leida),
        )
    assert (error.value.codigo, error.value.mensaje) == (409, MENSAJE_NO_ES_BORRADOR)
    assert not error.value.conflicto
    assert auditoria(entorno.bd)[-1] == (
        entorno.editor.id_usuario,
        "editar",
        "estacion",
        f"{v3}:EST-01",
        "rechazado",
    )


def test_solo_el_editor(entorno: Entorno, borrador: int) -> None:
    with pytest.raises(ErrorContenidoPanel) as error:
        _editar(entorno, borrador, "EST-01", actor=entorno.publicador.id_usuario, nombre="x")
    assert error.value.codigo == 403
    assert auditoria(entorno.bd)[-1][0] == entorno.publicador.id_usuario
    assert auditoria(entorno.bd)[-1][4] == "rechazado"
    tocaron = usuarios_que_tocaron_borrador(entorno.bd, borrador).usuarios
    assert entorno.publicador.id_usuario not in tocaron


def test_si_falla_la_auditoria_no_se_guarda(
    entorno: Entorno, borrador: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fallar(*_a: object, **_k: object) -> None:
        raise RuntimeError("falla simulada")

    monkeypatch.setattr(servicio_contenido, "_auditar", fallar)
    with pytest.raises(RuntimeError):
        _editar(entorno, borrador, "EST-01", nombre="No debe quedar", especies=("ESP-03",))
    monkeypatch.undo()
    leida = _leida(entorno, borrador, "EST-01")
    assert leida.nombre != "No debe quedar" and leida.especies == ("ESP-01", "ESP-02")
