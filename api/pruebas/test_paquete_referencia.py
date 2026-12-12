"""Paquete canonico de referencia (I1): bytes exactos compartidos con la app.

contenido/referencia/ (en Docker: /contenido/referencia, montado solo lectura) guarda la fuente de
prueba, los bytes exactos de generar_paquete(...) para ella y su {sha256, tamano_bytes}. La app
lee los mismos archivos en su prueba de Jest: si el formato canonico cambia, las dos fallan.
Si esta prueba falla por un cambio A PROPOSITO del formato, el mensaje dice como regenerar.
"""

import hashlib
import json
from collections.abc import Iterator
from pathlib import Path

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.cargar_contenido import cargar_paquete, leer_json, validar_paquete
from app.config import obtener_configuracion
from herramientas_dev.regenerar_paquete_referencia import (
    COMANDO_REGENERAR,
    FUENTE,
    HUELLA,
    PAQUETE,
    directorio_referencia,
    huella_de_paquete,
    paquete_de_fuente,
)
from pruebas.guardia_base import exigir_base_de_pruebas

DIRECTORIO = directorio_referencia()
COMO_REGENERAR = (
    "El paquete canónico de referencia no coincide. Si el formato cambió a propósito, "
    f"regenérelo (PowerShell, desde la raíz del repositorio): {COMANDO_REGENERAR} y confirme "
    "contenido/referencia/ en su propio commit (la prueba de la app lee los mismos archivos)."
)
# Carácter de 4 bytes en UTF-8 que no es emoji: U+20BB7 (ideograma CJK, plano 2).
CUATRO_BYTES = "\U00020bb7"
VACIAR = (
    "TRUNCATE version_recorrido, estacion, especie, estacion_especie, desafio, opcion, "
    "insignia, sesion_visita, registro_auditoria CASCADE"
)


def _leer(nombre: str) -> bytes:
    return (DIRECTORIO / nombre).read_bytes()


def _vaciar(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(text(VACIAR))
    bd.commit()


@pytest.fixture
def vacia(bd: Session) -> Iterator[Session]:
    _vaciar(bd)
    yield bd
    _vaciar(bd)


def test_los_archivos_estan_donde_los_lee_la_app() -> None:
    # Junto al contenido de prueba: contenido/referencia/ del repositorio (/contenido en Docker).
    esperado = Path(obtener_configuracion().ruta_contenido).parent / "referencia"
    assert esperado == DIRECTORIO
    for nombre in (FUENTE, PAQUETE, HUELLA):
        assert (DIRECTORIO / nombre).is_file(), f"Falta {nombre}. {COMO_REGENERAR}"


def test_generar_paquete_da_exactamente_los_bytes_de_referencia() -> None:
    assert paquete_de_fuente(_leer(FUENTE)) == _leer(PAQUETE), COMO_REGENERAR


def test_el_sha256_y_el_tamano_registrados_son_los_de_los_bytes() -> None:
    paquete = _leer(PAQUETE)
    registrado = json.loads(_leer(HUELLA))
    assert registrado == huella_de_paquete(paquete), COMO_REGENERAR
    assert registrado == {
        "sha256": hashlib.sha256(paquete).hexdigest(),
        "tamano_bytes": len(paquete),
    }


def test_la_referencia_cubre_lo_que_debe_cubrir() -> None:
    """Valida como paquete publicado, con tildes, ñ y un carácter de 4 bytes en UTF-8 literal."""
    paquete = _leer(PAQUETE)
    validar_paquete(leer_json(paquete))
    assert not paquete.startswith(b"\xef\xbb\xbf")
    assert b"\r" not in paquete and b"\n" not in paquete  # saltos escapados, sin final
    assert b"\\u" not in paquete  # nada escapado como \uXXXX: UTF-8 literal
    for texto in ("estación", "Ñandú", "pingüino", "¿Qué", CUATRO_BYTES):
        assert texto.encode("utf-8") in paquete
    assert len(CUATRO_BYTES.encode("utf-8")) == 4
    assert b'"pos_x":46.0' in paquete and b'"pos_y":0.0' in paquete
    assert b"\\n" in paquete and b"\\t" in paquete and b'\\"' in paquete and b"\\\\" in paquete
    # Sin «aviso» ni el «estado» de prueba de la fuente.
    leido = json.loads(paquete)
    assert "aviso" not in leido and leido["version"] == {"numero": 1}


def test_la_carga_por_archivo_guarda_los_mismos_bytes(vacia: Session) -> None:
    """El camino real (cargar_paquete -> base -> generar_paquete) da la misma referencia."""
    assert cargar_paquete(vacia, _leer(FUENTE)).resultado == "cargada"
    vacia.rollback()
    fila = vacia.execute(
        text("SELECT paquete, huella_sha256, tamano_bytes FROM version_recorrido WHERE numero = 1")
    ).one()
    assert bytes(fila.paquete) == _leer(PAQUETE), COMO_REGENERAR
    registrado = json.loads(_leer(HUELLA))
    assert (fila.huella_sha256, fila.tamano_bytes) == (
        registrado["sha256"],
        registrado["tamano_bytes"],
    )
