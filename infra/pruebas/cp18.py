"""CP-18: concilia 1.000 eventos sintéticos y sus reenvíos en el stack pasaporte-6h."""

import argparse
import hashlib
import json
import secrets
import ssl
from dataclasses import dataclass, field
from datetime import UTC, datetime
from http.client import HTTPSConnection
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import Engine, text

from app.bd import obtener_motor
from app.config import obtener_configuracion

TAMANO_LOTE = 200
NUMERO_LOTES = 5
ESTACION = "EST-01"

CONSULTAS = {
    "eventos": """
        SELECT uuid_evento::text, uuid_sesion::text, tipo, estado
        FROM evento_sincronizacion WHERE uuid_sesion = ANY(:sesiones)
    """,
    "visitas": """
        SELECT v.uuid_evento::text, v.uuid_sesion::text, e.codigo, v.metodo
        FROM visita_estacion v JOIN estacion e USING (id_estacion)
        WHERE v.uuid_sesion = ANY(:sesiones)
    """,
    "respuestas": """
        SELECT r.uuid_evento::text, r.uuid_sesion::text, e.codigo, o.orden,
               r.es_primer_intento, r.es_correcta
        FROM respuesta_desafio r JOIN desafio d USING (id_desafio)
        JOIN estacion e USING (id_estacion) JOIN opcion o USING (id_opcion)
        WHERE r.uuid_sesion = ANY(:sesiones)
    """,
    "insignias": """
        SELECT uuid_evento::text FROM insignia_obtenida WHERE uuid_sesion = ANY(:sesiones)
    """,
}


class ErrorCP18(RuntimeError):
    pass


@dataclass
class Lote:
    sesion: UUID
    token: str = field(repr=False)
    eventos: list[dict[str, Any]]

    @property
    def uuids(self) -> set[str]:
        return {evento["uuid_evento"] for evento in self.eventos}


def verificar(condicion: bool, mensaje: str) -> None:
    if not condicion:
        raise ErrorCP18(mensaje)


def solicitar(
    tls: ssl.SSLContext,
    ruta: str,
    *,
    estado: int = 200,
    datos: dict[str, Any] | None = None,
    token: str | None = None,
    descartar_respuesta: bool = False,
) -> dict[str, Any]:
    conexion = HTTPSConnection("caddy", context=tls, timeout=10)
    try:
        cabeceras = {"Content-Type": "application/json"}
        if token:
            cabeceras["Authorization"] = f"Bearer {token}"
        conexion.request(
            "GET" if datos is None else "POST",
            f"/api/v1/{ruta}",
            body=None if datos is None else json.dumps(datos).encode(),
            headers=cabeceras,
        )
        with conexion.getresponse() as respuesta:
            verificar(respuesta.status == estado, f"HTTP inesperado en {ruta}: {respuesta.status}.")
            return {} if descartar_respuesta else json.load(respuesta)
    finally:
        conexion.close()


def crear_lote(tls: ssl.SSLContext, version: int, orden: int) -> Lote:
    sesion = uuid4()
    token = secrets.token_urlsafe(32)
    registro = solicitar(
        tls,
        "sesiones",
        estado=201,
        datos={
            "uuid_sesion": str(sesion),
            "token": token,
            "numero_version": version,
            "plataforma": "android",
            "version_app": "0.5.0",
            "version_aviso": "prueba-6h",
        },
    )
    verificar(registro["nueva"] and registro["uuid_sesion"] == str(sesion), "Sesión inesperada.")
    ocurrido = datetime.now(UTC).isoformat()
    cargas: list[dict[str, Any]] = [
        {"tipo": "visita_estacion", "codigo_estacion": ESTACION, "metodo": "manual"}
    ]
    cargas.extend(
        {
            "tipo": "respuesta_desafio",
            "codigo_estacion": ESTACION,
            "orden_opcion": orden,
            "es_primer_intento": indice == 0,
        }
        for indice in range(TAMANO_LOTE - 1)
    )
    eventos = [
        {
            "uuid_evento": str(uuid4()),
            "uuid_sesion": str(sesion),
            "tipo": carga["tipo"],
            "carga": carga,
            "ocurrido_en": ocurrido,
        }
        for carga in cargas
    ]
    return Lote(sesion, token, eventos)


def enviar(tls: ssl.SSLContext, lote: Lote, *, descartar_respuesta: bool = False) -> set[str]:
    respuesta = solicitar(
        tls,
        "eventos",
        datos={"eventos": lote.eventos},
        token=lote.token,
        descartar_respuesta=descartar_respuesta,
    )
    if descartar_respuesta:
        return set()
    aceptados = respuesta["aceptados"]
    verificar(
        not respuesta["rechazados"]
        and len(aceptados) == TAMANO_LOTE
        and set(aceptados) == lote.uuids,
        "El servidor no confirmó exactamente los UUID del lote.",
    )
    return set(aceptados)


def consultar(motor: Engine, lotes: list[Lote]) -> dict[str, set[tuple[Any, ...]]]:
    parametros = {"sesiones": [lote.sesion for lote in lotes]}
    with motor.begin() as bd:
        bd.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
        return {
            tabla: {tuple(fila) for fila in bd.execute(text(sql), parametros)}
            for tabla, sql in CONSULTAS.items()
        }


def ejecutar(tls: ssl.SSLContext) -> dict[str, Any]:
    configuracion = obtener_configuracion()
    verificar(
        (configuracion.host_bd, configuracion.puerto_bd, configuracion.nombre_bd)
        == ("bd", 5432, "pasaporte_pruebas"),
        "Ejecute CP-18 en el contenedor de herramientas de pasaporte-6h.",
    )
    motor = obtener_motor()
    with motor.connect() as bd:
        base = bd.execute(text("SELECT current_database()")).scalar_one()
    verificar(base == "pasaporte_pruebas", "CP-18: base efectiva inesperada.")

    version = solicitar(tls, "version-vigente")["numero"]
    paquete = solicitar(tls, f"versiones/{version}/paquete")
    estacion = next(e for e in paquete["estaciones"] if e["codigo"] == ESTACION)
    verificar("[PRUEBA]" in estacion["tema"], "El paquete tiene que ser contenido sintético.")
    opcion = estacion["desafio"]["opciones"][0]
    lotes = [crear_lote(tls, version, opcion["orden"]) for _ in range(NUMERO_LOTES)]
    confirmados: set[str] = set()
    intentos = []

    # Abre TLS y corta antes de entregar el cuerpo. La cola conserva los 200 eventos.
    conexion = HTTPSConnection("caddy", context=tls, timeout=10)
    try:
        conexion.connect()
    finally:
        conexion.close()
    intentos.append({"lote": 1, "resultado": "corte_antes_de_enviar", "confirmados": 0})

    enviar(tls, lotes[1], descartar_respuesta=True)
    intentos.append({"lote": 2, "resultado": "respuesta_200_descartada", "confirmados": 0})
    tras_corte = consultar(motor, [lotes[0]])["eventos"]
    tras_descarte = consultar(motor, [lotes[1]])["eventos"]
    verificar(not tras_corte, "El corte antes del envío dejó filas en PostgreSQL.")
    verificar(
        tras_descarte
        == {
            (evento["uuid_evento"], str(lotes[1].sesion), evento["tipo"], "aceptado")
            for evento in lotes[1].eventos
        },
        "El lote cuya confirmación se perdió no quedó intacto en PostgreSQL.",
    )

    for numero in (3, 4, 5, 1, 2):
        nuevos = enviar(tls, lotes[numero - 1])
        confirmados.update(nuevos)
        intentos.append(
            {
                "lote": numero,
                "resultado": "reintento" if numero < 3 else "entregado",
                "confirmados": len(nuevos),
            }
        )

    esperados = {"eventos": set(), "visitas": set(), "respuestas": set(), "insignias": set()}
    for lote in lotes:
        for evento in lote.eventos:
            uuid = evento["uuid_evento"]
            sesion = evento["uuid_sesion"]
            esperados["eventos"].add((uuid, sesion, evento["tipo"], "aceptado"))
            if evento["tipo"] == "visita_estacion":
                esperados["visitas"].add((uuid, sesion, ESTACION, "manual"))
            else:
                esperados["respuestas"].add(
                    (
                        uuid,
                        sesion,
                        ESTACION,
                        opcion["orden"],
                        evento["carga"]["es_primer_intento"],
                        opcion["es_correcta"],
                    )
                )

    antes = consultar(motor, lotes)
    repetidos = enviar(tls, lotes[2])
    intentos.append({"lote": 3, "resultado": "reenvio_confirmado", "confirmados": len(repetidos)})
    despues = consultar(motor, lotes)
    generados = set().union(*(lote.uuids for lote in lotes))
    presentes = {fila[0] for fila in despues["eventos"]}
    verificar(len(generados) == NUMERO_LOTES * TAMANO_LOTE, "UUID generados incompletos.")
    verificar(generados == confirmados == presentes, "Los conjuntos de UUID difieren.")
    verificar(despues == antes == esperados, "Los efectos de dominio difieren del manifiesto.")

    return {
        "caso": "CP-18",
        "resultado": "aprobado",
        "fecha_utc": datetime.now(UTC).isoformat(),
        "base": base,
        "version_contenido": version,
        "sesiones_sinteticas": NUMERO_LOTES,
        "eventos_por_lote": TAMANO_LOTE,
        "eventos_unicos": {
            "generados": len(generados),
            "confirmados": len(confirmados),
            "presentes": len(presentes),
            "rechazados": 0,
            "pendientes": 0,
        },
        "igualdad_exacta_uuid": True,
        "huella_sha256_uuid_ordenados": hashlib.sha256(
            "\n".join(sorted(generados)).encode()
        ).hexdigest(),
        "efectos_de_dominio": {tabla: len(despues[tabla]) for tabla in esperados},
        "primeros_intentos": sum(fila[4] for fila in despues["respuestas"]),
        "filas_tras_corte": len(tras_corte),
        "filas_tras_respuesta_descartada": len(tras_descarte),
        "filas_extra_tras_reenvio_confirmado": 0,
        "intentos_transporte": len(intentos),
        "post_eventos_entregados": len(intentos) - 1,
        "intentos": intentos,
        "kpi_06_porcentaje": 100,
    }


def main() -> None:
    argumentos = argparse.ArgumentParser(description=__doc__)
    argumentos.add_argument("--ca", required=True, help="Raíz pública de Caddy de pasaporte-6h.")
    opciones = argumentos.parse_args()
    try:
        tls = ssl.create_default_context(cafile=opciones.ca)
        print(json.dumps(ejecutar(tls), ensure_ascii=False, indent=2))
    except ErrorCP18 as error:
        raise SystemExit(str(error)) from None
    except Exception as error:
        # Una excepción de transporte o base puede incluir detalles de la petición o conexión.
        raise SystemExit(f"CP-18 falló ({type(error).__name__}).") from None


if __name__ == "__main__":
    main()
