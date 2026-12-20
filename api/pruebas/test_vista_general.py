"""Vista general del panel (fase 1 de 09_panel.md): servicio app/servicio_vista_general.py.

Cubre cada cifra con datos sembrados en la base de pruebas (varias sesiones y versiones), RN01
(una estacion de otra version no cuenta), RN06 (una especie en dos estaciones cuenta una vez),
la supresion de 1 a 4 (sesiones, avatares y rechazos, y por tamano del grupo), la coherencia con
la pantalla de indicadores, el mes provisional, el mes sin datos (0, sin suprimir), la comparacion
con el mes anterior, la clasificacion de los motivos reales de rechazo, el permiso y la auditoria.
"""

import json
import secrets
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.cargar_contenido import cargar_archivo
from app.config import obtener_configuracion
from app.servicio_indicadores import (
    CALCULADO,
    NO_CALCULABLE,
    OCULTO,
    ErrorIndicadores,
    Mes,
    Periodo,
    leer_periodo,
    preparar_transaccion,
)
from app.servicio_vista_general import (
    ENTIDAD,
    MOTIVOS_RECHAZO,
    Cifra,
    CrudoVista,
    Grupo,
    Tasa,
    VistaGeneral,
    calcular_vista,
    cifra,
    consultar_vista_general,
    mes_anterior,
    periodo_anterior,
    tasa,
)
from pruebas.conftest import SesionPrueba
from pruebas.guardia_base import exigir_base_de_pruebas
from pruebas.indicadores_ayuda import CODIGOS_8, ESTACIONES_8, Datos, en_chile, periodo, vaciar
from pruebas.panel_ayuda import crear_usuario

NOV = Mes(2026, 11)
OCT = Mes(2026, 10)
DIA_NOV = en_chile(2026, 11, 10)
DIA_OCT = en_chile(2026, 10, 10)
CERO = Cifra(CALCULADO, 0)
CODIGOS_MOTIVO = tuple(c for c, _ in MOTIVOS_RECHAZO)
# Cinco especies; ESP-02 se ve en dos estaciones (RN06: cuenta una vez por sesion).
ESPECIES = {
    "EST-01": ("ESP-01", "ESP-02"),
    "EST-02": ("ESP-02",),
    "EST-03": ("ESP-03",),
    "EST-04": ("ESP-04",),
    "EST-05": ("ESP-05",),
}


def _vaciar_avatares(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(text("DELETE FROM avatar"))
    bd.commit()


class DatosVista(Datos):
    def avatar(self, creado_en: datetime, respaldo: bool = False) -> None:
        self._ejecutar(
            "INSERT INTO avatar (id_avatar, apodo, icono, codigo_sha256, creado_en, respaldo, "
            "version_contenido, actualizado_en, version_respaldo) VALUES (:i, 'Huala 1234', "
            "'huala', :h, :c, CAST(:r AS jsonb), :vc, :a, :vr)",
            i=str(uuid.uuid4()),
            h=secrets.token_hex(32),
            c=creado_en,
            r=json.dumps({"visitas": []}) if respaldo else None,
            vc=3 if respaldo else None,
            a=creado_en if respaldo else None,
            vr=1 if respaldo else 0,
        )
        self.bd.commit()

    def rechazado(self, uuid_sesion: str, motivo: str, recibido_en: datetime) -> None:
        """Evento rechazado con su motivo y su hora de llegada al servidor."""
        self._ejecutar(
            "INSERT INTO evento_sincronizacion (uuid_evento, uuid_sesion, tipo, carga, "
            "ocurrido_en, recibido_en, estado, motivo_rechazo) VALUES (:e, :s, 'visita_estacion', "
            "CAST(:c AS jsonb), :r, :r, 'rechazado', :m)",
            e=str(uuid.uuid4()),
            s=uuid_sesion,
            c=json.dumps({"tipo": "visita_estacion", "codigo_estacion": "EST-01", "metodo": "qr"}),
            r=recibido_en,
            m=motivo,
        )
        self.bd.commit()

    def borrador(self, numero: int) -> None:
        self._ejecutar(
            "INSERT INTO version_recorrido (numero, estado, origen) "
            "VALUES (:n, 'borrador', 'archivo')",
            n=numero,
        )
        self.bd.commit()

    def sesiones_completas(self, id_version: int, n: int, creada_en: datetime) -> list[str]:
        """n sesiones que visitan las ocho estaciones y aciertan los siete desafios en primer
        intento (asi ninguna fila de KPI-05 queda con menos de 5 sesiones y su total se ve)."""
        uuids = []
        for _ in range(n):
            s = self.sesion(id_version, creada_en)
            self.visitas(s, CODIGOS_8)
            for codigo in CODIGOS_8[:7]:
                self.respuesta(s, codigo, correcta=True)
            uuids.append(s)
        return uuids


@pytest.fixture
def datos(bd: Session) -> Iterator[DatosVista]:
    vaciar(bd)
    _vaciar_avatares(bd)
    yield DatosVista(bd)
    vaciar(bd)
    _vaciar_avatares(bd)


@pytest.fixture
def encargado(datos: DatosVista) -> int:
    return crear_usuario(datos.bd, "encargado@ejemplo.cl", ("encargado",)).id_usuario


def _vista(datos: DatosVista, encargado: int, p: Periodo) -> VistaGeneral:
    datos.bd.rollback()
    return consultar_vista_general(datos.bd, encargado, p)


def _crudo(bd: Session, p: Periodo) -> CrudoVista:
    bd.rollback()
    try:
        preparar_transaccion(bd)
        return calcular_vista(bd, p)
    finally:
        bd.rollback()


def _c(valor: int) -> Cifra:
    return Cifra(CALCULADO, valor)


OCULTA = Cifra(OCULTO)


# ---------------------------------------------------------------------------
# Funciones puras
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("valor", "sesiones", "esperado"),
    [
        (0, None, _c(0)),
        (1, None, OCULTA),
        (4, None, OCULTA),
        (5, None, _c(5)),
        (40, 4, OCULTA),  # muchas filas de 4 sesiones: grupo pequeno
        (40, 5, _c(40)),
        (0, 0, _c(0)),
    ],
)
def test_cifra_suprime_de_1_a_4_por_valor_o_por_grupo(
    valor: int, sesiones: int | None, esperado: Cifra
) -> None:
    assert cifra(valor, sesiones) == esperado


def test_cifra_y_tasa_textos() -> None:
    assert _c(12).texto == "12" and OCULTA.texto == "menos de 5" and _c(0).texto == "0"
    assert tasa(_c(5), _c(6)) == Tasa(CALCULADO, 5, 6, Decimal("83.3"))
    assert tasa(_c(5), _c(6)).texto == "83,3 %"
    assert tasa(_c(0), _c(0)) == Tasa(NO_CALCULABLE)
    assert tasa(_c(0), _c(0)).texto == "No calculable"
    assert tasa(OCULTA, _c(9)) == Tasa(OCULTO)
    assert tasa(_c(9), OCULTA).texto == "menos de 5"


def test_mes_anterior_cruza_el_anio() -> None:
    assert mes_anterior(Mes(2027, 1)) == Mes(2026, 12)
    assert mes_anterior(NOV) == OCT
    actual = Periodo(NOV, provisional=True)
    assert periodo_anterior(actual) == Periodo(OCT, provisional=False)


# ---------------------------------------------------------------------------
# Con la base de pruebas
# ---------------------------------------------------------------------------
def test_mes_sin_datos_da_ceros_sin_suprimir(datos: DatosVista, encargado: int) -> None:
    v = _vista(datos, encargado, periodo(NOV))
    a = v.actividad
    assert (a.sesiones, a.pasaportes_completados, a.sellos, a.desafios_respondidos) == (CERO,) * 4
    assert a.tasa_completados == Tasa(NO_CALCULABLE)
    assert a.acierto_primer_intento == Tasa(NO_CALCULABLE)
    assert v.especies_descubiertas == v.especies_distintas == CERO
    assert v.insignias_otorgadas == v.sesiones_con_insignia == CERO
    assert v.avatares_creados == v.avatares_con_respaldo == CERO
    assert [r.codigo for r in v.rechazos] == list(CODIGOS_MOTIVO)
    assert all(r.eventos == CERO for r in v.rechazos) and v.rechazos_total == CERO
    assert not v.hay_rechazos and not v.hay_borrador
    assert v.numero_borrador is None and v.numero_publicada is None
    assert v.anterior.sesiones == CERO and v.anterior.periodo.mes == OCT


def test_cada_cifra_del_mes(datos: DatosVista, encargado: int) -> None:
    # Version B primero (queda retirada): su EST-01 y su especie ESP-09 no cuentan (RN01).
    otra = datos.version(especies={"EST-01": ("ESP-09",)})
    v_a = datos.version(insignias=("INS-01", "INS-02"), especies=ESPECIES)
    completas = datos.sesiones_completas(v_a, 5, DIA_NOV)
    parcial = datos.sesion(v_a, DIA_NOV)
    datos.visitas(parcial, ("EST-01", "EST-02"))
    datos.respuesta(parcial, "EST-01", correcta=False)
    datos.respuesta(parcial, "EST-01", correcta=True, primer=False)  # reintento: no cuenta
    datos.visita(completas[0], "EST-01", id_version=otra)  # salta RN01 a proposito
    for s in completas:
        datos.insignia(s, "INS-01")
        datos.insignia(s, "INS-02")
    # Sesion de octubre: no es de noviembre.
    datos.sesiones_completas(v_a, 1, DIA_OCT)
    # Avatares: 6 en noviembre (5 con respaldo) y 1 en octubre.
    for i in range(6):
        datos.avatar(DIA_NOV, respaldo=i < 5)
    datos.avatar(DIA_OCT, respaldo=True)
    # Rechazos recibidos en noviembre: 5 RN02 de 5 sesiones distintas; uno en octubre.
    for s in completas:
        datos.rechazado(s, "La estación EST-01 ya fue visitada en esta sesión (RN02).", DIA_NOV)
    datos.rechazado(parcial, "La estación EST-01 ya fue visitada en esta sesión (RN02).", DIA_OCT)
    datos.borrador(999)

    v = _vista(datos, encargado, periodo(NOV))
    a = v.actividad
    assert a.sesiones == _c(6)
    assert a.pasaportes_completados == _c(5)
    assert a.tasa_completados == Tasa(CALCULADO, 5, 6, Decimal("83.3"))
    assert a.sellos == _c(5 * 8 + 2)
    assert a.desafios_respondidos == _c(5 * 7 + 1)
    assert a.acierto_primer_intento == Tasa(CALCULADO, 35, 36, Decimal("97.2"))
    # 5 sesiones x 5 especies + la parcial con ESP-01 y ESP-02 (ESP-02 una sola vez).
    assert v.especies_descubiertas == _c(27)
    assert v.especies_distintas == _c(5)
    assert v.insignias_otorgadas == _c(10)
    assert v.sesiones_con_insignia == _c(5)
    assert v.avatares_creados == _c(6) and v.avatares_con_respaldo == _c(5)
    rechazos = {r.codigo: r.eventos for r in v.rechazos}
    assert rechazos["visita_repetida"] == _c(5)
    assert all(rechazos[c] == CERO for c in CODIGOS_MOTIVO if c != "visita_repetida")
    assert v.rechazos_total == _c(5) and v.hay_rechazos
    assert v.numero_borrador == 999 and v.hay_borrador
    assert v.numero_publicada is not None and v.numero_publicada != 999
    # Octubre: 1 sesion, suprimida por separado.
    assert v.anterior.sesiones == OCULTA and v.anterior.sellos == OCULTA
    # Nada de identificadores de sesion en el resultado.
    todo = repr(v)
    assert not any(s in todo for s in [*completas, parcial])


def test_sesiones_de_1_a_4_ocultan_todo_lo_derivado(datos: DatosVista, encargado: int) -> None:
    v_a = datos.version(insignias=("INS-01",), especies=ESPECIES)
    for s in datos.sesiones_completas(v_a, 3, DIA_NOV):
        datos.insignia(s, "INS-01")
    v = _vista(datos, encargado, periodo(NOV))
    a = v.actividad
    assert a.sesiones == OCULTA
    assert (a.pasaportes_completados, a.sellos, a.desafios_respondidos) == (OCULTA,) * 3
    assert a.tasa_completados == a.acierto_primer_intento == Tasa(OCULTO)
    assert v.especies_descubiertas == v.especies_distintas == OCULTA
    assert v.insignias_otorgadas == v.sesiones_con_insignia == OCULTA
    # Lo que no deriva de sesiones no se oculta por eso.
    assert v.avatares_creados == CERO and v.rechazos_total == CERO


def test_cifras_pequenas_con_mes_grande(datos: DatosVista, encargado: int) -> None:
    """Con 11 sesiones: 3 pasaportes completos (valor de 1 a 4) y respuestas de solo 2 sesiones
    (grupo pequeno): ocultos, y sus tasas tambien."""
    v_a = datos.version()
    datos.sesiones_completas(v_a, 2, DIA_NOV)  # 2 completas con respuesta
    for _ in range(8):
        s = datos.sesion(v_a, DIA_NOV)
        datos.visitas(s, ("EST-01",))
    una = datos.sesion(v_a, DIA_NOV)
    datos.visitas(una, CODIGOS_8)  # tercera completa, sin respuesta
    v = _vista(datos, encargado, periodo(NOV))
    a = v.actividad
    assert a.sesiones == _c(11)
    assert a.pasaportes_completados == OCULTA and a.tasa_completados == Tasa(OCULTO)
    assert a.sellos == _c(3 * 8 + 8)
    assert a.desafios_respondidos == OCULTA and a.acierto_primer_intento == Tasa(OCULTO)


def test_avatares_de_1_a_4_se_ocultan(datos: DatosVista, encargado: int) -> None:
    for i in range(3):
        datos.avatar(DIA_NOV, respaldo=i == 0)
    v = _vista(datos, encargado, periodo(NOV))
    assert v.avatares_creados == OCULTA and v.avatares_con_respaldo == OCULTA
    for _ in range(4):
        datos.avatar(DIA_NOV)
    v = _vista(datos, encargado, periodo(NOV))
    assert v.avatares_creados == _c(7) and v.avatares_con_respaldo == OCULTA  # 1 con respaldo


def test_rechazos_de_1_a_4_o_de_pocas_sesiones_se_ocultan(
    datos: DatosVista, encargado: int
) -> None:
    v_a = datos.version()
    sesiones = [datos.sesion(v_a, DIA_NOV) for _ in range(6)]
    for s in sesiones[:5]:
        datos.rechazado(s, "La estación EST-99 no existe en la versión 101.", DIA_NOV)
    for _ in range(6):  # 6 eventos de solo 2 sesiones: grupo pequeno
        datos.rechazado(sesiones[5], "La insignia INS-99 no existe en la versión 101.", DIA_NOV)
    datos.rechazado(
        sesiones[5],
        "Ya hay un primer intento para el desafío de la estación EST-01 en esta sesión (RN05).",
        DIA_NOV,
    )
    v = _vista(datos, encargado, periodo(NOV))
    r = {x.codigo: x.eventos for x in v.rechazos}
    assert r["estacion_inexistente"] == _c(5)
    assert r["insignia_inexistente"] == OCULTA
    assert r["primer_intento_repetido"] == OCULTA
    # El total se oculta: restarle los motivos visibles destaparia los ocultos.
    assert v.rechazos_total == OCULTA and v.hay_rechazos


def test_coherencia_con_los_indicadores(datos: DatosVista, encargado: int) -> None:
    """EST-09 solo existe en la version B, con 2 sesiones: los indicadores ocultan su fila de
    KPI-04, KPI-01 y el total de KPI-05; la vista general oculta lo que se podria restar."""
    v_b = datos.version(estaciones=(*ESTACIONES_8, ("EST-09", True)), insignias=("INS-01",))
    for _ in range(2):
        s = datos.sesion(v_b, DIA_NOV)
        datos.visitas(s, ("EST-09",))
        datos.respuesta(s, "EST-09", correcta=True)
        datos.insignia(s, "INS-01")
    v_a = datos.version(insignias=("INS-01",))
    for s in datos.sesiones_completas(v_a, 6, DIA_NOV):
        datos.insignia(s, "INS-01")
    v = _vista(datos, encargado, periodo(NOV))
    a = v.actividad
    assert a.sesiones == _c(8)  # el total de sesiones se muestra
    assert a.pasaportes_completados == OCULTA and a.sellos == OCULTA
    assert a.desafios_respondidos == OCULTA and a.acierto_primer_intento == Tasa(OCULTO)
    # INS-01 tiene 8 sesiones con ella disponible, pero KPI-01 oculto oculta el tablero.
    assert v.insignias_otorgadas == OCULTA and v.sesiones_con_insignia == OCULTA


def test_mes_provisional_y_comparacion_con_el_anterior(datos: DatosVista, encargado: int) -> None:
    v_a = datos.version()
    datos.sesiones_completas(v_a, 5, en_chile(2026, 10, 31, 23, 30))  # octubre en Chile
    datos.sesiones_completas(v_a, 6, en_chile(2026, 11, 1, 0, 30))  # noviembre en Chile
    actual = leer_periodo(None, datetime(2026, 11, 25, 12, 0, tzinfo=UTC))
    assert actual == Periodo(NOV, provisional=True)
    v = _vista(datos, encargado, actual)
    assert v.periodo.provisional and not v.anterior.periodo.provisional
    assert v.actividad.sesiones == _c(6) and v.actividad.sellos == _c(48)
    ant = v.anterior
    assert ant.periodo.mes == OCT
    assert ant.sesiones == _c(5) and ant.pasaportes_completados == _c(5)
    assert ant.tasa_completados == Tasa(CALCULADO, 5, 5, Decimal("100.0"))
    assert ant.sellos == _c(40) and ant.desafios_respondidos == _c(35)
    assert ant.acierto_primer_intento == Tasa(CALCULADO, 35, 35, Decimal("100.0"))


def test_motivos_reales_de_rechazo_se_clasifican(bd: Session, cliente: TestClient) -> None:
    """Cada texto de app/servicio_eventos.py cae en su codigo fijo (ninguno en «otro»)."""
    vaciar(bd)
    try:
        numero = cargar_archivo(bd, Path(obtener_configuracion().ruta_contenido)).numero
        s = SesionPrueba(cliente, numero)
        r = s.enviar(
            [
                s.visita("EST-01"),
                s.visita("EST-01"),  # visita_repetida
                s.respuesta("EST-01", 1, primer=True),
                s.respuesta("EST-01", 2, primer=True),  # primer_intento_repetido
                s.insignia("INS-01"),
                s.insignia("INS-01"),  # insignia_repetida
                s.visita("EST-99"),  # estacion_inexistente
                s.respuesta("EST-08", 1, primer=True),  # sin_desafio
                s.respuesta("EST-02", 9, primer=True),  # opcion_inexistente
                s.insignia("INS-99"),  # insignia_inexistente
            ]
        )
        assert r.status_code == 200 and len(r.json()["rechazados"]) == 7, r.text
        bd.rollback()
        ahora = bd.execute(text("SELECT now()")).scalar_one()
        crudo = _crudo(bd, Periodo(Mes.de(ahora), provisional=True))
        esperado = {c: Grupo(1, 1) for c in CODIGOS_MOTIVO if c != "otro"}
        assert crudo.rechazos == esperado
    finally:
        vaciar(bd)


def test_sin_rol_encargado_da_403_sin_auditar(datos: DatosVista) -> None:
    editor = crear_usuario(datos.bd, "editor@ejemplo.cl", ("editor",)).id_usuario
    datos.bd.rollback()
    with pytest.raises(ErrorIndicadores) as error:
        consultar_vista_general(datos.bd, editor, periodo(NOV))
    assert error.value.codigo == 403
    datos.bd.rollback()
    assert datos.bd.execute(text("SELECT count(*) FROM registro_auditoria")).scalar_one() == 0


def test_audita_solo_el_mes(datos: DatosVista, encargado: int) -> None:
    _vista(datos, encargado, periodo(NOV))
    datos.bd.rollback()
    filas = datos.bd.execute(
        text("SELECT id_usuario, accion, entidad, id_entidad, resultado FROM registro_auditoria")
    ).all()
    assert [tuple(f) for f in filas] == [(encargado, "consultar", ENTIDAD, "2026-11", "exito")]


def test_exportar_audita_exportar_y_otra_accion_se_rechaza(
    datos: DatosVista, encargado: int
) -> None:
    vista = consultar_vista_general(datos.bd, encargado, periodo(NOV), accion="exportar")
    assert vista.periodo.texto() == "2026-11"
    datos.bd.rollback()
    filas = datos.bd.execute(
        text("SELECT accion, entidad, id_entidad FROM registro_auditoria")
    ).all()
    assert [tuple(f) for f in filas] == [("exportar", ENTIDAD, "2026-11")]
    with pytest.raises(ValueError):
        consultar_vista_general(datos.bd, encargado, periodo(NOV), accion="borrar")
    datos.bd.rollback()
    assert datos.bd.execute(text("SELECT COUNT(*) FROM registro_auditoria")).scalar_one() == 1


def test_no_abre_dentro_de_una_transaccion_ajena(datos: DatosVista, encargado: int) -> None:
    datos.bd.rollback()
    datos.bd.execute(text("SELECT 1"))
    with pytest.raises(RuntimeError):
        consultar_vista_general(datos.bd, encargado, periodo(NOV))
    datos.bd.rollback()
