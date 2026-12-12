"""Saneado de imagenes (Pillow, RNF09, RNF12) y endpoint GET /api/v1/imagenes/{sha256}."""

import hashlib
import io
import logging
import os
import struct
import zlib
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image, PngImagePlugin
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import obtener_configuracion
from app.contenido import huella_estacion, huella_version, leer_version
from app.contenido_campos import DatosImagenFormulario
from app.imagenes import (
    LADO_MAXIMO_IMAGEN,
    TAMANO_MAXIMO_IMAGEN,
    ErrorImagen,
    validar_y_sanear,
)
from app.servicio_contenido import crear_borrador, editar_estacion
from app.servicio_publicacion import publicar_borrador
from pruebas.contenido_ayuda import Entorno, datos_de
from pruebas.guardia_base import exigir_base_de_pruebas

VACIAR_IMAGENES = "TRUNCATE imagen_contenido CASCADE"


def _jpeg_con_gps(*, orientacion: int = 1, ancho: int = 120, alto: int = 80) -> bytes:
    img = Image.new("RGB", (ancho, alto), (40, 120, 200))
    exif = Image.Exif()
    exif[271] = "CamaraSecretaColbun"
    exif[274] = orientacion
    # GPSInfo (etiqueta 34853): latitud/longitud de Santa Barbara.
    exif[34853] = {1: "S", 2: (37.0, 40.0, 12.0), 3: "W", 4: (72.0, 1.0, 30.0)}
    xmp = b"<x:xmpmeta>GPS_PRIVADO_XMP_12345</x:xmpmeta>"
    buf = io.BytesIO()
    img.save(
        buf,
        format="JPEG",
        quality=85,
        exif=exif.tobytes(),
        icc_profile=b"PERFIL_ICC_SECRETO" * 4,
        xmp=xmp,
    )
    return buf.getvalue()


def _webp_con_metadatos() -> bytes:
    img = Image.new("RGB", (100, 100), (71, 158, 80))
    exif = Image.Exif()
    exif[271] = "CamaraWebP"
    exif[34853] = {1: "S", 2: (37.0, 40.0, 0.0)}
    buf = io.BytesIO()
    img.save(
        buf,
        format="WEBP",
        exif=exif.tobytes(),
        icc_profile=b"ICC_WEBP_SECRETO" * 4,
        xmp=b"<x:xmpmeta>XMP_WEBP_SECRETO</x:xmpmeta>",
    )
    return buf.getvalue()


def _png_con_metadatos() -> bytes:
    img = Image.new("RGB", (90, 60), (224, 155, 45))
    info = PngImagePlugin.PngInfo()
    info.add_text("Author", "PersonaPrivada")
    info.add_text("Comment", "UbicacionGPS=-37.67,-72.02")
    exif = Image.Exif()
    exif[271] = "CamaraPNG"
    buf = io.BytesIO()
    img.save(
        buf,
        format="PNG",
        pnginfo=info,
        exif=exif.tobytes(),
        icc_profile=b"ICC_PNG_SECRETO" * 4,
    )
    return buf.getvalue()


def _png_bomba_dimensiones(ancho: int, alto: int) -> bytes:
    """PNG sinteticamente valido en cabecera IHDR con dimensiones gigantes."""

    def chunk(tipo: bytes, contenido: bytes) -> bytes:
        crc = zlib.crc32(tipo + contenido) & 0xFFFFFFFF
        return struct.pack(">I", len(contenido)) + tipo + contenido + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", ancho, alto, 8, 2, 0, 0, 0)
    idat = zlib.compress(b"\x00" * 64)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def _png_ruido_pesado() -> bytes:
    """PNG valido <= 1600x1600 con ruido incompresible que supera 307200 bytes."""
    img = Image.frombytes("RGB", (400, 400), os.urandom(400 * 400 * 3))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Validacion y saneado con Pillow (RNF09, RNF12)
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("formato", ["JPEG", "WEBP", "PNG"])
def test_saneado_idempotente_y_preserva_bytes_limpios(formato: str) -> None:
    imagen = Image.effect_noise((64, 64), 40).convert("RGB")
    limpia = io.BytesIO()
    imagen.save(limpia, format=formato, quality=71)
    assert validar_y_sanear(limpia.getvalue()).datos == limpia.getvalue()

    con_exif = io.BytesIO()
    exif = Image.Exif()
    exif[274] = 6
    imagen.save(con_exif, format=formato, quality=71, exif=exif.tobytes())
    saneada = validar_y_sanear(con_exif.getvalue())
    assert saneada.datos != con_exif.getvalue()
    assert validar_y_sanear(saneada.datos) == saneada


def test_saneado_png_de_paleta_conserva_alfa() -> None:
    imagen = Image.new("P", (2, 1))
    imagen.putpalette([80, 120, 200, 10, 20, 30])
    imagen.putpixel((1, 0), 1)
    buf = io.BytesIO()
    info = PngImagePlugin.PngInfo()
    info.add_text("Comment", "Quitar este comentario")
    imagen.save(buf, format="PNG", transparency=b"\x00\x80", pnginfo=info)

    saneada = validar_y_sanear(buf.getvalue())
    with Image.open(io.BytesIO(saneada.datos)) as verificada:
        assert verificada.getpixel((0, 0)) == (80, 120, 200, 0)
        assert verificada.getpixel((1, 0)) == (10, 20, 30, 128)
        assert not verificada.text


def test_quita_iptc_y_comentario_jpeg() -> None:
    buf = io.BytesIO()
    Image.new("RGB", (8, 8)).save(buf, format="JPEG", comment=b"COMENTARIO_PRIVADO")
    perfil = b"Photoshop 3.0\0" + b"8BIM\x04\x04\0\0\0\0\0\x0cIPTC_PRIVADO"
    crudo = buf.getvalue()
    crudo = crudo[:2] + b"\xff\xed" + struct.pack(">H", len(perfil) + 2) + perfil + crudo[2:]
    saneada = validar_y_sanear(crudo)
    assert b"IPTC_PRIVADO" not in saneada.datos
    assert b"COMENTARIO_PRIVADO" not in saneada.datos


def test_imagenes_de_contenido_empaquetables_sin_metadatos() -> None:
    carpeta = Path(obtener_configuracion().ruta_contenido).parent / "imagenes"
    archivos = sorted(
        ruta
        for ruta in carpeta.iterdir()
        if ruta.suffix.lower() in (".png", ".jpeg", ".jpg", ".webp")
    )
    assert archivos
    for ruta in archivos:
        crudo = ruta.read_bytes()
        assert validar_y_sanear(crudo, permitir_metadatos=False).datos == crudo, ruta.name


def test_jpeg_con_gps_xmp_icc_sale_completamente_limpio() -> None:
    crudo = _jpeg_con_gps(orientacion=6, ancho=120, alto=80)
    assert b"CamaraSecretaColbun" in crudo
    assert b"GPS_PRIVADO_XMP_12345" in crudo
    assert b"PERFIL_ICC_SECRETO" in crudo

    saneada = validar_y_sanear(crudo)
    assert saneada.tipo_mime == "image/jpeg"
    assert saneada.extension == "jpg"
    assert saneada.tamano_bytes == len(saneada.datos) <= TAMANO_MAXIMO_IMAGEN
    assert saneada.sha256 == hashlib.sha256(saneada.datos).hexdigest()
    # Cero rastros de EXIF, GPS, XMP ni ICC.
    assert b"CamaraSecretaColbun" not in saneada.datos
    assert b"GPS_PRIVADO_XMP_12345" not in saneada.datos
    assert b"PERFIL_ICC_SECRETO" not in saneada.datos
    with Image.open(io.BytesIO(saneada.datos)) as verificada:
        # Orientacion 6 (rotacion 90) aplicada antes de quitar EXIF: 120x80 -> 80x120.
        assert verificada.size == (80, 120)
        assert dict(verificada.getexif()) == {}
        assert "icc_profile" not in verificada.info
        assert "xmp" not in verificada.info


def test_webp_y_png_salen_sin_metadatos() -> None:
    webp = validar_y_sanear(_webp_con_metadatos())
    assert webp.tipo_mime == "image/webp"
    assert b"CamaraWebP" not in webp.datos
    assert b"ICC_WEBP_SECRETO" not in webp.datos
    assert b"XMP_WEBP_SECRETO" not in webp.datos
    with Image.open(io.BytesIO(webp.datos)) as im:
        assert dict(im.getexif()) == {}
        assert "icc_profile" not in im.info

    png = validar_y_sanear(_png_con_metadatos())
    assert png.tipo_mime == "image/png"
    assert b"PersonaPrivada" not in png.datos
    assert b"UbicacionGPS" not in png.datos
    assert b"CamaraPNG" not in png.datos
    assert b"ICC_PNG_SECRETO" not in png.datos
    with Image.open(io.BytesIO(png.datos)) as im:
        assert dict(im.getexif()) == {}
        assert "icc_profile" not in im.info


def test_rechaza_bomba_de_descompresion_y_dimensiones_excesivas() -> None:
    bomba = _png_bomba_dimensiones(20_000, 20_000)
    with pytest.raises(ErrorImagen, match="dimensiones máximas"):
        validar_y_sanear(bomba)

    # Justo sobre 1600 px en un lado.
    buf = io.BytesIO()
    Image.new("RGB", (LADO_MAXIMO_IMAGEN + 1, 100), (10, 20, 30)).save(buf, format="PNG")
    with pytest.raises(ErrorImagen, match="dimensiones máximas"):
        validar_y_sanear(buf.getvalue())

    # Exactamente 1600x1600 (compresible bajo 300 KB) se acepta.
    buf_ok = io.BytesIO()
    Image.new("RGB", (LADO_MAXIMO_IMAGEN, LADO_MAXIMO_IMAGEN), (10, 20, 30)).save(
        buf_ok, format="PNG"
    )
    ok = validar_y_sanear(buf_ok.getvalue())
    assert ok.tamano_bytes <= TAMANO_MAXIMO_IMAGEN


def test_rechaza_svg_gif_webp_animado_vacio_y_corrupto() -> None:
    svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    with pytest.raises(ErrorImagen, match="JPEG, WebP o PNG"):
        validar_y_sanear(svg)

    gif_buf = io.BytesIO()
    Image.new("RGB", (10, 10), (255, 0, 0)).save(gif_buf, format="GIF")
    with pytest.raises(ErrorImagen, match="Formato no permitido"):
        validar_y_sanear(gif_buf.getvalue())

    webp_anim = io.BytesIO()
    f1 = Image.new("RGB", (20, 20), (10, 20, 30))
    f2 = Image.new("RGB", (20, 20), (30, 20, 10))
    f1.save(webp_anim, format="WEBP", save_all=True, append_images=[f2], duration=100, loop=0)
    with pytest.raises(ErrorImagen, match="animadas"):
        validar_y_sanear(webp_anim.getvalue())

    with pytest.raises(ErrorImagen, match="vacío"):
        validar_y_sanear(b"")

    with pytest.raises(ErrorImagen, match="JPEG, WebP o PNG"):
        validar_y_sanear(b"\xff\xd8\xff\xe0archivo-roto")


def test_rechaza_imagen_que_supera_300_kb_sin_recomprimir() -> None:
    pesada = _png_ruido_pesado()
    assert len(pesada) > TAMANO_MAXIMO_IMAGEN
    with pytest.raises(ErrorImagen, match="300 KB"):
        validar_y_sanear(pesada)


def test_jpeg_rotado_por_exif_que_supera_300_kb_explica_que_fue_enderezada() -> None:
    import random

    # JPEG CMYK determinista con ruido y calidad baja (<= 300 KB) + orientacion EXIF 6: al
    # convertir a RGB y recodificar con quality=92 tras enderezarlo, supera 307200 bytes.
    ancho, alto = 720, 720
    ruido = random.Random(42).randbytes(ancho * alto * 4)
    cmyk = Image.frombytes("CMYK", (ancho, alto), ruido)
    exif = Image.Exif()
    exif[274] = 6
    buf = io.BytesIO()
    cmyk.save(buf, format="JPEG", quality=4, exif=exif.tobytes())
    crudo = buf.getvalue()
    assert len(crudo) <= TAMANO_MAXIMO_IMAGEN

    with pytest.raises(ErrorImagen) as error:
        validar_y_sanear(crudo)
    mensaje = str(error.value)
    assert "enderezar" in mensaje
    assert "300 KB" in mensaje


# ---------------------------------------------------------------------------
# Endpoint publico GET /api/v1/imagenes/{sha256}
# ---------------------------------------------------------------------------
@pytest.fixture
def limpieza_imagenes(bd: Session) -> Iterator[None]:
    yield
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(text(VACIAR_IMAGENES))
    bd.commit()


def _agregar_imagen_a_borrador(entorno: Entorno, id_borrador: int, crudo: bytes) -> str:
    saneada = validar_y_sanear(crudo)
    est = leer_version(entorno.bd, id_borrador)
    assert est is not None
    est01 = est.estacion("EST-01")
    assert est01 is not None
    datos = datos_de(est01)
    datos = datos.__class__(
        **{
            **datos.__dict__,
            "imagen": DatosImagenFormulario(
                licencia_imagen="[PRUEBA] CC BY 4.0",
                origen_imagen="[PRUEBA] Equipo Angostura",
                texto_alternativo="[PRUEBA] Vista del embalse Angostura",
            ),
        }
    )
    editar_estacion(
        entorno.bd,
        entorno.editor.id_usuario,
        id_borrador,
        "EST-01",
        datos,
        huella_estacion(est01),
        imagen_nueva=saneada,
    )
    return saneada.sha256


def test_endpoint_imagen_oculta_borrador_y_sirve_publicada_con_etag_y_304(
    cliente: TestClient,
    entorno: Entorno,
    limpieza_imagenes: None,
    caplog: pytest.LogCaptureFixture,
) -> None:
    crudo = _jpeg_con_gps()
    saneada = validar_y_sanear(crudo)
    id_borrador = crear_borrador(entorno.bd, entorno.editor.id_usuario)
    sha = _agregar_imagen_a_borrador(entorno, id_borrador, crudo)
    assert sha == saneada.sha256

    # Mientras solo esta en borrador: 404 (no filtra borradores).
    r_borrador = cliente.get(f"/api/v1/imagenes/{sha}")
    assert r_borrador.status_code == 404
    assert r_borrador.json() == {
        "detalle": "La imagen solicitada no existe o no está publicada.",
        "errores": None,
    }

    # Publicamos el borrador.
    contenido = leer_version(entorno.bd, id_borrador)
    assert contenido is not None
    publicar_borrador(
        entorno.bd, entorno.publicador.id_usuario, id_borrador, huella_version(contenido)
    )

    # Ahora si se sirve sin token ni consentimiento, con cabeceras de seguridad e inmutabilidad.
    auditoria_antes = entorno.bd.execute(
        text("SELECT count(*) FROM registro_auditoria")
    ).scalar_one()
    with caplog.at_level(logging.INFO):
        r = cliente.get(
            f"/api/v1/imagenes/{sha}",
            headers={"Authorization": "Bearer token-que-se-ignora", "X-Real-IP": "10.9.8.7"},
        )
    assert r.status_code == 200
    assert r.content == saneada.datos
    assert r.headers["content-type"] == "image/jpeg"
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["cache-control"] == "public, max-age=31536000, immutable"
    assert r.headers["etag"] == f'"{sha}"'
    # Sin escrituras ni rastros de IP/token en registros (RNF09).
    entorno.bd.rollback()
    assert (
        entorno.bd.execute(text("SELECT count(*) FROM registro_auditoria")).scalar_one()
        == auditoria_antes
    )
    assert "token-que-se-ignora" not in caplog.text
    assert "10.9.8.7" not in caplog.text

    # 304 con If-None-Match (exacto, debil y *).
    for inm in (f'"{sha}"', f'W/"{sha}"', f'"otro", "{sha}"', "*"):
        r304 = cliente.get(f"/api/v1/imagenes/{sha}", headers={"If-None-Match": inm})
        assert r304.status_code == 304
        assert r304.content == b""
        assert r304.headers["etag"] == f'"{sha}"'
        assert r304.headers["cache-control"] == "public, max-age=31536000, immutable"
        assert r304.headers["x-content-type-options"] == "nosniff"

    # Formato invalido o inexistente -> 404.
    assert cliente.get("/api/v1/imagenes/no-es-sha").status_code == 404
    assert cliente.get(f"/api/v1/imagenes/{'0' * 64}").status_code == 404
    assert cliente.get(f"/api/v1/imagenes/{sha.upper()}").status_code == 404
