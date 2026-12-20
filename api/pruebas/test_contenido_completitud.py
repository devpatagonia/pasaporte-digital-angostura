"""Completitud de una version (app/contenido_completitud.py): errores, advertencias y equivalencia.

La equivalencia exigida: revisar(version) no tiene errores si y solo si validar_paquete acepta
serializar(version). Se prueba sobre la v3 real y sobre muchas variaciones de ella (sin base de
datos: las variaciones se arman sobre el agregado leido una vez).
"""

from collections.abc import Callable
from dataclasses import replace
from decimal import Decimal
from pathlib import Path

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.cargar_contenido import ErrorContenido, cargar_archivo, validar_paquete
from app.config import obtener_configuracion
from app.contenido import (
    ContenidoVersion,
    DesafioLeido,
    EspecieLeida,
    EstacionLeida,
    ImagenLeida,
    InsigniaLeida,
    OpcionLeida,
    leer_version,
    serializar,
)
from app.contenido_completitud import revisar
from pruebas.guardia_base import exigir_base_de_pruebas

RUTA_V3 = Path(obtener_configuracion().ruta_contenido)
VACIAR = (
    "TRUNCATE version_recorrido, estacion, especie, estacion_especie, desafio, opcion, "
    "insignia, sesion_visita CASCADE"
)


def _vaciar(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(text(VACIAR))
    bd.commit()


@pytest.fixture(scope="module")
def v3() -> ContenidoVersion:
    from app.bd import fabrica_sesiones

    with fabrica_sesiones()() as bd:
        _vaciar(bd)
        cargar_archivo(bd, RUTA_V3)
        bd.rollback()
        id_version = bd.execute(text("SELECT id_version FROM version_recorrido")).scalar_one()
        contenido = leer_version(bd, id_version)
        _vaciar(bd)
    assert contenido is not None
    return contenido


def _acepta(contenido: ContenidoVersion) -> bool:
    try:
        validar_paquete(serializar(contenido))
    except ErrorContenido:
        return False
    return True


Cambio = Callable[[ContenidoVersion], ContenidoVersion]


def _estacion(c: ContenidoVersion, i: int, **cambios: object) -> ContenidoVersion:
    estaciones = list(c.estaciones)
    estaciones[i] = replace(estaciones[i], **cambios)  # type: ignore[arg-type]
    return replace(c, estaciones=tuple(estaciones))


def _desafio(c: ContenidoVersion, i: int, **cambios: object) -> ContenidoVersion:
    desafio = c.estaciones[i].desafio
    assert desafio is not None
    return _estacion(c, i, desafio=replace(desafio, **cambios))  # type: ignore[arg-type]


def _opciones(c: ContenidoVersion, i: int, opciones: list[OpcionLeida]) -> ContenidoVersion:
    return _desafio(c, i, opciones=tuple(opciones))


def _especie(c: ContenidoVersion, i: int, **cambios: object) -> ContenidoVersion:
    especies = list(c.especies)
    especies[i] = replace(especies[i], **cambios)  # type: ignore[arg-type]
    return replace(c, especies=tuple(especies))


def _insignia(c: ContenidoVersion, cual: str, **cambios: object) -> ContenidoVersion:
    return replace(
        c,
        insignias=tuple(
            replace(i, **cambios) if i.codigo == cual else i  # type: ignore[arg-type]
            for i in c.insignias
        ),
    )


def _quitar_estacion(c: ContenidoVersion, codigo: str) -> ContenidoVersion:
    return replace(c, estaciones=tuple(e for e in c.estaciones if e.codigo != codigo))


OP = OpcionLeida
SHA_IMG = "a" * 64
IMG_OK = ImagenLeida(SHA_IMG, 1024, "image/png")
VARIACIONES: dict[str, Cambio] = {
    "sin-estaciones": lambda c: replace(c, estaciones=(), especies=()),
    "codigo-estacion": lambda c: _estacion(c, 0, codigo="EST-1"),
    "codigo-estacion-repetido": lambda c: _estacion(c, 1, codigo="EST-01"),
    # Solo digitos ASCII (en la carga, \d aceptaba otros digitos Unicode) y sin salto final.
    "codigo-estacion-digitos-unicode": lambda c: _estacion(c, 0, codigo="EST-٠١"),
    "codigo-estacion-salto-final": lambda c: _estacion(c, 0, codigo="EST-01\n"),
    "codigo-especie-digitos-unicode": lambda c: _especie(c, 0, codigo="ESP-٠١"),
    "codigo-insignia-digitos-unicode": lambda c: _insignia(c, "INS-01", codigo="INS-٠١"),
    "orden-con-hueco": lambda c: _estacion(c, 7, orden=9),
    "orden-repetido": lambda c: _estacion(c, 7, orden=1),
    "nombre-vacio": lambda c: _estacion(c, 0, nombre=""),
    "nombre-largo": lambda c: _estacion(c, 0, nombre="x" * 81),
    "fuente-larga": lambda c: _estacion(c, 0, fuente="x" * 301),
    "texto-vacio": lambda c: _estacion(c, 2, texto=""),
    "posicion": lambda c: _estacion(c, 0, pos_x=Decimal("100.5")),
    "imagen-sin-licencia": lambda c: _estacion(
        replace(c, imagenes=(*c.imagenes, IMG_OK)),
        0,
        imagen_sha256=SHA_IMG,
        licencia_imagen=None,
        origen_imagen="Equipo",
        texto_alternativo="Vista",
    ),
    "imagen-sin-origen": lambda c: _estacion(
        replace(c, imagenes=(*c.imagenes, IMG_OK)),
        0,
        imagen_sha256=SHA_IMG,
        licencia_imagen="CC BY 4.0",
        origen_imagen=None,
        texto_alternativo="Vista",
    ),
    "imagen-sin-alt": lambda c: _estacion(
        replace(c, imagenes=(*c.imagenes, IMG_OK)),
        0,
        imagen_sha256=SHA_IMG,
        licencia_imagen="CC BY 4.0",
        origen_imagen="Equipo",
        texto_alternativo=None,
    ),
    "imagen-sin-manifiesto": lambda c: _estacion(
        c,
        1,
        imagen_sha256=SHA_IMG,
        licencia_imagen="CC BY 4.0",
        origen_imagen="Equipo",
        texto_alternativo="Vista",
    ),
    "imagen-vacia-sin-licencia": lambda c: _estacion(c, 1, imagen_sha256=""),
    "imagen-con-licencia-vacia": lambda c: _estacion(
        replace(c, imagenes=(*c.imagenes, IMG_OK)),
        1,
        imagen_sha256=SHA_IMG,
        licencia_imagen="",
        origen_imagen="Equipo",
        texto_alternativo="Vista",
    ),
    "especie-repetida-en-estacion": lambda c: _estacion(c, 0, especies=("ESP-01", "ESP-01")),
    "dos-opciones": lambda c: _opciones(c, 0, list(c.estaciones[0].desafio.opciones[:2])),  # type: ignore[union-attr]
    "cinco-opciones": lambda c: _opciones(
        c,
        0,
        [*c.estaciones[0].desafio.opciones, OP(4, "d", False), OP(5, "e", False)],  # type: ignore[union-attr]
    ),
    "cuatro-opciones": lambda c: _opciones(
        c,
        0,
        [*c.estaciones[0].desafio.opciones, OP(4, "d", False)],  # type: ignore[union-attr]
    ),
    "sin-correcta": lambda c: _opciones(
        c, 0, [OP(1, "a", False), OP(2, "b", False), OP(3, "c", False)]
    ),
    "dos-correctas": lambda c: _opciones(
        c, 0, [OP(1, "a", True), OP(2, "b", True), OP(3, "c", False)]
    ),
    "posiciones-opciones": lambda c: _opciones(
        c, 0, [OP(1, "a", True), OP(2, "b", False), OP(4, "c", False)]
    ),
    "opcion-vacia": lambda c: _opciones(
        c, 0, [OP(1, "", True), OP(2, "b", False), OP(3, "c", False)]
    ),
    "enunciado-largo": lambda c: _desafio(c, 0, enunciado="x" * 301),
    "retroalimentacion-vacia": lambda c: _desafio(c, 0, retroalimentacion=""),
    "sin-desafio": lambda c: _estacion(c, 0, desafio=None),
    "codigo-especie": lambda c: _especie(c, 0, codigo="E-1"),
    "grupo": lambda c: _especie(c, 0, grupo="hongo"),
    "nombre-cientifico-largo": lambda c: _especie(c, 0, nombre_cientifico="x" * 121),
    "estado-largo": lambda c: _especie(c, 0, estado_conservacion="x" * 41),
    "descripcion-vacia": lambda c: _especie(c, 0, descripcion=""),
    "especie-sin-licencia": lambda c: _especie(
        replace(c, imagenes=(*c.imagenes, IMG_OK)),
        1,
        imagen_sha256=SHA_IMG,
        licencia_imagen=None,
        origen_imagen="Equipo",
        texto_alternativo="Vista",
    ),
    "especie-inexistente": lambda c: _estacion(c, 0, especies=("ESP-01", "ESP-99")),
    "especie-sin-estacion": lambda c: _estacion(c, 0, especies=("ESP-02",)),
    "especies-inexistentes": lambda c: _estacion(c, 0, especies=("ESP-01", "ESP-98", "ESP-99")),
    "especies-sin-estacion": lambda c: _estacion(c, 0, especies=()),
    "codigos-estacion-repetidos": lambda c: _estacion(
        _estacion(c, 1, codigo="EST-01"), 3, codigo="EST-03"
    ),
    "codigo-insignia-repetido": lambda c: _insignia(c, "INS-02", codigo="INS-01"),
    "codigo-insignia": lambda c: _insignia(c, "INS-01", codigo="INS-1"),
    "umbral-cero": lambda c: _insignia(c, "INS-01", umbral=0),
    "regla": lambda c: _insignia(c, "INS-01", tipo_regla="otra"),
    "recorrido-completo": lambda c: _insignia(c, "INS-04", umbral=7),
    "sin-estacion-8": lambda c: _quitar_estacion(c, "EST-08"),
    "umbral-inalcanzable": lambda c: _insignia(c, "INS-01", umbral=9),
    "sin-insignias": lambda c: replace(c, insignias=()),
}


def test_la_v3_esta_completa_y_sin_advertencias(v3: ContenidoVersion) -> None:
    revision = revisar(v3)
    assert revision.errores == () and revision.advertencias == ()
    assert _acepta(v3)


@pytest.mark.parametrize("nombre", list(VARIACIONES))
def test_sin_errores_si_y_solo_si_validar_paquete_acepta(v3: ContenidoVersion, nombre: str) -> None:
    variacion = VARIACIONES[nombre](v3)
    assert revisar(variacion).completa == _acepta(variacion), (nombre, revisar(variacion))


@pytest.mark.parametrize(
    ("nombre", "fragmento"),
    [
        ("sin-estaciones", "no tiene estaciones"),
        ("orden-con-hueco", "1 a 8, sin huecos ni repetidos (hoy: 1, 2, 3, 4, 5, 6, 7, 9)"),
        ("imagen-sin-licencia", "Estación EST-01: tiene imagen sin licencia."),
        ("dos-opciones", "Desafío de EST-01: debe tener 3 o 4 opciones (tiene 2)."),
        ("dos-correctas", "exactamente una opción correcta (tiene 2)"),
        # Concordancia de numero: singular con un codigo, plural con varios.
        (
            "especie-inexistente",
            "Especie nombrada en una estación que no existe en la versión: ESP-99.",
        ),
        (
            "especies-inexistentes",
            "Especies nombradas en una estación que no existen en la versión: ESP-98, ESP-99.",
        ),
        (
            "especie-sin-estacion",
            "Especie que no aparece en ninguna estación (no se podría descubrir): ESP-01.",
        ),
        (
            "especies-sin-estacion",
            "Especies que no aparecen en ninguna estación (no se podrían descubrir): "
            "ESP-01, ESP-02.",
        ),
        ("codigo-estacion-repetido", "Código de estación repetido: EST-01."),
        ("codigos-estacion-repetidos", "Códigos de estación repetidos: EST-01, EST-03."),
        ("codigo-insignia-repetido", "Código de insignia repetido: INS-01."),
        ("recorrido-completo", "el umbral debe ser 8, el total de estaciones"),
        ("codigo-especie", "Especie E-1: el código debe tener el formato ESP-NN."),
        (
            "codigo-estacion-digitos-unicode",
            "Estación EST-٠١: el código debe tener el formato EST-NN.",
        ),
        ("codigo-insignia-digitos-unicode", "el código debe tener el formato INS-NN."),
    ],
)
def test_mensajes_en_espanol_con_codigos(v3: ContenidoVersion, nombre: str, fragmento: str):
    errores = " | ".join(revisar(VARIACIONES[nombre](v3)).errores)
    assert fragmento in errores


def test_lista_todos_los_errores_no_solo_el_primero(v3: ContenidoVersion) -> None:
    variacion = _especie(_estacion(v3, 0, nombre=""), 0, grupo="hongo")
    errores = revisar(variacion).errores
    assert any("Estación EST-01" in e for e in errores)
    assert any("Especie ESP-01" in e for e in errores)


def test_campo_vacio_usa_forma_neutra(v3: ContenidoVersion) -> None:
    """HU19: «falta completar» concuerda con campos femeninos y masculinos."""
    errores = revisar(_especie(_estacion(v3, 0, nombre=""), 0, descripcion="")).errores
    assert "Estación EST-01: falta completar «nombre»." in errores
    assert "Especie ESP-01: falta completar «descripción»." in errores


@pytest.mark.parametrize(
    ("regla", "umbral", "fragmento"),
    [
        ("estaciones_visitadas", 9, "pide 9, pero la versión tiene 8 estaciones"),
        ("especies_descubiertas", 15, "pide 15, pero la versión tiene 14 especies"),
        ("desafios_respondidos", 8, "pide 8, pero la versión tiene 7 estaciones con desafío"),
        ("rondas_superadas", 8, "pide 8, pero la versión tiene 7 estaciones con desafío"),
        (
            "plumas_obtenidas",
            22,
            "pide 22 plumas, pero la versión tiene 7 estaciones con desafío (21 plumas como "
            "máximo); nadie podría obtenerla.",
        ),
        ("vuelo_perfecto", 8, "pide 8, pero la versión tiene 7 estaciones con desafío"),
        (
            "racha_maxima",
            21,
            "pide una racha de 21 aciertos, pero la más larga posible es de 20 (la Gran "
            "Travesía); nadie podría obtenerla.",
        ),
        (
            "gran_travesia",
            2,
            "pide 2, pero la Gran Travesía se supera una sola vez por sesión (umbral 1); nadie "
            "podría obtenerla.",
        ),
    ],
)
def test_advertencia_de_umbral_inalcanzable_no_bloquea(
    v3: ContenidoVersion, regla: str, umbral: int, fragmento: str
) -> None:
    variacion = _insignia(v3, "INS-01", tipo_regla=regla, umbral=umbral)
    revision = revisar(variacion)
    assert revision.completa  # no es un error
    assert any(fragmento in a for a in revision.advertencias)
    assert _acepta(variacion)  # equivalencia: la carga por archivo tampoco la rechaza
    # Alcanzable justo en el limite: sin advertencia.
    limite = {
        "estaciones_visitadas": 8,
        "especies_descubiertas": 14,
        "desafios_respondidos": 7,
        "rondas_superadas": 7,
        "plumas_obtenidas": 21,
        "vuelo_perfecto": 7,
        "racha_maxima": 20,
        "gran_travesia": 1,
    }
    assert (
        revisar(_insignia(v3, "INS-01", tipo_regla=regla, umbral=limite[regla])).advertencias == ()
    )


@pytest.mark.parametrize(
    ("regla", "fragmento"),
    [
        ("estaciones_visitadas", "pide 2, pero la versión tiene 1 estación; nadie podría"),
        ("especies_descubiertas", "pide 2, pero la versión tiene 1 especie en las estaciones;"),
        ("desafios_respondidos", "pide 2, pero la versión tiene 1 estación con desafío;"),
        ("rondas_superadas", "pide 2, pero la versión tiene 1 estación con desafío;"),
        ("vuelo_perfecto", "pide 2, pero la versión tiene 1 estación con desafío;"),
    ],
)
def test_advertencia_de_umbral_en_singular_con_uno(
    v3: ContenidoVersion, regla: str, fragmento: str
) -> None:
    """Concordancia de numero: «tiene 1 estación», no «tiene 1 estaciones»."""
    una = replace(v3, estaciones=v3.estaciones[:1])
    una = _estacion(una, 0, especies=una.estaciones[0].especies[:1])
    variacion = _insignia(una, "INS-01", tipo_regla=regla, umbral=2)
    advertencias = " | ".join(revisar(variacion).advertencias)
    assert fragmento in advertencias
    assert "tiene 1 estaciones" not in advertencias and "tiene 1 especies" not in advertencias


def test_plumas_en_singular_con_una_estacion_con_desafio(v3: ContenidoVersion) -> None:
    una = replace(v3, estaciones=v3.estaciones[:1])
    una = _estacion(una, 0, especies=una.estaciones[0].especies[:1])
    advertencias = revisar(_insignia(una, "INS-01", tipo_regla="plumas_obtenidas", umbral=4))
    assert (
        "Insignia INS-01: pide 4 plumas, pero la versión tiene 1 estación con desafío "
        "(3 plumas como máximo); nadie podría obtenerla."
    ) in advertencias.advertencias
    en_el_limite = revisar(_insignia(una, "INS-01", tipo_regla="plumas_obtenidas", umbral=3))
    assert not any("INS-01" in a for a in en_el_limite.advertencias)


@pytest.mark.parametrize("regla", ["rondas_superadas", "plumas_obtenidas"])
@pytest.mark.parametrize("umbral", [1, 7])
def test_las_reglas_nuevas_son_validas(v3: ContenidoVersion, regla: str, umbral: int) -> None:
    """Migracion 0012: los dos tipos nuevos no dan errores ni advertencias dentro de su rango."""
    variacion = _insignia(v3, "INS-01", tipo_regla=regla, umbral=umbral)
    revision = revisar(variacion)
    assert revision.errores == () and revision.advertencias == ()
    assert _acepta(variacion)


@pytest.mark.parametrize(
    ("regla", "umbral"),
    [
        ("vuelo_perfecto", 1),
        ("vuelo_perfecto", 7),
        ("racha_maxima", 1),
        ("racha_maxima", 20),
        ("gran_travesia", 1),
    ],
)
def test_las_reglas_de_la_0013_son_validas(v3: ContenidoVersion, regla: str, umbral: int) -> None:
    """Migracion 0013: los tres tipos no dan errores ni advertencias dentro de su rango."""
    variacion = _insignia(v3, "INS-01", tipo_regla=regla, umbral=umbral)
    revision = revisar(variacion)
    assert revision.errores == () and revision.advertencias == ()
    assert _acepta(variacion)


@pytest.mark.parametrize(
    "regla",
    ["rondas_superadas", "plumas_obtenidas", "vuelo_perfecto", "racha_maxima", "gran_travesia"],
)
def test_reglas_nuevas_con_umbral_cero_es_error(v3: ContenidoVersion, regla: str) -> None:
    variacion = _insignia(v3, "INS-01", tipo_regla=regla, umbral=0)
    assert "Insignia INS-01: el umbral debe estar entre 1 y 32767." in revisar(variacion).errores
    assert not _acepta(variacion)


@pytest.mark.parametrize("regla", ["otra", "rondas", "Plumas_obtenidas", "rondas_superadas "])
def test_regla_desconocida_es_error(v3: ContenidoVersion, regla: str) -> None:
    variacion = _insignia(v3, "INS-01", tipo_regla=regla)
    assert "Insignia INS-01: la regla no es válida." in revisar(variacion).errores
    assert not _acepta(variacion)


def test_los_mensajes_no_copian_texto_del_contenido(v3: ContenidoVersion) -> None:
    marcador = "MARCADOR-CONTENIDO"
    variacion = _estacion(v3, 0, nombre=marcador * 10, imagen_sha256=marcador)
    variacion = _especie(variacion, 0, nombre_comun=marcador * 10)
    revision = revisar(variacion)
    assert revision.errores
    assert all(marcador not in e for e in (*revision.errores, *revision.advertencias))


def test_tipos_del_agregado() -> None:
    # Los dataclass del agregado son inmutables: las variaciones no tocan la v3 compartida.
    assert DesafioLeido.__dataclass_params__.frozen  # type: ignore[attr-defined]
    assert all(
        t.__dataclass_params__.frozen  # type: ignore[attr-defined]
        for t in (EstacionLeida, EspecieLeida, InsigniaLeida, OpcionLeida, ContenidoVersion)
    )
