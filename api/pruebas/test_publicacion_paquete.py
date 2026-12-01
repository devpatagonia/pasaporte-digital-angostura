"""Publicar: lo que `revisar` acepta lo acepta el paquete; si no, el log no lleva valores (M7).

(1) Todo contenido que pasa `revisar` sin errores pasa por paquete_publicable (generar_paquete,
    validar_paquete y tope), sobre la v3 de prueba y casos limite (largos maximos exactos, 4
    opciones, posiciones 0 y 100 con 2 decimales, umbral maximo, UTF-8 de 4 bytes, saltos de
    linea). Complementa la equivalencia de test_contenido_completitud.py, que valida
    serializar(...) sin pasar por los bytes del paquete.
(2) Si validar_paquete rechazara algo que `revisar` acepto, la publicacion responde el mensaje
    generico (409) y el registro de la aplicacion dice la regla y el campo, nunca el valor. De
    punta a punta, con un error cuyo mensaje SI cita un dato (el codigo de la insignia).
"""

import logging
import secrets
from collections.abc import Callable
from dataclasses import replace
from decimal import Decimal
from pathlib import Path

import pytest
from sqlalchemy import text

from app import servicio_publicacion
from app.cargar_contenido import (
    contenido_de_paquete,
    leer_json,
    paquete_publicable,
    validar_paquete,
)
from app.config import obtener_configuracion
from app.contenido import (
    ContenidoVersion,
    ErrorContenido,
    ImagenLeida,
    OpcionLeida,
    generar_paquete,
    huella_version,
    leer_version,
)
from app.contenido_completitud import Revision, revisar
from app.servicio_contenido import ErrorContenidoPanel, _Rechazo, crear_borrador
from app.servicio_publicacion import MENSAJE_PAQUETE_INVALIDO, publicar_borrador
from pruebas.contenido_ayuda import Entorno, auditoria
from pruebas.panel_ayuda import auditoria_como_texto

RUTA_V3 = Path(obtener_configuracion().ruta_contenido)
CUATRO_BYTES = "\U00020bb7"  # U+20BB7, 4 bytes en UTF-8; no es emoji
REGISTRO = "pasaporte.publicacion"


def _v3() -> ContenidoVersion:
    return contenido_de_paquete(validar_paquete(leer_json(RUTA_V3.read_bytes())))


def _estacion(c: ContenidoVersion, i: int, **cambios: object) -> ContenidoVersion:
    estaciones = list(c.estaciones)
    estaciones[i] = replace(estaciones[i], **cambios)  # type: ignore[arg-type]
    return replace(c, estaciones=tuple(estaciones))


def _desafio(c: ContenidoVersion, i: int, **cambios: object) -> ContenidoVersion:
    desafio = c.estaciones[i].desafio
    assert desafio is not None
    return _estacion(c, i, desafio=replace(desafio, **cambios))  # type: ignore[arg-type]


def _especie(c: ContenidoVersion, i: int, **cambios: object) -> ContenidoVersion:
    especies = list(c.especies)
    especies[i] = replace(especies[i], **cambios)  # type: ignore[arg-type]
    return replace(c, especies=tuple(especies))


def _insignia(c: ContenidoVersion, i: int, **cambios: object) -> ContenidoVersion:
    insignias = list(c.insignias)
    insignias[i] = replace(insignias[i], **cambios)  # type: ignore[arg-type]
    return replace(c, insignias=tuple(insignias))


def _cuatro_opciones(c: ContenidoVersion) -> ContenidoVersion:
    desafio = c.estaciones[0].desafio
    assert desafio is not None
    return _desafio(c, 0, opciones=(*desafio.opciones, OpcionLeida(4, "x" * 200, False)))


LIMITES: dict[str, Callable[[ContenidoVersion], ContenidoVersion]] = {
    "v3": lambda c: c,
    "nombre-80": lambda c: _estacion(c, 0, nombre="ñ" * 79 + CUATRO_BYTES),
    "tema-80": lambda c: _estacion(c, 0, tema="á" * 80),
    "fuente-300": lambda c: _estacion(c, 0, fuente="x" * 300),
    "texto-largo-con-saltos": lambda c: _estacion(
        c, 0, texto="Línea uno\nlínea dos\t" + CUATRO_BYTES * 5000
    ),
    "texto-1": lambda c: _estacion(c, 1, texto="x"),
    "posicion-0-100": lambda c: _estacion(c, 0, pos_x=Decimal("0"), pos_y=Decimal("100.00")),
    "posicion-2-decimales": lambda c: _estacion(
        c, 1, pos_x=Decimal("12.34"), pos_y=Decimal("0.01")
    ),
    "imagen-con-metadatos-200": lambda c: replace(
        _estacion(
            c,
            1,
            imagen_sha256="a" * 64,
            licencia_imagen="l" * 200,
            origen_imagen="o" * 200,
            texto_alternativo="t" * 200,
        ),
        imagenes=tuple(
            sorted(
                (*c.imagenes, ImagenLeida("a" * 64, 307200, "image/webp")),
                key=lambda i: i.sha256,
            )
        ),
    ),
    "enunciado-300": lambda c: _desafio(c, 0, enunciado="¿" + "x" * 298 + "?"),
    "cuatro-opciones-200": _cuatro_opciones,
    "sin-desafio": lambda c: _estacion(c, 0, desafio=None),
    "nombre-cientifico-120": lambda c: _especie(c, 0, nombre_cientifico="x" * 120),
    "estado-40": lambda c: _especie(c, 0, estado_conservacion="x" * 40),
    "opcionales-nulos": lambda c: _especie(
        c, 1, estado_conservacion=None, lugar_observacion=None, imagen_sha256=None
    ),
    "lugar-200": lambda c: _especie(c, 0, lugar_observacion="x" * 200),
    "insignia-descripcion-200": lambda c: _insignia(c, 0, descripcion="x" * 200),
    "umbral-maximo": lambda c: _insignia(c, 0, umbral=32767),
    "sin-insignias": lambda c: replace(c, insignias=()),
    "numero-grande": lambda c: replace(c, numero=2_000_000_000),
}


@pytest.mark.parametrize("nombre", list(LIMITES))
def test_lo_que_revisar_acepta_pasa_por_el_paquete(nombre: str) -> None:
    contenido = LIMITES[nombre](_v3())
    assert revisar(contenido).errores == (), nombre  # el caso es publicable segun revisar
    paquete = paquete_publicable(contenido)  # no lanza: validar_paquete lo acepta
    assert paquete == generar_paquete(contenido)
    # Y el paquete vuelve a dar el mismo contenido (punto fijo).
    assert generar_paquete(contenido_de_paquete(validar_paquete(leer_json(paquete)))) == paquete


# ---------------------------------------------------------------------------
# (2) Si validar_paquete rechaza: mensaje generico y registro sin valores
# ---------------------------------------------------------------------------
def _sin_errores(_contenido: ContenidoVersion) -> Revision:
    return Revision(errores=(), advertencias=())


def test_el_registro_nombra_campo_y_regla_sin_el_valor(caplog: pytest.LogCaptureFixture) -> None:
    marcador = f"MARCADORPAQ{secrets.token_hex(6)}"
    roto = _estacion(_v3(), 2, nombre=marcador * 10)  # mas de 80 caracteres
    with caplog.at_level(logging.DEBUG), pytest.raises(_Rechazo) as rechazo:
        servicio_publicacion._paquete(roto)
    assert (rechazo.value.codigo, rechazo.value.mensaje) == (409, MENSAJE_PAQUETE_INVALIDO)
    registros = [r for r in caplog.records if r.name == REGISTRO]
    assert len(registros) == 1 and registros[0].levelno == logging.ERROR
    assert "estaciones.2.nombre" in caplog.text and "string_too_long" in caplog.text
    assert marcador not in caplog.text


def test_publicar_un_paquete_invalido_da_409_generico_sin_valores_en_el_registro(
    entorno: Entorno,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
    capfd: pytest.CaptureFixture[str],
) -> None:
    """Un desafio con 2 opciones (la base lo admite en un borrador) y `revisar` sin errores."""
    bd = entorno.bd
    marcador = f"MARCADORPAQ{secrets.token_hex(6)}"
    pk = crear_borrador(bd, entorno.editor.id_usuario)
    bd.execute(
        text(
            "DELETE FROM opcion WHERE orden = 3 AND id_desafio = (SELECT d.id_desafio FROM "
            "desafio d JOIN estacion e ON e.id_estacion = d.id_estacion "
            "WHERE e.id_version = :v AND e.codigo = 'EST-01')"
        ),
        {"v": pk},
    )
    bd.execute(
        text(
            "UPDATE opcion SET texto = :t WHERE orden = 2 AND id_desafio = (SELECT d.id_desafio "
            "FROM desafio d JOIN estacion e ON e.id_estacion = d.id_estacion "
            "WHERE e.id_version = :v AND e.codigo = 'EST-01')"
        ),
        {"v": pk, "t": marcador},
    )
    bd.commit()
    contenido = leer_version(bd, pk)
    assert contenido is not None
    assert revisar(contenido).errores  # de verdad esta incompleto...
    monkeypatch.setattr(servicio_publicacion, "revisar", _sin_errores)  # ...pero revisar no lo ve
    antes = len(auditoria(bd))
    with caplog.at_level(logging.DEBUG), pytest.raises(ErrorContenidoPanel) as error:
        publicar_borrador(bd, entorno.publicador.id_usuario, pk, huella_version(contenido))
    assert (error.value.codigo, error.value.mensaje) == (409, MENSAJE_PAQUETE_INVALIDO)
    filas = auditoria(bd)
    assert len(filas) == antes + 1
    assert filas[-1] == (
        entorno.publicador.id_usuario,
        "publicar",
        "version_recorrido",
        str(pk),
        "rechazado",
    )
    assert "estaciones.0.desafio" in caplog.text and "value_error" in caplog.text
    salida = capfd.readouterr()
    for texto in (caplog.text, salida.out, salida.err, auditoria_como_texto(bd)):
        assert marcador not in texto
    bd.rollback()
    estado = bd.execute(
        text("SELECT estado FROM version_recorrido WHERE id_version = :v"), {"v": pk}
    ).scalar_one()
    assert estado == "borrador"


def test_publicar_con_un_error_que_cita_datos_no_los_filtra(
    entorno: Entorno,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
    capfd: pytest.CaptureFixture[str],
) -> None:
    """El value_error de validar_paquete cita un dato (el codigo de la insignia) y no se filtra.

    Toda regla de validar_paquete cuyo mensaje cita valores (especies que faltan o sobran,
    umbral de «recorrido_completo») tambien la detecta `revisar`, asi que el caso solo se alcanza
    forzando `revisar` sin errores, igual que la prueba anterior. Los codigos siguen el patron
    INS-NN: el marcador es un codigo que no existe en la v3 (INS-97) y una insignia
    «recorrido_completo» con umbral distinto del total de estaciones.
    """
    bd = entorno.bd
    marcador = "INS-97"
    pk = crear_borrador(bd, entorno.editor.id_usuario)
    assert marcador not in auditoria_como_texto(bd)
    cambiadas = bd.execute(
        text(
            "UPDATE insignia SET codigo = :c, umbral = 7 "
            "WHERE id_version = :v AND tipo_regla = 'recorrido_completo'"
        ),
        {"v": pk, "c": marcador},
    ).rowcount
    assert cambiadas == 1
    bd.commit()
    contenido = leer_version(bd, pk)
    assert contenido is not None
    assert marcador not in str(_v3())  # el marcador solo esta en el borrador cambiado
    # El error de validar_paquete de verdad cita el marcador (si no, la prueba no demostraria nada).
    with pytest.raises(ErrorContenido) as directo:
        validar_paquete(leer_json(generar_paquete(contenido)))
    assert marcador in str(directo.value)
    assert revisar(contenido).errores  # revisar tambien lo ve...
    monkeypatch.setattr(servicio_publicacion, "revisar", _sin_errores)  # ...pero aqui no
    antes = len(auditoria(bd))
    caplog.clear()
    capfd.readouterr()
    with caplog.at_level(logging.DEBUG), pytest.raises(ErrorContenidoPanel) as error:
        publicar_borrador(bd, entorno.publicador.id_usuario, pk, huella_version(contenido))
    assert (error.value.codigo, error.value.mensaje) == (409, MENSAJE_PAQUETE_INVALIDO)
    filas = auditoria(bd)
    assert len(filas) == antes + 1
    assert filas[-1] == (
        entorno.publicador.id_usuario,
        "publicar",
        "version_recorrido",
        str(pk),
        "rechazado",
    )
    salida = capfd.readouterr()
    donde = {
        "registro": caplog.text,
        "stdout": salida.out,
        "stderr": salida.err,
        "auditoria": auditoria_como_texto(bd),
        "respuesta": error.value.mensaje,
        "excepcion": str(error.value),
    }
    for nombre, texto in donde.items():
        assert marcador not in texto, nombre
    registros = [r for r in caplog.records if r.name == REGISTRO]
    assert len(registros) == 1 and registros[0].levelno == logging.ERROR
    # El registro nombra el campo (la regla cruzada es del paquete entero) y la regla.
    assert "(paquete): value_error" in caplog.text
    bd.rollback()
    estado = bd.execute(
        text("SELECT estado FROM version_recorrido WHERE id_version = :v"), {"v": pk}
    ).scalar_one()
    assert estado == "borrador"
