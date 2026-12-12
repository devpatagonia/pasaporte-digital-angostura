"""Tablero de indicadores del panel (Fase 4b, P1; HU18): tarjetas, graficos SVG y supresion.

- Con datos: tarjetas de KPI, barras de visitas por estacion, embudo e insignias, cada grafico
  con su tabla accesible; las tablas KPI-01/04/05 de la parte 6d siguen iguales.
- Grupos de menos de cinco sesiones: ninguna barra, todo «Oculto (protección de datos)».
- Mes sin sesiones: estado vacio, sin barras.
- suprimir_tablero (funcion pura): el embudo y las insignias se ocultan si KPI-01 esta oculto.

El reloj de la app queda fijo en 2026-11-22 (reloj_falso): octubre y septiembre son meses cerrados.
"""

import re
from collections.abc import Iterator
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.principal import app
from app.servicio_indicadores import (
    CALCULADO,
    INSIGNIAS,
    KPI_01,
    OCULTO,
    Conteo,
    CrudoTablero,
    Fila,
    Mes,
    Periodo,
    Publicable,
    calcular_tablero,
    suprimir_tablero,
)
from pruebas.conftest import ORIGEN_PANEL, _contexto_panel
from pruebas.contenido_ayuda import Entorno
from pruebas.indicadores_ayuda import CODIGOS_8, Datos, en_chile
from pruebas.panel_ayuda import RelojFalso, ingresar

RUTA = "/admin/indicadores"
OCULTO_TEXTO = "Oculto (protección de datos)"


@pytest.fixture(autouse=True)
def reloj_fijo(reloj_falso: RelojFalso) -> RelojFalso:
    assert Mes.de(reloj_falso()).texto() == "2026-11"
    return reloj_falso


@pytest.fixture
def encargado(entorno: Entorno) -> Iterator[TestClient]:
    registro = _contexto_panel().registro
    registro.vaciar()
    cliente = TestClient(
        app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
    )
    ingresar(cliente, entorno.encargado.correo)
    yield cliente
    cliente.close()
    registro.vaciar()


def _sembrar_octubre(entorno: Entorno) -> None:
    """Seis sesiones de octubre con una version de 8 estaciones y dos insignias.

    Visitas: 8, 8, 4, 2, 1 y 0 estaciones. Insignias: INS-01 en 3 sesiones, INS-02 en 1.
    Primeros intentos en EST-01: 3 respuestas (grupo de 3 sesiones: KPI-05 oculto).
    """
    datos = Datos(entorno.bd)
    version = datos.version(insignias=("INS-01", "INS-02"))
    visitas = (8, 8, 4, 2, 1, 0)
    for i, cantidad in enumerate(visitas):
        sesion = datos.sesion(version, en_chile(2026, 10, 10 + i))
        datos.visitas(sesion, CODIGOS_8[:cantidad])
        if i < 3:
            datos.respuesta(sesion, "EST-01", correcta=i != 1)
            datos.insignia(sesion, "INS-01")
        if i == 0:
            datos.insignia(sesion, "INS-02")


def _tablas_kpi(html: str) -> list[str]:
    """Las tablas sin clase son las de la parte 6d (KPI-01/04/05), que el CSV tambien trae."""
    return re.findall(r"<table>.*?<caption>(KPI-0\d)", html, re.S)


def test_calcular_tablero_cuenta_embudo_e_insignias(entorno: Entorno) -> None:
    _sembrar_octubre(entorno)
    entorno.bd.rollback()
    crudo = calcular_tablero(entorno.bd, Periodo(Mes(2026, 10), provisional=False))
    entorno.bd.rollback()
    assert crudo.sesiones == 6
    assert crudo.embudo == ((1, 5), (2, 4), (3, 3), (4, 3), (5, 2), (6, 2), (7, 2), (8, 2))
    assert crudo.insignias == {"INS-01": Conteo(3, 6, 6), "INS-02": Conteo(1, 6, 6)}
    assert crudo.nombres_insignia == {"INS-01": "[PRUEBA] INS-01", "INS-02": "[PRUEBA] INS-02"}
    assert set(crudo.nombres_estacion) == set(CODIGOS_8)


def test_tablero_con_datos(entorno: Entorno, encargado: TestClient) -> None:
    _sembrar_octubre(entorno)
    respuesta = encargado.get(RUTA, params={"mes": "2026-10"})
    assert respuesta.status_code == 200, respuesta.text
    html = respuesta.text
    # Tarjetas.
    assert '<p class="kpi-valor">6</p>' in html  # sesiones del mes
    assert '<p class="kpi-valor">33,3 %</p>' in html  # recorrido completo: 2 de 6
    assert "2 de 6 sesiones · meta ≥ 70 %" in html
    assert '<p class="kpi-valor">EST-01</p>' in html  # la mas visitada (5 de 6)
    assert '<p class="kpi-valor">4</p>' in html  # insignias obtenidas: 3 + 1
    assert f'<p class="kpi-valor">{OCULTO_TEXTO}</p>' in html  # KPI-05: grupo de 3 sesiones
    # Graficos: visitas (8 barras), embudo (8) e insignias (2); aciertos sin barras (oculto).
    for titulo in (
        "Visitas por estación",
        "Embudo del recorrido",
        "Aciertos en el primer intento por desafío",
        "Insignias obtenidas",
    ):
        assert f">{titulo}</h2>" in html
    assert html.count('<svg role="img"') == 3
    assert html.count('<rect class="barra"') == 18
    assert html.count("Sin datos para graficar") == 1
    assert "Los grupos de menos de 5 sesiones se ocultan" in html
    # Cada grafico trae su tabla con los mismos datos y un texto alternativo con los valores.
    assert html.count('<table class="tabla-grafico">') == 4
    assert '<th scope="row">Al menos 1 estación</th>' in html
    assert '<th scope="row">Las 8 estaciones</th>' in html
    assert "Al menos 1 estación: 5 de 6 sesiones (83,3 %)" in html
    assert "INS-02 · [PRUEBA] INS-02: 1 de 6 sesiones (16,7 %)" in html
    assert 'class="linea-meta"' in html  # meta del Informe 2 en visitas
    # Las tablas KPI de la parte 6d siguen ahi (y son las unicas sin clase).
    assert _tablas_kpi(html) == ["KPI-01", "KPI-04", "KPI-05"]
    # Sin estilos ni scripts en linea (CSP del panel).
    assert ' style="' not in html and "<script>" not in html
    # La consulta se audito una sola vez, como antes del tablero.
    entorno.bd.rollback()
    consultas = entorno.bd.execute(
        text(
            "SELECT id_entidad FROM registro_auditoria WHERE entidad = 'indicadores' "
            "AND accion = 'consultar'"
        )
    ).scalars()
    assert list(consultas) == ["2026-10"]


def test_filtro_muestra_los_primeros_intentos_de_la_estacion(
    entorno: Entorno, encargado: TestClient
) -> None:
    datos = Datos(entorno.bd)
    version = datos.version()
    for i in range(6):
        sesion = datos.sesion(version, en_chile(2026, 10, 10 + i))
        datos.visitas(sesion, CODIGOS_8[:2])
        datos.respuesta(sesion, "EST-02", correcta=i < 5)
    respuesta = encargado.get(RUTA, params={"mes": "2026-10", "estacion": "EST-02"})
    assert respuesta.status_code == 200
    html = respuesta.text
    assert "Estación seleccionada" in html and "Mayor cobertura por estación" not in html
    assert "EST-02 · [PRUEBA] n: 5 de 6 respuestas (83,3 %)" in html
    assert "EST-01 · [PRUEBA] n" not in html
    assert "Al menos 2 estaciones: 6 de 6 sesiones (100,0 %)" in html


def test_tablero_oculta_grupos_pequenos(entorno: Entorno, encargado: TestClient) -> None:
    datos = Datos(entorno.bd)
    version = datos.version(insignias=("INS-01",))
    for i in range(3):
        sesion = datos.sesion(version, en_chile(2026, 9, 5 + i))
        datos.visitas(sesion, CODIGOS_8)
        datos.insignia(sesion, "INS-01")
    html = encargado.get(RUTA, params={"mes": "2026-09"}).text
    assert '<rect class="barra"' not in html
    assert '<p class="kpi-valor">Menos de 5</p>' in html
    assert html.count("Sin datos para graficar") == 4
    assert "Los grupos de menos de 5 sesiones se ocultan" in html
    # Ningun numero de un grupo pequeno: solo el estado en las tablas de los graficos.
    assert "3 de 3" not in html and "100,0 %" not in html


def test_tablero_vacio(entorno: Entorno, encargado: TestClient) -> None:
    respuesta = encargado.get(RUTA, params={"mes": "2026-01"})
    assert respuesta.status_code == 200
    html = respuesta.text
    assert "Aún no hay sesiones en este mes" in html
    assert '<rect class="barra"' not in html and '<svg role="img"' not in html
    assert "Sin datos para graficar" in html
    assert "Aún no hay sesiones con envío aceptado" in html
    assert '<p class="kpi-valor">0</p>' in html


def _publicable(estado_kpi01: str) -> Publicable:
    fila = (
        Fila(KPI_01, "Todas", CALCULADO, 5, 10, Decimal("50.0"))
        if estado_kpi01 == CALCULADO
        else Fila(KPI_01, "Todas", OCULTO)
    )
    return Publicable(
        periodo=Periodo(Mes(2026, 10), provisional=False), sesiones=10, filas=(fila,), codigos=()
    )


def test_suprimir_tablero() -> None:
    crudo = CrudoTablero(
        sesiones=10,
        embudo=((1, 9), (2, 5)),
        insignias={"INS-01": Conteo(2, 10, 10), "INS-02": Conteo(1, 3, 3)},
        nombres_estacion={},
        nombres_insignia={},
    )
    visible = suprimir_tablero(crudo, _publicable(CALCULADO))
    assert [(f.estado, f.numerador, f.porcentaje) for f in visible.embudo] == [
        (CALCULADO, 9, Decimal("90.0")),
        (CALCULADO, 5, Decimal("50.0")),
    ]
    assert visible.insignias == (
        Fila(INSIGNIAS, "INS-01", CALCULADO, 2, 10, Decimal("20.0")),
        Fila(INSIGNIAS, "INS-02", OCULTO),  # denominador de 3: grupo pequeno
    )
    # Con KPI-01 oculto (un grupo pequeno en otra version), todo el tablero extra se oculta.
    oculto = suprimir_tablero(crudo, _publicable(OCULTO))
    assert all(f.estado == OCULTO and f.numerador is None for f in oculto.embudo)
    assert all(f.estado == OCULTO for f in oculto.insignias)
