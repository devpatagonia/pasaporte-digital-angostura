"""Validacion, saneado y almacenamiento de imagenes de contenido (parte 6f, RNF09, RNF12).

Constantes unicas compartidas con la app movil (docs/especificacion/03_contenido.md y 05_api.md):
- TAMANO_MAXIMO_IMAGEN = 307200 bytes (300 KiB, RNF12).
- LADO_MAXIMO_IMAGEN = 1600 px (ancho y alto entre 1 y 1600).
- Formatos permitidos: JPEG (image/jpeg), WebP (image/webp) y PNG (image/png).

Reglas de seguridad y privacidad:
- Nunca se confia en la extension ni en el Content-Type enviado por el navegador: se valida por
  decodificacion real con Pillow. SVG, GIF, formatos animados y archivos corruptos se rechazan.
- Image.MAX_IMAGE_PIXELS queda acotado y las dimensiones se validan antes de decodificar los
  pixeles completos, rechazando bombas de descompresion sin agotar la memoria.
- Se conservan los bytes de las imagenes limpias. Si hay metadatos se aplica la orientacion
  EXIF y se quitan EXIF, XMP, ICC, IPTC y comentarios (incluido GPS, RNF09).
- El tamano maximo (307200 bytes) y el SHA-256 se calculan sobre los bytes SANEADOS; si supera
  el tope se rechaza con ErrorImagen (422) sin recomprimir.
- En el panel, `validar_y_sanear` corre fuera del bucle de eventos (app/panel/hilos.py).
"""

import hashlib
import io
import re
import warnings
from collections.abc import Iterable
from dataclasses import dataclass

from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import CursorResult, delete, exists, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.modelos import Especie, Estacion, ImagenContenido

# Constantes unicas (RNF12, decision 4.1).
TAMANO_MAXIMO_IMAGEN = 300 * 1024  # 307200 bytes (300 KiB)
LADO_MAXIMO_IMAGEN = 1600
# Tope de entrada antes de decodificar (coincide con max_size 1MB de Caddy en /admin): deja entrar
# una imagen con metadatos EXIF que al sanearse quede <= 300 KiB, pero frena cargas enormes.
TAMANO_MAXIMO_ENTRADA = 1024 * 1024  # 1 MiB
# Tope de pixeles en Pillow: el doble del area maxima (1600*1600 = 2.56 MP) acotado para cortar
# bombas de descompresion antes de reservar memoria.
MAX_PIXELES_PILLOW = LADO_MAXIMO_IMAGEN * LADO_MAXIMO_IMAGEN

FORMATOS_PERMITIDOS: dict[str, tuple[str, str]] = {
    "JPEG": ("image/jpeg", "jpg"),
    "WEBP": ("image/webp", "webp"),
    "PNG": ("image/png", "png"),
}
MIME_A_EXTENSION: dict[str, str] = {mime: ext for mime, ext in FORMATOS_PERMITIDOS.values()}
TIPOS_MIME_PERMITIDOS: tuple[str, ...] = tuple(MIME_A_EXTENSION)
PATRON_SHA256 = re.compile(r"^[0-9a-f]{64}$")

# Se fija a nivel de modulo para que cualquier apertura con Pillow quede acotada.
Image.MAX_IMAGE_PIXELS = MAX_PIXELES_PILLOW


class ErrorImagen(ValueError):
    """La imagen no cumple formato, dimensiones, integridad o tamano maximo (422)."""


@dataclass(frozen=True)
class ImagenSaneada:
    sha256: str
    datos: bytes
    tipo_mime: str
    tamano_bytes: int
    extension: str

    @property
    def ruta_canonica(self) -> str:
        return f"imagenes/{self.sha256}.{self.extension}"


def extension_de_mime(tipo_mime: str) -> str:
    return MIME_A_EXTENSION[tipo_mime]


def ruta_de_imagen(sha256: str, tipo_mime: str) -> str:
    return f"imagenes/{sha256}.{extension_de_mime(tipo_mime)}"


def _es_animada(imagen: Image.Image) -> bool:
    return bool(getattr(imagen, "is_animated", False)) or int(getattr(imagen, "n_frames", 1)) > 1


def _tiene_metadatos(imagen: Image.Image) -> bool:
    if {"exif", "xmp", "icc_profile", "iptc", "photoshop", "comment"} & imagen.info.keys():
        return True
    if imagen.format == "PNG":
        # Incluye comentarios y perfiles EXIF/IPTC guardados como texto.
        return bool(getattr(imagen, "text", {}))
    if imagen.format == "JPEG":
        return any(
            marcador == "APP13"
            or (marcador == "APP1" and datos.startswith(b"http://ns.adobe.com/xmp/"))
            for marcador, datos in getattr(imagen, "applist", ())
        )
    return False


def _sanear_pixeles(imagen: Image.Image, formato: str, *, enderezada: bool) -> bytes:
    """Reconstruye la imagen desde sus píxeles y conserva la transparencia."""
    qtables = getattr(imagen, "quantization", None) if formato == "JPEG" else None
    procesada = ImageOps.exif_transpose(imagen) if enderezada else imagen
    salida = io.BytesIO()
    if formato == "JPEG":
        modo_original = procesada.mode
        if modo_original not in ("RGB", "L"):
            procesada = procesada.convert("RGB")
        # Copia limpia desde los bytes de pixeles: garantiza cero EXIF/XMP/ICC/comentarios.
        limpia = Image.frombytes(procesada.mode, procesada.size, procesada.tobytes())
        if qtables is not None and procesada.mode == modo_original:
            # quality="keep" exige format="JPEG" y las tablas de cuantizacion del origen.
            limpia.format = "JPEG"
            limpia.quantization = qtables  # type: ignore[attr-defined]
            limpia.save(salida, format="JPEG", quality="keep")
        else:
            limpia.save(salida, format="JPEG", quality=92)
    elif formato == "WEBP":
        if procesada.mode not in ("RGB", "RGBA"):
            procesada = procesada.convert("RGBA" if "A" in procesada.getbands() else "RGB")
        limpia = Image.frombytes(procesada.mode, procesada.size, procesada.tobytes())
        limpia.save(salida, format="WEBP")
    else:  # PNG
        if "transparency" in procesada.info:
            procesada = procesada.convert("RGBA")
        elif procesada.mode == "P":
            procesada = procesada.convert("RGB")
        limpia = Image.frombytes(procesada.mode, procesada.size, procesada.tobytes())
        limpia.save(salida, format="PNG")
    return salida.getvalue()


def validar_y_sanear(crudo: bytes, *, permitir_metadatos: bool = True) -> ImagenSaneada:
    """Valida por decodificacion real, elimina metadatos y exige <= 307200 bytes.

    Ejecutar fuera del bucle de eventos (anyio.to_thread / hilos.en_hilo_imagenes).
    """
    if not crudo:
        raise ErrorImagen("El archivo de imagen está vacío.")
    if len(crudo) > TAMANO_MAXIMO_ENTRADA:
        raise ErrorImagen(
            "El archivo supera el máximo permitido para subir (1 MB). "
            "Optimícelo a 300 KB o menos antes de subirlo."
        )

    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(crudo)) as imagen:
                formato = (imagen.format or "").upper()
                if formato not in FORMATOS_PERMITIDOS:
                    raise ErrorImagen(
                        "Formato no permitido. Suba una imagen JPEG, WebP o PNG válida."
                    )
                if _es_animada(imagen):
                    raise ErrorImagen(
                        "No se admiten imágenes animadas. "
                        "Suba una imagen estática JPEG, WebP o PNG."
                    )
                ancho, alto = imagen.size
                if ancho < 1 or alto < 1:
                    raise ErrorImagen("La imagen no tiene dimensiones válidas.")
                if ancho > LADO_MAXIMO_IMAGEN or alto > LADO_MAXIMO_IMAGEN:
                    raise ErrorImagen(
                        f"La imagen supera las dimensiones máximas permitidas "
                        f"({LADO_MAXIMO_IMAGEN} × {LADO_MAXIMO_IMAGEN} píxeles)."
                    )
                # Decodificacion real completa: detecta archivos truncados o corruptos.
                imagen.load()
                enderezada = imagen.getexif().get(274) in (2, 3, 4, 5, 6, 7, 8)
                saneados = crudo
                if enderezada or _tiene_metadatos(imagen):
                    if not permitir_metadatos:
                        raise ErrorImagen(
                            "El archivo contiene metadatos de imagen. "
                            "Elimínelos y actualice el manifiesto antes de cargarlo."
                        )
                    saneados = _sanear_pixeles(imagen, formato, enderezada=enderezada)
    except ErrorImagen:
        raise
    except (Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise ErrorImagen(
            f"La imagen supera las dimensiones máximas permitidas "
            f"({LADO_MAXIMO_IMAGEN} × {LADO_MAXIMO_IMAGEN} píxeles)."
        ) from None
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
        raise ErrorImagen(
            "No se pudo leer la imagen. Suba un archivo JPEG, WebP o PNG válido."
        ) from None

    tamano = len(saneados)
    if tamano == 0:
        raise ErrorImagen("El archivo de imagen está vacío.")
    if tamano > TAMANO_MAXIMO_IMAGEN:
        kb = tamano / 1024
        if enderezada:
            raise ErrorImagen(
                f"Al enderezar la orientación de la imagen, el archivo resultante pesa {kb:.1f} KB "
                "y supera el máximo de 300 KB (RNF12). Guárdela ya orientada y optimícela "
                "a 300 KB o menos antes de subirla."
            )
        raise ErrorImagen(
            f"La imagen pesa {kb:.1f} KB y supera el máximo de 300 KB (RNF12). "
            "Optimícela antes de subirla."
        )

    tipo_mime, extension = FORMATOS_PERMITIDOS[formato]
    sha256 = hashlib.sha256(saneados).hexdigest()
    return ImagenSaneada(
        sha256=sha256,
        datos=saneados,
        tipo_mime=tipo_mime,
        tamano_bytes=tamano,
        extension=extension,
    )


def guardar_imagen(bd: Session, imagen: ImagenSaneada) -> None:
    """Inserta la imagen deduplicada por sha256 (idempotente) dentro de la transaccion."""
    bd.execute(
        pg_insert(ImagenContenido)
        .values(
            sha256=imagen.sha256,
            datos=imagen.datos,
            tipo_mime=imagen.tipo_mime,
            tamano_bytes=imagen.tamano_bytes,
        )
        .on_conflict_do_nothing(index_elements=[ImagenContenido.sha256])
    )


def limpiar_imagenes_huerfanas(bd: Session, candidatas: Iterable[str | None]) -> int:
    """Borra de imagen_contenido los sha256 sin referencias en estacion ni especie."""
    unicas = sorted({s for s in candidatas if s})
    eliminadas = 0
    for sha256 in unicas:
        en_estacion = select(exists().where(Estacion.imagen_sha256 == sha256))
        en_especie = select(exists().where(Especie.imagen_sha256 == sha256))
        if not bd.scalar(en_estacion) and not bd.scalar(en_especie):
            resultado = bd.execute(delete(ImagenContenido).where(ImagenContenido.sha256 == sha256))
            assert isinstance(resultado, CursorResult)
            eliminadas += int(resultado.rowcount or 0)
    return eliminadas
