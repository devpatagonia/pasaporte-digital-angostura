"""Autorizacion del panel por rol (HU15, HU16, CU-13, CU-14, CU-17). Sin superusuario implicito.

MATRIZ dice, para cada rol, que acciones de SQLAdmin puede hacer en cada vista (identity). Lo que
no esta en la matriz se niega. La pagina «Roles» se genera de esta misma matriz.

- Todo usuario con sesion (con o sin rol) puede abrir «Cambiar mi contrasena» (PROPIAS).
- Mientras debe_cambiar_contrasena sea true, solo eso (app/panel/autenticacion.py redirige ahi).
- Contenido (parte 6b): el editor ve todas las versiones y cambia el borrador (crear, editar y
  eliminar dentro de el, y descartarlo); el publicador las ve todas, incluido el borrador, sin
  cambiarlas. Encargado y administrador no ven el contenido.
- Publicar (parte 6c, HU17): la accion propia PUBLICAR (no es de SQLAdmin) es solo del publicador:
  revisar el borrador, devolverlo con observaciones y publicarlo. El servicio ademas niega publicar
  a quien creo o edito el borrador (P11, app/servicio_publicacion.py).
- Indicadores (parte 6d, HU18): solo el encargado los consulta (LIST) y los exporta a CSV (accion
  propia EXPORTAR, que no es la exportacion de SQLAdmin: esa sigue quitada). Sin superusuario
  implicito: el administrador no los ve (app/panel/vistas_indicadores.py).
- Configuracion (parte 6g, HU20, CU-12): solo el rol administrador consulta el estado del PIN de
  reinicio (LIST) y lo cambia (EDIT) en /admin/configuracion (app/panel/vistas_configuracion.py).
- Ninguna vista de SQLAdmin exporta ni importa; la auditoria es de solo lectura. El unico DELETE de
  la matriz es el del contenido, y no es la ruta de borrar de SQLAdmin (que el panel quita): son
  formularios propios con confirmacion.
- Los roles se releen de la base en cada peticion (app/panel/autenticacion.py), no de la sesion.
- Un POST negado por rol se audita como «rechazado» (app/panel/vistas.py, _RechazosAuditados).
"""

from typing import Any

from sqladmin.authorization import Action, AuthorizationBackend
from starlette.requests import Request

USUARIOS = "usuarios"
AUDITORIA = "auditoria"
ROLES = "roles"
CONFIGURACION = "configuracion"
MI_CONTRASENA = "mi-contrasena"
CONTENIDO = "contenido"
INDICADORES = "indicadores"
# Acciones propias (las de SQLAdmin son cadenas; estas tambien): publicar en la vista de contenido
# y exportar a CSV en la de indicadores.
PUBLICAR = "publicar"
EXPORTAR = "exportar"

LEER = frozenset({Action.LIST})
LEER_DETALLE = frozenset({Action.LIST, Action.DETAILS})

PROPIAS: dict[str, frozenset[str]] = {MI_CONTRASENA: LEER}

MATRIZ: dict[str, dict[str, frozenset[str]]] = {
    "administrador": {
        USUARIOS: frozenset({Action.LIST, Action.DETAILS, Action.CREATE, Action.EDIT}),
        ROLES: LEER,
        AUDITORIA: LEER_DETALLE,
        CONFIGURACION: frozenset({Action.LIST, Action.EDIT}),
    },
    "editor": {
        CONTENIDO: frozenset(
            {Action.LIST, Action.DETAILS, Action.CREATE, Action.EDIT, Action.DELETE}
        ),
    },
    "publicador": {CONTENIDO: frozenset({Action.LIST, Action.DETAILS, PUBLICAR})},
    "encargado": {INDICADORES: frozenset({Action.LIST, EXPORTAR})},
}

ETIQUETAS_ROL = {
    "administrador": "Administrador",
    "editor": "Editor de contenidos",
    "publicador": "Publicador",
    "encargado": "Encargado del centro",
}
DESCRIPCION_ROL = {
    "administrador": (
        "Gestiona usuarios y roles, consulta la auditoría y configura el PIN de reinicio "
        "(CU-12, CU-17)."
    ),
    "editor": "Prepara el contenido del recorrido en un borrador (HU16, CU-14).",
    "publicador": (
        "Revisa el borrador, lo devuelve con observaciones o lo publica (HU17, CU-15); no puede "
        "publicar un borrador que creó o editó."
    ),
    "encargado": (
        "Consulta los indicadores agregados de uso por mes y estación y los exporta a CSV "
        "(HU18, CU-16)."
    ),
}
ETIQUETAS_VISTA = {
    USUARIOS: "Usuarios",
    ROLES: "Roles",
    AUDITORIA: "Auditoría",
    CONFIGURACION: "Configuración",
    MI_CONTRASENA: "Cambiar mi contraseña",
    CONTENIDO: "Contenido",
    INDICADORES: "Indicadores",
}
ETIQUETAS_ACCION = {
    Action.LIST: "ver la lista",
    Action.DETAILS: "ver el detalle",
    Action.CREATE: "crear",
    Action.EDIT: "editar",
    Action.DELETE: "eliminar",
    PUBLICAR: "publicar",
    EXPORTAR: "exportar",
}
# Lo que significa cada accion en una vista concreta (si no esta aqui, ETIQUETAS_ACCION).
ETIQUETAS_ACCION_VISTA: dict[str, dict[str, str]] = {
    USUARIOS: {
        Action.EDIT: "editar, desactivar, reactivar, desbloquear, asignar roles y restablecer",
    },
    CONTENIDO: {
        Action.LIST: "ver la lista de versiones",
        Action.DETAILS: "ver el contenido de cada versión, incluido el borrador",
        Action.CREATE: "crear el borrador y agregar estaciones, especies e insignias",
        Action.EDIT: "editar el borrador",
        Action.DELETE: "eliminar dentro del borrador y descartarlo",
        PUBLICAR: (
            "revisar el borrador, devolverlo con observaciones y publicarlo (si no lo creó ni "
            "lo editó)"
        ),
    },
    INDICADORES: {
        Action.LIST: "consultar los indicadores agregados por mes y estación",
        EXPORTAR: "exportarlos a CSV",
    },
    CONFIGURACION: {
        Action.LIST: "ver el estado del PIN de reinicio",
        Action.EDIT: "cambiar el PIN de reinicio de los equipos del centro",
    },
}
# Orden en que se listan las acciones en la pagina «Roles».
ORDEN_ACCIONES = (
    Action.LIST,
    Action.DETAILS,
    Action.CREATE,
    Action.EDIT,
    Action.DELETE,
    PUBLICAR,
    EXPORTAR,
)


def etiqueta_accion(vista: str, accion: str) -> str:
    return ETIQUETAS_ACCION_VISTA.get(vista, {}).get(accion, ETIQUETAS_ACCION[accion])


def permisos(roles: frozenset[str], debe_cambiar_contrasena: bool) -> dict[str, frozenset[str]]:
    resultado: dict[str, set[str]] = {v: set(a) for v, a in PROPIAS.items()}
    if not debe_cambiar_contrasena:
        for rol in roles:
            for vista, acciones in MATRIZ.get(rol, {}).items():
                resultado.setdefault(vista, set()).update(acciones)
    return {v: frozenset(a) for v, a in resultado.items()}


def tabla_de_roles() -> list[dict[str, Any]]:
    """Filas de la pagina «Roles»: por rol, lo que permite (sale de MATRIZ y PROPIAS)."""
    filas = []
    for rol, vistas in MATRIZ.items():
        permitido = [
            f"{ETIQUETAS_VISTA[v]}: "
            + ", ".join(etiqueta_accion(v, a) for a in ORDEN_ACCIONES if a in acc)
            for v, acc in vistas.items()
        ]
        permitido.append(f"{ETIQUETAS_VISTA[MI_CONTRASENA]}")
        filas.append(
            {
                "rol": rol,
                "etiqueta": ETIQUETAS_ROL[rol],
                "descripcion": DESCRIPCION_ROL[rol],
                "permitido": permitido,
            }
        )
    return filas


class AutorizacionPanel(AuthorizationBackend):
    def has_permission(
        self, request: Request, identity: str, action: str, obj: Any | None = None
    ) -> bool:
        usuario = getattr(request.state, "usuario_panel", None)
        if usuario is None:
            return False
        return action in usuario.permisos.get(identity, frozenset())
