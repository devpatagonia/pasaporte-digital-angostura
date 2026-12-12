"""Medicion (opcional): indicadores de un mes con 10.000 sesiones (meta: menos de 1 s).

No corre en la suite normal (se salta). Para medir, desde la raiz del repositorio (PowerShell):

    docker compose -f infra/docker-compose.yml run --rm -e MEDIR_INDICADORES=1 api `
        pytest -q -s pruebas/test_indicadores_rendimiento.py

Siembra con generate_series, en la base de PRUEBAS que recrea conftest.py (nunca la de
desarrollo), 10.000 sesiones de un mes con 8 visitas y 7 primeros intentos cada una (80.000
visitas, 70.000 respuestas y 150.000 eventos), mas 10.000 sesiones de otro mes. Mide
calcular_en_transaccion (las cuatro consultas agregadas, en REPEATABLE READ) cinco veces e
imprime la mediana y el maximo. Al terminar vacia el contenido y las sesiones.
"""

import os
import statistics
import time
from collections.abc import Iterator

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.servicio_indicadores import Mes, calcular_en_transaccion
from pruebas.guardia_base import exigir_base_de_pruebas
from pruebas.indicadores_ayuda import Datos, en_chile, periodo, vaciar

pytestmark = pytest.mark.skipif(
    os.environ.get("MEDIR_INDICADORES") != "1",
    reason="medicion lenta: se activa con MEDIR_INDICADORES=1",
)
SESIONES = 10_000
META_SEGUNDOS = 1.0

SEMBRAR = [
    # Sesiones: la mitad en octubre de 2026 y la otra mitad en noviembre (hora de Chile).
    """
    INSERT INTO sesion_visita (uuid_sesion, id_version, token_hash, plataforma, version_app,
                               version_aviso, creada_en)
    SELECT gen_random_uuid(), :v, encode(sha256(convert_to('t' || g, 'UTF8')), 'hex'), 'android',
           '0.5.0', 'v1', CASE WHEN g <= :n THEN :octubre ELSE :noviembre END
             + (g % 25) * interval '1 day' + (g % 600) * interval '1 minute'
    FROM generate_series(1, 2 * :n) AS g
    """,
    # Un evento aceptado por visita (8 por sesion) y su fila de visita.
    """
    INSERT INTO evento_sincronizacion (uuid_evento, uuid_sesion, tipo, carga, ocurrido_en, estado)
    SELECT gen_random_uuid(), s.uuid_sesion, 'visita_estacion',
           jsonb_build_object('tipo', 'visita_estacion', 'codigo_estacion', e.codigo,
                              'metodo', 'qr'), s.creada_en, 'aceptado'
    FROM sesion_visita s JOIN estacion e ON e.id_version = s.id_version
    """,
    """
    INSERT INTO visita_estacion (uuid_evento, uuid_sesion, id_estacion, metodo)
    SELECT ev.uuid_evento, ev.uuid_sesion, e.id_estacion, 'qr'
    FROM evento_sincronizacion ev
    JOIN sesion_visita s ON s.uuid_sesion = ev.uuid_sesion
    JOIN estacion e ON e.id_version = s.id_version AND e.codigo = ev.carga->>'codigo_estacion'
    WHERE ev.tipo = 'visita_estacion'
    """,
    # Un primer intento por desafio (7 por sesion); correcto en 2 de cada 3 sesiones.
    """
    INSERT INTO evento_sincronizacion (uuid_evento, uuid_sesion, tipo, carga, ocurrido_en, estado)
    SELECT gen_random_uuid(), s.uuid_sesion, 'respuesta_desafio',
           jsonb_build_object('tipo', 'respuesta_desafio', 'codigo_estacion', e.codigo,
                              'orden_opcion', 1, 'es_primer_intento', true), s.creada_en,
           'aceptado'
    FROM sesion_visita s JOIN estacion e ON e.id_version = s.id_version
    JOIN desafio d ON d.id_estacion = e.id_estacion
    """,
    """
    INSERT INTO respuesta_desafio (uuid_evento, uuid_sesion, id_desafio, id_opcion, es_correcta,
                                   es_primer_intento)
    SELECT ev.uuid_evento, ev.uuid_sesion, d.id_desafio, o.id_opcion, o.es_correcta, true
    FROM evento_sincronizacion ev
    JOIN sesion_visita s ON s.uuid_sesion = ev.uuid_sesion
    JOIN estacion e ON e.id_version = s.id_version AND e.codigo = ev.carga->>'codigo_estacion'
    JOIN desafio d ON d.id_estacion = e.id_estacion
    JOIN opcion o ON o.id_desafio = d.id_desafio
      AND o.orden = CASE WHEN get_byte(decode(md5(s.uuid_sesion::text), 'hex'), 0) % 3 = 0
                         THEN 2 ELSE 1 END
    WHERE ev.tipo = 'respuesta_desafio'
    """,
]


@pytest.fixture
def sembrada(bd: Session) -> Iterator[Session]:
    vaciar(bd)
    datos = Datos(bd)
    id_version = datos.version()
    exigir_base_de_pruebas(bd)
    parametros = {
        "v": id_version,
        "n": SESIONES,
        "octubre": en_chile(2026, 10, 1, 0),
        "noviembre": en_chile(2026, 11, 1, 0),
    }
    for sentencia in SEMBRAR:
        bd.execute(text(sentencia), parametros)
    bd.commit()
    bd.execute(text("ANALYZE"))
    bd.commit()
    yield bd
    vaciar(bd)


def test_un_mes_con_diez_mil_sesiones(sembrada: Session) -> None:
    noviembre = periodo(Mes(2026, 11))
    sembrada.rollback()
    calcular_en_transaccion(sembrada, noviembre)  # calentar
    tiempos = []
    for _ in range(5):
        inicio = time.perf_counter()
        crudo = calcular_en_transaccion(sembrada, noviembre)
        tiempos.append(time.perf_counter() - inicio)
    assert crudo.sesiones == SESIONES
    assert crudo.kpi01.numerador == SESIONES
    assert crudo.kpi05_total.denominador == 7 * SESIONES
    mediana, maximo = statistics.median(tiempos), max(tiempos)
    print(
        f"\nIndicadores de un mes con {SESIONES} sesiones (y otras {SESIONES} en otro mes): "
        f"mediana {mediana * 1000:.0f} ms, maximo {maximo * 1000:.0f} ms (5 mediciones)."
    )
    assert maximo < META_SEGUNDOS
