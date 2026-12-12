"""Crea el primer administrador del panel, o restablece la contrasena de uno (decision P8).

Uso (en el contenedor, con consola interactiva):
    docker compose -f infra/docker-compose.yml exec api python -m app.crear_administrador
    docker compose -f infra/docker-compose.yml exec api python -m app.crear_administrador \
        --restablecer
    (--depurar, con cualquiera de los dos: ante un error inesperado muestra el detalle tecnico)

- Es interactivo: pide el correo y la contrasena (dos veces, con getpass, sin eco). Sin consola
  (TTY) se niega; la contrasena nunca se acepta como argumento ni variable de entorno.
- El correo se normaliza (minusculas, sin espacios) y se valida ANTES de consultar la base:
  formato simple y solo ASCII imprimible (app/servicio_usuarios.py). Uno invalido (con tilde, o con
  un byte invalido que la consola entrega como surrogate, p. ej. el residuo de borrar con Retroceso
  una letra con tilde) se vuelve a pedir, hasta INTENTOS veces.
- La contrasena que no se puede codificar en UTF-8 (surrogates) tambien se vuelve a pedir.
- Sin --restablecer: se niega si ya existe un administrador ACTIVO. El nuevo administrador se
  asigna el rol a si mismo (asignado_por = su id); se audita «crear» y «asignar_rol» con
  id_usuario nulo (herramienta, no usuario del panel).
- --restablecer: pide el correo de un administrador existente y una contrasena nueva; la deja
  definitiva (debe_cambiar_contrasena = false), reactiva y desbloquea la cuenta, y audita
  «restablecer_contrasena» (y «reactivar» o «desbloquear» si correspondia) con id_usuario nulo.
- No imprime el correo ni la contrasena, y no los escribe en ningun registro.
- Un error inesperado da un mensaje generico, sin traza, y el codigo de salida 3. Con --depurar
  se agrega el tipo de cada excepcion de la cadena y donde ocurrio (archivo, linea y funcion),
  NUNCA el texto del error: podria traer el correo, un parametro SQL o parte de la contrasena.

Codigos de salida: 0 hecho; 1 rechazado o cancelado (no se cambio nada); 2 sin consola o uso
incorrecto; 3 error inesperado.
"""

import argparse
import getpass
import sys
import traceback

from app import contrasenas
from app.bd import fabrica_sesiones
from app.servicio_usuarios import (
    ErrorUsuarios,
    buscar_administrador_por_correo,
    correo_valido,
    crear_primer_administrador,
    normalizar_correo,
    restablecer_administrador,
)

INTENTOS = 3
SALIDA_INESPERADA = 3
SIN_TTY = (
    "Este comando es interactivo: ejecútelo en una consola, por ejemplo\n"
    "  docker compose -f infra/docker-compose.yml exec api python -m app.crear_administrador"
)
MENSAJE_CORREO = "El correo no es válido. Escríbalo de nuevo sin tildes ni caracteres especiales."
MENSAJE_INESPERADO = (
    "No se pudo completar la operación por un error inesperado. Si se repite, ejecute el mismo "
    "comando con --depurar para ver el detalle técnico (no muestra el correo ni la contraseña)."
)


# Separadas para poder reemplazarlas en las pruebas.
def _hay_tty() -> bool:
    return sys.stdin.isatty()


def _leer(pregunta: str) -> str:
    return input(pregunta)


def _leer_clave(pregunta: str) -> str:
    return getpass.getpass(pregunta)


def _error(mensaje: str) -> int:
    print(mensaje, file=sys.stderr)
    return 1


def _pedir_correo(pregunta: str) -> str | None:
    """Correo normalizado y valido, o None tras INTENTOS respuestas invalidas."""
    for _ in range(INTENTOS):
        correo = normalizar_correo(_leer(pregunta))
        if correo_valido(correo):
            return correo
        print(MENSAJE_CORREO, file=sys.stderr)
    return None


def _pedir_contrasena_nueva() -> str | None:
    for _ in range(INTENTOS):
        primera = _leer_clave(
            f"Contraseña nueva ({contrasenas.MINIMO} a {contrasenas.MAXIMO} caracteres): "
        )
        try:
            contrasenas.validar_politica(primera)
        except contrasenas.ErrorPolitica as error:
            print(str(error), file=sys.stderr)
            continue
        if _leer_clave("Repita la contraseña: ") != primera:
            print("Las contraseñas no coinciden.", file=sys.stderr)
            continue
        return primera
    return None


def _crear() -> int:
    correo = _pedir_correo("Correo institucional del administrador: ")
    if correo is None:
        return _error("No se creó el administrador.")
    contrasena = _pedir_contrasena_nueva()
    if contrasena is None:
        return _error("No se creó el administrador.")
    hash_contrasena = contrasenas.hashear(contrasena)
    with fabrica_sesiones()() as bd:
        resultado = crear_primer_administrador(bd, correo, hash_contrasena)
    print(f"Administrador creado (id {resultado.id_usuario}). Ingrese al panel en /admin.")
    return 0


def _restablecer() -> int:
    correo = _pedir_correo("Correo del administrador: ")
    if correo is None:
        return _error("No se cambió la contraseña.")
    with fabrica_sesiones()() as bd:
        id_usuario = buscar_administrador_por_correo(bd, correo)
    if id_usuario is None:
        return _error("No existe un administrador con ese correo.")
    contrasena = _pedir_contrasena_nueva()
    if contrasena is None:
        return _error("No se cambió la contraseña.")
    hash_contrasena = contrasenas.hashear(contrasena)
    with fabrica_sesiones()() as bd:
        restablecer_administrador(bd, id_usuario, hash_contrasena)
    print(
        f"Contraseña restablecida (id {id_usuario}). La cuenta quedó activa y desbloqueada; "
        "sus sesiones abiertas en el panel dejaron de valer."
    )
    return 0


def detalle_tecnico(error: BaseException) -> str:
    """Tipo de cada excepcion de la cadena y sus marcos (archivo:linea en funcion), sin mensajes.

    El texto de una excepcion no se muestra nunca: el de psycopg o SQLAlchemy puede traer el
    correo o parametros, y el de UnicodeEncodeError, el caracter tecleado.
    """
    lineas = ["Detalle técnico (sin el texto del error, que podría contener datos):"]
    actual: BaseException | None = error
    vistas: set[int] = set()
    while actual is not None and id(actual) not in vistas:
        vistas.add(id(actual))
        tipo = type(actual)
        prefijo = "Error" if actual is error else "Causado por"
        lineas.append(f"{prefijo}: {tipo.__module__}.{tipo.__qualname__}")
        for marco in traceback.extract_tb(actual.__traceback__):
            lineas.append(f"  {marco.filename}:{marco.lineno} en {marco.name}")
        actual = actual.__cause__ or actual.__context__
    return "\n".join(lineas)


def main(argumentos: list[str] | None = None) -> int:
    lector = argparse.ArgumentParser(
        description="Crea el primer administrador del panel o restablece su contraseña."
    )
    lector.add_argument(
        "--restablecer",
        action="store_true",
        help="Restablece la contraseña de un administrador existente (la pide en la consola).",
    )
    lector.add_argument(
        "--depurar",
        action="store_true",
        help=(
            "Ante un error inesperado, muestra el tipo de error y dónde ocurrió "
            "(nunca el correo, la contraseña ni el texto del error)."
        ),
    )
    args = lector.parse_args(argumentos)
    try:
        if not _hay_tty():
            return _error(SIN_TTY) + 1  # 2: uso incorrecto
        return _restablecer() if args.restablecer else _crear()
    except ErrorUsuarios as error:
        return _error(error.mensaje)
    except (EOFError, KeyboardInterrupt):
        return _error("\nCancelado; no se cambió nada.")
    except Exception as error:
        # Sin traza ni str(error): ver detalle_tecnico.
        _error(MENSAJE_INESPERADO)
        if args.depurar:
            print(detalle_tecnico(error), file=sys.stderr)
        return SALIDA_INESPERADA


if __name__ == "__main__":
    sys.exit(main())
