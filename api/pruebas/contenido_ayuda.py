"""Ayudantes de las pruebas del contenido en borrador (parte 6b)."""

import copy
import functools
import json
from pathlib import Path
from typing import Any

from sqlalchemy import text
from sqlalchemy.orm import Session

from app import contrasenas
from app.cargar_contenido import cargar_paquete
from app.config import obtener_configuracion
from app.contenido import EstacionLeida
from app.contenido_campos import DatosDesafio, DatosEstacion, DatosOpcion
from pruebas.conftest import descartar_borradores, vaciar_administracion
from pruebas.guardia_base import exigir_base_de_pruebas
from pruebas.panel_ayuda import CLAVE, UsuarioPrueba, crear_usuario

RUTA_V3 = Path(obtener_configuracion().ruta_contenido)
VACIAR_CONTENIDO = (
    "TRUNCATE version_recorrido, estacion, especie, estacion_especie, desafio, opcion, "
    "insignia, sesion_visita CASCADE"
)
IMAGEN = "imagenes/est01.webp"
LICENCIA = "[PRUEBA] CC BY 4.0"


def vaciar_todo(bd: Session) -> None:
    """Sin contenido, borradores ni administracion. El contenido va primero: una version publicada
    desde el panel (parte 6c) apunta a su creador y a su publicador."""
    bd.rollback()
    exigir_base_de_pruebas(bd)
    descartar_borradores(bd)
    bd.execute(text(VACIAR_CONTENIDO))
    bd.commit()
    vaciar_administracion(bd)


def v3_con_imagenes() -> dict[str, Any]:
    """La v3 real con imagen y licencia en EST-01 y ESP-01 (para probar que se copian)."""
    datos = copy.deepcopy(json.loads(RUTA_V3.read_bytes()))
    datos["estaciones"][0]["imagen"] = IMAGEN
    datos["estaciones"][0]["licencia_imagen"] = LICENCIA
    datos["especies"][0]["imagen"] = IMAGEN
    datos["especies"][0]["licencia_imagen"] = LICENCIA
    return datos


def cargar(bd: Session, datos: dict[str, Any]) -> None:
    cargar_paquete(bd, json.dumps(datos, ensure_ascii=False).encode("utf-8"))


@functools.cache
def _hash() -> str:
    # Un solo hash de la clave de prueba: crear cinco usuarios por prueba no paga cinco Argon2id.
    return contrasenas.hashear(CLAVE)


class Entorno:
    def __init__(self, bd: Session) -> None:
        self.bd = bd
        self.editor: UsuarioPrueba = crear_usuario(
            bd, "editor@ejemplo.cl", ("editor",), hash_contrasena=_hash()
        )
        self.editor2: UsuarioPrueba = crear_usuario(
            bd, "editor2@ejemplo.cl", ("editor",), hash_contrasena=_hash()
        )
        self.publicador: UsuarioPrueba = crear_usuario(
            bd, "publicador@ejemplo.cl", ("publicador",), hash_contrasena=_hash()
        )
        self.administrador: UsuarioPrueba = crear_usuario(
            bd, "admin@ejemplo.cl", ("administrador",), hash_contrasena=_hash()
        )
        self.encargado: UsuarioPrueba = crear_usuario(
            bd, "encargado@ejemplo.cl", ("encargado",), hash_contrasena=_hash()
        )

    def id_version(self, numero: int) -> int:
        self.bd.rollback()
        return self.bd.execute(
            text("SELECT id_version FROM version_recorrido WHERE numero = :n"), {"n": numero}
        ).scalar_one()


def auditoria(bd: Session) -> list[tuple[int | None, str, str, str, str]]:
    """(id_usuario, accion, entidad, id_entidad, resultado) en orden."""
    bd.rollback()
    filas = bd.execute(
        text(
            "SELECT id_usuario, accion, entidad, id_entidad, resultado FROM registro_auditoria "
            "WHERE accion <> 'acceder' ORDER BY id_registro"
        )
    ).all()
    return [tuple(f) for f in filas]  # type: ignore[misc]


def datos_de(estacion: EstacionLeida) -> DatosEstacion:
    """Los datos de una estacion leida, listos para editar (como el formulario sin cambios)."""
    desafio = estacion.desafio
    return DatosEstacion(
        nombre=estacion.nombre,
        tema=estacion.tema,
        orden=estacion.orden,
        pos_x=estacion.pos_x,
        pos_y=estacion.pos_y,
        autoguiada=estacion.autoguiada,
        texto=estacion.texto,
        fuente=estacion.fuente,
        especies=estacion.especies,
        desafio=None
        if desafio is None
        else DatosDesafio(
            desafio.enunciado,
            desafio.retroalimentacion,
            tuple(DatosOpcion(o.texto, o.orden, o.es_correcta) for o in desafio.opciones),
        ),
    )
