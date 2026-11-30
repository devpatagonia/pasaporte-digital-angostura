"""Configuracion del centro: PIN de reinicio de dispositivos compartidos (HU20, CU-12).

- Formula compartida con la app movil: SHA-256(UTF-8("<pin_sal>:<pin>")), en hexadecimal minusculas
  (64 caracteres). La sal son 16 bytes aleatorios (`secrets.token_hex(16)`, 32 hex minusculas)
  renovados en cada cambio.
- Politica del PIN: 6 a 8 digitos ASCII (`0`-`9`); rechaza todos los digitos iguales y secuencias
  consecutivas ascendentes o descendentes; la confirmacion debe coincidir.
- ETag del endpoint publico: `"<sha256(pin_reinicio_hash + ':' + pin_sal)>"`.
- Cambio desde el panel: exige rol `administrador` (releido dentro de la transaccion) y la
  contrasena actual del administrador (Argon2id con el contador unico de app/intentos.py: cinco
  fallos seguidos bloquean 15 minutos y el quinto cierra todas sus sesiones).
- Concurrencia y auditoria (RN10): toma `pg_advisory_xact_lock(CLAVE_CONFIGURACION_CENTRO)` y la
  fila del administrador con `FOR UPDATE`; inserta o actualiza la fila unica de
  `configuracion_centro` y registra `cambiar_pin` en la misma transaccion (falla cerrado). Nunca
  guarda ni repite el PIN, su hash, su sal ni la contrasena.
"""

import hashlib
import hmac
import re
import secrets
from dataclasses import dataclass
from datetime import datetime
from itertools import pairwise

from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import auditoria, contrasenas, intentos, reloj
from app.errores import ErrorApi
from app.modelos import ConfiguracionCentro, UsuarioAdmin
from app.servicio_usuarios import (
    MENSAJE_ACTUAL_INCORRECTA,
    MENSAJE_SIN_PERMISO,
    es_administrador,
)
from app.servicio_versiones import etag_de

# Clave arbitraria para pg_advisory_xact_lock (contenido usa 50_001; administradores usa 50_002).
CLAVE_CONFIGURACION_CENTRO = 50_003
ENTIDAD_CONFIGURACION = "configuracion_centro"
ACCION_CAMBIAR_PIN = "cambiar_pin"

BYTES_SAL = 16
LARGO_SAL = 32
LARGO_HASH = 64
PIN_MINIMO = 6
PIN_MAXIMO = 8

_PATRON_HEX_32 = re.compile(r"^[0-9a-f]{32}\Z")
_PATRON_HEX_64 = re.compile(r"^[0-9a-f]{64}\Z")

MENSAJE_SIN_PIN = "No hay un PIN de reinicio configurado."
MENSAJE_PIN_FORMATO = "El PIN debe tener entre 6 y 8 dígitos (solo números del 0 al 9)."
MENSAJE_PIN_TRIVIAL = (
    "El PIN no puede tener todos los dígitos iguales ni ser una secuencia consecutiva."
)
MENSAJE_PIN_CONFIRMACION = "La confirmación no coincide con el PIN nuevo."


class ErrorConfiguracion(Exception):
    """Regla incumplida al consultar o cambiar el PIN. Nunca repite el PIN ni la contrasena."""

    def __init__(self, codigo: int, mensaje: str, *, campo: str | None = None) -> None:
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje
        self.campo = campo


class ErrorBloqueoPin(ErrorConfiguracion):
    """Quinto fallo seguido de la contrasena actual: la cuenta quedo bloqueada 15 minutos.

    Lleva el mismo mensaje generico que cualquier fallo; quien llama cierra TODAS las sesiones
    del administrador (tambien la actual).
    """

    def __init__(self) -> None:
        super().__init__(400, MENSAJE_ACTUAL_INCORRECTA, campo="contrasena_actual")


@dataclass(frozen=True)
class ConfiguracionPublica:
    """Hash y sal del PIN para verificacion local sin conexion en equipos del centro."""

    pin_reinicio_hash: str
    pin_sal: str

    @property
    def etag(self) -> str:
        return etag_configuracion(self.pin_reinicio_hash, self.pin_sal)


@dataclass(frozen=True)
class EstadoConfiguracion:
    """Estado visible en el panel /admin/configuracion (nunca incluye hash ni sal)."""

    configurado: bool
    actualizado_en: datetime | None = None
    actualizado_por_correo: str | None = None


@dataclass(frozen=True)
class ResultadoCambioPin:
    """Confirmacion segura tras guardar o rotar el PIN (sin PIN, hash ni sal)."""

    id_config: int
    actualizado_en: datetime
    creado: bool


def _solo_digitos_ascii(valor: str) -> bool:
    return all("0" <= caracter <= "9" for caracter in valor)


def _es_secuencia_consecutiva(pin: str) -> bool:
    diferencias = [ord(b) - ord(a) for a, b in pairwise(pin)]
    return all(d == 1 for d in diferencias) or all(d == -1 for d in diferencias)


def validar_pin(pin: object, confirmacion: object) -> str:
    """Valida formato (6 a 8 digitos ASCII), no trivialidad y confirmacion igual."""
    if (
        not isinstance(pin, str)
        or not (PIN_MINIMO <= len(pin) <= PIN_MAXIMO)
        or not _solo_digitos_ascii(pin)
    ):
        raise ErrorConfiguracion(422, MENSAJE_PIN_FORMATO, campo="pin_nuevo")
    if len(set(pin)) == 1 or _es_secuencia_consecutiva(pin):
        raise ErrorConfiguracion(422, MENSAJE_PIN_TRIVIAL, campo="pin_nuevo")
    if not isinstance(confirmacion, str) or pin != confirmacion:
        raise ErrorConfiguracion(422, MENSAJE_PIN_CONFIRMACION, campo="pin_confirmacion")
    return pin


def generar_sal() -> str:
    """Sal aleatoria de 16 bytes en hexadecimal minusculas (32 caracteres)."""
    return secrets.token_hex(BYTES_SAL)


def calcular_hash_pin(sal: str, pin: str) -> str:
    """Calcula SHA-256(UTF-8("<sal>:<pin>")) en hexadecimal minusculas."""
    if not isinstance(sal, str) or not _PATRON_HEX_32.fullmatch(sal):
        raise ValueError("La sal del PIN debe tener 32 caracteres hexadecimales en minúsculas.")
    if not isinstance(pin, str) or not contrasenas.codificable(pin):
        raise ValueError("El PIN contiene caracteres no válidos.")
    return hashlib.sha256(f"{sal}:{pin}".encode()).hexdigest()


def verificar_pin(pin: object, sal: str, hash_guardado: str) -> bool:
    """Verifica un PIN en tiempo constante contra la sal y el hash guardados."""
    if not isinstance(pin, str) or not contrasenas.codificable(pin):
        return False
    if not isinstance(sal, str) or not _PATRON_HEX_32.fullmatch(sal):
        return False
    if not isinstance(hash_guardado, str) or not _PATRON_HEX_64.fullmatch(hash_guardado):
        return False
    calculado = calcular_hash_pin(sal, pin)
    return hmac.compare_digest(calculado, hash_guardado)


def huella_etag(pin_reinicio_hash: str, pin_sal: str) -> str:
    """SHA-256(UTF-8("<pin_reinicio_hash>:<pin_sal>")) en hexadecimal minusculas."""
    if not isinstance(pin_reinicio_hash, str) or not _PATRON_HEX_64.fullmatch(pin_reinicio_hash):
        raise ValueError("El hash del PIN debe tener 64 caracteres hexadecimales en minúsculas.")
    if not isinstance(pin_sal, str) or not _PATRON_HEX_32.fullmatch(pin_sal):
        raise ValueError("La sal del PIN debe tener 32 caracteres hexadecimales en minúsculas.")
    return hashlib.sha256(f"{pin_reinicio_hash}:{pin_sal}".encode()).hexdigest()


def etag_configuracion(pin_reinicio_hash: str, pin_sal: str) -> str:
    """ETag fuerte con comillas: `"<sha256(hash + ':' + sal)>"`."""
    return etag_de(huella_etag(pin_reinicio_hash, pin_sal))


def traducir_integridad(error: IntegrityError) -> ErrorConfiguracion:
    """Traduce IntegrityError por nombre de restriccion, sin SQL ni valores."""
    restriccion = getattr(getattr(error.orig, "diag", None), "constraint_name", None)
    if restriccion == "uq_configuracion_centro_unica":
        return ErrorConfiguracion(409, "La configuración del centro ya existe. Intente de nuevo.")
    if restriccion in ("ck_configuracion_centro_hash_hex", "ck_configuracion_centro_sal_hex"):
        return ErrorConfiguracion(422, "Los datos del PIN no cumplen el formato exigido.")
    return ErrorConfiguracion(
        409, "No se pudo guardar la configuración: los datos no cumplen las reglas de la base."
    )


def configuracion_publica(bd: Session) -> ConfiguracionPublica:
    """Lee hash y sal vigentes para GET /api/v1/configuracion-centro (solo lectura, sin logs)."""
    fila = bd.execute(
        select(ConfiguracionCentro.pin_reinicio_hash, ConfiguracionCentro.pin_sal)
    ).one_or_none()
    if fila is None:
        raise ErrorApi(404, MENSAJE_SIN_PIN)
    return ConfiguracionPublica(
        pin_reinicio_hash=fila.pin_reinicio_hash,
        pin_sal=fila.pin_sal,
    )


def estado_configuracion(bd: Session) -> EstadoConfiguracion:
    """Estado de la configuracion para el panel; nunca lee ni devuelve hash ni sal."""
    fila = bd.execute(
        select(ConfiguracionCentro.actualizado_en, UsuarioAdmin.correo).join(
            UsuarioAdmin, UsuarioAdmin.id_usuario == ConfiguracionCentro.actualizado_por
        )
    ).one_or_none()
    if fila is None:
        return EstadoConfiguracion(configurado=False)
    return EstadoConfiguracion(
        configurado=True,
        actualizado_en=fila.actualizado_en,
        actualizado_por_correo=fila.correo,
    )


def _auditar(
    bd: Session,
    id_actor: int,
    id_entidad: str,
    resultado: str,
    ocurrido_en: datetime | None = None,
) -> None:
    auditoria.registrar(
        bd,
        accion=ACCION_CAMBIAR_PIN,
        entidad=ENTIDAD_CONFIGURACION,
        id_entidad=id_entidad,
        id_usuario=id_actor,
        resultado=resultado,
        ocurrido_en=ocurrido_en,
    )


def cambiar_pin_reinicio(
    bd: Session,
    id_actor: int,
    contrasena_actual: object,
    pin_nuevo: object,
    pin_confirmacion: object,
) -> ResultadoCambioPin:
    """Crea o rota el PIN de reinicio (solo rol administrador, con reautenticacion Argon2id).

    Corre dentro del limitador Argon2id del panel (`hilos.en_hilo_argon2`). Si la auditoria
    falla, toda la transaccion se revierte y el PIN no cambia.
    """
    pin = validar_pin(pin_nuevo, pin_confirmacion)
    actual = (contrasena_actual if isinstance(contrasena_actual, str) else "")[
        : contrasenas.MAXIMO + 1
    ]
    try:
        bd.execute(
            text("SELECT pg_advisory_xact_lock(:clave)"), {"clave": CLAVE_CONFIGURACION_CENTRO}
        )
        actor = bd.get(UsuarioAdmin, id_actor, with_for_update=True, populate_existing=True)
        if actor is None or not actor.activo or not es_administrador(bd, id_actor):
            existe_actor = actor is not None
            bd.rollback()
            if existe_actor:
                _auditar(bd, id_actor, auditoria.SIN_ENTIDAD, "rechazado")
                bd.commit()
            raise ErrorConfiguracion(403, MENSAJE_SIN_PERMISO)

        ahora = reloj.ahora()
        if intentos.bloqueo_vigente(actor, ahora):
            contrasenas.verificar(contrasenas.hash_ficticio(), actual)
            _auditar(bd, id_actor, auditoria.SIN_ENTIDAD, "bloqueado", ahora)
            bd.commit()
            raise ErrorConfiguracion(400, MENSAJE_ACTUAL_INCORRECTA, campo="contrasena_actual")

        intentos.reiniciar_si_vencio(actor, ahora)
        if not contrasenas.verificar(actor.hash_contrasena, actual):
            bloqueada = intentos.registrar_fallo(actor, ahora)
            _auditar(bd, id_actor, auditoria.SIN_ENTIDAD, "fallo", ahora)
            bd.commit()
            if bloqueada:
                raise ErrorBloqueoPin()
            raise ErrorConfiguracion(400, MENSAJE_ACTUAL_INCORRECTA, campo="contrasena_actual")

        intentos.registrar_acierto(actor)
        sal = generar_sal()
        pin_hash = calcular_hash_pin(sal, pin)

        config = bd.scalar(select(ConfiguracionCentro).with_for_update())
        if config is None:
            config = ConfiguracionCentro(
                pin_reinicio_hash=pin_hash,
                pin_sal=sal,
                actualizado_por=id_actor,
                actualizado_en=ahora,
            )
            bd.add(config)
            bd.flush()
            creado = True
        else:
            config.pin_reinicio_hash = pin_hash
            config.pin_sal = sal
            config.actualizado_por = id_actor
            config.actualizado_en = ahora
            bd.flush()
            creado = False

        _auditar(bd, id_actor, str(config.id_config), "exito", ahora)
        bd.commit()
        return ResultadoCambioPin(
            id_config=config.id_config,
            actualizado_en=ahora,
            creado=creado,
        )
    except IntegrityError as error:
        bd.rollback()
        raise traducir_integridad(error) from None
    except BaseException:
        bd.rollback()
        raise
