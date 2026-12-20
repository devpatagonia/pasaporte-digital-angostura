"""Validacion de campo del contenido que se edita en el panel (HU16, parte 6b), nivel 1 de 2.

Se aplica en cada guardado, antes de tocar la base. El nivel 2 (completitud de toda la version)
esta en app/contenido_completitud.py y no impide guardar.

- Todo texto se normaliza ANTES de validar y de calcular huellas: \\r\\n y \\r pasan a \\n y se
  quitan los espacios a los lados. Un texto solo con espacios queda vacio (y si es obligatorio, se
  rechaza).
- Se rechazan NUL, caracteres de control (salvo el salto de linea en los textos largos),
  surrogates (no se pueden guardar en UTF-8), los separadores U+2028 y U+2029 y los controles
  bidi U+202A-U+202E y U+2066-U+2069 (PROHIBIDOS). El largo maximo es el de la columna (varchar(n)
  cuenta caracteres); los textos largos (columna text) admiten hasta LARGO_TEXTO_LARGO.
- Codigos: EST-NN, ESP-NN, INS-NN (digitos ASCII). Se aceptan en minusculas y se guardan en
  mayusculas.
- Posiciones del mapa: numero de 0 a 100 con a lo mas 2 decimales (punto o coma). Un numero con
  mas decimales se RECHAZA, nunca se redondea en silencio; NaN, Infinity, signos y exponentes no
  son numeros validos aqui.
- Orden de la estacion: entero de 1 a 99. Umbral de insignia: entero de 1 a 32767 (smallint).
- grupo: flora o fauna; tipo_regla: los nueve de RN07 (rondas_superadas y plumas_obtenidas desde la
  migracion 0012; vuelo_perfecto, racha_maxima y gran_travesia desde la 0013; 19-12-2026).
Los mensajes van en espanol y nunca repiten el valor recibido. La etiqueta de cada mensaje es la
que se ve en el formulario (app/panel/plantillas/panel/contenido/), sin las pistas de rango entre
parentesis («(1 a 99)», «(1 a 32767)») que el propio mensaje ya dice.
"""

import re
import unicodedata
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from decimal import Decimal

GRUPOS = ("flora", "fauna")
TIPOS_REGLA = (
    "estaciones_visitadas",
    "recorrido_completo",
    "especies_descubiertas",
    "desafios_respondidos",
    "rondas_superadas",
    "plumas_obtenidas",
    "vuelo_perfecto",
    "racha_maxima",
    "gran_travesia",
)
ETIQUETAS_TIPO_REGLA = {
    "estaciones_visitadas": "Estaciones visitadas",
    "recorrido_completo": "Recorrido completo",
    "especies_descubiertas": "Especies descubiertas",
    "desafios_respondidos": "Desafíos respondidos",
    "rondas_superadas": "Rondas superadas",
    "plumas_obtenidas": "Plumas obtenidas",
    "vuelo_perfecto": "Vuelo perfecto",
    "racha_maxima": "Racha máxima",
    "gran_travesia": "Gran Travesía",
}
LARGO_TEXTO_LARGO = 5000
MAXIMO_OPCIONES = 4
ORDEN_MAXIMO = 99
UMBRAL_MAXIMO = 32767
# Se comparan con fullmatch: todo el texto, sin salto de linea final.
PATRONES_CODIGO = {
    "EST": re.compile(r"EST-[0-9]{2}"),
    "ESP": re.compile(r"ESP-[0-9]{2}"),
    "INS": re.compile(r"INS-[0-9]{2}"),
}
_POSICION = re.compile(r"^[0-9]{1,3}(?:\.[0-9]{1,2})?$")
_POSICION_MAS_DECIMALES = re.compile(r"^[0-9]{1,3}\.[0-9]{3,}$")
_ENTERO = re.compile(r"^[0-9]{1,5}$")


class ErroresCampo(Exception):
    """Errores por campo (nombre del campo del formulario -> mensaje en espanol)."""

    def __init__(self, errores: dict[str, str]) -> None:
        super().__init__("; ".join(errores))  # solo los nombres de los campos, nunca valores
        self.errores = errores


def normalizar(valor: object) -> str:
    """\\r\\n y \\r -> \\n y sin espacios a los lados. Lo que no es texto queda vacio."""
    if not isinstance(valor, str):
        return ""
    return valor.replace("\r\n", "\n").replace("\r", "\n").strip()


# Separadores de linea y de parrafo Unicode (U+2028, U+2029: cortan la linea como un \n, tambien
# en la app) y controles de direccion bidi (U+202A-U+202E, U+2066-U+2069: pueden mostrar el texto
# en otro orden que el guardado). No se admiten en ningun campo, ni de una linea ni multilinea.
PROHIBIDOS = frozenset("\u2028\u2029\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069")


def _caracter_valido(caracter: str, multilinea: bool) -> bool:
    if caracter == "\n":
        return multilinea
    if caracter in PROHIBIDOS:
        return False
    return unicodedata.category(caracter) not in ("Cc", "Cs")


class Validador:
    """Junta los errores de un formulario: cada metodo devuelve el valor limpio (o None)."""

    def __init__(self, datos: Mapping[str, object]) -> None:
        self.datos = datos
        self.errores: dict[str, str] = {}

    def _crudo(self, campo: str) -> str:
        return normalizar(self.datos.get(campo))

    def error(self, campo: str, mensaje: str) -> None:
        self.errores.setdefault(campo, mensaje)

    def texto(
        self,
        campo: str,
        etiqueta: str,
        maximo: int,
        *,
        obligatorio: bool = True,
        multilinea: bool = False,
    ) -> str | None:
        valor = self._crudo(campo)
        if not all(_caracter_valido(c, multilinea) for c in valor):
            self.error(
                campo,
                f"«{etiqueta}» contiene caracteres no válidos"
                + (" (no admite saltos de línea)." if "\n" in valor and not multilinea else "."),
            )
            return None
        if not valor:
            if obligatorio:
                # Forma imperativa: concuerda con cualquier etiqueta (HU19).
                self.error(campo, f"Complete «{etiqueta}».")
            return None
        if len(valor) > maximo:
            self.error(campo, f"«{etiqueta}» admite hasta {maximo} caracteres.")
            return None
        return valor

    def codigo(self, campo: str, etiqueta: str, prefijo: str) -> str | None:
        valor = self._crudo(campo).upper()
        if not PATRONES_CODIGO[prefijo].fullmatch(valor):
            self.error(
                campo,
                f"«{etiqueta}» debe tener el formato {prefijo}-NN (por ejemplo, {prefijo}-01).",
            )
            return None
        return valor

    def posicion(self, campo: str, etiqueta: str) -> Decimal | None:
        valor = self._crudo(campo).replace(",", ".")
        if _POSICION_MAS_DECIMALES.match(valor):
            self.error(campo, f"«{etiqueta}» admite a lo más 2 decimales (no se redondea).")
            return None
        if not _POSICION.match(valor) or Decimal(valor) > 100:
            self.error(campo, f"«{etiqueta}» debe ser un número entre 0 y 100.")
            return None
        return Decimal(valor)

    def entero(self, campo: str, etiqueta: str, minimo: int, maximo: int) -> int | None:
        valor = self._crudo(campo)
        if not _ENTERO.match(valor) or not minimo <= int(valor) <= maximo:
            self.error(campo, f"«{etiqueta}» debe ser un número entero entre {minimo} y {maximo}.")
            return None
        return int(valor)

    def opcion_de(self, campo: str, etiqueta: str, admitidos: Iterable[str]) -> str | None:
        valor = self._crudo(campo)
        if valor not in tuple(admitidos):
            self.error(campo, f"Elija «{etiqueta}» de la lista.")
            return None
        return valor

    def casilla(self, campo: str) -> bool:
        return self._crudo(campo) in ("1", "on", "true", "si")

    def lista(self, campo: str) -> list[str]:
        """Valores repetidos de un campo (casillas); acepta una lista o un texto."""
        crudo = self.datos.get(campo)
        valores = crudo if isinstance(crudo, list | tuple) else [crudo]
        return [normalizar(v) for v in valores if normalizar(v)]

    def terminar(self) -> None:
        if self.errores:
            raise ErroresCampo(self.errores)


# ---------------------------------------------------------------------------
# Datos ya validados que recibe el servicio
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class DatosOpcion:
    texto: str
    orden: int
    es_correcta: bool


@dataclass(frozen=True)
class DatosDesafio:
    enunciado: str
    retroalimentacion: str
    opciones: tuple[DatosOpcion, ...]  # por orden


@dataclass(frozen=True)
class DatosImagenFormulario:
    """Metadatos y decision sobre la imagen en el formulario de estacion o especie."""

    licencia_imagen: str | None = None
    origen_imagen: str | None = None
    texto_alternativo: str | None = None
    quitar_imagen: bool = False


@dataclass(frozen=True)
class DatosEstacion:
    nombre: str
    tema: str
    orden: int
    pos_x: Decimal
    pos_y: Decimal
    autoguiada: bool
    texto: str
    fuente: str
    especies: tuple[str, ...]  # codigos ESP-NN, sin repetir, ordenados
    desafio: DatosDesafio | None
    imagen: DatosImagenFormulario = DatosImagenFormulario()


@dataclass(frozen=True)
class DatosEspecie:
    nombre_comun: str
    nombre_cientifico: str
    grupo: str
    estado_conservacion: str | None
    descripcion: str
    lugar_observacion: str | None
    imagen: DatosImagenFormulario = DatosImagenFormulario()


@dataclass(frozen=True)
class DatosInsignia:
    nombre: str
    descripcion: str
    tipo_regla: str
    umbral: int


def leer_codigo(datos: Mapping[str, object], prefijo: str, etiqueta: str) -> str:
    v = Validador(datos)
    codigo = v.codigo("codigo", etiqueta, prefijo)
    v.terminar()
    assert codigo is not None
    return codigo


def _leer_imagen(
    v: Validador, *, tiene_imagen_actual: bool = False, sube_imagen: bool = False
) -> DatosImagenFormulario:
    quitar = v.casilla("quitar_imagen") and not sube_imagen
    tendra_imagen = sube_imagen or (tiene_imagen_actual and not quitar)
    licencia = v.texto("licencia_imagen", "Licencia de la imagen", 200, obligatorio=tendra_imagen)
    origen = v.texto("origen_imagen", "Origen o autor de la imagen", 200, obligatorio=tendra_imagen)
    alternativo = v.texto(
        "texto_alternativo", "Texto alternativo (accesibilidad)", 200, obligatorio=tendra_imagen
    )
    if not tendra_imagen:
        # Si quita la imagen, se limpian los metadatos sin obligar a borrarlos a mano.
        if quitar:
            return DatosImagenFormulario(quitar_imagen=True)
        # Si no hay imagen y el editor escribio metadatos sueltos, se informa junto al archivo.
        if any(x is not None for x in (licencia, origen, alternativo)):
            v.error(
                "archivo_imagen",
                "Suba una imagen para guardar la licencia, el origen y el texto alternativo.",
            )
        return DatosImagenFormulario()
    return DatosImagenFormulario(
        licencia_imagen=licencia,
        origen_imagen=origen,
        texto_alternativo=alternativo,
        quitar_imagen=False,
    )


def leer_estacion(
    datos: Mapping[str, object],
    *,
    tiene_imagen_actual: bool = False,
    sube_imagen: bool = False,
) -> DatosEstacion:
    v = Validador(datos)
    nombre = v.texto("nombre", "Nombre", 80)
    tema = v.texto("tema", "Tema", 80)
    orden = v.entero("orden", "Posición en el recorrido", 1, ORDEN_MAXIMO)
    pos_x = v.posicion("pos_x", "Posición horizontal en el mapa (%)")
    pos_y = v.posicion("pos_y", "Posición vertical en el mapa (%)")
    autoguiada = v.casilla("autoguiada")
    texto = v.texto("texto", "Texto", LARGO_TEXTO_LARGO, multilinea=True)
    fuente = v.texto("fuente", "Fuente", 300)
    imagen = _leer_imagen(v, tiene_imagen_actual=tiene_imagen_actual, sube_imagen=sube_imagen)
    especies = []
    for codigo in v.lista("especies"):
        codigo = codigo.upper()
        if not PATRONES_CODIGO["ESP"].fullmatch(codigo):
            v.error("especies", "Elija las especies de la lista.")
        elif codigo not in especies:
            especies.append(codigo)
    desafio = _leer_desafio(v) if v.casilla("tiene_desafio") else None
    v.terminar()
    assert nombre and tema and orden and pos_x is not None and pos_y is not None
    assert texto and fuente
    return DatosEstacion(
        nombre=nombre,
        tema=tema,
        orden=orden,
        pos_x=pos_x,
        pos_y=pos_y,
        autoguiada=autoguiada,
        texto=texto,
        fuente=fuente,
        especies=tuple(sorted(especies)),
        desafio=desafio,
        imagen=imagen,
    )


def _leer_desafio(v: Validador) -> DatosDesafio | None:
    enunciado = v.texto("enunciado", "Enunciado", 300)
    retroalimentacion = v.texto(
        "retroalimentacion", "Retroalimentación", LARGO_TEXTO_LARGO, multilinea=True
    )
    correcta = v._crudo("correcta")
    opciones: list[DatosOpcion] = []
    for fila in range(1, MAXIMO_OPCIONES + 1):
        texto = v.texto(f"opcion_texto_{fila}", f"Opción {fila}", 200, obligatorio=False)
        if texto is None:
            if correcta == str(fila) and f"opcion_texto_{fila}" not in v.errores:
                v.error("correcta", "La opción marcada como correcta está vacía.")
            continue
        orden = v.entero(
            f"opcion_orden_{fila}", f"Posición de la opción {fila}", 1, MAXIMO_OPCIONES
        )
        if orden is not None:
            opciones.append(DatosOpcion(texto, orden, correcta == str(fila)))
    ordenes = sorted(o.orden for o in opciones)
    if ordenes and ordenes != list(range(1, len(opciones) + 1)):
        v.error(
            "opciones",
            f"Las posiciones de las opciones deben ser 1 a {len(opciones)}, sin repetir.",
        )
    if enunciado is None or retroalimentacion is None:
        return None
    return DatosDesafio(
        enunciado, retroalimentacion, tuple(sorted(opciones, key=lambda o: o.orden))
    )


def leer_especie(
    datos: Mapping[str, object],
    *,
    tiene_imagen_actual: bool = False,
    sube_imagen: bool = False,
) -> DatosEspecie:
    v = Validador(datos)
    nombre_comun = v.texto("nombre_comun", "Nombre común", 80)
    nombre_cientifico = v.texto("nombre_cientifico", "Nombre científico", 120)
    grupo = v.opcion_de("grupo", "Grupo", GRUPOS)
    estado = v.texto("estado_conservacion", "Estado de conservación", 40, obligatorio=False)
    descripcion = v.texto("descripcion", "Descripción", LARGO_TEXTO_LARGO, multilinea=True)
    lugar = v.texto("lugar_observacion", "Lugar de observación", 200, obligatorio=False)
    imagen = _leer_imagen(v, tiene_imagen_actual=tiene_imagen_actual, sube_imagen=sube_imagen)
    v.terminar()
    assert nombre_comun and nombre_cientifico and grupo and descripcion
    return DatosEspecie(
        nombre_comun, nombre_cientifico, grupo, estado, descripcion, lugar, imagen=imagen
    )


LARGO_OBSERVACION = 2000


def leer_observacion(datos: Mapping[str, object]) -> str:
    """Observacion del publicador al devolver el borrador (parte 6c): 1 a 2000 caracteres, con
    saltos de linea y las mismas reglas de caracteres que los textos largos del contenido."""
    v = Validador(datos)
    texto = v.texto(
        "observacion", "Observación para el equipo editor", LARGO_OBSERVACION, multilinea=True
    )
    v.terminar()
    assert texto
    return texto


def leer_insignia(datos: Mapping[str, object]) -> DatosInsignia:
    v = Validador(datos)
    nombre = v.texto("nombre", "Nombre", 80)
    descripcion = v.texto("descripcion", "Descripción", 200)
    tipo_regla = v.opcion_de("tipo_regla", "Regla", TIPOS_REGLA)
    umbral = v.entero("umbral", "Umbral", 1, UMBRAL_MAXIMO)
    v.terminar()
    assert nombre and descripcion and tipo_regla and umbral
    return DatosInsignia(nombre, descripcion, tipo_regla, umbral)
