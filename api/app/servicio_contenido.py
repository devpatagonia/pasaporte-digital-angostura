"""Contenido en borrador desde el panel (HU16, CU-14, parte 6b): reglas del servicio.

- Un solo borrador a la vez. Se crea copiando por completo la version publicada vigente
  (estaciones, especies con su codigo, relaciones, desafios, opciones e insignias; imagen_ruta y
  licencia_imagen se copian pero no se editan en la 6b); sin publicada, vacio. numero = el mayor
  numero de TODAS las versiones + 1; origen = 'panel'; id_creador = quien lo crea.
- Crear el borrador toma pg_advisory_xact_lock(CLAVE_BLOQUEO_CARGA), el mismo de la carga por
  archivo (R2): una carga y una creacion no se pisan. El indice uq_version_recorrido_borrador es el
  respaldo: su violacion se traduce a «Ya existe un borrador».
- Solo el rol editor cambia el borrador; se revalida en la base dentro de la transaccion.
- Auditoria (RN10) en la MISMA transaccion que el cambio (app/auditoria.py). id_entidad usa SIEMPRE
  id_version, nunca el numero (que se reutiliza tras descartar): «12» (version_recorrido),
  «12:EST-03» (estacion; tambien desafio, que agrupa el desafio y sus opciones), «12:ESP-04»
  (especie), «12:EST-03:ESP-04» (estacion_especie), «12:INS-02» (insignia). Nunca se copia texto del
  contenido a la auditoria ni a los registros.
- Un cambio negado (por rol o por una regla: version que no es borrador, segundo borrador, edicion
  simultanea, codigo repetido, especie en uso) se audita con resultado «rechazado» en su propia
  transaccion, despues de revertir el intento. Los errores de formato de un campo (422) y lo que no
  existe (404) no se auditan.
- Un error de integridad se traduce por el NOMBRE de la restriccion, nunca con su texto.
Todas las funciones son sincronas: el panel las corre en un hilo.
"""

from collections.abc import Callable
from dataclasses import dataclass

from sqlalchemy import delete, exists, func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import auditoria
from app.cargar_contenido import CLAVE_BLOQUEO_CARGA
from app.contenido import ContenidoVersion, huella_version, leer_version
from app.modelos import (
    Desafio,
    Especie,
    Estacion,
    EstacionEspecie,
    Insignia,
    Opcion,
    UsuarioAdmin,
    UsuarioRol,
    VersionRecorrido,
)

ROL_EDITOR = "editor"
ENTIDAD_VERSION = "version_recorrido"

MENSAJE_SIN_PERMISO = "Su cuenta no tiene permiso para cambiar el contenido."
MENSAJE_HAY_BORRADOR = "Ya existe un borrador. Edítelo o descártelo antes de crear otro."
MENSAJE_NO_ES_BORRADOR = (
    "Solo se puede cambiar el contenido de un borrador: esta versión ya está publicada o retirada."
)
MENSAJE_SIN_VERSION = "La versión no existe (quizás se descartó)."
MENSAJE_INTEGRIDAD = "No se pudo guardar: los datos no cumplen las reglas de la base."


class ErrorContenidoPanel(Exception):
    """Regla incumplida. `mensaje` va en espanol y no repite datos tecleados ni contenido."""

    def __init__(self, codigo: int, mensaje: str) -> None:
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje


@dataclass(frozen=True)
class Intento:
    """Lo que se intento (para auditar un rechazo): accion, entidad e id_entidad."""

    accion: str
    entidad: str
    id_entidad: str


class _Rechazo(Exception):
    """Cambio negado por una regla; se audita como «rechazado» tras revertir."""

    def __init__(self, codigo: int, mensaje: str, intento: Intento | None = None) -> None:
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje
        self.intento = intento


# Restricciones con traduccion propia: (codigo HTTP, mensaje).
TRADUCCIONES: dict[str, tuple[int, str]] = {
    "uq_version_recorrido_borrador": (409, MENSAJE_HAY_BORRADOR),
    "uq_version_recorrido_numero": (409, MENSAJE_HAY_BORRADOR),
    "tg_contenido_solo_en_borrador": (409, MENSAJE_NO_ES_BORRADOR),
    "tg_version_recorrido_inmutable": (409, MENSAJE_NO_ES_BORRADOR),
}


def nombre_restriccion(error: IntegrityError) -> str | None:
    return getattr(getattr(error.orig, "diag", None), "constraint_name", None)


def traducir_integridad(error: IntegrityError) -> tuple[int, str]:
    """(codigo, mensaje en espanol) segun la restriccion; nunca el texto del error."""
    return TRADUCCIONES.get(nombre_restriccion(error) or "", (409, MENSAJE_INTEGRIDAD))


def auditar_rechazo(bd: Session, id_actor: int | None, intento: Intento) -> None:
    """Deja un rechazo auditado en su propia transaccion (tras revertir el intento)."""
    bd.rollback()
    auditoria.registrar(
        bd,
        accion=intento.accion,
        entidad=intento.entidad,
        id_entidad=intento.id_entidad,
        id_usuario=id_actor,
        resultado="rechazado",
    )
    bd.commit()


def es_editor(bd: Session, id_actor: int) -> bool:
    actor = bd.get(UsuarioAdmin, id_actor)
    if actor is None or not actor.activo:
        return False
    consulta = select(
        exists().where(UsuarioRol.id_usuario == id_actor, UsuarioRol.rol == ROL_EDITOR)
    )
    return bool(bd.scalar(consulta))


def en_transaccion[T](bd: Session, id_actor: int, intento: Intento, cambio: Callable[[], T]) -> T:
    """Ejecuta `cambio` como editor; confirma solo si todo sale bien.

    Un rechazo (por rol, por regla o por una restriccion de la base) se audita como «rechazado»
    con `intento` (o el del propio rechazo) y sale como ErrorContenidoPanel.
    """
    try:
        if not es_editor(bd, id_actor):
            raise _Rechazo(403, MENSAJE_SIN_PERMISO)
        resultado = cambio()
        bd.commit()
        return resultado
    except IntegrityError as error:
        codigo, mensaje = traducir_integridad(error)
        auditar_rechazo(bd, id_actor, intento)
        raise ErrorContenidoPanel(codigo, mensaje) from None
    except _Rechazo as rechazo:
        auditar_rechazo(bd, id_actor, rechazo.intento or intento)
        raise ErrorContenidoPanel(rechazo.codigo, rechazo.mensaje) from None
    except BaseException:
        bd.rollback()
        raise


def _auditar(bd: Session, id_actor: int, accion: str, entidad: str, id_entidad: str) -> None:
    auditoria.registrar(
        bd, accion=accion, entidad=entidad, id_entidad=id_entidad, id_usuario=id_actor
    )


# ---------------------------------------------------------------------------
# Consultas
# ---------------------------------------------------------------------------
def borrador_actual(bd: Session) -> int | None:
    """id_version del borrador, si hay uno."""
    return bd.scalar(
        select(VersionRecorrido.id_version).where(VersionRecorrido.estado == "borrador")
    )


def usuarios_que_tocaron_borrador(bd: Session, id_version: int) -> set[int]:
    """Quienes crearon o cambiaron con exito el borrador id_version, segun la auditoria (P11).

    Cuenta toda fila con resultado «exito», id_usuario no nulo e id_entidad igual a «<id_version>»
    o que empieza por «<id_version>:» (version, estaciones, desafios y opciones, especies,
    relaciones e insignias). Los rechazados NO cuentan como haber editado, y mirar no se audita.
    La parte 6c la usara para negar la publicacion a quien toco el borrador. Consulta exacta:

        SELECT DISTINCT id_usuario FROM registro_auditoria
        WHERE resultado = 'exito' AND id_usuario IS NOT NULL
          AND accion IN ('crear', 'editar', 'eliminar')
          AND (id_entidad = :v OR id_entidad LIKE :v || ':%')
    """
    from app.modelos import RegistroAuditoria  # evita un ciclo en la importacion

    clave = str(id_version)
    filas = bd.scalars(
        select(RegistroAuditoria.id_usuario)
        .where(
            RegistroAuditoria.resultado == "exito",
            RegistroAuditoria.id_usuario.is_not(None),
            RegistroAuditoria.accion.in_(("crear", "editar", "eliminar")),
            (RegistroAuditoria.id_entidad == clave)
            | RegistroAuditoria.id_entidad.startswith(f"{clave}:", autoescape=True),
        )
        .distinct()
    )
    return {f for f in filas if f is not None}


# ---------------------------------------------------------------------------
# Crear el borrador (copia de la publicada)
# ---------------------------------------------------------------------------
def _copiar(bd: Session, origen: ContenidoVersion, id_destino: int) -> None:
    """Copia fiel del contenido de `origen` en la version `id_destino` (que es borrador)."""
    ids_especie: dict[str, int] = {}
    for e in origen.especies:
        nueva = Especie(
            id_version=id_destino,
            codigo=e.codigo,
            nombre_comun=e.nombre_comun,
            nombre_cientifico=e.nombre_cientifico,
            grupo=e.grupo,
            estado_conservacion=e.estado_conservacion,
            descripcion=e.descripcion,
            lugar_observacion=e.lugar_observacion,
            imagen_ruta=e.imagen_ruta,
            licencia_imagen=e.licencia_imagen,
        )
        bd.add(nueva)
        bd.flush()
        ids_especie[e.codigo] = nueva.id_especie
    for est in origen.estaciones:
        nueva_estacion = Estacion(
            id_version=id_destino,
            codigo=est.codigo,
            nombre=est.nombre,
            tema=est.tema,
            orden=est.orden,
            pos_x=est.pos_x,
            pos_y=est.pos_y,
            autoguiada=est.autoguiada,
            texto=est.texto,
            fuente=est.fuente,
            imagen_ruta=est.imagen_ruta,
            licencia_imagen=est.licencia_imagen,
        )
        bd.add(nueva_estacion)
        bd.flush()
        for codigo in est.especies:
            bd.add(
                EstacionEspecie(
                    id_estacion=nueva_estacion.id_estacion, id_especie=ids_especie[codigo]
                )
            )
        if est.desafio is not None:
            desafio = Desafio(
                id_estacion=nueva_estacion.id_estacion,
                enunciado=est.desafio.enunciado,
                retroalimentacion=est.desafio.retroalimentacion,
            )
            bd.add(desafio)
            bd.flush()
            for o in est.desafio.opciones:
                bd.add(
                    Opcion(
                        id_desafio=desafio.id_desafio,
                        orden=o.orden,
                        texto=o.texto,
                        es_correcta=o.es_correcta,
                    )
                )
    for i in origen.insignias:
        bd.add(
            Insignia(
                id_version=id_destino,
                codigo=i.codigo,
                nombre=i.nombre,
                descripcion=i.descripcion,
                tipo_regla=i.tipo_regla,
                umbral=i.umbral,
            )
        )
    bd.flush()


def crear_borrador(bd: Session, id_actor: int) -> int:
    """Crea el borrador (copia de la publicada vigente, o vacio); devuelve su id_version."""
    intento = Intento("crear", ENTIDAD_VERSION, "-")

    def cambio() -> int:
        bd.execute(text("SELECT pg_advisory_xact_lock(:clave)"), {"clave": CLAVE_BLOQUEO_CARGA})
        existente = borrador_actual(bd)
        if existente is not None:
            raise _Rechazo(
                409, MENSAJE_HAY_BORRADOR, Intento("crear", ENTIDAD_VERSION, str(existente))
            )
        numero = (bd.scalar(select(func.max(VersionRecorrido.numero))) or 0) + 1
        version = VersionRecorrido(
            numero=numero, estado="borrador", origen="panel", id_creador=id_actor
        )
        bd.add(version)
        bd.flush()
        id_publicada = bd.scalar(
            select(VersionRecorrido.id_version).where(VersionRecorrido.estado == "publicada")
        )
        if id_publicada is not None:
            publicada = leer_version(bd, id_publicada)
            if publicada is not None:
                _copiar(bd, publicada, version.id_version)
        _auditar(bd, id_actor, "crear", ENTIDAD_VERSION, str(version.id_version))
        return version.id_version

    return en_transaccion(bd, id_actor, intento, cambio)


# ---------------------------------------------------------------------------
# Descartar el borrador
# ---------------------------------------------------------------------------
MENSAJE_SOLO_BORRADOR_SE_DESCARTA = (
    "Solo se descarta un borrador: esta versión ya está publicada o retirada."
)
MENSAJE_BORRADOR_CAMBIO = (
    "Otro editor cambió el borrador mientras usted confirmaba. Revise los cambios y vuelva a "
    "confirmar. No se descartó nada."
)


def _ids_estaciones(id_version: int):  # -> Select
    return select(Estacion.id_estacion).where(Estacion.id_version == id_version)


def bloquear_version(bd: Session, id_version: int, para_cambiar: bool) -> str:
    """Estado de la version con FOR UPDATE (descartar, publicar) o FOR SHARE (cada guardado).

    FOR SHARE deja guardar a varios editores a la vez, pero espera a un descarte o una publicacion
    en curso y ve su resultado. Sin version: 404.
    """
    consulta = select(VersionRecorrido.estado).where(VersionRecorrido.id_version == id_version)
    consulta = consulta.with_for_update() if para_cambiar else consulta.with_for_update(read=True)
    estado = bd.scalar(consulta)
    if estado is None:
        raise ErrorContenidoPanel(404, MENSAJE_SIN_VERSION)
    return estado


def descartar_borrador(bd: Session, id_actor: int, id_version: int, huella: str) -> None:
    """Borra el borrador entero, si su contenido sigue siendo el que se confirmo (`huella`).

    Orden explicito de borrado (los hijos antes que su version), auditado como «eliminar» de la
    version. Una version publicada o retirada no se descarta (y el trigger tampoco lo deja).
    """
    intento = Intento("eliminar", ENTIDAD_VERSION, str(id_version))

    def cambio() -> None:
        if bloquear_version(bd, id_version, para_cambiar=True) != "borrador":
            raise _Rechazo(409, MENSAJE_SOLO_BORRADOR_SE_DESCARTA)
        contenido = leer_version(bd, id_version)
        if contenido is None or huella_version(contenido) != huella:
            raise _Rechazo(409, MENSAJE_BORRADOR_CAMBIO)
        estaciones = _ids_estaciones(id_version)
        desafios = select(Desafio.id_desafio).where(Desafio.id_estacion.in_(estaciones))
        bd.execute(delete(Opcion).where(Opcion.id_desafio.in_(desafios)))
        bd.execute(delete(Desafio).where(Desafio.id_estacion.in_(estaciones)))
        bd.execute(delete(EstacionEspecie).where(EstacionEspecie.id_estacion.in_(estaciones)))
        bd.execute(delete(Estacion).where(Estacion.id_version == id_version))
        bd.execute(delete(Especie).where(Especie.id_version == id_version))
        bd.execute(delete(Insignia).where(Insignia.id_version == id_version))
        bd.execute(delete(VersionRecorrido).where(VersionRecorrido.id_version == id_version))
        _auditar(bd, id_actor, "eliminar", ENTIDAD_VERSION, str(id_version))

    en_transaccion(bd, id_actor, intento, cambio)
