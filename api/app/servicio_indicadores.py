"""Indicadores agregados del encargado (HU18, CU-16; KPI-01, KPI-04 y KPI-05; parte 6d).

Decisiones del guia (25/11/2026):
- Periodo: meses calendario completos, «desde» y «hasta» como AAAA-MM (hasta por omision = desde;
  por omision el mes en curso), a lo mas 12 meses, sin meses futuros. Los limites son las 00:00
  del primer dia de cada mes en hora de Chile (America/Santiago, con su horario de verano),
  convertidas a UTC: el periodo es [inicio, fin). Si incluye el mes en curso, los resultados son
  provisionales.
- El mes de una sesion lo define sesion_visita.creada_en (hora del servidor al registrarla). Todos
  los eventos aceptados de esa sesion cuentan, lleguen cuando lleguen.
- Solo se cuentan las filas de visita_estacion y respuesta_desafio: existen solo para eventos
  aceptados (app/servicio_eventos.py). Cada union con estacion exige e.id_version = ses.id_version
  (RN01: la sesion se mide contra su propia version).
- KPI-01: sesiones que visitaron todas las estaciones de la version de la sesion (EST-08, la
  guiada, incluida) / sesiones del periodo.
- KPI-04, por codigo de estacion (EST-NN, comun a las versiones): sesiones que la visitaron /
  sesiones cuya version tiene ese codigo.
- KPI-05, por codigo: respuestas correctas en primer intento / respuestas en primer intento (una
  por sesion y desafio, RN05), y un total cuyo grupo se mide en sesiones distintas.

Las consultas son agregadas en SQL (ninguna fila de sesion llega a Python), en una transaccion
REPEATABLE READ (todas ven la misma foto) con statement_timeout.
"""

import re
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.panel.formato import ZONA_CHILE

MAXIMO_MESES = 12
TIEMPO_MAXIMO = "10s"
# SQLSTATE de PostgreSQL cuando se cumple statement_timeout (query_canceled).
ESTADO_TIEMPO_AGOTADO = "57014"

MENSAJE_FORMATO_MES = "Indique el mes como AAAA-MM (por ejemplo, 2026-11)."
MENSAJE_INVERTIDO = "El mes inicial es posterior al mes final."
MENSAJE_FUTURO = "El periodo no puede terminar en un mes futuro."
MENSAJE_MAXIMO = f"El periodo puede abarcar como máximo {MAXIMO_MESES} meses."
MENSAJE_ESTACION = "Elija una estación de la lista."
MENSAJE_TIEMPO = "La consulta tardó demasiado."

# AAAA-MM con digitos ASCII (no \d, que acepta otros digitos Unicode); anio 2000 o posterior.
_PATRON_MES = re.compile(r"(2[0-9]{3})-(0[1-9]|1[0-2])", re.ASCII)
_PATRON_ESTACION = re.compile(r"EST-[0-9]{2}", re.ASCII)


class ErrorIndicadores(Exception):
    """Error con un mensaje seguro en espanol (sin datos) y su codigo HTTP."""

    def __init__(self, codigo: int, mensaje: str) -> None:
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje


# ---------------------------------------------------------------------------
# Periodo
# ---------------------------------------------------------------------------
@dataclass(frozen=True, order=True)
class Mes:
    anio: int
    mes: int

    @classmethod
    def de(cls, momento: datetime) -> "Mes":
        """El mes en hora de Chile de un momento con zona (o UTC si no la tiene)."""
        if momento.tzinfo is None:
            momento = momento.replace(tzinfo=UTC)
        local = momento.astimezone(ZONA_CHILE)
        return cls(local.year, local.month)

    def siguiente(self) -> "Mes":
        return Mes(self.anio + 1, 1) if self.mes == 12 else Mes(self.anio, self.mes + 1)

    def indice(self) -> int:
        return self.anio * 12 + self.mes - 1

    def inicio_utc(self) -> datetime:
        """Las 00:00 del dia 1 en hora de Chile, en UTC."""
        return datetime(self.anio, self.mes, 1, tzinfo=ZONA_CHILE).astimezone(UTC)

    def texto(self) -> str:
        return f"{self.anio:04d}-{self.mes:02d}"


@dataclass(frozen=True)
class Periodo:
    desde: Mes
    hasta: Mes
    provisional: bool

    @property
    def inicio(self) -> datetime:
        return self.desde.inicio_utc()

    @property
    def fin(self) -> datetime:
        return self.hasta.siguiente().inicio_utc()

    @property
    def meses(self) -> int:
        return self.hasta.indice() - self.desde.indice() + 1

    def texto(self) -> str:
        """«2026-11» o «2026-11:2026-12» (id_entidad de la auditoria y nombre del CSV)."""
        if self.desde == self.hasta:
            return self.desde.texto()
        return f"{self.desde.texto()}:{self.hasta.texto()}"


def _leer_mes(valor: object) -> Mes | None:
    """None si viene vacio o no viene; error 422 si no tiene la forma AAAA-MM."""
    if valor is None or valor == "":
        return None
    if not isinstance(valor, str):
        raise ErrorIndicadores(422, MENSAJE_FORMATO_MES)
    encontrado = _PATRON_MES.fullmatch(valor)
    if encontrado is None:
        raise ErrorIndicadores(422, MENSAJE_FORMATO_MES)
    return Mes(int(encontrado[1]), int(encontrado[2]))


def leer_periodo(desde: object, hasta: object, ahora: datetime) -> Periodo:
    """Valida el periodo pedido (422 con un mensaje en espanol si no sirve)."""
    actual = Mes.de(ahora)
    mes_desde = _leer_mes(desde)
    mes_hasta = _leer_mes(hasta)
    if mes_desde is None:
        mes_desde = mes_hasta or actual
    if mes_hasta is None:
        mes_hasta = mes_desde
    if mes_desde > mes_hasta:
        raise ErrorIndicadores(422, MENSAJE_INVERTIDO)
    if mes_hasta > actual:
        raise ErrorIndicadores(422, MENSAJE_FUTURO)
    periodo = Periodo(mes_desde, mes_hasta, provisional=mes_hasta == actual)
    if periodo.meses > MAXIMO_MESES:
        raise ErrorIndicadores(422, MENSAJE_MAXIMO)
    return periodo


def leer_estacion(valor: object) -> str | None:
    """Codigo EST-NN del filtro, o None para todas (422 si no tiene esa forma)."""
    if valor is None or valor == "":
        return None
    if not isinstance(valor, str) or _PATRON_ESTACION.fullmatch(valor) is None:
        raise ErrorIndicadores(422, MENSAJE_ESTACION)
    return valor


def id_entidad(periodo: Periodo, estacion: str | None) -> str:
    """Lo unico que guarda la auditoria: el periodo y la estacion filtrada (nunca resultados)."""
    return periodo.texto() + (f":{estacion}" if estacion else "")


# ---------------------------------------------------------------------------
# Calculo (conteos crudos, sin suprimir)
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class Conteo:
    """Conteos de un indicador. `sesiones` es el tamano del grupo (sesiones distintas)."""

    numerador: int
    denominador: int
    sesiones: int
    con_desafio: bool = True


@dataclass(frozen=True)
class Crudo:
    sesiones: int
    kpi01: Conteo
    kpi04: dict[str, Conteo]
    kpi05: dict[str, Conteo]
    kpi05_total: Conteo


# Sesiones del periodo (por creada_en, hora del servidor).
_SES = """
ses AS (
  SELECT s.uuid_sesion, s.id_version FROM sesion_visita s
  WHERE s.creada_en >= :inicio AND s.creada_en < :fin
)"""
# Versiones cuyas estaciones se listan: las de las sesiones del periodo y la publicada (asi un
# periodo sin sesiones muestra igual las estaciones vigentes, como «No calculable»).
_VERSIONES = """
versiones AS (
  SELECT id_version FROM ses
  UNION SELECT id_version FROM version_recorrido WHERE estado = 'publicada'
)"""

SQL_KPI_01 = f"""
WITH {_SES},
total AS (
  SELECT e.id_version, count(*) AS n FROM estacion e
  WHERE e.id_version IN (SELECT id_version FROM ses) GROUP BY e.id_version
),
visitas AS (
  SELECT ve.uuid_sesion, count(*) AS n
  FROM visita_estacion ve
  JOIN ses ON ses.uuid_sesion = ve.uuid_sesion
  JOIN estacion e ON e.id_estacion = ve.id_estacion AND e.id_version = ses.id_version
  GROUP BY ve.uuid_sesion
)
SELECT count(*) AS sesiones,
       count(*) FILTER (WHERE total.n > 0 AND visitas.n = total.n) AS completas
FROM ses
LEFT JOIN total ON total.id_version = ses.id_version
LEFT JOIN visitas ON visitas.uuid_sesion = ses.uuid_sesion
"""

SQL_KPI_04 = f"""
WITH {_SES}, {_VERSIONES},
codigos AS (
  SELECT DISTINCT e.codigo FROM estacion e WHERE e.id_version IN (SELECT id_version FROM versiones)
),
den AS (
  SELECT e.codigo, count(*) AS n FROM ses JOIN estacion e ON e.id_version = ses.id_version
  GROUP BY e.codigo
),
num AS (
  SELECT e.codigo, count(*) AS n
  FROM visita_estacion ve
  JOIN ses ON ses.uuid_sesion = ve.uuid_sesion
  JOIN estacion e ON e.id_estacion = ve.id_estacion AND e.id_version = ses.id_version
  GROUP BY e.codigo
)
SELECT c.codigo, coalesce(num.n, 0) AS numerador, coalesce(den.n, 0) AS denominador
FROM codigos c
LEFT JOIN den ON den.codigo = c.codigo
LEFT JOIN num ON num.codigo = c.codigo
ORDER BY c.codigo
"""

_PRIMEROS = """
primeros AS (
  SELECT r.uuid_sesion, e.codigo, r.es_correcta
  FROM respuesta_desafio r
  JOIN ses ON ses.uuid_sesion = r.uuid_sesion
  JOIN desafio d ON d.id_desafio = r.id_desafio
  JOIN estacion e ON e.id_estacion = d.id_estacion AND e.id_version = ses.id_version
  WHERE r.es_primer_intento
)"""

SQL_KPI_05 = f"""
WITH {_SES}, {_VERSIONES}, {_PRIMEROS},
codigos AS (
  SELECT e.codigo, bool_or(d.id_desafio IS NOT NULL) AS con_desafio
  FROM estacion e LEFT JOIN desafio d ON d.id_estacion = e.id_estacion
  WHERE e.id_version IN (SELECT id_version FROM versiones)
  GROUP BY e.codigo
)
SELECT c.codigo, c.con_desafio,
       count(p.uuid_sesion) FILTER (WHERE p.es_correcta) AS numerador,
       count(p.uuid_sesion) AS denominador,
       count(DISTINCT p.uuid_sesion) AS sesiones
FROM codigos c LEFT JOIN primeros p ON p.codigo = c.codigo
GROUP BY c.codigo, c.con_desafio
ORDER BY c.codigo
"""

SQL_KPI_05_TOTAL = f"""
WITH {_SES}, {_PRIMEROS}
SELECT count(*) FILTER (WHERE es_correcta) AS numerador,
       count(*) AS denominador,
       count(DISTINCT uuid_sesion) AS sesiones
FROM primeros
"""


def preparar_transaccion(bd: Session) -> None:
    """Primera sentencia de la transaccion: REPEATABLE READ y statement_timeout de TIEMPO_MAXIMO.

    Con una transaccion ya abierta SQLAlchemy ignoraria el aislamiento (solo avisa): se niega.
    """
    exigir_sin_transaccion(bd)
    bd.connection(execution_options={"isolation_level": "REPEATABLE READ"})
    bd.execute(text(f"SET LOCAL statement_timeout = '{TIEMPO_MAXIMO}'"))


def exigir_sin_transaccion(bd: Session) -> None:
    if bd.in_transaction():
        raise RuntimeError("La lectura de indicadores debe abrir su propia transaccion.")


def es_tiempo_agotado(error: OperationalError) -> bool:
    return getattr(error.orig, "sqlstate", None) == ESTADO_TIEMPO_AGOTADO


def calcular(bd: Session, periodo: Periodo) -> Crudo:
    """Conteos crudos del periodo (a lo mas unas decenas de filas agregadas).

    Se llama dentro de una transaccion preparada con preparar_transaccion.
    """
    limites = {"inicio": periodo.inicio, "fin": periodo.fin}
    fila01 = bd.execute(text(SQL_KPI_01), limites).one()
    kpi04 = {
        f.codigo: Conteo(f.numerador, f.denominador, f.denominador)
        for f in bd.execute(text(SQL_KPI_04), limites)
    }
    kpi05 = {
        f.codigo: Conteo(f.numerador, f.denominador, f.sesiones, con_desafio=f.con_desafio)
        for f in bd.execute(text(SQL_KPI_05), limites)
    }
    total = bd.execute(text(SQL_KPI_05_TOTAL), limites).one()
    return Crudo(
        sesiones=fila01.sesiones,
        kpi01=Conteo(fila01.completas, fila01.sesiones, fila01.sesiones),
        kpi04=kpi04,
        kpi05=kpi05,
        kpi05_total=Conteo(total.numerador, total.denominador, total.sesiones),
    )


def calcular_en_transaccion(bd: Session, periodo: Periodo) -> Crudo:
    """calcular en su propia transaccion de solo lectura (503 si se agota el tiempo)."""
    exigir_sin_transaccion(bd)  # antes del try: nunca deshace una transaccion ajena
    try:
        preparar_transaccion(bd)
        crudo = calcular(bd, periodo)
        bd.rollback()
        return crudo
    except OperationalError as error:
        bd.rollback()
        if es_tiempo_agotado(error):
            raise ErrorIndicadores(503, MENSAJE_TIEMPO) from None
        raise
    except BaseException:
        bd.rollback()
        raise
