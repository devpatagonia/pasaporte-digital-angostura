"""Vista «Configuracion» del panel por HTTP (/admin/configuracion; HU20, CU-12, parte 6g)."""

import logging
import re
from collections.abc import Callable
from typing import Any

import anyio.from_thread
import anyio.to_thread
import pytest
from anyio import NoEventLoopError
from fastapi.testclient import TestClient
from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session

from app import auditoria as modulo_auditoria
from app import contrasenas
from app.bd import fabrica_sesiones
from app.intentos import MAXIMO_FALLOS
from app.modelos import ConfiguracionCentro, UsuarioRol
from app.panel import hilos, vistas_configuracion
from app.panel.middlewares import CSP_PANEL
from app.panel.sesiones import NOMBRE_COOKIE
from app.principal import app
from app.servicio_configuracion import (
    ACCION_CAMBIAR_PIN,
    ENTIDAD_CONFIGURACION,
    MENSAJE_ACTUAL_INCORRECTA,
    MENSAJE_PIN_CONFIRMACION,
    MENSAJE_PIN_FORMATO,
    MENSAJE_PIN_TRIVIAL,
    cambiar_pin_reinicio,
    verificar_pin,
)
from pruebas.conftest import ORIGEN_PANEL
from pruebas.panel_ayuda import (
    CLAVE,
    RelojFalso,
    auditoria,
    auditoria_como_texto,
    crear_usuario,
    ingresar,
    usuario,
)

RUTA = "/admin/configuracion"
RUTA_API = "/api/v1/configuracion-centro"
PIN_1 = "482915"
PIN_2 = "90482716"
CLAVE_MALA = "clave-tecleada-incorrecta"
ACTORES_SIN_ADMIN = ("sin_rol", "editor", "publicador", "encargado")


def _cliente_panel(*, con_origin: bool = True) -> TestClient:
    cabeceras = {"Origin": ORIGEN_PANEL} if con_origin else {}
    return TestClient(app, base_url=ORIGEN_PANEL, follow_redirects=False, headers=cabeceras)


def _enviar(
    cliente: TestClient,
    *,
    actual: str = CLAVE,
    pin: str = PIN_1,
    confirmacion: str | None = None,
):
    return cliente.post(
        RUTA,
        data={
            "contrasena_actual": actual,
            "pin_nuevo": pin,
            "pin_confirmacion": pin if confirmacion is None else confirmacion,
        },
    )


def _auditoria_config(bd: Session) -> list[tuple[int | None, str, str, str, str]]:
    bd.rollback()
    filas = bd.execute(
        text(
            "SELECT id_usuario, accion, entidad, id_entidad, resultado FROM registro_auditoria "
            "WHERE entidad = :entidad ORDER BY id_registro"
        ),
        {"entidad": ENTIDAD_CONFIGURACION},
    ).all()
    return [tuple(f) for f in filas]  # type: ignore[misc]


# ---------------------------------------------------------------------------
# GET, HEAD, creacion, rotacion y redireccion con contrasena temporal
# ---------------------------------------------------------------------------
def test_get_sin_pin_y_con_pin_muestra_estado_en_hora_de_chile_sin_hash_ni_sal(
    panel: TestClient, administracion_vacia: Session, reloj_falso: RelojFalso
) -> None:
    bd = administracion_vacia
    admin = crear_usuario(bd, "admin.vista@ejemplo.cl", ("administrador",))
    ingresar(panel, admin.correo)

    assert panel.head(RUTA).status_code == 200

    sin_pin = panel.get(RUTA)
    assert sin_pin.status_code == 200
    assert "Sin configurar:" in sin_pin.text
    assert "El PIN no se puede recuperar" in sin_pin.text
    assert "No reutilice una contraseña" in sin_pin.text
    assert "Guardar PIN de reinicio" in sin_pin.text

    # Configurar PIN y comprobar el estado mostrado.
    cambiar_pin_reinicio(bd, admin.id_usuario, CLAVE, PIN_1, PIN_1)
    fila = bd.scalar(select(ConfiguracionCentro))
    assert fila is not None

    con_pin = panel.get(RUTA)
    assert con_pin.status_code == 200
    assert "Configurado" in con_pin.text
    assert "admin.vista@ejemplo.cl" in con_pin.text
    # 2026-11-22 12:00:00 UTC = 2026-11-22 09:00:00 (UTC-3) en verano de Chile.
    assert "2026-11-22 09:00:00 (UTC-3)" in con_pin.text
    assert "Cambiar PIN de reinicio" in con_pin.text
    for secreto in (PIN_1, fila.pin_reinicio_hash, fila.pin_sal, CLAVE):
        assert secreto not in con_pin.text


def test_cuenta_con_contrasena_temporal_redirige_a_mi_contrasena(
    panel: TestClient, administracion_vacia: Session
) -> None:
    admin = crear_usuario(
        administracion_vacia, "temporal.admin@ejemplo.cl", ("administrador",), debe_cambiar=True
    )
    ingresar(panel, admin.correo)
    for respuesta in (panel.get(RUTA), _enviar(panel)):
        assert respuesta.status_code == 303
        assert respuesta.headers["location"] == f"{ORIGEN_PANEL}/admin/mi-contrasena"


def test_administrador_crea_y_rota_el_pin_actualizando_la_api_y_la_auditoria(
    panel: TestClient,
    administracion_vacia: Session,
    reloj_falso: RelojFalso,
    caplog: pytest.LogCaptureFixture,
    capfd: pytest.CaptureFixture[str],
) -> None:
    bd = administracion_vacia
    admin1 = crear_usuario(bd, "admin1.panel@ejemplo.cl", ("administrador",))
    admin2 = crear_usuario(bd, "admin2.panel@ejemplo.cl", ("administrador",))
    ingresar(panel, admin1.correo)

    with caplog.at_level(logging.DEBUG):
        creado = _enviar(panel, actual=CLAVE, pin=PIN_1)
    assert creado.status_code == 200
    assert "el PIN de reinicio quedó configurado" in creado.text
    assert "admin1.panel@ejemplo.cl" in creado.text

    bd.expire_all()
    fila1 = bd.scalar(select(ConfiguracionCentro))
    assert fila1 is not None
    id_config = fila1.id_config
    sal1 = fila1.pin_sal
    hash1 = fila1.pin_reinicio_hash
    assert verificar_pin(PIN_1, sal1, hash1) is True

    api1 = panel.get(RUTA_API)
    assert api1.status_code == 200
    assert api1.json() == {"pin_reinicio_hash": hash1, "pin_sal": sal1}
    etag1 = api1.headers["etag"]

    # Segundo administrador rota el PIN.
    otro = _cliente_panel()
    ingresar(otro, admin2.correo)
    reloj_falso.avanzar(minutes=5)
    with caplog.at_level(logging.DEBUG):
        rotado = _enviar(otro, actual=CLAVE, pin=PIN_2)
    otro.close()
    assert rotado.status_code == 200
    assert "el PIN de reinicio se actualizó" in rotado.text
    assert "admin2.panel@ejemplo.cl" in rotado.text

    bd.expire_all()
    filas = list(bd.scalars(select(ConfiguracionCentro)))
    assert len(filas) == 1
    sal2 = filas[0].pin_sal
    hash2 = filas[0].pin_reinicio_hash
    assert sal2 != sal1 and hash2 != hash1
    assert verificar_pin(PIN_2, sal2, hash2) is True

    api2 = panel.get(RUTA_API, headers={"If-None-Match": etag1})
    assert api2.status_code == 200
    assert api2.headers["etag"] != etag1

    assert _auditoria_config(bd) == [
        (admin1.id_usuario, ACCION_CAMBIAR_PIN, ENTIDAD_CONFIGURACION, str(id_config), "exito"),
        (admin2.id_usuario, ACCION_CAMBIAR_PIN, ENTIDAD_CONFIGURACION, str(id_config), "exito"),
    ]

    salida = capfd.readouterr()
    textos = (
        creado.text,
        rotado.text,
        auditoria_como_texto(bd),
        caplog.text,
        salida.out,
        salida.err,
    )
    for secreto in (PIN_1, PIN_2, CLAVE, sal1, hash1, sal2, hash2):
        for texto in textos:
            assert secreto not in texto


# ---------------------------------------------------------------------------
# Roles, GET 403 sin auditar, POST 403 auditado como rechazado y Origin 403
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("actor", ACTORES_SIN_ADMIN)
def test_get_negado_responde_403_sin_auditar(administracion_vacia: Session, actor: str) -> None:
    bd = administracion_vacia
    roles = () if actor == "sin_rol" else (actor,)
    u = crear_usuario(bd, f"{actor}.get@ejemplo.cl", roles)
    cliente = _cliente_panel()
    ingresar(cliente, u.correo)
    antes = auditoria(bd)

    respuesta = cliente.get(RUTA)
    cliente.close()
    assert respuesta.status_code == 403
    assert '<html lang="es">' in respuesta.text
    assert "Sin permiso" in respuesta.text
    assert ">Configuración</a>" not in respuesta.text
    assert auditoria(bd) == antes


@pytest.mark.parametrize("actor", ACTORES_SIN_ADMIN)
def test_post_negado_por_rol_responde_403_auditado_como_rechazado(
    administracion_vacia: Session, actor: str
) -> None:
    bd = administracion_vacia
    roles = () if actor == "sin_rol" else (actor,)
    u = crear_usuario(bd, f"{actor}.post@ejemplo.cl", roles)
    cliente = _cliente_panel()
    ingresar(cliente, u.correo)

    respuesta = _enviar(cliente, actual=CLAVE, pin=PIN_1)
    cliente.close()
    assert respuesta.status_code == 403
    assert '<html lang="es">' in respuesta.text
    assert "Sin permiso" in respuesta.text
    assert ">Configuración</a>" not in respuesta.text
    assert bd.scalar(select(ConfiguracionCentro)) is None
    assert _auditoria_config(bd) == [
        (u.id_usuario, ACCION_CAMBIAR_PIN, ENTIDAD_CONFIGURACION, "-", "rechazado")
    ]


def test_rol_quitado_entre_la_vista_y_la_transaccion_da_403_auditado(
    panel: TestClient, administracion_vacia: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    bd = administracion_vacia
    admin = crear_usuario(bd, "revocado@ejemplo.cl", ("administrador",))
    ingresar(panel, admin.correo)

    original = vistas_configuracion.cambiar_pin_reinicio

    def quitando_rol_antes(sesion_bd: Session, id_actor: int, *resto: Any) -> Any:
        with fabrica_sesiones()() as otra_bd:
            otra_bd.execute(delete(UsuarioRol).where(UsuarioRol.id_usuario == id_actor))
            otra_bd.commit()
        return original(sesion_bd, id_actor, *resto)

    monkeypatch.setattr(vistas_configuracion, "cambiar_pin_reinicio", quitando_rol_antes)
    respuesta = _enviar(panel, actual=CLAVE, pin=PIN_1)
    assert respuesta.status_code == 403
    assert "Sin permiso" in respuesta.text
    assert bd.scalar(select(ConfiguracionCentro)) is None
    assert _auditoria_config(bd) == [
        (admin.id_usuario, ACCION_CAMBIAR_PIN, ENTIDAD_CONFIGURACION, "-", "rechazado")
    ]


@pytest.mark.parametrize(
    "cabeceras",
    [
        {},
        {"Origin": "null"},
        {"Origin": "https://otro.ejemplo"},
        {"Origin": "http://pasaporte.prueba"},
        {"Origin": ORIGEN_PANEL, "Sec-Fetch-Site": "cross-site"},
        {"Origin": ORIGEN_PANEL, "Sec-Fetch-Site": "same-site"},
    ],
)
def test_post_sin_origin_valido_responde_403_sin_auditar(
    administracion_vacia: Session, cabeceras: dict[str, str]
) -> None:
    bd = administracion_vacia
    admin = crear_usuario(bd, "origin.admin@ejemplo.cl", ("administrador",))
    cliente = _cliente_panel(con_origin=False)
    respuesta_login = cliente.post(
        "/admin/login",
        data={"correo": admin.correo, "contrasena": CLAVE},
        headers={"Origin": ORIGEN_PANEL},
    )
    assert respuesta_login.status_code == 303
    antes = auditoria(bd)

    respuesta = cliente.post(
        RUTA,
        data={"contrasena_actual": CLAVE, "pin_nuevo": PIN_1, "pin_confirmacion": PIN_1},
        headers=cabeceras,
    )
    cliente.close()
    assert respuesta.status_code == 403
    assert "Solicitud rechazada" in respuesta.text
    assert respuesta.headers["content-security-policy"] == CSP_PANEL
    assert bd.scalar(select(ConfiguracionCentro)) is None
    assert auditoria(bd) == antes


def test_sin_sesion_redirige_al_ingreso_sin_auditar(
    panel: TestClient, administracion_vacia: Session
) -> None:
    antes = auditoria(administracion_vacia)
    for respuesta in (panel.get(RUTA), _enviar(panel)):
        assert respuesta.status_code == 302
        assert respuesta.headers["location"] == f"{ORIGEN_PANEL}/admin/login"
    assert auditoria(administracion_vacia) == antes


# ---------------------------------------------------------------------------
# ErrorBloqueoPin (5.o fallo) cierra TODAS las sesiones del administrador
# ---------------------------------------------------------------------------
def test_error_bloqueo_pin_quinto_fallo_cierra_todas_las_sesiones(
    panel: TestClient, administracion_vacia: Session, reloj_falso: RelojFalso
) -> None:
    bd = administracion_vacia
    admin = crear_usuario(bd, "admin.bloqueo@ejemplo.cl", ("administrador",))
    otra = _cliente_panel()
    ingresar(otra, admin.correo)
    ingresar(panel, admin.correo)

    for _ in range(MAXIMO_FALLOS - 1):
        respuesta = _enviar(panel, actual=CLAVE_MALA, pin=PIN_1)
        assert respuesta.status_code == 400
        assert MENSAJE_ACTUAL_INCORRECTA in respuesta.text
        assert "Secciones del panel" in respuesta.text
        assert "Cerrar sesión" in respuesta.text
    assert panel.get("/admin/").status_code == 200
    assert otra.get("/admin/").status_code == 200

    # Quinto fallo: ErrorBloqueoPin cierra TODAS las sesiones y borra la cookie.
    quinto = _enviar(panel, actual=CLAVE_MALA, pin=PIN_1)
    assert quinto.status_code == 400
    assert MENSAJE_ACTUAL_INCORRECTA in quinto.text
    assert "bloque" not in quinto.text.lower()
    assert "Secciones del panel" not in quinto.text
    assert "Cerrar sesión" not in quinto.text
    assert "admin.bloqueo@ejemplo.cl" not in quinto.text
    assert quinto.headers["set-cookie"].startswith(f'{NOMBRE_COOKIE}=""')

    # Esta sesion y la otra quedaron cerradas.
    assert panel.get("/admin/").status_code == 302
    assert otra.get("/admin/").status_code == 302
    otra.close()

    # El ingreso posterior con la contrasena correcta queda bloqueado.
    ingreso = panel.post("/admin/login", data={"correo": admin.correo, "contrasena": CLAVE})
    assert ingreso.status_code == 400
    assert bd.scalar(select(ConfiguracionCentro)) is None
    assert [f[4] for f in _auditoria_config(bd)] == ["fallo"] * 5
    assert auditoria(bd, "acceder")[-1][3] == "bloqueado"


def test_bloqueo_por_el_ingreso_no_cierra_la_sesion_abierta_al_intentar_cambiar_pin(
    panel: TestClient, administracion_vacia: Session, reloj_falso: RelojFalso
) -> None:
    bd = administracion_vacia
    admin = crear_usuario(bd, "tercero.pin@ejemplo.cl", ("administrador",))
    ingresar(panel, admin.correo)
    tercero = _cliente_panel()
    for _ in range(MAXIMO_FALLOS):
        tercero.post("/admin/login", data={"correo": admin.correo, "contrasena": CLAVE_MALA})
    tercero.close()
    plazo = usuario(bd, admin.id_usuario).bloqueado_hasta
    assert plazo is not None

    respuesta = _enviar(panel, actual=CLAVE, pin=PIN_1)
    assert respuesta.status_code == 400
    assert MENSAJE_ACTUAL_INCORRECTA in respuesta.text
    assert "set-cookie" not in respuesta.headers
    assert panel.get("/admin/").status_code == 200
    assert usuario(bd, admin.id_usuario).bloqueado_hasta == plazo
    assert bd.scalar(select(ConfiguracionCentro)) is None
    assert [f[4] for f in _auditoria_config(bd)] == ["bloqueado"]


# ---------------------------------------------------------------------------
# Respuestas 400 y 422 nunca devuelven lo tecleado en el HTML
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("pin", "confirmacion", "mensaje_esperado"),
    [
        ("12345", "12345", MENSAJE_PIN_FORMATO),
        ("123456789", "123456789", MENSAJE_PIN_FORMATO),
        ("48ab15", "48ab15", MENSAJE_PIN_FORMATO),
        ("١٢٣٤٥٦", "١٢٣٤٥٦", MENSAJE_PIN_FORMATO),
        ("777777", "777777", MENSAJE_PIN_TRIVIAL),
        ("123456", "123456", MENSAJE_PIN_TRIVIAL),
        ("654321", "654321", MENSAJE_PIN_TRIVIAL),
        ("482915", "482916", MENSAJE_PIN_CONFIRMACION),
    ],
)
def test_respuestas_422_nunca_devuelven_lo_tecleado_ni_auditan(
    panel: TestClient,
    administracion_vacia: Session,
    pin: str,
    confirmacion: str,
    mensaje_esperado: str,
) -> None:
    bd = administracion_vacia
    admin = crear_usuario(bd, "val422@ejemplo.cl", ("administrador",))
    ingresar(panel, admin.correo)
    clave_unica = "ContrasenaSecreta-422-NoMostrar"

    respuesta = _enviar(panel, actual=clave_unica, pin=pin, confirmacion=confirmacion)
    assert respuesta.status_code == 422
    assert mensaje_esperado in respuesta.text
    assert 'class="error-campo"' in respuesta.text
    assert clave_unica not in respuesta.text
    assert pin not in respuesta.text
    assert confirmacion not in respuesta.text
    assert usuario(bd, admin.id_usuario).intentos_fallidos == 0
    assert _auditoria_config(bd) == []


def test_respuesta_400_nunca_devuelve_lo_tecleado_en_el_html(
    panel: TestClient, administracion_vacia: Session
) -> None:
    bd = administracion_vacia
    admin = crear_usuario(bd, "val400@ejemplo.cl", ("administrador",))
    ingresar(panel, admin.correo)
    clave_erronea = "ContrasenaErronea-400-NoMostrar"
    pin_tecleado = "839204"

    respuesta = _enviar(panel, actual=clave_erronea, pin=pin_tecleado, confirmacion=pin_tecleado)
    assert respuesta.status_code == 400
    assert MENSAJE_ACTUAL_INCORRECTA in respuesta.text
    assert 'class="error-campo"' in respuesta.text
    assert clave_erronea not in respuesta.text
    assert pin_tecleado not in respuesta.text


# ---------------------------------------------------------------------------
# Falla cerrado al auditar, limitador Argon2id propio y cabeceras / CSP
# ---------------------------------------------------------------------------
def test_fallo_al_auditar_da_500_sin_traza_y_no_cambia_el_pin(
    panel: TestClient,
    administracion_vacia: Session,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    bd = administracion_vacia
    admin = crear_usuario(bd, "falla500@ejemplo.cl", ("administrador",))
    ingresar(panel, admin.correo)

    def falla(*_a: object, **_k: object) -> None:
        raise RuntimeError("detalle-interno-no-mostrar")

    monkeypatch.setattr(modulo_auditoria, "registrar", falla)
    with caplog.at_level(logging.DEBUG):
        respuesta = _enviar(panel, actual=CLAVE, pin=PIN_1)
    assert respuesta.status_code == 500
    assert "Error interno" in respuesta.text
    assert "detalle-interno-no-mostrar" not in respuesta.text
    assert "detalle-interno-no-mostrar" not in caplog.text
    assert PIN_1 not in respuesta.text and PIN_1 not in caplog.text
    assert CLAVE not in respuesta.text and CLAVE not in caplog.text
    assert bd.scalar(select(ConfiguracionCentro)) is None


def test_post_configuracion_usa_el_limitador_argon2id_propio(
    panel: TestClient, administracion_vacia: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    bd = administracion_vacia
    admin = crear_usuario(bd, "hilos.pin@ejemplo.cl", ("administrador",))
    ingresar(panel, admin.correo)

    vistas: list[tuple[float, float]] = []
    original: Callable[[str, str], bool] = contrasenas.verificar

    def espiar(hash_guardado: str, clave: str) -> bool:
        try:
            propias = anyio.from_thread.run_sync(lambda: hilos.limitador_argon2().borrowed_tokens)
            por_omision = anyio.from_thread.run_sync(
                lambda: anyio.to_thread.current_default_thread_limiter().borrowed_tokens
            )
        except NoEventLoopError:
            propias = por_omision = -1
        vistas.append((propias, por_omision))
        return original(hash_guardado, clave)

    monkeypatch.setattr(contrasenas, "verificar", espiar)
    respuesta = _enviar(panel, actual=CLAVE, pin=PIN_1)
    assert respuesta.status_code == 200
    assert len(vistas) == 1
    propias, por_omision = vistas[0]
    assert propias >= 1 and por_omision == 0


def test_cabeceras_csp_no_store_y_sin_codigo_en_linea(
    panel: TestClient, administracion_vacia: Session
) -> None:
    bd = administracion_vacia
    admin = crear_usuario(bd, "csp.pin@ejemplo.cl", ("administrador",))
    ingresar(panel, admin.correo)

    respuestas = [
        panel.get(RUTA),
        _enviar(panel, actual=CLAVE, pin="123456"),  # 422
        _enviar(panel, actual=CLAVE_MALA, pin=PIN_1),  # 400
        _enviar(panel, actual=CLAVE, pin=PIN_1),  # 200
        panel.get(RUTA),  # 200 ya configurado
    ]
    for respuesta in respuestas:
        h = respuesta.headers
        assert h["content-security-policy"] == CSP_PANEL
        assert h["cache-control"] == "no-store"
        assert h["referrer-policy"] == "same-origin"
        assert h["x-content-type-options"] == "nosniff"
        assert h["x-frame-options"] == "DENY"
        html = respuesta.text
        assert '<html lang="es">' in html
        assert not re.search(r"<script(?![^>]*\bsrc=)", html)
        assert not re.search(r"\sstyle\s*=|<style", html, re.IGNORECASE)
        assert not re.search(r"\son[a-z]+\s*=", html, re.IGNORECASE)
