"""Contenido de una version leido de la base, su serializacion canonica y sus huellas (parte 6b).

- `leer_version` arma el agregado de una version (estaciones con su desafio, opciones y especies;
  especies; insignias) con pocas consultas y sin tocar el paquete guardado.
- `serializar` lo deja en el MISMO formato del paquete (03_contenido.md, el de
  contenido_prueba.json), sin «aviso» ni el «estado» de prueba de la version: estaciones por orden,
  especies e insignias por codigo, opciones por orden y especies de cada estacion por codigo. Ordena
  ella misma: el resultado no depende del orden de las filas ni de sus id. La completitud
  (app/contenido_completitud.py) la valida igual que la carga por archivo (validar_paquete).
- `generar_paquete` = canonico(serializar(contenido)): el PAQUETE CANONICO UNICO (decision C1 de
  la parte 6c). Lo guardan la carga por archivo y la publicacion del panel, asi el mismo contenido
  da siempre los mismos bytes (y la misma huella), venga de donde venga. Las versiones cargadas
  antes (v3 y v4 de la base de desarrollo) conservan los bytes de su archivo.
- Las huellas son SHA-256 de la serializacion canonica (JSON con claves ordenadas, sin espacios y
  UTF-8): la de toda la version confirma el descarte y la publicacion (solo se publica lo
  revisado); las de una estacion (con su desafio, opciones y especies), una especie o una insignia
  detectan la edicion simultanea en el panel.
Nada de esto escribe en la base ni en los registros.
"""

import hashlib
import json
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modelos import (
    Desafio,
    Especie,
    Estacion,
    EstacionEspecie,
    ImagenContenido,
    Insignia,
    Opcion,
    VersionRecorrido,
)

# RNF12: paquete de contenido de 80 MB o menos. Mismo limite que la app
# (movil/src/dominio/actualizacion.ts, TAMANO_MAXIMO_PAQUETE = 80 * 1024 * 1024): lo que se
# publica, la app lo acepta.
TAMANO_MAXIMO_PAQUETE = 80 * 1024 * 1024


class ErrorContenido(ValueError):
    """El paquete no cumple las validaciones (o hay un borrador); no se escribio nada.

    El mensaje va en espanol y no repite el texto del contenido.
    """


class ErrorPaqueteGrande(ErrorContenido):
    """El paquete generado supera TAMANO_MAXIMO_PAQUETE (RNF12)."""


@dataclass(frozen=True)
class OpcionLeida:
    orden: int
    texto: str
    es_correcta: bool


@dataclass(frozen=True)
class DesafioLeido:
    enunciado: str
    retroalimentacion: str
    opciones: tuple[OpcionLeida, ...]


@dataclass(frozen=True)
class ImagenLeida:
    sha256: str
    tamano_bytes: int
    tipo_mime: str


@dataclass(frozen=True)
class EstacionLeida:
    id_estacion: int
    codigo: str
    orden: int
    nombre: str
    tema: str
    autoguiada: bool
    pos_x: Decimal
    pos_y: Decimal
    texto: str
    fuente: str
    imagen_ruta: str | None
    licencia_imagen: str | None
    especies: tuple[str, ...]  # codigos, ordenados
    desafio: DesafioLeido | None
    imagen_sha256: str | None = None
    origen_imagen: str | None = None
    texto_alternativo: str | None = None


@dataclass(frozen=True)
class EspecieLeida:
    id_especie: int
    codigo: str
    nombre_comun: str
    nombre_cientifico: str
    grupo: str
    estado_conservacion: str | None
    descripcion: str
    lugar_observacion: str | None
    imagen_ruta: str | None
    licencia_imagen: str | None
    imagen_sha256: str | None = None
    origen_imagen: str | None = None
    texto_alternativo: str | None = None


@dataclass(frozen=True)
class InsigniaLeida:
    id_insignia: int
    codigo: str
    nombre: str
    descripcion: str
    tipo_regla: str
    umbral: int


@dataclass(frozen=True)
class ContenidoVersion:
    id_version: int
    numero: int
    estado: str
    origen: str
    id_creador: int | None
    publicada_en: datetime | None
    estaciones: tuple[EstacionLeida, ...]  # por orden (y codigo)
    especies: tuple[EspecieLeida, ...]  # por codigo
    insignias: tuple[InsigniaLeida, ...]  # por codigo
    imagenes: tuple[ImagenLeida, ...] = ()  # manifiesto ordenado por sha256

    def estacion(self, codigo: str) -> EstacionLeida | None:
        return next((e for e in self.estaciones if e.codigo == codigo), None)

    def especie(self, codigo: str) -> EspecieLeida | None:
        return next((e for e in self.especies if e.codigo == codigo), None)

    def insignia(self, codigo: str) -> InsigniaLeida | None:
        return next((i for i in self.insignias if i.codigo == codigo), None)

    def imagen(self, sha256: str) -> ImagenLeida | None:
        return next((i for i in self.imagenes if i.sha256 == sha256), None)

    def estaciones_con_especie(self, codigo: str) -> tuple[str, ...]:
        return tuple(e.codigo for e in self.estaciones if codigo in e.especies)

    def tamano_imagenes_bytes(self) -> int:
        return sum(i.tamano_bytes for i in self.imagenes)


def leer_version(bd: Session, id_version: int) -> ContenidoVersion | None:
    """El contenido de una version (o None si no existe). Solo lectura."""
    version = bd.execute(
        select(
            VersionRecorrido.id_version,
            VersionRecorrido.numero,
            VersionRecorrido.estado,
            VersionRecorrido.origen,
            VersionRecorrido.id_creador,
            VersionRecorrido.publicada_en,
        ).where(VersionRecorrido.id_version == id_version)
    ).one_or_none()
    if version is None:
        return None

    especies = [
        EspecieLeida(
            id_especie=e.id_especie,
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
        for e in bd.scalars(select(Especie).where(Especie.id_version == id_version))
    ]
    codigo_especie = {e.id_especie: e.codigo for e in especies}

    filas_estacion = list(bd.scalars(select(Estacion).where(Estacion.id_version == id_version)))
    ids = [e.id_estacion for e in filas_estacion]
    relaciones: dict[int, list[str]] = {}
    for id_estacion, id_especie in bd.execute(
        select(EstacionEspecie.id_estacion, EstacionEspecie.id_especie).where(
            EstacionEspecie.id_estacion.in_(ids)
        )
    ):
        # Una relacion con una especie de otra version no deberia existir (trigger 0005); si
        # existiera, se muestra con un codigo que no esta en la version y la completitud lo marca.
        relaciones.setdefault(id_estacion, []).append(codigo_especie.get(id_especie, "?"))
    desafios = {
        d.id_estacion: d for d in bd.scalars(select(Desafio).where(Desafio.id_estacion.in_(ids)))
    }
    opciones: dict[int, list[OpcionLeida]] = {}
    for o in bd.scalars(
        select(Opcion).where(Opcion.id_desafio.in_([d.id_desafio for d in desafios.values()]))
    ):
        opciones.setdefault(o.id_desafio, []).append(OpcionLeida(o.orden, o.texto, o.es_correcta))

    estaciones = []
    for e in filas_estacion:
        desafio = desafios.get(e.id_estacion)
        estaciones.append(
            EstacionLeida(
                id_estacion=e.id_estacion,
                codigo=e.codigo,
                orden=e.orden,
                nombre=e.nombre,
                tema=e.tema,
                autoguiada=e.autoguiada,
                pos_x=e.pos_x,
                pos_y=e.pos_y,
                texto=e.texto,
                fuente=e.fuente,
                imagen_ruta=e.imagen_ruta,
                imagen_sha256=e.imagen_sha256,
                licencia_imagen=e.licencia_imagen,
                origen_imagen=e.origen_imagen,
                texto_alternativo=e.texto_alternativo,
                especies=tuple(sorted(relaciones.get(e.id_estacion, []))),
                desafio=None
                if desafio is None
                else DesafioLeido(
                    enunciado=desafio.enunciado,
                    retroalimentacion=desafio.retroalimentacion,
                    opciones=tuple(
                        sorted(opciones.get(desafio.id_desafio, []), key=lambda o: o.orden)
                    ),
                ),
            )
        )
    insignias = [
        InsigniaLeida(i.id_insignia, i.codigo, i.nombre, i.descripcion, i.tipo_regla, i.umbral)
        for i in bd.scalars(select(Insignia).where(Insignia.id_version == id_version))
    ]
    shas = sorted(
        {
            s
            for s in (
                *(e.imagen_sha256 for e in estaciones),
                *(s.imagen_sha256 for s in especies),
            )
            if s is not None
        }
    )
    imagenes: list[ImagenLeida] = []
    if shas:
        filas_img = bd.execute(
            select(
                ImagenContenido.sha256,
                ImagenContenido.tamano_bytes,
                ImagenContenido.tipo_mime,
            )
            .where(ImagenContenido.sha256.in_(shas))
            .order_by(ImagenContenido.sha256)
        ).all()
        imagenes = [
            ImagenLeida(sha256=f.sha256, tamano_bytes=f.tamano_bytes, tipo_mime=f.tipo_mime)
            for f in filas_img
        ]
    return ContenidoVersion(
        id_version=version.id_version,
        numero=version.numero,
        estado=version.estado,
        origen=version.origen,
        id_creador=version.id_creador,
        publicada_en=version.publicada_en,
        estaciones=tuple(sorted(estaciones, key=lambda e: (e.orden, e.codigo))),
        especies=tuple(sorted(especies, key=lambda e: e.codigo)),
        insignias=tuple(sorted(insignias, key=lambda i: i.codigo)),
        imagenes=tuple(imagenes),
    )


# ---------------------------------------------------------------------------
# Serializacion canonica (formato del paquete)
# ---------------------------------------------------------------------------
def _numero(valor: Decimal) -> float:
    # numeric(5,2) -> numero JSON, como en el paquete (12.5, 46.0).
    return float(valor)


def serializar_desafio(desafio: DesafioLeido | None) -> dict[str, Any] | None:
    if desafio is None:
        return None
    return {
        "enunciado": desafio.enunciado,
        "retroalimentacion": desafio.retroalimentacion,
        "opciones": [
            {"orden": o.orden, "texto": o.texto, "es_correcta": o.es_correcta}
            for o in sorted(desafio.opciones, key=lambda o: o.orden)
        ],
    }


def serializar_estacion(estacion: EstacionLeida) -> dict[str, Any]:
    return {
        "codigo": estacion.codigo,
        "orden": estacion.orden,
        "nombre": estacion.nombre,
        "tema": estacion.tema,
        "autoguiada": estacion.autoguiada,
        "pos_x": _numero(estacion.pos_x),
        "pos_y": _numero(estacion.pos_y),
        "texto": estacion.texto,
        "fuente": estacion.fuente,
        "imagen": estacion.imagen_sha256,
        "licencia_imagen": estacion.licencia_imagen,
        "origen_imagen": estacion.origen_imagen,
        "texto_alternativo": estacion.texto_alternativo,
        "especies": sorted(estacion.especies),
        "desafio": serializar_desafio(estacion.desafio),
    }


def serializar_especie(especie: EspecieLeida) -> dict[str, Any]:
    return {
        "clave": especie.codigo,
        "nombre_comun": especie.nombre_comun,
        "nombre_cientifico": especie.nombre_cientifico,
        "grupo": especie.grupo,
        "estado_conservacion": especie.estado_conservacion,
        "descripcion": especie.descripcion,
        "lugar_observacion": especie.lugar_observacion,
        "imagen": especie.imagen_sha256,
        "licencia_imagen": especie.licencia_imagen,
        "origen_imagen": especie.origen_imagen,
        "texto_alternativo": especie.texto_alternativo,
    }


def serializar_imagen(imagen: ImagenLeida) -> dict[str, Any]:
    return {
        "sha256": imagen.sha256,
        "tamano_bytes": imagen.tamano_bytes,
        "tipo_mime": imagen.tipo_mime,
    }


def serializar_insignia(insignia: InsigniaLeida) -> dict[str, Any]:
    return {
        "codigo": insignia.codigo,
        "nombre": insignia.nombre,
        "descripcion": insignia.descripcion,
        "tipo_regla": insignia.tipo_regla,
        "umbral": insignia.umbral,
    }


def serializar(contenido: ContenidoVersion) -> dict[str, Any]:
    """La version en el formato del paquete (sin «aviso» ni el «estado» de prueba).

    Ordena aqui (estaciones por orden y codigo; especies e insignias por codigo; imagenes por
    sha256; opciones por orden; especies de cada estacion por codigo): el resultado no depende del
    orden en que llegaron las filas ni de sus id.
    """
    estaciones = sorted(contenido.estaciones, key=lambda e: (e.orden, e.codigo))
    return {
        "version": {"numero": contenido.numero},
        "estaciones": [serializar_estacion(e) for e in estaciones],
        "especies": [
            serializar_especie(e) for e in sorted(contenido.especies, key=lambda e: e.codigo)
        ],
        "imagenes": [
            serializar_imagen(i) for i in sorted(contenido.imagenes, key=lambda i: i.sha256)
        ],
        "insignias": [
            serializar_insignia(i) for i in sorted(contenido.insignias, key=lambda i: i.codigo)
        ],
    }


def canonico(datos: Any) -> bytes:
    """JSON canonico: claves ordenadas, sin espacios, UTF-8 (no ASCII escapado).

    Sin BOM y sin saltos de linea: un salto dentro de un texto queda escapado (\\n).
    """
    return json.dumps(
        datos, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).encode("utf-8")


MENSAJE_NO_CODIFICABLE = (
    "El contenido tiene caracteres que no se pueden guardar en UTF-8; no se generó el paquete."
)


def generar_paquete(contenido: ContenidoVersion) -> bytes:
    """El paquete canonico unico: canonico(serializar(contenido)).

    Un texto que no se puede codificar en UTF-8 (surrogates) es un error de contenido, con un
    mensaje que no repite el texto. El tope de 80 MB y validar_paquete los aplica quien publica
    (app/cargar_contenido.py, paquete_publicable).
    """
    try:
        return canonico(serializar(contenido))
    except UnicodeEncodeError:
        raise ErrorContenido(MENSAJE_NO_CODIFICABLE) from None


def huella_de(datos: Any) -> str:
    return hashlib.sha256(canonico(datos)).hexdigest()


def huella_version(contenido: ContenidoVersion) -> str:
    return huella_de(serializar(contenido))


def huella_estacion(estacion: EstacionLeida) -> str:
    return huella_de({"estacion": serializar_estacion(estacion)})


def huella_especie(especie: EspecieLeida) -> str:
    return huella_de({"especie": serializar_especie(especie)})


def huella_insignia(insignia: InsigniaLeida) -> str:
    return huella_de({"insignia": serializar_insignia(insignia)})
