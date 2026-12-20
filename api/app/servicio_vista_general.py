"""Vista general del panel (fase 1 de docs/especificacion/09_panel.md; solo datos, sin pantalla).

Un mes calendario por consulta, con las mismas reglas que los indicadores
(app/servicio_indicadores.py, decisiones del guia del 25/11/2026): limites en hora de Chile, mes
en curso provisional, nunca un mes futuro; el mes de una sesion lo define sesion_visita.creada_en
y cada sesion se mide contra su propia version (RN01). Se agregan cifras de actividad, especies,
insignias, avatares y avisos de operacion, mas los puntos 1 a 4 del mes anterior (comparacion de
la fase 2).

Supresion (RNF09), mas estricta que la de los indicadores y nunca menos:
- Toda cifra derivada de sesiones se oculta si vale de 1 a 4 o si la forman de 1 a 4 sesiones
  distintas. Si las sesiones del mes son de 1 a 4, se oculta todo lo derivado de ellas (incluso
  un 0).
- Coherencia con la pantalla de indicadores, para que restar no destape nada: pasaportes, su tasa y
  los sellos se ocultan si los indicadores ocultan KPI-01 (que se oculta si alguna fila de KPI-04
  lo esta); desafios respondidos y acierto, si ocultan el total de KPI-05 (lo ocultan si algun
  desafio disponible tiene de 0 a 4 sesiones con primer intento); insignias otorgadas y sesiones
  con insignia, si el tablero oculta alguna insignia.
- Una tasa se oculta si su numerador o su denominador estan ocultos; sin denominador es
  «No calculable». Un mes sin datos da 0 (no se oculta).
- Avatares (sin relacion con sesiones) y eventos rechazados: de 1 a 4 se ocultan; con respaldo se
  oculta tambien si los creados estan ocultos; cada motivo de rechazo se oculta si sus eventos o
  sus sesiones distintas son de 1 a 4, y el total si algun motivo esta oculto (complemento).

Los eventos rechazados se cuentan por evento_sincronizacion.recibido_en (cuando llegaron al
servidor: es un aviso de operacion, no una cifra de la visita). Sus motivos son textos del servidor
con partes variables (codigo de estacion, numero de version); en SQL se agrupan en los codigos fijos
de MOTIVOS_RECHAZO, sin que el texto llegue a Python.

Todo es agregado en SQL (ninguna fila de sesion llega a Python), en una transaccion REPEATABLE READ
con statement_timeout. consultar_vista_general relee el rol encargado y audita «consultar» con
entidad «vista_general» y el mes (nunca resultados) en la misma transaccion.
"""

from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app import auditoria
from app.servicio_contenido import tiene_rol
from app.servicio_indicadores import (
    _SES,
    ACCION_CONSULTAR,
    ACCION_EXPORTAR,
    CALCULADO,
    KPI_01,
    KPI_04,
    KPI_05,
    MENSAJE_TIEMPO,
    NO_CALCULABLE,
    OCULTO,
    ROL_ENCARGADO,
    TODAS,
    TOTAL,
    UMBRAL_GRUPO,
    Crudo,
    CrudoTablero,
    ErrorIndicadores,
    Mes,
    Periodo,
    Publicable,
    calcular,
    calcular_tablero,
    es_tiempo_agotado,
    exigir_sin_transaccion,
    porcentaje,
    preparar_transaccion,
    suprimir,
    suprimir_tablero,
)

ENTIDAD = "vista_general"
MENSAJE_SIN_PERMISO = "Sin permiso: solo el rol encargado consulta la vista general."
TEXTO_MENOS_DE_5 = f"menos de {UMBRAL_GRUPO}"
TEXTO_NO_CALCULABLE = "No calculable"

# Codigo fijo y etiqueta del panel de cada motivo de rechazo guardado por app/servicio_eventos.py.
# El orden es el de la pantalla. «otro» recoge cualquier texto que no calce con un patron.
MOTIVOS_RECHAZO: tuple[tuple[str, str], ...] = (
    ("visita_repetida", "Estación ya visitada en la sesión (RN02)"),
    ("primer_intento_repetido", "Primer intento repetido (RN05)"),
    ("insignia_repetida", "Insignia ya obtenida en la sesión"),
    ("estacion_inexistente", "Estación que no existe en la versión de la sesión"),
    ("sin_desafio", "Respuesta a una estación sin desafío"),
    ("opcion_inexistente", "Opción que no existe en el desafío"),
    ("insignia_inexistente", "Insignia que no existe en la versión de la sesión"),
    ("otro", "Otro motivo"),
)
ETIQUETAS_MOTIVO = dict(MOTIVOS_RECHAZO)

# Patrones LIKE de los textos de app/servicio_eventos.py (_resolver y motivos_unicidad). El
# primero que calza gana; test_vista_general los comprueba con eventos reales por la API.
_PATRONES_MOTIVO = (
    ("visita_repetida", "La estación % ya fue visitada en esta sesión (RN02)."),
    ("primer_intento_repetido", "Ya hay un primer intento para el desafío % (RN05)."),
    ("insignia_repetida", "La insignia % ya fue obtenida en esta sesión."),
    ("estacion_inexistente", "La estación % no existe en la versión %"),
    ("sin_desafio", "La estación % no tiene desafío."),
    ("opcion_inexistente", "La opción % no existe en el desafío %"),
    ("insignia_inexistente", "La insignia % no existe en la versión %"),
)
_CASO_MOTIVO = (
    "CASE "
    + " ".join(
        f"WHEN motivo_rechazo LIKE '{patron}' THEN '{codigo}'"
        for codigo, patron in _PATRONES_MOTIVO
    )
    + " ELSE 'otro' END"
)


# ---------------------------------------------------------------------------
# Resultado ya suprimido (lo unico que sale del servicio)
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class Cifra:
    """Un conteo publicable. estado CALCULADO con valor, u OCULTO sin valor («menos de 5»)."""

    estado: str
    valor: int | None = None

    @property
    def oculta(self) -> bool:
        return self.estado == OCULTO

    @property
    def texto(self) -> str:
        """«12» o «menos de 5» (lo que muestra la pantalla)."""
        return TEXTO_MENOS_DE_5 if self.valor is None else str(self.valor)


@dataclass(frozen=True)
class Tasa:
    """Un porcentaje publicable. CALCULADO trae numerador, denominador y porcentaje (Decimal con
    un decimal, como los indicadores); OCULTO y NO_CALCULABLE no traen numeros."""

    estado: str
    numerador: int | None = None
    denominador: int | None = None
    porcentaje: Decimal | None = None

    @property
    def texto(self) -> str:
        """«40,0 %», «menos de 5» o «No calculable»."""
        if self.estado == NO_CALCULABLE:
            return TEXTO_NO_CALCULABLE
        if self.porcentaje is None:
            return TEXTO_MENOS_DE_5
        return format(self.porcentaje, "f").replace(".", ",") + " %"


@dataclass(frozen=True)
class Actividad:
    """Puntos 1 a 4 de la vista general de un mes (tambien los del mes anterior)."""

    periodo: Periodo
    sesiones: Cifra
    pasaportes_completados: Cifra
    tasa_completados: Tasa
    sellos: Cifra
    desafios_respondidos: Cifra
    acierto_primer_intento: Tasa


@dataclass(frozen=True)
class Rechazo:
    """Eventos rechazados del mes con un motivo (codigo fijo de MOTIVOS_RECHAZO)."""

    codigo: str
    etiqueta: str
    eventos: Cifra


@dataclass(frozen=True)
class VistaGeneral:
    periodo: Periodo
    actividad: Actividad
    especies_descubiertas: Cifra  # pares (sesion, especie) distintos
    especies_distintas: Cifra  # codigos ESP-NN distintos descubiertos en el mes
    insignias_otorgadas: Cifra
    sesiones_con_insignia: Cifra
    avatares_creados: Cifra
    avatares_con_respaldo: Cifra
    rechazos: tuple[Rechazo, ...]  # todos los motivos, en el orden de MOTIVOS_RECHAZO
    rechazos_total: Cifra
    numero_borrador: int | None  # numero de la version en borrador (a lo sumo una), o None
    numero_publicada: int | None  # numero de la version publicada, o None
    anterior: Actividad  # puntos 1 a 4 del mes anterior, suprimido por separado

    @property
    def hay_borrador(self) -> bool:
        return self.numero_borrador is not None

    @property
    def hay_rechazos(self) -> bool:
        """Hubo al menos un evento rechazado en el mes (aunque su numero este oculto)."""
        return any(r.eventos.oculta or (r.eventos.valor or 0) > 0 for r in self.rechazos)


# ---------------------------------------------------------------------------
# Calculo (conteos crudos; nunca salen del modulo sin suprimir)
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class Grupo:
    """Un conteo y el numero de sesiones distintas que lo forman (tamano del grupo)."""

    valor: int
    sesiones: int


@dataclass(frozen=True)
class CrudoMes:
    indicadores: Crudo  # KPI-01, KPI-04 y KPI-05 del mes (servicio_indicadores.calcular)
    sellos: Grupo


@dataclass(frozen=True)
class CrudoVista:
    mes: CrudoMes
    anterior: CrudoMes
    tablero: CrudoTablero
    especies_descubiertas: Grupo
    especies_distintas: Grupo
    insignias_otorgadas: Grupo
    avatares_creados: int
    avatares_con_respaldo: int
    rechazos: dict[str, Grupo]
    numero_borrador: int | None
    numero_publicada: int | None


# RN01: la estacion visitada es de la version de la sesion.
SQL_SELLOS = f"""
WITH {_SES}
SELECT count(*) AS valor, count(DISTINCT ve.uuid_sesion) AS sesiones
FROM visita_estacion ve
JOIN ses ON ses.uuid_sesion = ve.uuid_sesion
JOIN estacion e ON e.id_estacion = ve.id_estacion AND e.id_version = ses.id_version
"""

# RN06: especies de las estaciones visitadas, una vez por sesion y codigo de especie.
SQL_ESPECIES = f"""
WITH {_SES},
descubiertas AS (
  SELECT DISTINCT ve.uuid_sesion, esp.codigo
  FROM visita_estacion ve
  JOIN ses ON ses.uuid_sesion = ve.uuid_sesion
  JOIN estacion e ON e.id_estacion = ve.id_estacion AND e.id_version = ses.id_version
  JOIN estacion_especie ee ON ee.id_estacion = e.id_estacion
  JOIN especie esp ON esp.id_especie = ee.id_especie AND esp.id_version = ses.id_version
)
SELECT count(*) AS pares, count(DISTINCT codigo) AS distintas,
       count(DISTINCT uuid_sesion) AS sesiones
FROM descubiertas
"""

SQL_INSIGNIAS_OTORGADAS = f"""
WITH {_SES}
SELECT count(*) AS valor, count(DISTINCT io.uuid_sesion) AS sesiones
FROM insignia_obtenida io
JOIN ses ON ses.uuid_sesion = io.uuid_sesion
JOIN insignia i ON i.id_insignia = io.id_insignia AND i.id_version = ses.id_version
"""

# Solo conteos; la columna respaldo (JSONB) no se lee: version_respaldo >= 1 equivale a tenerlo.
SQL_AVATARES = """
SELECT count(*) AS creados, count(*) FILTER (WHERE version_respaldo >= 1) AS con_respaldo
FROM avatar WHERE creado_en >= :inicio AND creado_en < :fin
"""

SQL_RECHAZOS = f"""
SELECT {_CASO_MOTIVO} AS codigo, count(*) AS eventos, count(DISTINCT uuid_sesion) AS sesiones
FROM evento_sincronizacion
WHERE estado = 'rechazado' AND recibido_en >= :inicio AND recibido_en < :fin
GROUP BY 1
"""

SQL_VERSIONES = """
SELECT (SELECT numero FROM version_recorrido WHERE estado = 'borrador') AS borrador,
       (SELECT numero FROM version_recorrido WHERE estado = 'publicada') AS publicada
"""


def mes_anterior(mes: Mes) -> Mes:
    return Mes(mes.anio - 1, 12) if mes.mes == 1 else Mes(mes.anio, mes.mes - 1)


def periodo_anterior(periodo: Periodo) -> Periodo:
    """El mes anterior nunca es el mes en curso: no es provisional."""
    return Periodo(mes_anterior(periodo.mes), provisional=False)


def _limites(periodo: Periodo) -> dict[str, object]:
    return {"inicio": periodo.inicio, "fin": periodo.fin}


def _calcular_mes(bd: Session, periodo: Periodo) -> CrudoMes:
    fila = bd.execute(text(SQL_SELLOS), _limites(periodo)).one()
    return CrudoMes(indicadores=calcular(bd, periodo), sellos=Grupo(fila.valor, fila.sesiones))


def calcular_vista(bd: Session, periodo: Periodo) -> CrudoVista:
    """Conteos crudos del mes y del anterior. Se llama dentro de una transaccion preparada con
    preparar_transaccion (todas las consultas ven la misma foto)."""
    limites = _limites(periodo)
    especies = bd.execute(text(SQL_ESPECIES), limites).one()
    insignias = bd.execute(text(SQL_INSIGNIAS_OTORGADAS), limites).one()
    avatares = bd.execute(text(SQL_AVATARES), limites).one()
    rechazos = {
        f.codigo: Grupo(f.eventos, f.sesiones) for f in bd.execute(text(SQL_RECHAZOS), limites)
    }
    versiones = bd.execute(text(SQL_VERSIONES)).one()
    return CrudoVista(
        mes=_calcular_mes(bd, periodo),
        anterior=_calcular_mes(bd, periodo_anterior(periodo)),
        tablero=calcular_tablero(bd, periodo),
        especies_descubiertas=Grupo(especies.pares, especies.sesiones),
        especies_distintas=Grupo(especies.distintas, especies.sesiones),
        insignias_otorgadas=Grupo(insignias.valor, insignias.sesiones),
        avatares_creados=avatares.creados,
        avatares_con_respaldo=avatares.con_respaldo,
        rechazos=rechazos,
        numero_borrador=versiones.borrador,
        numero_publicada=versiones.publicada,
    )


# ---------------------------------------------------------------------------
# Supresion (funciones puras, RNF09)
# ---------------------------------------------------------------------------
def _pequeno(n: int) -> bool:
    return 0 < n < UMBRAL_GRUPO


def cifra(valor: int, sesiones: int | None = None, *, oculta: bool = False) -> Cifra:
    """Oculta si se pide, si el valor es de 1 a 4 o si lo forman de 1 a 4 sesiones."""
    if oculta or _pequeno(valor) or (sesiones is not None and _pequeno(sesiones)):
        return Cifra(OCULTO)
    return Cifra(CALCULADO, valor)


def tasa(numerador: Cifra, denominador: Cifra) -> Tasa:
    """Sin denominador: No calculable. Con numerador o denominador oculto: oculta."""
    if denominador.valor == 0:
        return Tasa(NO_CALCULABLE)
    if numerador.valor is None or denominador.valor is None:
        return Tasa(OCULTO)
    return Tasa(
        CALCULADO,
        numerador.valor,
        denominador.valor,
        porcentaje(numerador.valor, denominador.valor),
    )


def _estado(publicable: Publicable, indicador: str, estacion: str) -> str | None:
    return next((f.estado for f in publicable.de(indicador) if f.estacion == estacion), None)


def suprimir_actividad(crudo: CrudoMes, periodo: Periodo) -> Actividad:
    """Puntos 1 a 4, coherentes con la supresion de la pantalla de indicadores del mismo mes."""
    ind = crudo.indicadores
    publicable = suprimir(ind, periodo)
    pocas = _pequeno(ind.sesiones)
    oculto_visitas = (
        pocas
        or _estado(publicable, KPI_01, TODAS) == OCULTO
        or any(f.estado == OCULTO for f in publicable.de(KPI_04))
    )
    oculto_respuestas = pocas or _estado(publicable, KPI_05, TOTAL) == OCULTO

    sesiones = cifra(ind.sesiones)
    completados = cifra(ind.kpi01.numerador, oculta=oculto_visitas)
    total05 = ind.kpi05_total
    respondidos = cifra(total05.denominador, total05.sesiones, oculta=oculto_respuestas)
    correctas = cifra(total05.numerador, oculta=oculto_respuestas)
    return Actividad(
        periodo=periodo,
        sesiones=sesiones,
        pasaportes_completados=completados,
        tasa_completados=tasa(completados, sesiones),
        sellos=cifra(crudo.sellos.valor, crudo.sellos.sesiones, oculta=oculto_visitas),
        desafios_respondidos=respondidos,
        acierto_primer_intento=tasa(correctas, respondidos),
    )


def suprimir_vista(crudo: CrudoVista, periodo: Periodo) -> VistaGeneral:
    """Todo el resultado ya suprimido (funcion pura)."""
    ind = crudo.mes.indicadores
    pocas = _pequeno(ind.sesiones)
    tablero = suprimir_tablero(crudo.tablero, suprimir(ind, periodo))
    oculto_insignias = pocas or any(f.estado == OCULTO for f in tablero.insignias)
    otorgadas = crudo.insignias_otorgadas

    creados = cifra(crudo.avatares_creados)
    rechazos = tuple(
        Rechazo(
            codigo,
            etiqueta,
            cifra(crudo.rechazos[codigo].valor, crudo.rechazos[codigo].sesiones)
            if codigo in crudo.rechazos
            else Cifra(CALCULADO, 0),
        )
        for codigo, etiqueta in MOTIVOS_RECHAZO
    )
    total_rechazos = sum(g.valor for g in crudo.rechazos.values())
    return VistaGeneral(
        periodo=periodo,
        actividad=suprimir_actividad(crudo.mes, periodo),
        especies_descubiertas=cifra(
            crudo.especies_descubiertas.valor, crudo.especies_descubiertas.sesiones, oculta=pocas
        ),
        especies_distintas=cifra(
            crudo.especies_distintas.valor, crudo.especies_distintas.sesiones, oculta=pocas
        ),
        insignias_otorgadas=cifra(otorgadas.valor, otorgadas.sesiones, oculta=oculto_insignias),
        sesiones_con_insignia=cifra(otorgadas.sesiones, oculta=oculto_insignias),
        avatares_creados=creados,
        avatares_con_respaldo=cifra(crudo.avatares_con_respaldo, oculta=creados.oculta),
        rechazos=rechazos,
        rechazos_total=cifra(total_rechazos, oculta=any(r.eventos.oculta for r in rechazos)),
        numero_borrador=crudo.numero_borrador,
        numero_publicada=crudo.numero_publicada,
        anterior=suprimir_actividad(crudo.anterior, periodo_anterior(periodo)),
    )


# ---------------------------------------------------------------------------
# Consulta del panel, con su auditoria en la misma transaccion
# ---------------------------------------------------------------------------
def consultar_vista_general(
    bd: Session, id_actor: int, periodo: Periodo, accion: str = ACCION_CONSULTAR
) -> VistaGeneral:
    """Relee el rol encargado, calcula, suprime y audita la accion en UNA transaccion.

    - `accion`: ACCION_CONSULTAR (pantalla) o ACCION_EXPORTAR (CSV); otra da ValueError antes
      de abrir la transaccion. Cada llamada deja una sola fila de auditoria con esa accion.

    - 403 (ErrorIndicadores) si el actor no tiene el rol encargado, sin auditar aqui.
    - 503 (ErrorIndicadores) si se agota statement_timeout; no se entrega nada.
    - La auditoria guarda solo el mes (id_entidad «AAAA-MM»), nunca resultados. Si falla, la
      excepcion sale y no se entrega nada (falla cerrado).
    """
    if accion not in (ACCION_CONSULTAR, ACCION_EXPORTAR):
        raise ValueError("Accion de la vista general no contemplada.")
    exigir_sin_transaccion(bd)  # antes del try: nunca deshace una transaccion ajena
    try:
        preparar_transaccion(bd)
        if not tiene_rol(bd, id_actor, ROL_ENCARGADO):
            raise ErrorIndicadores(403, MENSAJE_SIN_PERMISO)
        vista = suprimir_vista(calcular_vista(bd, periodo), periodo)
        auditoria.registrar(
            bd,
            accion=accion,
            entidad=ENTIDAD,
            id_entidad=periodo.texto(),
            id_usuario=id_actor,
        )
        bd.commit()
        return vista
    except OperationalError as error:
        bd.rollback()
        if es_tiempo_agotado(error):
            raise ErrorIndicadores(503, MENSAJE_TIEMPO) from None
        raise
    except BaseException:
        bd.rollback()
        raise
