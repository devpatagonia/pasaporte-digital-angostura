"""Horas del panel en hora de Chile.

La base guarda las fechas en UTC (timestamptz) y no cambia: solo la vista las convierte a
America/Santiago, con su horario de verano (UTC-3) y de invierno (UTC-4) segun la fecha de cada
registro. Los datos de zonas vienen del paquete tzdata del sistema de la imagen (Debian), que
zoneinfo lee de /usr/share/zoneinfo; pruebas/test_panel_hora_chile.py comprueba que esten.

Tambien registra los filtros de concordancia de numero de app/redaccion.py.
"""

from collections.abc import MutableMapping
from datetime import UTC, datetime
from typing import Any
from zoneinfo import ZoneInfo

from app.redaccion import frase_estaciones, segun_numero

ZONA_CHILE = ZoneInfo("America/Santiago")
FORMATO_SEGUNDOS = "%Y-%m-%d %H:%M:%S"
FORMATO_MINUTOS = "%Y-%m-%d %H:%M"


def a_chile(momento: datetime) -> datetime:
    # Una fecha sin zona solo podria venir de UTC (la base usa timestamptz).
    if momento.tzinfo is None:
        momento = momento.replace(tzinfo=UTC)
    return momento.astimezone(ZONA_CHILE)


def hora_chile(momento: datetime | None, formato: str = FORMATO_SEGUNDOS) -> str:
    """Filtro de plantilla: «2026-01-15 12:00:00» (hora de Chile)."""
    if momento is None:
        return ""
    return a_chile(momento).strftime(formato)


def desfase_chile(momento: datetime | None) -> str:
    """Filtro de plantilla: «UTC-3» en verano y «UTC-4» en invierno.

    Distingue las dos horas repetidas del dia en que termina el horario de verano.
    """
    if momento is None:
        return ""
    desfase = a_chile(momento).utcoffset()
    segundos = int(desfase.total_seconds()) if desfase is not None else 0
    horas, resto = divmod(abs(segundos), 3600)
    signo = "-" if segundos < 0 else "+"
    return f"UTC{signo}{horas}" + (f":{resto // 60:02d}" if resto else "")


def registrar_filtros(filtros: MutableMapping[str, Any]) -> None:
    filtros["hora_chile"] = hora_chile
    filtros["desfase_chile"] = desfase_chile
    # Concordancia de numero en los avisos que listan codigos (los mismos textos que el servidor).
    filtros["frase_estaciones"] = frase_estaciones
    filtros["segun_numero"] = segun_numero
