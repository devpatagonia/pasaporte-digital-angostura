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
from datetime import datetime

from sqlalchemy import delete, exists, func, select, text, update
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session

from app import auditoria
from app.cargar_contenido import CLAVE_BLOQUEO_CARGA
from app.contenido import (
    ContenidoVersion,
    huella_especie,
    huella_estacion,
    huella_insignia,
    huella_version,
    leer_version,
)
from app.contenido_campos import (
    DatosDesafio,
    DatosEspecie,
    DatosEstacion,
    DatosImagenFormulario,
    DatosInsignia,
)
from app.imagenes import ImagenSaneada, guardar_imagen, limpiar_imagenes_huerfanas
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
from app.redaccion import frase_estaciones, segun_numero

ROL_EDITOR = "editor"
ROL_PUBLICADOR = "publicador"
ENTIDAD_VERSION = "version_recorrido"
# Entidades de la auditoria que son contenido de una version (id_entidad empieza por id_version).
ENTIDADES_CONTENIDO = (
    ENTIDAD_VERSION,
    "estacion",
    "desafio",
    "especie",
    "estacion_especie",
    "insignia",
)

MENSAJE_SIN_PERMISO = "Su cuenta no tiene permiso para cambiar el contenido."
MENSAJE_HAY_BORRADOR = "Ya existe un borrador. Edítelo o descártelo antes de crear otro."
MENSAJE_NO_ES_BORRADOR = (
    "Solo se puede cambiar el contenido de un borrador: esta versión ya está publicada o retirada."
)
MENSAJE_SIN_VERSION = "La versión no existe (quizás se descartó)."
MENSAJE_INTEGRIDAD = "No se pudo guardar: los datos no cumplen las reglas de la base."
MENSAJE_CODIGO_REPETIDO = "Ya existe {que} con ese código en el borrador."
MENSAJE_A_LA_VEZ = (
    "Otro editor guardó al mismo tiempo. Vuelva a abrir el formulario e intente de nuevo. "
    "No se guardó nada."
)
# Respaldo de la llave foranea estacion_especie -> especie. La misma restriccion falla en dos
# casos, y el mensaje depende de lo que se intentaba (Intento.entidad):
# - al eliminar la especie (entidad «especie»): alguna estacion la usa todavia (la base no dice
#   cuantas, una o varias);
# - al guardar una estacion (entidad «estacion»): la especie elegida ya no existe, porque otro
#   editor la elimino entre la lectura y el guardado.
FK_ESPECIE_DE_ESTACION = "fk_estacion_especie_id_especie_especie"
MENSAJE_ESPECIE_EN_USO = (
    "La especie todavía se usa en el borrador. Quítela de las estaciones que la usan antes "
    "de eliminarla. No se eliminó nada."
)
MENSAJE_ESPECIE_ELEGIDA_NO_EXISTE = (
    "Una de las especies elegidas ya no existe en el borrador. No se guardó nada."
)
MENSAJE_FK_ESPECIE = {
    "especie": MENSAJE_ESPECIE_EN_USO,
    "estacion": MENSAJE_ESPECIE_ELEGIDA_NO_EXISTE,
}
# Bloqueo mutuo, falla de serializacion o lock_timeout vencido (55P03, lo usa la publicacion):
# dos cambios se cruzaron; se reintenta a mano.
ESTADOS_A_LA_VEZ = ("40P01", "40001", "55P03")
# P11 (separacion de funciones). Lo usa la publicacion (app/servicio_publicacion.py) y traduce la
# restriccion ck_version_recorrido_separacion_funciones, su respaldo en la base.
MENSAJE_SEPARACION_FUNCIONES = (
    "Usted creó o editó este borrador: por separación de funciones, debe publicarlo otra persona "
    "con el rol de publicador. No se publicó nada."
)


class ErrorContenidoPanel(Exception):
    """Regla incumplida. `mensaje` va en espanol y no repite datos tecleados ni contenido.

    `conflicto` es True cuando otro editor cambio lo que se estaba editando (huella vencida): el
    panel vuelve a mostrar los datos actuales. Asi la vista no depende del texto del mensaje.
    """

    def __init__(self, codigo: int, mensaje: str, *, conflicto: bool = False) -> None:
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje
        self.conflicto = conflicto


@dataclass(frozen=True)
class Intento:
    """Lo que se intento (para auditar un rechazo): accion, entidad e id_entidad."""

    accion: str
    entidad: str
    id_entidad: str


class _Rechazo(Exception):
    """Cambio negado por una regla; se audita como «rechazado» tras revertir."""

    def __init__(
        self,
        codigo: int,
        mensaje: str,
        intento: Intento | None = None,
        *,
        conflicto: bool = False,
    ) -> None:
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje
        self.intento = intento
        self.conflicto = conflicto


# Restricciones con traduccion propia: (codigo HTTP, mensaje).
TRADUCCIONES: dict[str, tuple[int, str]] = {
    "uq_version_recorrido_borrador": (409, MENSAJE_HAY_BORRADOR),
    "uq_version_recorrido_numero": (409, MENSAJE_HAY_BORRADOR),
    "tg_contenido_solo_en_borrador": (409, MENSAJE_NO_ES_BORRADOR),
    "tg_version_recorrido_inmutable": (409, MENSAJE_NO_ES_BORRADOR),
    "uq_estacion_id_version_codigo": (409, MENSAJE_CODIGO_REPETIDO.format(que="una estación")),
    "uq_estacion_id_version_orden": (
        409,
        "Ya hay otra estación en esa posición. No se guardó nada.",
    ),
    "uq_especie_id_version_codigo": (409, MENSAJE_CODIGO_REPETIDO.format(que="una especie")),
    "uq_insignia_id_version_codigo": (409, MENSAJE_CODIGO_REPETIDO.format(que="una insignia")),
    "ck_version_recorrido_separacion_funciones": (403, MENSAJE_SEPARACION_FUNCIONES),
    "ck_estacion_imagen_metadatos": (
        409,
        "Una imagen exige licencia, origen y texto alternativo. No se guardó nada.",
    ),
    "ck_especie_imagen_metadatos": (
        409,
        "Una imagen exige licencia, origen y texto alternativo. No se guardó nada.",
    ),
    "tg_imagen_contenido_inmutable": (409, MENSAJE_INTEGRIDAD),
}


def nombre_restriccion(error: IntegrityError) -> str | None:
    return getattr(getattr(error.orig, "diag", None), "constraint_name", None)


def traducir_integridad(error: IntegrityError, intento: Intento | None = None) -> tuple[int, str]:
    """(codigo, mensaje en espanol) segun la restriccion; nunca el texto del error.

    La llave foranea de la especie se traduce segun `intento.entidad` (MENSAJE_FK_ESPECIE); con
    otra entidad, o sin intento, el mensaje es el generico.
    """
    nombre = nombre_restriccion(error) or ""
    if nombre == FK_ESPECIE_DE_ESTACION:
        entidad = intento.entidad if intento is not None else ""
        return 409, MENSAJE_FK_ESPECIE.get(entidad, MENSAJE_INTEGRIDAD)
    return TRADUCCIONES.get(nombre, (409, MENSAJE_INTEGRIDAD))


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


def tiene_rol(bd: Session, id_actor: int, rol: str) -> bool:
    """La cuenta esta activa y tiene el rol (se relee de la base dentro de la transaccion)."""
    actor = bd.get(UsuarioAdmin, id_actor)
    if actor is None or not actor.activo:
        return False
    consulta = select(exists().where(UsuarioRol.id_usuario == id_actor, UsuarioRol.rol == rol))
    return bool(bd.scalar(consulta))


def es_editor(bd: Session, id_actor: int) -> bool:
    return tiene_rol(bd, id_actor, ROL_EDITOR)


def en_transaccion[T](
    bd: Session,
    id_actor: int,
    intento: Intento,
    cambio: Callable[[], T],
    *,
    rol: str = ROL_EDITOR,
    sin_permiso: str = MENSAJE_SIN_PERMISO,
    a_la_vez: str = MENSAJE_A_LA_VEZ,
) -> T:
    """Ejecuta `cambio` con el rol pedido (editor por omision); confirma solo si todo sale bien.

    Un rechazo (por rol, por regla o por una restriccion de la base) se audita como «rechazado»
    con `intento` (o el del propio rechazo) y sale como ErrorContenidoPanel. Un ErrorContenidoPanel
    que lance `cambio` (p. ej. 404: la version no existe) sale sin auditar.
    """
    try:
        if not tiene_rol(bd, id_actor, rol):
            raise _Rechazo(403, sin_permiso)
        resultado = cambio()
        bd.commit()
        return resultado
    except IntegrityError as error:
        codigo, mensaje = traducir_integridad(error, intento)
        auditar_rechazo(bd, id_actor, intento)
        raise ErrorContenidoPanel(codigo, mensaje) from None
    except _Rechazo as rechazo:
        auditar_rechazo(bd, id_actor, rechazo.intento or intento)
        raise ErrorContenidoPanel(
            rechazo.codigo, rechazo.mensaje, conflicto=rechazo.conflicto
        ) from None
    except OperationalError as error:
        if getattr(error.orig, "sqlstate", None) not in ESTADOS_A_LA_VEZ:
            bd.rollback()
            raise
        auditar_rechazo(bd, id_actor, intento)
        raise ErrorContenidoPanel(409, a_la_vez) from None
    except BaseException:
        bd.rollback()
        raise


def _auditar(
    bd: Session,
    id_actor: int,
    accion: str,
    entidad: str,
    id_entidad: str,
    ocurrido_en: datetime | None = None,
) -> None:
    auditoria.registrar(
        bd,
        accion=accion,
        entidad=entidad,
        id_entidad=id_entidad,
        id_usuario=id_actor,
        ocurrido_en=ocurrido_en,
    )


# ---------------------------------------------------------------------------
# Consultas
# ---------------------------------------------------------------------------
def borrador_actual(bd: Session) -> int | None:
    """id_version del borrador, si hay uno."""
    return bd.scalar(
        select(VersionRecorrido.id_version).where(VersionRecorrido.estado == "borrador")
    )


@dataclass(frozen=True)
class TocaronBorrador:
    """Quienes tocaron el borrador y si la auditoria conserva su historial completo.

    historial_completo es False si ya no esta la fila «crear» de la version (con exito): la
    auditoria se purga a los 90 dias (app/auditoria.py) y entonces `usuarios` puede estar
    incompleto. La parte 6c niega la publicacion en ese caso con MENSAJE_HISTORIAL_INCOMPLETO.
    """

    usuarios: frozenset[int]
    historial_completo: bool


MENSAJE_HISTORIAL_INCOMPLETO = (
    "El borrador tiene más de 90 días y su historial ya no está completo. "
    "Descártelo y cree uno nuevo."
)


def usuarios_que_tocaron_borrador(bd: Session, id_version: int) -> TocaronBorrador:
    """Quienes crearon o cambiaron con exito el borrador id_version, segun la auditoria (P11).

    Falla cerrado: si la fila «crear» / «version_recorrido» / «<id_version>» con resultado «exito»
    ya no existe, historial_completo es False. Basta con esa fila: todo borrador nace con ella
    (crear_borrador; la carga por archivo no deja borradores, publica al instante), es la fila mas
    antigua del borrador y la purga borra por fecha (ocurrido_en < ahora - 90 dias), asi que si
    ella sigue, todas las posteriores tambien.

    Cuenta toda fila con resultado «exito», id_usuario no nulo, entidad de contenido
    (ENTIDADES_CONTENIDO: version, estaciones, desafios y opciones, especies, relaciones e
    insignias) e id_entidad igual a «<id_version>» o que empieza por «<id_version>:». La entidad se
    filtra porque otras entidades tambien usan un id numerico: editar la cuenta 12 («usuario_admin»,
    «12») no es tocar el borrador 12. Los rechazados NO cuentan como haber editado, y mirar no se
    audita. La parte 6c la usara para negar la publicacion a quien toco el borrador.
    Consulta exacta:

        SELECT DISTINCT id_usuario FROM registro_auditoria
        WHERE resultado = 'exito' AND id_usuario IS NOT NULL
          AND accion IN ('crear', 'editar', 'eliminar')
          AND entidad IN ('version_recorrido', 'estacion', 'desafio', 'especie',
                          'estacion_especie', 'insignia')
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
            RegistroAuditoria.entidad.in_(ENTIDADES_CONTENIDO),
            (RegistroAuditoria.id_entidad == clave)
            | RegistroAuditoria.id_entidad.startswith(f"{clave}:", autoescape=True),
        )
        .distinct()
    )
    usuarios = frozenset(f for f in filas if f is not None)
    nacimiento = select(
        exists().where(
            RegistroAuditoria.resultado == "exito",
            RegistroAuditoria.accion == "crear",
            RegistroAuditoria.entidad == ENTIDAD_VERSION,
            RegistroAuditoria.id_entidad == clave,
        )
    )
    return TocaronBorrador(usuarios, bool(bd.scalar(nacimiento)))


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
            imagen_sha256=e.imagen_sha256,
            licencia_imagen=e.licencia_imagen,
            origen_imagen=e.origen_imagen,
            texto_alternativo=e.texto_alternativo,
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
            imagen_sha256=est.imagen_sha256,
            licencia_imagen=est.licencia_imagen,
            origen_imagen=est.origen_imagen,
            texto_alternativo=est.texto_alternativo,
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
            raise _Rechazo(409, MENSAJE_BORRADOR_CAMBIO, conflicto=True)
        imagenes_borrador = [img.sha256 for img in contenido.imagenes]
        estaciones = _ids_estaciones(id_version)
        desafios = select(Desafio.id_desafio).where(Desafio.id_estacion.in_(estaciones))
        bd.execute(delete(Opcion).where(Opcion.id_desafio.in_(desafios)))
        bd.execute(delete(Desafio).where(Desafio.id_estacion.in_(estaciones)))
        bd.execute(delete(EstacionEspecie).where(EstacionEspecie.id_estacion.in_(estaciones)))
        bd.execute(delete(Estacion).where(Estacion.id_version == id_version))
        bd.execute(delete(Especie).where(Especie.id_version == id_version))
        bd.execute(delete(Insignia).where(Insignia.id_version == id_version))
        bd.execute(delete(VersionRecorrido).where(VersionRecorrido.id_version == id_version))
        limpiar_imagenes_huerfanas(bd, imagenes_borrador)
        _auditar(bd, id_actor, "eliminar", ENTIDAD_VERSION, str(id_version))

    en_transaccion(bd, id_actor, intento, cambio)


# ---------------------------------------------------------------------------
# Edicion dentro del borrador: comun a estaciones, especies e insignias
# ---------------------------------------------------------------------------
MENSAJE_EDICION_SIMULTANEA = (
    "Otro editor cambió {que} mientras usted la editaba; se muestran los datos actuales. "
    "No se guardó nada."
)
MENSAJE_POSICION_OCUPADA = (
    "Ya hay una estación en la posición {orden}. Elija una posición libre (al editar una "
    "estación, elegir una posición ocupada intercambia las dos)."
)


def id_entidad(id_version: int, *codigos: str) -> str:
    """«12», «12:EST-03», «12:EST-03:ESP-04»: siempre con id_version, nunca el numero."""
    return ":".join((str(id_version), *codigos))


def exigir_borrador(bd: Session, id_version: int) -> None:
    """Al inicio de cada guardado: la version debe existir y seguir en borrador (FOR SHARE)."""
    if bloquear_version(bd, id_version, para_cambiar=False) != "borrador":
        raise _Rechazo(409, MENSAJE_NO_ES_BORRADOR)


def _leer(bd: Session, id_version: int) -> ContenidoVersion:
    contenido = leer_version(bd, id_version)
    if contenido is None:
        raise ErrorContenidoPanel(404, MENSAJE_SIN_VERSION)
    return contenido


def _existe_codigo(
    bd: Session, modelo: type[Estacion | Especie | Insignia], id_version: int, codigo: str
) -> bool:
    """Comprobacion previa del codigo; la restriccion unica de la base es el respaldo."""
    consulta = select(exists().where(modelo.id_version == id_version, modelo.codigo == codigo))
    return bool(bd.scalar(consulta))


def _ids_especie(bd: Session, id_version: int, codigos: tuple[str, ...]) -> dict[str, int]:
    filas = dict(
        bd.execute(
            select(Especie.codigo, Especie.id_especie).where(
                Especie.id_version == id_version, Especie.codigo.in_(codigos)
            )
        )
        .tuples()
        .all()
    )
    if len(filas) != len(set(codigos)):
        raise _Rechazo(409, MENSAJE_ESPECIE_ELEGIDA_NO_EXISTE)
    return filas


# ---------------------------------------------------------------------------
# Estaciones (con su desafio, opciones y especies)
# ---------------------------------------------------------------------------
def _estacion_bloqueada(bd: Session, id_version: int, codigo: str) -> Estacion:
    fila = bd.scalar(
        select(Estacion)
        .where(Estacion.id_version == id_version, Estacion.codigo == codigo)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if fila is None:
        raise ErrorContenidoPanel(404, "La estación ya no existe en el borrador.")
    return fila


def _ocupante(bd: Session, id_version: int, orden: int) -> Estacion | None:
    return bd.scalar(
        select(Estacion)
        .where(Estacion.id_version == id_version, Estacion.orden == orden)
        .with_for_update()
        .execution_options(populate_existing=True)
    )


def _guardar_desafio(
    bd: Session, id_actor: int, id_version: int, estacion: Estacion, datos: DatosDesafio | None
) -> None:
    """Crea, cambia o quita el desafio y sus opciones; audita bajo la entidad «desafio»."""
    actual = bd.scalar(select(Desafio).where(Desafio.id_estacion == estacion.id_estacion))
    clave = id_entidad(id_version, estacion.codigo)
    if datos is None:
        if actual is not None:
            bd.execute(delete(Opcion).where(Opcion.id_desafio == actual.id_desafio))
            bd.execute(delete(Desafio).where(Desafio.id_desafio == actual.id_desafio))
            _auditar(bd, id_actor, "eliminar", "desafio", clave)
        return
    accion = "editar"
    if actual is None:
        actual = Desafio(
            id_estacion=estacion.id_estacion,
            enunciado=datos.enunciado,
            retroalimentacion=datos.retroalimentacion,
        )
        bd.add(actual)
        bd.flush()
        accion = "crear"
    opciones = {
        o.orden: o for o in bd.scalars(select(Opcion).where(Opcion.id_desafio == actual.id_desafio))
    }
    antes = (
        actual.enunciado,
        actual.retroalimentacion,
        sorted((o.orden, o.texto, o.es_correcta) for o in opciones.values()),
    )
    despues = (
        datos.enunciado,
        datos.retroalimentacion,
        sorted((o.orden, o.texto, o.es_correcta) for o in datos.opciones),
    )
    if accion == "editar" and antes == despues:
        return
    actual.enunciado = datos.enunciado
    actual.retroalimentacion = datos.retroalimentacion
    # Paso intermedio (sin DEFERRABLE): primero ninguna correcta, asi mover la correcta de una
    # opcion a otra no choca con uq_opcion_correcta. Cada fila conserva su posicion (orden): la
    # opcion que queda en la posicion k es la fila k, asi reordenar no choca con el UNIQUE.
    bd.execute(
        update(Opcion)
        .where(Opcion.id_desafio == actual.id_desafio, Opcion.es_correcta.is_(True))
        .values(es_correcta=False)
    )
    bd.flush()
    for o in sorted(datos.opciones, key=lambda o: o.es_correcta):  # la correcta al final
        fila = opciones.pop(o.orden, None)
        if fila is None:
            bd.add(
                Opcion(
                    id_desafio=actual.id_desafio,
                    orden=o.orden,
                    texto=o.texto,
                    es_correcta=o.es_correcta,
                )
            )
        else:
            bd.execute(
                update(Opcion)
                .where(Opcion.id_opcion == fila.id_opcion)
                .values(texto=o.texto, es_correcta=o.es_correcta)
            )
        bd.flush()
    for fila in opciones.values():  # posiciones que ya no estan
        bd.execute(delete(Opcion).where(Opcion.id_opcion == fila.id_opcion))
    bd.flush()
    _auditar(bd, id_actor, accion, "desafio", clave)


def _guardar_especies_de(
    bd: Session, id_actor: int, id_version: int, estacion: Estacion, codigos: tuple[str, ...]
) -> None:
    actuales = dict(
        bd.execute(
            select(Especie.codigo, Especie.id_especie)
            .join(EstacionEspecie, EstacionEspecie.id_especie == Especie.id_especie)
            .where(EstacionEspecie.id_estacion == estacion.id_estacion)
        )
        .tuples()
        .all()
    )
    nuevas = sorted(set(codigos) - set(actuales))
    ids = _ids_especie(bd, id_version, tuple(nuevas)) if nuevas else {}
    for codigo in nuevas:
        bd.add(EstacionEspecie(id_estacion=estacion.id_estacion, id_especie=ids[codigo]))
        bd.flush()
        _auditar(
            bd,
            id_actor,
            "crear",
            "estacion_especie",
            id_entidad(id_version, estacion.codigo, codigo),
        )
    for codigo in sorted(set(actuales) - set(codigos)):
        bd.execute(
            delete(EstacionEspecie).where(
                EstacionEspecie.id_estacion == estacion.id_estacion,
                EstacionEspecie.id_especie == actuales[codigo],
            )
        )
        _auditar(
            bd,
            id_actor,
            "eliminar",
            "estacion_especie",
            id_entidad(id_version, estacion.codigo, codigo),
        )


def _campos_imagen(
    bd: Session,
    datos_imagen: DatosImagenFormulario,
    imagen_nueva: ImagenSaneada | None,
    *,
    actual: Estacion | Especie | None = None,
) -> tuple[dict[str, object], str | None]:
    """Campos de imagen a guardar y el sha256 anterior si dejo de referenciarse."""
    sha_anterior = actual.imagen_sha256 if actual is not None else None
    if imagen_nueva is not None:
        guardar_imagen(bd, imagen_nueva)
        bd.flush()
        reemplazada = sha_anterior if sha_anterior != imagen_nueva.sha256 else None
        return (
            {
                "imagen_sha256": imagen_nueva.sha256,
                "imagen_ruta": imagen_nueva.ruta_canonica,
                "licencia_imagen": datos_imagen.licencia_imagen,
                "origen_imagen": datos_imagen.origen_imagen,
                "texto_alternativo": datos_imagen.texto_alternativo,
            },
            reemplazada,
        )
    if datos_imagen.quitar_imagen:
        return (
            {
                "imagen_sha256": None,
                "imagen_ruta": None,
                "licencia_imagen": None,
                "origen_imagen": None,
                "texto_alternativo": None,
            },
            sha_anterior,
        )
    if actual is not None and actual.imagen_sha256 is not None:
        return (
            {
                "imagen_sha256": actual.imagen_sha256,
                "imagen_ruta": actual.imagen_ruta,
                "licencia_imagen": datos_imagen.licencia_imagen,
                "origen_imagen": datos_imagen.origen_imagen,
                "texto_alternativo": datos_imagen.texto_alternativo,
            },
            None,
        )
    return (
        {
            "imagen_sha256": None,
            "imagen_ruta": None,
            "licencia_imagen": None,
            "origen_imagen": None,
            "texto_alternativo": None,
        },
        None,
    )


def _campos_estacion(datos: DatosEstacion) -> dict[str, object]:
    return {
        "nombre": datos.nombre,
        "tema": datos.tema,
        "pos_x": datos.pos_x,
        "pos_y": datos.pos_y,
        "autoguiada": datos.autoguiada,
        "texto": datos.texto,
        "fuente": datos.fuente,
    }


def crear_estacion(
    bd: Session,
    id_actor: int,
    id_version: int,
    codigo: str,
    datos: DatosEstacion,
    *,
    imagen_nueva: ImagenSaneada | None = None,
) -> None:
    """Estacion nueva en el borrador. El codigo se fija aqui y no se edita despues."""
    intento = Intento("crear", "estacion", id_entidad(id_version, codigo))

    def cambio() -> None:
        exigir_borrador(bd, id_version)
        if _existe_codigo(bd, Estacion, id_version, codigo):
            raise _Rechazo(409, MENSAJE_CODIGO_REPETIDO.format(que="una estación"))
        if _ocupante(bd, id_version, datos.orden) is not None:
            raise _Rechazo(409, MENSAJE_POSICION_OCUPADA.format(orden=datos.orden))
        campos_img, _ = _campos_imagen(bd, datos.imagen, imagen_nueva)
        estacion = Estacion(
            id_version=id_version,
            codigo=codigo,
            orden=datos.orden,
            **_campos_estacion(datos),
            **campos_img,
        )
        bd.add(estacion)
        bd.flush()
        _auditar(bd, id_actor, "crear", "estacion", id_entidad(id_version, codigo))
        _guardar_desafio(bd, id_actor, id_version, estacion, datos.desafio)
        _guardar_especies_de(bd, id_actor, id_version, estacion, datos.especies)

    en_transaccion(bd, id_actor, intento, cambio)


def editar_estacion(
    bd: Session,
    id_actor: int,
    id_version: int,
    codigo: str,
    datos: DatosEstacion,
    huella: str,
    *,
    imagen_nueva: ImagenSaneada | None = None,
) -> None:
    """Guarda la estacion con su desafio, opciones y especies, si nadie la cambio (`huella`).

    Elegir la posicion de otra estacion las intercambia (una sola accion, con un paso intermedio
    dentro de la transaccion).
    """
    intento = Intento("editar", "estacion", id_entidad(id_version, codigo))

    def cambio() -> None:
        exigir_borrador(bd, id_version)
        estacion = _estacion_bloqueada(bd, id_version, codigo)
        leida = _leer(bd, id_version).estacion(codigo)
        if leida is None or huella_estacion(leida) != huella:
            raise _Rechazo(
                409, MENSAJE_EDICION_SIMULTANEA.format(que="esta estación"), conflicto=True
            )
        campos_img, sha_reemplazada = _campos_imagen(
            bd, datos.imagen, imagen_nueva, actual=estacion
        )
        campos = {**_campos_estacion(datos), **campos_img}
        cambio_campos = any(getattr(estacion, k) != v for k, v in campos.items())
        orden_anterior = estacion.orden
        if datos.orden != orden_anterior:
            otra = _ocupante(bd, id_version, datos.orden)
            if otra is not None:
                # Paso intermedio: una posicion libre por un momento (UNIQUE no diferible).
                libre = (
                    bd.scalar(
                        select(func.max(Estacion.orden)).where(Estacion.id_version == id_version)
                    )
                    or 0
                ) + 1
                estacion.orden = libre
                bd.flush()
                otra.orden = orden_anterior
                bd.flush()
                _auditar(bd, id_actor, "editar", "estacion", id_entidad(id_version, otra.codigo))
            estacion.orden = datos.orden
            cambio_campos = True
        for k, v in campos.items():
            setattr(estacion, k, v)
        bd.flush()
        if sha_reemplazada is not None:
            limpiar_imagenes_huerfanas(bd, [sha_reemplazada])
        if cambio_campos:
            _auditar(bd, id_actor, "editar", "estacion", id_entidad(id_version, codigo))
        _guardar_desafio(bd, id_actor, id_version, estacion, datos.desafio)
        _guardar_especies_de(bd, id_actor, id_version, estacion, datos.especies)

    en_transaccion(bd, id_actor, intento, cambio)


def eliminar_estacion(
    bd: Session, id_actor: int, id_version: int, codigo: str, huella: str
) -> None:
    """Quita la estacion con su desafio, opciones y relaciones (auditado como una sola fila)."""
    intento = Intento("eliminar", "estacion", id_entidad(id_version, codigo))

    def cambio() -> None:
        exigir_borrador(bd, id_version)
        estacion = _estacion_bloqueada(bd, id_version, codigo)
        leida = _leer(bd, id_version).estacion(codigo)
        if leida is None or huella_estacion(leida) != huella:
            raise _Rechazo(
                409, MENSAJE_EDICION_SIMULTANEA.format(que="esta estación"), conflicto=True
            )
        sha_anterior = estacion.imagen_sha256
        desafios = select(Desafio.id_desafio).where(Desafio.id_estacion == estacion.id_estacion)
        bd.execute(delete(Opcion).where(Opcion.id_desafio.in_(desafios)))
        bd.execute(delete(Desafio).where(Desafio.id_estacion == estacion.id_estacion))
        bd.execute(
            delete(EstacionEspecie).where(EstacionEspecie.id_estacion == estacion.id_estacion)
        )
        bd.execute(delete(Estacion).where(Estacion.id_estacion == estacion.id_estacion))
        if sha_anterior is not None:
            limpiar_imagenes_huerfanas(bd, [sha_anterior])
        _auditar(bd, id_actor, "eliminar", "estacion", id_entidad(id_version, codigo))

    en_transaccion(bd, id_actor, intento, cambio)


# ---------------------------------------------------------------------------
# Especies
# ---------------------------------------------------------------------------
def _especie_bloqueada(bd: Session, id_version: int, codigo: str) -> Especie:
    fila = bd.scalar(
        select(Especie)
        .where(Especie.id_version == id_version, Especie.codigo == codigo)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if fila is None:
        raise ErrorContenidoPanel(404, "La especie ya no existe en el borrador.")
    return fila


def _campos_especie(datos: DatosEspecie) -> dict[str, object]:
    return {
        "nombre_comun": datos.nombre_comun,
        "nombre_cientifico": datos.nombre_cientifico,
        "grupo": datos.grupo,
        "estado_conservacion": datos.estado_conservacion,
        "descripcion": datos.descripcion,
        "lugar_observacion": datos.lugar_observacion,
    }


def crear_especie(
    bd: Session,
    id_actor: int,
    id_version: int,
    codigo: str,
    datos: DatosEspecie,
    *,
    imagen_nueva: ImagenSaneada | None = None,
) -> None:
    """Especie nueva. El codigo (ESP-NN) se fija aqui y no se edita despues."""
    intento = Intento("crear", "especie", id_entidad(id_version, codigo))

    def cambio() -> None:
        exigir_borrador(bd, id_version)
        if _existe_codigo(bd, Especie, id_version, codigo):
            raise _Rechazo(409, MENSAJE_CODIGO_REPETIDO.format(que="una especie"))
        campos_img, _ = _campos_imagen(bd, datos.imagen, imagen_nueva)
        bd.add(
            Especie(
                id_version=id_version,
                codigo=codigo,
                **_campos_especie(datos),
                **campos_img,
            )
        )
        bd.flush()
        _auditar(bd, id_actor, "crear", "especie", id_entidad(id_version, codigo))

    en_transaccion(bd, id_actor, intento, cambio)


def editar_especie(
    bd: Session,
    id_actor: int,
    id_version: int,
    codigo: str,
    datos: DatosEspecie,
    huella: str,
    *,
    imagen_nueva: ImagenSaneada | None = None,
) -> None:
    intento = Intento("editar", "especie", id_entidad(id_version, codigo))

    def cambio() -> None:
        exigir_borrador(bd, id_version)
        especie = _especie_bloqueada(bd, id_version, codigo)
        leida = _leer(bd, id_version).especie(codigo)
        if leida is None or huella_especie(leida) != huella:
            raise _Rechazo(
                409, MENSAJE_EDICION_SIMULTANEA.format(que="esta especie"), conflicto=True
            )
        campos_img, sha_reemplazada = _campos_imagen(bd, datos.imagen, imagen_nueva, actual=especie)
        campos = {**_campos_especie(datos), **campos_img}
        if all(getattr(especie, k) == v for k, v in campos.items()):
            return
        for k, v in campos.items():
            setattr(especie, k, v)
        bd.flush()
        if sha_reemplazada is not None:
            limpiar_imagenes_huerfanas(bd, [sha_reemplazada])
        _auditar(bd, id_actor, "editar", "especie", id_entidad(id_version, codigo))

    en_transaccion(bd, id_actor, intento, cambio)


def eliminar_especie(bd: Session, id_actor: int, id_version: int, codigo: str, huella: str) -> None:
    """Quita la especie; si alguna estacion la usa, se rechaza con la lista de esas estaciones."""
    intento = Intento("eliminar", "especie", id_entidad(id_version, codigo))

    def cambio() -> None:
        exigir_borrador(bd, id_version)
        especie = _especie_bloqueada(bd, id_version, codigo)
        contenido = _leer(bd, id_version)
        leida = contenido.especie(codigo)
        if leida is None or huella_especie(leida) != huella:
            raise _Rechazo(
                409, MENSAJE_EDICION_SIMULTANEA.format(que="esta especie"), conflicto=True
            )
        usada_en = contenido.estaciones_con_especie(codigo)
        if usada_en:
            raise _Rechazo(
                409,
                f"La especie {codigo} se usa en {frase_estaciones(usada_en)}. Quítela de "
                f"{segun_numero(len(usada_en), 'esa estación', 'esas estaciones')} antes de "
                "eliminarla. No se eliminó nada.",
            )
        sha_anterior = especie.imagen_sha256
        bd.execute(delete(Especie).where(Especie.id_especie == especie.id_especie))
        if sha_anterior is not None:
            limpiar_imagenes_huerfanas(bd, [sha_anterior])
        _auditar(bd, id_actor, "eliminar", "especie", id_entidad(id_version, codigo))

    en_transaccion(bd, id_actor, intento, cambio)


# ---------------------------------------------------------------------------
# Insignias
# ---------------------------------------------------------------------------
def _insignia_bloqueada(bd: Session, id_version: int, codigo: str) -> Insignia:
    fila = bd.scalar(
        select(Insignia)
        .where(Insignia.id_version == id_version, Insignia.codigo == codigo)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if fila is None:
        raise ErrorContenidoPanel(404, "La insignia ya no existe en el borrador.")
    return fila


def _campos_insignia(datos: DatosInsignia) -> dict[str, object]:
    return {
        "nombre": datos.nombre,
        "descripcion": datos.descripcion,
        "tipo_regla": datos.tipo_regla,
        "umbral": datos.umbral,
    }


def crear_insignia(
    bd: Session, id_actor: int, id_version: int, codigo: str, datos: DatosInsignia
) -> None:
    """Insignia nueva. El codigo (INS-NN) se fija aqui y no se edita despues."""
    intento = Intento("crear", "insignia", id_entidad(id_version, codigo))

    def cambio() -> None:
        exigir_borrador(bd, id_version)
        if _existe_codigo(bd, Insignia, id_version, codigo):
            raise _Rechazo(409, MENSAJE_CODIGO_REPETIDO.format(que="una insignia"))
        bd.add(Insignia(id_version=id_version, codigo=codigo, **_campos_insignia(datos)))
        bd.flush()
        _auditar(bd, id_actor, "crear", "insignia", id_entidad(id_version, codigo))

    en_transaccion(bd, id_actor, intento, cambio)


def editar_insignia(
    bd: Session, id_actor: int, id_version: int, codigo: str, datos: DatosInsignia, huella: str
) -> None:
    intento = Intento("editar", "insignia", id_entidad(id_version, codigo))

    def cambio() -> None:
        exigir_borrador(bd, id_version)
        insignia = _insignia_bloqueada(bd, id_version, codigo)
        leida = _leer(bd, id_version).insignia(codigo)
        if leida is None or huella_insignia(leida) != huella:
            raise _Rechazo(
                409, MENSAJE_EDICION_SIMULTANEA.format(que="esta insignia"), conflicto=True
            )
        campos = _campos_insignia(datos)
        if all(getattr(insignia, k) == v for k, v in campos.items()):
            return
        for k, v in campos.items():
            setattr(insignia, k, v)
        bd.flush()
        _auditar(bd, id_actor, "editar", "insignia", id_entidad(id_version, codigo))

    en_transaccion(bd, id_actor, intento, cambio)


def eliminar_insignia(
    bd: Session, id_actor: int, id_version: int, codigo: str, huella: str
) -> None:
    intento = Intento("eliminar", "insignia", id_entidad(id_version, codigo))

    def cambio() -> None:
        exigir_borrador(bd, id_version)
        insignia = _insignia_bloqueada(bd, id_version, codigo)
        leida = _leer(bd, id_version).insignia(codigo)
        if leida is None or huella_insignia(leida) != huella:
            raise _Rechazo(
                409, MENSAJE_EDICION_SIMULTANEA.format(que="esta insignia"), conflicto=True
            )
        bd.execute(delete(Insignia).where(Insignia.id_insignia == insignia.id_insignia))
        _auditar(bd, id_actor, "eliminar", "insignia", id_entidad(id_version, codigo))

    en_transaccion(bd, id_actor, intento, cambio)
