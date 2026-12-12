"""QR imprimibles de las estaciones (Fase 4b, P3): un PDF A4 con un QR grande por pagina.

- Contenido de cada QR: exactamente el formato de movil/scripts/generar-qr.mjs y del Informe 2
  (seccion 3.4): https://pasaporte.<dominio>/e/EST-0N. La app extrae el codigo sin abrir la URL
  (movil/src/dominio/codigos.ts exige que el host empiece por «pasaporte.»).
- Se usa el mismo dominio de ejemplo del guion, independiente del servidor del panel.
- Correccion de errores M y zona de silencio de 4 modulos, como el guion; negro sobre blanco.
- Las estaciones son las de la version PUBLICADA (vigente), en su orden. Solo lectura: no escribe
  en la base ni guarda datos personales (RNF09).
- El QR se dibuja como rectangulos vectoriales (nitido al imprimir, sin imagenes intermedias).

Dependencias: segno (QR, BSD-3-Clause) y fpdf2 (PDF, LGPL-3.0; usa fonttools y Pillow).
"""

from dataclasses import dataclass
from pathlib import Path

import segno
from fpdf import FPDF
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modelos import Estacion, VersionRecorrido

DOMINIO_EJEMPLO = "pasaporte.ejemplo.cl"
NIVEL_CORRECCION = "m"
ZONA_SILENCIO = 4  # modulos (lo recomendado por el estandar, igual que el guion de la app)

RUTA_LOGO = Path(__file__).resolve().parent / "panel" / "estaticos" / "logo-colbun.png"

# Paleta de Colbun (docs/especificacion/04_marca.md). En el PDF el texto va siempre oscuro o azul
# sobre blanco; el verde y el naranja solo como franjas de adorno (nunca con texto encima).
AZUL = (0x3C, 0x6C, 0xB1)
VERDE = (0x8C, 0xB7, 0x40)
NARANJA = (0xE0, 0x9B, 0x2D)
GRIS = (0x50, 0x52, 0x59)
TEXTO = (0x1A, 0x1A, 0x1A)
NEGRO = (0, 0, 0)

ANCHO_PAGINA = 210.0  # mm, A4 vertical
ALTO_PAGINA = 297.0
LADO_QR = 125.0  # mm, incluida la zona de silencio
Y_QR = 105.0  # mm desde arriba, con espacio para el nombre y el aviso de visita guiada

MENSAJE_SIN_VERSION = (
    "No hay una versión publicada del recorrido: publique una versión antes de imprimir los QR."
)


@dataclass(frozen=True)
class EstacionQR:
    codigo: str
    nombre: str
    orden: int
    autoguiada: bool


@dataclass(frozen=True)
class VersionQR:
    numero: int
    estaciones: tuple[EstacionQR, ...]


def url_qr(codigo: str) -> str:
    """https://pasaporte.<dominio>/e/EST-0N (Informe 2, seccion 3.4)."""
    return f"https://{DOMINIO_EJEMPLO}/e/{codigo}"


def nombre_pdf(numero_version: int) -> str:
    return f"qr_estaciones_version_{numero_version}.pdf"


def leer_version_vigente(bd: Session) -> VersionQR | None:
    """Estaciones de la version publicada, en su orden (None si no hay ninguna publicada)."""
    version = bd.execute(
        select(VersionRecorrido.id_version, VersionRecorrido.numero).where(
            VersionRecorrido.estado == "publicada"
        )
    ).one_or_none()
    if version is None:
        return None
    filas = bd.execute(
        select(Estacion.codigo, Estacion.nombre, Estacion.orden, Estacion.autoguiada)
        .where(Estacion.id_version == version.id_version)
        .order_by(Estacion.orden, Estacion.codigo)
    ).all()
    return VersionQR(
        numero=version.numero,
        estaciones=tuple(EstacionQR(f.codigo, f.nombre, f.orden, f.autoguiada) for f in filas),
    )


# ---------------------------------------------------------------------------
# QR
# ---------------------------------------------------------------------------
def matriz_qr(url: str) -> tuple[tuple[bool, ...], ...]:
    """Modulos del QR sin zona de silencio (True = oscuro). Nivel M fijo, como el guion."""
    qr = segno.make_qr(url, error=NIVEL_CORRECCION, boost_error=False)
    return tuple(tuple(bool(m) for m in fila) for fila in qr.matrix)


def tramos_oscuros(matriz: tuple[tuple[bool, ...], ...]) -> list[tuple[int, int, int]]:
    """(fila, columna inicial, largo) de cada tramo horizontal de modulos oscuros."""
    tramos = []
    for fila, modulos in enumerate(matriz):
        columna = 0
        while columna < len(modulos):
            if modulos[columna]:
                inicio = columna
                while columna < len(modulos) and modulos[columna]:
                    columna += 1
                tramos.append((fila, inicio, columna - inicio))
            else:
                columna += 1
    return tramos


# ---------------------------------------------------------------------------
# PDF
# ---------------------------------------------------------------------------
_REEMPLAZOS = str.maketrans(
    {"—": "-", "–": "-", "“": '"', "”": '"', "‘": "'", "’": "'", "…": "...", " ": " "}
)


def _texto(valor: str) -> str:
    """Las fuentes base del PDF usan Latin-1: se reemplaza lo demas (sin romper la pagina)."""
    return valor.translate(_REEMPLAZOS).encode("latin-1", "replace").decode("latin-1")


def _dibujar_qr(pdf: FPDF, url: str, x: float, y: float, lado: float) -> None:
    matriz = matriz_qr(url)
    modulos = len(matriz) + 2 * ZONA_SILENCIO
    modulo = lado / modulos
    # Fondo blanco explicito (zona de silencio incluida), por si se imprime sobre papel de color.
    pdf.set_fill_color(255, 255, 255)
    pdf.rect(x, y, lado, lado, style="F")
    pdf.set_fill_color(*NEGRO)
    origen_x = x + ZONA_SILENCIO * modulo
    origen_y = y + ZONA_SILENCIO * modulo
    for fila, columna, largo in tramos_oscuros(matriz):
        pdf.rect(
            origen_x + columna * modulo,
            origen_y + fila * modulo,
            largo * modulo,
            modulo,
            style="F",
        )


def _pagina(pdf: FPDF, estacion: EstacionQR, numero_version: int) -> None:
    pdf.add_page()
    url = url_qr(estacion.codigo)
    # Franjas de marca (adorno, sin texto encima).
    pdf.set_fill_color(*AZUL)
    pdf.rect(0, 0, ANCHO_PAGINA, 8, style="F")
    pdf.set_fill_color(*VERDE)
    pdf.rect(0, 8, ANCHO_PAGINA * 0.6, 2, style="F")
    pdf.set_fill_color(*NARANJA)
    pdf.rect(ANCHO_PAGINA * 0.6, 8, ANCHO_PAGINA * 0.4, 2, style="F")
    if RUTA_LOGO.exists():
        pdf.image(str(RUTA_LOGO), x=(ANCHO_PAGINA - 46) / 2, y=17, w=46)
    pdf.set_text_color(*GRIS)
    pdf.set_font("Helvetica", "", 12)
    pdf.set_xy(15, 33)
    pdf.cell(
        ANCHO_PAGINA - 30,
        7,
        _texto("Pasaporte Digital · Centro de Visitantes Angostura"),
        align="C",
    )
    pdf.set_text_color(*AZUL)
    pdf.set_font("Helvetica", "B", 44)
    pdf.set_xy(15, 44)
    pdf.cell(ANCHO_PAGINA - 30, 18, _texto(estacion.codigo), align="C")
    pdf.set_text_color(*TEXTO)
    pdf.set_font("Helvetica", "B", 24)
    nombre = _texto(" ".join(estacion.nombre.split()))
    ancho_nombre = ANCHO_PAGINA - 40
    if pdf.get_string_width(nombre) > ancho_nombre:
        pdf.set_font("Helvetica", "B", 16)
    pdf.set_xy(20, 64)
    pdf.multi_cell(ancho_nombre, 8, nombre, align="C")
    if not estacion.autoguiada:
        pdf.set_font("Helvetica", "", 13)
        pdf.set_text_color(*GRIS)
        pdf.set_xy(20, pdf.get_y() + 1)
        pdf.cell(
            ANCHO_PAGINA - 40,
            7,
            _texto("Estación guiada: se visita junto al guía del centro."),
            align="C",
        )
    _dibujar_qr(pdf, url, (ANCHO_PAGINA - LADO_QR) / 2, Y_QR, LADO_QR)
    y = Y_QR + LADO_QR + 6
    pdf.set_text_color(*TEXTO)
    pdf.set_font("Helvetica", "B", 17)
    pdf.set_xy(15, y)
    pdf.cell(
        ANCHO_PAGINA - 30,
        9,
        _texto("Escanee este código con la app Pasaporte Digital Angostura"),
        align="C",
    )
    pdf.set_font("Helvetica", "", 14)
    pdf.set_xy(15, y + 10)
    pdf.cell(
        ANCHO_PAGINA - 30,
        8,
        _texto(f"¿Sin cámara? Toque «Ingresar código» en la app y escriba {estacion.codigo}."),
        align="C",
    )
    pdf.set_xy(15, y + 18)
    pdf.cell(ANCHO_PAGINA - 30, 8, _texto("Funciona sin conexión a internet."), align="C")
    # Pie: contenido exacto del QR y version (para revisar lo impreso).
    pdf.set_text_color(*GRIS)
    pdf.set_font("Helvetica", "", 10)
    pdf.set_xy(15, ALTO_PAGINA - 22)
    pdf.cell(ANCHO_PAGINA - 30, 5, _texto(url), align="C")
    pdf.set_xy(15, ALTO_PAGINA - 17)
    pie = f"Versión {numero_version} del recorrido · estación {estacion.orden}"
    pie = "[PRUEBA] Dominio de ejemplo · " + pie
    pdf.cell(ANCHO_PAGINA - 30, 5, _texto(pie), align="C")


def generar_pdf(version: VersionQR) -> bytes:
    """El PDF A4 con una pagina por estacion de la version, en su orden."""
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(False)
    pdf.set_margins(15, 15, 15)
    pdf.set_title(_texto(f"QR de las estaciones · versión {version.numero}"))
    pdf.set_subject(_texto("Pasaporte Digital · Centro de Visitantes Angostura"))
    pdf.set_creator("Panel del Pasaporte Digital")
    pdf.set_lang("es-CL")
    for estacion in version.estaciones:
        _pagina(pdf, estacion, version.numero)
    return bytes(pdf.output())
