"""Auditoria de los POST negados por rol (P5/P6, cierra el pendiente de CP-14).

- Todo POST que cambia algo y se niega por rol queda en la auditoria con resultado «rechazado» y el
  id del usuario de la sesion; el cliente sigue recibiendo el 403 en espanol.
- Las navegaciones GET negadas NO se auditan.
- Un POST sin Origin valido da 403 y no audita (no llega a la vista).
- Sin sesion no hay usuario: el POST redirige al ingreso y no audita.
"""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.principal import app
from pruebas.conftest import ORIGEN_PANEL
from pruebas.panel_ayuda import auditoria, crear_usuario, ingresar

ACTORES_SIN_ADMIN = ("sin_rol", "editor", "publicador", "encargado")


@pytest.fixture
def objetivo(administracion_vacia: Session) -> int:
    return crear_usuario(administracion_vacia, "objetivo@ejemplo.cl", ("editor",)).id_usuario


def _cliente(bd: Session, actor: str) -> tuple[TestClient, int]:
    roles = () if actor == "sin_rol" else (actor,)
    usuario = crear_usuario(bd, f"{actor}@ejemplo.cl", roles)
    cliente = TestClient(
        app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
    )
    ingresar(cliente, usuario.correo)
    return cliente, usuario.id_usuario


@pytest.mark.parametrize("actor", ACTORES_SIN_ADMIN)
def test_post_de_usuarios_negado_por_rol_se_audita(
    panel: TestClient, administracion_vacia: Session, objetivo: int, actor: str
) -> None:
    bd = administracion_vacia
    cliente, yo = _cliente(bd, actor)
    casos = [
        ("/admin/usuarios/create", "crear", "-"),
        (f"/admin/usuarios/edit/{objetivo}", "editar", str(objetivo)),
        (f"/admin/usuarios/desactivar/{objetivo}", "desactivar", str(objetivo)),
        (f"/admin/usuarios/reactivar/{objetivo}", "reactivar", str(objetivo)),
        (f"/admin/usuarios/desbloquear/{objetivo}", "desbloquear", str(objetivo)),
        (f"/admin/usuarios/restablecer/{objetivo}", "restablecer_contrasena", str(objetivo)),
    ]
    for ruta, _accion, _id in casos:
        respuesta = cliente.post(
            ruta, data={"correo": "nuevo@ejemplo.cl", "roles": "administrador"}
        )
        assert respuesta.status_code == 403, ruta
        assert "Sin permiso" in respuesta.text and '<html lang="es">' in respuesta.text
        # La pagina del 403 no muestra en el menu lo que el rol no puede ver.
        assert ">Usuarios</a>" not in respuesta.text
    rechazos = [f for f in auditoria(bd) if f[3] == "rechazado"]
    assert rechazos == [(yo, accion, id_entidad, "rechazado") for _r, accion, id_entidad in casos]
    # Nada cambio: ni usuario nuevo ni roles.
    assert {u for u, *_ in auditoria(bd) if u is not None} == {yo}
    cliente.close()


def test_get_negado_no_se_audita(panel: TestClient, administracion_vacia: Session) -> None:
    bd = administracion_vacia
    cliente, _yo = _cliente(bd, "editor")
    antes = auditoria(bd)
    for ruta in (
        "/admin/usuarios/list",
        "/admin/usuarios/create",
        "/admin/roles",
        "/admin/auditoria/list",
    ):
        assert cliente.get(ruta).status_code == 403
    assert auditoria(bd) == antes
    cliente.close()


def test_post_sin_origin_ni_sesion_no_audita(
    panel: TestClient, administracion_vacia: Session, objetivo: int
) -> None:
    bd = administracion_vacia
    cliente, _yo = _cliente(bd, "editor")
    antes = auditoria(bd)
    respuesta = cliente.post(f"/admin/usuarios/desactivar/{objetivo}", headers={"Origin": "null"})
    assert respuesta.status_code == 403 and "Solicitud rechazada" in respuesta.text
    # Sin sesion: redirige al ingreso, sin usuario a quien atribuirlo.
    assert panel.post(f"/admin/usuarios/desactivar/{objetivo}").status_code == 302
    assert auditoria(bd) == antes
    cliente.close()


def test_el_administrador_sigue_pudiendo(
    panel: TestClient, administracion_vacia: Session, objetivo: int
) -> None:
    bd = administracion_vacia
    cliente, _yo = _cliente(bd, "administrador")
    assert cliente.post(f"/admin/usuarios/desbloquear/{objetivo}").status_code == 303
    assert [f[1:] for f in auditoria(bd) if f[1] == "desbloquear"] == [
        ("desbloquear", str(objetivo), "exito")
    ]
    cliente.close()


def test_la_pagina_de_roles_incluye_el_contenido(
    panel: TestClient, administracion_vacia: Session
) -> None:
    cliente, _yo = _cliente(administracion_vacia, "administrador")
    html = cliente.get("/admin/roles").text
    assert (
        "Contenido: ver la lista de versiones, ver el contenido de cada versión, incluido el "
        "borrador, crear el borrador" in html
    )
    assert "eliminar dentro del borrador y descartarlo" in html
    assert "Usuarios: ver la lista, ver el detalle, crear, editar, desactivar" in html
    cliente.close()
