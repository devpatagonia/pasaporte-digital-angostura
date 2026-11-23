"""Usuarios del panel: reglas comunes al panel /admin y al comando crear_administrador.

- El correo se normaliza (strip + minusculas) ANTES de validarlo; la base lo exige asi
  (ck_usuario_admin_correo_normalizado). Valido = formato simple (algo@dominio.ext), hasta 120
  caracteres y SOLO ASCII imprimible: sin tildes, NUL, controles ni surrogates. Se comprueba
  antes de cualquier consulta, asi que a la base nunca llega un valor que no pueda codificar.
- Un administrador nunca se quita su propio rol de administrador ni desactiva su propia cuenta,
  aunque exista otro administrador activo: esos cambios los hace otro administrador.
- Todo cambio que afecte a los administradores toma pg_advisory_xact_lock(CLAVE_ADMINISTRADORES):
  los cambios concurrentes se serializan y la regla «siempre queda al menos un administrador
  activo» (acciones sobre otros) se comprueba con los datos ya confirmados por el anterior.
- Un cambio negado por estas reglas se audita con resultado «rechazado».
- Cada cambio se audita en su misma transaccion (app/auditoria.py).
- Un error de integridad se traduce por el nombre de la restriccion a un mensaje en espanol, sin
  SQL ni valores (el texto de psycopg trae el DETAIL con el correo).
- Nunca se borra un usuario: se desactiva.
"""

import re
from collections.abc import Callable
from dataclasses import dataclass

from sqlalchemy import delete, exists, func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import auditoria, contrasenas, intentos, reloj
from app.modelos import ROLES, UsuarioAdmin, UsuarioRol

# Clave arbitraria para pg_advisory_xact_lock (la carga de contenido usa 50 001).
CLAVE_ADMINISTRADORES = 50_002
ROL_ADMINISTRADOR = "administrador"
LARGO_MAXIMO_CORREO = 120
_PATRON_CORREO = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

MENSAJE_CORREO_INVALIDO = (
    "Ingrese un correo válido (hasta 120 caracteres, sin tildes ni caracteres especiales)."
)
MENSAJE_CORREO_REPETIDO = "Ya existe un usuario con ese correo."
MENSAJE_ULTIMO_ADMINISTRADOR = "Debe quedar al menos un administrador activo."
MENSAJE_PROPIO_ROL = (
    "No puede quitarse su propio rol de administrador: debe hacerlo otro administrador."
)
MENSAJE_PROPIA_DESACTIVACION = (
    "No puede desactivar su propia cuenta: debe hacerlo otro administrador."
)


class ErrorUsuarios(Exception):
    """Regla de negocio incumplida. `mensaje` va en espanol y no repite datos tecleados."""

    def __init__(self, codigo: int, mensaje: str) -> None:
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje


@dataclass(frozen=True)
class Resultado:
    id_usuario: int


def normalizar_correo(correo: str | None) -> str:
    return (correo or "").strip().lower()


def _ascii_imprimible(texto: str) -> bool:
    # Del «!» (0x21) al «~» (0x7E): excluye el espacio, los controles (NUL incluido), las letras
    # con tilde y los surrogates.
    return all("!" <= caracter <= "~" for caracter in texto)


def correo_valido(correo: str) -> bool:
    return (
        0 < len(correo) <= LARGO_MAXIMO_CORREO
        and _ascii_imprimible(correo)
        and bool(_PATRON_CORREO.match(correo))
    )


def bloquear(bd: Session) -> None:
    bd.execute(text("SELECT pg_advisory_xact_lock(:clave)"), {"clave": CLAVE_ADMINISTRADORES})


def contar_administradores_activos(bd: Session) -> int:
    consulta = (
        select(func.count())
        .select_from(UsuarioAdmin)
        .join(UsuarioRol, UsuarioRol.id_usuario == UsuarioAdmin.id_usuario)
        .where(UsuarioRol.rol == ROL_ADMINISTRADOR, UsuarioAdmin.activo.is_(True))
    )
    return bd.scalar(consulta) or 0


def existe_correo(bd: Session, correo: str) -> bool:
    return bool(bd.scalar(select(exists().where(UsuarioAdmin.correo == correo))))


def es_administrador(bd: Session, id_usuario: int) -> bool:
    consulta = select(
        exists().where(UsuarioRol.id_usuario == id_usuario, UsuarioRol.rol == ROL_ADMINISTRADOR)
    )
    return bool(bd.scalar(consulta))


def traducir_integridad(error: IntegrityError) -> ErrorUsuarios:
    """Mensaje en espanol segun la restriccion violada; nunca el texto del error (trae valores)."""
    restriccion = getattr(getattr(error.orig, "diag", None), "constraint_name", None)
    if restriccion == "uq_usuario_admin_correo":
        return ErrorUsuarios(409, MENSAJE_CORREO_REPETIDO)
    if restriccion == "ck_usuario_admin_correo_normalizado":
        return ErrorUsuarios(422, MENSAJE_CORREO_INVALIDO)
    return ErrorUsuarios(409, "No se pudo guardar: los datos no cumplen las reglas de la base.")


# ---------------------------------------------------------------------------
# Herramienta del servidor: python -m app.crear_administrador (id_usuario nulo en la auditoria)
# ---------------------------------------------------------------------------
def crear_primer_administrador(bd: Session, correo: str, hash_contrasena: str) -> Resultado:
    """Crea el primer administrador si no hay ninguno activo; se asigna el rol a si mismo."""
    correo = normalizar_correo(correo)
    if not correo_valido(correo):
        raise ErrorUsuarios(422, MENSAJE_CORREO_INVALIDO)
    try:
        bloquear(bd)
        if contar_administradores_activos(bd) > 0:
            raise ErrorUsuarios(
                409,
                "Ya existe un administrador activo: cree las cuentas desde el panel o use "
                "--restablecer si olvidó la contraseña.",
            )
        if existe_correo(bd, correo):
            raise ErrorUsuarios(409, MENSAJE_CORREO_REPETIDO)
        usuario = UsuarioAdmin(
            correo=correo,
            hash_contrasena=hash_contrasena,
            activo=True,
            intentos_fallidos=0,
            debe_cambiar_contrasena=False,
        )
        bd.add(usuario)
        bd.flush()
        bd.add(
            UsuarioRol(
                id_usuario=usuario.id_usuario,
                rol=ROL_ADMINISTRADOR,
                asignado_por=usuario.id_usuario,
                asignado_en=reloj.ahora(),
            )
        )
        bd.flush()
        auditoria.registrar(
            bd, accion="crear", entidad="usuario_admin", id_entidad=usuario.id_usuario
        )
        auditoria.registrar(
            bd,
            accion="asignar_rol",
            entidad="usuario_rol",
            id_entidad=f"{usuario.id_usuario}:{ROL_ADMINISTRADOR}",
        )
        bd.commit()
        return Resultado(usuario.id_usuario)
    except IntegrityError as error:
        bd.rollback()
        raise traducir_integridad(error) from None
    except BaseException:
        bd.rollback()
        raise


# ---------------------------------------------------------------------------
# Panel (CU-17): cada funcion recibe al administrador que actua (id_actor), lo revalida dentro del
# bloqueo y audita con su id. Todas son sincronas: la ruta las corre en un hilo.
# ---------------------------------------------------------------------------
MENSAJE_SIN_PERMISO = "Su cuenta ya no tiene permiso para esta acción."


class _CambioNegado(Exception):
    """Cambio negado por una regla de administradores; se audita como «rechazado».

    Dos reglas: un administrador nunca se quita su propio rol de administrador ni desactiva su
    propia cuenta (lo hace otro administrador), y nunca quedan cero administradores activos.
    """

    def __init__(
        self,
        accion: str,
        entidad: str,
        id_entidad: str,
        mensaje: str = MENSAJE_ULTIMO_ADMINISTRADOR,
    ) -> None:
        super().__init__(accion)
        self.accion = accion
        self.entidad = entidad
        self.id_entidad = id_entidad
        self.mensaje = mensaje


@dataclass(frozen=True)
class UsuarioCreado:
    id_usuario: int
    # Se muestra UNA sola vez en la respuesta; nunca se guarda ni se registra.
    temporal: str


def validar_roles(roles: list[str] | tuple[str, ...] | set[str]) -> set[str]:
    elegidos = set(roles)
    if not elegidos <= set(ROLES):
        raise ErrorUsuarios(422, "Elija roles de la lista.")
    return elegidos


def _exigir_administrador(bd: Session, id_actor: int) -> None:
    actor = bd.get(UsuarioAdmin, id_actor)
    if actor is None or not actor.activo or not es_administrador(bd, id_actor):
        raise ErrorUsuarios(403, MENSAJE_SIN_PERMISO)


def _cargar(bd: Session, id_usuario: int) -> UsuarioAdmin:
    usuario = bd.get(UsuarioAdmin, id_usuario, with_for_update=True, populate_existing=True)
    if usuario is None:
        raise ErrorUsuarios(404, "El usuario no existe.")
    return usuario


def _exigir_que_quede_un_administrador(
    accion: str, entidad: str, id_entidad: str, bd: Session
) -> None:
    bd.flush()
    if contar_administradores_activos(bd) == 0:
        raise _CambioNegado(accion, entidad, id_entidad)


def _en_transaccion[T](bd: Session, id_actor: int, cambio: Callable[[], T]) -> T:
    """Ejecuta `cambio` bajo el bloqueo de administradores; confirma solo si todo sale bien."""
    try:
        bloquear(bd)
        _exigir_administrador(bd, id_actor)
        resultado = cambio()
        bd.commit()
        return resultado
    except IntegrityError as error:
        bd.rollback()
        raise traducir_integridad(error) from None
    except _CambioNegado as negado:
        bd.rollback()
        # El intento negado queda auditado (resultado rechazado), en su propia transaccion.
        auditoria.registrar(
            bd,
            accion=negado.accion,
            entidad=negado.entidad,
            id_entidad=negado.id_entidad,
            id_usuario=id_actor,
            resultado="rechazado",
        )
        bd.commit()
        raise ErrorUsuarios(409, negado.mensaje) from None
    except BaseException:
        bd.rollback()
        raise


def _auditar(bd: Session, id_actor: int, accion: str, entidad: str, id_entidad: object) -> None:
    auditoria.registrar(
        bd, accion=accion, entidad=entidad, id_entidad=str(id_entidad), id_usuario=id_actor
    )


def _asignar(bd: Session, id_actor: int, id_usuario: int, rol: str) -> None:
    bd.add(
        UsuarioRol(id_usuario=id_usuario, rol=rol, asignado_por=id_actor, asignado_en=reloj.ahora())
    )
    bd.flush()
    _auditar(bd, id_actor, "asignar_rol", "usuario_rol", f"{id_usuario}:{rol}")


def crear_usuario(
    bd: Session, id_actor: int, correo: str, roles: list[str] | tuple[str, ...]
) -> UsuarioCreado:
    """Cuenta nueva con contrasena temporal aleatoria (debe cambiarla al ingresar)."""
    correo = normalizar_correo(correo)
    if not correo_valido(correo):
        raise ErrorUsuarios(422, MENSAJE_CORREO_INVALIDO)
    elegidos = validar_roles(roles)
    temporal = contrasenas.generar_temporal()
    hash_temporal = contrasenas.hashear(temporal)  # antes del bloqueo: es lo costoso

    def cambio() -> UsuarioCreado:
        # Se comprueba antes de insertar; la restriccion unica cubre la carrera (IntegrityError).
        if existe_correo(bd, correo):
            raise ErrorUsuarios(409, MENSAJE_CORREO_REPETIDO)
        usuario = UsuarioAdmin(
            correo=correo,
            hash_contrasena=hash_temporal,
            activo=True,
            intentos_fallidos=0,
            debe_cambiar_contrasena=True,
        )
        bd.add(usuario)
        bd.flush()
        _auditar(bd, id_actor, "crear", "usuario_admin", usuario.id_usuario)
        for rol in sorted(elegidos):
            _asignar(bd, id_actor, usuario.id_usuario, rol)
        return UsuarioCreado(usuario.id_usuario, temporal)

    return _en_transaccion(bd, id_actor, cambio)


def editar_usuario(
    bd: Session,
    id_actor: int,
    id_usuario: int,
    correo: str,
    roles: list[str] | tuple[str, ...],
) -> UsuarioAdmin:
    """Cambia el correo y asigna o quita roles (cada cambio auditado).

    Quitarse a si mismo el rol de administrador se niega siempre (aunque haya otro administrador
    activo), antes de cambiar nada: no se guarda ninguna parte del formulario.
    """
    correo = normalizar_correo(correo)
    if not correo_valido(correo):
        raise ErrorUsuarios(422, MENSAJE_CORREO_INVALIDO)
    elegidos = validar_roles(roles)

    def cambio() -> UsuarioAdmin:
        usuario = _cargar(bd, id_usuario)
        actuales = set(
            bd.scalars(select(UsuarioRol.rol).where(UsuarioRol.id_usuario == id_usuario))
        )
        quitar = actuales - elegidos
        if id_usuario == id_actor and ROL_ADMINISTRADOR in quitar:
            raise _CambioNegado(
                "quitar_rol",
                "usuario_rol",
                f"{id_usuario}:{ROL_ADMINISTRADOR}",
                MENSAJE_PROPIO_ROL,
            )
        if correo != usuario.correo:
            if existe_correo(bd, correo):
                raise ErrorUsuarios(409, MENSAJE_CORREO_REPETIDO)
            usuario.correo = correo
            bd.flush()
            _auditar(bd, id_actor, "editar", "usuario_admin", id_usuario)
        for rol in sorted(elegidos - actuales):
            _asignar(bd, id_actor, id_usuario, rol)
        for rol in sorted(quitar):
            bd.execute(
                delete(UsuarioRol).where(UsuarioRol.id_usuario == id_usuario, UsuarioRol.rol == rol)
            )
            _auditar(bd, id_actor, "quitar_rol", "usuario_rol", f"{id_usuario}:{rol}")
        if ROL_ADMINISTRADOR in quitar:
            _exigir_que_quede_un_administrador(
                "quitar_rol", "usuario_rol", f"{id_usuario}:{ROL_ADMINISTRADOR}", bd
            )
        return usuario

    return _en_transaccion(bd, id_actor, cambio)


def desactivar_usuario(bd: Session, id_actor: int, id_usuario: int) -> None:
    """Desactiva OTRA cuenta; la propia se niega siempre (aunque haya otro administrador)."""

    def cambio() -> None:
        if id_usuario == id_actor:
            raise _CambioNegado(
                "desactivar", "usuario_admin", str(id_usuario), MENSAJE_PROPIA_DESACTIVACION
            )
        usuario = _cargar(bd, id_usuario)
        if not usuario.activo:
            raise ErrorUsuarios(409, "El usuario ya está desactivado.")
        usuario.activo = False
        _auditar(bd, id_actor, "desactivar", "usuario_admin", id_usuario)
        _exigir_que_quede_un_administrador("desactivar", "usuario_admin", str(id_usuario), bd)

    _en_transaccion(bd, id_actor, cambio)


def reactivar_usuario(bd: Session, id_actor: int, id_usuario: int) -> None:
    def cambio() -> None:
        usuario = _cargar(bd, id_usuario)
        if usuario.activo:
            raise ErrorUsuarios(409, "El usuario ya está activo.")
        usuario.activo = True
        _auditar(bd, id_actor, "reactivar", "usuario_admin", id_usuario)

    _en_transaccion(bd, id_actor, cambio)


def desbloquear_usuario(bd: Session, id_actor: int, id_usuario: int) -> None:
    """Borra bloqueado_hasta e intentos_fallidos."""

    def cambio() -> None:
        usuario = _cargar(bd, id_usuario)
        usuario.bloqueado_hasta = None
        usuario.intentos_fallidos = 0
        _auditar(bd, id_actor, "desbloquear", "usuario_admin", id_usuario)

    _en_transaccion(bd, id_actor, cambio)


def restablecer_usuario(bd: Session, id_actor: int, id_usuario: int) -> str:
    """Contrasena temporal nueva para OTRO usuario; debe cambiarla al ingresar.

    Tambien lo desbloquea (si no, no podria usar la temporal). Quien llama cierra todas las sesiones
    abiertas de ese usuario.
    """
    if id_usuario == id_actor:
        raise ErrorUsuarios(409, "Para su propia cuenta use «Cambiar mi contraseña».")
    temporal = contrasenas.generar_temporal()
    hash_temporal = contrasenas.hashear(temporal)

    def cambio() -> str:
        usuario = _cargar(bd, id_usuario)
        estaba_bloqueado = usuario.bloqueado_hasta is not None
        usuario.hash_contrasena = hash_temporal
        usuario.debe_cambiar_contrasena = True
        usuario.intentos_fallidos = 0
        usuario.bloqueado_hasta = None
        _auditar(bd, id_actor, "restablecer_contrasena", "usuario_admin", id_usuario)
        if estaba_bloqueado:
            _auditar(bd, id_actor, "desbloquear", "usuario_admin", id_usuario)
        return temporal

    return _en_transaccion(bd, id_actor, cambio)


MENSAJE_ACTUAL_INCORRECTA = "La contraseña actual no es correcta."


class ErrorBloqueoPorFallos(ErrorUsuarios):
    """Quinto fallo seguido de la contrasena actual: la cuenta quedo bloqueada.

    Lleva el mismo mensaje generico que cualquier fallo; quien llama cierra TODAS las sesiones del
    usuario (tambien la actual).
    """

    def __init__(self) -> None:
        super().__init__(400, MENSAJE_ACTUAL_INCORRECTA)


def cambiar_contrasena_propia(
    bd: Session, id_usuario: int, actual: str, nueva: str, confirmacion: str
) -> str:
    """Cualquier usuario con sesion (con o sin rol). Devuelve la huella del hash nuevo.

    Quien llama rota el sid de la sesion actual y cierra las demas sesiones de ese usuario.

    La contrasena actual cuenta intentos igual que el ingreso (app/intentos.py, mismo contador):
    - Un fallo suma 1 y se audita «cambiar_contrasena» con resultado «fallo», en la misma
      transaccion. El quinto fallo bloquea la cuenta 15 minutos y lanza ErrorBloqueoPorFallos (quien
      llama cierra todas las sesiones del usuario).
    - Con la cuenta bloqueada el cambio se rechaza y se audita como «bloqueado», sin extender el
      plazo; la contrasena real ni se verifica (se verifica el hash ficticio, del mismo costo).
    - Fallo, quinto fallo y bloqueo responden el mismo mensaje generico.
    - Un cambio correcto deja el contador en 0.
    La fila se toma con FOR UPDATE: dos intentos simultaneos se cuentan los dos.
    """
    try:
        contrasenas.validar_politica(nueva)
    except contrasenas.ErrorPolitica as error:
        raise ErrorUsuarios(422, str(error)) from None
    if nueva != confirmacion:
        raise ErrorUsuarios(422, "La confirmación no coincide con la contraseña nueva.")
    actual = (actual or "")[: contrasenas.MAXIMO + 1]
    try:
        usuario = _cargar(bd, id_usuario)
        if not usuario.activo:
            raise ErrorUsuarios(403, MENSAJE_SIN_PERMISO)
        ahora = reloj.ahora()
        if intentos.bloqueo_vigente(usuario, ahora):
            contrasenas.verificar(contrasenas.hash_ficticio(), actual)
            _auditar_cambio(bd, id_usuario, "bloqueado")
            bd.commit()
            raise ErrorUsuarios(400, MENSAJE_ACTUAL_INCORRECTA)
        intentos.reiniciar_si_vencio(usuario, ahora)
        if not contrasenas.verificar(usuario.hash_contrasena, actual):
            bloqueada = intentos.registrar_fallo(usuario, ahora)
            _auditar_cambio(bd, id_usuario, "fallo")
            bd.commit()
            if bloqueada:
                raise ErrorBloqueoPorFallos()
            raise ErrorUsuarios(400, MENSAJE_ACTUAL_INCORRECTA)
        if nueva == actual:
            raise ErrorUsuarios(422, "La contraseña nueva debe ser distinta de la actual.")
        usuario.hash_contrasena = contrasenas.hashear(nueva)
        usuario.debe_cambiar_contrasena = False
        intentos.registrar_acierto(usuario)
        _auditar_cambio(bd, id_usuario, "exito")
        bd.commit()
        return contrasenas.huella(usuario.hash_contrasena)
    except BaseException:
        bd.rollback()
        raise


def _auditar_cambio(bd: Session, id_usuario: int, resultado: str) -> None:
    auditoria.registrar(
        bd,
        accion="cambiar_contrasena",
        entidad="usuario_admin",
        id_entidad=str(id_usuario),
        id_usuario=id_usuario,
        resultado=resultado,
    )


def buscar_administrador_por_correo(bd: Session, correo: str) -> int | None:
    correo = normalizar_correo(correo)
    if not correo_valido(correo):
        return None  # no se consulta la base con un valor que no es un correo
    consulta = (
        select(UsuarioAdmin.id_usuario)
        .join(UsuarioRol, UsuarioRol.id_usuario == UsuarioAdmin.id_usuario)
        .where(UsuarioAdmin.correo == correo)
        .where(UsuarioRol.rol == ROL_ADMINISTRADOR)
    )
    return bd.scalar(consulta)


def restablecer_administrador(bd: Session, id_usuario: int, hash_contrasena: str) -> Resultado:
    """--restablecer: nueva contrasena definitiva; reactiva y desbloquea la cuenta (auditado).

    Las sesiones abiertas de esa cuenta en la API dejan de valer en su siguiente peticion: la
    sesion guarda una huella del hash y deja de coincidir (app/panel/autenticacion.py).
    """
    try:
        bloquear(bd)
        usuario = bd.get(UsuarioAdmin, id_usuario, with_for_update=True)
        if usuario is None or not es_administrador(bd, id_usuario):
            raise ErrorUsuarios(404, "No existe un administrador con ese correo.")
        estaba_bloqueado = usuario.bloqueado_hasta is not None
        estaba_inactivo = not usuario.activo
        usuario.hash_contrasena = hash_contrasena
        usuario.debe_cambiar_contrasena = False
        usuario.intentos_fallidos = 0
        usuario.bloqueado_hasta = None
        usuario.activo = True
        bd.flush()
        auditoria.registrar(
            bd, accion="restablecer_contrasena", entidad="usuario_admin", id_entidad=id_usuario
        )
        if estaba_bloqueado:
            auditoria.registrar(
                bd, accion="desbloquear", entidad="usuario_admin", id_entidad=id_usuario
            )
        if estaba_inactivo:
            auditoria.registrar(
                bd, accion="reactivar", entidad="usuario_admin", id_entidad=id_usuario
            )
        bd.commit()
        return Resultado(id_usuario)
    except BaseException:
        bd.rollback()
        raise
