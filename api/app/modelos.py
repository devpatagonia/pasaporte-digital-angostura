"""Modelos SQLAlchemy 2 (tipados) de la base central.

Fuente de verdad: docs/Modelo_datos_Pasaporte_Digital.dbml. Las reglas de negocio que la base
puede garantizar van como restricciones con nombre: RN01 (sesion ligada a su version), RN02 (una
visita por sesion y estacion), RN05 (un primer intento por sesion y desafio) y una sola version
publicada. La migracion alembic/versions/0001_esquema_inicial_segun_el_dbml.py crea este esquema;
0002_paquete_de_la_version.py agrega el paquete descargable de cada version,
0003_paquete_obligatorio_al_publicar.py exige que toda version publicada o retirada lo tenga,
0004_administracion_del_panel.py prepara la administracion del panel (etapa 6) y
0005_contenido_en_borrador.py agrega la accion «eliminar», un solo borrador a la vez,
especie.codigo y los triggers que dejan escribir contenido solo en un borrador (parte 6b),
0006_triggers_endurecidos.py los endurece y 0007_revision_y_publicacion.py agrega la accion
«devolver», las observaciones de revision y las transiciones de estado permitidas (parte 6c).
0008_excepcion_delete_solo_observaciones.py limita la excepcion del DELETE sin version,
0009_indicadores_del_encargado.py agrega la accion «consultar» y el indice por fecha de registro
de la sesion (parte 6d, HU18) y 0010_configuracion_centro_pin.py asegura la fila unica y el
formato hexadecimal de configuracion_centro (parte 6g, HU20). 0014_avatar_del_pasaporte.py crea
la tabla avatar (respaldo opcional del avance, 20-12-2026; docs/especificacion/08_avatar.md) y
0015_version_respaldo_avatar.py le agrega version_respaldo (control optimista del respaldo).
"""

import uuid
from collections.abc import Mapping
from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    CHAR,
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    LargeBinary,
    MetaData,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

CONVENCION_NOMBRES = {
    "ix": "ix_%(table_name)s_%(column_0_N_name)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=CONVENCION_NOMBRES)


# ---------------------------------------------------------------------------
# ADMINISTRACION (panel /admin, etapa 6). La migracion 0004 agrega debe_cambiar_contrasena,
# registro_auditoria.resultado, los CHECK de correo, accion y resultado, y el indice por fecha.
# ---------------------------------------------------------------------------
ROLES = ("administrador", "editor", "publicador", "encargado")

# Acciones que admite registro_auditoria.accion (CHECK ck_registro_auditoria_accion, 0009).
ACCIONES_AUDITORIA = (
    "crear",
    "editar",
    "eliminar",
    "publicar",
    "retirar",
    "exportar",
    "acceder",
    "desactivar",
    "reactivar",
    "desbloquear",
    "asignar_rol",
    "quitar_rol",
    "restablecer_contrasena",
    "cambiar_contrasena",
    "cambiar_pin",
    # 0007: el publicador devuelve el borrador con observaciones (sin guardar el texto aqui).
    "devolver",
    # 0009: el encargado consulta los indicadores (solo el periodo y la estacion, sin resultados).
    "consultar",
)
RESULTADOS_AUDITORIA = ("exito", "fallo", "bloqueado", "rechazado")


def _lista_sql(valores: tuple[str, ...]) -> str:
    return ", ".join(f"'{v}'" for v in valores)


class UsuarioAdmin(Base):
    __tablename__ = "usuario_admin"
    __table_args__ = (
        # El correo se guarda normalizado (sin espacios a los lados y en minusculas): asi la
        # unicidad no depende de como se tecleo. El panel y el comando normalizan antes de validar.
        CheckConstraint("correo = lower(btrim(correo))", name="correo_normalizado"),
    )

    id_usuario: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    correo: Mapped[str] = mapped_column(String(120), unique=True)
    hash_contrasena: Mapped[str] = mapped_column(String(200))
    activo: Mapped[bool] = mapped_column(Boolean)
    intentos_fallidos: Mapped[int | None] = mapped_column(SmallInteger)
    bloqueado_hasta: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # true tras crear la cuenta o restablecer su contrasena: hasta cambiarla, el usuario solo
    # puede usar «Cambiar mi contrasena».
    debe_cambiar_contrasena: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))

    # Solo lectura: los roles se asignan y quitan con filas de usuario_rol (y su auditoria).
    roles: Mapped[list["UsuarioRol"]] = relationship(
        foreign_keys="UsuarioRol.id_usuario", viewonly=True, order_by="UsuarioRol.rol"
    )


class UsuarioRol(Base):
    __tablename__ = "usuario_rol"
    __table_args__ = (
        CheckConstraint(
            "rol IN ('administrador', 'editor', 'publicador', 'encargado')", name="rol"
        ),
    )

    id_usuario: Mapped[int] = mapped_column(
        ForeignKey("usuario_admin.id_usuario"), primary_key=True
    )
    rol: Mapped[str] = mapped_column(String(15), primary_key=True)
    asignado_por: Mapped[int] = mapped_column(ForeignKey("usuario_admin.id_usuario"))
    asignado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class RegistroAuditoria(Base):
    """RN10. Nunca guarda el correo tecleado, la contrasena, la IP ni el agente de usuario.

    Se conserva 90 dias (Informe 2, Anexo A): app/auditoria.py purga lo mas antiguo.
    """

    __tablename__ = "registro_auditoria"
    __table_args__ = (
        CheckConstraint(f"accion IN ({_lista_sql(ACCIONES_AUDITORIA)})", name="accion"),
        CheckConstraint(f"resultado IN ({_lista_sql(RESULTADOS_AUDITORIA)})", name="resultado"),
        Index("ix_registro_auditoria_ocurrido_en", "ocurrido_en"),
    )
    # Sin RETURNING de «resultado» al insertar: la carga por archivo sigue funcionando con la base
    # en 0002 o 0003 (paso previo a la 0003, ver api/README.md), donde esa columna no existe.
    __mapper_args__: Mapping[str, Any] = {"eager_defaults": False}

    id_registro: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    id_usuario: Mapped[int | None] = mapped_column(ForeignKey("usuario_admin.id_usuario"))
    accion: Mapped[str] = mapped_column(String)
    entidad: Mapped[str] = mapped_column(String)
    id_entidad: Mapped[str] = mapped_column(String)
    ocurrido_en: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    resultado: Mapped[str] = mapped_column(String(10), server_default="exito")

    usuario: Mapped[UsuarioAdmin | None] = relationship(viewonly=True)


class ConfiguracionCentro(Base):
    __tablename__ = "configuracion_centro"
    __table_args__ = (
        # A lo sumo una fila en configuracion_centro (migracion 0010, HU20).
        Index("uq_configuracion_centro_unica", text("(true)"), unique=True),
        CheckConstraint("pin_reinicio_hash ~ '^[0-9a-f]{64}$'", name="hash_hex"),
        CheckConstraint("pin_sal ~ '^[0-9a-f]{32}$'", name="sal_hex"),
    )

    id_config: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    pin_reinicio_hash: Mapped[str] = mapped_column(CHAR(64))
    pin_sal: Mapped[str] = mapped_column(CHAR(32))
    actualizado_por: Mapped[int] = mapped_column(ForeignKey("usuario_admin.id_usuario"))
    actualizado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True))


# ---------------------------------------------------------------------------
# CONTENIDO VERSIONADO
# ---------------------------------------------------------------------------
class VersionRecorrido(Base):
    __tablename__ = "version_recorrido"
    __table_args__ = (
        CheckConstraint("estado IN ('borrador', 'publicada', 'retirada')", name="estado"),
        CheckConstraint("origen IN ('panel', 'archivo')", name="origen"),
        # Con origen = panel: hay creador; publicada o retirada exige publicador distinto.
        CheckConstraint("origen = 'archivo' OR id_creador IS NOT NULL", name="creador_panel"),
        CheckConstraint(
            "origen = 'archivo' OR estado = 'borrador' OR id_publicador IS NOT NULL",
            name="publicador_panel",
        ),
        CheckConstraint(
            "origen = 'archivo' OR id_publicador IS NULL OR id_publicador <> id_creador",
            name="separacion_funciones",
        ),
        Index(
            "uq_version_recorrido_publicada",
            "estado",
            unique=True,
            postgresql_where=text("estado = 'publicada'"),
        ),
        # A lo sumo un borrador a la vez (migracion 0005).
        Index(
            "uq_version_recorrido_borrador",
            "estado",
            unique=True,
            postgresql_where=text("estado = 'borrador'"),
        ),
        # El paquete que se entrega coincide byte a byte con su huella y su tamano (lo
        # garantiza la base, no solo el comando de carga).
        CheckConstraint(
            "(paquete IS NULL AND tamano_bytes IS NULL) OR "
            "(paquete IS NOT NULL AND tamano_bytes IS NOT NULL AND huella_sha256 IS NOT NULL "
            "AND tamano_bytes = octet_length(paquete) "
            "AND huella_sha256 = encode(sha256(paquete), 'hex'))",
            name="paquete",
        ),
        # Solo un borrador puede no tener paquete: lo que se publica (o se retiro) siempre se
        # puede descargar (migracion 0003).
        CheckConstraint(
            "estado = 'borrador' OR "
            "(paquete IS NOT NULL AND huella_sha256 IS NOT NULL AND tamano_bytes IS NOT NULL)",
            name="paquete_publicada",
        ),
    )

    id_version: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    numero: Mapped[int] = mapped_column(Integer, unique=True)
    estado: Mapped[str] = mapped_column(String(10))
    huella_sha256: Mapped[str | None] = mapped_column(CHAR(64))
    # Bytes exactos del JSON de contenido que se sirven en /versiones/{numero}/paquete. Diferido:
    # solo se lee cuando se entrega el paquete, nunca al consultar la version vigente.
    paquete: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)
    tamano_bytes: Mapped[int | None] = mapped_column(Integer)
    origen: Mapped[str] = mapped_column(String(7))
    id_creador: Mapped[int | None] = mapped_column(ForeignKey("usuario_admin.id_usuario"))
    id_publicador: Mapped[int | None] = mapped_column(ForeignKey("usuario_admin.id_usuario"))
    publicada_en: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ObservacionRevision(Base):
    """Observacion del publicador al devolver un borrador (SP2.2, migracion 0007).

    Solo existe mientras la version es borrador (trigger tg_observacion_revision_solo_en_borrador):
    publicar la borra en la misma transaccion y descartar el borrador, en cascada. La auditoria
    registra la accion «devolver» sin el texto.
    """

    __tablename__ = "observacion_revision"
    __table_args__ = (
        CheckConstraint("btrim(texto) <> ''", name="texto"),
        Index("ix_observacion_revision_id_version", "id_version"),
    )

    id_observacion: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    id_version: Mapped[int] = mapped_column(
        ForeignKey("version_recorrido.id_version", ondelete="CASCADE")
    )
    id_autor: Mapped[int] = mapped_column(ForeignKey("usuario_admin.id_usuario"))
    texto: Mapped[str] = mapped_column(String(2000))
    creada_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ImagenContenido(Base):
    """Almacen de imagenes de contenido deduplicadas por SHA-256 (parte 6f, RNF12, migracion 0011).

    Inmutable (trigger tg_imagen_contenido_inmutable impide UPDATE). Las claves foraneas desde
    estacion y especie son RESTRICT: solo se borra cuando ninguna version la referencia.
    """

    __tablename__ = "imagen_contenido"
    __table_args__ = (
        CheckConstraint("sha256 ~ '^[0-9a-f]{64}$'", name="sha256_hex"),
        CheckConstraint("tipo_mime IN ('image/jpeg', 'image/webp', 'image/png')", name="tipo_mime"),
        CheckConstraint("tamano_bytes > 0 AND tamano_bytes <= 307200", name="tamano"),
        CheckConstraint(
            "octet_length(datos) = tamano_bytes AND sha256 = encode(sha256(datos), 'hex')",
            name="datos",
        ),
    )

    sha256: Mapped[str] = mapped_column(CHAR(64), primary_key=True)
    # Diferido: las consultas de metadatos o 304 nunca cargan los bytes binarios.
    datos: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
    tipo_mime: Mapped[str] = mapped_column(String(20))
    tamano_bytes: Mapped[int] = mapped_column(Integer)
    creada_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


_CK_IMAGEN_METADATOS = (
    "(imagen_sha256 IS NULL AND imagen_ruta IS NULL AND licencia_imagen IS NULL "
    "AND origen_imagen IS NULL AND texto_alternativo IS NULL) OR "
    "(imagen_sha256 IS NOT NULL AND licencia_imagen IS NOT NULL "
    "AND origen_imagen IS NOT NULL AND texto_alternativo IS NOT NULL "
    "AND btrim(licencia_imagen) <> '' AND btrim(origen_imagen) <> '' "
    "AND btrim(texto_alternativo) <> '')"
)


class Estacion(Base):
    __tablename__ = "estacion"
    __table_args__ = (
        UniqueConstraint("id_version", "codigo"),
        UniqueConstraint("id_version", "orden"),
        CheckConstraint("orden > 0", name="orden"),
        CheckConstraint("pos_x BETWEEN 0 AND 100 AND pos_y BETWEEN 0 AND 100", name="posicion"),
        CheckConstraint("imagen_ruta IS NULL OR licencia_imagen IS NOT NULL", name="licencia"),
        CheckConstraint(_CK_IMAGEN_METADATOS, name="imagen_metadatos"),
        Index("ix_estacion_imagen_sha256", "imagen_sha256"),
    )

    id_estacion: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    id_version: Mapped[int] = mapped_column(ForeignKey("version_recorrido.id_version"))
    codigo: Mapped[str] = mapped_column(String(12))
    nombre: Mapped[str] = mapped_column(String(80))
    tema: Mapped[str] = mapped_column(String(80))
    orden: Mapped[int] = mapped_column(SmallInteger)
    pos_x: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    pos_y: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    autoguiada: Mapped[bool] = mapped_column(Boolean)
    texto: Mapped[str] = mapped_column(Text)
    fuente: Mapped[str] = mapped_column(String(300))
    imagen_ruta: Mapped[str | None] = mapped_column(String(200))
    imagen_sha256: Mapped[str | None] = mapped_column(
        CHAR(64), ForeignKey("imagen_contenido.sha256")
    )
    licencia_imagen: Mapped[str | None] = mapped_column(String(200))
    origen_imagen: Mapped[str | None] = mapped_column(String(200))
    texto_alternativo: Mapped[str | None] = mapped_column(String(200))


class Especie(Base):
    __tablename__ = "especie"
    __table_args__ = (
        UniqueConstraint("id_version", "codigo"),
        CheckConstraint("grupo IN ('flora', 'fauna')", name="grupo"),
        CheckConstraint("imagen_ruta IS NULL OR licencia_imagen IS NOT NULL", name="licencia"),
        CheckConstraint(_CK_IMAGEN_METADATOS, name="imagen_metadatos"),
        Index("ix_especie_id_version", "id_version"),
        Index("ix_especie_imagen_sha256", "imagen_sha256"),
    )

    id_especie: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    id_version: Mapped[int] = mapped_column(ForeignKey("version_recorrido.id_version"))
    # Clave estable ESP-NN (la «clave» del paquete), unica en la version (migracion 0005).
    codigo: Mapped[str] = mapped_column(String(12))
    nombre_comun: Mapped[str] = mapped_column(String(80))
    nombre_cientifico: Mapped[str] = mapped_column(String(120))
    grupo: Mapped[str] = mapped_column(String(5))
    estado_conservacion: Mapped[str | None] = mapped_column(String(40))
    descripcion: Mapped[str] = mapped_column(Text)
    lugar_observacion: Mapped[str | None] = mapped_column(String(200))
    imagen_ruta: Mapped[str | None] = mapped_column(String(200))
    imagen_sha256: Mapped[str | None] = mapped_column(
        CHAR(64), ForeignKey("imagen_contenido.sha256")
    )
    licencia_imagen: Mapped[str | None] = mapped_column(String(200))
    origen_imagen: Mapped[str | None] = mapped_column(String(200))
    texto_alternativo: Mapped[str | None] = mapped_column(String(200))


class EstacionEspecie(Base):
    __tablename__ = "estacion_especie"

    id_estacion: Mapped[int] = mapped_column(ForeignKey("estacion.id_estacion"), primary_key=True)
    id_especie: Mapped[int] = mapped_column(ForeignKey("especie.id_especie"), primary_key=True)


class Desafio(Base):
    __tablename__ = "desafio"

    id_desafio: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    # UNIQUE: un desafio por estacion; los eventos lo identifican por el codigo de su estacion.
    id_estacion: Mapped[int] = mapped_column(ForeignKey("estacion.id_estacion"), unique=True)
    enunciado: Mapped[str] = mapped_column(String(300))
    retroalimentacion: Mapped[str] = mapped_column(Text)


class Opcion(Base):
    __tablename__ = "opcion"
    __table_args__ = (
        UniqueConstraint("id_desafio", "orden"),
        CheckConstraint("orden > 0", name="orden"),
        # A lo sumo una correcta por desafio (que haya exactamente una se valida al cargar).
        Index(
            "uq_opcion_correcta",
            "id_desafio",
            unique=True,
            postgresql_where=text("es_correcta"),
        ),
    )

    id_opcion: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    id_desafio: Mapped[int] = mapped_column(ForeignKey("desafio.id_desafio"))
    orden: Mapped[int] = mapped_column(SmallInteger)
    texto: Mapped[str] = mapped_column(String(200))
    es_correcta: Mapped[bool] = mapped_column(Boolean)


class Insignia(Base):
    __tablename__ = "insignia"
    __table_args__ = (
        UniqueConstraint("id_version", "codigo"),
        CheckConstraint(
            # rondas_superadas y plumas_obtenidas: migracion 0012; vuelo_perfecto, racha_maxima
            # y gran_travesia: migracion 0013 (19-12-2026).
            "tipo_regla IN ('estaciones_visitadas', 'recorrido_completo', "
            "'especies_descubiertas', 'desafios_respondidos', "
            "'rondas_superadas', 'plumas_obtenidas', "
            "'vuelo_perfecto', 'racha_maxima', 'gran_travesia')",
            name="tipo_regla",
        ),
        CheckConstraint("umbral > 0", name="umbral"),
    )

    id_insignia: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    id_version: Mapped[int] = mapped_column(ForeignKey("version_recorrido.id_version"))
    codigo: Mapped[str] = mapped_column(String(12))
    nombre: Mapped[str] = mapped_column(String(80))
    descripcion: Mapped[str] = mapped_column(String(200))
    tipo_regla: Mapped[str] = mapped_column(String(30))
    umbral: Mapped[int] = mapped_column(SmallInteger)


# ---------------------------------------------------------------------------
# DATOS DE LA VISITA (anonimos; sin IP, sin agente de usuario, sin token en claro)
# ---------------------------------------------------------------------------
class SesionVisita(Base):
    __tablename__ = "sesion_visita"
    __table_args__ = (
        CheckConstraint("plataforma IN ('android', 'ios')", name="plataforma"),
        # creada_en define el mes de la sesion en los indicadores (HU18, migracion 0009).
        Index("ix_sesion_visita_creada_en", "creada_en"),
    )

    uuid_sesion: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    # RN01: la sesion queda ligada a una version existente.
    id_version: Mapped[int] = mapped_column(ForeignKey("version_recorrido.id_version"))
    token_hash: Mapped[str] = mapped_column(CHAR(64), unique=True)
    plataforma: Mapped[str] = mapped_column(String(10))
    version_app: Mapped[str] = mapped_column(String(20))
    version_aviso: Mapped[str] = mapped_column(String(10))
    creada_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


TIPOS_EVENTO = ("visita_estacion", "respuesta_desafio", "insignia_obtenida", "cierre_sesion")


class EventoSincronizacion(Base):
    __tablename__ = "evento_sincronizacion"
    __table_args__ = (
        CheckConstraint(
            "tipo IN ('visita_estacion', 'respuesta_desafio', 'insignia_obtenida', "
            "'cierre_sesion')",
            name="tipo",
        ),
        CheckConstraint("estado IN ('aceptado', 'rechazado')", name="estado"),
        CheckConstraint(
            "(estado = 'aceptado' AND motivo_rechazo IS NULL) OR "
            "(estado = 'rechazado' AND motivo_rechazo IS NOT NULL)",
            name="motivo",
        ),
        Index("ix_evento_sincronizacion_uuid_sesion", "uuid_sesion"),
    )

    uuid_evento: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    uuid_sesion: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("sesion_visita.uuid_sesion", ondelete="CASCADE")
    )
    tipo: Mapped[str] = mapped_column(String(30))
    carga: Mapped[dict[str, Any]] = mapped_column(JSONB)
    ocurrido_en: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    recibido_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    estado: Mapped[str] = mapped_column(String(10))
    motivo_rechazo: Mapped[str | None] = mapped_column(String(200))


class VisitaEstacion(Base):
    __tablename__ = "visita_estacion"
    __table_args__ = (
        # RN02: una visita por sesion y estacion.
        UniqueConstraint("uuid_sesion", "id_estacion", name="uq_visita_sesion_estacion"),
        CheckConstraint("metodo IN ('qr', 'manual')", name="metodo"),
    )

    uuid_evento: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("evento_sincronizacion.uuid_evento", ondelete="CASCADE"), primary_key=True
    )
    uuid_sesion: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("sesion_visita.uuid_sesion", ondelete="CASCADE")
    )
    id_estacion: Mapped[int] = mapped_column(ForeignKey("estacion.id_estacion"))
    metodo: Mapped[str] = mapped_column(String(6))


class RespuestaDesafio(Base):
    __tablename__ = "respuesta_desafio"
    __table_args__ = (
        # RN05: solo un primer intento por sesion y desafio.
        Index(
            "uq_primer_intento",
            "uuid_sesion",
            "id_desafio",
            unique=True,
            postgresql_where=text("es_primer_intento"),
        ),
    )

    uuid_evento: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("evento_sincronizacion.uuid_evento", ondelete="CASCADE"), primary_key=True
    )
    uuid_sesion: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("sesion_visita.uuid_sesion", ondelete="CASCADE")
    )
    id_desafio: Mapped[int] = mapped_column(ForeignKey("desafio.id_desafio"))
    id_opcion: Mapped[int] = mapped_column(ForeignKey("opcion.id_opcion"))
    es_correcta: Mapped[bool] = mapped_column(Boolean)
    es_primer_intento: Mapped[bool] = mapped_column(Boolean)


class InsigniaObtenida(Base):
    __tablename__ = "insignia_obtenida"
    __table_args__ = (UniqueConstraint("uuid_sesion", "id_insignia", name="uq_insignia_sesion"),)

    uuid_evento: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("evento_sincronizacion.uuid_evento", ondelete="CASCADE"), primary_key=True
    )
    uuid_sesion: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("sesion_visita.uuid_sesion", ondelete="CASCADE")
    )
    id_insignia: Mapped[int] = mapped_column(ForeignKey("insignia.id_insignia"))


# ---------------------------------------------------------------------------
# AVATAR DEL PASAPORTE (opcional, 20-12-2026; docs/especificacion/08_avatar.md, migracion 0014)
# Sin relacion con sesion_visita ni con los eventos: no toca indicadores ni RN11. Sin IP ni datos
# personales; del codigo de recuperacion solo se guarda su SHA-256.
# ---------------------------------------------------------------------------
ICONOS_AVATAR = ("huala", "garza", "martin_pescador", "perdiz", "turca", "yeco")


class Avatar(Base):
    __tablename__ = "avatar"
    __table_args__ = (
        CheckConstraint(f"icono IN ({_lista_sql(ICONOS_AVATAR)})", name="icono"),
        CheckConstraint("char_length(apodo) BETWEEN 3 AND 40", name="apodo"),
        CheckConstraint("codigo_sha256 ~ '^[0-9a-f]{64}$'", name="codigo_hex"),
        CheckConstraint("version_contenido IS NULL OR version_contenido >= 1", name="version"),
        CheckConstraint(
            "respaldo IS NULL OR jsonb_typeof(respaldo) = 'object'", name="respaldo_objeto"
        ),
        # El respaldo, su version y su fecha se fijan juntos (PUT /avatares/respaldo).
        CheckConstraint(
            "(respaldo IS NULL AND version_contenido IS NULL AND actualizado_en IS NULL) OR "
            "(respaldo IS NOT NULL AND version_contenido IS NOT NULL "
            "AND actualizado_en IS NOT NULL)",
            name="respaldo_completo",
        ),
        # Cuenta los respaldos aceptados: 0 sin respaldo, >= 1 con respaldo (migracion 0015).
        CheckConstraint(
            "(respaldo IS NULL AND version_respaldo = 0) OR "
            "(respaldo IS NOT NULL AND version_respaldo >= 1)",
            name="version_respaldo",
        ),
    )

    id_avatar: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    apodo: Mapped[str] = mapped_column(Text)
    icono: Mapped[str] = mapped_column(Text)
    codigo_sha256: Mapped[str] = mapped_column(CHAR(64), unique=True)
    respaldo: Mapped[dict[str, Any] | None] = mapped_column(JSONB, deferred=True)
    version_contenido: Mapped[int | None] = mapped_column(Integer)
    creado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    actualizado_en: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    version_respaldo: Mapped[int] = mapped_column(Integer, server_default=text("0"), default=0)
