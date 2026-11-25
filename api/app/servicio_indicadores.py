"""Indicadores agregados del encargado (HU18, CU-16; KPI-01, KPI-04 y KPI-05; parte 6d).

Decisiones del guia (25/11/2026):
- Periodo: UN solo mes calendario por consulta, AAAA-MM (por omision el mes en curso; nunca un mes
  futuro). Con rangos de meses, restar dos consultas que se solapan revelaria un mes con menos de
  cinco sesiones (decision I2 de la revision). Los limites son las 00:00 del dia 1 del mes y del
  siguiente en hora de Chile (America/Santiago, con su horario de verano), convertidas a UTC: el
  periodo es [inicio, fin). Si es el mes en curso, los resultados son provisionales.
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

La supresion de grupos menores de cinco (RNF09) y la complementaria son funciones puras sobre los
conteos crudos, siempre sobre la tabla completa; el filtro por estacion solo elige filas ya
suprimidas, y la pantalla y el CSV salen del mismo resultado suprimido.

El CSV es para Excel con la configuracion regional de Chile (punto y coma, coma decimal, UTF-8 con
BOM y CRLF), solo con codigos y numeros, y toda celda pasa por celda_segura (inyeccion de formulas).

consultar() hace todo en una transaccion: relee el rol encargado, calcula, suprime, filtra y audita
«consultar» o «exportar» (solo el periodo y la estacion). Si la auditoria falla, no se entrega nada.
Nunca se registran resultados, conteos ni contenido.
"""

import csv
import io
import re
from collections.abc import Callable, Container
from dataclasses import dataclass, replace
from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app import auditoria
from app.panel.formato import ZONA_CHILE
from app.servicio_contenido import tiene_rol

TIEMPO_MAXIMO = "10s"
# SQLSTATE de PostgreSQL cuando se cumple statement_timeout (query_canceled).
ESTADO_TIEMPO_AGOTADO = "57014"

MENSAJE_FORMATO_MES = "Indique el mes como AAAA-MM (por ejemplo, 2026-11)."
MENSAJE_FUTURO = "El mes no puede ser futuro."
MENSAJE_UN_MES = "Los indicadores se consultan de un mes a la vez: indique solo el mes (AAAA-MM)."
# Campos de la consulta por rango, que ya no existe: si llegan, 422 (no se ignoran en silencio).
CAMPOS_DE_RANGO = ("desde", "hasta")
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

    def inicio_utc(self) -> datetime:
        """Las 00:00 del dia 1 en hora de Chile, en UTC."""
        return datetime(self.anio, self.mes, 1, tzinfo=ZONA_CHILE).astimezone(UTC)

    def texto(self) -> str:
        return f"{self.anio:04d}-{self.mes:02d}"


@dataclass(frozen=True)
class Periodo:
    """Un solo mes calendario (hora de Chile)."""

    mes: Mes
    provisional: bool

    @property
    def inicio(self) -> datetime:
        return self.mes.inicio_utc()

    @property
    def fin(self) -> datetime:
        return self.mes.siguiente().inicio_utc()

    def texto(self) -> str:
        """«2026-11» (id_entidad de la auditoria y nombre del CSV)."""
        return self.mes.texto()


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


def leer_periodo(mes: object, ahora: datetime) -> Periodo:
    """Valida el mes pedido (422 con un mensaje en espanol si no sirve); vacio = el mes en curso."""
    actual = Mes.de(ahora)
    elegido = _leer_mes(mes) or actual
    if elegido > actual:
        raise ErrorIndicadores(422, MENSAJE_FUTURO)
    return Periodo(elegido, provisional=elegido == actual)


def rechazar_rango(campos: Container[str]) -> None:
    """422 si la consulta trae «desde» o «hasta» (la consulta por rango ya no existe)."""
    if any(campo in campos for campo in CAMPOS_DE_RANGO):
        raise ErrorIndicadores(422, MENSAJE_UN_MES)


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
    """Conteos crudos del mes (a lo mas unas decenas de filas agregadas).

    Se llama dentro de una transaccion preparada con preparar_transaccion.
    """
    return _calcular_entre(bd, periodo.inicio, periodo.fin)


def _calcular_entre(bd: Session, inicio: datetime, fin: datetime) -> Crudo:
    """Conteos crudos de las sesiones con creada_en en [inicio, fin).

    Interna: el panel solo consulta un mes (calcular). Las pruebas la usan para comprobar que dos
    meses contiguos suman lo mismo que un calculo de ambos juntos.
    """
    limites = {"inicio": inicio, "fin": fin}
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
    return _leer_en_transaccion(bd, lambda: calcular(bd, periodo))


def _leer_en_transaccion(bd: Session, lectura: Callable[[], Crudo]) -> Crudo:
    exigir_sin_transaccion(bd)  # antes del try: nunca deshace una transaccion ajena
    try:
        preparar_transaccion(bd)
        crudo = lectura()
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


# ---------------------------------------------------------------------------
# Supresion de grupos menores de cinco (funciones puras, RNF09)
# ---------------------------------------------------------------------------
# Un grupo de 1 a UMBRAL_GRUPO - 1 sesiones se oculta (HU18). Constante unica.
UMBRAL_GRUPO = 5

KPI_01 = "KPI-01"
KPI_04 = "KPI-04"
KPI_05 = "KPI-05"
TODAS = "Todas"
TOTAL = "Total"

CALCULADO = "calculado"
OCULTO = "oculto"
NO_CALCULABLE = "no_calculable"
SIN_DESAFIO = "sin_desafio"
ETIQUETAS_ESTADO = {
    CALCULADO: "Calculado",
    # La misma etiqueta para la supresion primaria y la complementaria: no delata cual es la fila
    # pequena.
    OCULTO: "Oculto (protección de datos)",
    NO_CALCULABLE: "No calculable",
    SIN_DESAFIO: "Sin desafío",
}


@dataclass(frozen=True)
class Fila:
    indicador: str
    estacion: str
    estado: str
    numerador: int | None = None
    denominador: int | None = None
    porcentaje: Decimal | None = None

    @property
    def etiqueta(self) -> str:
        return ETIQUETAS_ESTADO[self.estado]


@dataclass(frozen=True)
class Publicable:
    """El resultado ya suprimido: lo unico que se muestra o se exporta."""

    periodo: Periodo
    sesiones: int | None  # None: grupo de 1 a 4 sesiones («menos de 5»)
    filas: tuple[Fila, ...]
    codigos: tuple[str, ...]  # todas las estaciones del periodo (opciones del filtro)
    estacion: str | None = None  # filtro aplicado

    def de(self, indicador: str) -> tuple[Fila, ...]:
        return tuple(f for f in self.filas if f.indicador == indicador)


def porcentaje(numerador: int, denominador: int) -> Decimal:
    """Con un decimal y redondeo comercial (ROUND_HALF_UP), con Decimal: nunca float."""
    return (Decimal(numerador) * 100 / Decimal(denominador)).quantize(
        Decimal("0.1"), rounding=ROUND_HALF_UP
    )


def formato_porcentaje(valor: Decimal | None) -> str:
    """«40,0» (coma decimal, configuracion regional de Chile); vacio si no hay valor."""
    return "" if valor is None else format(valor, "f").replace(".", ",")


def _fila(indicador: str, estacion: str, conteo: Conteo) -> Fila:
    if not conteo.con_desafio:
        return Fila(indicador, estacion, SIN_DESAFIO)
    if conteo.sesiones == 0 or conteo.denominador == 0:
        return Fila(indicador, estacion, NO_CALCULABLE)
    if conteo.sesiones < UMBRAL_GRUPO:
        return Fila(indicador, estacion, OCULTO)
    return Fila(
        indicador,
        estacion,
        CALCULADO,
        conteo.numerador,
        conteo.denominador,
        porcentaje(conteo.numerador, conteo.denominador),
    )


def _ocultar(fila: Fila) -> Fila:
    return Fila(fila.indicador, fila.estacion, OCULTO)


def _complementaria(crudo: Crudo, filas: dict[str, Fila]) -> dict[str, Fila]:
    """KPI-05 es la unica tabla sumable: total - filas visibles = las filas ocultas juntas.

    Si el total se ve y hay filas ocultas, la union de las ocultas debe ser un grupo de al menos
    UMBRAL_GRUPO sesiones. Las filas se miden en sesiones, y una sesion puede estar en varias filas
    (dos filas de 4 pueden ser las mismas 4 sesiones), asi que se usa una cota inferior de la
    union: max(mayor grupo oculto, sesiones del total - suma de los grupos visibles). Mientras la
    cota no llegue al umbral, se oculta tambien la fila visible de menor grupo (empate: por
    codigo). Termina siempre: una fila visible tiene al menos UMBRAL_GRUPO sesiones, y sin filas
    visibles la cota es el total, que se ve solo si tiene al menos UMBRAL_GRUPO sesiones.
    """
    ocultas = [c for c, f in filas.items() if f.estado == OCULTO]
    if not ocultas:
        return filas
    visibles = [c for c, f in filas.items() if f.estado == CALCULADO]

    def cota() -> int:
        mayor_oculta = max(crudo.kpi05[c].sesiones for c in ocultas)
        resto = crudo.kpi05_total.sesiones - sum(crudo.kpi05[c].sesiones for c in visibles)
        return max(mayor_oculta, resto)

    filas = dict(filas)
    while cota() < UMBRAL_GRUPO:
        menor = min(visibles, key=lambda c: (crudo.kpi05[c].sesiones, c))
        visibles.remove(menor)
        ocultas.append(menor)
        filas[menor] = _ocultar(filas[menor])
    return filas


def suprimir(crudo: Crudo, periodo: Periodo) -> Publicable:
    """Supresion primaria (grupos de 1 a 4) y complementaria, siempre sobre la tabla completa."""
    filas04 = {c: _fila(KPI_04, c, conteo) for c, conteo in crudo.kpi04.items()}
    filas05 = {c: _fila(KPI_05, c, conteo) for c, conteo in crudo.kpi05.items()}
    total05 = _fila(KPI_05, TOTAL, crudo.kpi05_total)
    if total05.estado == CALCULADO:
        filas05 = _complementaria(crudo, filas05)
    filas = (
        _fila(KPI_01, TODAS, crudo.kpi01),
        *(filas04[c] for c in sorted(filas04)),
        *(filas05[c] for c in sorted(filas05)),
        total05,
    )
    sesiones = None if 0 < crudo.sesiones < UMBRAL_GRUPO else crudo.sesiones
    codigos = tuple(sorted(set(crudo.kpi04) | set(crudo.kpi05)))
    return Publicable(periodo=periodo, sesiones=sesiones, filas=filas, codigos=codigos)


def filtrar(publicable: Publicable, estacion: str | None) -> Publicable:
    """Solo elige filas ya suprimidas: nunca recalcula ni destapa nada.

    Con estacion quedan KPI-01, la fila de esa estacion en KPI-04 y KPI-05 y el total de KPI-05.
    """
    if estacion is None:
        return publicable
    if estacion not in publicable.codigos:
        raise ErrorIndicadores(422, MENSAJE_ESTACION)
    filas = tuple(f for f in publicable.filas if f.estacion in (estacion, TODAS, TOTAL))
    return replace(publicable, filas=filas, estacion=estacion)


# ---------------------------------------------------------------------------
# CSV para Excel con la configuracion regional de Chile
# ---------------------------------------------------------------------------
COLUMNAS_CSV = (
    "Indicador",
    "Estación",
    "Mes",
    "Numerador",
    "Denominador",
    "Porcentaje",
    "Estado",
)
AVISO_PROVISIONAL = "Resultados provisionales"
# Caracteres con los que una celda se interpretaria como formula en una planilla.
INICIO_PELIGROSO = ("=", "+", "-", "@", "\t", "\r")


def celda_segura(valor: str) -> str:
    """Antepone ' a toda celda que empiece por =, +, -, @, tabulacion o retorno de carro."""
    return "'" + valor if valor.startswith(INICIO_PELIGROSO) else valor


def _numero(valor: int | None) -> str:
    return "" if valor is None else str(valor)


def filas_csv(publicable: Publicable) -> list[list[str]]:
    """Encabezado y filas, ya con celda_segura. Solo codigos y numeros: ningun texto del
    contenido. Las filas ocultas van sin numeros, con su estado."""
    mes = publicable.periodo.texto()
    filas: list[list[str]] = [list(COLUMNAS_CSV)]
    if publicable.periodo.provisional:
        filas.append(["Aviso", "", mes, "", "", "", AVISO_PROVISIONAL])
    for fila in publicable.filas:
        filas.append(
            [
                fila.indicador,
                fila.estacion,
                mes,
                _numero(fila.numerador),
                _numero(fila.denominador),
                formato_porcentaje(fila.porcentaje),
                fila.etiqueta,
            ]
        )
    return [[celda_segura(celda) for celda in fila] for fila in filas]


def generar_csv(publicable: Publicable) -> bytes:
    """«;», coma decimal, UTF-8 con BOM (asi Excel reconoce las tildes) y CRLF; sin linea sep=."""
    salida = io.StringIO(newline="")
    escritor = csv.writer(salida, delimiter=";", quoting=csv.QUOTE_MINIMAL, lineterminator="\r\n")
    escritor.writerows(filas_csv(publicable))
    return salida.getvalue().encode("utf-8-sig")


def nombre_csv(periodo: Periodo, ahora: datetime) -> str:
    """indicadores_2026-11_20261125-0948.csv (el mes consultado y la hora de Chile)."""
    if ahora.tzinfo is None:
        ahora = ahora.replace(tzinfo=UTC)
    marca = ahora.astimezone(ZONA_CHILE).strftime("%Y%m%d-%H%M")
    return f"indicadores_{periodo.texto()}_{marca}.csv"


# ---------------------------------------------------------------------------
# Consulta y exportacion, con su auditoria en la misma transaccion
# ---------------------------------------------------------------------------
ROL_ENCARGADO = "encargado"
ENTIDAD = "indicadores"
ACCION_CONSULTAR = "consultar"
ACCION_EXPORTAR = "exportar"
MENSAJE_SIN_PERMISO = "Sin permiso: solo el rol encargado consulta y exporta los indicadores."


def consultar(
    bd: Session,
    id_actor: int,
    periodo: Periodo,
    estacion: str | None,
    accion: str = ACCION_CONSULTAR,
) -> Publicable:
    """Calcula, suprime, filtra y audita («consultar» o «exportar») en UNA transaccion.

    - El rol encargado se relee dentro de la transaccion (403 sin auditar aqui: la vista audita el
      POST negado).
    - La auditoria guarda solo el periodo y la estacion (id_entidad), nunca resultados.
    - Falla cerrado: si la auditoria falla, la excepcion sale y no se entrega nada. Un tiempo
      agotado da 503 sin auditar (tampoco se entrega nada); una estacion que no esta en el periodo,
      422 sin auditar.
    """
    if accion not in (ACCION_CONSULTAR, ACCION_EXPORTAR):
        raise ValueError("Accion de indicadores no contemplada.")
    exigir_sin_transaccion(bd)  # antes del try: nunca deshace una transaccion ajena
    try:
        preparar_transaccion(bd)
        if not tiene_rol(bd, id_actor, ROL_ENCARGADO):
            raise ErrorIndicadores(403, MENSAJE_SIN_PERMISO)
        resultado = filtrar(suprimir(calcular(bd, periodo), periodo), estacion)
        auditoria.registrar(
            bd,
            accion=accion,
            entidad=ENTIDAD,
            id_entidad=id_entidad(periodo, estacion),
            id_usuario=id_actor,
        )
        bd.commit()
        return resultado
    except OperationalError as error:
        bd.rollback()
        if es_tiempo_agotado(error):
            raise ErrorIndicadores(503, MENSAJE_TIEMPO) from None
        raise
    except BaseException:
        bd.rollback()
        raise
