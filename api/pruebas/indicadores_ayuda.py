"""Ayudantes de las pruebas de indicadores (HU18, parte 6d).

Arman versiones, sesiones y eventos directamente con SQL en la base de PRUEBAS (cada escritura
pasa antes por exigir_base_de_pruebas): asi cada prueba fija creada_en (el mes de la sesion) y el
contenido de cada version (RN01) sin depender del reloj. Las filas de visita y respuesta se
escriben junto con su evento «aceptado», como lo hace app/servicio_eventos.py; un rechazo deja
solo el evento «rechazado». El flujo real por la API se prueba aparte (test_indicadores_calculo.py
y test_panel_indicadores.py).
"""

import json
import secrets
import uuid
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.panel.formato import ZONA_CHILE
from app.servicio_indicadores import (
    Crudo,
    Mes,
    Periodo,
    _calcular_entre,
    _leer_en_transaccion,
    calcular_en_transaccion,
)
from pruebas.contenido_ayuda import vaciar_todo
from pruebas.guardia_base import exigir_base_de_pruebas

CODIGOS_8 = tuple(f"EST-{n:02d}" for n in range(1, 9))
# Ocho estaciones; la octava (guiada) sin desafio, como el contenido de prueba.
ESTACIONES_8 = tuple((c, c != "EST-08") for c in CODIGOS_8)
OCURRIDO_EN = datetime(2026, 11, 17, 12, 0, tzinfo=UTC)


def en_chile(anio: int, mes: int, dia: int, hora: int = 12, minuto: int = 0, **kw: int) -> datetime:
    """Un momento en hora de Chile (fold=1 elige la segunda hora repetida al volver al invierno)."""
    fold = kw.pop("fold", 0)
    return datetime(anio, mes, dia, hora, minuto, tzinfo=ZONA_CHILE, fold=fold, **kw)


def periodo(mes: Mes) -> Periodo:
    return Periodo(mes, provisional=False)


class Datos:
    def __init__(self, bd: Session) -> None:
        self.bd = bd
        self._numero = 100

    def _ejecutar(self, sql: str, **parametros: object) -> object:
        exigir_base_de_pruebas(self.bd)
        resultado = self.bd.execute(text(sql), parametros)
        return resultado

    def version(
        self,
        estaciones: Sequence[tuple[str, bool]] = ESTACIONES_8,
        estado: str = "publicada",
        insignias: Sequence[str] = (),
        especies: Mapping[str, Sequence[str]] | None = None,
    ) -> int:
        """Una version con esas estaciones (codigo, con desafio). Retira la publicada anterior.

        Cada desafio tiene dos opciones: la 1 correcta y la 2 incorrecta. `insignias`: codigos
        INS-NN de la version (tablero, Fase 4b). `especies`: codigo de estacion -> codigos ESP-NN
        que se ven en ella (vista general, RN06); una especie puede estar en varias estaciones.
        """
        self._numero += 1
        self._ejecutar(
            "UPDATE version_recorrido SET estado = 'retirada' WHERE estado = 'publicada'"
        )
        id_version = self._ejecutar(
            "INSERT INTO version_recorrido (numero, estado, origen) "
            "VALUES (:n, 'borrador', 'archivo') RETURNING id_version",
            n=self._numero,
        ).scalar_one()  # type: ignore[attr-defined]
        for orden, (codigo, con_desafio) in enumerate(estaciones, start=1):
            id_estacion = self._ejecutar(
                "INSERT INTO estacion (id_version, codigo, nombre, tema, orden, pos_x, pos_y, "
                "autoguiada, texto, fuente) VALUES (:v, :c, '[PRUEBA] n', '[PRUEBA] t', :o, 1, 1, "
                "true, '[PRUEBA] x', '[PRUEBA] f') RETURNING id_estacion",
                v=id_version,
                c=codigo,
                o=orden,
            ).scalar_one()  # type: ignore[attr-defined]
            if con_desafio:
                id_desafio = self._ejecutar(
                    "INSERT INTO desafio (id_estacion, enunciado, retroalimentacion) "
                    "VALUES (:e, '[PRUEBA] e', '[PRUEBA] r') RETURNING id_desafio",
                    e=id_estacion,
                ).scalar_one()  # type: ignore[attr-defined]
                for orden_opcion in (1, 2):
                    self._ejecutar(
                        "INSERT INTO opcion (id_desafio, orden, texto, es_correcta) "
                        "VALUES (:d, :o, '[PRUEBA] o', :c)",
                        d=id_desafio,
                        o=orden_opcion,
                        c=orden_opcion == 1,
                    )
        for codigo in insignias:
            self._ejecutar(
                "INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, "
                "umbral) "
                "VALUES (:v, :c, :n, '[PRUEBA] d', 'estaciones_visitadas', 1)",
                v=id_version,
                c=codigo,
                n=f"[PRUEBA] {codigo}",
            )
        for codigo_estacion, codigos_especie in (especies or {}).items():
            for codigo_especie in codigos_especie:
                self._ejecutar(
                    "INSERT INTO especie (id_version, codigo, nombre_comun, nombre_cientifico, "
                    "grupo, descripcion) VALUES (:v, :c, '[PRUEBA] n', '[PRUEBA] c', 'flora', "
                    "'[PRUEBA] d') ON CONFLICT (id_version, codigo) DO NOTHING",
                    v=id_version,
                    c=codigo_especie,
                )
                self._ejecutar(
                    "INSERT INTO estacion_especie (id_estacion, id_especie) "
                    "SELECT e.id_estacion, esp.id_especie FROM estacion e JOIN especie esp "
                    "ON esp.id_version = e.id_version AND esp.codigo = :ce "
                    "WHERE e.id_version = :v AND e.codigo = :c",
                    v=id_version,
                    c=codigo_estacion,
                    ce=codigo_especie,
                )
        self._ejecutar(
            "UPDATE version_recorrido SET estado = 'publicada', paquete = 'x'::bytea, "
            "tamano_bytes = 1, huella_sha256 = encode(sha256('x'::bytea), 'hex') "
            "WHERE id_version = :v",
            v=id_version,
        )
        if estado == "retirada":
            self._ejecutar(
                "UPDATE version_recorrido SET estado = 'retirada' WHERE id_version = :v",
                v=id_version,
            )
        self.bd.commit()
        return id_version

    def sesion(self, id_version: int, creada_en: datetime) -> str:
        uuid_sesion = str(uuid.uuid4())
        self._ejecutar(
            "INSERT INTO sesion_visita (uuid_sesion, id_version, token_hash, plataforma, "
            "version_app, version_aviso, creada_en) VALUES (:u, :v, :t, 'android', '0.5.0', "
            "'v1', :c)",
            u=uuid_sesion,
            v=id_version,
            t=secrets.token_hex(32),
            c=creada_en,
        )
        self.bd.commit()
        return uuid_sesion

    def _evento(self, uuid_sesion: str, tipo: str, carga: dict, estado: str = "aceptado") -> str:
        uuid_evento = str(uuid.uuid4())
        self._ejecutar(
            "INSERT INTO evento_sincronizacion (uuid_evento, uuid_sesion, tipo, carga, "
            "ocurrido_en, estado, motivo_rechazo) VALUES (:e, :s, :t, CAST(:c AS jsonb), :o, "
            ":estado, :motivo)",
            e=uuid_evento,
            s=uuid_sesion,
            t=tipo,
            c=json.dumps({"tipo": tipo, **carga}),
            o=OCURRIDO_EN,
            estado=estado,
            motivo=None if estado == "aceptado" else "[PRUEBA] rechazado",
        )
        return uuid_evento

    def visita(self, uuid_sesion: str, codigo: str, id_version: int | None = None) -> None:
        """Visita aceptada. Con id_version ajeno se salta RN01 a proposito (lo que el servicio de
        eventos nunca deja pasar) para probar que el calculo lo ignora."""
        evento = self._evento(
            uuid_sesion, "visita_estacion", {"codigo_estacion": codigo, "metodo": "qr"}
        )
        self._ejecutar(
            "INSERT INTO visita_estacion (uuid_evento, uuid_sesion, id_estacion, metodo) "
            "SELECT :e, :s, e.id_estacion, 'qr' FROM estacion e WHERE e.codigo = :c AND "
            "e.id_version = coalesce(:v, (SELECT id_version FROM sesion_visita "
            "WHERE uuid_sesion = :s))",
            e=evento,
            s=uuid_sesion,
            c=codigo,
            v=id_version,
        )
        self.bd.commit()

    def visitas(self, uuid_sesion: str, codigos: Sequence[str]) -> None:
        for codigo in codigos:
            self.visita(uuid_sesion, codigo)

    def respuesta(
        self,
        uuid_sesion: str,
        codigo: str,
        correcta: bool,
        primer: bool = True,
        id_version: int | None = None,
    ) -> None:
        orden = 1 if correcta else 2
        evento = self._evento(
            uuid_sesion,
            "respuesta_desafio",
            {"codigo_estacion": codigo, "orden_opcion": orden, "es_primer_intento": primer},
        )
        self._ejecutar(
            "INSERT INTO respuesta_desafio (uuid_evento, uuid_sesion, id_desafio, id_opcion, "
            "es_correcta, es_primer_intento) SELECT :e, :s, d.id_desafio, o.id_opcion, "
            "o.es_correcta, :p FROM estacion e JOIN desafio d ON d.id_estacion = e.id_estacion "
            "JOIN opcion o ON o.id_desafio = d.id_desafio AND o.orden = :o WHERE e.codigo = :c "
            "AND e.id_version = coalesce(:v, (SELECT id_version FROM sesion_visita "
            "WHERE uuid_sesion = :s))",
            e=evento,
            s=uuid_sesion,
            c=codigo,
            o=orden,
            p=primer,
            v=id_version,
        )
        self.bd.commit()

    def insignia(self, uuid_sesion: str, codigo: str) -> None:
        """Insignia obtenida (aceptada) de la version de la sesion (tablero, Fase 4b)."""
        evento = self._evento(uuid_sesion, "insignia_obtenida", {"codigo_insignia": codigo})
        self._ejecutar(
            "INSERT INTO insignia_obtenida (uuid_evento, uuid_sesion, id_insignia) "
            "SELECT :e, :s, i.id_insignia FROM insignia i WHERE i.codigo = :c AND "
            "i.id_version = (SELECT id_version FROM sesion_visita WHERE uuid_sesion = :s)",
            e=evento,
            s=uuid_sesion,
            c=codigo,
        )
        self.bd.commit()

    def rechazo(self, uuid_sesion: str, codigo: str) -> None:
        """Evento de visita rechazado: queda solo el evento, sin fila de visita."""
        self._evento(
            uuid_sesion,
            "visita_estacion",
            {"codigo_estacion": codigo, "metodo": "qr"},
            estado="rechazado",
        )
        self.bd.commit()

    def borrar_sesion(self, uuid_sesion: str) -> None:
        """Borrado de una sesion con su cascada (lo que hara HU14)."""
        self._ejecutar("DELETE FROM sesion_visita WHERE uuid_sesion = :u", u=uuid_sesion)
        self.bd.commit()

    def calcular(self, p: Periodo) -> Crudo:
        self.bd.rollback()
        return calcular_en_transaccion(self.bd, p)

    def calcular_meses(self, desde: Mes, hasta: Mes) -> Crudo:
        """Calculo interno de varios meses juntos (solo para la invariante de suma; el panel
        consulta un mes a la vez)."""
        self.bd.rollback()
        inicio, fin = desde.inicio_utc(), hasta.siguiente().inicio_utc()
        return _leer_en_transaccion(self.bd, lambda: _calcular_entre(self.bd, inicio, fin))


def vaciar(bd: Session) -> None:
    vaciar_todo(bd)
