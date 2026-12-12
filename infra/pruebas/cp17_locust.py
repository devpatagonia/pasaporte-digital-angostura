"""CP-17 (D3): prueba de carga de solo lecturas con Locust en pasaporte-6h."""

from __future__ import annotations

import argparse
import hashlib
import itertools
import json
import os
import random
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import locust
import requests
from locust.env import Environment

BASE_PRUEBAS = "pasaporte_pruebas"
HOST_ESPERADO = "https://caddy"
SEMILLA_DEFECTO = 20261202
TIMEOUT_SEGUNDOS = 10
PACING_SEGUNDOS = 5
UMBRAL_KPI_08_PORCENTAJE = 1.0
UMBRAL_KPI_09_MS = 2000.0
CADENCIA_OBJETIVO_RPS = 10.0

RUTA_VERSION_VIGENTE = "/api/v1/version-vigente"
RUTA_PAQUETE = "/api/v1/versiones/{n}/paquete"
RUTA_IMAGEN = "/api/v1/imagenes/{sha256}"


class ErrorCP17(RuntimeError):
    pass


def _verificar(condicion: bool, mensaje: str) -> None:
    if not condicion:
        raise ErrorCP17(mensaje)


def _verificar_entorno_aislado(*, comprobar_bd: bool = False) -> None:
    base_env = os.environ.get("POSTGRES_DB", "")
    marca_pruebas = os.environ.get("PASAPORTE_PRUEBAS", "")
    _verificar(
        base_env == BASE_PRUEBAS and marca_pruebas == "1",
        "CP-17 debe ejecutarse solo en el contenedor de herramientas de pasaporte-6h.",
    )
    if comprobar_bd:
        from sqlalchemy import text

        from app.bd import obtener_motor
        from app.config import obtener_configuracion

        config = obtener_configuracion()
        _verificar(
            (config.host_bd, config.puerto_bd, config.nombre_bd) == ("bd", 5432, BASE_PRUEBAS),
            "CP-17: configuración de base inesperada.",
        )
        with obtener_motor().connect() as bd:
            base_real = bd.execute(text("SELECT current_database()")).scalar_one()
        _verificar(base_real == BASE_PRUEBAS, "CP-17: base efectiva inesperada.")


def _ruta_ca() -> str:
    ruta = os.environ.get("CP17_CA", "/tmp/pasaporte-6h-ca.crt")
    _verificar(Path(ruta).is_file(), f"No se encontró el certificado CA local en {ruta}.")
    return ruta


def _semilla() -> int:
    return int(os.environ.get("CP17_SEMILLA", str(SEMILLA_DEFECTO)))


def _es_timeout(excepcion: Any, respuesta: Any) -> bool:
    error_respuesta = getattr(respuesta, "error", None) if respuesta is not None else None
    if isinstance(excepcion, requests.exceptions.Timeout) or isinstance(
        error_respuesta, requests.exceptions.Timeout
    ):
        return True
    texto = f"{excepcion or ''} {error_respuesta or ''}".lower()
    return "timed out" in texto or "timeout" in texto


class _EstadoMedicion:
    def __init__(self) -> None:
        self.semilla: int = _semilla()
        self.reset_stats_activo: bool = False
        self.reinicios: int = 0
        self.errores_inicio: int = 0
        self.version_vigente: int | None = None
        self.imagenes_manifiesto: list[str] = []
        self.reiniciar_contadores()

    def reiniciar_contadores(self) -> None:
        self.inicio_utc = datetime.now(UTC)
        self.inicio_monotonico = time.monotonic()
        self.solicitudes_totales = 0
        self.respuestas_200 = 0
        self.errores_5xx = 0
        self.timeouts = 0
        self.errores_404 = 0
        self.otros_errores = 0
        self.conteo_imagenes: dict[str, int] = {}

    def registrar_imagen(self, sha256: str) -> None:
        self.conteo_imagenes[sha256] = self.conteo_imagenes.get(sha256, 0) + 1


_estado = _EstadoMedicion()
_contador_usuarios = itertools.count()


@locust.events.init.add_listener
def _al_iniciar_locust(environment: Environment, **kwargs: Any) -> None:
    _verificar_entorno_aislado(comprobar_bd=False)
    host = (environment.host or "").rstrip("/")
    _verificar(
        host == HOST_ESPERADO,
        f"CP-17 exige --host {HOST_ESPERADO} (recibido: {host!r}).",
    )
    _ruta_ca()
    _estado.semilla = _semilla()
    _estado.reset_stats_activo = bool(environment.reset_stats)
    random.seed(_estado.semilla)
    _estado.reiniciar_contadores()


@locust.events.spawning_complete.add_listener
def _al_completar_rampa(user_count: int, **kwargs: Any) -> None:
    if _estado.reset_stats_activo:
        _estado.reinicios += 1
        _estado.reiniciar_contadores()


@locust.events.reset_stats.add_listener
def _al_reiniciar_estadisticas(**kwargs: Any) -> None:
    _estado.reinicios += 1
    _estado.reiniciar_contadores()


@locust.events.request.add_listener
def _al_terminar_solicitud(
    request_type: str,
    name: str,
    response_time: float,
    response_length: int,
    response: Any,
    context: Any,
    exception: Any,
    **kwargs: Any,
) -> None:
    _estado.solicitudes_totales += 1
    codigo = getattr(response, "status_code", 0) if response is not None else 0
    if codigo == 200 and exception is None:
        _estado.respuestas_200 += 1
    elif 500 <= codigo <= 599:
        _estado.errores_5xx += 1
    elif _es_timeout(exception, response):
        _estado.timeouts += 1
    else:
        if codigo == 404:
            _estado.errores_404 += 1
        _estado.otros_errores += 1


def _resumen_ruta(entrada: Any, total_solicitudes: int) -> dict[str, Any]:
    cantidad = int(entrada.num_requests)
    proporcion = round((cantidad / total_solicitudes) * 100.0, 2) if total_solicitudes else 0.0
    return {
        "solicitudes": cantidad,
        "fallos": int(entrada.num_failures),
        "proporcion_porcentaje": proporcion,
        "mediana_ms": round(float(entrada.median_response_time or 0.0), 2),
        "promedio_ms": round(float(entrada.avg_response_time or 0.0), 2),
        "p95_ms": round(float(entrada.get_response_time_percentile(0.95) or 0.0), 2),
        "p99_ms": round(float(entrada.get_response_time_percentile(0.99) or 0.0), 2),
        "max_ms": round(float(entrada.max_response_time or 0.0), 2),
        "rps": round(float(entrada.total_rps or 0.0), 4),
    }


@locust.events.quitting.add_listener
def _al_salir_locust(environment: Environment, **kwargs: Any) -> None:
    ruta_salida = os.environ.get("CP17_RESUMEN")
    if not ruta_salida:
        return
    fin_utc = datetime.now(UTC)
    duracion_s = max(time.monotonic() - _estado.inicio_monotonico, 0.001)
    total = environment.stats.total
    solicitudes = _estado.solicitudes_totales
    errores_kpi08 = _estado.errores_5xx + _estado.timeouts
    kpi08_pct = round((errores_kpi08 / solicitudes) * 100.0, 4) if solicitudes else 100.0
    p95_global = round(float(total.get_response_time_percentile(0.95) or 0.0), 2)
    cadencia_efectiva = round(solicitudes / duracion_s, 4)

    por_ruta: dict[str, dict[str, Any]] = {}
    for nombre in (RUTA_VERSION_VIGENTE, RUTA_PAQUETE, RUTA_IMAGEN):
        entrada = environment.stats.entries.get((nombre, "GET"))
        if entrada is not None:
            por_ruta[nombre] = _resumen_ruta(entrada, solicitudes)

    kpi08_cumple = solicitudes > 0 and kpi08_pct < UMBRAL_KPI_08_PORCENTAJE
    kpi09_cumple = solicitudes > 0 and p95_global <= UMBRAL_KPI_09_MS
    sin_404 = _estado.errores_404 == 0
    sin_errores_inicio = _estado.errores_inicio == 0
    corrida_valida = sin_404 and sin_errores_inicio and solicitudes > 0

    resumen = {
        "caso": "CP-17",
        "decision": "D3",
        "inicio_medicion_utc": _estado.inicio_utc.isoformat(),
        "fin_medicion_utc": fin_utc.isoformat(),
        "duracion_medicion_s": round(duracion_s, 2),
        "reinicios_estadisticas": _estado.reinicios,
        "semilla": _estado.semilla,
        "pacing_s": PACING_SEGUNDOS,
        "timeout_s": TIMEOUT_SEGUNDOS,
        "version_vigente": _estado.version_vigente,
        "imagenes_manifiesto": _estado.imagenes_manifiesto,
        "solicitudes_efectivas": solicitudes,
        "solicitudes_locust_total": int(total.num_requests),
        "fallos_locust_total": int(total.num_failures),
        "respuestas_200": _estado.respuestas_200,
        "errores_5xx": _estado.errores_5xx,
        "timeouts": _estado.timeouts,
        "errores_404": _estado.errores_404,
        "otros_errores": _estado.otros_errores,
        "errores_inicio_usuario": _estado.errores_inicio,
        "cadencia_efectiva_rps": cadencia_efectiva,
        "cadencia_locust_rps": round(float(total.total_rps or 0.0), 4),
        "p95_global_ms": p95_global,
        "mediana_global_ms": round(float(total.median_response_time or 0.0), 2),
        "promedio_global_ms": round(float(total.avg_response_time or 0.0), 2),
        "p99_global_ms": round(float(total.get_response_time_percentile(0.99) or 0.0), 2),
        "max_global_ms": round(float(total.max_response_time or 0.0), 2),
        "por_ruta": por_ruta,
        "conteo_imagenes": _estado.conteo_imagenes,
        "kpi_08": {
            "errores_tecnicos": errores_kpi08,
            "porcentaje": kpi08_pct,
            "umbral_menor_que_porcentaje": UMBRAL_KPI_08_PORCENTAJE,
            "cumple": kpi08_cumple,
        },
        "kpi_09": {
            "p95_ms": p95_global,
            "umbral_max_ms": UMBRAL_KPI_09_MS,
            "cumple": kpi09_cumple,
        },
        "corrida_valida_sin_404": corrida_valida,
        "veredicto": (
            "invalida"
            if not corrida_valida
            else ("aprobado" if (kpi08_cumple and kpi09_cumple) else "fallido")
        ),
    }
    destino = Path(ruta_salida)
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(json.dumps(resumen, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


class VisitanteLectura(locust.HttpUser):
    """Usuario virtual de solo lecturas según D3 (50/25/25, pacing de 5 s)."""

    wait_time = locust.constant_pacing(PACING_SEGUNDOS)

    def on_start(self) -> None:
        ruta_ca = _ruta_ca()
        self.client.verify = ruta_ca
        base = (self.host or HOST_ESPERADO).rstrip("/")

        # Se usa una sesión aparte en on_start para no alterar las proporciones 50/25/25.
        with requests.Session() as sesion:
            sesion.verify = ruta_ca
            try:
                resp_v = sesion.get(f"{base}{RUTA_VERSION_VIGENTE}", timeout=TIMEOUT_SEGUNDOS)
                _verificar(
                    resp_v.status_code == 200, f"on_start version-vigente: {resp_v.status_code}"
                )
                numero = int(resp_v.json()["numero"])

                resp_p = sesion.get(
                    f"{base}/api/v1/versiones/{numero}/paquete",
                    timeout=TIMEOUT_SEGUNDOS,
                )
                _verificar(resp_p.status_code == 200, f"on_start paquete: {resp_p.status_code}")
                paquete = resp_p.json()
                imagenes = sorted(str(item["sha256"]) for item in paquete.get("imagenes", []))
                _verificar(len(imagenes) > 0, "El manifiesto vigente no contiene imágenes.")
            except Exception:
                _estado.errores_inicio += 1
                if self.environment.runner is not None:
                    self.environment.runner.quit()
                raise

        self.numero_version = numero
        self.imagenes = imagenes
        self.indice_imagen = next(_contador_usuarios) % len(self.imagenes)
        _estado.version_vigente = numero
        _estado.imagenes_manifiesto = imagenes

    def _ejecutar_lectura(self, ruta: str, nombre: str) -> None:
        with self.client.get(
            ruta,
            name=nombre,
            timeout=TIMEOUT_SEGUNDOS,
            catch_response=True,
        ) as respuesta:
            if respuesta.status_code == 200:
                respuesta.success()
            elif respuesta.status_code == 404:
                respuesta.failure("HTTP 404 (invalida la corrida)")
            elif respuesta.status_code != 0:
                respuesta.failure(f"HTTP {respuesta.status_code}")

    @locust.task(2)
    def leer_version_vigente(self) -> None:
        self._ejecutar_lectura(RUTA_VERSION_VIGENTE, RUTA_VERSION_VIGENTE)

    @locust.task(1)
    def leer_paquete(self) -> None:
        self._ejecutar_lectura(
            f"/api/v1/versiones/{self.numero_version}/paquete",
            RUTA_PAQUETE,
        )

    @locust.task(1)
    def leer_imagen(self) -> None:
        sha256 = self.imagenes[self.indice_imagen]
        self.indice_imagen = (self.indice_imagen + 1) % len(self.imagenes)
        _estado.registrar_imagen(sha256)
        self._ejecutar_lectura(f"/api/v1/imagenes/{sha256}", RUTA_IMAGEN)


def verificar_humo(base_url: str, ruta_ca: str) -> dict[str, Any]:
    """Comprueba /salud, las tres rutas de la mezcla y todas las imágenes del manifiesto."""
    _verificar_entorno_aislado(comprobar_bd=True)
    _verificar(Path(ruta_ca).is_file(), f"No se encontró la CA local en {ruta_ca}.")
    base = base_url.rstrip("/")

    with requests.Session() as sesion:
        sesion.verify = ruta_ca

        resp_salud = sesion.get(f"{base}/api/v1/salud", timeout=TIMEOUT_SEGUNDOS)
        _verificar(resp_salud.status_code == 200, f"/salud devolvió {resp_salud.status_code}.")
        cuerpo_salud = resp_salud.json()
        _verificar(
            cuerpo_salud.get("estado") == "ok" and cuerpo_salud.get("base_datos") == "ok",
            f"/salud inesperado: {cuerpo_salud}",
        )

        resp_v = sesion.get(f"{base}{RUTA_VERSION_VIGENTE}", timeout=TIMEOUT_SEGUNDOS)
        _verificar(resp_v.status_code == 200, f"/version-vigente devolvió {resp_v.status_code}.")
        vigente = resp_v.json()
        numero = int(vigente["numero"])

        resp_p = sesion.get(f"{base}/api/v1/versiones/{numero}/paquete", timeout=TIMEOUT_SEGUNDOS)
        _verificar(resp_p.status_code == 200, f"/paquete devolvió {resp_p.status_code}.")
        paquete = resp_p.json()
        est01 = next(
            (e for e in paquete.get("estaciones", []) if e.get("codigo") == "EST-01"), None
        )
        _verificar(
            est01 is not None and "[PRUEBA]" in str(est01.get("tema", "")),
            "La versión vigente no corresponde a contenido [PRUEBA].",
        )
        manifiesto = sorted(paquete.get("imagenes", []), key=lambda item: str(item["sha256"]))
        _verificar(len(manifiesto) > 0, "El manifiesto de la versión vigente no tiene imágenes.")

        imagenes_ok: list[dict[str, Any]] = []
        for item in manifiesto:
            sha = str(item["sha256"])
            esperado_bytes = int(item["tamano_bytes"])
            esperado_mime = str(item["tipo_mime"])
            resp_img = sesion.get(f"{base}/api/v1/imagenes/{sha}", timeout=TIMEOUT_SEGUNDOS)
            _verificar(
                resp_img.status_code == 200,
                f"Imagen {sha} devolvió {resp_img.status_code} (un 404 invalida la corrida).",
            )
            datos = resp_img.content
            _verificar(
                len(datos) == esperado_bytes,
                f"Tamaño inesperado en imagen {sha}: {len(datos)} != {esperado_bytes}.",
            )
            _verificar(
                hashlib.sha256(datos).hexdigest() == sha,
                f"SHA-256 no coincide en imagen {sha}.",
            )
            _verificar(
                resp_img.headers.get("content-type", "").split(";")[0].strip() == esperado_mime,
                f"Tipo MIME inesperado en imagen {sha}: {resp_img.headers.get('content-type')}.",
            )
            imagenes_ok.append(
                {
                    "sha256": sha,
                    "estado": resp_img.status_code,
                    "tamano_bytes": len(datos),
                    "tipo_mime": esperado_mime,
                }
            )

    return {
        "caso": "CP-17-humo",
        "fecha_utc": datetime.now(UTC).isoformat(),
        "base": BASE_PRUEBAS,
        "host": base,
        "salud": {"estado_http": resp_salud.status_code, **cuerpo_salud},
        "version_vigente": {
            "estado_http": resp_v.status_code,
            "numero": numero,
            "tamano_bytes": int(vigente["tamano_bytes"]),
            "sha256": str(vigente["sha256"]),
        },
        "paquete": {
            "estado_http": resp_p.status_code,
            "bytes": len(resp_p.content),
            "cantidad_imagenes": len(imagenes_ok),
        },
        "imagenes": imagenes_ok,
        "resultado": "ok",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--humo", action="store_true", help="Ejecuta el humo previo HTTPS.")
    parser.add_argument("--host", default=HOST_ESPERADO, help="URL base HTTPS de Caddy.")
    parser.add_argument("--ca", required=True, help="Ruta a la CA local de Caddy.")
    opciones = parser.parse_args()
    if not opciones.humo:
        raise SystemExit("Use --humo para verificación previa o ejecute con locust -f.")
    try:
        resultado = verificar_humo(opciones.host, opciones.ca)
        print(json.dumps(resultado, ensure_ascii=False, indent=2))
    except ErrorCP17 as error:
        raise SystemExit(str(error)) from None
    except Exception as error:
        raise SystemExit(f"Humo CP-17 falló ({type(error).__name__}).") from None


if __name__ == "__main__":
    main()
