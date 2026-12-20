"""Inventario de rutas del panel y matriz COMPLETA rol x ruta (4 roles, sin rol y sin sesion)."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.routing import Mount, Route

from app.modelos import RegistroAuditoria, VersionRecorrido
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
    # Contenido (parte 6b): formularios propios del borrador.
    ("/contenido/borrador/crear", "POST"),
    ("/contenido/borrador/descartar/{pk}", "GET HEAD POST"),
    # Parte 6c: revisar y publicar.
    ("/contenido/borrador/publicar/{pk}", "GET HEAD POST"),
    ("/contenido/borrador/devolver/{pk}", "POST"),
    # Parte 6f: vista previa autenticada de imagenes de una version.
    ("/contenido/imagen/{pk}/{sha256}", "GET HEAD"),
    # Fase 4b (P3): PDF con los QR de las estaciones de la version vigente.
    ("/contenido/qr", "GET HEAD"),
    # Parte 6d: indicadores (la exportacion es una ruta propia, no la «export» de SQLAdmin).
    ("/indicadores", "GET HEAD"),
    ("/vista-general", "GET HEAD"),
    ("/vista-general/csv", "POST"),
    ("/indicadores/csv", "POST"),
    # Parte 6g: configuracion del PIN de reinicio del centro (solo administrador).
    ("/configuracion", "GET HEAD POST"),
    *(
        (ruta.format(tipo=tipo), "GET HEAD POST")
        for tipo in ("estacion", "especie", "insignia")
        for ruta in (
            "/contenido/{tipo}/nueva/{{pk}}",
            "/contenido/{tipo}/editar/{{pk}}/{{codigo}}",
            "/contenido/{tipo}/eliminar/{{pk}}/{{codigo}}",
        )
    ),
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
    assert {v.identity for v in vistas} == {
        "usuarios",
        "auditoria",
        "roles",
        "configuracion",
        "mi-contrasena",
        "contenido",
        "indicadores",
    }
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
#   editor   -> solo el rol editor (los demas: 403); lector -> editor y publicador
#   publicador -> solo el rol publicador (los demas: 403)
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
    # Contenido: {ver} es la v3 publicada (solo lectura: los formularios responden 409 o 422).
    ("GET", "/admin/contenido/list", "lector", 200),
    ("GET", "/admin/contenido/details/{ver}", "lector", 200),
    ("GET", "/admin/contenido/create", "nadie", 403),
    ("POST", "/admin/contenido/create", "nadie", 403),
    ("GET", "/admin/contenido/edit/{ver}", "nadie", 403),
    ("POST", "/admin/contenido/edit/{ver}", "nadie", 403),
    *(
        caso
        for tipo, codigo in (("estacion", "EST-01"), ("especie", "ESP-01"), ("insignia", "INS-01"))
        for caso in (
            ("GET", f"/admin/contenido/{tipo}/nueva/{{ver}}", "editor", 409),
            ("POST", f"/admin/contenido/{tipo}/nueva/{{ver}}", "editor", 422),
            ("GET", f"/admin/contenido/{tipo}/editar/{{ver}}/{codigo}", "editor", 409),
            ("POST", f"/admin/contenido/{tipo}/editar/{{ver}}/{codigo}", "editor", 422),
            ("GET", f"/admin/contenido/{tipo}/eliminar/{{ver}}/{codigo}", "editor", 409),
            ("POST", f"/admin/contenido/{tipo}/eliminar/{{ver}}/{codigo}", "editor", 409),
        )
    ),
    ("GET", "/admin/contenido/borrador/descartar/{ver}", "editor", 409),
    ("POST", "/admin/contenido/borrador/descartar/{ver}", "editor", 409),
    ("POST", "/admin/contenido/borrador/crear", "editor", 303),
    # Publicar (parte 6c): solo el publicador; {ver} ya esta publicada (409).
    ("GET", "/admin/contenido/borrador/publicar/{ver}", "publicador", 409),
    ("POST", "/admin/contenido/borrador/publicar/{ver}", "publicador", 409),
    ("GET", "/admin/contenido/borrador/publicar/999999", "publicador", 404),
    ("GET", "/admin/contenido/borrador/publicar/{ver}x", "publicador", 404),
    ("PUT", "/admin/contenido/borrador/publicar/{ver}", "metodo", 405),
    # Devolver con observaciones: sin texto, 422 (antes de mirar la version, sin auditar).
    ("POST", "/admin/contenido/borrador/devolver/{ver}", "publicador", 422),
    ("GET", "/admin/contenido/borrador/devolver/{ver}", "metodo", 405),
    ("DELETE", "/admin/contenido/delete?pks={ver}", "sin_ruta", 404),
    ("GET", "/admin/contenido/export/csv", "sin_ruta", 404),
    ("GET", "/admin/contenido/borrador/crear", "metodo", 405),
    # Vista previa de imagen (parte 6f): solo lector (editor y publicador); sha inexistente -> 404.
    ("GET", f"/admin/contenido/imagen/{{ver}}/{'0' * 64}", "lector", 404),
    ("POST", f"/admin/contenido/imagen/{{ver}}/{'0' * 64}", "metodo", 405),
    # QR imprimibles (Fase 4b, P3): solo lector; {ver} es la vigente.
    ("GET", "/admin/contenido/qr", "lector", 200),
    ("POST", "/admin/contenido/qr", "metodo", 405),
    # Indicadores (parte 6d): solo el encargado; sin datos, el mes en curso.
    ("GET", "/admin/indicadores", "encargado", 200),
    ("GET", "/admin/vista-general", "encargado", 200),
    ("POST", "/admin/vista-general", "metodo", 405),
    ("POST", "/admin/vista-general/csv", "encargado", 200),
    ("GET", "/admin/vista-general/csv", "metodo", 405),
    ("GET", "/admin/indicadores?mes=2026-13", "encargado", 422),
    ("GET", "/admin/indicadores?desde=2026-10", "encargado", 422),
    ("POST", "/admin/indicadores/csv", "encargado", 200),
    ("GET", "/admin/indicadores/csv", "metodo", 405),
    ("POST", "/admin/indicadores", "metodo", 405),
    ("GET", "/admin/indicadores/export/csv", "sin_ruta", 404),
    # Configuracion del PIN de reinicio (parte 6g): solo el administrador.
    ("GET", "/admin/configuracion", "admin", 200),
    ("POST", "/admin/configuracion", "admin", 422),
    ("PUT", "/admin/configuracion", "metodo", 405),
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
    if quien == "editor":
        return codigo if actor == "editor" else 403
    if quien == "publicador":
        return codigo if actor == "publicador" else 403
    if quien == "encargado":
        return codigo if actor == "encargado" else 403
    if quien == "lector":
        return codigo if actor in ("editor", "publicador") else 403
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
    clientes: dict[str, TestClient], administracion_vacia: Session, contenido: int
) -> None:
    bd = administracion_vacia
    bd.rollback()
    obj = crear_usuario(bd, "objetivo@ejemplo.cl", ("editor",)).id_usuario
    reg = bd.scalars(select(RegistroAuditoria.id_registro).limit(1)).one()
    ver = bd.scalars(
        select(VersionRecorrido.id_version).where(VersionRecorrido.numero == contenido)
    ).one()
    diferencias = []
    for actor in ACTORES:
        cliente = clientes[actor]
        for metodo, plantilla, quien, codigo in CASOS:
            ruta = plantilla.format(obj=obj, reg=reg, ver=ver)
            respuesta = cliente.request(metodo, ruta)
            esperado = _esperado(actor, quien, codigo)
            # Portada del encargado: el Inicio lo lleva a la Vista general (09_panel.md, fase 1).
            portada = actor == "encargado" and metodo == "GET" and ruta == "/admin/"
            if portada:
                esperado = 303
                assert respuesta.headers.get("location") == f"{ORIGEN_PANEL}/admin/vista-general"
            obtenido = respuesta.status_code
            if obtenido != esperado:
                diferencias.append((actor, metodo, ruta, esperado, obtenido))
            elif esperado == 302:
                assert respuesta.headers["location"] == f"{ORIGEN_PANEL}/admin/login"
            elif esperado in (403, 404, 405, 409, 422):
                assert '<html lang="es">' in respuesta.text, (actor, ruta)
    assert diferencias == []


def test_el_menu_solo_muestra_lo_permitido(clientes: dict[str, TestClient]) -> None:
    administrador = clientes["administrador"].get("/admin/").text
    for enlace in ("Usuarios", "Roles", "Auditoría", "Configuración", "Cambiar mi contraseña"):
        assert f">{enlace}</a>" in administrador
    for actor in ("sin_rol", "editor", "publicador", "encargado"):
        html = clientes[actor].get("/admin/", follow_redirects=True).text
        assert ">Cambiar mi contraseña</a>" in html
        for enlace in ("Usuarios", "Roles", "Auditoría", "Configuración"):
            assert f">{enlace}</a>" not in html, (actor, enlace)
        assert (">Contenido</a>" in html) == (actor in ("editor", "publicador")), actor
        assert (">Indicadores</a>" in html) == (actor == "encargado"), actor
        assert (">Vista general</a>" in html) == (actor == "encargado"), actor
    assert ">Vista general</a>" not in administrador
    assert ">Contenido</a>" not in administrador
    assert ">Indicadores</a>" not in administrador


def test_la_pagina_de_roles_sale_de_la_matriz(clientes: dict[str, TestClient]) -> None:
    html = clientes["administrador"].get("/admin/roles").text
    for etiqueta in ("Administrador", "Editor de contenidos", "Publicador", "Encargado del centro"):
        assert etiqueta in html
    assert "Usuarios: " in html and "Auditoría: " in html and "Configuración: " in html
