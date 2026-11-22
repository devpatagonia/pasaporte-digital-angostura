"""python -m app.crear_administrador: primer administrador y --restablecer (decision P8)."""

from collections.abc import Callable, Iterator
from datetime import timedelta

import pytest
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app import contrasenas, crear_administrador, reloj
from app.crear_administrador import main
from app.modelos import RegistroAuditoria, UsuarioAdmin, UsuarioRol
from pruebas.conftest import vaciar_administracion

CLAVE = "clave-del-primer-admin"
CLAVE_NUEVA = "clave-restablecida-2026"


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


def test_correo_invalido_no_pide_contrasena(
    limpia: Session, consola: Callable[..., None], capsys: pytest.CaptureFixture[str]
) -> None:
    consola(["sin-arroba"], [])
    assert main([]) == 1
    assert "correo válido" in capsys.readouterr().err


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
