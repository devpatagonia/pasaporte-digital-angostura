"""Imagen del panel y uso en el celular (Fase 4b, P2 y P4).

- Ingreso con el logo autorizado de Colbun, el titulo del proyecto y el error en espanol.
- Estaticos propios (CSS, JS del menu y logo) servidos desde /admin/statics, sin CDN.
- Paleta oficial de Colbun con contraste >= 4,5:1 en cada par de texto que usa la hoja de estilos
  (docs/especificacion/04_marca.md): nunca texto blanco sobre verde, naranja, celeste, lima o
  amarillo.
- Plantillas para 360 px: viewport, menu colapsable (boton con aria-controls y aria-expanded),
  tablas con desplazamiento horizontal y tactiles >= 44 px.
- Ruta estable para la app: /admin/ (sin sesion lleva al ingreso).
"""

import re
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.panel.acceso import MENSAJE_GENERICO
from app.panel.aplicacion import RUTA_ESTATICOS
from app.principal import app
from pruebas.conftest import ORIGEN_PANEL, _contexto_panel
from pruebas.contenido_ayuda import Entorno
from pruebas.panel_ayuda import ingresar

CSS = (Path(RUTA_ESTATICOS) / "panel.css").read_text(encoding="utf-8")
JS = (Path(RUTA_ESTATICOS) / "panel.js").read_text(encoding="utf-8")
TITULO = "Pasaporte Digital · Centro de Visitantes Angostura"


def _cliente() -> TestClient:
    return TestClient(
        app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
    )


@pytest.fixture
def clientes(entorno: Entorno) -> Iterator[dict[str, TestClient]]:
    registro = _contexto_panel().registro
    registro.vaciar()
    resultado = {}
    for actor in ("editor", "encargado", "administrador"):
        cliente = _cliente()
        ingresar(cliente, getattr(entorno, actor).correo)
        resultado[actor] = cliente
    yield resultado
    for cliente in resultado.values():
        cliente.close()
    registro.vaciar()


# ---------------------------------------------------------------------------
# Contraste (WCAG 2.x) de la paleta usada en panel.css
# ---------------------------------------------------------------------------
def _variable(nombre: str) -> str:
    encontrado = re.search(rf"--{nombre}:\s*(#[0-9a-fA-F]{{6}})", CSS)
    assert encontrado, nombre
    return encontrado[1]


def _luminancia(color: str) -> float:
    canales = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    lineales = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in canales]
    return 0.2126 * lineales[0] + 0.7152 * lineales[1] + 0.0722 * lineales[2]


def contraste(a: str, b: str) -> float:
    claro, oscuro = sorted((_luminancia(a), _luminancia(b)), reverse=True)
    return (claro + 0.05) / (oscuro + 0.05)


def test_paleta_oficial_y_contraste() -> None:
    # Los valores son los del manual de Colbun (04_marca.md), sin colores inventados.
    marca = {
        "azul": "#3c6cb1",
        "verde": "#8cb740",
        "naranja": "#e09b2d",
        "gris": "#505259",
        "celeste": "#48abda",
        "verde-comp": "#479e50",
        "amarillo": "#f2cb27",
    }
    for nombre, valor in marca.items():
        assert _variable(nombre).lower() == valor, nombre
    pares_de_texto = [
        ("primario-texto", "primario"),  # botones y barra de menu
        ("primario-texto", "gris"),  # menu activo y botones al pasar el puntero
        ("primario", "fondo"),  # enlaces y botones secundarios
        ("primario", "superficie"),
        ("texto", "fondo"),
        ("texto", "superficie"),
        ("texto-suave", "fondo"),
        ("texto-suave", "superficie"),
        ("error", "fondo"),
    ]
    for texto, fondo in pares_de_texto:
        valor = contraste(_variable(texto), _variable(fondo))
        assert valor >= 4.5, (texto, fondo, round(valor, 2))
    # Bordes de los controles de formulario: >= 3:1 (WCAG 1.4.11).
    assert contraste(_variable("borde-control"), _variable("fondo")) >= 3
    # Nunca texto blanco sobre los colores claros de la marca (la regla de 04_marca.md).
    for claro in ("verde", "naranja", "celeste", "amarillo", "verde-comp"):
        assert contraste("#ffffff", _variable(claro)) < 4.5  # por eso no se usan con blanco


# ---------------------------------------------------------------------------
# Ingreso
# ---------------------------------------------------------------------------
def test_ingreso_con_marca(panel: TestClient) -> None:
    respuesta = panel.get("/admin/login")
    assert respuesta.status_code == 200
    html = respuesta.text
    assert '<meta name="viewport" content="width=device-width, initial-scale=1">' in html
    assert "logo-colbun.png" in html and 'alt="Colbún"' in html
    assert TITULO in html and "Ingresar al panel" in html
    assert 'autocomplete="username"' in html and 'autocomplete="current-password"' in html
    assert ' style="' not in html and "<script>" not in html  # CSP: sin nada en linea
    assert "Cerrar sesión" not in html and 'id="menu-principal"' not in html


def test_ingreso_fallido_en_espanol(panel: TestClient) -> None:
    respuesta = panel.post("/admin/login", data={"correo": "nadie@ejemplo.cl", "contrasena": "x"})
    assert respuesta.status_code == 400
    assert 'class="aviso error" role="alert"' in respuesta.text
    assert MENSAJE_GENERICO in respuesta.text and TITULO in respuesta.text


def test_estaticos_propios_sin_cdn(panel: TestClient) -> None:
    css = panel.get("/admin/statics/panel.css")
    js = panel.get("/admin/statics/panel.js")
    logo = panel.get("/admin/statics/logo-colbun.png")
    assert css.status_code == js.status_code == logo.status_code == 200
    assert logo.headers["content-type"] == "image/png" and logo.content[:4] == b"\x89PNG"
    assert "javascript" in js.headers["content-type"]
    assert "aria-expanded" in js.text
    for texto in (css.text, js.text):
        assert "http://" not in texto and "https://" not in texto
    # La pagina solo enlaza recursos del mismo origen (url_for da direcciones absolutas propias).
    for url in re.findall(r'(?:href|src)="([^"#]+)"', panel.get("/admin/login").text):
        assert url.startswith(f"{ORIGEN_PANEL}/admin/"), url


# ---------------------------------------------------------------------------
# Celular (360 px) y ruta para la app
# ---------------------------------------------------------------------------
def test_reglas_para_pantallas_angostas() -> None:
    angosto = CSS[CSS.index("@media (max-width: 48rem)") :]
    assert '.js .barra-menu[data-abierto="no"] { display: none; }' in angosto
    # Tablas anchas: con JS, panel.js envuelve toda tabla en .tabla-desplazable (siempre
    # desplazable); sin JS, el respaldo vale desde tablet (64rem), lo que incluye los telefonos.
    desplazable = CSS[CSS.index(".tabla-desplazable {") :]
    assert "overflow-x: auto;" in desplazable[: desplazable.index("}")]
    tablet = CSS[CSS.index("@media (max-width: 64rem)") : CSS.index("@media (max-width: 48rem)")]
    assert "html:not(.js) table { display: block; overflow-x: auto;" in tablet
    assert "tabla-desplazable" in JS
    # Tactiles de al menos 44 px en botones, menu, campos y paginas.
    assert CSS.count("min-height: 44px") >= 6 and "min-height: 48px" in CSS


def test_menu_colapsable_y_marca(clientes: dict[str, TestClient]) -> None:
    html = clientes["editor"].get("/admin/").text
    assert 'id="boton-menu"' in html and 'aria-controls="menu-principal"' in html
    assert '<nav class="barra-menu" id="menu-principal"' in html
    assert "logo-colbun.png" in html and "Pasaporte Digital" in html
    assert "Roles:" in html and "Editor de contenidos" in html
    assert 'aria-current="page">Inicio</a>' in html
    assert ' style="' not in html and "<script>" not in html


def test_ruta_del_panel_para_la_app(panel: TestClient) -> None:
    """La app abre https://<DIRECCION_SITIO>/admin/ en el navegador (sin credenciales)."""
    respuesta = panel.get("/admin/")
    assert respuesta.status_code == 302
    assert respuesta.headers["location"] == f"{ORIGEN_PANEL}/admin/login"


def test_acceso_del_personal_por_tunel_abre_el_panel_https() -> None:
    with TestClient(app, base_url="http://127.0.0.1:8000", follow_redirects=False) as local:
        respuesta = local.get("/admin/?destino=externo")
        assert respuesta.status_code == 302
        assert respuesta.headers["location"] == f"{ORIGEN_PANEL}/admin/"
        assert respuesta.headers["cache-control"] == "no-store"
        ingreso = local.post("/admin/login", headers={"Origin": "http://127.0.0.1:8000"})
        assert ingreso.status_code == 403


@pytest.mark.parametrize(
    "ruta",
    [
        "/admin/",
        "/admin/indicadores",
        "/admin/usuarios/list",
        "/admin/auditoria/list",
        "/admin/roles",
        "/admin/contenido/list",
        "/admin/mi-contrasena",
    ],
)
def test_plantillas_responden_con_la_base(
    entorno: Entorno, clientes: dict[str, TestClient], ruta: str
) -> None:
    actor = (
        "encargado"
        if "indicadores" in ruta
        else "editor"
        if "contenido" in ruta or ruta in ("/admin/", "/admin/mi-contrasena")
        else "administrador"
    )
    respuesta = clientes[actor].get(ruta)
    assert respuesta.status_code == 200, (ruta, actor)
    assert 'name="viewport"' in respuesta.text and "panel.js" in respuesta.text
    assert 'class="pie"' in respuesta.text
