"""Conservacion de la auditoria: 90 dias (Informe 2, Anexo A). Purga al arrancar y diaria."""

import logging
from datetime import timedelta

import anyio
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import auditoria, reloj
from app.modelos import RegistroAuditoria
from app.principal import crear_app


def _fila(bd: Session, dias: float, id_entidad: str) -> None:
    bd.add(
        RegistroAuditoria(
            accion="acceder",
            entidad="usuario_admin",
            id_entidad=id_entidad,
            ocurrido_en=reloj.ahora() - timedelta(days=dias),
        )
    )
    bd.commit()


def _quedan(bd: Session) -> set[str]:
    bd.rollback()
    return set(bd.scalars(select(RegistroAuditoria.id_entidad)))


def test_purga_lo_de_mas_de_90_dias(administracion_vacia: Session) -> None:
    for dias, nombre in ((0, "hoy"), (89, "89"), (89.99, "89.99"), (90.01, "90.01"), (91, "91")):
        _fila(administracion_vacia, dias, nombre)
    assert auditoria.purgar(administracion_vacia) == 2
    assert _quedan(administracion_vacia) == {"hoy", "89", "89.99"}
    assert auditoria.purgar(administracion_vacia) == 0


def test_la_purga_corre_al_arrancar_la_api(
    administracion_vacia: Session, caplog: pytest.LogCaptureFixture
) -> None:
    _fila(administracion_vacia, 89, "89")
    _fila(administracion_vacia, 91, "91")
    with caplog.at_level(logging.INFO), TestClient(crear_app()) as cliente:
        assert cliente.get("/api/v1/salud").status_code == 200
    assert _quedan(administracion_vacia) == {"89"}
    assert "1 registro(s) de mas de 90 dias purgados" in caplog.text


def test_si_la_purga_falla_la_api_arranca_igual(
    administracion_vacia: Session, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    def falla() -> int:
        raise RuntimeError("conexion perdida a secreto@ejemplo.cl")

    monkeypatch.setattr(auditoria, "purgar_con_sesion", falla)
    with caplog.at_level(logging.INFO), TestClient(crear_app()) as cliente:
        assert cliente.get("/api/v1/salud").status_code == 200
    assert "No se pudo purgar la auditoria: RuntimeError" in caplog.text
    assert "secreto@ejemplo.cl" not in caplog.text


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.mark.anyio
async def test_la_purga_diaria_repite_y_no_se_detiene_si_falla(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    llamadas: list[int] = []

    def purga() -> int:
        llamadas.append(1)
        if len(llamadas) == 1:
            raise RuntimeError("falla una vez")
        return 0

    monkeypatch.setattr(auditoria, "purgar_con_sesion", purga)
    monkeypatch.setattr(auditoria, "INTERVALO_PURGA_SEGUNDOS", 0.01)
    with anyio.move_on_after(0.5):
        await auditoria.purga_diaria()
    assert len(llamadas) >= 3
