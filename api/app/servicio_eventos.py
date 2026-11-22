"""Recepcion idempotente de lotes de eventos (RNF04, RN01, RN02, RN05; decisiones C1 y C5).

Todo el lote corre en UNA transaccion. Cada evento valido se escribe dentro de su propio punto de
guardado (SAVEPOINT): si la base rechaza la fila de dominio (RN02, RN05, insignia repetida), se
deshace solo ese evento y se guarda como 'rechazado' con su motivo, sin tumbar el lote.

Reglas por evento (en este orden):
1. Forma invalida o tipo desconocido -> rechazado solo en la respuesta (no se guarda).
2. Evento de otra sesion -> rechazado solo en la respuesta (no se guarda).
3. uuid_evento ya registrado en OTRA sesion -> rechazado sin escribir nada.
4. uuid_evento ya registrado en esta sesion -> se devuelve lo guardado (aceptado o su motivo).
5. Codigo de estacion, opcion o insignia que no existe en la version de la sesion -> se guarda
   'rechazado' con su motivo.
6. Si no, INSERT ... ON CONFLICT (uuid_evento) DO NOTHING del evento + la fila de dominio.
"""

import uuid
from dataclasses import dataclass, field
from typing import Any

from pydantic import TypeAdapter, ValidationError
from sqlalchemy import Insert, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.errores import ErrorApi, traducir_errores
from app.esquemas import (
    MAXIMO_LOTE,
    Evento,
    EventoCierre,
    EventoInsignia,
    EventoRespuesta,
    EventoVisita,
    Rechazo,
    ResultadoLote,
)
from app.modelos import (
    TIPOS_EVENTO,
    Desafio,
    Estacion,
    EventoSincronizacion,
    Insignia,
    InsigniaObtenida,
    Opcion,
    RespuestaDesafio,
    SesionVisita,
    VersionRecorrido,
    VisitaEstacion,
)

_validador_evento: TypeAdapter[Evento] = TypeAdapter(Evento)
LARGO_MOTIVO = 200


def _recortar(texto: str) -> str:
    return texto if len(texto) <= LARGO_MOTIVO else texto[: LARGO_MOTIVO - 1] + "…"


@dataclass
class _ContenidoVersion:
    """Contenido de la version de la sesion, indexado por sus claves estables (C1)."""

    numero: int
    estaciones: dict[str, int] = field(default_factory=dict)  # codigo -> id_estacion
    desafios: dict[int, int] = field(default_factory=dict)  # id_estacion -> id_desafio
    opciones: dict[tuple[int, int], tuple[int, bool]] = field(default_factory=dict)
    insignias: dict[str, int] = field(default_factory=dict)  # codigo -> id_insignia

    @classmethod
    def cargar(cls, bd: Session, id_version: int) -> "_ContenidoVersion":
        numero = bd.scalar(
            select(VersionRecorrido.numero).where(VersionRecorrido.id_version == id_version)
        )
        contenido = cls(numero=numero or 0)
        for codigo, id_estacion in bd.execute(
            select(Estacion.codigo, Estacion.id_estacion).where(Estacion.id_version == id_version)
        ):
            contenido.estaciones[codigo] = id_estacion
        for id_estacion, id_desafio in bd.execute(
            select(Desafio.id_estacion, Desafio.id_desafio)
            .join(Estacion, Estacion.id_estacion == Desafio.id_estacion)
            .where(Estacion.id_version == id_version)
        ):
            contenido.desafios[id_estacion] = id_desafio
        for id_desafio, orden, id_opcion, es_correcta in bd.execute(
            select(Opcion.id_desafio, Opcion.orden, Opcion.id_opcion, Opcion.es_correcta)
            .join(Desafio, Desafio.id_desafio == Opcion.id_desafio)
            .join(Estacion, Estacion.id_estacion == Desafio.id_estacion)
            .where(Estacion.id_version == id_version)
        ):
            contenido.opciones[(id_desafio, orden)] = (id_opcion, es_correcta)
        for codigo, id_insignia in bd.execute(
            select(Insignia.codigo, Insignia.id_insignia).where(Insignia.id_version == id_version)
        ):
            contenido.insignias[codigo] = id_insignia
        return contenido


@dataclass
class _Resolucion:
    """Resultado de resolver un evento contra el contenido: motivo de rechazo o fila de dominio."""

    motivo: str | None = None
    fila: Insert | None = None
    # Motivo a usar si la base rechaza la fila por una restriccion unica (RN02, RN05...).
    motivos_unicidad: dict[str, str] = field(default_factory=dict)


def _resolver(evento: Evento, sesion: SesionVisita, contenido: _ContenidoVersion) -> _Resolucion:
    version = contenido.numero
    comunes = {"uuid_evento": evento.uuid_evento, "uuid_sesion": sesion.uuid_sesion}

    match evento:
        case EventoVisita(carga=carga):
            id_estacion = contenido.estaciones.get(carga.codigo_estacion)
            if id_estacion is None:
                return _Resolucion(
                    f"La estación {carga.codigo_estacion} no existe en la versión {version}."
                )
            codigo = carga.codigo_estacion
            return _Resolucion(
                fila=insert(VisitaEstacion).values(
                    **comunes, id_estacion=id_estacion, metodo=carga.metodo
                ),
                motivos_unicidad={
                    "uq_visita_sesion_estacion": (
                        f"La estación {codigo} ya fue visitada en esta sesión (RN02)."
                    )
                },
            )

        case EventoRespuesta(carga=carga):
            id_estacion = contenido.estaciones.get(carga.codigo_estacion)
            if id_estacion is None:
                return _Resolucion(
                    f"La estación {carga.codigo_estacion} no existe en la versión {version}."
                )
            id_desafio = contenido.desafios.get(id_estacion)
            if id_desafio is None:
                return _Resolucion(f"La estación {carga.codigo_estacion} no tiene desafío.")
            opcion = contenido.opciones.get((id_desafio, carga.orden_opcion))
            if opcion is None:
                return _Resolucion(
                    f"La opción {carga.orden_opcion} no existe en el desafío de la estación "
                    f"{carga.codigo_estacion}."
                )
            id_opcion, es_correcta = opcion
            return _Resolucion(
                fila=insert(RespuestaDesafio).values(
                    **comunes,
                    id_desafio=id_desafio,
                    id_opcion=id_opcion,
                    es_correcta=es_correcta,  # recalculada por el servidor (Tabla 26)
                    es_primer_intento=carga.es_primer_intento,
                ),
                motivos_unicidad={
                    "uq_primer_intento": (
                        f"Ya hay un primer intento para el desafío de la estación "
                        f"{carga.codigo_estacion} en esta sesión (RN05)."
                    )
                },
            )

        case EventoInsignia(carga=carga):
            id_insignia = contenido.insignias.get(carga.codigo_insignia)
            if id_insignia is None:
                return _Resolucion(
                    f"La insignia {carga.codigo_insignia} no existe en la versión {version}."
                )
            return _Resolucion(
                fila=insert(InsigniaObtenida).values(**comunes, id_insignia=id_insignia),
                motivos_unicidad={
                    "uq_insignia_sesion": (
                        f"La insignia {carga.codigo_insignia} ya fue obtenida en esta sesión."
                    )
                },
            )

        case EventoCierre():
            return _Resolucion()

    raise AssertionError("tipo de evento no contemplado")  # pragma: no cover


def _validar(crudo: Any) -> tuple[Evento | None, str | None, str | None]:
    """Devuelve (evento, uuid tal como llego, motivo de rechazo)."""
    if not isinstance(crudo, dict):
        return None, None, "El evento debe ser un objeto JSON."
    uuid_texto = crudo.get("uuid_evento")
    uuid_texto = uuid_texto[:64] if isinstance(uuid_texto, str) else None
    tipo = crudo.get("tipo")
    if tipo not in TIPOS_EVENTO:
        return None, uuid_texto, "Tipo de evento desconocido."
    try:
        return _validador_evento.validate_python(crudo), uuid_texto, None
    except ValidationError as error:
        errores = traducir_errores(error.errors())
        detalle = "; ".join(f"{e['campo']}: {e['mensaje']}" for e in errores[:3])
        return None, uuid_texto, _recortar(f"Evento inválido: {detalle}.")


def _fila_evento(evento: Evento, estado: str, motivo: str | None) -> Insert:
    return (
        insert(EventoSincronizacion)
        .values(
            uuid_evento=evento.uuid_evento,
            uuid_sesion=evento.uuid_sesion,
            tipo=evento.tipo,
            carga=evento.carga.model_dump(mode="json"),
            ocurrido_en=evento.ocurrido_en,
            estado=estado,
            motivo_rechazo=motivo,
        )
        .on_conflict_do_nothing(index_elements=[EventoSincronizacion.uuid_evento])
        .returning(EventoSincronizacion.uuid_evento)
    )


class _Lote:
    def __init__(self, bd: Session, sesion: SesionVisita):
        self.bd = bd
        self.sesion = sesion
        self.contenido = _ContenidoVersion.cargar(bd, sesion.id_version)
        self.aceptados: list[uuid.UUID] = []
        self.rechazados: list[Rechazo] = []

    def rechazar(self, uuid_texto: str | None, motivo: str) -> None:
        self.rechazados.append(Rechazo(uuid=uuid_texto, motivo=_recortar(motivo)))

    def informar_guardado(self, uuid_evento: uuid.UUID) -> None:
        """Responde con lo que ya esta en la base para este uuid_evento (reenvio)."""
        guardado = self.bd.execute(
            select(
                EventoSincronizacion.uuid_sesion,
                EventoSincronizacion.estado,
                EventoSincronizacion.motivo_rechazo,
            ).where(EventoSincronizacion.uuid_evento == uuid_evento)
        ).one()
        if guardado.uuid_sesion != self.sesion.uuid_sesion:
            self.rechazar(str(uuid_evento), "El uuid_evento ya está registrado en otra sesión.")
        elif guardado.estado == "aceptado":
            self.aceptados.append(uuid_evento)
        else:
            self.rechazar(str(uuid_evento), guardado.motivo_rechazo or "Rechazado.")

    def guardar_rechazo(self, evento: Evento, motivo: str) -> None:
        motivo = _recortar(motivo)
        if self.bd.scalar(_fila_evento(evento, "rechazado", motivo)) is None:
            self.informar_guardado(evento.uuid_evento)  # llego antes por otra peticion
        else:
            self.rechazar(str(evento.uuid_evento), motivo)

    def procesar(self, crudo: Any) -> None:
        evento, uuid_texto, motivo = _validar(crudo)
        if evento is None:
            self.rechazar(uuid_texto, motivo or "Evento inválido.")
            return
        if evento.uuid_sesion != self.sesion.uuid_sesion:
            self.rechazar(uuid_texto, "El evento pertenece a otra sesión.")
            return

        ya_existe = self.bd.scalar(
            select(EventoSincronizacion.uuid_evento).where(
                EventoSincronizacion.uuid_evento == evento.uuid_evento
            )
        )
        if ya_existe is not None:
            self.informar_guardado(evento.uuid_evento)
            return

        resolucion = _resolver(evento, self.sesion, self.contenido)
        if resolucion.motivo is not None:
            self.guardar_rechazo(evento, resolucion.motivo)
            return

        punto = self.bd.begin_nested()
        try:
            if self.bd.scalar(_fila_evento(evento, "aceptado", None)) is None:
                punto.rollback()
                self.informar_guardado(evento.uuid_evento)  # llego antes por otra peticion
                return
            if resolucion.fila is not None:
                self.bd.execute(resolucion.fila)
            punto.commit()
            self.aceptados.append(evento.uuid_evento)
        except IntegrityError as error:
            punto.rollback()
            restriccion = getattr(getattr(error.orig, "diag", None), "constraint_name", None)
            motivo_unico = resolucion.motivos_unicidad.get(restriccion or "")
            if motivo_unico is None:
                raise
            self.guardar_rechazo(evento, motivo_unico)


def procesar_lote(bd: Session, sesion: SesionVisita, cuerpo: Any) -> ResultadoLote:
    """Valida la forma del lote, procesa cada evento y confirma todo en una sola transaccion."""
    if not isinstance(cuerpo, dict) or not isinstance(cuerpo.get("eventos"), list):
        raise ErrorApi(422, "El cuerpo debe ser un objeto con la lista «eventos».")
    extra = set(cuerpo) - {"eventos"}
    if extra:
        raise ErrorApi(422, "El cuerpo solo admite el campo «eventos».")
    eventos = cuerpo["eventos"]
    if len(eventos) > MAXIMO_LOTE:
        raise ErrorApi(413, f"El lote supera el máximo de {MAXIMO_LOTE} eventos.")
    if not eventos:
        raise ErrorApi(422, f"El lote debe tener entre 1 y {MAXIMO_LOTE} eventos.")

    lote = _Lote(bd, sesion)
    for crudo in eventos:
        lote.procesar(crudo)
    bd.commit()
    return ResultadoLote(aceptados=lote.aceptados, rechazados=lote.rechazados)
