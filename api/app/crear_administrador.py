"""Crea el primer administrador del panel, o restablece la contrasena de uno (decision P8).

Uso (en el contenedor, con consola interactiva):
    docker compose -f infra/docker-compose.yml exec api python -m app.crear_administrador
    docker compose -f infra/docker-compose.yml exec api python -m app.crear_administrador \
        --restablecer

- Es interactivo: pide el correo y la contrasena (dos veces, con getpass, sin eco). Sin consola
  (TTY) se niega; la contrasena nunca se acepta como argumento ni variable de entorno.
- Sin --restablecer: se niega si ya existe un administrador ACTIVO. El nuevo administrador se
  asigna el rol a si mismo (asignado_por = su id); se audita «crear» y «asignar_rol» con
  id_usuario nulo (herramienta, no usuario del panel).
- --restablecer: pide el correo de un administrador existente y una contrasena nueva; la deja
  definitiva (debe_cambiar_contrasena = false), reactiva y desbloquea la cuenta, y audita
  «restablecer_contrasena» (y «reactivar» o «desbloquear» si correspondia) con id_usuario nulo.
- No imprime el correo ni la contrasena, y no los escribe en ningun registro.
"""

import argparse
import getpass
import sys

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

INTENTOS_CONTRASENA = 3
SIN_TTY = (
    "Este comando es interactivo: ejecútelo en una consola, por ejemplo\n"
    "  docker compose -f infra/docker-compose.yml exec api python -m app.crear_administrador"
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


def _pedir_contrasena_nueva() -> str | None:
    for _ in range(INTENTOS_CONTRASENA):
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
    correo = normalizar_correo(_leer("Correo institucional del administrador: "))
    if not correo_valido(correo):
        return _error("Ingrese un correo válido (hasta 120 caracteres).")
    contrasena = _pedir_contrasena_nueva()
    if contrasena is None:
        return _error("No se creó el administrador.")
    hash_contrasena = contrasenas.hashear(contrasena)
    with fabrica_sesiones()() as bd:
        resultado = crear_primer_administrador(bd, correo, hash_contrasena)
    print(f"Administrador creado (id {resultado.id_usuario}). Ingrese al panel en /admin.")
    return 0


def _restablecer() -> int:
    correo = normalizar_correo(_leer("Correo del administrador: "))
    with fabrica_sesiones()() as bd:
        id_usuario = buscar_administrador_por_correo(bd, correo) if correo else None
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


def main(argumentos: list[str] | None = None) -> int:
    lector = argparse.ArgumentParser(
        description="Crea el primer administrador del panel o restablece su contraseña."
    )
    lector.add_argument(
        "--restablecer",
        action="store_true",
        help="Restablece la contraseña de un administrador existente (la pide en la consola).",
    )
    args = lector.parse_args(argumentos)
    if not _hay_tty():
        return _error(SIN_TTY) + 1  # 2: uso incorrecto
    try:
        return _restablecer() if args.restablecer else _crear()
    except ErrorUsuarios as error:
        return _error(error.mensaje)
    except (EOFError, KeyboardInterrupt):
        return _error("\nCancelado; no se cambió nada.")


if __name__ == "__main__":
    sys.exit(main())
