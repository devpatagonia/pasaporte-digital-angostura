"""Autorizacion del panel por rol (HU15, CU-13, CU-17). Sin superusuario implicito.

MATRIZ dice, para cada rol, que acciones de SQLAdmin puede hacer en cada vista (identity). Lo que
no esta en la matriz se niega. La pagina «Roles» se genera de esta misma matriz.

- Todo usuario con sesion (con o sin rol) puede abrir «Cambiar mi contrasena» (PROPIAS).
- Mientras debe_cambiar_contrasena sea true, solo eso (app/panel/autenticacion.py redirige ahi).
- Editor, publicador y encargado aun no tienen vistas en la parte 6a.
- Ninguna vista permite borrar, exportar ni importar; la auditoria es de solo lectura.
- Los roles se releen de la base en cada peticion (app/panel/autenticacion.py), no de la sesion.
"""

from typing import Any

from sqladmin.authorization import Action, AuthorizationBackend
from starlette.requests import Request

USUARIOS = "usuarios"
AUDITORIA = "auditoria"
ROLES = "roles"
MI_CONTRASENA = "mi-contrasena"

LEER = frozenset({Action.LIST})

PROPIAS: dict[str, frozenset[str]] = {MI_CONTRASENA: LEER}

MATRIZ: dict[str, dict[str, frozenset[str]]] = {
    "administrador": {
        USUARIOS: frozenset({Action.LIST, Action.DETAILS, Action.CREATE, Action.EDIT}),
        ROLES: LEER,
        AUDITORIA: frozenset({Action.LIST, Action.DETAILS}),
    },
    "editor": {},
    "publicador": {},
    "encargado": {},
}

ETIQUETAS_ROL = {
    "administrador": "Administrador",
    "editor": "Editor de contenidos",
    "publicador": "Publicador",
    "encargado": "Encargado del centro",
}
DESCRIPCION_ROL = {
    "administrador": "Gestiona usuarios y roles y consulta la auditoría (CU-17).",
    "editor": "Editará el contenido en borrador (HU16, parte siguiente).",
    "publicador": "Publicará versiones del recorrido (HU17, parte siguiente).",
    "encargado": "Consultará y exportará indicadores (HU18, parte siguiente).",
}
ETIQUETAS_VISTA = {
    USUARIOS: "Usuarios",
    ROLES: "Roles",
    AUDITORIA: "Auditoría",
    MI_CONTRASENA: "Cambiar mi contraseña",
}
ETIQUETAS_ACCION = {
    Action.LIST: "ver la lista",
    Action.DETAILS: "ver el detalle",
    Action.CREATE: "crear",
    Action.EDIT: "editar, desactivar, reactivar, desbloquear, asignar roles y restablecer",
}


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
            f"{ETIQUETAS_VISTA[v]}: {', '.join(ETIQUETAS_ACCION[a] for a in sorted(acc))}"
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
