"""Ingreso al panel con bloqueo por intentos (HU15, CU-13, CP-13).

Reglas (decisiones del guia, P7):
- Cinco fallos seguidos -> bloqueado_hasta = ahora + 15 minutos. Un ingreso correcto deja el
  contador en 0. Durante el bloqueo, cada intento se audita con resultado «bloqueado» y NO extiende
  el plazo; la contrasena real ni se verifica. Al vencer, el contador vuelve a 0 (el siguiente
  fallo cuenta como 1).
- El mensaje es siempre el mismo («Correo o contrasena incorrectos.»): correo inexistente,
  contrasena mala, cuenta bloqueada o desactivada. Sin cuenta (o bloqueada) se verifica contra un
  hash ficticio del mismo costo, para que el tiempo no revele nada.
- Auditoria «acceder» con resultado exito, fallo, bloqueado o rechazado (contrasena correcta de una
  cuenta desactivada), con id_usuario si la cuenta existe y nulo si no. Nunca se guarda el correo
  tecleado, la contrasena, la IP ni el agente de usuario.
- Con un ingreso correcto, si los parametros de Argon2 cambiaron, se rehace el hash.
- La fila del usuario se toma con FOR UPDATE: dos intentos simultaneos se cuentan los dos.

Todo es sincrono (Argon2id y la base): la ruta lo corre en un hilo (anyio.to_thread).
"""

import hashlib
from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import auditoria, contrasenas, reloj
from app.modelos import UsuarioAdmin
from app.servicio_usuarios import correo_valido, normalizar_correo

MAXIMO_FALLOS = 5
DURACION_BLOQUEO = timedelta(minutes=15)
MENSAJE_GENERICO = "Correo o contraseña incorrectos."


@dataclass(frozen=True)
class Acceso:
    id_usuario: int
    # Huella del hash vigente: si la contrasena cambia (en el panel o con el comando), las sesiones
    # abiertas con la huella anterior dejan de valer.
    huella: str


def huella(hash_contrasena: str) -> str:
    return hashlib.sha256(hash_contrasena.encode("utf-8")).hexdigest()


def _auditar(bd: Session, usuario: UsuarioAdmin | None, resultado: str) -> None:
    auditoria.registrar(
        bd,
        accion="acceder",
        entidad="usuario_admin",
        id_entidad=usuario.id_usuario if usuario else auditoria.SIN_ENTIDAD,
        id_usuario=usuario.id_usuario if usuario else None,
        resultado=resultado,
    )


def acceder(bd: Session, correo_tecleado: object, contrasena_tecleada: object) -> Acceso | None:
    """Devuelve el acceso si las credenciales son correctas; None en cualquier otro caso."""
    correo = normalizar_correo(correo_tecleado if isinstance(correo_tecleado, str) else "")
    contrasena = contrasena_tecleada if isinstance(contrasena_tecleada, str) else ""
    # Ninguna contrasena valida supera el maximo: no se gasta mas en una entrada enorme.
    contrasena = contrasena[: contrasenas.MAXIMO + 1]
    ahora = reloj.ahora()
    try:
        usuario = None
        if correo_valido(correo):
            usuario = bd.scalar(
                select(UsuarioAdmin).where(UsuarioAdmin.correo == correo).with_for_update()
            )
        if usuario is None:
            contrasenas.verificar(contrasenas.hash_ficticio(), contrasena)
            _auditar(bd, None, "fallo")
            bd.commit()
            return None

        if usuario.bloqueado_hasta is not None:
            if usuario.bloqueado_hasta > ahora:
                contrasenas.verificar(contrasenas.hash_ficticio(), contrasena)
                _auditar(bd, usuario, "bloqueado")
                bd.commit()
                return None
            # Bloqueo vencido: se parte de cero.
            usuario.bloqueado_hasta = None
            usuario.intentos_fallidos = 0

        if not contrasenas.verificar(usuario.hash_contrasena, contrasena):
            usuario.intentos_fallidos = (usuario.intentos_fallidos or 0) + 1
            if usuario.intentos_fallidos >= MAXIMO_FALLOS:
                usuario.bloqueado_hasta = ahora + DURACION_BLOQUEO
            _auditar(bd, usuario, "fallo")
            bd.commit()
            return None

        if not usuario.activo:
            _auditar(bd, usuario, "rechazado")
            bd.commit()
            return None

        usuario.intentos_fallidos = 0
        if contrasenas.necesita_rehash(usuario.hash_contrasena):
            usuario.hash_contrasena = contrasenas.hashear(contrasena)
        _auditar(bd, usuario, "exito")
        bd.commit()
        return Acceso(usuario.id_usuario, huella(usuario.hash_contrasena))
    except BaseException:
        bd.rollback()
        raise
