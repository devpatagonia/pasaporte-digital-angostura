"""Revisar, devolver y publicar el borrador desde el panel (HU17, CU-15, parte 6c).

Devolver (SP2.2): el publicador deja una observacion para el equipo editor (devolver_borrador);
se audita «devolver» sin el texto y no cuenta como haber tocado el borrador.

Reglas de la publicacion (decisiones del guia), todas en UNA transaccion:
- Solo el rol publicador (activo, releido de la base) y que NO este en
  usuarios_que_tocaron_borrador (P11, separacion de funciones; un rechazo no cuenta como haber
  tocado, ni devolver con observaciones). Con el historial incompleto (la auditoria se purga a los
  90 dias) se niega con MENSAJE_HISTORIAL_INCOMPLETO: falla cerrado.
- Exige la huella de contenido que el publicador reviso (SP2.2): si el borrador cambio, 409 y la
  pagina muestra lo actual. Completitud obligatoria (`revisar`, sin errores). R4: el numero del
  borrador es mayor que el de la publicada.
- El paquete es el canonico (app/cargar_contenido.py, paquete_publicable: generar_paquete,
  validar_paquete y tope de 80 MB): los mismos bytes que daria la carga por archivo. Su huella es
  la misma huella de contenido que se reviso.
- Bloqueos, en este orden (el mismo para todos, sin interbloqueos): SET LOCAL lock_timeout = '5s';
  pg_advisory_xact_lock(CLAVE_BLOQUEO_CARGA) (el de la carga por archivo y crear borrador); el
  borrador FOR UPDATE (espera a los guardados, que lo leen FOR SHARE, y los hace esperar); la
  publicada FOR NO KEY UPDATE (no choca con el FOR KEY SHARE de las claves foraneas: POST /sesiones
  sobre la version vigente no espera). Si un bloqueo no llega en 5 s: 409 «Hay cambios en curso;
  intente de nuevo.», auditado como rechazado.
- Borra las observaciones de revision (P2), retira la publicada anterior, publica el borrador con
  un unico UPDATE (estado, paquete, huella_sha256, tamano_bytes, id_publicador, publicada_en) y
  audita «retirar» y «publicar». Un solo reloj (M2): publicada_en y las dos filas de auditoria
  llevan la misma hora, reloj.ahora() leido una vez. La base respalda:
  tg_version_recorrido_inmutable (transiciones, observaciones) y
  ck_version_recorrido_separacion_funciones (P11, traducida con su mensaje).
- Toda negativa se audita «rechazado» (accion publicar, entidad version_recorrido, id_version), en
  su propia transaccion tras revertir. Lo que no existe (404) no se audita (C4).
Nunca se copia texto del contenido ni de una observacion a la auditoria, los registros o los
mensajes. Todas las funciones son sincronas: el panel las corre en un hilo.
"""

import hashlib
import logging
from dataclasses import dataclass
from datetime import datetime

from pydantic import ValidationError
from sqlalchemy import delete, func, select, text, update
from sqlalchemy.orm import Session

from app import reloj
from app.cargar_contenido import CLAVE_BLOQUEO_CARGA, paquete_publicable
from app.contenido import ContenidoVersion, ErrorContenido, ErrorPaqueteGrande, huella_version
from app.contenido_campos import ErroresCampo, leer_observacion
from app.contenido_completitud import revisar
from app.modelos import ObservacionRevision, RegistroAuditoria, VersionRecorrido
from app.redaccion import segun_numero
from app.servicio_contenido import (
    ENTIDAD_VERSION,
    MENSAJE_HISTORIAL_INCOMPLETO,
    MENSAJE_SEPARACION_FUNCIONES,
    ROL_PUBLICADOR,
    ErrorContenidoPanel,
    Intento,
    _auditar,
    _leer,
    _Rechazo,
    bloquear_version,
    en_transaccion,
    usuarios_que_tocaron_borrador,
)

registro = logging.getLogger("pasaporte.publicacion")

LOCK_TIMEOUT = "5s"
MENSAJE_SIN_PERMISO_PUBLICAR = "Su cuenta no tiene permiso para publicar versiones."
MENSAJE_CAMBIOS_EN_CURSO = "Hay cambios en curso; intente de nuevo."
MENSAJE_SOLO_BORRADOR_SE_PUBLICA = (
    "Solo se publica un borrador: esta versión ya está publicada o retirada. No se publicó nada."
)
MENSAJE_BORRADOR_CAMBIO = (
    "El borrador cambió desde que usted lo revisó; se muestra el contenido actual. Revíselo y "
    "vuelva a publicar. No se publicó nada."
)
MENSAJE_NUMERO_NO_MAYOR = (
    "El número del borrador ({borrador}) debe ser mayor que el de la versión publicada "
    "({publicada}). No se publicó nada."
)
MENSAJE_PAQUETE_INVALIDO = (
    "El borrador no cumple las reglas del paquete de contenido. No se publicó nada."
)
# P5: el borrador muestra su antiguedad y advierte desde AVISO_DIAS (la purga es a los 90).
AVISO_DIAS = 60
LIMITE_DIAS = 90


def mensaje_incompleto(errores: int) -> str:
    puntos = segun_numero(errores, "punto por resolver", "puntos por resolver")
    return f"El borrador está incompleto ({errores} {puntos}). No se publicó nada."


@dataclass(frozen=True)
class Publicacion:
    id_version: int
    numero: int
    huella_sha256: str
    tamano_bytes: int
    retirada: int | None  # numero de la version que quedo retirada


def _intento(accion: str, id_version: int) -> Intento:
    return Intento(accion, ENTIDAD_VERSION, str(id_version))


def _borrador_bloqueado(bd: Session, id_version: int) -> tuple[str, int]:
    """(estado, numero) de la version con FOR UPDATE. Sin version: 404 (no se audita)."""
    fila = bd.execute(
        select(VersionRecorrido.estado, VersionRecorrido.numero)
        .where(VersionRecorrido.id_version == id_version)
        .with_for_update()
    ).one_or_none()
    if fila is None:
        raise ErrorContenidoPanel(404, "La versión no existe (quizás se descartó).")
    return fila.estado, fila.numero


def _publicada_bloqueada(bd: Session) -> tuple[int, int] | None:
    """(id_version, numero) de la publicada con FOR NO KEY UPDATE, si hay."""
    fila = bd.execute(
        select(VersionRecorrido.id_version, VersionRecorrido.numero)
        .where(VersionRecorrido.estado == "publicada")
        .with_for_update(key_share=True)
    ).one_or_none()
    return None if fila is None else (fila.id_version, fila.numero)


def publicar_borrador(
    bd: Session, id_actor: int, id_version: int, huella_revisada: str
) -> Publicacion:
    """Publica el borrador id_version si cumple todas las reglas (ver el docstring del modulo)."""

    def cambio() -> Publicacion:
        bd.execute(text(f"SET LOCAL lock_timeout = '{LOCK_TIMEOUT}'"))
        bd.execute(text("SELECT pg_advisory_xact_lock(:clave)"), {"clave": CLAVE_BLOQUEO_CARGA})
        estado, numero = _borrador_bloqueado(bd, id_version)
        publicada = _publicada_bloqueada(bd)
        if estado != "borrador":
            raise _Rechazo(409, MENSAJE_SOLO_BORRADOR_SE_PUBLICA)
        tocaron = usuarios_que_tocaron_borrador(bd, id_version)
        if not tocaron.historial_completo:
            raise _Rechazo(409, MENSAJE_HISTORIAL_INCOMPLETO)
        if id_actor in tocaron.usuarios:
            raise _Rechazo(403, MENSAJE_SEPARACION_FUNCIONES)
        contenido = _leer(bd, id_version)
        if huella_version(contenido) != huella_revisada:
            raise _Rechazo(409, MENSAJE_BORRADOR_CAMBIO, conflicto=True)
        revision = revisar(contenido)
        if revision.errores:
            raise _Rechazo(409, mensaje_incompleto(len(revision.errores)))
        if publicada is not None and numero <= publicada[1]:
            raise _Rechazo(
                409, MENSAJE_NUMERO_NO_MAYOR.format(borrador=numero, publicada=publicada[1])
            )
        paquete = _paquete(contenido)
        # Un solo reloj (M2): publicada_en y las filas «retirar» y «publicar» llevan la misma hora.
        ahora = reloj.ahora()

        # P2: las observaciones se van con la publicacion (antes del cambio de estado: el trigger
        # solo deja borrarlas mientras la version es borrador).
        bd.execute(delete(ObservacionRevision).where(ObservacionRevision.id_version == id_version))
        if publicada is not None:
            bd.execute(
                update(VersionRecorrido)
                .where(VersionRecorrido.id_version == publicada[0])
                .values(estado="retirada")
            )
            _auditar(bd, id_actor, "retirar", ENTIDAD_VERSION, str(publicada[0]), ahora)
        huella = hashlib.sha256(paquete).hexdigest()
        bd.execute(
            update(VersionRecorrido)
            .where(VersionRecorrido.id_version == id_version)
            .values(
                estado="publicada",
                paquete=paquete,
                huella_sha256=huella,
                tamano_bytes=len(paquete),
                id_publicador=id_actor,
                publicada_en=ahora,
            )
        )
        _auditar(bd, id_actor, "publicar", ENTIDAD_VERSION, str(id_version), ahora)
        return Publicacion(
            id_version=id_version,
            numero=numero,
            huella_sha256=huella,
            tamano_bytes=len(paquete),
            retirada=None if publicada is None else publicada[1],
        )

    return en_transaccion(
        bd,
        id_actor,
        _intento("publicar", id_version),
        cambio,
        rol=ROL_PUBLICADOR,
        sin_permiso=MENSAJE_SIN_PERMISO_PUBLICAR,
        a_la_vez=MENSAJE_CAMBIOS_EN_CURSO,
    )


def _paquete(contenido: ContenidoVersion) -> bytes:
    """paquete_publicable con sus errores como rechazos (sin texto del contenido)."""
    try:
        return paquete_publicable(contenido)
    except ErrorPaqueteGrande as error:
        raise _Rechazo(409, str(error)) from None
    except ErrorContenido as error:
        # revisar() ya acepto el contenido, asi que no deberia ocurrir; el mensaje de
        # validar_paquete podria citar valores, por eso uno generico. M7: el registro dice que regla
        # fallo y en que campo, para poder corregir revisar(), nunca el valor.
        registro.error(
            "El borrador paso revisar() pero no validar_paquete: %s", reglas_fallidas(error)
        )
        raise _Rechazo(409, MENSAJE_PAQUETE_INVALIDO) from None


def reglas_fallidas(error: ErrorContenido) -> str:
    """«campo: regla» de cada error (ubicacion y tipo de Pydantic), sin valores ni mensajes.

    Los mensajes de las reglas cruzadas (value_error) pueden citar codigos o valores: no se usan.
    Sin errores de Pydantic detras (p. ej. texto no codificable), solo el tipo de la causa.
    """
    causa = error.__cause__
    if isinstance(causa, ValidationError):
        return "; ".join(
            f"{'.'.join(str(parte) for parte in e['loc']) or '(paquete)'}: {e['type']}"
            for e in causa.errors(include_url=False, include_input=False, include_context=False)
        )
    return f"sin detalle de campos ({type(causa).__name__ if causa else type(error).__name__})"


# ---------------------------------------------------------------------------
# Devolver el borrador con observaciones (SP2.2)
# ---------------------------------------------------------------------------
MENSAJE_SIN_PERMISO_DEVOLVER = "Su cuenta no tiene permiso para devolver borradores."
MENSAJE_SOLO_BORRADOR_SE_DEVUELVE = (
    "Solo se devuelve un borrador: esta versión ya está publicada o retirada. No se guardó la "
    "observación."
)


def devolver_borrador(bd: Session, id_actor: int, id_version: int, texto: str) -> None:
    """El publicador devuelve el borrador con una observacion para el equipo editor.

    Guarda la observacion (el texto, validado como un texto largo del contenido, de 1 a 2000
    caracteres) y audita «devolver» SIN el texto, en la misma transaccion. Toma la version con
    FOR SHARE: espera a una publicacion o un descarte en curso y ve su resultado. Devolver no
    cuenta como haber tocado el borrador (P11): usuarios_que_tocaron_borrador solo mira crear,
    editar y eliminar. Rol o version que no es borrador: rechazo auditado; texto invalido (422) o
    version inexistente (404): sin auditar.
    """
    try:
        texto_limpio = leer_observacion({"observacion": texto})
    except ErroresCampo as error:
        raise ErrorContenidoPanel(422, next(iter(error.errores.values()))) from None

    def cambio() -> None:
        if bloquear_version(bd, id_version, para_cambiar=False) != "borrador":
            raise _Rechazo(409, MENSAJE_SOLO_BORRADOR_SE_DEVUELVE)
        bd.add(
            ObservacionRevision(
                id_version=id_version,
                id_autor=id_actor,
                texto=texto_limpio,
                creada_en=reloj.ahora(),
            )
        )
        bd.flush()
        _auditar(bd, id_actor, "devolver", ENTIDAD_VERSION, str(id_version))

    en_transaccion(
        bd,
        id_actor,
        _intento("devolver", id_version),
        cambio,
        rol=ROL_PUBLICADOR,
        sin_permiso=MENSAJE_SIN_PERMISO_DEVOLVER,
        a_la_vez=MENSAJE_CAMBIOS_EN_CURSO,
    )


# ---------------------------------------------------------------------------
# Estado de la revision (para la ficha del borrador y la pagina de revision)
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class Observacion:
    texto: str
    creada_en: datetime


@dataclass(frozen=True)
class EstadoRevision:
    """Lo que la ficha del borrador muestra sobre su revision. Solo lectura."""

    creado_en: datetime | None  # fila «crear» de la auditoria; None si ya se purgo
    dias: int | None
    historial_completo: bool
    tocado_por_mi: bool  # el actor creo o edito el borrador (P11: no puede publicarlo)
    observaciones: tuple[Observacion, ...]  # la mas nueva primero

    @property
    def aviso_antiguedad(self) -> bool:
        return self.dias is not None and self.dias >= AVISO_DIAS


def estado_revision(bd: Session, id_version: int, id_actor: int) -> EstadoRevision:
    """Antiguedad (dias desde su fila «crear», P5), P11 para el actor y observaciones."""
    creado_en = bd.scalar(
        select(func.min(RegistroAuditoria.ocurrido_en)).where(
            RegistroAuditoria.resultado == "exito",
            RegistroAuditoria.accion == "crear",
            RegistroAuditoria.entidad == ENTIDAD_VERSION,
            RegistroAuditoria.id_entidad == str(id_version),
        )
    )
    tocaron = usuarios_que_tocaron_borrador(bd, id_version)
    observaciones = tuple(
        Observacion(o.texto, o.creada_en)
        for o in bd.scalars(
            select(ObservacionRevision)
            .where(ObservacionRevision.id_version == id_version)
            .order_by(
                ObservacionRevision.creada_en.desc(), ObservacionRevision.id_observacion.desc()
            )
        )
    )
    dias = None if creado_en is None else max(0, (reloj.ahora() - creado_en).days)
    return EstadoRevision(
        creado_en=creado_en,
        dias=dias,
        historial_completo=tocaron.historial_completo,
        tocado_por_mi=id_actor in tocaron.usuarios,
        observaciones=observaciones,
    )
