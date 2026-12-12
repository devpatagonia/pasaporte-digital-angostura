"""Registro de sesiones del panel en memoria y firma de la cookie (P9)."""

from starlette.responses import Response

from app.panel.sesiones import (
    NOMBRE_COOKIE,
    FirmaCookie,
    RegistroSesiones,
    borrar_cookie,
    poner_cookie,
)
from pruebas.panel_ayuda import RelojFalso

SECRETO = "s" * 40


def test_crear_y_consultar(reloj_falso: RelojFalso) -> None:
    registro = RegistroSesiones()
    sid = registro.crear(7, "huella")
    sesion = registro.consultar(sid)
    assert sesion is not None
    assert (sesion.id_usuario, sesion.huella) == (7, "huella")
    assert registro.consultar("otro-sid") is None


def test_el_registro_no_guarda_el_sid_en_claro(reloj_falso: RelojFalso) -> None:
    registro = RegistroSesiones()
    sid = registro.crear(7, "huella")
    assert sid not in repr(registro._sesiones)


def test_vence_tras_30_minutos_sin_actividad(reloj_falso: RelojFalso) -> None:
    registro = RegistroSesiones()
    sid = registro.crear(1, "h")
    reloj_falso.avanzar(minutes=30)
    assert registro.consultar(sid) is not None  # justo 30: sigue
    reloj_falso.avanzar(minutes=31)
    assert registro.consultar(sid) is None
    assert registro.cantidad() == 0


def test_la_actividad_renueva_pero_no_pasa_de_8_horas(reloj_falso: RelojFalso) -> None:
    registro = RegistroSesiones()
    sid = registro.crear(1, "h")
    for _ in range(16):  # 16 x 30 min = 8 h con actividad
        reloj_falso.avanzar(minutes=30)
        assert registro.consultar(sid) is not None
    reloj_falso.avanzar(minutes=1)
    assert registro.consultar(sid) is None


def test_revocar_y_revocar_usuario(reloj_falso: RelojFalso) -> None:
    registro = RegistroSesiones()
    a1, a2, a3 = (registro.crear(1, "h") for _ in range(3))
    b = registro.crear(2, "h")
    registro.revocar(a1)
    assert registro.consultar(a1) is None
    assert registro.revocar_usuario(1, excepto=a2) == 1
    assert registro.consultar(a2) is not None
    assert registro.consultar(a3) is None
    assert registro.consultar(b) is not None


def test_rotar_cambia_el_sid_y_conserva_el_inicio(reloj_falso: RelojFalso) -> None:
    registro = RegistroSesiones()
    sid = registro.crear(1, "vieja")
    for _ in range(19):  # 19 x 25 min = 7 h 55 min con actividad
        reloj_falso.avanzar(minutes=25)
        assert registro.consultar(sid) is not None
    nuevo = registro.rotar(sid, "nueva")
    assert nuevo is not None and nuevo != sid
    assert registro.consultar(sid) is None
    sesion = registro.consultar(nuevo)
    assert sesion is not None and sesion.huella == "nueva"
    # El limite de 8 h se cuenta desde el ingreso original, no desde la rotacion.
    reloj_falso.avanzar(minutes=6)
    assert registro.consultar(nuevo) is None
    assert registro.rotar("inexistente", "x") is None


def test_firma_de_la_cookie() -> None:
    firma = FirmaCookie(SECRETO)
    valor = firma.firmar("abc")
    assert valor.startswith("abc.")
    assert firma.leer(valor) == "abc"
    assert firma.leer(valor[:-1] + ("A" if valor[-1] != "A" else "B")) is None
    assert firma.leer("abc") is None
    assert firma.leer("") is None
    assert FirmaCookie("t" * 40).leer(valor) is None  # otro secreto


def test_atributos_de_la_cookie() -> None:
    respuesta = Response()
    poner_cookie(respuesta, "valor")
    cookie = respuesta.headers["set-cookie"]
    assert cookie.startswith(f"{NOMBRE_COOKIE}=valor;")
    partes = {p.strip().lower() for p in cookie.split(";")}
    assert {"secure", "httponly", "samesite=strict", "path=/"} <= partes
    assert not any(p.startswith(("domain", "max-age", "expires")) for p in partes)

    borrado = Response()
    borrar_cookie(borrado)
    partes = {p.strip().lower() for p in borrado.headers["set-cookie"].split(";")}
    assert {"secure", "httponly", "samesite=strict", "path=/", "max-age=0"} <= partes
