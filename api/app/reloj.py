"""Hora del servidor (UTC, con zona). Las pruebas la reemplazan para simular el paso del tiempo.

Se usa siempre como `reloj.ahora()` (atributo del modulo), asi un monkeypatch de la prueba alcanza
al bloqueo por intentos, a las sesiones del panel y a la purga de la auditoria.
"""

from datetime import UTC, datetime


def ahora() -> datetime:
    return datetime.now(UTC)
