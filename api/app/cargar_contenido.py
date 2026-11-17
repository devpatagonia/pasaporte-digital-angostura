"""Carga en PostgreSQL el mismo contenido_prueba.json que usa la app (decision C3).

Uso (en el contenedor):  python -m app.cargar_contenido [--archivo RUTA]
Por omision lee RUTA_CONTENIDO (en Docker: /contenido/contenido_prueba.json, montado solo lectura).

- Valida el paquete con las reglas de docs/especificacion/03_contenido.md; si falla, no escribe.
- Crea la version con origen = 'archivo' y estado = 'publicada', y pasa la publicada anterior a
  'retirada', todo en UNA transaccion.
- Idempotente por numero de version: si ese numero ya existe, no hace nada.
- Un numero menor que el de la version publicada no se carga (igual que la app: 03_contenido.md).
"""

import argparse
import hashlib
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator
from sqlalchemy import func, select, text, update
from sqlalchemy.orm import Session

from app.bd import fabrica_sesiones
from app.config import obtener_configuracion
from app.errores import traducir_errores
from app.modelos import (
    Desafio,
    Especie,
    Estacion,
    EstacionEspecie,
    Insignia,
    Opcion,
    VersionRecorrido,
)

PATRON_ESTACION = re.compile(r"^EST-\d{2}$")
PATRON_INSIGNIA = re.compile(r"^INS-\d{2}$")
# Clave arbitraria para pg_advisory_xact_lock: dos cargas simultaneas no se pisan.
CLAVE_BLOQUEO_CARGA = 50_001

Texto = Annotated[str, Field(min_length=1)]
Texto80 = Annotated[str, Field(min_length=1, max_length=80)]
Texto120 = Annotated[str, Field(min_length=1, max_length=120)]
Texto200 = Annotated[str, Field(min_length=1, max_length=200)]
Texto300 = Annotated[str, Field(min_length=1, max_length=300)]


class _Modelo(BaseModel):
    # Se ignoran campos que el servidor no guarda (p. ej. "aviso" o "clave" de la especie).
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
    imagen: str | None = Field(default=None, max_length=200)
    licencia_imagen: str | None = Field(default=None, max_length=200)
    especies: list[str]
    desafio: PaqueteDesafio | None = None

    @model_validator(mode="after")
    def _reglas(self) -> Self:
        if self.imagen and not self.licencia_imagen:
            raise ValueError("una imagen de estación requiere «licencia_imagen»")
        if len(set(self.especies)) != len(self.especies):
            raise ValueError("una especie no puede repetirse dentro de la misma estación")
        return self


class PaqueteEspecie(_Modelo):
    clave: Texto
    nombre_comun: Texto80
    nombre_cientifico: Texto120
    grupo: Literal["flora", "fauna"]
    estado_conservacion: str | None = Field(default=None, max_length=40)
    descripcion: Texto
    lugar_observacion: str | None = Field(default=None, max_length=200)
    imagen: str | None = Field(default=None, max_length=200)
    licencia_imagen: str | None = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def _licencia(self) -> Self:
        if self.imagen and not self.licencia_imagen:
            raise ValueError("una imagen de especie requiere «licencia_imagen»")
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
    ]
    umbral: int = Field(gt=0, le=32767)


class Paquete(_Modelo):
    version: PaqueteVersion
    estaciones: list[PaqueteEstacion] = Field(min_length=1)
    especies: list[PaqueteEspecie]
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
            raise ValueError(f"especies referenciadas que no existen: {sorted(faltantes)}")
        sin_estacion = set(claves) - usadas
        if sin_estacion:
            raise ValueError(
                f"especies que no aparecen en ninguna estación: {sorted(sin_estacion)}"
            )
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


class ErrorContenido(ValueError):
    """El paquete no cumple las validaciones; no se escribio nada."""


@dataclass(frozen=True)
class ResultadoCarga:
    resultado: Literal["cargada", "ya_cargada"]
    numero: int
    retirada: int | None = None

    def mensaje(self) -> str:
        if self.resultado == "ya_cargada":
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


def cargar_paquete(bd: Session, datos: object, huella_sha256: str) -> ResultadoCarga:
    """Valida y carga un paquete en una sola transaccion. Confirma solo si todo sale bien."""
    paquete = validar_paquete(datos)
    numero = paquete.version.numero
    try:
        bd.execute(text("SELECT pg_advisory_xact_lock(:clave)"), {"clave": CLAVE_BLOQUEO_CARGA})
        if bd.scalar(select(VersionRecorrido.id_version).where(VersionRecorrido.numero == numero)):
            bd.rollback()
            return ResultadoCarga("ya_cargada", numero)

        publicada = bd.scalar(
            select(VersionRecorrido).where(VersionRecorrido.estado == "publicada")
        )
        if publicada is not None and publicada.numero > numero:
            raise ErrorContenido(
                f"La versión {numero} es menor que la publicada ({publicada.numero}); no se carga."
            )
        retirada = None
        if publicada is not None:
            retirada = publicada.numero
            bd.execute(
                update(VersionRecorrido)
                .where(VersionRecorrido.id_version == publicada.id_version)
                .values(estado="retirada")
            )

        version = VersionRecorrido(
            numero=numero,
            estado="publicada",
            origen="archivo",
            huella_sha256=huella_sha256,
            publicada_en=func.now(),
        )
        bd.add(version)
        bd.flush()

        id_especie: dict[str, int] = {}
        for e in paquete.especies:
            especie = Especie(
                id_version=version.id_version,
                nombre_comun=e.nombre_comun,
                nombre_cientifico=e.nombre_cientifico,
                grupo=e.grupo,
                estado_conservacion=e.estado_conservacion,
                descripcion=e.descripcion,
                lugar_observacion=e.lugar_observacion,
                imagen_ruta=e.imagen,
                licencia_imagen=e.licencia_imagen,
            )
            bd.add(especie)
            bd.flush()
            id_especie[e.clave] = especie.id_especie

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
                imagen_ruta=e.imagen,
                licencia_imagen=e.licencia_imagen,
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
    try:
        datos = json.loads(crudo)
    except json.JSONDecodeError as error:
        raise ErrorContenido(f"{ruta} no es JSON válido (línea {error.lineno}).") from error
    return cargar_paquete(bd, datos, hashlib.sha256(crudo).hexdigest())


def main(argumentos: list[str] | None = None) -> int:
    lector = argparse.ArgumentParser(description="Carga el contenido de prueba en PostgreSQL.")
    lector.add_argument("--archivo", type=Path, default=None, help="Ruta del JSON de contenido")
    args = lector.parse_args(argumentos)
    ruta = args.archivo or Path(obtener_configuracion().ruta_contenido)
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
