"""Panel por HTTP: ingreso, salida, cookie, CP-13, vencimiento de la sesion y rotacion del sid."""

import re

from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy.orm import Session

from app.panel.sesiones import NOMBRE_COOKIE
from pruebas.conftest import ORIGEN_PANEL
from pruebas.panel_ayuda import CLAVE, RelojFalso, auditoria, crear_usuario, ingresar, usuario

LOGIN = "/admin/login"
GENERICO = "Correo o contraseña incorrectos."


def _sin_sesion(respuesta: Response) -> bool:
    return respuesta.status_code == 302 and respuesta.headers["location"].endswith(LOGIN)


def test_la_pagina_de_ingreso_esta_en_espanol(panel: TestClient) -> None:
    respuesta = panel.get(LOGIN)
    assert respuesta.status_code == 200
    assert '<html lang="es">' in respuesta.text
    assert "Ingresar al panel" in respuesta.text
    assert respuesta.headers["cache-control"] == "no-store"


def test_ingreso_correcto_redirige_al_inicio_con_la_cookie(
    panel: TestClient, administracion_vacia: Session
) -> None:
    u = crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    respuesta = panel.post(LOGIN, data={"correo": " ADMIN@ejemplo.cl", "contrasena": CLAVE})
    assert respuesta.status_code == 303
    assert respuesta.headers["location"] == f"{ORIGEN_PANEL}/admin/"
    cookie = respuesta.headers["set-cookie"]
    partes = {p.strip().lower() for p in cookie.split(";")}
    assert cookie.startswith(f"{NOMBRE_COOKIE}=")
    assert {"secure", "httponly", "samesite=strict", "path=/"} <= partes
    assert not any(p.startswith(("domain=", "max-age=", "expires=")) for p in partes)
    inicio = panel.get("/admin/")
    assert inicio.status_code == 200
    assert "administrador" in inicio.text
    assert auditoria(administracion_vacia) == [
        (u.id_usuario, "acceder", str(u.id_usuario), "exito")
    ]


def test_ingreso_fallido_mensaje_generico_sin_repetir_lo_tecleado(
    panel: TestClient, administracion_vacia: Session
) -> None:
    crear_usuario(administracion_vacia, "real@ejemplo.cl", ("administrador",))
    casos = [
        ("tecleado.inexistente@ejemplo.cl", CLAVE),
        ("real@ejemplo.cl", "clave-tecleada-mala"),
        ("", ""),
    ]
    for correo, clave in casos:
        respuesta = panel.post(LOGIN, data={"correo": correo, "contrasena": clave})
        assert respuesta.status_code == 400
        assert GENERICO in respuesta.text
        assert "tecleado" not in respuesta.text and "clave-tecleada" not in respuesta.text
        assert "real@ejemplo.cl" not in respuesta.text
        assert NOMBRE_COOKIE not in respuesta.headers.get("set-cookie", "")


def test_sin_sesion_redirige_al_ingreso(panel: TestClient) -> None:
    for ruta in ("/admin/", "/admin/usuarios/list", "/admin/mi-contrasena"):
        assert _sin_sesion(panel.get(ruta)), ruta


def test_cookie_alterada_o_de_otro_secreto_no_vale(
    panel: TestClient, administracion_vacia: Session
) -> None:
    crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    valor = ingresar(panel, "admin@ejemplo.cl")
    sid = valor.split(".")[0]
    panel.cookies.set(NOMBRE_COOKIE, f"{sid}.firmafalsa", domain="pasaporte.prueba")
    assert _sin_sesion(panel.get("/admin/"))
    panel.cookies.set(NOMBRE_COOKIE, sid, domain="pasaporte.prueba")
    assert _sin_sesion(panel.get("/admin/"))


def test_cp13_por_http(
    panel: TestClient, administracion_vacia: Session, reloj_falso: RelojFalso
) -> None:
    u = crear_usuario(administracion_vacia, "cp13@ejemplo.cl", ("administrador",))
    for i in range(5):
        r = panel.post(LOGIN, data={"correo": u.correo, "contrasena": f"mala-{i}-xxxxxxxx"})
        assert r.status_code == 400 and GENERICO in r.text
    r = panel.post(LOGIN, data={"correo": u.correo, "contrasena": CLAVE})
    assert r.status_code == 400 and GENERICO in r.text  # bloqueada, aun con la correcta
    assert [fila[3] for fila in auditoria(administracion_vacia)] == ["fallo"] * 5 + ["bloqueado"]
    reloj_falso.avanzar(minutes=15, seconds=1)
    assert panel.post(LOGIN, data={"correo": u.correo, "contrasena": CLAVE}).status_code == 303
    assert usuario(administracion_vacia, u.id_usuario).intentos_fallidos == 0
    assert panel.get("/admin/").status_code == 200


def test_salir_revoca_la_sesion(panel: TestClient, administracion_vacia: Session) -> None:
    crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    valor = ingresar(panel, "admin@ejemplo.cl")
    respuesta = panel.post("/admin/logout")
    assert respuesta.status_code == 303 and respuesta.headers["location"].endswith(LOGIN)
    assert "max-age=0" in respuesta.headers["set-cookie"].lower()
    # Aunque el navegador reenviara la cookie anterior, ya no vale.
    panel.cookies.set(NOMBRE_COOKIE, valor, domain="pasaporte.prueba")
    assert _sin_sesion(panel.get("/admin/"))


def test_salir_por_get_no_existe(panel: TestClient) -> None:
    assert panel.get("/admin/logout").status_code == 405


def test_vence_a_los_31_minutos_sin_actividad(
    panel: TestClient, administracion_vacia: Session, reloj_falso: RelojFalso
) -> None:
    crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    ingresar(panel, "admin@ejemplo.cl")
    reloj_falso.avanzar(minutes=29)
    assert panel.get("/admin/").status_code == 200
    reloj_falso.avanzar(minutes=31)
    assert _sin_sesion(panel.get("/admin/"))


def test_vence_a_las_8_horas_aunque_haya_actividad(
    panel: TestClient, administracion_vacia: Session, reloj_falso: RelojFalso
) -> None:
    crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    ingresar(panel, "admin@ejemplo.cl")
    for _ in range(16):
        reloj_falso.avanzar(minutes=30)
        assert panel.get("/admin/").status_code == 200
    reloj_falso.avanzar(minutes=1)
    assert _sin_sesion(panel.get("/admin/"))


def test_cada_ingreso_rota_el_sid(panel: TestClient, administracion_vacia: Session) -> None:
    crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    # Un sid plantado antes del ingreso no sobrevive (fijacion de sesion).
    panel.cookies.set(NOMBRE_COOKIE, "plantado.x", domain="pasaporte.prueba")
    primero = ingresar(panel, "admin@ejemplo.cl")
    assert primero != "plantado.x"
    segundo = ingresar(panel, "admin@ejemplo.cl")
    assert segundo != primero
    panel.cookies.set(NOMBRE_COOKIE, primero, domain="pasaporte.prueba")
    assert _sin_sesion(panel.get("/admin/"))  # el primero se revoco al reingresar


def test_cuenta_desactivada_cierra_la_sesion_en_la_siguiente_peticion(
    panel: TestClient, administracion_vacia: Session
) -> None:
    u = crear_usuario(administracion_vacia, "editor@ejemplo.cl", ("editor",))
    ingresar(panel, u.correo)
    fila = usuario(administracion_vacia, u.id_usuario)
    fila.activo = False
    administracion_vacia.commit()
    assert _sin_sesion(panel.get("/admin/"))


def test_cambio_de_contrasena_fuera_del_panel_cierra_la_sesion(
    panel: TestClient, administracion_vacia: Session
) -> None:
    """Como tras --restablecer en el comando: la huella de la sesion deja de coincidir."""
    from app import contrasenas

    u = crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    ingresar(panel, u.correo)
    fila = usuario(administracion_vacia, u.id_usuario)
    fila.hash_contrasena = contrasenas.hashear("otra-clave-distinta")
    administracion_vacia.commit()
    assert _sin_sesion(panel.get("/admin/"))


def test_sin_estilos_ni_scripts_en_linea(panel: TestClient) -> None:
    html = panel.get(LOGIN).text
    assert not re.search(r"<script(?![^>]*\bsrc=)", html)
    assert not re.search(r"\sstyle\s*=", html, re.IGNORECASE)
    assert not re.search(r"\son[a-z]+\s*=", html, re.IGNORECASE)
    assert "<style" not in html.lower()
    assert re.search(r'href="https://pasaporte\.prueba/admin/statics/panel\.css"', html) or (
        'href="http://pasaporte.prueba/admin/statics/panel.css"' in html
    )
