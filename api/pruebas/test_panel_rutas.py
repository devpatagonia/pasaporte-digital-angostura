"""Inventario de rutas del panel y matriz COMPLETA rol x ruta (4 roles, sin rol y sin sesion)."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.routing import Mount, Route

from app.modelos import RegistroAuditoria
from app.principal import app
from pruebas.conftest import ORIGEN_PANEL, _contexto_panel
from pruebas.panel_ayuda import crear_usuario, ingresar

INVENTARIO = {
    ("/statics", "MOUNT"),
    ("/", "GET HEAD"),
    ("/{identity}/list", "GET HEAD"),
    ("/{identity}/details/{pk:path}", "GET HEAD"),
    ("/{identity}/create", "GET HEAD POST"),
    ("/{identity}/edit/{pk:path}", "GET HEAD POST"),
    ("/usuarios/desactivar/{pk}", "POST"),
    ("/usuarios/reactivar/{pk}", "POST"),
    ("/usuarios/desbloquear/{pk}", "POST"),
    ("/usuarios/restablecer/{pk}", "POST"),
    ("/roles", "GET HEAD"),
    ("/mi-contrasena", "GET HEAD POST"),
    ("/login", "GET HEAD POST"),
    ("/logout", "POST"),
}


def test_inventario_de_rutas_del_panel() -> None:
    """Toda ruta nueva del panel debe agregarse aqui (y a la matriz) a proposito."""
    admin = next(r for r in app.routes if getattr(r, "name", None) == "admin")
    assert isinstance(admin, Mount) and admin.path == "/admin"
    rutas = set()
    for ruta in admin.app.router.routes:  # type: ignore[attr-defined]
        if isinstance(ruta, Mount):
            rutas.add((ruta.path, "MOUNT"))
        else:
            assert isinstance(ruta, Route)
            rutas.add((ruta.path, " ".join(sorted(ruta.methods or []))))
    assert rutas == INVENTARIO


def test_las_vistas_no_borran_exportan_ni_importan() -> None:
    vistas = _contexto_panel().admin.views
    assert {v.identity for v in vistas} == {"usuarios", "auditoria", "roles", "mi-contrasena"}
    for vista in vistas:
        for bandera in ("can_delete", "can_export", "can_import"):
            assert getattr(vista, bandera, False) is False, (vista.identity, bandera)
        assert not getattr(vista, "_custom_actions_in_list", {})
        assert not getattr(vista, "_custom_actions_in_detail", {})
    auditoria = next(v for v in vistas if v.identity == "auditoria")
    assert (auditoria.can_create, auditoria.can_edit) == (False, False)


ACTORES = ("sin_sesion", "sin_rol", "editor", "publicador", "encargado", "administrador")

# (metodo, ruta, quien, codigo si se permite). quien:
#   publico  -> igual para todos, con o sin sesion
#   todos    -> cualquier usuario con sesion (con o sin rol)
#   admin    -> solo el rol administrador (los demas: 403)
#   nadie    -> 403 tambien para el administrador
#   sin_ruta -> la ruta no existe: 404 para todos (sin sesion tambien)
#   metodo   -> 405 para todos
CASOS = [
    ("GET", "/admin/login", "publico", 200),
    ("GET", "/admin/statics/panel.css", "publico", 200),
    ("GET", "/admin/", "todos", 200),
    ("GET", "/admin/mi-contrasena", "todos", 200),
    ("POST", "/admin/mi-contrasena", "todos", 422),
    ("GET", "/admin/roles", "admin", 200),
    ("GET", "/admin/usuarios/list", "admin", 200),
    ("GET", "/admin/usuarios/details/{obj}", "admin", 200),
    ("GET", "/admin/usuarios/create", "admin", 200),
    ("POST", "/admin/usuarios/create", "admin", 400),
    ("GET", "/admin/usuarios/edit/{obj}", "admin", 200),
    ("POST", "/admin/usuarios/edit/{obj}", "admin", 400),
    ("POST", "/admin/usuarios/desbloquear/{obj}", "admin", 303),
    ("POST", "/admin/usuarios/reactivar/{obj}", "admin", 409),
    ("POST", "/admin/usuarios/desactivar/999999", "admin", 404),
    ("POST", "/admin/usuarios/restablecer/999999", "admin", 404),
    ("GET", "/admin/auditoria/list", "admin", 200),
    ("GET", "/admin/auditoria/details/{reg}", "admin", 200),
    ("GET", "/admin/auditoria/create", "nadie", 403),
    ("POST", "/admin/auditoria/create", "nadie", 403),
    ("GET", "/admin/auditoria/edit/{reg}", "nadie", 403),
    ("POST", "/admin/auditoria/edit/{reg}", "nadie", 403),
    ("DELETE", "/admin/usuarios/delete?pks={obj}", "sin_ruta", 404),
    ("DELETE", "/admin/auditoria/delete?pks={reg}", "sin_ruta", 404),
    ("GET", "/admin/usuarios/export/csv", "sin_ruta", 404),
    ("GET", "/admin/auditoria/export/json", "sin_ruta", 404),
    ("POST", "/admin/usuarios/import", "sin_ruta", 404),
    ("GET", "/admin/usuarios/ajax/lookup?name=roles&term=a", "sin_ruta", 404),
    ("GET", "/admin/usuarios/{obj}/correo/download/", "sin_ruta", 404),
    ("GET", "/admin/usuarios/{obj}/correo/preview/", "sin_ruta", 404),
    ("GET", "/admin/usuarios/action/borrar", "sin_ruta", 404),
    ("GET", "/admin/logout", "metodo", 405),
    ("GET", "/admin/usuarios/desactivar/{obj}", "metodo", 405),
]


def _esperado(actor: str, quien: str, codigo: int) -> int:
    if quien in ("publico", "sin_ruta", "metodo"):
        return codigo
    if actor == "sin_sesion":
        return 302
    if quien == "todos":
        return codigo
    if quien == "admin":
        return codigo if actor == "administrador" else 403
    return 403  # nadie


@pytest.fixture
def clientes(panel: TestClient, administracion_vacia: Session) -> Iterator[dict[str, TestClient]]:
    resultado: dict[str, TestClient] = {"sin_sesion": panel}
    for actor in ACTORES[1:]:
        roles = () if actor == "sin_rol" else (actor,)
        u = crear_usuario(administracion_vacia, f"{actor}@ejemplo.cl", roles)
        cliente = TestClient(
            app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
        )
        ingresar(cliente, u.correo)
        resultado[actor] = cliente
    yield resultado
    for actor, cliente in resultado.items():
        if actor != "sin_sesion":
            cliente.close()


def test_matriz_completa_de_rol_por_ruta(
    clientes: dict[str, TestClient], administracion_vacia: Session
) -> None:
    bd = administracion_vacia
    bd.rollback()
    obj = crear_usuario(bd, "objetivo@ejemplo.cl", ("editor",)).id_usuario
    reg = bd.scalars(select(RegistroAuditoria.id_registro).limit(1)).one()
    diferencias = []
    for actor in ACTORES:
        cliente = clientes[actor]
        for metodo, plantilla, quien, codigo in CASOS:
            ruta = plantilla.format(obj=obj, reg=reg)
            respuesta = cliente.request(metodo, ruta)
            esperado = _esperado(actor, quien, codigo)
            obtenido = respuesta.status_code
            if obtenido != esperado:
                diferencias.append((actor, metodo, ruta, esperado, obtenido))
            elif esperado == 302:
                assert respuesta.headers["location"] == f"{ORIGEN_PANEL}/admin/login"
            elif esperado in (403, 404, 405):
                assert '<html lang="es">' in respuesta.text, (actor, ruta)
    assert diferencias == []


def test_el_menu_solo_muestra_lo_permitido(clientes: dict[str, TestClient]) -> None:
    administrador = clientes["administrador"].get("/admin/").text
    for enlace in ("Usuarios", "Roles", "Auditoría", "Cambiar mi contraseña"):
        assert f">{enlace}</a>" in administrador
    for actor in ("sin_rol", "editor", "publicador", "encargado"):
        html = clientes[actor].get("/admin/").text
        assert ">Cambiar mi contraseña</a>" in html
        for enlace in ("Usuarios", "Roles", "Auditoría"):
            assert f">{enlace}</a>" not in html, (actor, enlace)


def test_la_pagina_de_roles_sale_de_la_matriz(clientes: dict[str, TestClient]) -> None:
    html = clientes["administrador"].get("/admin/roles").text
    for etiqueta in ("Administrador", "Editor de contenidos", "Publicador", "Encargado del centro"):
        assert etiqueta in html
    assert "Usuarios: " in html and "Auditoría: " in html
