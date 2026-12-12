"""«Cambiar mi contrasena» cuenta los fallos de la contrasena actual igual que el ingreso.

Mismo contador y misma regla (app/intentos.py): cinco fallos bloquean 15 minutos, el bloqueo no se
extiende, al vencer se parte de cero y un acierto deja el contador en 0. El quinto fallo cierra
todas las sesiones del usuario. Incluye la carrera de intentos simultaneos (FOR UPDATE), tambien la
del ingreso.
"""

import threading
from collections import Counter
from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app import contrasenas
from app.bd import fabrica_sesiones
from app.intentos import DURACION_BLOQUEO, MAXIMO_FALLOS
from app.panel.acceso import acceder
from app.panel.sesiones import NOMBRE_COOKIE
from app.servicio_usuarios import (
    MENSAJE_ACTUAL_INCORRECTA,
    ErrorBloqueoPorFallos,
    ErrorUsuarios,
    cambiar_contrasena_propia,
)
from pruebas.conftest import ORIGEN_PANEL
from pruebas.panel_ayuda import CLAVE, RelojFalso, auditoria, crear_usuario, ingresar, usuario

NUEVA = "nueva-clave-segura"
MALA = "incorrecta-xxxxxx"
GENERICO_INGRESO = "Correo o contraseña incorrectos."


@pytest.fixture
def bd_limpia(administracion_vacia: Session, reloj_falso: RelojFalso) -> Session:
    return administracion_vacia


def _cambiar(id_usuario: int, actual: str, nueva: str = NUEVA) -> str:
    with fabrica_sesiones()() as bd:
        return cambiar_contrasena_propia(bd, id_usuario, actual, nueva, nueva)


def _fallar(id_usuario: int) -> ErrorUsuarios:
    with pytest.raises(ErrorUsuarios) as error:
        _cambiar(id_usuario, MALA)
    return error.value


def _resultados(bd: Session) -> list[str]:
    return [f[3] for f in auditoria(bd, "cambiar_contrasena")]


# ---------------------------------------------------------------------------
# Servicio
# ---------------------------------------------------------------------------
def test_cinco_fallos_bloquean_quince_minutos_con_el_mensaje_generico(
    bd_limpia: Session, reloj_falso: RelojFalso
) -> None:
    u = crear_usuario(bd_limpia, "cambio@ejemplo.cl")
    for i in range(1, MAXIMO_FALLOS):
        error = _fallar(u.id_usuario)
        assert type(error) is ErrorUsuarios
        assert (error.codigo, error.mensaje) == (400, MENSAJE_ACTUAL_INCORRECTA)
        fila = usuario(bd_limpia, u.id_usuario)
        assert (fila.intentos_fallidos, fila.bloqueado_hasta) == (i, None)
    error = _fallar(u.id_usuario)
    assert isinstance(error, ErrorBloqueoPorFallos)
    assert (error.codigo, error.mensaje) == (400, MENSAJE_ACTUAL_INCORRECTA)
    fila = usuario(bd_limpia, u.id_usuario)
    assert fila.intentos_fallidos == MAXIMO_FALLOS
    assert fila.bloqueado_hasta == reloj_falso.actual + DURACION_BLOQUEO
    assert _resultados(bd_limpia) == ["fallo"] * 5
    assert all(f[0] == u.id_usuario for f in auditoria(bd_limpia))


def test_bloqueada_rechaza_audita_bloqueado_y_no_extiende_el_plazo(
    bd_limpia: Session, reloj_falso: RelojFalso, monkeypatch: pytest.MonkeyPatch
) -> None:
    u = crear_usuario(bd_limpia, "bloqueada@ejemplo.cl")
    for _ in range(MAXIMO_FALLOS):
        _fallar(u.id_usuario)
    plazo = usuario(bd_limpia, u.id_usuario).bloqueado_hasta
    reloj_falso.avanzar(minutes=1)

    # Con la contrasena CORRECTA: rechazado sin verificar el hash real (solo el ficticio).
    hashes: list[str] = []
    original = contrasenas.verificar
    monkeypatch.setattr(contrasenas, "verificar", lambda h, c: hashes.append(h) or original(h, c))
    with pytest.raises(ErrorUsuarios) as error:
        _cambiar(u.id_usuario, CLAVE)
    monkeypatch.setattr(contrasenas, "verificar", original)
    assert not isinstance(error.value, ErrorBloqueoPorFallos)  # no vuelve a cerrar sesiones
    assert (error.value.codigo, error.value.mensaje) == (400, MENSAJE_ACTUAL_INCORRECTA)
    assert hashes == [contrasenas.hash_ficticio()]
    fila = usuario(bd_limpia, u.id_usuario)
    assert fila.bloqueado_hasta == plazo
    assert fila.intentos_fallidos == MAXIMO_FALLOS
    assert contrasenas.verificar(fila.hash_contrasena, CLAVE)  # no cambio
    assert _resultados(bd_limpia) == ["fallo"] * 5 + ["bloqueado"]


def test_al_vencer_el_bloqueo_el_siguiente_fallo_cuenta_como_uno(
    bd_limpia: Session, reloj_falso: RelojFalso
) -> None:
    u = crear_usuario(bd_limpia, "vence@ejemplo.cl")
    for _ in range(MAXIMO_FALLOS):
        _fallar(u.id_usuario)
    reloj_falso.avanzar(minutes=15, seconds=1)
    error = _fallar(u.id_usuario)
    assert type(error) is ErrorUsuarios
    fila = usuario(bd_limpia, u.id_usuario)
    assert (fila.intentos_fallidos, fila.bloqueado_hasta) == (1, None)


def test_un_cambio_correcto_deja_el_contador_en_cero(bd_limpia: Session) -> None:
    u = crear_usuario(bd_limpia, "acierta@ejemplo.cl")
    for _ in range(MAXIMO_FALLOS - 1):
        _fallar(u.id_usuario)
    assert usuario(bd_limpia, u.id_usuario).intentos_fallidos == 4
    _cambiar(u.id_usuario, CLAVE)
    fila = usuario(bd_limpia, u.id_usuario)
    assert (fila.intentos_fallidos, fila.bloqueado_hasta) == (0, None)
    assert contrasenas.verificar(fila.hash_contrasena, NUEVA)
    assert _resultados(bd_limpia) == ["fallo"] * 4 + ["exito"]


def test_los_fallos_del_ingreso_y_del_cambio_se_suman(
    bd_limpia: Session, reloj_falso: RelojFalso
) -> None:
    u = crear_usuario(bd_limpia, "suma@ejemplo.cl")
    for _ in range(3):
        assert acceder(bd_limpia, u.correo, MALA) is None
    _fallar(u.id_usuario)
    assert isinstance(_fallar(u.id_usuario), ErrorBloqueoPorFallos)
    assert usuario(bd_limpia, u.id_usuario).bloqueado_hasta == (
        reloj_falso.actual + DURACION_BLOQUEO
    )
    # Y el ingreso queda bloqueado aunque la contrasena sea correcta.
    assert acceder(bd_limpia, u.correo, CLAVE) is None
    assert auditoria(bd_limpia)[-1][3] == "bloqueado"


def test_errores_de_la_contrasena_nueva_no_cuentan(bd_limpia: Session) -> None:
    u = crear_usuario(bd_limpia, "nueva@ejemplo.cl")
    with fabrica_sesiones()() as bd:
        for nueva, confirmacion in (("corta", "corta"), (NUEVA, "otra-confirmacion")):
            with pytest.raises(ErrorUsuarios):
                cambiar_contrasena_propia(bd, u.id_usuario, MALA, nueva, confirmacion)
    assert usuario(bd_limpia, u.id_usuario).intentos_fallidos == 0
    assert _resultados(bd_limpia) == []


# ---------------------------------------------------------------------------
# Carrera: intentos simultaneos (FOR UPDATE). Exactamente 5 «fallo» y el resto «bloqueado».
# ---------------------------------------------------------------------------
SIMULTANEOS = 8


def _en_paralelo(intento: Callable[[], object]) -> list[object]:
    barrera = threading.Barrier(SIMULTANEOS)
    resultados: list[object] = []
    candado = threading.Lock()

    def correr() -> None:
        barrera.wait()
        try:
            resultado = intento()
        except Exception as error:
            resultado = error
        with candado:
            resultados.append(resultado)

    hilos = [threading.Thread(target=correr) for _ in range(SIMULTANEOS)]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join(timeout=60)
    assert len(resultados) == SIMULTANEOS
    return resultados


def test_carrera_del_cambio_cuenta_cada_intento(bd_limpia: Session) -> None:
    u = crear_usuario(bd_limpia, "carrera.cambio@ejemplo.cl")
    resultados = _en_paralelo(lambda: _cambiar(u.id_usuario, MALA))
    assert all(isinstance(r, ErrorUsuarios) for r in resultados)
    assert sum(isinstance(r, ErrorBloqueoPorFallos) for r in resultados) == 1
    assert Counter(_resultados(bd_limpia)) == {
        "fallo": MAXIMO_FALLOS,
        "bloqueado": SIMULTANEOS - MAXIMO_FALLOS,
    }
    fila = usuario(bd_limpia, u.id_usuario)
    assert fila.intentos_fallidos == MAXIMO_FALLOS and fila.bloqueado_hasta is not None


def test_carrera_del_ingreso_cuenta_cada_intento(bd_limpia: Session) -> None:
    u = crear_usuario(bd_limpia, "carrera.ingreso@ejemplo.cl")

    def intento() -> object:
        with fabrica_sesiones()() as bd:
            return acceder(bd, u.correo, MALA)

    assert _en_paralelo(intento) == [None] * SIMULTANEOS
    assert Counter(f[3] for f in auditoria(bd_limpia, "acceder")) == {
        "fallo": MAXIMO_FALLOS,
        "bloqueado": SIMULTANEOS - MAXIMO_FALLOS,
    }
    assert usuario(bd_limpia, u.id_usuario).intentos_fallidos == MAXIMO_FALLOS


# ---------------------------------------------------------------------------
# Por HTTP: el quinto fallo cierra todas las sesiones; un bloqueo ajeno no las cierra
# ---------------------------------------------------------------------------
def _cliente() -> TestClient:
    from app.principal import app

    return TestClient(
        app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
    )


def _enviar(cliente: TestClient, actual: str):
    return cliente.post(
        "/admin/mi-contrasena", data={"actual": actual, "nueva": NUEVA, "confirmacion": NUEVA}
    )


def test_quinto_fallo_por_http_cierra_todas_las_sesiones(
    panel: TestClient, administracion_vacia: Session, reloj_falso: RelojFalso
) -> None:
    u = crear_usuario(administracion_vacia, "http@ejemplo.cl", ("editor",))
    otra = _cliente()
    ingresar(otra, u.correo)
    ingresar(panel, u.correo)
    for _ in range(MAXIMO_FALLOS - 1):
        respuesta = _enviar(panel, MALA)
        assert respuesta.status_code == 400 and MENSAJE_ACTUAL_INCORRECTA in respuesta.text
    assert panel.get("/admin/").status_code == 200  # aun con sesion

    respuesta = _enviar(panel, MALA)
    assert respuesta.status_code == 400
    assert MENSAJE_ACTUAL_INCORRECTA in respuesta.text
    assert "bloque" not in respuesta.text.lower()  # no revela el bloqueo
    assert respuesta.headers["set-cookie"].startswith(f'{NOMBRE_COOKIE}=""')
    # Esta sesion y la otra quedaron cerradas.
    assert panel.get("/admin/").status_code == 302
    assert otra.get("/admin/").status_code == 302
    otra.close()
    # Y el ingreso con la contrasena correcta queda bloqueado.
    respuesta = panel.post("/admin/login", data={"correo": u.correo, "contrasena": CLAVE})
    assert respuesta.status_code == 400 and GENERICO_INGRESO in respuesta.text
    assert [f[3] for f in auditoria(administracion_vacia, "cambiar_contrasena")] == ["fallo"] * 5
    assert auditoria(administracion_vacia, "acceder")[-1][3] == "bloqueado"


@pytest.mark.parametrize("debe_cambiar", [False, True])
def test_la_pagina_del_quinto_fallo_sale_sin_menu_ni_cerrar_sesion(
    panel: TestClient, administracion_vacia: Session, reloj_falso: RelojFalso, debe_cambiar: bool
) -> None:
    """La sesion ya se cerro: la respuesta no ofrece el menu de sus roles ni «Cerrar sesion»."""
    u = crear_usuario(
        administracion_vacia, "menu@ejemplo.cl", ("administrador",), debe_cambiar=debe_cambiar
    )
    ingresar(panel, u.correo)
    for _ in range(MAXIMO_FALLOS - 1):
        respuesta = _enviar(panel, MALA)
    # Hasta el cuarto fallo la sesion sigue abierta: la pagina trae el menu y «Cerrar sesion».
    assert "Secciones del panel" in respuesta.text
    assert "Cerrar sesión" in respuesta.text

    respuesta = _enviar(panel, MALA)
    assert respuesta.status_code == 400
    assert MENSAJE_ACTUAL_INCORRECTA in respuesta.text  # el mismo mensaje generico
    assert "Secciones del panel" not in respuesta.text
    assert "Cerrar sesión" not in respuesta.text
    assert "contraseña temporal" not in respuesta.text
    assert respuesta.headers["set-cookie"].startswith(f'{NOMBRE_COOKIE}=""')


def test_bloqueo_por_el_ingreso_no_cierra_la_sesion_abierta_al_intentar_el_cambio(
    panel: TestClient, administracion_vacia: Session, reloj_falso: RelojFalso
) -> None:
    """Un tercero que bloquea la cuenta desde el ingreso no puede, ademas, cerrarle la sesion."""
    u = crear_usuario(administracion_vacia, "tercero@ejemplo.cl", ("editor",))
    ingresar(panel, u.correo)
    tercero = _cliente()
    for _ in range(MAXIMO_FALLOS):
        tercero.post("/admin/login", data={"correo": u.correo, "contrasena": MALA})
    tercero.close()
    plazo = usuario(administracion_vacia, u.id_usuario).bloqueado_hasta
    assert plazo is not None

    respuesta = _enviar(panel, CLAVE)
    assert respuesta.status_code == 400 and MENSAJE_ACTUAL_INCORRECTA in respuesta.text
    assert "set-cookie" not in respuesta.headers
    assert panel.get("/admin/").status_code == 200
    fila = usuario(administracion_vacia, u.id_usuario)
    assert fila.bloqueado_hasta == plazo
    assert contrasenas.verificar(fila.hash_contrasena, CLAVE)
    assert [f[3] for f in auditoria(administracion_vacia, "cambiar_contrasena")] == ["bloqueado"]
