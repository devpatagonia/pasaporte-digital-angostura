"""Concordancia de numero en los mensajes que nombran codigos (EST-01, ESP-04, INS-02).

Con un codigo, singular («en la estación EST-01»); con varios, plural («en las estaciones
EST-01, EST-03»). Lo usan el servidor (mensajes de error y de la revision del borrador) y las
plantillas del panel (filtros registrados en app/panel/formato.py). Solo recibe codigos, nunca
texto del contenido.
"""

from collections.abc import Collection, Iterable


def segun_numero(cantidad: int, singular: str, plural: str) -> str:
    """`singular` si la cantidad es 1; `plural` en cualquier otro caso (0, 2, 3...)."""
    return singular if cantidad == 1 else plural


def lista_codigos(codigos: Iterable[str]) -> str:
    """«EST-01, EST-03» en el orden recibido."""
    return ", ".join(codigos)


def frase_estaciones(codigos: Collection[str]) -> str:
    """«la estación EST-01» o «las estaciones EST-01, EST-03»."""
    articulo = segun_numero(len(codigos), "la estación", "las estaciones")
    return f"{articulo} {lista_codigos(codigos)}"
