"""Intentos fallidos y bloqueo de una cuenta del panel (HU15, CU-13, CP-13).

Regla unica para el ingreso (app/panel/acceso.py) y para «Cambiar mi contrasena»
(app/servicio_usuarios.py): los fallos de las dos se suman en el mismo contador.

- Cinco fallos seguidos -> bloqueado_hasta = ahora + 15 minutos.
- Durante el bloqueo cada intento se rechaza (y se audita como «bloqueado») sin extender el plazo.
- Al vencer el bloqueo el contador vuelve a 0: el siguiente fallo cuenta como 1.
- Un acierto deja el contador en 0.

Quien llama toma la fila del usuario con FOR UPDATE, asi dos intentos simultaneos se cuentan los
dos, y guarda el cambio del contador en la misma transaccion que su auditoria.
"""

from datetime import datetime, timedelta

from app.modelos import UsuarioAdmin

MAXIMO_FALLOS = 5
DURACION_BLOQUEO = timedelta(minutes=15)


def bloqueo_vigente(usuario: UsuarioAdmin, ahora: datetime) -> bool:
    return usuario.bloqueado_hasta is not None and usuario.bloqueado_hasta > ahora


def reiniciar_si_vencio(usuario: UsuarioAdmin, ahora: datetime) -> None:
    """Un bloqueo vencido se borra y el contador parte de cero."""
    if usuario.bloqueado_hasta is not None and usuario.bloqueado_hasta <= ahora:
        usuario.bloqueado_hasta = None
        usuario.intentos_fallidos = 0


def registrar_fallo(usuario: UsuarioAdmin, ahora: datetime) -> bool:
    """Suma un fallo; True si con este fallo la cuenta quedo bloqueada."""
    usuario.intentos_fallidos = (usuario.intentos_fallidos or 0) + 1
    if usuario.intentos_fallidos >= MAXIMO_FALLOS:
        usuario.bloqueado_hasta = ahora + DURACION_BLOQUEO
        return True
    return False


def registrar_acierto(usuario: UsuarioAdmin) -> None:
    usuario.intentos_fallidos = 0
    usuario.bloqueado_hasta = None
