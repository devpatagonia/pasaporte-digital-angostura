"""Carga en PostgreSQL el mismo contenido_prueba.json que usa la app (decision C3).

Uso (en el contenedor):  python -m app.cargar_contenido [--ruta RUTA]   (--archivo es sinonimo)
Por omision lee RUTA_CONTENIDO (en Docker: /contenido/contenido_prueba.json, montado solo lectura).

- Valida el paquete con las reglas de docs/especificacion/03_contenido.md; si falla, no escribe.
- Todo en UNA transaccion: crea la version con origen = 'archivo' como 'borrador', inserta su
  contenido (estaciones, especies, desafios, opciones e insignias) y AL FINAL pasa la publicada
  anterior a 'retirada' (sigue disponible por su numero) y esta a 'publicada'. Asi el contenido se
  escribe solo mientras la version es borrador, como exige la base desde la migracion 0005.
- RN10: en esa misma transaccion deja en registro_auditoria «retirar» (si habia una publicada) y
  «publicar», con id_usuario nulo (herramienta de despliegue, sin usuario del panel), como el
  panel. Si la carga falla, no queda auditoria.
- Guarda como paquete descargable el PAQUETE CANONICO de lo que quedo en la base
  (generar_paquete(leer_version(...)), app/contenido.py; decision C1 de la parte 6c), con su SHA-256
  y su tamano: el mismo que arma la publicacion del panel para el mismo contenido. La API sirve esos
  bytes tal cual (GET /api/v1/versiones/{numero}/paquete), sin regenerarlos. El paquete pasa por
  validar_paquete y por el tope de 80 MB (RNF12) antes de publicarse (paquete_publicable).
- Las posiciones del mapa (pos_x, pos_y) admiten a lo mas 2 decimales, como en el panel: la base
  guarda numeric(5,2) y nunca se redondea en silencio.
- Idempotente por numero de version: si ese numero ya existe publicado o retirado, no hace nada.
  Si el contenido del archivo (sin «aviso» ni «estado», con las listas ordenadas) no es el mismo
  que el de esa version, lo avisa (huella distinta). Excepcion: si se cargo antes de la migracion
  0002 (sin paquete) y el archivo tiene la misma huella, guarda sus bytes como paquete (la huella
  de esas versiones se calculo sobre el archivo). Es el paso previo a la migracion 0003, que exige
  paquete en toda version publicada o retirada; solo ocurre con la base en 0002.
- Convivencia con el panel (R1, parte 6b): despues de esa comprobacion, si existe un borrador
  (cualquiera, tambien uno con el mismo numero) la carga falla con salida 1 y no cambia nada: hay
  que publicarlo o descartarlo en el panel. Crear un borrador toma el mismo pg_advisory_xact_lock.
- Un numero menor que el de la version publicada no se carga (igual que la app: 03_contenido.md).
"""

import argparse
import hashlib
import json
import re
import sys
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from typing import Annotated, Literal, Self

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    ValidationError,
    field_validator,
    model_validator,
)
from sqlalchemy import func, select, text, update
from sqlalchemy.orm import Session

from app import contenido as modulo_contenido
from app.bd import fabrica_sesiones
from app.config import obtener_configuracion
from app.contenido import (
    ContenidoVersion,
    DesafioLeido,
    ErrorContenido,
    ErrorPaqueteGrande,
    EspecieLeida,
    EstacionLeida,
    ImagenLeida,
    InsigniaLeida,
    OpcionLeida,
    generar_paquete,
    leer_version,
)
from app.errores import traducir_errores
from app.imagenes import (
    PATRON_SHA256,
    TAMANO_MAXIMO_IMAGEN,
    ErrorImagen,
    guardar_imagen,
    ruta_de_imagen,
    validar_y_sanear,
)
from app.modelos import (
    Desafio,
    Especie,
    Estacion,
    EstacionEspecie,
    ImagenContenido,
    Insignia,
    Opcion,
    RegistroAuditoria,
    VersionRecorrido,
)
from app.redaccion import lista_codigos, segun_numero

# Digitos ASCII: \d tambien acepta otros digitos Unicode (p. ej. «EST-٠١») en el motor de
# Pydantic. Los usa Field(pattern=...), donde $ es el fin del texto (no admite un salto final).
PATRON_ESTACION = re.compile(r"^EST-[0-9]{2}$")
PATRON_INSIGNIA = re.compile(r"^INS-[0-9]{2}$")
# La clave de la especie se guarda como especie.codigo (migracion 0005).
PATRON_ESPECIE = re.compile(r"^ESP-[0-9]{2}$")
# Clave arbitraria para pg_advisory_xact_lock: dos cargas simultaneas no se pisan.
CLAVE_BLOQUEO_CARGA = 50_001

Texto = Annotated[str, Field(min_length=1)]
Texto80 = Annotated[str, Field(min_length=1, max_length=80)]
Texto120 = Annotated[str, Field(min_length=1, max_length=120)]
Texto200 = Annotated[str, Field(min_length=1, max_length=200)]
Texto300 = Annotated[str, Field(min_length=1, max_length=300)]


class _Modelo(BaseModel):
    # Se ignoran campos que el servidor no guarda (p. ej. el "aviso" del paquete).
    model_config = ConfigDict(extra="ignore")


class PaqueteVersion(_Modelo):
    numero: int = Field(gt=0)
    estado: str | None = None  # «PRUEBA» en el JSON: no es un estado del servidor.


class PaqueteOpcion(_Modelo):
    orden: int = Field(ge=1)
    texto: Texto200
    es_correcta: bool


class PaqueteDesafio(_Modelo):
    enunciado: Texto300
    retroalimentacion: Texto
    opciones: list[PaqueteOpcion]

    @model_validator(mode="after")
    def _opciones(self) -> Self:
        if not 3 <= len(self.opciones) <= 4:
            raise ValueError("cada desafío debe tener 3 o 4 opciones")
        if sum(o.es_correcta for o in self.opciones) != 1:
            raise ValueError("cada desafío debe tener exactamente una opción correcta")
        ordenes = sorted(o.orden for o in self.opciones)
        if ordenes != list(range(1, len(self.opciones) + 1)):
            raise ValueError("el «orden» de las opciones debe ser 1..N sin repetir")
        return self


class PaqueteImagen(_Modelo):
    sha256: str = Field(pattern=PATRON_SHA256.pattern, min_length=64, max_length=64)
    tamano_bytes: int = Field(ge=1, le=TAMANO_MAXIMO_IMAGEN)
    tipo_mime: Literal["image/jpeg", "image/webp", "image/png"]


def _validar_metadatos_imagen(
    imagen: str | None,
    licencia: str | None,
    origen: str | None,
    alternativo: str | None,
    quien: str,
) -> None:
    if imagen is not None:
        if not licencia or not licencia.strip():
            raise ValueError(f"una imagen de {quien} requiere «licencia_imagen»")
        if not origen or not origen.strip():
            raise ValueError(f"una imagen de {quien} requiere «origen_imagen»")
        if not alternativo or not alternativo.strip():
            raise ValueError(f"una imagen de {quien} requiere «texto_alternativo»")
    elif licencia is not None or origen is not None or alternativo is not None:
        raise ValueError(f"no puede indicar metadatos de imagen sin «imagen» en {quien}")


class PaqueteEstacion(_Modelo):
    codigo: str = Field(pattern=PATRON_ESTACION.pattern, max_length=12)
    orden: int = Field(ge=1)
    nombre: Texto80
    tema: Texto80
    autoguiada: bool
    pos_x: float = Field(ge=0, le=100)
    pos_y: float = Field(ge=0, le=100)
    texto: Texto
    fuente: Texto300
    imagen: str | None = Field(
        default=None, pattern=PATRON_SHA256.pattern, min_length=64, max_length=64
    )
    licencia_imagen: str | None = Field(default=None, max_length=200)
    origen_imagen: str | None = Field(default=None, max_length=200)
    texto_alternativo: str | None = Field(default=None, max_length=200)
    especies: list[str]
    desafio: PaqueteDesafio | None = None

    @field_validator("pos_x", "pos_y")
    @classmethod
    def _dos_decimales(cls, valor: float) -> float:
        # numeric(5,2) en la base: con mas decimales se redondearia en silencio (como en el panel,
        # app/contenido_campos.py, se rechaza). repr da el decimal mas corto que lee el JSON.
        if Decimal(repr(valor)).as_tuple().exponent < -2:  # type: ignore[operator]
            raise ValueError("admite a lo más 2 decimales (no se redondea)")
        return valor

    @model_validator(mode="after")
    def _reglas(self) -> Self:
        _validar_metadatos_imagen(
            self.imagen,
            self.licencia_imagen,
            self.origen_imagen,
            self.texto_alternativo,
            "estación",
        )
        if len(set(self.especies)) != len(self.especies):
            raise ValueError("una especie no puede repetirse dentro de la misma estación")
        return self


class PaqueteEspecie(_Modelo):
    clave: str = Field(pattern=PATRON_ESPECIE.pattern, max_length=12)
    nombre_comun: Texto80
    nombre_cientifico: Texto120
    grupo: Literal["flora", "fauna"]
    estado_conservacion: str | None = Field(default=None, max_length=40)
    descripcion: Texto
    lugar_observacion: str | None = Field(default=None, max_length=200)
    imagen: str | None = Field(
        default=None, pattern=PATRON_SHA256.pattern, min_length=64, max_length=64
    )
    licencia_imagen: str | None = Field(default=None, max_length=200)
    origen_imagen: str | None = Field(default=None, max_length=200)
    texto_alternativo: str | None = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def _licencia(self) -> Self:
        _validar_metadatos_imagen(
            self.imagen,
            self.licencia_imagen,
            self.origen_imagen,
            self.texto_alternativo,
            "especie",
        )
        return self


class PaqueteInsignia(_Modelo):
    codigo: str = Field(pattern=PATRON_INSIGNIA.pattern, max_length=12)
    nombre: Texto80
    descripcion: Texto200
    tipo_regla: Literal[
        "estaciones_visitadas",
        "recorrido_completo",
        "especies_descubiertas",
        "desafios_respondidos",
        "rondas_superadas",
        "plumas_obtenidas",
        "vuelo_perfecto",
        "racha_maxima",
        "gran_travesia",
    ]
    umbral: int = Field(gt=0, le=32767)


class Paquete(_Modelo):
    version: PaqueteVersion
    estaciones: list[PaqueteEstacion] = Field(min_length=1)
    especies: list[PaqueteEspecie]
    imagenes: list[PaqueteImagen] = Field(default_factory=list)
    insignias: list[PaqueteInsignia]

    @model_validator(mode="after")
    def _reglas_cruzadas(self) -> Self:
        codigos = [e.codigo for e in self.estaciones]
        if len(set(codigos)) != len(codigos):
            raise ValueError("los códigos de estación deben ser únicos")
        if sorted(e.orden for e in self.estaciones) != list(range(1, len(self.estaciones) + 1)):
            raise ValueError("el «orden» de las estaciones debe ser 1..N sin repetir")
        claves = [e.clave for e in self.especies]
        if len(set(claves)) != len(claves):
            raise ValueError("las claves de especie deben ser únicas")
        usadas = {clave for e in self.estaciones for clave in e.especies}
        faltantes = usadas - set(claves)
        if faltantes:
            inicio = segun_numero(
                len(faltantes),
                "especie referenciada que no existe",
                "especies referenciadas que no existen",
            )
            raise ValueError(f"{inicio}: {lista_codigos(sorted(faltantes))}")
        sin_estacion = set(claves) - usadas
        if sin_estacion:
            inicio = segun_numero(
                len(sin_estacion),
                "especie que no aparece en ninguna estación",
                "especies que no aparecen en ninguna estación",
            )
            raise ValueError(f"{inicio}: {lista_codigos(sorted(sin_estacion))}")
        shas_manifiesto = [img.sha256 for img in self.imagenes]
        if len(set(shas_manifiesto)) != len(shas_manifiesto):
            raise ValueError("las huellas SHA-256 en «imagenes» deben ser únicas")
        referenciadas = {
            s
            for s in (
                *(e.imagen for e in self.estaciones),
                *(s.imagen for s in self.especies),
            )
            if s is not None
        }
        en_manifiesto = set(shas_manifiesto)
        if referenciadas - en_manifiesto:
            raise ValueError("hay imágenes referenciadas que no figuran en «imagenes»")
        if en_manifiesto - referenciadas:
            raise ValueError("hay imágenes en «imagenes» que no usa ninguna estación ni especie")
        codigos_insignia = [i.codigo for i in self.insignias]
        if len(set(codigos_insignia)) != len(codigos_insignia):
            raise ValueError("los códigos de insignia deben ser únicos")
        for insignia in self.insignias:
            if insignia.tipo_regla == "recorrido_completo" and insignia.umbral != len(codigos):
                raise ValueError(
                    f"la insignia {insignia.codigo} (recorrido_completo) debe tener umbral "
                    f"{len(codigos)}, el total de estaciones"
                )
        return self


def mensaje_hay_borrador(numero: int) -> str:
    return (
        f"Hay un borrador del panel (versión {numero}). Publíquelo o descártelo en el panel "
        "antes de cargar un archivo. No se cambió nada."
    )


@dataclass(frozen=True)
class ResultadoCarga:
    resultado: Literal["cargada", "ya_cargada", "paquete_guardado"]
    numero: int
    retirada: int | None = None
    # Solo con "ya_cargada": el archivo trae el mismo numero pero otro contenido.
    huella_distinta: bool = False

    def mensaje(self) -> str:
        if self.resultado == "paquete_guardado":
            return (
                f"La versión {self.numero} ya estaba cargada; se guardó su paquete para descarga."
            )
        if self.resultado == "ya_cargada":
            if self.huella_distinta:
                return (
                    f"La versión {self.numero} ya estaba cargada con otro contenido (huella "
                    "distinta); no se hizo nada. Para publicar cambios, suba el número de versión."
                )
            return f"La versión {self.numero} ya estaba cargada; no se hizo nada."
        extra = f" La versión {self.retirada} quedó retirada." if self.retirada else ""
        return f"Versión {self.numero} cargada y publicada.{extra}"


def validar_paquete(datos: object) -> Paquete:
    try:
        return Paquete.model_validate(datos)
    except ValidationError as error:
        detalle = "; ".join(
            f"{e['campo']}: {e['mensaje']}" for e in traducir_errores(error.errors())
        )
        raise ErrorContenido(f"Contenido inválido: {detalle}") from error


def leer_json(crudo: bytes) -> object:
    """El paquete se sirve como application/json; charset=utf-8: debe ser UTF-8 sin BOM."""
    if crudo.startswith(b"\xef\xbb\xbf"):
        raise ErrorContenido("El archivo tiene BOM; guárdelo en UTF-8 sin BOM.")
    try:
        return json.loads(crudo.decode("utf-8"))
    except UnicodeDecodeError as error:
        raise ErrorContenido("El archivo no está en UTF-8.") from error
    except json.JSONDecodeError as error:
        raise ErrorContenido(f"El archivo no es JSON válido (línea {error.lineno}).") from error


def contenido_de_paquete(paquete: Paquete) -> ContenidoVersion:
    """El contenido de un paquete validado, como lo leeria leer_version una vez guardado.

    Sirve para comparar un archivo con una version ya cargada por su contenido (no por sus bytes):
    generar_paquete de ambos coincide si y solo si el contenido es el mismo. Las posiciones pasan
    por Decimal como en la columna numeric(5,2) (el paquete ya admite a lo mas 2 decimales).
    """
    mimes = {img.sha256: img.tipo_mime for img in paquete.imagenes}
    return ContenidoVersion(
        id_version=0,
        numero=paquete.version.numero,
        estado="",
        origen="archivo",
        id_creador=None,
        publicada_en=None,
        estaciones=tuple(
            EstacionLeida(
                id_estacion=0,
                codigo=e.codigo,
                orden=e.orden,
                nombre=e.nombre,
                tema=e.tema,
                autoguiada=e.autoguiada,
                pos_x=Decimal(repr(e.pos_x)),
                pos_y=Decimal(repr(e.pos_y)),
                texto=e.texto,
                fuente=e.fuente,
                imagen_ruta=ruta_de_imagen(e.imagen, mimes[e.imagen]) if e.imagen else None,
                imagen_sha256=e.imagen,
                licencia_imagen=e.licencia_imagen,
                origen_imagen=e.origen_imagen,
                texto_alternativo=e.texto_alternativo,
                especies=tuple(e.especies),
                desafio=None
                if e.desafio is None
                else DesafioLeido(
                    enunciado=e.desafio.enunciado,
                    retroalimentacion=e.desafio.retroalimentacion,
                    opciones=tuple(
                        OpcionLeida(o.orden, o.texto, o.es_correcta) for o in e.desafio.opciones
                    ),
                ),
            )
            for e in paquete.estaciones
        ),
        especies=tuple(
            EspecieLeida(
                id_especie=0,
                codigo=s.clave,
                nombre_comun=s.nombre_comun,
                nombre_cientifico=s.nombre_cientifico,
                grupo=s.grupo,
                estado_conservacion=s.estado_conservacion,
                descripcion=s.descripcion,
                lugar_observacion=s.lugar_observacion,
                imagen_ruta=ruta_de_imagen(s.imagen, mimes[s.imagen]) if s.imagen else None,
                imagen_sha256=s.imagen,
                licencia_imagen=s.licencia_imagen,
                origen_imagen=s.origen_imagen,
                texto_alternativo=s.texto_alternativo,
            )
            for s in paquete.especies
        ),
        insignias=tuple(
            InsigniaLeida(0, i.codigo, i.nombre, i.descripcion, i.tipo_regla, i.umbral)
            for i in paquete.insignias
        ),
        imagenes=tuple(
            ImagenLeida(i.sha256, i.tamano_bytes, i.tipo_mime)
            for i in sorted(paquete.imagenes, key=lambda i: i.sha256)
        ),
    )


def mensaje_paquete_grande(tamano: int) -> str:
    megas = modulo_contenido.TAMANO_MAXIMO_PAQUETE // (1024 * 1024)
    return (
        f"El paquete con sus imágenes pesa {tamano / (1024 * 1024):.1f} MB y supera el máximo de "
        f"{megas} MB (RNF12). No se publicó nada."
    )


def paquete_publicable(contenido: ContenidoVersion) -> bytes:
    """El paquete canonico listo para publicar: generar_paquete, validar_paquete y tope de 80 MB.

    El tope de 80 MB (RNF12) suma el JSON canonico y los bytes de todas las imagenes unicas de la
    version. Lo usan la carga por archivo y la publicacion del panel (app/servicio_publicacion.py).
    """
    paquete = generar_paquete(contenido)
    tamano_total = len(paquete) + contenido.tamano_imagenes_bytes()
    if tamano_total > modulo_contenido.TAMANO_MAXIMO_PAQUETE:
        raise ErrorPaqueteGrande(mensaje_paquete_grande(tamano_total))
    validar_paquete(leer_json(paquete))
    return paquete


def _asegurar_imagenes_en_bd(
    bd: Session, paquete: Paquete, directorio_imagenes: Path | None
) -> dict[str, str]:
    """Verifica o carga en imagen_contenido todas las imagenes declaradas en el manifiesto."""
    mimes: dict[str, str] = {img.sha256: img.tipo_mime for img in paquete.imagenes}
    if not paquete.imagenes:
        return mimes
    existentes = {
        fila.sha256: (fila.tamano_bytes, fila.tipo_mime)
        for fila in bd.execute(
            select(
                ImagenContenido.sha256,
                ImagenContenido.tamano_bytes,
                ImagenContenido.tipo_mime,
            ).where(ImagenContenido.sha256.in_(list(mimes)))
        ).all()
    }
    faltantes: list[PaqueteImagen] = []
    for img in paquete.imagenes:
        actual = existentes.get(img.sha256)
        if actual is None:
            faltantes.append(img)
        elif actual != (img.tamano_bytes, img.tipo_mime):
            raise ErrorContenido(
                "El manifiesto de imágenes no coincide con los metadatos guardados para "
                f"{img.sha256[:12]}."
            )
    if not faltantes:
        return mimes

    carpeta = directorio_imagenes or (
        Path(obtener_configuracion().ruta_contenido).parent / "imagenes"
    )
    archivos_por_sha: dict[str, Path] = {}
    if carpeta.is_dir():
        for archivo in sorted(carpeta.iterdir()):
            if archivo.is_file():
                crudo = archivo.read_bytes()
                archivos_por_sha[hashlib.sha256(crudo).hexdigest()] = archivo

    for img in faltantes:
        ruta_img = archivos_por_sha.get(img.sha256)
        if ruta_img is None:
            raise ErrorContenido(
                f"Falta el archivo binario de la imagen {img.sha256[:12]} en {carpeta}."
            )
        try:
            crudo = ruta_img.read_bytes()
            imagen = validar_y_sanear(crudo, permitir_metadatos=False)
        except ErrorImagen as error:
            raise ErrorContenido(f"Imagen inválida ({img.sha256[:12]}): {error}") from error
        if (
            hashlib.sha256(crudo).hexdigest() != img.sha256
            or imagen.tamano_bytes != img.tamano_bytes
            or imagen.tipo_mime != img.tipo_mime
        ):
            raise ErrorContenido(
                f"La imagen {ruta_img.name} no coincide con el manifiesto ({img.sha256[:12]})."
            )
        guardar_imagen(bd, imagen)
    bd.flush()
    return mimes


def cargar_paquete(
    bd: Session, crudo: bytes, *, directorio_imagenes: Path | None = None
) -> ResultadoCarga:
    """Valida y carga un paquete (bytes del JSON) en una sola transaccion.

    Queda como paquete descargable el paquete canonico de lo guardado (paquete_publicable), con su
    SHA-256 y su tamano. Confirma solo si todo sale bien.
    """
    paquete = validar_paquete(leer_json(crudo))
    numero = paquete.version.numero
    try:
        bd.execute(text("SELECT pg_advisory_xact_lock(:clave)"), {"clave": CLAVE_BLOQUEO_CARGA})
        existente = bd.execute(
            select(
                VersionRecorrido.id_version,
                VersionRecorrido.estado,
                VersionRecorrido.huella_sha256,
                VersionRecorrido.tamano_bytes,
            ).where(VersionRecorrido.numero == numero)
        ).one_or_none()
        # Primero la idempotencia: un numero ya publicado (o retirado) no se vuelve a cargar.
        if existente is not None and existente.estado in ("publicada", "retirada"):
            huella_archivo = hashlib.sha256(crudo).hexdigest()
            if existente.tamano_bytes is None:
                # Cargada antes de la migracion 0002 (sin paquete): solo ocurre con la base aun en
                # 0002 (desde la 0003 la base no admite ese estado, y en 0002 a 0004 no existe
                # especie.codigo, que leer_version necesita). Su huella se calculo sobre los bytes
                # del archivo: con el mismo archivo se guardan esos bytes, tal cual.
                if existente.huella_sha256 == huella_archivo:
                    bd.execute(
                        update(VersionRecorrido)
                        .where(VersionRecorrido.id_version == existente.id_version)
                        .values(paquete=crudo, tamano_bytes=len(crudo))
                    )
                    bd.commit()
                    return ResultadoCarga("paquete_guardado", numero)
                bd.rollback()
                return ResultadoCarga("ya_cargada", numero, huella_distinta=True)
            # Se compara el contenido (sin «aviso» ni «estado», listas ordenadas), no los bytes:
            # una version cargada antes de la parte 6c guarda los bytes de su archivo y una de
            # despues, el paquete canonico. Con los mismos bytes no hace falta leer nada.
            distinta = False
            if existente.huella_sha256 != huella_archivo:
                guardada = leer_version(bd, existente.id_version)
                distinta = guardada is None or generar_paquete(guardada) != generar_paquete(
                    contenido_de_paquete(paquete)
                )
            bd.rollback()
            return ResultadoCarga("ya_cargada", numero, huella_distinta=distinta)

        # Luego, el borrador del panel (R1): mientras exista uno, la carga no cambia nada. Crear un
        # borrador toma el mismo bloqueo (CLAVE_BLOQUEO_CARGA), asi que no hay carrera entre ambos.
        borrador = bd.scalar(
            select(VersionRecorrido.numero).where(VersionRecorrido.estado == "borrador")
        )
        if borrador is not None:
            raise ErrorContenido(mensaje_hay_borrador(borrador))

        publicada = bd.scalar(
            select(VersionRecorrido).where(VersionRecorrido.estado == "publicada")
        )
        if publicada is not None and publicada.numero > numero:
            raise ErrorContenido(
                f"La versión {numero} es menor que la publicada ({publicada.numero}); no se carga."
            )

        # Primero como borrador: el contenido solo se escribe en una version en borrador. El
        # paquete se genera al final, de lo que quedo guardado.
        version = VersionRecorrido(numero=numero, estado="borrador", origen="archivo")
        bd.add(version)
        bd.flush()

        mimes = _asegurar_imagenes_en_bd(bd, paquete, directorio_imagenes)

        id_especie: dict[str, int] = {}
        for dato in paquete.especies:
            especie = Especie(
                id_version=version.id_version,
                codigo=dato.clave,
                nombre_comun=dato.nombre_comun,
                nombre_cientifico=dato.nombre_cientifico,
                grupo=dato.grupo,
                estado_conservacion=dato.estado_conservacion,
                descripcion=dato.descripcion,
                lugar_observacion=dato.lugar_observacion,
                imagen_ruta=(
                    ruta_de_imagen(dato.imagen, mimes[dato.imagen]) if dato.imagen else None
                ),
                imagen_sha256=dato.imagen,
                licencia_imagen=dato.licencia_imagen,
                origen_imagen=dato.origen_imagen,
                texto_alternativo=dato.texto_alternativo,
            )
            bd.add(especie)
            bd.flush()
            id_especie[dato.clave] = especie.id_especie

        for e in paquete.estaciones:
            estacion = Estacion(
                id_version=version.id_version,
                codigo=e.codigo,
                nombre=e.nombre,
                tema=e.tema,
                orden=e.orden,
                pos_x=e.pos_x,
                pos_y=e.pos_y,
                autoguiada=e.autoguiada,
                texto=e.texto,
                fuente=e.fuente,
                imagen_ruta=ruta_de_imagen(e.imagen, mimes[e.imagen]) if e.imagen else None,
                imagen_sha256=e.imagen,
                licencia_imagen=e.licencia_imagen,
                origen_imagen=e.origen_imagen,
                texto_alternativo=e.texto_alternativo,
            )
            bd.add(estacion)
            bd.flush()
            for clave in e.especies:
                bd.add(
                    EstacionEspecie(id_estacion=estacion.id_estacion, id_especie=id_especie[clave])
                )
            if e.desafio is not None:
                desafio = Desafio(
                    id_estacion=estacion.id_estacion,
                    enunciado=e.desafio.enunciado,
                    retroalimentacion=e.desafio.retroalimentacion,
                )
                bd.add(desafio)
                bd.flush()
                for o in e.desafio.opciones:
                    bd.add(
                        Opcion(
                            id_desafio=desafio.id_desafio,
                            orden=o.orden,
                            texto=o.texto,
                            es_correcta=o.es_correcta,
                        )
                    )

        for i in paquete.insignias:
            bd.add(
                Insignia(
                    id_version=version.id_version,
                    codigo=i.codigo,
                    nombre=i.nombre,
                    descripcion=i.descripcion,
                    tipo_regla=i.tipo_regla,
                    umbral=i.umbral,
                )
            )
        bd.flush()

        # El paquete canonico de lo guardado (el mismo que arma el panel para este contenido).
        guardada = leer_version(bd, version.id_version)
        assert guardada is not None
        canonico = paquete_publicable(guardada)

        # Al final, en la misma transaccion: se retira la publicada anterior y se publica esta.
        retirada = None
        if publicada is not None:
            retirada = publicada.numero
            bd.execute(
                update(VersionRecorrido)
                .where(VersionRecorrido.id_version == publicada.id_version)
                .values(estado="retirada")
            )
            # RN10 (M3): retirar tambien queda auditado, sin usuario, como lo hace el panel.
            bd.add(
                RegistroAuditoria(
                    id_usuario=None,
                    accion="retirar",
                    entidad="version_recorrido",
                    id_entidad=str(publicada.id_version),
                    ocurrido_en=func.now(),
                )
            )
        bd.execute(
            update(VersionRecorrido)
            .where(VersionRecorrido.id_version == version.id_version)
            .values(
                estado="publicada",
                huella_sha256=hashlib.sha256(canonico).hexdigest(),
                paquete=canonico,
                tamano_bytes=len(canonico),
                publicada_en=func.now(),
            )
        )
        # RN10: la publicacion queda auditada en la misma transaccion (now() es la hora de inicio
        # de la transaccion, asi que ocurrido_en = publicada_en). Sin usuario: carga por archivo.
        bd.add(
            RegistroAuditoria(
                id_usuario=None,
                accion="publicar",
                entidad="version_recorrido",
                id_entidad=str(version.id_version),
                ocurrido_en=func.now(),
            )
        )
        bd.commit()
        return ResultadoCarga("cargada", numero, retirada)
    except BaseException:
        bd.rollback()
        raise


def cargar_archivo(bd: Session, ruta: Path) -> ResultadoCarga:
    try:
        crudo = ruta.read_bytes()
    except OSError as error:
        raise ErrorContenido(f"No se pudo leer {ruta}: {error.strerror}") from error
    return cargar_paquete(bd, crudo, directorio_imagenes=ruta.parent / "imagenes")


def main(argumentos: list[str] | None = None) -> int:
    lector = argparse.ArgumentParser(description="Carga un JSON de contenido en PostgreSQL.")
    lector.add_argument(
        "--ruta",
        "--archivo",
        dest="ruta",
        type=Path,
        default=None,
        help="Ruta del JSON de contenido (por omisión, RUTA_CONTENIDO)",
    )
    args = lector.parse_args(argumentos)
    ruta = args.ruta or Path(obtener_configuracion().ruta_contenido)
    with fabrica_sesiones()() as bd:
        try:
            resultado = cargar_archivo(bd, ruta)
        except ErrorContenido as error:
            print(str(error), file=sys.stderr)
            return 1
    print(resultado.mensaje())
    return 0


if __name__ == "__main__":
    sys.exit(main())
