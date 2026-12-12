"""Contrasenas del panel: Argon2id con parametros fijos escritos aqui (t=3, m=64 MiB, p=4).

- Politica: entre 12 y 128 caracteres (MINIMO, MAXIMO). La contrasena en claro nunca se guarda ni
  se registra; tampoco viaja en mensajes de error ni excepciones.
- `verificar` y `hashear` son costosas a proposito (Argon2id): las rutas del panel las corren en
  su propio grupo de hilos (app/panel/hilos.py, a lo mas cuatro a la vez), para no detener el
  bucle de eventos ni ocupar los hilos de las rutas de /api/v1.
- Con un correo que no existe se verifica contra `hash_ficticio()`, del mismo costo, para que el
  tiempo de respuesta no revele si la cuenta existe.
- `necesita_rehash`: en un ingreso correcto, si los parametros cambiaron, se rehace el hash.
- Los parametros (perfil de bajo uso de memoria de la RFC 9106) se escriben en el codigo y no se
  toman de los valores por omision de argon2-cffi: una actualizacion de la biblioteca no cambia el
  costo sin que se note. Cambiarlos es una decision a proposito (y rehace los hashes al ingresar).
- Un texto que no se puede codificar en UTF-8 (surrogates: un byte invalido tecleado en la
  consola, o un formulario con un charset raro) no es una contrasena valida: la politica lo
  rechaza con MENSAJE_CARACTERES y `verificar` responde False con el mismo costo, sin excepcion.
"""

import hashlib
import secrets
from functools import cache

from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

MINIMO = 12
MAXIMO = 128
MENSAJE_POLITICA = f"La contraseña debe tener entre {MINIMO} y {MAXIMO} caracteres."
MENSAJE_CARACTERES = "La contraseña contiene caracteres no válidos. Escríbala de nuevo."

# Sin 0/O, 1/l/I: la contrasena temporal se lee en pantalla y se teclea a mano.
ALFABETO_TEMPORAL = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"
GRUPOS_TEMPORAL = 4
LARGO_GRUPO = 4

# Argon2id, perfil de bajo uso de memoria de la RFC 9106 (seccion 4, segunda opcion recomendada).
ARGON2_TIEMPO = 3  # pasadas (time_cost)
ARGON2_MEMORIA_KIB = 65_536  # 64 MiB (memory_cost)
ARGON2_PARALELISMO = 4  # hilos (parallelism)
ARGON2_LARGO_HASH = 32
ARGON2_LARGO_SAL = 16

_hasheador = PasswordHasher(
    time_cost=ARGON2_TIEMPO,
    memory_cost=ARGON2_MEMORIA_KIB,
    parallelism=ARGON2_PARALELISMO,
    hash_len=ARGON2_LARGO_HASH,
    salt_len=ARGON2_LARGO_SAL,
    type=Type.ID,
)


class ErrorPolitica(ValueError):
    """La contrasena no cumple la politica. El mensaje no incluye la contrasena."""


def codificable(texto: str) -> bool:
    """True si el texto se puede codificar en UTF-8 (sin surrogates sueltos)."""
    try:
        texto.encode("utf-8")
    except UnicodeEncodeError:
        return False
    return True


def validar_politica(contrasena: str) -> None:
    if not isinstance(contrasena, str):
        raise ErrorPolitica(MENSAJE_POLITICA)
    if not codificable(contrasena):
        raise ErrorPolitica(MENSAJE_CARACTERES)
    if not MINIMO <= len(contrasena) <= MAXIMO:
        raise ErrorPolitica(MENSAJE_POLITICA)


def hashear(contrasena: str) -> str:
    if not codificable(contrasena):
        raise ErrorPolitica(MENSAJE_CARACTERES)
    return _hasheador.hash(contrasena)


def _bytes_para_verificar(contrasena: str) -> bytes:
    # «surrogatepass» solo cambia algo si hay surrogates, y entonces produce bytes (ED A0..ED BF)
    # que ningun UTF-8 bien formado contiene: nunca coincide con un hash real, cuesta lo mismo y
    # no lanza UnicodeEncodeError.
    return contrasena.encode("utf-8", "surrogatepass")


def verificar(hash_guardado: str, contrasena: str) -> bool:
    """True si la contrasena corresponde al hash. Un hash invalido cuenta como no coincidente."""
    try:
        return _hasheador.verify(hash_guardado, _bytes_para_verificar(contrasena))
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def necesita_rehash(hash_guardado: str) -> bool:
    try:
        return _hasheador.check_needs_rehash(hash_guardado)
    except InvalidHashError:
        return True


def huella(hash_guardado: str) -> str:
    """SHA-256 del hash vigente. La sesion del panel la guarda: si la contrasena cambia (en el panel
    o con el comando), las sesiones abiertas con la huella anterior dejan de valer."""
    return hashlib.sha256(hash_guardado.encode("utf-8")).hexdigest()


@cache
def hash_ficticio() -> str:
    """Hash de una contrasena aleatoria descartada, con los mismos parametros que los reales."""
    return hashear(secrets.token_urlsafe(32))


def generar_temporal() -> str:
    """Contrasena temporal aleatoria (16 simbolos de 55, ~92 bits), p. ej. «abcd-EFGH-jk23-mnpq».

    Se muestra una sola vez y obliga a cambiarla en el primer ingreso.
    """
    grupos = (
        "".join(secrets.choice(ALFABETO_TEMPORAL) for _ in range(LARGO_GRUPO))
        for _ in range(GRUPOS_TEMPORAL)
    )
    return "-".join(grupos)
