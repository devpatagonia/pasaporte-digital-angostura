"""Vista «Indicadores» del panel por HTTP (HU18, CU-16, CP-16; parte 6d).

CP-16 con 10 sesiones reales (POST /api/v1/sesiones y /eventos con la v3), autorizacion por rol
(solo el encargado; sin superusuario implicito), auditoria de la consulta y de la exportacion
(solo el periodo y la estacion), rechazos auditados, falla cerrado si la auditoria falla, CSV y
que ni la auditoria ni los registros lleven resultados.

No dependen de la hora real (M7): el reloj de la app queda fijo en el 2026-11-22 (reloj_falso) y
las sesiones de CP-16 se registran en octubre de 2026 (mes cerrado); noviembre es el mes en curso.
"""

import csv
import io
import logging
import re
from collections.abc import Iterator
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import auditoria as modulo_auditoria
from app import servicio_indicadores
from app.bd import fabrica_sesiones
from app.principal import app
from app.servicio_indicadores import MENSAJE_FORMATO_MES, MENSAJE_TIEMPO, Mes
from pruebas.conftest import ORIGEN_PANEL, SesionPrueba, _contexto_panel
from pruebas.contenido_ayuda import Entorno
from pruebas.guardia_base import exigir_base_de_pruebas
from pruebas.indicadores_ayuda import Datos
from pruebas.panel_ayuda import RelojFalso, crear_usuario, ingresar

ACTORES = ("editor", "publicador", "administrador", "encargado")
RUTA = "/admin/indicadores"
RUTA_CSV = "/admin/indicadores/csv"
OCULTO = "Oculto (protección de datos)"
MES = "2026-10"  # mes cerrado de las sesiones de CP-16
MES_EN_CURSO = "2026-11"  # el del reloj fijo (2026-11-22)
REGISTRO_CP16 = datetime(2026, 10, 15, 15, 0, tzinfo=UTC)


@pytest.fixture
def clientes(entorno: Entorno) -> Iterator[dict[str, TestClient]]:
    registro = _contexto_panel().registro
    registro.vaciar()
    resultado = {}
    for actor in ACTORES:
        cliente = TestClient(
            app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
        )
        ingresar(cliente, getattr(entorno, actor).correo)
        resultado[actor] = cliente
    yield resultado
    for cliente in resultado.values():
        cliente.close()
    registro.vaciar()


@pytest.fixture(autouse=True)
def reloj_fijo(reloj_falso: RelojFalso) -> RelojFalso:
    """La hora de la app (mes en curso, auditoria, nombre del CSV y sesiones del panel), fija."""
    assert Mes.de(reloj_falso()).texto() == MES_EN_CURSO
    return reloj_falso


def _filas_auditoria(entorno: Entorno) -> list[tuple[int | None, str, str, str, str]]:
    entorno.bd.rollback()
    filas = entorno.bd.execute(
        text(
            "SELECT id_usuario, accion, entidad, id_entidad, resultado FROM registro_auditoria "
            "WHERE entidad = 'indicadores' ORDER BY id_registro"
        )
    ).all()
    return [tuple(f) for f in filas]  # type: ignore[misc]


def _cp16(cliente: TestClient, bd: Session) -> None:
    """Diez sesiones con la v3 (todas las opciones 1 son correctas; la 2, incorrecta).

    S1-S4 visitan las 8 estaciones y responden los 7 desafios (S1 falla EST-02); S5-S7 visitan y
    responden EST-01 a EST-05; S8-S10, EST-01 y EST-02.
    """
    codigos = [f"EST-0{n}" for n in range(1, 9)]
    for n in range(10):
        s = SesionPrueba(cliente, 3)
        visitadas = codigos if n < 4 else codigos[:5] if n < 7 else codigos[:2]
        eventos = [s.visita(c) for c in visitadas]
        for c in visitadas:
            if c != "EST-08":
                eventos.append(s.respuesta(c, 2 if (n == 0 and c == "EST-02") else 1, True))
        eventos.append(s.cierre())
        r = s.enviar(eventos)
        assert r.status_code == 200 and r.json()["rechazados"] == [], r.text
    # El servidor las registro con su hora real (now()): se pasan a octubre de 2026.
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(text("UPDATE sesion_visita SET creada_en = :c"), {"c": REGISTRO_CP16})
    bd.commit()


def _celdas(html: str) -> list[tuple[str, ...]]:
    """(caption corto, estacion, porcentaje, numerador, denominador, estado) de cada fila."""
    filas = []
    for tabla in re.findall(r"<table>(.*?)</table>", html, re.S):
        titulo = re.search(r"<caption>(KPI-0\d)", tabla)[1]  # type: ignore[index]
        for fila in re.findall(r"<tr>\s*<th scope=\"row\">(.*?)</th>(.*?)</tr>", tabla, re.S):
            celdas = re.findall(r"<td>(.*?)</td>", fila[1], re.S)
            filas.append((titulo, fila[0], *[c.strip() for c in celdas]))
    return filas


# ---------------------------------------------------------------------------
# CP-16
# ---------------------------------------------------------------------------
def test_cp16_consulta_y_exportacion_con_diez_sesiones(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    _cp16(TestClient(app), entorno.bd)
    mes = MES
    respuesta = clientes["encargado"].get(RUTA, params={"mes": mes})
    assert respuesta.status_code == 200, respuesta.text
    html = respuesta.text
    assert "Sesiones incluidas en este cálculo:</strong>\n  10" in html
    assert "Resultados provisionales" not in html  # octubre: mes cerrado
    assert "no sabe cuántas sesiones no aceptaron el envío" in html
    celdas = _celdas(html)
    assert ("KPI-01", "Todas", "40,0 %", "4", "10", "Calculado") in celdas
    for codigo, valor, num in (
        ("EST-01", "100,0 %", "10"),
        ("EST-02", "100,0 %", "10"),
        ("EST-03", "70,0 %", "7"),
        ("EST-05", "70,0 %", "7"),
        ("EST-06", "40,0 %", "4"),
        ("EST-08", "40,0 %", "4"),
    ):
        assert ("KPI-04", codigo, valor, num, "10", "Calculado") in celdas
    assert ("KPI-05", "EST-01", "100,0 %", "10", "10", "Calculado") in celdas
    assert ("KPI-05", "EST-02", "90,0 %", "9", "10", "Calculado") in celdas
    for codigo in ("EST-03", "EST-04", "EST-05"):
        assert ("KPI-05", codigo, "100,0 %", "7", "7", "Calculado") in celdas
    # EST-06 y EST-07 (4 sesiones) se ocultan y, por ellas, el total de KPI-05 (I1).
    for codigo in ("EST-06", "EST-07", "Total"):
        assert ("KPI-05", codigo, "—", "—", "—", OCULTO) in celdas
    assert ("KPI-05", "EST-08", "—", "—", "—", "Sin desafío") in celdas
    assert "48" not in [c[3] for c in celdas] and "98,0 %" not in [c[2] for c in celdas]

    csv_resp = clientes["encargado"].post(RUTA_CSV, data={"mes": mes})
    assert csv_resp.status_code == 200, csv_resp.text
    assert csv_resp.headers["content-type"] == "text/csv; charset=utf-8"
    disposicion = csv_resp.headers["content-disposition"]
    # 2026-11-22 12:00 UTC son las 09:00 en Chile.
    assert disposicion == 'attachment; filename="indicadores_2026-10_20261122-0900.csv"'
    assert csv_resp.headers["cache-control"] == "no-store"
    assert csv_resp.headers["x-content-type-options"] == "nosniff"
    assert csv_resp.content.startswith(b"\xef\xbb\xbf")
    filas = list(csv.reader(io.StringIO(csv_resp.content.decode("utf-8-sig")), delimiter=";"))
    assert filas[0][2] == "Mes"
    assert filas[1][:2] == ["KPI-01", "Todas"]  # sin la fila «Aviso»: mes cerrado
    assert ["KPI-05", "EST-06", mes, "", "", "", OCULTO] in filas
    assert ["KPI-05", "Total", mes, "", "", "", OCULTO] in filas
    assert ["KPI-05", "EST-03", mes, "7", "7", "100,0", "Calculado"] in filas
    # Pantalla y CSV dicen lo mismo, fila por fila.
    en_csv = {(f[0], f[1]): f[6] for f in filas[1:]}
    assert en_csv == {(c[0], c[1]): c[5] for c in celdas}

    id_encargado = entorno.encargado.id_usuario
    assert _filas_auditoria(entorno) == [
        (id_encargado, "consultar", "indicadores", mes, "exito"),
        (id_encargado, "exportar", "indicadores", mes, "exito"),
    ]


def test_desafio_publicado_despues_no_oculta_el_total_historico(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    datos = Datos(entorno.bd)
    anterior = datos.version((("EST-01", False), ("EST-02", True)))
    for _ in range(5):
        sesion = datos.sesion(anterior, REGISTRO_CP16)
        datos.visitas(sesion, ["EST-02"])
        datos.respuesta(sesion, "EST-02", correcta=True)
    datos.version((("EST-01", True), ("EST-02", True)))

    encargado = clientes["encargado"]
    respuesta = encargado.get(RUTA, params={"mes": MES})
    assert respuesta.status_code == 200, respuesta.text
    celdas = _celdas(respuesta.text)
    assert ("KPI-05", "EST-01", "—", "—", "—", "Sin desafío") in celdas
    assert ("KPI-05", "Total", "100,0 %", "5", "5", "Calculado") in celdas

    respuesta = encargado.post(RUTA_CSV, data={"mes": MES})
    assert respuesta.status_code == 200, respuesta.text
    filas = list(csv.reader(io.StringIO(respuesta.content.decode("utf-8-sig")), delimiter=";"))
    assert ["KPI-05", "EST-01", MES, "", "", "", "Sin desafío"] in filas
    assert ["KPI-05", "Total", MES, "5", "5", "100,0", "Calculado"] in filas


def test_desafio_disponible_en_una_version_del_mes_oculta_el_total(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    datos = Datos(entorno.bd)
    anterior = datos.version((("EST-01", False), ("EST-02", True)))
    for _ in range(5):
        sesion = datos.sesion(anterior, REGISTRO_CP16)
        datos.visitas(sesion, ["EST-02"])
        datos.respuesta(sesion, "EST-02", correcta=True)
    vigente = datos.version((("EST-01", True), ("EST-02", True)))
    sesion = datos.sesion(vigente, REGISTRO_CP16)
    datos.visitas(sesion, ["EST-01"])

    encargado = clientes["encargado"]
    respuesta = encargado.get(RUTA, params={"mes": MES})
    assert respuesta.status_code == 200, respuesta.text
    celdas = _celdas(respuesta.text)
    assert ("KPI-05", "EST-02", "100,0 %", "5", "5", "Calculado") in celdas
    for codigo in ("EST-01", "Total"):
        assert ("KPI-05", codigo, "—", "—", "—", OCULTO) in celdas

    respuesta = encargado.post(RUTA_CSV, data={"mes": MES})
    assert respuesta.status_code == 200, respuesta.text
    filas = list(csv.reader(io.StringIO(respuesta.content.decode("utf-8-sig")), delimiter=";"))
    assert ["KPI-05", "EST-02", MES, "5", "5", "100,0", "Calculado"] in filas
    for codigo in ("EST-01", "Total"):
        assert ["KPI-05", codigo, MES, "", "", "", OCULTO] in filas


def test_el_mes_en_curso_es_provisional(entorno: Entorno, clientes: dict[str, TestClient]) -> None:
    """Sin mes, el en curso segun el reloj fijo (2026-11): pantalla y CSV dicen «provisionales»."""
    html = clientes["encargado"].get(RUTA).text
    assert f"Mes {MES_EN_CURSO}" in html and "Resultados provisionales" in html
    respuesta = clientes["encargado"].post(RUTA_CSV)
    assert respuesta.headers["content-disposition"] == (
        'attachment; filename="indicadores_2026-11_20261122-0900.csv"'
    )
    filas = list(csv.reader(io.StringIO(respuesta.content.decode("utf-8-sig")), delimiter=";"))
    assert filas[1] == ["Aviso", "", MES_EN_CURSO, "", "", "", "Resultados provisionales"]
    assert [f[3] for f in _filas_auditoria(entorno)] == [MES_EN_CURSO, MES_EN_CURSO]


def test_filtro_por_estacion_y_su_auditoria(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    _cp16(TestClient(app), entorno.bd)
    mes = MES
    html = clientes["encargado"].get(RUTA, params={"mes": mes, "estacion": "EST-01"}).text
    celdas = _celdas(html)
    assert [(c[0], c[1]) for c in celdas] == [
        ("KPI-01", "Todas"),
        ("KPI-04", "EST-01"),
        ("KPI-05", "EST-01"),
        ("KPI-05", "Total"),
    ]
    # Filtrar por una estacion visible no destapa el total, oculto en la tabla completa.
    assert ("KPI-05", "EST-01", "100,0 %", "10", "10", "Calculado") in celdas
    assert ("KPI-05", "Total", "—", "—", "—", OCULTO) in celdas
    respuesta = clientes["encargado"].post(RUTA_CSV, data={"mes": mes, "estacion": "EST-01"})
    assert respuesta.status_code == 200
    assert [r[3] for r in _filas_auditoria(entorno)] == [f"{mes}:EST-01", f"{mes}:EST-01"]


def test_un_mes_sin_sesiones(entorno: Entorno, clientes: dict[str, TestClient]) -> None:
    html = clientes["encargado"].get(RUTA, params={"mes": "2026-01"}).text
    assert "Mes 2026-01" in html
    assert "Resultados provisionales" not in html
    assert ("KPI-01", "Todas", "—", "—", "—", "No calculable") in _celdas(html)
    assert all(f[-1] == "No calculable" for f in _celdas(html))
    assert _filas_auditoria(entorno)[-1][3] == "2026-01"


@pytest.mark.parametrize(
    "datos",
    [
        {"desde": "2026-10", "hasta": "2026-11"},
        {"mes": "2026-11", "hasta": "2026-11"},
        {"desde": "2026-10"},
        {"mes": "2026-10:2026-11"},
    ],
)
def test_un_rango_de_meses_se_rechaza_sin_auditar(
    entorno: Entorno, clientes: dict[str, TestClient], datos: dict[str, str]
) -> None:
    """Un mes por consulta (I2): con rangos, restar dos consultas revelaria un mes pequeno."""
    encargado = clientes["encargado"]
    for respuesta in (encargado.get(RUTA, params=datos), encargado.post(RUTA_CSV, data=datos)):
        assert respuesta.status_code == 422
        assert "text/csv" not in respuesta.headers["content-type"]
        assert "Sesiones incluidas" not in respuesta.text
    assert _filas_auditoria(entorno) == []


# ---------------------------------------------------------------------------
# Autorizacion y rechazos
# ---------------------------------------------------------------------------
def test_solo_el_encargado_consulta_y_exporta(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    mes = MES
    for actor in ("editor", "publicador", "administrador"):
        assert clientes[actor].get(RUTA).status_code == 403
        respuesta = clientes[actor].post(RUTA_CSV, data={"mes": mes})
        assert respuesta.status_code == 403
        assert "text/csv" not in respuesta.headers["content-type"]
    # GET negado: sin auditar. POST negado: «rechazado» con el periodo y el usuario de la sesion.
    assert _filas_auditoria(entorno) == [
        (getattr(entorno, actor).id_usuario, "exportar", "indicadores", mes, "rechazado")
        for actor in ("editor", "publicador", "administrador")
    ]
    assert clientes["encargado"].get(RUTA).status_code == 200


def test_el_rol_quitado_entre_el_permiso_y_la_transaccion_se_rechaza_y_audita(
    entorno: Entorno, clientes: dict[str, TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    """M5: la vista ve el rol encargado (has_permission, roles leidos al llegar la peticion), pero
    otro administrador se lo quita justo antes de que el servicio lo relea en su transaccion.

    El servicio niega (403) y la vista audita el POST como «rechazado»; no se entrega el CSV.
    """
    original = servicio_indicadores.tiene_rol

    def quitar_y_releer(bd: Session, id_actor: int, rol: str) -> bool:
        with fabrica_sesiones()() as otra:
            exigir_base_de_pruebas(otra)
            otra.execute(
                text("DELETE FROM usuario_rol WHERE id_usuario = :u AND rol = 'encargado'"),
                {"u": id_actor},
            )
            otra.commit()
        return original(bd, id_actor, rol)

    monkeypatch.setattr(servicio_indicadores, "tiene_rol", quitar_y_releer)
    respuesta = clientes["encargado"].post(RUTA_CSV, data={"mes": "2026-10"})
    assert respuesta.status_code == 403
    assert "text/csv" not in respuesta.headers["content-type"]
    assert "attachment" not in respuesta.headers.get("content-disposition", "")
    assert _filas_auditoria(entorno) == [
        (entorno.encargado.id_usuario, "exportar", "indicadores", "2026-10", "rechazado")
    ]
    # Ya sin el rol, la navegacion se niega antes de la vista y no se audita. (Sin
    # monkeypatch.undo(): tambien desharia el reloj fijo de reloj_falso.)
    monkeypatch.setattr(servicio_indicadores, "tiene_rol", original)
    assert clientes["encargado"].get(RUTA).status_code == 403
    assert len(_filas_auditoria(entorno)) == 1


def test_un_rechazo_con_periodo_invalido_se_audita_sin_lo_tecleado(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    respuesta = clientes["administrador"].post(RUTA_CSV, data={"mes": "=1+1", "estacion": "x"})
    assert respuesta.status_code == 403
    assert _filas_auditoria(entorno) == [
        (entorno.administrador.id_usuario, "exportar", "indicadores", "-", "rechazado")
    ]


def test_sin_sesion_sin_origin_o_con_datos_invalidos_no_se_audita(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    anonimo = TestClient(
        app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
    )
    assert anonimo.get(RUTA).status_code == 302
    assert anonimo.post(RUTA_CSV).status_code == 302
    sin_origin = clientes["administrador"].post(
        RUTA_CSV, data={"mes": "2026-10"}, headers={"Origin": "https://otro.ejemplo"}
    )
    assert sin_origin.status_code == 403 and "Solicitud rechazada" in sin_origin.text
    encargado = clientes["encargado"]
    for datos in ({"mes": "2026-13"}, {"mes": "2027-01"}):
        assert encargado.get(RUTA, params=datos).status_code == 422
        assert encargado.post(RUTA_CSV, data=datos).status_code == 422
    invalido = encargado.get(RUTA, params={"mes": "２０２６-11"})
    assert invalido.status_code == 422 and MENSAJE_FORMATO_MES in invalido.text
    assert 'value="２０２６-11"' in invalido.text  # se conserva lo escrito (M8), escapado
    assert encargado.get(RUTA, params={"estacion": "EST-99"}).status_code == 422
    assert encargado.get(RUTA, params={"estacion": "EST-9"}).status_code == 422
    assert encargado.head(RUTA).status_code == 200  # HEAD no consulta
    assert _filas_auditoria(entorno) == []


def test_tras_un_422_el_formulario_conserva_lo_escrito(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    """M8: el mes y la estacion escritos vuelven al formulario, escapados y acotados."""
    encargado = clientes["encargado"]
    respuesta = encargado.get(RUTA, params={"mes": "2026-13", "estacion": "EST-03"})
    assert respuesta.status_code == 422
    assert 'name="mes" type="text"' in respuesta.text
    assert 'maxlength="7" pattern="[0-9]{4}-[0-9]{2}"' in respuesta.text
    assert 'inputmode="numeric"' not in respuesta.text
    assert 'value="2026-13"' in respuesta.text
    assert '<option value="EST-03" selected>EST-03</option>' in respuesta.text
    # Tambien en el POST del CSV (mes futuro) y con la estacion de la lista.
    respuesta = encargado.post(RUTA_CSV, data={"mes": "2027-01", "estacion": "EST-05"})
    assert respuesta.status_code == 422
    assert 'value="2027-01"' in respuesta.text
    assert '<option value="EST-05" selected>EST-05</option>' in respuesta.text
    # Escapado: una etiqueta escrita no llega como HTML.
    respuesta = encargado.get(RUTA, params={"mes": '"><script>alert(1)</script>'})
    assert respuesta.status_code == 422
    assert "<script>alert(1)" not in respuesta.text
    assert 'value="&#34;&gt;&lt;script&gt;alert(1)&lt;/' in respuesta.text
    # Acotado a 20 caracteres imprimibles; una estacion sin la forma EST-NN no se conserva.
    respuesta = encargado.get(RUTA, params={"mes": "x" * 500 + "\t", "estacion": "<b>EST-03"})
    assert respuesta.status_code == 422
    assert f'value="{"x" * 20}"' in respuesta.text and "x" * 21 not in respuesta.text
    assert "<b>EST-03" not in respuesta.text and "&lt;b&gt;" not in respuesta.text
    assert _filas_auditoria(entorno) == []


def test_con_contrasena_temporal_solo_puede_cambiarla(entorno: Entorno) -> None:
    usuario = crear_usuario(entorno.bd, "temporal@ejemplo.cl", ("encargado",), debe_cambiar=True)
    cliente = TestClient(
        app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
    )
    ingresar(cliente, usuario.correo)
    for respuesta in (cliente.get(RUTA), cliente.post(RUTA_CSV)):
        assert respuesta.status_code == 303
        assert respuesta.headers["location"].endswith("/admin/mi-contrasena")
    assert _filas_auditoria(entorno) == []


def test_el_menu_y_la_pagina_de_roles(entorno: Entorno, clientes: dict[str, TestClient]) -> None:
    for actor in ACTORES:
        # El encargado llega a la Vista general (su portada); los demas, al Inicio.
        html = clientes[actor].get("/admin/", follow_redirects=True).text
        enlace = f'<a href="{ORIGEN_PANEL}{RUTA}"' in html and ">Indicadores</a>" in html
        assert enlace == (actor == "encargado"), actor
        assert "próximas partes" not in html
    roles = clientes["administrador"].get("/admin/roles").text
    assert (
        "Indicadores: consultar los indicadores agregados por mes y estación, exportarlos a CSV"
        in roles
    )


# ---------------------------------------------------------------------------
# Falla cerrado, tiempo maximo y sin fugas
# ---------------------------------------------------------------------------
def test_si_la_auditoria_falla_no_se_muestra_ni_se_exporta_nada(
    entorno: Entorno, clientes: dict[str, TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    _cp16(TestClient(app), entorno.bd)

    def falla(*_args: object, **_kw: object) -> None:
        raise RuntimeError("auditoria no disponible")

    monkeypatch.setattr(modulo_auditoria, "registrar", falla)
    pagina = clientes["encargado"].get(RUTA)
    assert pagina.status_code == 500
    assert "KPI-0" not in pagina.text and "Sesiones incluidas" not in pagina.text
    archivo = clientes["encargado"].post(RUTA_CSV)
    assert archivo.status_code == 500
    assert "text/csv" not in archivo.headers["content-type"]
    assert "attachment" not in archivo.headers.get("content-disposition", "")
    monkeypatch.undo()
    assert _filas_auditoria(entorno) == []


def test_una_consulta_lenta_responde_503_sin_auditar(
    entorno: Entorno, clientes: dict[str, TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    def lenta(bd: object, _p: object) -> None:
        bd.execute(text("SELECT pg_sleep(2)"))  # type: ignore[attr-defined]

    monkeypatch.setattr(servicio_indicadores, "TIEMPO_MAXIMO", "100ms")
    monkeypatch.setattr(servicio_indicadores, "calcular", lenta)
    respuesta = clientes["encargado"].get(RUTA)
    assert respuesta.status_code == 503 and MENSAJE_TIEMPO in respuesta.text
    assert _filas_auditoria(entorno) == []


def test_ni_la_auditoria_ni_los_registros_llevan_resultados(
    entorno: Entorno, clientes: dict[str, TestClient], caplog: pytest.LogCaptureFixture
) -> None:
    _cp16(TestClient(app), entorno.bd)
    mes = MES
    with caplog.at_level(logging.DEBUG):
        clientes["encargado"].get(RUTA, params={"mes": mes, "estacion": "EST-02"})
        clientes["encargado"].post(RUTA_CSV, data={"mes": mes})
    # Solo el periodo y la estacion: ningun conteo ni porcentaje.
    assert [f[3] for f in _filas_auditoria(entorno)] == [f"{mes}:EST-02", mes]
    for registro in caplog.records:
        if registro.name.startswith("pasaporte"):
            mensaje = registro.getMessage()
            assert "KPI" not in mensaje and "%" not in mensaje and "98" not in mensaje, mensaje
