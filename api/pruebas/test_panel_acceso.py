"""Ingreso al panel (servicio): bloqueo por intentos, CP-13 y auditoria de acceso."""

from typing import Any

import pytest
from argon2 import PasswordHasher
from sqlalchemy.orm import Session

from app import contrasenas
from app.intentos import DURACION_BLOQUEO
from app.panel import acceso
from app.panel.acceso import acceder, huella
from pruebas.panel_ayuda import CLAVE, RelojFalso, auditoria, crear_usuario, usuario


@pytest.fixture
def bd_limpia(administracion_vacia: Session, reloj_falso: RelojFalso) -> Session:
    return administracion_vacia


def test_ingreso_correcto_audita_exito_y_devuelve_la_huella(bd_limpia: Session) -> None:
    u = crear_usuario(bd_limpia, "persona@ejemplo.cl", ("editor",))
    resultado = acceder(bd_limpia, "  Persona@Ejemplo.CL ", CLAVE)
    assert resultado is not None
    assert resultado.id_usuario == u.id_usuario
    assert resultado.huella == huella(usuario(bd_limpia, u.id_usuario).hash_contrasena)
    assert auditoria(bd_limpia) == [(u.id_usuario, "acceder", str(u.id_usuario), "exito")]


def test_correo_inexistente_audita_fallo_sin_usuario_y_verifica_el_hash_ficticio(
    bd_limpia: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    llamadas: list[tuple[str, str]] = []
    original = contrasenas.verificar

    def espia(hash_: str, clave: str) -> bool:
        llamadas.append((hash_, clave))
        return original(hash_, clave)

    monkeypatch.setattr(contrasenas, "verificar", espia)
    assert acceder(bd_limpia, "nadie@ejemplo.cl", CLAVE) is None
    assert llamadas == [(contrasenas.hash_ficticio(), CLAVE)]
    assert auditoria(bd_limpia) == [(None, "acceder", "-", "fallo")]


@pytest.mark.parametrize("correo", ["", "sin-arroba", None, 42, "x" * 200 + "@ejemplo.cl"])
def test_correo_invalido_tambien_cuesta_un_hash_y_se_audita(
    bd_limpia: Session, monkeypatch: pytest.MonkeyPatch, correo: Any
) -> None:
    llamadas: list[str] = []
    monkeypatch.setattr(contrasenas, "verificar", lambda h, _c: llamadas.append(h) or False)
    assert acceder(bd_limpia, correo, CLAVE) is None
    assert llamadas == [contrasenas.hash_ficticio()]
    assert auditoria(bd_limpia) == [(None, "acceder", "-", "fallo")]


def test_cp13_cinco_fallos_bloquean_y_el_sexto_correcto_se_rechaza(
    bd_limpia: Session, reloj_falso: RelojFalso, monkeypatch: pytest.MonkeyPatch
) -> None:
    u = crear_usuario(bd_limpia, "cp13@ejemplo.cl", ("administrador",))
    for i in range(1, 6):
        assert acceder(bd_limpia, u.correo, f"incorrecta-{i:02d}-xxxx") is None
        fila = usuario(bd_limpia, u.id_usuario)
        assert fila.intentos_fallidos == i
        if i < 5:
            assert fila.bloqueado_hasta is None
    bloqueo = usuario(bd_limpia, u.id_usuario).bloqueado_hasta
    assert bloqueo == reloj_falso.actual + DURACION_BLOQUEO

    # 6.o intento, con la contrasena CORRECTA, un minuto despues: rechazado, sin verificar el hash
    # real y sin extender el plazo.
    reloj_falso.avanzar(minutes=1)
    hashes: list[str] = []
    original = contrasenas.verificar
    monkeypatch.setattr(contrasenas, "verificar", lambda h, c: hashes.append(h) or original(h, c))
    assert acceder(bd_limpia, u.correo, CLAVE) is None
    assert hashes == [contrasenas.hash_ficticio()]
    assert usuario(bd_limpia, u.id_usuario).bloqueado_hasta == bloqueo
    monkeypatch.setattr(contrasenas, "verificar", original)

    assert auditoria(bd_limpia) == [
        *[(u.id_usuario, "acceder", str(u.id_usuario), "fallo")] * 5,
        (u.id_usuario, "acceder", str(u.id_usuario), "bloqueado"),
    ]

    # Vencido el bloqueo, la contrasena correcta entra y el contador vuelve a 0.
    reloj_falso.avanzar(minutes=14, seconds=1)
    assert acceder(bd_limpia, u.correo, CLAVE) is not None
    fila = usuario(bd_limpia, u.id_usuario)
    assert (fila.intentos_fallidos, fila.bloqueado_hasta) == (0, None)
    assert auditoria(bd_limpia)[-1] == (u.id_usuario, "acceder", str(u.id_usuario), "exito")


def test_al_vencer_el_bloqueo_el_siguiente_fallo_cuenta_como_uno(
    bd_limpia: Session, reloj_falso: RelojFalso
) -> None:
    u = crear_usuario(bd_limpia, "vence@ejemplo.cl")
    for _ in range(5):
        acceder(bd_limpia, u.correo, "incorrecta-xxxxxx")
    reloj_falso.avanzar(minutes=15, seconds=1)
    assert acceder(bd_limpia, u.correo, "incorrecta-xxxxxx") is None
    fila = usuario(bd_limpia, u.id_usuario)
    assert (fila.intentos_fallidos, fila.bloqueado_hasta) == (1, None)


def test_un_ingreso_correcto_reinicia_el_contador(bd_limpia: Session) -> None:
    u = crear_usuario(bd_limpia, "reinicia@ejemplo.cl")
    for _ in range(4):
        acceder(bd_limpia, u.correo, "incorrecta-xxxxxx")
    assert acceder(bd_limpia, u.correo, CLAVE) is not None
    assert usuario(bd_limpia, u.id_usuario).intentos_fallidos == 0


def test_cuenta_desactivada_con_la_contrasena_correcta_se_rechaza(bd_limpia: Session) -> None:
    u = crear_usuario(bd_limpia, "inactiva@ejemplo.cl", ("administrador",), activo=False)
    assert acceder(bd_limpia, u.correo, CLAVE) is None
    assert acceder(bd_limpia, u.correo, "incorrecta-xxxxxx") is None
    assert auditoria(bd_limpia) == [
        (u.id_usuario, "acceder", str(u.id_usuario), "rechazado"),
        (u.id_usuario, "acceder", str(u.id_usuario), "fallo"),
    ]


def test_rehash_en_el_ingreso_correcto_si_cambiaron_los_parametros(bd_limpia: Session) -> None:
    viejo = PasswordHasher(time_cost=1, memory_cost=8, parallelism=1).hash(CLAVE)
    u = crear_usuario(bd_limpia, "rehash@ejemplo.cl", hash_contrasena=viejo)
    resultado = acceder(bd_limpia, u.correo, CLAVE)
    nuevo = usuario(bd_limpia, u.id_usuario).hash_contrasena
    assert nuevo != viejo
    assert not contrasenas.necesita_rehash(nuevo)
    assert contrasenas.verificar(nuevo, CLAVE)
    assert resultado is not None and resultado.huella == huella(nuevo)


def test_si_falla_la_auditoria_no_cambia_el_contador(
    bd_limpia: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    u = crear_usuario(bd_limpia, "atomico@ejemplo.cl")

    def falla(*_a: object, **_k: object) -> None:
        raise RuntimeError("auditoria caida")

    monkeypatch.setattr(acceso.auditoria, "registrar", falla)
    with pytest.raises(RuntimeError):
        acceder(bd_limpia, u.correo, "incorrecta-xxxxxx")
    assert usuario(bd_limpia, u.id_usuario).intentos_fallidos == 0


def test_nada_tecleado_queda_en_la_auditoria(bd_limpia: Session) -> None:
    crear_usuario(bd_limpia, "real@ejemplo.cl")
    acceder(bd_limpia, "tecleado.inexistente@ejemplo.cl", "clave-tecleada-secreta")
    acceder(bd_limpia, "real@ejemplo.cl", "clave-tecleada-secreta")
    texto = repr(auditoria(bd_limpia))
    assert "tecleado" not in texto and "real@ejemplo.cl" not in texto
