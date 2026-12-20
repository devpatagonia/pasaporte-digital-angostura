"""Vista general por HTTP (HU18): presentación, permisos y auditoría."""

import re

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import auditoria, servicio_vista_general
from app.modelos import RegistroAuditoria
from app.panel import vistas_indicadores
from app.servicio_indicadores import MENSAJE_TIEMPO, ErrorIndicadores
from pruebas import test_vista_general
from pruebas.conftest import ORIGEN_PANEL
from pruebas.indicadores_ayuda import en_chile
from pruebas.panel_ayuda import crear_usuario, ingresar
from pruebas.test_vista_general import DIA_NOV, DIA_OCT, ESPECIES, DatosVista

RUTA = "/admin/vista-general"
pytestmark = pytest.mark.usefixtures("reloj_falso")
# Reutiliza la preparación y limpieza de sesiones, contenido y avatares del servicio.
datos_vista = test_vista_general.datos


@pytest.fixture
def encargado(datos_vista: DatosVista, panel: TestClient) -> TestClient:
    usuario = crear_usuario(datos_vista.bd, "general@ejemplo.cl", ("encargado", "editor"))
    ingresar(panel, usuario.correo)
    return panel


def _consultas(datos: DatosVista) -> list[str]:
    datos.bd.rollback()
    return list(
        datos.bd.scalars(
            select(RegistroAuditoria.id_entidad).where(
                RegistroAuditoria.entidad == "vista_general",
                RegistroAuditoria.accion == "consultar",
            )
        )
    )


def _comparacion(html: str) -> dict[str, tuple[str, str]]:
    filas = re.findall(
        r'<th scope="row">([^<]+)</th>\s*<td class="numero">([^<]+)</td>\s*'
        r'<td class="numero">([^<]+)</td>',
        html,
    )
    return {nombre: (actual, anterior) for nombre, actual, anterior in filas}


def test_actividad_y_avisos_del_encargado_con_otro_rol(
    encargado: TestClient, datos_vista: DatosVista
) -> None:
    datos = datos_vista
    version = datos.version(insignias=("INS-01",), especies=ESPECIES)
    sesiones = datos.sesiones_completas(version, 5, DIA_NOV)
    datos.sesion(version, DIA_OCT)
    for sesion in sesiones:
        datos.insignia(sesion, "INS-01")
        datos.avatar(DIA_NOV, respaldo=True)
    datos.rechazado(
        sesiones[0], "La estación EST-01 ya fue visitada en esta sesión (RN02).", DIA_NOV
    )
    datos.borrador(999)

    respuesta = encargado.get(RUTA)
    assert respuesta.status_code == 200
    html = respuesta.text
    assert 'aria-current="page">Vista general</a>' in html
    assert ">Contenido</a>" in html and ">Indicadores</a>" in html
    assert f'href="{ORIGEN_PANEL}/admin/indicadores?mes=2026-11"' in html
    assert "Resultados provisionales" in html and "Mes anterior (2026-10)" in html
    assert _comparacion(html) == {
        "Sesiones": ("5", "menos de 5"),
        "Pasaportes completados": ("5", "menos de 5"),
        "Tasa de finalización": ("100,0 %", "menos de 5"),
        "Sellos": ("40", "menos de 5"),
        "Desafíos respondidos": ("35", "menos de 5"),
        "Acierto en el primer intento": ("100,0 %", "menos de 5"),
    }
    assert '<p class="kpi-valor">25</p>' in html and "Especies distintas: 5" in html
    assert "Sesiones con insignia: 5" in html and "Con respaldo: 5" in html
    assert "Eventos rechazados:</strong> menos de 5" in html
    assert "Estación ya visitada en la sesión (RN02): menos de 5" in html
    assert "Insignia ya obtenida" not in html and "EST-01" not in html
    assert "Versión publicada: 101" in html and "Versión 999 en borrador" in html
    assert " style=" not in html
    # El dominio del cliente HTTP contiene la palabra restringida en los enlaces y recursos.
    assert "prueba" not in html.replace(f"{ORIGEN_PANEL}/", "/").lower()
    assert _consultas(datos) == ["2026-11"]


def test_enero_vacio_con_diciembre_oculto(encargado: TestClient, datos_vista: DatosVista) -> None:
    datos_vista.sesion(datos_vista.version(), en_chile(2025, 12, 15))
    respuesta = encargado.get(RUTA, params={"mes": "2026-01"})
    assert respuesta.status_code == 200
    html = respuesta.text
    assert "Resultados provisionales" not in html and "Mes anterior (2025-12)" in html
    filas = _comparacion(html)
    assert filas["Sesiones"] == ("0", "menos de 5")
    assert filas["Tasa de finalización"] == ("No calculable", "menos de 5")
    assert "Eventos rechazados:</strong> 0" in html and "en borrador" not in html
    assert _consultas(datos_vista) == ["2026-01"]


def test_head_y_filtros_invalidos_sin_consulta(
    encargado: TestClient, datos_vista: DatosVista
) -> None:
    assert encargado.head(RUTA).status_code == 200
    for campo in ("desde", "hasta", "mes"):
        respuesta = encargado.get(RUTA, params={campo: "2026-12"})
        assert respuesta.status_code == 422 and "<table>" not in respuesta.text
    invalido = encargado.get(RUTA, params={"mes": "<mes>"})
    assert invalido.status_code == 422 and 'value="&lt;mes&gt;"' in invalido.text
    assert _consultas(datos_vista) == []


@pytest.mark.parametrize("codigo", [403, 503])
def test_error_del_servicio_conserva_el_mes_sin_cifras(
    encargado: TestClient, datos_vista: DatosVista, monkeypatch: pytest.MonkeyPatch, codigo: int
) -> None:
    if codigo == 403:
        monkeypatch.setattr(servicio_vista_general, "tiene_rol", lambda *_: False)
    else:

        def agotado(*_args: object) -> None:
            raise ErrorIndicadores(503, MENSAJE_TIEMPO)

        monkeypatch.setattr(vistas_indicadores, "consultar_vista_general", agotado)
    respuesta = encargado.get(RUTA, params={"mes": "2026-10"})
    assert respuesta.status_code == codigo
    assert 'value="2026-10"' in respuesta.text and 'role="alert"' in respuesta.text
    assert "<table>" not in respuesta.text and _consultas(datos_vista) == []


def test_fallo_de_auditoria_impide_mostrar_cifras(
    encargado: TestClient, datos_vista: DatosVista, monkeypatch: pytest.MonkeyPatch
) -> None:
    def falla(*_args: object, **_kwargs: object) -> None:
        raise RuntimeError("Auditoría sin conexión")

    monkeypatch.setattr(auditoria, "registrar", falla)
    respuesta = encargado.get(RUTA)
    assert respuesta.status_code == 500
    assert "Pasaportes completados" not in respuesta.text and _consultas(datos_vista) == []


def test_el_inicio_lleva_al_encargado_a_la_vista_general(
    encargado: TestClient, datos_vista: DatosVista
) -> None:
    respuesta = encargado.get("/admin/", follow_redirects=False)
    assert respuesta.status_code == 303
    assert respuesta.headers["location"].endswith(RUTA)


def test_el_inicio_se_mantiene_para_los_demas_roles(
    datos_vista: DatosVista, panel: TestClient
) -> None:
    usuario = crear_usuario(datos_vista.bd, "editora@ejemplo.cl", ("editor",))
    ingresar(panel, usuario.correo)
    respuesta = panel.get("/admin/", follow_redirects=False)
    assert respuesta.status_code == 200
    assert "Vista general" not in respuesta.text
