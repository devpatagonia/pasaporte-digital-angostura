"""Gestion de usuarios en el panel (CU-17): crear con temporal, cambio obligatorio, editar roles,
desactivar, reactivar, desbloquear, restablecer, cambiar mi contrasena, propia cuenta (nunca
quitarse el rol de administrador ni desactivarse) y auditoria en la misma transaccion."""

import re
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app import auditoria as modulo_auditoria
from app import contrasenas, reloj, servicio_usuarios
from app.bd import fabrica_sesiones
from app.panel.sesiones import NOMBRE_COOKIE
from pruebas.conftest import ORIGEN_PANEL
from pruebas.panel_ayuda import (
    CLAVE,
    auditoria,
    crear_usuario,
    ingresar,
    roles,
    usuario,
)

PATRON_TEMPORAL = re.compile(r"<code>([A-Za-z0-9]{4}(?:-[A-Za-z0-9]{4}){3})</code>")


def _temporal(html: str) -> str:
    encontrada = PATRON_TEMPORAL.search(html)
    assert encontrada, html
    return encontrada.group(1)


@pytest.fixture
def admin(panel: TestClient, administracion_vacia: Session):  # -> UsuarioPrueba
    u = crear_usuario(administracion_vacia, "admin@ejemplo.cl", ("administrador",))
    ingresar(panel, u.correo)
    return u


def _nuevo_cliente() -> TestClient:
    from app.principal import app

    return TestClient(
        app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
    )


# ---------------------------------------------------------------------------
# Crear con contrasena temporal y cambio obligatorio
# ---------------------------------------------------------------------------
def test_crear_usuario_muestra_la_temporal_una_vez_y_audita(
    panel: TestClient, administracion_vacia: Session, admin, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level("DEBUG"):
        respuesta = panel.post(
            "/admin/usuarios/create",
            data={"correo": "  Nueva.Persona@Ejemplo.CL ", "roles": ["editor", "publicador"]},
        )
    assert respuesta.status_code == 200
    assert respuesta.headers["cache-control"] == "no-store"
    temporal = _temporal(respuesta.text)
    contrasenas.validar_politica(temporal)
    assert temporal not in caplog.text
    nuevo = max(
        (f for f in auditoria(administracion_vacia) if f[1] == "crear"), key=lambda f: int(f[2])
    )
    id_nuevo = int(nuevo[2])
    fila = usuario(administracion_vacia, id_nuevo)
    assert fila.correo == "nueva.persona@ejemplo.cl"
    assert fila.debe_cambiar_contrasena and fila.activo
    assert contrasenas.verificar(fila.hash_contrasena, temporal)
    assert temporal not in fila.hash_contrasena
    assert roles(administracion_vacia, id_nuevo) == {"editor", "publicador"}
    assert auditoria(administracion_vacia)[1:] == [
        (admin.id_usuario, "crear", str(id_nuevo), "exito"),
        (admin.id_usuario, "asignar_rol", f"{id_nuevo}:editor", "exito"),
        (admin.id_usuario, "asignar_rol", f"{id_nuevo}:publicador", "exito"),
    ]
    assert temporal not in repr(auditoria(administracion_vacia))
    # Ver el usuario despues no vuelve a mostrar la temporal.
    detalle = panel.get(f"/admin/usuarios/details/{id_nuevo}")
    assert detalle.status_code == 200 and temporal not in detalle.text


def test_correo_repetido_o_invalido_se_rechaza_en_espanol(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    r = panel.post("/admin/usuarios/create", data={"correo": "ADMIN@ejemplo.cl"})
    assert r.status_code == 400 and "Ya existe un usuario con ese correo." in r.text
    r = panel.post("/admin/usuarios/create", data={"correo": "sin-arroba"})
    assert r.status_code == 400 and "Ingrese un correo válido" in r.text
    r = panel.post("/admin/usuarios/create", data={"correo": "x@ejemplo.cl", "roles": ["dios"]})
    assert r.status_code == 400 and "Elija roles de la lista." in r.text
    assert "dios" not in r.text.replace("value=", "")  # el valor recibido no se repite
    assert [f[1] for f in auditoria(administracion_vacia)] == ["acceder"]


def test_carrera_del_correo_unico_se_traduce_sin_sql(
    panel: TestClient,
    administracion_vacia: Session,
    admin,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """La comprobacion previa no ve el duplicado (otra peticion lo inserto entre medio): la
    restriccion unica lo detiene y el mensaje sale en espanol, sin SQL ni el correo."""
    monkeypatch.setattr(servicio_usuarios, "existe_correo", lambda _bd, _c: False)
    with caplog.at_level("DEBUG"):
        r = panel.post("/admin/usuarios/create", data={"correo": "admin@ejemplo.cl"})
    assert r.status_code == 400
    assert "Ya existe un usuario con ese correo." in r.text
    for texto in (r.text, caplog.text):
        assert "INSERT" not in texto and "DETAIL" not in texto and "Key (" not in texto
    assert "admin@ejemplo.cl" not in caplog.text
    assert [f[1] for f in auditoria(administracion_vacia)] == ["acceder"]


def test_con_temporal_solo_puede_cambiar_su_contrasena(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    r = panel.post(
        "/admin/usuarios/create", data={"correo": "temp@ejemplo.cl", "roles": "administrador"}
    )
    temporal = _temporal(r.text)
    otro = _nuevo_cliente()
    ingresar(otro, "temp@ejemplo.cl", temporal)
    for ruta in ("/admin/", "/admin/usuarios/list", "/admin/roles", "/admin/auditoria/list"):
        r = otro.get(ruta)
        assert r.status_code == 303 and r.headers["location"].endswith("/admin/mi-contrasena")
    r = otro.post("/admin/usuarios/create", data={"correo": "x@ejemplo.cl"})
    assert r.status_code == 303
    pagina = otro.get("/admin/mi-contrasena")
    assert pagina.status_code == 200 and "contraseña temporal" in pagina.text
    assert "Usuarios</a>" not in pagina.text  # el menu solo ofrece cambiar la contrasena

    r = otro.post(
        "/admin/mi-contrasena",
        data={
            "actual": temporal,
            "nueva": "mi-clave-definitiva",
            "confirmacion": "mi-clave-definitiva",
        },
    )
    assert r.status_code == 200 and "su contraseña se cambió" in r.text
    assert otro.get("/admin/usuarios/list").status_code == 200
    otro.close()


# ---------------------------------------------------------------------------
# Cambiar mi contrasena
# ---------------------------------------------------------------------------
def test_cambiar_mi_contrasena_valida_audita_rota_y_cierra_otras_sesiones(
    panel: TestClient, administracion_vacia: Session
) -> None:
    u = crear_usuario(administracion_vacia, "sinrol@ejemplo.cl")  # sin ningun rol
    otra = _nuevo_cliente()
    valor_otra = ingresar(otra, u.correo)
    valor = ingresar(panel, u.correo)

    def enviar(actual: str, nueva: str, confirmacion: str | None = None):
        return panel.post(
            "/admin/mi-contrasena",
            data={"actual": actual, "nueva": nueva, "confirmacion": confirmacion or nueva},
        )

    r = enviar("incorrecta-xxxx", "nueva-clave-segura")
    assert r.status_code == 400 and "La contraseña actual no es correcta." in r.text
    r = enviar(CLAVE, "corta")
    assert r.status_code == 422 and "entre 12 y 128 caracteres" in r.text
    r = enviar(CLAVE, "x" * 129)
    assert r.status_code == 422
    r = enviar(CLAVE, "nueva-clave-segura", "otra-confirmacion")
    assert r.status_code == 422 and "no coincide" in r.text
    r = enviar(CLAVE, CLAVE)
    assert r.status_code == 422 and "distinta de la actual" in r.text

    r = enviar(CLAVE, "nueva-clave-segura")
    assert r.status_code == 200
    nuevo_valor = panel.cookies.get(NOMBRE_COOKIE)
    assert nuevo_valor and nuevo_valor != valor  # sid rotado
    assert contrasenas.verificar(
        usuario(administracion_vacia, u.id_usuario).hash_contrasena, "nueva-clave-segura"
    )
    assert panel.get("/admin/").status_code == 200
    # La otra sesion del mismo usuario quedo cerrada; y la cookie anterior de esta, tambien.
    assert otra.get("/admin/").status_code == 302
    otra.cookies.set(NOMBRE_COOKIE, valor, domain="pasaporte.prueba")
    assert otra.get("/admin/").status_code == 302
    del valor_otra
    otra.close()
    assert [f[1:] for f in auditoria(administracion_vacia, "cambiar_contrasena")] == [
        ("cambiar_contrasena", str(u.id_usuario), "fallo"),
        ("cambiar_contrasena", str(u.id_usuario), "exito"),
    ]


# ---------------------------------------------------------------------------
# Editar, desactivar, reactivar, desbloquear y restablecer
# ---------------------------------------------------------------------------
def test_editar_correo_y_roles_audita_cada_cambio(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    otro = crear_usuario(administracion_vacia, "otro@ejemplo.cl", ("editor",))
    formulario = panel.get(f"/admin/usuarios/edit/{otro.id_usuario}")
    assert formulario.status_code == 200 and 'value="otro@ejemplo.cl"' in formulario.text
    r = panel.post(
        f"/admin/usuarios/edit/{otro.id_usuario}",
        data={"correo": "Cambiado@Ejemplo.cl", "roles": ["encargado"], "save": "Save"},
    )
    assert r.status_code == 302, r.text
    assert usuario(administracion_vacia, otro.id_usuario).correo == "cambiado@ejemplo.cl"
    assert roles(administracion_vacia, otro.id_usuario) == {"encargado"}
    assert auditoria(administracion_vacia)[1:] == [
        (admin.id_usuario, "editar", str(otro.id_usuario), "exito"),
        (admin.id_usuario, "asignar_rol", f"{otro.id_usuario}:encargado", "exito"),
        (admin.id_usuario, "quitar_rol", f"{otro.id_usuario}:editor", "exito"),
    ]


PATRON_CASILLA = re.compile(
    r'<input id="rol-(\w+)" name="roles" type="checkbox" value="\w+"( checked)?>'
)
PATRON_CORREO = re.compile(r'<input id="correo" name="correo" type="email" [^>]*value="([^"]*)"')


def _marcados(html: str) -> set[str]:
    casillas = PATRON_CASILLA.findall(html)
    assert len(casillas) == 4, html  # las cuatro casillas de rol siempre estan
    return {rol for rol, marcada in casillas if marcada}


def _correo_mostrado(html: str) -> str:
    encontrado = PATRON_CORREO.search(html)
    assert encontrado, html
    return encontrado.group(1)


def _editar(panel: TestClient, id_usuario: int, correo: str, elegidos: list[str]):
    return panel.post(
        f"/admin/usuarios/edit/{id_usuario}",
        data={"correo": correo, "roles": elegidos, "save": "Save"},
    )


@pytest.mark.parametrize("intento", [[], ["editor"], ["editor", "publicador"]])
def test_rechazo_por_quitarse_el_rol_muestra_los_roles_y_el_correo_reales(
    panel: TestClient, administracion_vacia: Session, admin, intento: list[str]
) -> None:
    """Captura 19: tras el rechazo el formulario mostraba lo marcado en el intento (nada)."""
    servicio_usuarios.editar_usuario(
        administracion_vacia,
        admin.id_usuario,
        admin.id_usuario,
        admin.correo,
        ["administrador", "encargado"],
    )
    r = _editar(panel, admin.id_usuario, "cambiado@ejemplo.cl", intento)
    assert r.status_code == 400 and MENSAJE_PROPIO_ROL in r.text
    assert _marcados(r.text) == {"administrador", "encargado"}
    assert _correo_mostrado(r.text) == admin.correo
    assert "cambiado@ejemplo.cl" not in r.text
    assert "No se guardó ningún cambio." in r.text
    assert roles(administracion_vacia, admin.id_usuario) == {"administrador", "encargado"}


def test_correo_con_formato_invalido_muestra_lo_escrito_y_los_roles_reales(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    otro = crear_usuario(administracion_vacia, "otro@ejemplo.cl", ("editor",))
    r = _editar(panel, otro.id_usuario, "  Sin-Arroba ", ["publicador"])
    assert r.status_code == 400 and "Ingrese un correo válido" in r.text
    # Lo escrito (normalizado) se deja para corregirlo, marcado como invalido.
    assert _correo_mostrado(r.text) == "sin-arroba"
    assert 'aria-invalid="true"' in r.text
    assert _marcados(r.text) == {"editor"}
    assert "corrija el correo" in r.text
    # Lo escrito se escapa: no puede inyectar marcado en la pagina.
    r = _editar(panel, otro.id_usuario, '"><b>x', ["publicador"])
    assert r.status_code == 400 and "<b>x" not in r.text
    assert _correo_mostrado(r.text) == "&#34;&gt;&lt;b&gt;x"
    assert usuario(administracion_vacia, otro.id_usuario).correo == "otro@ejemplo.cl"
    assert roles(administracion_vacia, otro.id_usuario) == {"editor"}
    assert [f[1] for f in auditoria(administracion_vacia)] == ["acceder"]


def test_rol_invalido_o_correo_repetido_muestran_el_correo_y_los_roles_reales(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    otro = crear_usuario(administracion_vacia, "otro@ejemplo.cl", ("editor", "encargado"))
    # Rol fuera de la lista (formulario armado a mano).
    r = _editar(panel, otro.id_usuario, "nuevo@ejemplo.cl", ["dios", "publicador"])
    assert r.status_code == 400 and "Elija roles de la lista." in r.text
    assert _marcados(r.text) == {"editor", "encargado"}
    assert _correo_mostrado(r.text) == "otro@ejemplo.cl"
    # Correo de otra cuenta (regla del servicio, 409 dentro de la transaccion).
    r = _editar(panel, otro.id_usuario, admin.correo, ["publicador"])
    assert r.status_code == 400 and "Ya existe un usuario con ese correo." in r.text
    assert _marcados(r.text) == {"editor", "encargado"}
    assert _correo_mostrado(r.text) == "otro@ejemplo.cl"
    assert usuario(administracion_vacia, otro.id_usuario).correo == "otro@ejemplo.cl"
    assert roles(administracion_vacia, otro.id_usuario) == {"editor", "encargado"}


def test_formulario_de_edicion_y_de_creacion_sin_rechazo(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    otro = crear_usuario(administracion_vacia, "otro@ejemplo.cl", ("editor", "encargado"))
    r = panel.get(f"/admin/usuarios/edit/{otro.id_usuario}")
    assert r.status_code == 200 and "No se guardó" not in r.text
    assert _marcados(r.text) == {"editor", "encargado"}
    assert _correo_mostrado(r.text) == "otro@ejemplo.cl"
    # Crear con error conserva lo elegido en el intento (no hay roles reales que mostrar).
    r = panel.post("/admin/usuarios/create", data={"correo": "sin-arroba", "roles": ["publicador"]})
    assert r.status_code == 400
    assert _marcados(r.text) == {"publicador"}
    assert _correo_mostrado(r.text) == "sin-arroba"


def test_desactivar_cierra_sesiones_reactivar_y_nunca_se_borra(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    otro = crear_usuario(administracion_vacia, "otro@ejemplo.cl", ("editor",))
    cliente_otro = _nuevo_cliente()
    ingresar(cliente_otro, otro.correo)
    r = panel.post(f"/admin/usuarios/desactivar/{otro.id_usuario}")
    assert r.status_code == 303
    assert usuario(administracion_vacia, otro.id_usuario).activo is False
    assert cliente_otro.get("/admin/").status_code == 302
    r = panel.post(f"/admin/usuarios/desactivar/{otro.id_usuario}")
    assert r.status_code == 409 and "ya está desactivado" in r.text
    r = panel.post(f"/admin/usuarios/reactivar/{otro.id_usuario}")
    assert r.status_code == 303 and usuario(administracion_vacia, otro.id_usuario).activo
    cliente_otro.close()
    # Ingreso del administrador, ingreso del otro, desactivar y reactivar.
    assert [f[1] for f in auditoria(administracion_vacia)][2:] == ["desactivar", "reactivar"]
    # No hay ninguna ruta para borrar usuarios.
    assert panel.delete(f"/admin/usuarios/delete?pks={otro.id_usuario}").status_code == 404
    assert usuario(administracion_vacia, otro.id_usuario) is not None


def test_desbloquear_borra_el_bloqueo_y_el_contador(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    otro = crear_usuario(administracion_vacia, "bloqueado@ejemplo.cl")
    fila = usuario(administracion_vacia, otro.id_usuario)
    fila.intentos_fallidos = 5
    fila.bloqueado_hasta = reloj.ahora() + timedelta(minutes=10)
    administracion_vacia.commit()
    r = panel.post(f"/admin/usuarios/desbloquear/{otro.id_usuario}")
    assert r.status_code == 303
    fila = usuario(administracion_vacia, otro.id_usuario)
    assert (fila.intentos_fallidos, fila.bloqueado_hasta) == (0, None)
    assert auditoria(administracion_vacia)[-1] == (
        admin.id_usuario,
        "desbloquear",
        str(otro.id_usuario),
        "exito",
    )


def _poner_bloqueo(
    bd: Session, id_usuario: int, intentos: int, bloqueado_hasta: datetime | None
) -> None:
    fila = usuario(bd, id_usuario)
    fila.intentos_fallidos = intentos
    fila.bloqueado_hasta = bloqueado_hasta
    bd.commit()


@pytest.mark.parametrize(
    ("intentos", "minutos_bloqueo", "ofrece", "texto_bloqueo"),
    [
        (0, None, False, "No</dd>"),  # cuenta normal: no hay nada que desbloquear
        (2, None, True, "No</dd>"),  # fallos seguidos sin llegar al bloqueo
        (5, 10, True, "Bloqueado hasta"),  # bloqueo vigente
        (0, 10, True, "Bloqueado hasta"),  # bloqueo vigente aunque el contador este en 0
        (5, -1, True, "No (el bloqueo ya venció)</dd>"),  # vencido: quedan los 5 fallos
        (0, -1, False, "No (el bloqueo ya venció)</dd>"),  # vencido y sin fallos
    ],
)
def test_la_ficha_ofrece_desbloquear_solo_con_bloqueo_vigente_o_fallos(
    panel: TestClient,
    administracion_vacia: Session,
    admin,
    intentos: int,
    minutos_bloqueo: int | None,
    ofrece: bool,
    texto_bloqueo: str,
) -> None:
    otro = crear_usuario(administracion_vacia, "otro@ejemplo.cl", ("editor",))
    hasta = None if minutos_bloqueo is None else reloj.ahora() + timedelta(minutes=minutos_bloqueo)
    _poner_bloqueo(administracion_vacia, otro.id_usuario, intentos, hasta)
    ficha = panel.get(f"/admin/usuarios/details/{otro.id_usuario}")
    assert ficha.status_code == 200
    accion = f"/admin/usuarios/desbloquear/{otro.id_usuario}"
    assert (accion in ficha.text) is ofrece
    assert (">Desbloquear</button>" in ficha.text) is ofrece
    assert f"<dt>Bloqueo</dt><dd>{texto_bloqueo}" in ficha.text
    # Las demas acciones siguen ahi.
    assert f"/admin/usuarios/restablecer/{otro.id_usuario}" in ficha.text
    # La lista solo dice «Bloqueado hasta» con el bloqueo vigente.
    lista = panel.get("/admin/usuarios/list")
    assert ("Bloqueado hasta" in lista.text) is (texto_bloqueo == "Bloqueado hasta")


def test_la_ficha_propia_sin_bloqueo_tampoco_ofrece_desbloquear(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    ficha = panel.get(f"/admin/usuarios/details/{admin.id_usuario}")
    assert ficha.status_code == 200
    assert f"/admin/usuarios/desbloquear/{admin.id_usuario}" not in ficha.text


def test_desbloquear_por_post_directo_sin_bloqueo_sigue_siendo_seguro(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    """Sin el boton, el POST a mano se comporta igual que antes: deja la cuenta sin bloqueo ni
    fallos, no toca nada mas y lo audita. No da error ni abre ninguna sesion."""
    otro = crear_usuario(administracion_vacia, "otro@ejemplo.cl", ("editor",))
    antes = usuario(administracion_vacia, otro.id_usuario)
    hash_antes, activo_antes, debe_antes = (
        antes.hash_contrasena,
        antes.activo,
        antes.debe_cambiar_contrasena,
    )
    r = panel.post(f"/admin/usuarios/desbloquear/{otro.id_usuario}")
    assert r.status_code == 303
    assert r.headers["location"].endswith(f"/admin/usuarios/details/{otro.id_usuario}")
    fila = usuario(administracion_vacia, otro.id_usuario)
    assert (fila.intentos_fallidos, fila.bloqueado_hasta) == (0, None)
    assert (fila.hash_contrasena, fila.activo, fila.debe_cambiar_contrasena) == (
        hash_antes,
        activo_antes,
        debe_antes,
    )
    assert roles(administracion_vacia, otro.id_usuario) == {"editor"}
    assert auditoria(administracion_vacia)[1:] == [
        (admin.id_usuario, "desbloquear", str(otro.id_usuario), "exito"),
    ]
    # Sigue sin poder hacerlo quien no es administrador.
    editor = _nuevo_cliente()
    ingresar(editor, otro.correo)
    assert editor.post(f"/admin/usuarios/desbloquear/{otro.id_usuario}").status_code == 403
    editor.close()


def test_restablecer_da_temporal_y_cierra_todas_las_sesiones_del_usuario(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    otro = crear_usuario(administracion_vacia, "olvido@ejemplo.cl", ("editor",))
    sesiones = [_nuevo_cliente(), _nuevo_cliente()]
    for c in sesiones:
        ingresar(c, otro.correo)
    r = panel.post(f"/admin/usuarios/restablecer/{otro.id_usuario}")
    assert r.status_code == 200 and r.headers["cache-control"] == "no-store"
    temporal = _temporal(r.text)
    for c in sesiones:
        assert c.get("/admin/").status_code == 302
        c.close()
    fila = usuario(administracion_vacia, otro.id_usuario)
    assert fila.debe_cambiar_contrasena
    assert contrasenas.verificar(fila.hash_contrasena, temporal)
    assert not contrasenas.verificar(fila.hash_contrasena, CLAVE)
    assert auditoria(administracion_vacia)[-1] == (
        admin.id_usuario,
        "restablecer_contrasena",
        str(otro.id_usuario),
        "exito",
    )
    # A si mismo no: para eso esta «Cambiar mi contrasena».
    r = panel.post(f"/admin/usuarios/restablecer/{admin.id_usuario}")
    assert r.status_code == 409 and "Cambiar mi contraseña" in r.text


def test_acciones_sobre_un_usuario_inexistente(panel: TestClient, admin) -> None:
    assert panel.post("/admin/usuarios/desactivar/999999").status_code == 404
    assert panel.post("/admin/usuarios/desactivar/abc").status_code == 404
    assert panel.get("/admin/usuarios/details/abc").status_code == 404
    assert panel.get("/admin/usuarios/details/999999").status_code == 404


# ---------------------------------------------------------------------------
# Propia cuenta: nunca quitarse el rol de administrador ni desactivarse
# ---------------------------------------------------------------------------
MENSAJE_PROPIO_ROL = (
    "No puede quitarse su propio rol de administrador: debe hacerlo otro administrador."
)
MENSAJE_PROPIA_DESACTIVACION = (
    "No puede desactivar su propia cuenta: debe hacerlo otro administrador."
)


def test_no_puede_quitarse_su_propio_rol_aunque_haya_otro_administrador(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    crear_usuario(administracion_vacia, "segundo@ejemplo.cl", ("administrador",))
    formulario = panel.get(f"/admin/usuarios/edit/{admin.id_usuario}")
    assert formulario.status_code == 200 and "Es su propia cuenta" in formulario.text
    # Tambien cambia el correo y agrega un rol: no se guarda ninguna parte del formulario.
    r = panel.post(
        f"/admin/usuarios/edit/{admin.id_usuario}",
        data={"correo": "cambiado@ejemplo.cl", "roles": ["editor"], "save": "Save"},
    )
    assert r.status_code == 400 and MENSAJE_PROPIO_ROL in r.text
    assert roles(administracion_vacia, admin.id_usuario) == {"administrador"}
    assert usuario(administracion_vacia, admin.id_usuario).correo == admin.correo
    # El intento negado queda auditado como «rechazado», sin el cambio.
    assert auditoria(administracion_vacia)[1:] == [
        (admin.id_usuario, "quitar_rol", f"{admin.id_usuario}:administrador", "rechazado"),
    ]
    # Sigue siendo administrador.
    assert panel.get("/admin/usuarios/list").status_code == 200


def test_no_puede_desactivarse_aunque_haya_otro_administrador(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    crear_usuario(administracion_vacia, "segundo@ejemplo.cl", ("administrador",))
    # La ficha propia no ofrece «Desactivar» y explica por que.
    ficha = panel.get(f"/admin/usuarios/details/{admin.id_usuario}")
    assert ficha.status_code == 200
    assert f"/admin/usuarios/desactivar/{admin.id_usuario}" not in ficha.text
    assert "Es su propia cuenta" in ficha.text
    # Aunque se envie el POST a mano, se rechaza con el mensaje en la interfaz.
    r = panel.post(f"/admin/usuarios/desactivar/{admin.id_usuario}")
    assert r.status_code == 409 and MENSAJE_PROPIA_DESACTIVACION in r.text
    assert usuario(administracion_vacia, admin.id_usuario).activo
    assert auditoria(administracion_vacia)[1:] == [
        (admin.id_usuario, "desactivar", str(admin.id_usuario), "rechazado"),
    ]
    # La sesion sigue abierta.
    assert panel.get("/admin/usuarios/list").status_code == 200


def test_el_unico_administrador_tampoco_puede_quitarse_el_rol_ni_desactivarse(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    r = panel.post(
        f"/admin/usuarios/edit/{admin.id_usuario}",
        data={"correo": admin.correo, "roles": [], "save": "Save"},
    )
    assert r.status_code == 400 and MENSAJE_PROPIO_ROL in r.text
    r = panel.post(f"/admin/usuarios/desactivar/{admin.id_usuario}")
    assert r.status_code == 409 and MENSAJE_PROPIA_DESACTIVACION in r.text
    assert roles(administracion_vacia, admin.id_usuario) == {"administrador"}
    assert usuario(administracion_vacia, admin.id_usuario).activo
    assert [f[3] for f in auditoria(administracion_vacia)[1:]] == ["rechazado", "rechazado"]


def test_otro_administrador_si_puede_quitarle_el_rol_y_desactivarlo(
    panel: TestClient, administracion_vacia: Session, admin
) -> None:
    segundo = crear_usuario(administracion_vacia, "segundo@ejemplo.cl", ("administrador",))
    cliente_segundo = _nuevo_cliente()
    ingresar(cliente_segundo, segundo.correo)
    r = cliente_segundo.post(
        f"/admin/usuarios/edit/{admin.id_usuario}",
        data={"correo": admin.correo, "roles": [], "save": "Save"},
    )
    assert r.status_code == 302, r.text
    assert roles(administracion_vacia, admin.id_usuario) == set()
    # Ya no es administrador: el rol se relee en cada peticion.
    assert panel.get("/admin/usuarios/list").status_code == 403
    r = cliente_segundo.post(f"/admin/usuarios/desactivar/{admin.id_usuario}")
    assert r.status_code == 303
    assert usuario(administracion_vacia, admin.id_usuario).activo is False
    assert panel.get("/admin/").status_code == 302  # su sesion se cerro
    cliente_segundo.close()
    assert auditoria(administracion_vacia)[2:] == [
        (segundo.id_usuario, "quitar_rol", f"{admin.id_usuario}:administrador", "exito"),
        (segundo.id_usuario, "desactivar", str(admin.id_usuario), "exito"),
    ]


# (El caso concurrente de dos administradores esta en test_servicio_usuarios.py.)


# ---------------------------------------------------------------------------
# Auditoria en la misma transaccion
# ---------------------------------------------------------------------------
def test_si_falla_la_auditoria_no_se_guarda_el_cambio(
    panel: TestClient, administracion_vacia: Session, admin, monkeypatch: pytest.MonkeyPatch
) -> None:
    otro = crear_usuario(administracion_vacia, "otro@ejemplo.cl", ("editor",))

    def falla(*_a: object, **_k: object) -> None:
        raise RuntimeError("auditoria caida: otro@ejemplo.cl")

    monkeypatch.setattr(modulo_auditoria, "registrar", falla)
    r = panel.post("/admin/usuarios/create", data={"correo": "nadie@ejemplo.cl"})
    assert r.status_code == 400 and "error interno" in r.text
    assert "auditoria caida" not in r.text
    r = panel.post(
        f"/admin/usuarios/edit/{otro.id_usuario}",
        data={"correo": "otro@ejemplo.cl", "roles": [], "save": "Save"},
    )
    assert r.status_code == 400
    r = panel.post(f"/admin/usuarios/desactivar/{otro.id_usuario}")
    assert r.status_code == 500 and "error interno" in r.text
    monkeypatch.undo()
    assert roles(administracion_vacia, otro.id_usuario) == {"editor"}
    assert usuario(administracion_vacia, otro.id_usuario).activo
    with fabrica_sesiones()() as bd:
        assert not servicio_usuarios.existe_correo(bd, "nadie@ejemplo.cl")
