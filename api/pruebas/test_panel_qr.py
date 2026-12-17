"""QR imprimibles de las estaciones desde el panel (Fase 4b, P3).

- El contenido de cada QR es https://pasaporte.<dominio>/e/EST-0N (movil/scripts/generar-qr.mjs,
  Informe 2 seccion 3.4) y la app lo reconoce (mismo patron que movil/src/dominio/codigos.ts).
- El PDF trae una pagina A4 por estacion de la version vigente, en su orden: el QR dibujado en la
  pagina se reconstruye modulo a modulo y es identico al QR de la URL; el codigo y la URL van
  escritos.
- Solo editor y publicador (lector del contenido); sin sesion, al ingreso. Sin version publicada,
  409 con un mensaje claro. La descarga no escribe en la base.
"""

import re
import zlib
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.principal import app
from app.servicio_qr import (
    LADO_QR,
    MENSAJE_SIN_VERSION,
    ZONA_SILENCIO,
    matriz_qr,
    tramos_oscuros,
    url_qr,
)
from pruebas.conftest import ORIGEN_PANEL, _contexto_panel
from pruebas.contenido_ayuda import Entorno
from pruebas.guardia_base import exigir_base_de_pruebas
from pruebas.panel_ayuda import ingresar

RUTA = "/admin/contenido/qr"
# Patron de la app (movil/src/dominio/codigos.ts, PATRON_URL), traducido a Python.
PATRON_URL_APP = re.compile(
    r"^https://pasaporte\.[a-z0-9-]+(?:\.[a-z0-9-]+)*(?::\d{1,5})?/e/([^/?#\s]+)/?(?:[?#]\S*)?$",
    re.I,
)
CODIGOS = tuple(f"EST-{n:02d}" for n in range(1, 9))
PT_POR_MM = 72 / 25.4


@pytest.fixture
def clientes(entorno: Entorno) -> Iterator[dict[str, TestClient]]:
    registro = _contexto_panel().registro
    registro.vaciar()
    resultado = {}
    for actor in ("editor", "publicador", "encargado", "administrador"):
        cliente = TestClient(
            app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
        )
        ingresar(cliente, getattr(entorno, actor).correo)
        resultado[actor] = cliente
    yield resultado
    for cliente in resultado.values():
        cliente.close()
    registro.vaciar()


# ---------------------------------------------------------------------------
# Lectura del PDF (solo biblioteca estandar)
# ---------------------------------------------------------------------------
def _contenidos_de_pagina(pdf: bytes) -> list[str]:
    """Flujos de contenido de las paginas (descomprimidos), en orden."""
    paginas = []
    for flujo in re.findall(rb"stream\r?\n(.*?)\r?\nendstream", pdf, re.S):
        try:
            texto = zlib.decompress(flujo).decode("latin-1")
        except zlib.error:
            continue
        if " re f" in texto and "BT" in texto and " Tj" in texto:
            paginas.append(texto)
    return paginas


def _qr_de_la_pagina(contenido: str, lado_matriz: int) -> list[list[bool]]:
    """Reconstruye los modulos oscuros del QR a partir de los rectangulos de la pagina."""
    modulo = LADO_QR / (lado_matriz + 2 * ZONA_SILENCIO) * PT_POR_MM
    rectangulos = [
        tuple(float(v) for v in m)
        for m in re.findall(r"(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) re f", contenido)
    ]
    # Los tramos del QR miden exactamente un modulo de alto (fpdf2 escribe la altura negativa).
    tramos = [r for r in rectangulos if abs(abs(r[3]) - modulo) < 0.02]
    x0 = min(r[0] for r in tramos)  # columna 0: el patron de posicion de la izquierda
    y0 = max(r[1] for r in tramos)  # fila 0: el borde superior
    matriz = [[False] * lado_matriz for _ in range(lado_matriz)]
    for x, y, ancho, _alto in tramos:
        fila = round((y0 - y) / modulo)
        columna = round((x - x0) / modulo)
        for c in range(columna, columna + round(ancho / modulo)):
            matriz[fila][c] = True
    return matriz


# ---------------------------------------------------------------------------
# Formato del contenido
# ---------------------------------------------------------------------------
def test_la_url_es_la_del_guion_y_la_reconoce_la_app() -> None:
    for codigo in CODIGOS:
        url = url_qr(codigo)
        assert url == f"https://pasaporte.ejemplo.cl/e/{codigo}"  # generar-qr.mjs
        coincidencia = PATRON_URL_APP.fullmatch(url)
        assert coincidencia is not None and coincidencia[1] == codigo


def test_los_tramos_reproducen_la_matriz() -> None:
    matriz = matriz_qr(url_qr("EST-01"))
    assert len(matriz) == 29  # version 3 con correccion M: modulos grandes al imprimir
    rehecha = [[False] * len(matriz) for _ in matriz]
    for fila, inicio, largo in tramos_oscuros(matriz):
        for c in range(inicio, inicio + largo):
            rehecha[fila][c] = True
    assert rehecha == [list(f) for f in matriz]


# ---------------------------------------------------------------------------
# Descarga desde el panel
# ---------------------------------------------------------------------------
def test_pdf_con_un_qr_por_estacion(entorno: Entorno, clientes: dict[str, TestClient]) -> None:
    entorno.bd.rollback()
    antes = entorno.bd.execute(text("SELECT count(*) FROM registro_auditoria")).scalar_one()
    respuesta = clientes["editor"].get(RUTA)
    assert respuesta.status_code == 200
    assert respuesta.headers["content-type"] == "application/pdf"
    assert (
        respuesta.headers["content-disposition"]
        == 'attachment; filename="qr_estaciones_version_3.pdf"'
    )
    pdf = respuesta.content
    assert pdf.startswith(b"%PDF-")
    assert len(re.findall(rb"/Type /Page\b", pdf)) == 8
    assert b"/MediaBox [0 0 595.28 841.89]" in pdf  # A4
    paginas = _contenidos_de_pagina(pdf)
    assert len(paginas) == 8
    for codigo, contenido in zip(CODIGOS, paginas, strict=True):
        # El host del panel es distinto del que usa generar-qr.mjs.
        url = f"https://pasaporte.ejemplo.cl/e/{codigo}"
        assert f"({url}) Tj" in contenido
        assert f"({codigo}) Tj" in contenido
        assert "PRUEBA" not in contenido.upper()
        matriz = matriz_qr(url)
        assert _qr_de_la_pagina(contenido, len(matriz)) == [list(f) for f in matriz]
    # La estacion 8 (guiada) lo dice; las demas no.
    assert "Estaci\xf3n guiada" in paginas[7] and "Estaci\xf3n guiada" not in paginas[0]
    entorno.bd.rollback()
    despues = entorno.bd.execute(text("SELECT count(*) FROM registro_auditoria")).scalar_one()
    assert despues == antes  # solo lectura: no audita ni escribe


def test_solo_editor_y_publicador(entorno: Entorno, clientes: dict[str, TestClient]) -> None:
    assert clientes["publicador"].get(RUTA).status_code == 200
    assert clientes["encargado"].get(RUTA).status_code == 403
    assert clientes["administrador"].get(RUTA).status_code == 403
    sin_sesion = TestClient(app, base_url=ORIGEN_PANEL, follow_redirects=False)
    respuesta = sin_sesion.get(RUTA)
    sin_sesion.close()
    assert respuesta.status_code == 302
    assert respuesta.headers["location"] == f"{ORIGEN_PANEL}/admin/login"


def test_sin_version_publicada(entorno: Entorno, clientes: dict[str, TestClient]) -> None:
    exigir_base_de_pruebas(entorno.bd)
    entorno.bd.execute(
        text("UPDATE version_recorrido SET estado = 'retirada' WHERE estado = 'publicada'")
    )
    entorno.bd.commit()
    respuesta = clientes["editor"].get(RUTA)
    assert respuesta.status_code == 409
    assert MENSAJE_SIN_VERSION in respuesta.text
    assert 'class="aviso error"' in respuesta.text


def test_enlaces_al_pdf(entorno: Entorno, clientes: dict[str, TestClient]) -> None:
    for actor in ("editor", "publicador"):
        assert "QR imprimibles (PDF)" in clientes[actor].get("/admin/").text
        lista = clientes[actor].get("/admin/contenido/list").text
        assert f'href="{ORIGEN_PANEL}{RUTA}"' in lista and "Descargar QR (PDF)" in lista
    for actor in ("encargado", "administrador"):
        assert "QR imprimibles" not in clientes[actor].get("/admin/").text


def test_la_lista_oculta_las_versiones_retiradas_de_ensayo(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    exigir_base_de_pruebas(entorno.bd)
    # La v3 del entorno lleva la marca: publicada se ve; retirada se oculta, sin borrarse.
    assert "3</a>" in clientes["editor"].get("/admin/contenido/list").text
    entorno.bd.execute(
        text("UPDATE version_recorrido SET estado = 'retirada' WHERE estado = 'publicada'")
    )
    entorno.bd.commit()
    assert "3</a>" not in clientes["editor"].get("/admin/contenido/list").text
    total = entorno.bd.execute(text("SELECT count(*) FROM version_recorrido")).scalar_one()
    assert total == 1
