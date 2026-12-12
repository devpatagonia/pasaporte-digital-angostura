"""Panel: caracteres no codificables o fuera de lo permitido nunca dan 500 ni filtran valores.

Un formulario urlencoded no puede traer surrogates (Starlette decodifica con errors='replace'),
pero si NUL (%00) o tildes. Un formulario multipart decodifica sus campos con el charset de la
cabecera Content-Type: con charset=unicode_escape, el texto «\\udcc3» llega como el surrogate
'\\udcc3' (como un byte invalido tecleado en la consola). Ninguno debe llegar a Argon2, a la base
ni al registro.
"""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modelos import UsuarioAdmin
from pruebas.panel_ayuda import CLAVE, auditoria, crear_usuario, ingresar, usuario

LOGIN = "/admin/login"
GENERICO = "Correo o contraseña incorrectos."
# Texto que unicode_escape convierte en un surrogate (no codificable en UTF-8).
SURROGATE = "\\udcc3"


def _multipart(campos: dict[str, str]) -> tuple[bytes, dict[str, str]]:
    """Cuerpo multipart en ASCII cuyo charset (unicode_escape) produce surrogates al leerlo."""
    limite = "limite-de-prueba"
    partes = [
        f'--{limite}\r\nContent-Disposition: form-data; name="{nombre}"\r\n\r\n{valor}\r\n'
        for nombre, valor in campos.items()
    ]
    cuerpo = ("".join(partes) + f"--{limite}--\r\n").encode("ascii")
    tipo = f"multipart/form-data; boundary={limite}; charset=unicode_escape"
    return cuerpo, {"content-type": tipo}


def _enviar(cliente: TestClient, ruta: str, campos: dict[str, str]):
    cuerpo, cabeceras = _multipart(campos)
    return cliente.post(ruta, content=cuerpo, headers=cabeceras)


def _total_usuarios(bd: Session) -> int:
    bd.rollback()
    return bd.scalar(select(func.count()).select_from(UsuarioAdmin)) or 0


@pytest.fixture
def admin(panel: TestClient, administracion_vacia: Session):  # -> UsuarioPrueba
    u = crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    ingresar(panel, u.correo)
    return u


def _sin_errores_internos(caplog: pytest.LogCaptureFixture) -> None:
    assert "Error no controlado" not in caplog.text
    assert "Error al guardar" not in caplog.text
    assert "Traceback" not in caplog.text


# ---------------------------------------------------------------------------
# Ingreso: siempre el mensaje generico
# ---------------------------------------------------------------------------
def test_ingreso_con_correo_no_valido_da_el_mensaje_generico(
    panel: TestClient, administracion_vacia: Session, caplog: pytest.LogCaptureFixture
) -> None:
    crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    with caplog.at_level("DEBUG"):
        respuestas = [
            panel.post(LOGIN, data={"correo": "admin\x00@ejemplo.cl", "contrasena": CLAVE}),
            panel.post(LOGIN, data={"correo": "ádmin@ejemplo.cl", "contrasena": CLAVE}),
            _enviar(panel, LOGIN, {"correo": f"admin{SURROGATE}@ejemplo.cl", "contrasena": CLAVE}),
        ]
    for r in respuestas:
        assert r.status_code == 400, r.text
        assert GENERICO in r.text
        assert "ejemplo.cl" not in r.text  # lo tecleado no se devuelve
    _sin_errores_internos(caplog)
    # Se auditan como fallo sin cuenta (el correo no se busca en la base).
    assert auditoria(administracion_vacia) == [(None, "acceder", "-", "fallo")] * 3


def test_ingreso_con_contrasena_no_codificable_da_el_mensaje_generico(
    panel: TestClient, administracion_vacia: Session, caplog: pytest.LogCaptureFixture
) -> None:
    u = crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    clave = f"clave-{SURROGATE}-mala-xx"
    with caplog.at_level("DEBUG"):
        r = _enviar(panel, LOGIN, {"correo": u.correo, "contrasena": clave})
        r_nul = panel.post(LOGIN, data={"correo": u.correo, "contrasena": "clave\x00-mala-xxxxx"})
    for respuesta in (r, r_nul):
        assert respuesta.status_code == 400, respuesta.text
        assert GENERICO in respuesta.text
    _sin_errores_internos(caplog)
    assert "clave-" not in caplog.text and "-mala-" not in r.text + r_nul.text
    fallo = (u.id_usuario, "acceder", str(u.id_usuario), "fallo")
    assert auditoria(administracion_vacia) == [fallo, fallo]
    assert usuario(administracion_vacia, u.id_usuario).intentos_fallidos == 2


# ---------------------------------------------------------------------------
# Cambiar mi contrasena
# ---------------------------------------------------------------------------
def test_cambiar_mi_contrasena_con_caracteres_no_codificables(
    panel: TestClient, administracion_vacia: Session, caplog: pytest.LogCaptureFixture
) -> None:
    u = crear_usuario(administracion_vacia, "sinrol@ejemplo.cl")
    ingresar(panel, u.correo)
    hash_antes = usuario(administracion_vacia, u.id_usuario).hash_contrasena
    nueva = f"nueva-{SURROGATE}-clave-segura"
    with caplog.at_level("DEBUG"):
        r = _enviar(
            panel,
            "/admin/mi-contrasena",
            {"actual": CLAVE, "nueva": nueva, "confirmacion": nueva},
        )
        assert r.status_code == 422, r.text
        assert "La contraseña contiene caracteres no válidos. Escríbala de nuevo." in r.text
        r = _enviar(
            panel,
            "/admin/mi-contrasena",
            {
                "actual": f"actual-{SURROGATE}-xx",
                "nueva": "nueva-clave-segura",
                "confirmacion": "nueva-clave-segura",
            },
        )
        assert r.status_code == 400, r.text
        assert "La contraseña actual no es correcta." in r.text
    _sin_errores_internos(caplog)
    assert usuario(administracion_vacia, u.id_usuario).hash_contrasena == hash_antes
    assert [f[3] for f in auditoria(administracion_vacia, "cambiar_contrasena")] == ["fallo"]


# ---------------------------------------------------------------------------
# Crear y editar usuarios
# ---------------------------------------------------------------------------
CORREOS_INVALIDOS = ["nu\x00evo@ejemplo.cl", "josé@ejemplo.cl", "ñandú@ejemplo.cl"]


def test_crear_usuario_con_correo_no_valido_no_crea_ni_da_500(
    panel: TestClient, administracion_vacia: Session, admin, caplog: pytest.LogCaptureFixture
) -> None:
    antes = _total_usuarios(administracion_vacia)
    with caplog.at_level("DEBUG"):
        respuestas = [
            panel.post("/admin/usuarios/create", data={"correo": c}) for c in CORREOS_INVALIDOS
        ]
        respuestas.append(
            _enviar(panel, "/admin/usuarios/create", {"correo": f"nuevo{SURROGATE}@ejemplo.cl"})
        )
    for r in respuestas:
        assert r.status_code == 400, r.text
        assert "Ingrese un correo válido" in r.text
    _sin_errores_internos(caplog)
    assert _total_usuarios(administracion_vacia) == antes
    assert [f[1] for f in auditoria(administracion_vacia)] == ["acceder"]


def test_editar_usuario_con_correo_no_valido_no_cambia_ni_da_500(
    panel: TestClient, administracion_vacia: Session, admin, caplog: pytest.LogCaptureFixture
) -> None:
    otro = crear_usuario(administracion_vacia, "otro@ejemplo.cl", ("editor",))
    ruta = f"/admin/usuarios/edit/{otro.id_usuario}"
    with caplog.at_level("DEBUG"):
        respuestas = [
            panel.post(ruta, data={"correo": c, "roles": ["editor"], "save": "Save"})
            for c in CORREOS_INVALIDOS
        ]
        respuestas.append(
            _enviar(panel, ruta, {"correo": f"otro{SURROGATE}@ejemplo.cl", "roles": "editor"})
        )
    for r in respuestas:
        assert r.status_code == 400, r.text
        assert "Ingrese un correo válido" in r.text
    _sin_errores_internos(caplog)
    assert usuario(administracion_vacia, otro.id_usuario).correo == "otro@ejemplo.cl"
    assert [f[1] for f in auditoria(administracion_vacia)] == ["acceder"]


# ---------------------------------------------------------------------------
# Identificador en la ruta (acciones y restablecer por el administrador)
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("pk", ["%C2%B2", "%D9%A1", "9" * 30])
def test_identificador_no_valido_en_la_ruta_da_404(
    panel: TestClient, admin, pk: str, caplog: pytest.LogCaptureFixture
) -> None:
    """«²» y «١» pasan str.isdigit() pero no son un id; un numero enorme no cabe en la base."""
    with caplog.at_level("DEBUG"):
        for accion in ("desactivar", "reactivar", "desbloquear", "restablecer"):
            assert panel.post(f"/admin/usuarios/{accion}/{pk}").status_code == 404, accion
        for vista in ("details", "edit"):
            assert panel.get(f"/admin/usuarios/{vista}/{pk}").status_code == 404, vista
        assert panel.get(f"/admin/auditoria/details/{pk}").status_code == 404
    _sin_errores_internos(caplog)
