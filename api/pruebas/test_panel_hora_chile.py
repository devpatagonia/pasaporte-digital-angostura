"""Horas del panel en hora de Chile (America/Santiago), con horario de verano e invierno.

La base sigue guardando UTC; solo la vista convierte. Fechas de prueba: 15 de enero (verano,
UTC-3) y 15 de julio (invierno, UTC-4).
"""

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modelos import RegistroAuditoria
from app.panel.formato import desfase_chile, hora_chile
from pruebas.panel_ayuda import INICIO, crear_usuario, ingresar, usuario

VERANO_UTC = datetime(2026, 1, 15, 15, 0, 5, tzinfo=UTC)
INVIERNO_UTC = datetime(2026, 7, 15, 15, 0, 5, tzinfo=UTC)


def test_el_contenedor_tiene_los_datos_de_zonas_horarias() -> None:
    zona = ZoneInfo("America/Santiago")
    assert datetime(2026, 1, 15, 12, tzinfo=zona).utcoffset() == timedelta(hours=-3)
    assert datetime(2026, 7, 15, 12, tzinfo=zona).utcoffset() == timedelta(hours=-4)


@pytest.mark.parametrize(
    ("momento", "esperado", "desfase"),
    [
        (VERANO_UTC, "2026-01-15 12:00:05", "UTC-3"),
        (INVIERNO_UTC, "2026-07-15 11:00:05", "UTC-4"),
        # Cambia el dia: 02:30 UTC del 16 de julio son las 22:30 del 15 en Chile.
        (datetime(2026, 7, 16, 2, 30, tzinfo=UTC), "2026-07-15 22:30:00", "UTC-4"),
        # Una fecha sin zona solo puede venir de UTC.
        (datetime(2026, 1, 15, 15, 0, 5), "2026-01-15 12:00:05", "UTC-3"),
        # Con otra zona (por ejemplo la de la sesion de PostgreSQL) da lo mismo.
        (VERANO_UTC.astimezone(ZoneInfo("Europe/Madrid")), "2026-01-15 12:00:05", "UTC-3"),
    ],
)
def test_hora_chile_y_su_desfase(momento: datetime, esperado: str, desfase: str) -> None:
    assert hora_chile(momento) == esperado
    assert desfase_chile(momento) == desfase


def test_la_hora_repetida_al_terminar_el_verano_se_distingue_por_el_desfase() -> None:
    """Al volver al horario de invierno, una hora de Chile se repite: el desfase las separa."""
    zona = ZoneInfo("America/Santiago")
    # Busca en abril de 2026 el instante en que el desfase pasa de -3 a -4 (sin fijar la fecha
    # de la ley, que ha cambiado varias veces).
    momento = datetime(2026, 3, 25, tzinfo=UTC)
    while momento.astimezone(zona).utcoffset() == timedelta(hours=-3):
        momento += timedelta(minutes=30)
    antes, despues = momento - timedelta(minutes=30), momento + timedelta(minutes=30)
    assert hora_chile(antes) == hora_chile(despues)
    assert (desfase_chile(antes), desfase_chile(despues)) == ("UTC-3", "UTC-4")


def test_sin_fecha_no_muestra_nada() -> None:
    assert hora_chile(None) == "" and desfase_chile(None) == ""


def _registrar(bd: Session, ocurrido_en: datetime) -> int:
    fila = RegistroAuditoria(
        id_usuario=None,
        accion="acceder",
        entidad="usuario_admin",
        id_entidad="-",
        resultado="fallo",
        ocurrido_en=ocurrido_en,
    )
    bd.add(fila)
    bd.commit()
    return fila.id_registro


def test_la_auditoria_muestra_hora_de_chile_en_verano_y_en_invierno(
    panel: TestClient, administracion_vacia: Session
) -> None:
    u = crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    ingresar(panel, u.correo)
    id_verano = _registrar(administracion_vacia, VERANO_UTC)
    id_invierno = _registrar(administracion_vacia, INVIERNO_UTC)
    # La base sigue en UTC.
    administracion_vacia.rollback()
    guardado = administracion_vacia.scalar(
        select(RegistroAuditoria.ocurrido_en).where(RegistroAuditoria.id_registro == id_verano)
    )
    assert guardado is not None and guardado.astimezone(UTC) == VERANO_UTC

    lista = panel.get("/admin/auditoria/list")
    assert lista.status_code == 200
    assert "Hora de Chile." in lista.text
    assert "UTC" not in lista.text
    assert "<td>2026-01-15 12:00:05</td>" in lista.text
    assert "<td>2026-07-15 11:00:05</td>" in lista.text
    assert "15:00:05" not in lista.text

    for id_registro, texto in (
        (id_verano, "2026-01-15 12:00:05 (UTC-3)"),
        (id_invierno, "2026-07-15 11:00:05 (UTC-4)"),
    ):
        ficha = panel.get(f"/admin/auditoria/details/{id_registro}")
        assert ficha.status_code == 200
        assert f"<dt>Fecha y hora (hora de Chile)</dt><dd>{texto}</dd>" in ficha.text
        assert "15:00:05" not in ficha.text


def test_el_bloqueo_de_un_usuario_se_muestra_en_hora_de_chile(
    reloj_falso, panel: TestClient, administracion_vacia: Session
) -> None:
    admin = crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    ingresar(panel, admin.correo)
    otro = crear_usuario(administracion_vacia, "otro@ejemplo.cl")
    fila = usuario(administracion_vacia, otro.id_usuario)
    fila.intentos_fallidos = 5
    fila.bloqueado_hasta = INICIO + timedelta(minutes=15)  # 12:15 UTC del 22/11 (verano)
    administracion_vacia.commit()
    texto = "Bloqueado hasta 2026-11-22 09:15 (hora de Chile)"
    assert texto in panel.get(f"/admin/usuarios/details/{otro.id_usuario}").text
    assert texto in panel.get("/admin/usuarios/list").text
