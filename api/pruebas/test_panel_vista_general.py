"""Vista general por HTTP (HU18): presentación, permisos y auditoría."""

import csv
import io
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
CSV = f"{RUTA}/csv"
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


def _exportaciones(datos: DatosVista) -> list[tuple[str, str]]:
    datos.bd.rollback()
    registros = datos.bd.scalars(
        select(RegistroAuditoria)
        .where(
            RegistroAuditoria.entidad == "vista_general",
            RegistroAuditoria.accion == "exportar",
        )
        .order_by(RegistroAuditoria.id_registro)
    )
    return [(r.id_entidad, r.resultado) for r in registros]


def _filas(contenido: bytes) -> list[list[str]]:
    return list(csv.reader(io.StringIO(contenido.decode("utf-8-sig"), newline=""), delimiter=";"))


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
    assert f'method="post" action="{ORIGEN_PANEL}{CSV}"' in html
    assert 'type="hidden" name="mes" value="2026-11"' in html and "Descargar CSV" in html

    archivo = encargado.post(CSV, data={"mes": "2026-11"})
    assert archivo.status_code == 200
    assert archivo.headers["content-type"] == "text/csv; charset=utf-8"
    assert archivo.headers["content-disposition"] == (
        'attachment; filename="vista_general_2026-11_20261122-0900.csv"'
    )
    assert archivo.headers["cache-control"] == "no-store"
    assert archivo.content.startswith(b"\xef\xbb\xbf")
    assert archivo.content.endswith(b"\r\n")
    assert not re.search(rb"(?<!\r)\n|\r(?!\n)", archivo.content)
    filas = _filas(archivo.content)
    assert filas[0] == ["Sección", "Indicador", "Mes", "Valor", "Unidad"]
    assert filas[1] == ["Aviso", "Resultados provisionales", "2026-11", "", ""]
    actividad = {(f[1], f[2]): f[3] for f in filas if f[0] == "Actividad"}
    assert len(actividad) == 12
    for nombre, (actual, anterior) in _comparacion(html).items():
        assert actividad[nombre, "2026-11"] == actual.removesuffix(" %")
        assert actividad[nombre, "2026-10"] == anterior
    assert ["Participación", "Especies descubiertas", "2026-11", "25", "Descubrimientos"] in filas
    assert ["Participación", "Sesiones con insignia", "2026-11", "5", "Sesiones"] in filas
    assert ["Participación", "Avatares con respaldo", "2026-11", "5", "Avatares"] in filas
    assert [f for f in filas if f[0] == "Operación"] == [
        ["Operación", "Eventos rechazados", "2026-11", "menos de 5", "Eventos"],
        [
            "Operación",
            "Estación ya visitada en la sesión (RN02)",
            "2026-11",
            "menos de 5",
            "Eventos",
        ],
    ]
    assert ["Contenido actual", "Versión publicada", "", "101", ""] in filas
    assert ["Contenido actual", "Versión en borrador", "", "999", ""] in filas
    assert _consultas(datos) == ["2026-11"]
    assert _exportaciones(datos) == [("2026-11", "exito")]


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
    archivo = encargado.post(CSV, data={"mes": "2026-01"})
    assert archivo.status_code == 200
    contenido = _filas(archivo.content)
    assert not any(f[0] == "Aviso" for f in contenido)
    assert ["Actividad", "Sesiones", "2026-01", "0", "Sesiones"] in contenido
    assert ["Actividad", "Sesiones", "2025-12", "menos de 5", "Sesiones"] in contenido
    assert ["Actividad", "Tasa de finalización", "2026-01", "No calculable", "%"] in contenido
    assert ["Operación", "Eventos rechazados", "2026-01", "0", "Eventos"] in contenido
    assert _exportaciones(datos_vista) == [("2026-01", "exito")]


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
    archivo = encargado.post(CSV, data={"mes": "2026-10"})
    assert archivo.status_code == codigo and "content-disposition" not in archivo.headers
    esperadas = [("2026-10", "rechazado")] if codigo == 403 else []
    assert _exportaciones(datos_vista) == esperadas


def test_fallo_de_auditoria_impide_mostrar_cifras(
    encargado: TestClient, datos_vista: DatosVista, monkeypatch: pytest.MonkeyPatch
) -> None:
    def falla(*_args: object, **_kwargs: object) -> None:
        raise RuntimeError("Auditoría sin conexión")

    monkeypatch.setattr(auditoria, "registrar", falla)
    respuesta = encargado.get(RUTA)
    assert respuesta.status_code == 500
    assert "Pasaportes completados" not in respuesta.text and _consultas(datos_vista) == []
    archivo = encargado.post(CSV, data={"mes": "2026-10"})
    assert archivo.status_code == 500 and "content-disposition" not in archivo.headers
    assert _exportaciones(datos_vista) == []


def test_csv_rechaza_filtros_invalidos_sin_auditar(
    encargado: TestClient, datos_vista: DatosVista
) -> None:
    for datos in ({"mes": "2026-12"}, {"mes": "<mes>"}, {"desde": "2026-01"}, {"hasta": "2026-02"}):
        respuesta = encargado.post(CSV, data=datos)
        assert respuesta.status_code == 422
        assert (
            "content-disposition" not in respuesta.headers and "Descargar CSV" not in respuesta.text
        )
    assert _exportaciones(datos_vista) == [] and _consultas(datos_vista) == []


def test_csv_denegado_audita_solo_el_mes_valido(datos_vista: DatosVista, panel: TestClient) -> None:
    usuario = crear_usuario(datos_vista.bd, "admin@ejemplo.cl", ("administrador",))
    ingresar(panel, usuario.correo)
    for mes in ("2026-10", "=1+2"):
        respuesta = panel.post(CSV, data={"mes": mes, "estacion": "EST-01"})
        assert respuesta.status_code == 403 and "content-disposition" not in respuesta.headers
    assert _exportaciones(datos_vista) == [("2026-10", "rechazado"), ("-", "rechazado")]
    assert _consultas(datos_vista) == []


def test_csv_protege_cada_celda_y_neutraliza_formulas(
    encargado: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    original = vistas_indicadores.celda_segura
    protegidas = []

    def proteger(valor: str) -> str:
        seguro = original(valor)
        protegidas.append(seguro)
        return seguro

    monkeypatch.setattr(vistas_indicadores, "celda_segura", proteger)
    for prefijo in ("=", "+", "-", "@", "\t", "\r"):
        protegidas.clear()
        aviso = prefijo + 'SUMA(1;2)"'
        monkeypatch.setattr(vistas_indicadores, "AVISO_PROVISIONAL", aviso)
        archivo = encargado.post(CSV, data={"mes": "2026-11"})
        assert archivo.status_code == 200
        filas = _filas(archivo.content)
        assert filas[1][1] == "'" + aviso
        assert protegidas == [celda for fila in filas for celda in fila]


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
