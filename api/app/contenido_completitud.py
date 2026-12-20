"""Completitud de una version (nivel 2 de la validacion, HU16; reutilizable en la parte 6c).

`revisar` lista en espanol TODO lo que impide publicar la version, sin detenerse en el primero:
las mismas reglas que la carga por archivo exige al paquete (app/cargar_contenido.py,
validar_paquete; 03_contenido.md) aplicadas a la serializacion canonica (app/contenido.py). La
equivalencia esta probada: la revision no tiene errores si y solo si validar_paquete acepta
serializar(version) (pruebas/test_contenido_completitud.py).

Ademas da ADVERTENCIAS que no bloquean: una insignia cuyo umbral no se puede alcanzar con el
contenido de la version (por ejemplo, «estaciones_visitadas» con umbral mayor que el total de
estaciones; «rondas_superadas» por sobre las estaciones con desafio; «plumas_obtenidas» por sobre
3 por estacion con desafio; «vuelo_perfecto» por sobre las estaciones con desafio; «racha_maxima»
por sobre 20 aciertos seguidos; «gran_travesia» por sobre 1). La vista del borrador muestra ambas
listas sin impedir guardar; CU-15 (parte 6c) publicara solo si no hay errores.

Los mensajes nombran codigos (EST-03, ESP-04, INS-02), nunca el texto del contenido.
"""

import re
from collections import Counter
from dataclasses import dataclass

from app.contenido import ContenidoVersion, EstacionLeida
from app.imagenes import PATRON_SHA256, TAMANO_MAXIMO_IMAGEN, TIPOS_MIME_PERMITIDOS
from app.redaccion import lista_codigos, segun_numero

# Digitos ASCII y fullmatch, igual que los patrones de la carga (app/cargar_contenido.py).
PATRON_ESTACION = re.compile(r"EST-[0-9]{2}")
PATRON_ESPECIE = re.compile(r"ESP-[0-9]{2}")
PATRON_INSIGNIA = re.compile(r"INS-[0-9]{2}")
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
UMBRAL_MAXIMO = 32767
# Plumas por ronda superada (0 a 3); plumas_obtenidas suma la mejor de cada estacion con desafio.
PLUMAS_POR_ESTACION = 3
# racha_maxima: la racha mas larga posible es la Gran Travesia completa (20 preguntas).
RACHA_MAXIMA = 20


@dataclass(frozen=True)
class Revision:
    errores: tuple[str, ...]
    advertencias: tuple[str, ...]

    @property
    def completa(self) -> bool:
        return not self.errores


def _largo(
    errores: list[str],
    quien: str,
    campo: str,
    valor: str | None,
    maximo: int | None,
    obligatorio: bool = True,
) -> None:
    # «falta completar» concuerda con cualquier campo («descripción», «nombre») (HU19).
    if valor is None or (obligatorio and len(valor) < 1):
        if obligatorio:
            errores.append(f"{quien}: falta completar «{campo}».")
        return
    if maximo is not None and len(valor) > maximo:
        errores.append(f"{quien}: «{campo}» supera los {maximo} caracteres.")


def _imagen(
    errores: list[str],
    quien: str,
    imagen_sha256: str | None,
    licencia: str | None,
    origen: str | None,
    alternativo: str | None,
) -> None:
    if imagen_sha256 is not None and not PATRON_SHA256.fullmatch(imagen_sha256):
        errores.append(f"{quien}: la huella de la imagen no es un SHA-256 válido.")
    _largo(errores, quien, "licencia de la imagen", licencia, 200, obligatorio=False)
    _largo(errores, quien, "origen o autor de la imagen", origen, 200, obligatorio=False)
    _largo(errores, quien, "texto alternativo", alternativo, 200, obligatorio=False)
    if imagen_sha256 is not None:
        if not licencia or not licencia.strip():
            errores.append(f"{quien}: tiene imagen sin licencia.")
        if not origen or not origen.strip():
            errores.append(f"{quien}: tiene imagen sin origen.")
        if not alternativo or not alternativo.strip():
            errores.append(f"{quien}: tiene imagen sin texto alternativo.")
    elif licencia is not None or origen is not None or alternativo is not None:
        errores.append(f"{quien}: tiene metadatos de imagen sin imagen asignada.")


def _codigos_repetidos(de: str, codigos: list[str]) -> str:
    """«Código de estación repetido: EST-01.» o «Códigos de estación repetidos: EST-01, EST-02.»"""
    inicio = segun_numero(len(codigos), f"Código de {de} repetido", f"Códigos de {de} repetidos")
    return f"{inicio}: {lista_codigos(codigos)}."


def _desafio(errores: list[str], estacion: EstacionLeida) -> None:
    desafio = estacion.desafio
    if desafio is None:
        return
    quien = f"Desafío de {estacion.codigo}"
    _largo(errores, quien, "enunciado", desafio.enunciado, 300)
    _largo(errores, quien, "retroalimentación", desafio.retroalimentacion, None)
    opciones = desafio.opciones
    for o in opciones:
        _largo(errores, f"{quien}, opción {o.orden}", "texto", o.texto, 200)
        if o.orden < 1:
            errores.append(f"{quien}: una opción tiene posición menor que 1.")
    if not 3 <= len(opciones) <= 4:
        errores.append(f"{quien}: debe tener 3 o 4 opciones (tiene {len(opciones)}).")
    correctas = sum(o.es_correcta for o in opciones)
    if correctas != 1:
        errores.append(f"{quien}: debe tener exactamente una opción correcta (tiene {correctas}).")
    if sorted(o.orden for o in opciones) != list(range(1, len(opciones) + 1)):
        errores.append(f"{quien}: las posiciones de las opciones deben ser 1 a {len(opciones)}.")


def revisar(contenido: ContenidoVersion) -> Revision:
    errores: list[str] = []
    advertencias: list[str] = []
    estaciones = contenido.estaciones
    if contenido.numero < 1:
        errores.append("El número de la versión debe ser mayor que 0.")
    if not estaciones:
        errores.append("La versión no tiene estaciones.")

    # Estaciones
    for e in estaciones:
        quien = f"Estación {e.codigo}"
        if not PATRON_ESTACION.fullmatch(e.codigo) or len(e.codigo) > 12:
            errores.append(f"{quien}: el código debe tener el formato EST-NN.")
        if e.orden < 1:
            errores.append(f"{quien}: el orden debe ser 1 o más.")
        _largo(errores, quien, "nombre", e.nombre, 80)
        _largo(errores, quien, "tema", e.tema, 80)
        _largo(errores, quien, "texto", e.texto, None)
        _largo(errores, quien, "fuente", e.fuente, 300)
        if not (0 <= e.pos_x <= 100 and 0 <= e.pos_y <= 100):
            errores.append(f"{quien}: la posición en el mapa debe estar entre 0 y 100.")
        _imagen(
            errores,
            quien,
            e.imagen_sha256,
            e.licencia_imagen,
            e.origen_imagen,
            e.texto_alternativo,
        )
        if len(set(e.especies)) != len(e.especies):
            errores.append(f"{quien}: una especie se repite.")
        _desafio(errores, e)
    repetidos = sorted(c for c, n in Counter(e.codigo for e in estaciones).items() if n > 1)
    if repetidos:
        errores.append(_codigos_repetidos("estación", repetidos))
    ordenes = sorted(e.orden for e in estaciones)
    if ordenes != list(range(1, len(estaciones) + 1)):
        errores.append(
            f"El orden de las estaciones debe ser 1 a {len(estaciones)}, sin huecos ni "
            "repetidos (hoy: " + ", ".join(str(o) for o in ordenes) + ")."
        )

    # Especies
    for s in contenido.especies:
        quien = f"Especie {s.codigo}"
        if not PATRON_ESPECIE.fullmatch(s.codigo) or len(s.codigo) > 12:
            errores.append(f"{quien}: el código debe tener el formato ESP-NN.")
        _largo(errores, quien, "nombre común", s.nombre_comun, 80)
        _largo(errores, quien, "nombre científico", s.nombre_cientifico, 120)
        if s.grupo not in GRUPOS:
            errores.append(f"{quien}: el grupo debe ser flora o fauna.")
        _largo(errores, quien, "estado de conservación", s.estado_conservacion, 40, False)
        _largo(errores, quien, "descripción", s.descripcion, None)
        _largo(errores, quien, "lugar de observación", s.lugar_observacion, 200, False)
        _imagen(
            errores,
            quien,
            s.imagen_sha256,
            s.licencia_imagen,
            s.origen_imagen,
            s.texto_alternativo,
        )
    claves = [s.codigo for s in contenido.especies]
    repetidas = sorted(c for c, n in Counter(claves).items() if n > 1)
    if repetidas:
        errores.append(_codigos_repetidos("especie", repetidas))
    usadas = {c for e in estaciones for c in e.especies}
    faltantes = sorted(usadas - set(claves))
    if faltantes:
        errores.append(
            segun_numero(
                len(faltantes),
                "Especie nombrada en una estación que no existe en la versión: ",
                "Especies nombradas en una estación que no existen en la versión: ",
            )
            + lista_codigos(faltantes)
            + "."
        )
    sin_estacion = sorted(set(claves) - usadas)
    if sin_estacion:
        errores.append(
            segun_numero(
                len(sin_estacion),
                "Especie que no aparece en ninguna estación (no se podría descubrir): ",
                "Especies que no aparecen en ninguna estación (no se podrían descubrir): ",
            )
            + lista_codigos(sin_estacion)
            + "."
        )

    # Manifiesto de imagenes
    shas_manifiesto = [img.sha256 for img in contenido.imagenes]
    for img in contenido.imagenes:
        if not PATRON_SHA256.fullmatch(img.sha256):
            errores.append("Una imagen del manifiesto no tiene un SHA-256 válido.")
        if img.tipo_mime not in TIPOS_MIME_PERMITIDOS:
            errores.append("Una imagen del manifiesto tiene un tipo MIME no admitido.")
        if not 1 <= img.tamano_bytes <= TAMANO_MAXIMO_IMAGEN:
            errores.append(
                f"Una imagen del manifiesto supera el tamaño máximo ({TAMANO_MAXIMO_IMAGEN} bytes)."
            )
    if len(set(shas_manifiesto)) != len(shas_manifiesto):
        errores.append("El manifiesto de imágenes tiene huellas SHA-256 repetidas.")
    referenciadas = {
        s
        for s in (
            *(e.imagen_sha256 for e in estaciones),
            *(s.imagen_sha256 for s in contenido.especies),
        )
        if s is not None
    }
    en_manifiesto = set(shas_manifiesto)
    if referenciadas - en_manifiesto:
        errores.append("Hay imágenes referenciadas que no están en el manifiesto de la versión.")
    if en_manifiesto - referenciadas:
        errores.append("Hay imágenes en el manifiesto que no usa ninguna estación ni especie.")

    # Insignias
    total = len(estaciones)
    for i in contenido.insignias:
        quien = f"Insignia {i.codigo}"
        if not PATRON_INSIGNIA.fullmatch(i.codigo) or len(i.codigo) > 12:
            errores.append(f"{quien}: el código debe tener el formato INS-NN.")
        _largo(errores, quien, "nombre", i.nombre, 80)
        _largo(errores, quien, "descripción", i.descripcion, 200)
        if i.tipo_regla not in TIPOS_REGLA:
            errores.append(f"{quien}: la regla no es válida.")
        if not 1 <= i.umbral <= UMBRAL_MAXIMO:
            errores.append(f"{quien}: el umbral debe estar entre 1 y {UMBRAL_MAXIMO}.")
        if i.tipo_regla == "recorrido_completo" and i.umbral != total:
            errores.append(
                f"{quien} (recorrido completo): el umbral debe ser {total}, el total de estaciones."
            )
        # (cuantos hay, en singular, en plural): «tiene 1 estación», «tiene 8 estaciones».
        con_desafio = sum(e.desafio is not None for e in estaciones)
        alcanzable = {
            "estaciones_visitadas": (total, "estación", "estaciones"),
            "especies_descubiertas": (
                len(usadas & set(claves)),
                "especie en las estaciones",
                "especies en las estaciones",
            ),
            "desafios_respondidos": (con_desafio, "estación con desafío", "estaciones con desafío"),
            "rondas_superadas": (con_desafio, "estación con desafío", "estaciones con desafío"),
            "vuelo_perfecto": (con_desafio, "estación con desafío", "estaciones con desafío"),
        }.get(i.tipo_regla)
        if alcanzable is not None and i.umbral > alcanzable[0]:
            cuantos, singular, plural = alcanzable
            advertencias.append(
                f"{quien}: pide {i.umbral}, pero la versión tiene {cuantos} "
                f"{segun_numero(cuantos, singular, plural)}; nadie podría obtenerla."
            )
        plumas = PLUMAS_POR_ESTACION * con_desafio
        if i.tipo_regla == "plumas_obtenidas" and i.umbral > plumas:
            advertencias.append(
                f"{quien}: pide {i.umbral} plumas, pero la versión tiene {con_desafio} "
                f"{segun_numero(con_desafio, 'estación con desafío', 'estaciones con desafío')} "
                f"({plumas} plumas como máximo); nadie podría obtenerla."
            )
        if i.tipo_regla == "racha_maxima" and i.umbral > RACHA_MAXIMA:
            advertencias.append(
                f"{quien}: pide una racha de {i.umbral} aciertos, pero la más larga posible es de "
                f"{RACHA_MAXIMA} (la Gran Travesía); nadie podría obtenerla."
            )
        if i.tipo_regla == "gran_travesia" and i.umbral > 1:
            advertencias.append(
                f"{quien}: pide {i.umbral}, pero la Gran Travesía se supera una sola vez por "
                "sesión (umbral 1); nadie podría obtenerla."
            )
    repetidas = sorted(
        c for c, n in Counter(i.codigo for i in contenido.insignias).items() if n > 1
    )
    if repetidas:
        errores.append(_codigos_repetidos("insignia", repetidas))
    return Revision(tuple(errores), tuple(advertencias))
