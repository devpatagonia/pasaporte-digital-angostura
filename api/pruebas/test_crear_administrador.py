"""python -m app.crear_administrador: primer administrador y --restablecer (decision P8)."""

from collections.abc import Callable, Iterator
from datetime import timedelta

import pytest
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app import contrasenas, crear_administrador, reloj
from app.crear_administrador import MENSAJE_CORREO, MENSAJE_INESPERADO, SALIDA_INESPERADA, main
from app.modelos import RegistroAuditoria, UsuarioAdmin, UsuarioRol
from app.servicio_usuarios import existe_correo
from pruebas.conftest import vaciar_administracion

CLAVE = "clave-del-primer-admin"
CLAVE_NUEVA = "clave-restablecida-2026"
# Lo que entrega la consola del contenedor tras borrar con Retroceso la mitad de una «é»: el byte
# 0xC3 suelto, decodificado con surrogateescape.
SURROGATE = "\udcc3"
CORREO_SURROGATE = f"admin{SURROGATE}@ejemplo.cl"
CLAVE_SURROGATE = f"clave-{SURROGATE}-de-prueba"
MENSAJE_CLAVE = "La contraseña contiene caracteres no válidos. Escríbala de nuevo."


@pytest.fixture
def limpia(bd: Session) -> Iterator[Session]:
    vaciar_administracion(bd)
    yield bd
    vaciar_administracion(bd)


@pytest.fixture
def consola(monkeypatch: pytest.MonkeyPatch) -> Callable[..., None]:
    """Simula una consola: TTY, respuestas de input() y de getpass() en orden."""

    def preparar(respuestas: list[str], claves: list[str], tty: bool = True) -> None:
        pendientes_r, pendientes_c = list(respuestas), list(claves)
        monkeypatch.setattr(crear_administrador, "_hay_tty", lambda: tty)
        monkeypatch.setattr(crear_administrador, "_leer", lambda _p: pendientes_r.pop(0))
        monkeypatch.setattr(crear_administrador, "_leer_clave", lambda _p: pendientes_c.pop(0))

    return preparar


def _usuarios(bd: Session) -> list[UsuarioAdmin]:
    bd.rollback()
    return list(bd.scalars(select(UsuarioAdmin).order_by(UsuarioAdmin.id_usuario)))


def _auditoria(bd: Session) -> list[tuple[int | None, str, str, str, str]]:
    bd.rollback()
    filas = bd.scalars(select(RegistroAuditoria).order_by(RegistroAuditoria.id_registro))
    return [(f.id_usuario, f.accion, f.entidad, f.id_entidad, f.resultado) for f in filas]


def _admin(bd: Session, correo: str, activo: bool = True) -> int:
    usuario = UsuarioAdmin(correo=correo, hash_contrasena=contrasenas.hashear(CLAVE), activo=activo)
    bd.add(usuario)
    bd.flush()
    bd.add(
        UsuarioRol(
            id_usuario=usuario.id_usuario,
            rol="administrador",
            asignado_por=usuario.id_usuario,
            asignado_en=reloj.ahora(),
        )
    )
    bd.commit()
    return usuario.id_usuario


def test_sin_tty_se_niega_y_no_crea_nada(
    limpia: Session, consola: Callable[..., None], capsys: pytest.CaptureFixture[str]
) -> None:
    consola(["admin@ejemplo.cl"], [CLAVE, CLAVE], tty=False)
    assert main([]) == 2
    assert "interactivo" in capsys.readouterr().err
    assert _usuarios(limpia) == []


def test_crea_el_primer_administrador_normalizando_el_correo(
    limpia: Session, consola: Callable[..., None], capsys: pytest.CaptureFixture[str]
) -> None:
    consola(["  Admin@Ejemplo.CL "], [CLAVE, CLAVE])
    assert main([]) == 0
    salida = capsys.readouterr()
    [usuario] = _usuarios(limpia)
    assert usuario.correo == "admin@ejemplo.cl"
    assert usuario.activo and not usuario.debe_cambiar_contrasena
    assert usuario.intentos_fallidos == 0
    assert contrasenas.verificar(usuario.hash_contrasena, CLAVE)
    [rol] = limpia.scalars(select(UsuarioRol)).all()
    assert (rol.rol, rol.asignado_por) == ("administrador", usuario.id_usuario)
    uid = usuario.id_usuario
    assert _auditoria(limpia) == [
        (None, "crear", "usuario_admin", str(uid), "exito"),
        (None, "asignar_rol", "usuario_rol", f"{uid}:administrador", "exito"),
    ]
    # Ni el correo ni la contrasena salen por la consola.
    for texto in (salida.out, salida.err):
        assert "admin@ejemplo.cl" not in texto.lower()
        assert CLAVE not in texto


def test_se_niega_si_ya_hay_un_administrador_activo(
    limpia: Session, consola: Callable[..., None], capsys: pytest.CaptureFixture[str]
) -> None:
    _admin(limpia, "existente@ejemplo.cl")
    consola(["otro@ejemplo.cl"], [CLAVE, CLAVE])
    assert main([]) == 1
    assert "Ya existe un administrador activo" in capsys.readouterr().err
    assert [u.correo for u in _usuarios(limpia)] == ["existente@ejemplo.cl"]
    assert _auditoria(limpia) == []


def test_con_solo_un_administrador_inactivo_si_crea_otro(
    limpia: Session, consola: Callable[..., None]
) -> None:
    _admin(limpia, "inactivo@ejemplo.cl", activo=False)
    consola(["nuevo@ejemplo.cl"], [CLAVE, CLAVE])
    assert main([]) == 0
    assert [u.correo for u in _usuarios(limpia)] == ["inactivo@ejemplo.cl", "nuevo@ejemplo.cl"]


def test_correo_repetido_se_rechaza_sin_crear(
    limpia: Session, consola: Callable[..., None], capsys: pytest.CaptureFixture[str]
) -> None:
    _admin(limpia, "repetido@ejemplo.cl", activo=False)
    consola(["REPETIDO@ejemplo.cl"], [CLAVE, CLAVE])
    assert main([]) == 1
    assert "Ya existe un usuario con ese correo." in capsys.readouterr().err
    assert len(_usuarios(limpia)) == 1


def test_contrasena_corta_o_distinta_se_vuelve_a_pedir_y_luego_aborta(
    limpia: Session, consola: Callable[..., None], capsys: pytest.CaptureFixture[str]
) -> None:
    consola(["admin@ejemplo.cl"], ["corta", CLAVE, "otra-distinta-xyz", CLAVE, "x" * 129])
    assert main([]) == 1
    error = capsys.readouterr().err
    assert "entre 12 y 128 caracteres" in error
    assert "no coinciden" in error
    assert "corta" not in error and CLAVE not in error
    assert _usuarios(limpia) == []


def test_correo_invalido_se_vuelve_a_pedir_y_luego_aborta_sin_pedir_contrasena(
    limpia: Session, consola: Callable[..., None], capsys: pytest.CaptureFixture[str]
) -> None:
    consola(["sin-arroba", "", "x" * 120 + "@ejemplo.cl"], [])
    assert main([]) == 1
    error = capsys.readouterr().err
    assert error.count(MENSAJE_CORREO) == 3
    assert "No se creó el administrador." in error
    assert "sin-arroba" not in error
    assert _usuarios(limpia) == []


def test_cancelar_con_ctrl_d_no_crea_nada(
    limpia: Session, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(crear_administrador, "_hay_tty", lambda: True)

    def eof(_p: str) -> str:
        raise EOFError

    monkeypatch.setattr(crear_administrador, "_leer", eof)
    assert main([]) == 1
    assert "Cancelado" in capsys.readouterr().err
    assert _usuarios(limpia) == []


def test_restablecer_reactiva_desbloquea_y_audita(
    limpia: Session, consola: Callable[..., None], capsys: pytest.CaptureFixture[str]
) -> None:
    uid = _admin(limpia, "olvido@ejemplo.cl", activo=False)
    limpia.execute(
        text(
            "UPDATE usuario_admin SET intentos_fallidos = 5, bloqueado_hasta = :b, "
            "debe_cambiar_contrasena = true WHERE id_usuario = :u"
        ),
        {"b": reloj.ahora() + timedelta(minutes=10), "u": uid},
    )
    limpia.commit()
    consola([" Olvido@Ejemplo.cl"], [CLAVE_NUEVA, CLAVE_NUEVA])
    assert main(["--restablecer"]) == 0
    salida = capsys.readouterr()
    [usuario] = _usuarios(limpia)
    assert usuario.activo
    assert (usuario.intentos_fallidos, usuario.bloqueado_hasta) == (0, None)
    assert usuario.debe_cambiar_contrasena is False
    assert contrasenas.verificar(usuario.hash_contrasena, CLAVE_NUEVA)
    assert not contrasenas.verificar(usuario.hash_contrasena, CLAVE)
    assert _auditoria(limpia) == [
        (None, "restablecer_contrasena", "usuario_admin", str(uid), "exito"),
        (None, "desbloquear", "usuario_admin", str(uid), "exito"),
        (None, "reactivar", "usuario_admin", str(uid), "exito"),
    ]
    assert CLAVE_NUEVA not in salida.out + salida.err
    assert "olvido@ejemplo.cl" not in (salida.out + salida.err).lower()


def test_restablecer_con_un_correo_que_no_es_de_administrador(
    limpia: Session, consola: Callable[..., None], capsys: pytest.CaptureFixture[str]
) -> None:
    limpia.add(UsuarioAdmin(correo="editor@ejemplo.cl", hash_contrasena="x", activo=True))
    limpia.commit()
    for correo in ("editor@ejemplo.cl", "nadie@ejemplo.cl"):
        consola([correo], [CLAVE_NUEVA, CLAVE_NUEVA])
        assert main(["--restablecer"]) == 1
        assert "No existe un administrador con ese correo." in capsys.readouterr().err
    assert _auditoria(limpia) == []


# ---------------------------------------------------------------------------
# Entradas no validas: se vuelven a pedir ANTES de consultar la base, sin filtrar valores
# ---------------------------------------------------------------------------
def _sin_fugas(salida: object, registro: str, *valores: str) -> None:
    """Ni traza ni los valores tecleados (ni el surrogate) en la consola ni en el registro."""
    textos = [getattr(salida, "out", ""), getattr(salida, "err", ""), registro]
    for texto in textos:
        assert "Traceback" not in texto
        assert SURROGATE not in texto
        for valor in valores:
            assert valor.lower() not in texto.lower()


def _sin_base(monkeypatch: pytest.MonkeyPatch) -> None:
    def prohibida() -> None:
        raise AssertionError("no debia abrir una sesion con la base")

    monkeypatch.setattr(crear_administrador, "fabrica_sesiones", prohibida)


@pytest.mark.parametrize("argumentos", [[], ["--restablecer"]])
def test_correos_invalidos_se_vuelven_a_pedir_sin_consultar_la_base(
    limpia: Session,
    consola: Callable[..., None],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    caplog: pytest.LogCaptureFixture,
    argumentos: list[str],
) -> None:
    """El error de la prueba manual: correo con surrogate, sin @ y con tilde."""
    _sin_base(monkeypatch)
    consola([CORREO_SURROGATE, "sin-arroba.cl", "jos\u00e9@ejemplo.cl"], [])
    with caplog.at_level("DEBUG"):
        assert main(argumentos) == 1
    salida = capsys.readouterr()
    assert salida.err.count(MENSAJE_CORREO) == 3
    assert ("No se cambió la contraseña." if argumentos else "No se creó el administrador.") in (
        salida.err
    )
    _sin_fugas(salida, caplog.text, "sin-arroba", "jos\u00e9", "ejemplo.cl")
    assert _usuarios(limpia) == []
    assert _auditoria(limpia) == []


def test_crear_tras_un_correo_con_surrogate_y_otro_con_tilde_usa_el_corregido(
    limpia: Session,
    consola: Callable[..., None],
    capsys: pytest.CaptureFixture[str],
    caplog: pytest.LogCaptureFixture,
) -> None:
    consola([CORREO_SURROGATE, "adm\u00edn@ejemplo.cl", " Admin@Ejemplo.cl"], [CLAVE, CLAVE])
    with caplog.at_level("DEBUG"):
        assert main([]) == 0
    salida = capsys.readouterr()
    assert salida.err.count(MENSAJE_CORREO) == 2
    [usuario] = _usuarios(limpia)
    assert usuario.correo == "admin@ejemplo.cl"
    _sin_fugas(salida, caplog.text, "admin@ejemplo.cl", "adm\u00edn", CLAVE)


def test_restablecer_tras_un_correo_con_surrogate_usa_el_corregido(
    limpia: Session, consola: Callable[..., None], capsys: pytest.CaptureFixture[str]
) -> None:
    uid = _admin(limpia, "olvido@ejemplo.cl")
    consola([f"olvido{SURROGATE}@ejemplo.cl", "olvido@ejemplo.cl"], [CLAVE_NUEVA, CLAVE_NUEVA])
    assert main(["--restablecer"]) == 0
    salida = capsys.readouterr()
    assert salida.err.count(MENSAJE_CORREO) == 1
    [usuario] = _usuarios(limpia)
    assert usuario.id_usuario == uid
    assert contrasenas.verificar(usuario.hash_contrasena, CLAVE_NUEVA)
    _sin_fugas(salida, "", "olvido@ejemplo.cl", CLAVE_NUEVA)


@pytest.mark.parametrize("argumentos", [[], ["--restablecer"]])
def test_contrasena_con_surrogate_se_vuelve_a_pedir(
    limpia: Session,
    consola: Callable[..., None],
    capsys: pytest.CaptureFixture[str],
    caplog: pytest.LogCaptureFixture,
    argumentos: list[str],
) -> None:
    if argumentos:
        _admin(limpia, "admin@ejemplo.cl")
    consola(["admin@ejemplo.cl"], [CLAVE_SURROGATE, CLAVE_NUEVA, CLAVE_NUEVA])
    with caplog.at_level("DEBUG"):
        assert main(argumentos) == 0
    salida = capsys.readouterr()
    assert salida.err.count(MENSAJE_CLAVE) == 1
    [usuario] = _usuarios(limpia)
    assert contrasenas.verificar(usuario.hash_contrasena, CLAVE_NUEVA)
    _sin_fugas(salida, caplog.text, "admin@ejemplo.cl", "-de-prueba", CLAVE_NUEVA)


@pytest.mark.parametrize("argumentos", [[], ["--restablecer"]])
def test_tres_contrasenas_con_surrogate_abortan_sin_cambiar_nada(
    limpia: Session,
    consola: Callable[..., None],
    capsys: pytest.CaptureFixture[str],
    caplog: pytest.LogCaptureFixture,
    argumentos: list[str],
) -> None:
    hash_antes = None
    if argumentos:
        _admin(limpia, "admin@ejemplo.cl")
        hash_antes = _usuarios(limpia)[0].hash_contrasena
    consola(["admin@ejemplo.cl"], [CLAVE_SURROGATE] * 3)
    with caplog.at_level("DEBUG"):
        assert main(argumentos) == 1
    salida = capsys.readouterr()
    assert salida.err.count(MENSAJE_CLAVE) == 3
    usuarios = _usuarios(limpia)
    if argumentos:
        assert [u.hash_contrasena for u in usuarios] == [hash_antes]
    else:
        assert usuarios == []
    assert _auditoria(limpia) == []
    _sin_fugas(salida, caplog.text, "admin@ejemplo.cl", "-de-prueba")


# ---------------------------------------------------------------------------
# Error inesperado: mensaje generico, codigo 3, sin traza ni datos; --depurar solo tipo y lugar
# ---------------------------------------------------------------------------
def _forzar_correo_a_la_base(monkeypatch: pytest.MonkeyPatch) -> None:
    """Reproduce el error original: sin la validacion, el surrogate llega a psycopg."""
    monkeypatch.setattr(crear_administrador, "correo_valido", lambda _c: True)
    monkeypatch.setattr(
        crear_administrador,
        "crear_primer_administrador",
        lambda bd, correo, _hash: existe_correo(bd, correo),
    )
    monkeypatch.setattr(
        crear_administrador,
        "buscar_administrador_por_correo",
        lambda bd, correo: existe_correo(bd, correo),
    )


@pytest.mark.parametrize("argumentos", [[], ["--restablecer"]])
def test_error_inesperado_de_la_base_sale_sin_traza_y_con_codigo_3(
    limpia: Session,
    consola: Callable[..., None],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    caplog: pytest.LogCaptureFixture,
    argumentos: list[str],
) -> None:
    _forzar_correo_a_la_base(monkeypatch)
    consola([CORREO_SURROGATE], [CLAVE, CLAVE])
    with caplog.at_level("DEBUG"):
        assert main(argumentos) == SALIDA_INESPERADA
    salida = capsys.readouterr()
    assert salida.err.strip() == MENSAJE_INESPERADO
    assert salida.out == ""
    assert "UnicodeEncodeError" not in salida.err  # el tipo solo con --depurar
    _sin_fugas(salida, caplog.text, "ejemplo.cl", CLAVE)
    assert _usuarios(limpia) == []
    assert _auditoria(limpia) == []


@pytest.mark.parametrize("argumentos", [["--depurar"], ["--restablecer", "--depurar"]])
def test_depurar_muestra_el_tipo_y_el_lugar_sin_el_texto_del_error(
    limpia: Session,
    consola: Callable[..., None],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    caplog: pytest.LogCaptureFixture,
    argumentos: list[str],
) -> None:
    _forzar_correo_a_la_base(monkeypatch)
    consola([CORREO_SURROGATE], [CLAVE, CLAVE])
    with caplog.at_level("DEBUG"):
        assert main(argumentos) == SALIDA_INESPERADA
    salida = capsys.readouterr()
    assert MENSAJE_INESPERADO in salida.err
    assert "UnicodeEncodeError" in salida.err
    assert "crear_administrador.py:" in salida.err  # archivo:linea de cada marco
    assert "surrogates not allowed" not in salida.err  # ni el texto de la excepcion
    assert "can't encode" not in salida.err
    _sin_fugas(salida, caplog.text, "ejemplo.cl", CLAVE)
    assert _usuarios(limpia) == []


def test_depurar_no_muestra_el_mensaje_aunque_traiga_el_correo_y_la_contrasena(
    limpia: Session,
    consola: Callable[..., None],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    def falla(_bd: Session, correo: str, _hash: str) -> None:
        try:
            raise ValueError(f"causa con {correo}")
        except ValueError as causa:
            raise RuntimeError(f"fallo con {correo} y {CLAVE}") from causa

    monkeypatch.setattr(crear_administrador, "crear_primer_administrador", falla)
    consola(["admin@ejemplo.cl"], [CLAVE, CLAVE])
    assert main([]) == SALIDA_INESPERADA
    sin_depurar = capsys.readouterr()
    assert "RuntimeError" not in sin_depurar.err
    _sin_fugas(sin_depurar, "", "admin@ejemplo.cl", CLAVE, "fallo con")

    consola(["admin@ejemplo.cl"], [CLAVE, CLAVE])
    assert main(["--depurar"]) == SALIDA_INESPERADA
    con_depurar = capsys.readouterr()
    assert "Error: builtins.RuntimeError" in con_depurar.err
    assert "Causado por: builtins.ValueError" in con_depurar.err
    assert " en falla" in con_depurar.err
    _sin_fugas(con_depurar, "", "admin@ejemplo.cl", CLAVE, "fallo con", "causa con")
    assert _usuarios(limpia) == []
