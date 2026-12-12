"""Tablero de indicadores del panel (Fase 4b, P1; HU18): tarjetas y graficos de barras.

Solo arma datos de presentacion a partir del resultado YA SUPRIMIDO (Publicable): no consulta la
base ni destapa nada. Los graficos son SVG dibujados por la plantilla (sin bibliotecas ni CDN; la
demostracion va sin internet) y cada uno trae una tabla con los mismos datos.

Escala: porcentaje de 0 a 100, siempre la misma, con una sola serie por grafico (sin leyenda; el
titulo dice que se mide). La barra ocupa a lo mas ESCALA_ANCHO % del ancho para que el valor quepa
a la derecha. Metas del Informe 2 (Tabla de KPI): KPI-01 y KPI-04 >= 70 %, KPI-05 >= 60 %.
"""

from dataclasses import dataclass
from decimal import Decimal

from app.servicio_indicadores import (
    CALCULADO,
    KPI_01,
    KPI_04,
    KPI_05,
    NO_CALCULABLE,
    OCULTO,
    TOTAL,
    UMBRAL_GRUPO,
    Fila,
    Publicable,
    formato_porcentaje,
)

ESCALA_ANCHO = Decimal("80")
METAS = {KPI_01: 70, KPI_04: 70, KPI_05: 60}
ALTO_FILA = 54  # px por barra (etiqueta arriba, barra abajo)
MARGEN_SUPERIOR = 22  # px para las marcas del eje (0 %, 50 %, 100 %)
LARGO_ETIQUETA = 44


def _recortar(texto: str, largo: int = LARGO_ETIQUETA) -> str:
    return texto if len(texto) <= largo else texto[: largo - 1].rstrip() + "…"


def texto_valor(fila: Fila) -> str:
    if fila.estado == CALCULADO and fila.porcentaje is not None:
        return f"{formato_porcentaje(fila.porcentaje)} %"
    return fila.etiqueta


@dataclass(frozen=True)
class Barra:
    codigo: str
    nombre: str
    fila: Fila
    unidad: str  # «sesiones», «respuestas»

    @property
    def etiqueta(self) -> str:
        return _recortar(f"{self.codigo} · {self.nombre}" if self.nombre else self.codigo)

    @property
    def etiqueta_completa(self) -> str:
        return f"{self.codigo} · {self.nombre}" if self.nombre else self.codigo

    @property
    def calculada(self) -> bool:
        return self.fila.estado == CALCULADO and self.fila.porcentaje is not None

    @property
    def ancho(self) -> str:
        """Ancho de la barra en % del grafico (texto para el atributo SVG)."""
        if not self.calculada or self.fila.porcentaje is None:
            return "0"
        return format(self.fila.porcentaje * ESCALA_ANCHO / 100, "f")

    @property
    def valor(self) -> str:
        return texto_valor(self.fila)

    @property
    def descripcion(self) -> str:
        """Texto alternativo de la barra (tambien la ayuda al pasar el puntero)."""
        if self.calculada:
            return (
                f"{self.etiqueta_completa}: {self.fila.numerador} de {self.fila.denominador} "
                f"{self.unidad} ({self.valor})"
            )
        return f"{self.etiqueta_completa}: {self.valor}"


@dataclass(frozen=True)
class Grafico:
    ident: str
    titulo: str
    descripcion: str
    columna: str  # encabezado de la primera columna de la tabla
    unidad: str
    barras: tuple[Barra, ...]
    meta: int | None = None

    @property
    def alto(self) -> int:
        return MARGEN_SUPERIOR + ALTO_FILA * len(self.barras) + 4

    @property
    def ancho_pista(self) -> str:
        return format(ESCALA_ANCHO, "f")

    @property
    def x_meta(self) -> str | None:
        if self.meta is None:
            return None
        return format(Decimal(self.meta) * ESCALA_ANCHO / 100, "f")

    @property
    def marcas(self) -> tuple[tuple[str, str], ...]:
        """(x en %, texto) de las marcas del eje: 0 %, 50 % y 100 %."""
        return tuple((format(Decimal(v) * ESCALA_ANCHO / 100, "f"), f"{v} %") for v in (0, 50, 100))

    @property
    def con_datos(self) -> bool:
        return any(b.calculada for b in self.barras)

    @property
    def resumen(self) -> str:
        """Todos los valores en una frase (texto alternativo del SVG)."""
        return "; ".join(b.descripcion for b in self.barras) + "."


@dataclass(frozen=True)
class Tarjeta:
    nombre: str
    valor: str
    detalle: str
    clase: str = ""


def _por_estacion(resultado: Publicable, indicador: str) -> tuple[Fila, ...]:
    return tuple(f for f in resultado.de(indicador) if f.estacion.startswith("EST-"))


def _nombres(resultado: Publicable) -> tuple[dict[str, str], dict[str, str]]:
    if resultado.tablero is None:
        return {}, {}
    return resultado.tablero.nombres_estacion, resultado.tablero.nombres_insignia


def _paso(k: str, total: int) -> str:
    """Etiqueta de un paso del embudo: «Al menos 3 estaciones»; el ultimo, «Las 8 estaciones»."""
    if k == str(total) and total > 1:
        return f"Las {total} estaciones"
    return f"Al menos {k} estación" if k == "1" else f"Al menos {k} estaciones"


def graficos(resultado: Publicable) -> tuple[Grafico, ...]:
    estaciones, insignias = _nombres(resultado)
    lista = [
        Grafico(
            ident="grafico-visitas",
            titulo="Visitas por estación",
            descripcion=(
                "Visitas entre las sesiones cuya versión incluye la estación (KPI-04). "
                "La línea marca la meta del Informe 2 (70 %)."
            ),
            columna="Estación",
            unidad="sesiones",
            barras=tuple(
                Barra(f.estacion, estaciones.get(f.estacion, ""), f, "sesiones")
                for f in _por_estacion(resultado, KPI_04)
            ),
            meta=METAS[KPI_04],
        ),
        Grafico(
            ident="grafico-aciertos",
            titulo="Aciertos en el primer intento por desafío",
            descripcion=(
                "Respuestas correctas en el primer intento de cada desafío (KPI-05; RN05: los "
                "reintentos no cuentan). La línea marca la meta del Informe 2 (60 %)."
            ),
            columna="Desafío de la estación",
            unidad="respuestas",
            barras=tuple(
                Barra(f.estacion, estaciones.get(f.estacion, ""), f, "respuestas")
                for f in _por_estacion(resultado, KPI_05)
            ),
            meta=METAS[KPI_05],
        ),
    ]
    if resultado.tablero is not None:
        pasos = resultado.tablero.embudo
        lista.insert(
            1,
            Grafico(
                ident="grafico-embudo",
                titulo="Embudo del recorrido",
                descripcion=(
                    "Porcentaje de las sesiones del mes que visitaron al menos 1, 2, 3… "
                    "estaciones de su versión del recorrido."
                ),
                columna="Avance",
                unidad="sesiones",
                barras=tuple(
                    Barra(_paso(f.estacion, len(pasos)), "", f, "sesiones") for f in pasos
                ),
            ),
        )
        lista.append(
            Grafico(
                ident="grafico-insignias",
                titulo="Insignias obtenidas",
                descripcion=(
                    "Porcentaje de las sesiones del mes que obtuvieron cada insignia (entre las "
                    "sesiones cuya versión la ofrece)."
                ),
                columna="Insignia",
                unidad="sesiones",
                barras=tuple(
                    Barra(f.estacion, insignias.get(f.estacion, ""), f, "sesiones")
                    for f in resultado.tablero.insignias
                ),
            )
        )
    return tuple(g for g in lista if g.barras)


def _tarjeta_porcentaje(nombre: str, fila: Fila | None, unidad: str, meta: int) -> Tarjeta:
    if fila is None:
        return Tarjeta(nombre, "—", "Sin datos en el mes")
    if fila.estado == CALCULADO and fila.porcentaje is not None:
        return Tarjeta(
            nombre,
            texto_valor(fila),
            f"{fila.numerador} de {fila.denominador} {unidad} · meta ≥ {meta} %",
        )
    return Tarjeta(nombre, fila.etiqueta, f"Meta ≥ {meta} %")


def tarjetas(resultado: Publicable) -> tuple[Tarjeta, ...]:
    estaciones, _ = _nombres(resultado)
    if resultado.sesiones is None:
        sesiones = Tarjeta("Sesiones del mes", f"Menos de {UMBRAL_GRUPO}", "Grupo pequeño: oculto")
    else:
        sesiones = Tarjeta(
            "Sesiones del mes", str(resultado.sesiones), "Con envío de datos aceptado"
        )
    kpi01 = next(iter(resultado.de(KPI_01)), None)
    total05 = next((f for f in resultado.de(KPI_05) if f.estacion == TOTAL), None)
    lista = [
        sesiones,
        _tarjeta_porcentaje("Recorrido completo (KPI-01)", kpi01, "sesiones", METAS[KPI_01]),
        _tarjeta_porcentaje(
            "Aciertos al primer intento (KPI-05)", total05, "respuestas", METAS[KPI_05]
        ),
    ]
    visitas = [
        f
        for f in _por_estacion(resultado, KPI_04)
        if f.estado == CALCULADO and f.porcentaje is not None
    ]
    if visitas:
        mayor = max(visitas, key=lambda f: (f.porcentaje or Decimal(0), f.estacion))
        nombre = estaciones.get(mayor.estacion, "")
        lista.append(
            Tarjeta(
                "Estación seleccionada" if resultado.estacion else "Mayor cobertura por estación",
                mayor.estacion,
                f"{nombre + ' · ' if nombre else ''}{texto_valor(mayor)} de cobertura",
            )
        )
    if resultado.tablero is not None and resultado.tablero.insignias:
        filas = resultado.tablero.insignias
        if any(f.estado == OCULTO for f in filas):
            lista.append(Tarjeta("Insignias obtenidas", "Oculto", "Protección de datos"))
        elif all(f.estado == NO_CALCULABLE for f in filas):
            lista.append(Tarjeta("Insignias obtenidas", "0", "Sin sesiones en el mes"))
        else:
            total = sum(f.numerador or 0 for f in filas)
            lista.append(Tarjeta("Insignias obtenidas", str(total), "Entre todas las insignias"))
    clases = ("", "verde", "acento", "celeste", "")
    return tuple(
        Tarjeta(t.nombre, t.valor, t.detalle, clases[i % len(clases)]) for i, t in enumerate(lista)
    )
