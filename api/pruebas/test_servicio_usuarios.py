"""Servicio de usuarios del panel (sin HTTP): temporal, roles, propia cuenta, ultimo administrador
con bloqueo, cambio de contrasena y auditoria en la MISMA transaccion que el cambio."""

import threading
from contextlib import suppress

import pytest
from sqlalchemy.orm import Session

from app import auditoria as modulo_auditoria
from app import contrasenas, servicio_usuarios
from app.bd import fabrica_sesiones
from app.servicio_usuarios import (
    MENSAJE_PROPIA_DESACTIVACION,
    MENSAJE_PROPIO_ROL,
    ErrorUsuarios,
    cambiar_contrasena_propia,
    crear_usuario,
    desactivar_usuario,
    editar_usuario,
    restablecer_usuario,
)
from pruebas.panel_ayuda import CLAVE, auditoria, roles, usuario
from pruebas.panel_ayuda import crear_usuario as crear_prueba


def test_crear_genera_temporal_debe_cambiar_y_audita(administracion_vacia: Session) -> None:
    a = crear_prueba(administracion_vacia, "a@ejemplo.cl", ("administrador",))
    with fabrica_sesiones()() as bd:
        creado = crear_usuario(bd, a.id_usuario, " Nuevo@Ejemplo.cl", ["encargado"])
    fila = usuario(administracion_vacia, creado.id_usuario)
    assert fila.correo == "nuevo@ejemplo.cl" and fila.debe_cambiar_contrasena
    assert contrasenas.verificar(fila.hash_contrasena, creado.temporal)
    assert roles(administracion_vacia, creado.id_usuario) == {"encargado"}
    assert auditoria(administracion_vacia) == [
        (a.id_usuario, "crear", str(creado.id_usuario), "exito"),
        (a.id_usuario, "asignar_rol", f"{creado.id_usuario}:encargado", "exito"),
    ]


def test_quien_no_es_administrador_no_puede_aunque_llame_directo(
    administracion_vacia: Session,
) -> None:
    e = crear_prueba(administracion_vacia, "e@ejemplo.cl", ("editor",))
    with fabrica_sesiones()() as bd, pytest.raises(ErrorUsuarios) as error:
        crear_usuario(bd, e.id_usuario, "x@ejemplo.cl", [])
    assert error.value.codigo == 403
    assert auditoria(administracion_vacia) == []


def test_dos_administradores_que_se_quitan_el_rol_a_la_vez_dejan_uno(
    administracion_vacia: Session,
) -> None:
    a = crear_prueba(administracion_vacia, "a@ejemplo.cl", ("administrador",))
    b = crear_prueba(administracion_vacia, "b@ejemplo.cl", ("administrador",))
    barrera = threading.Barrier(2)
    resultados: dict[str, str] = {}

    def quitar(actor: int, objetivo: int, correo: str, nombre: str) -> None:
        with fabrica_sesiones()() as bd:
            barrera.wait()
            try:
                editar_usuario(bd, actor, objetivo, correo, [])
                resultados[nombre] = "ok"
            except ErrorUsuarios as error:
                resultados[nombre] = error.mensaje

    hilos = [
        threading.Thread(target=quitar, args=(a.id_usuario, b.id_usuario, b.correo, "a")),
        threading.Thread(target=quitar, args=(b.id_usuario, a.id_usuario, a.correo, "b")),
    ]
    for h in hilos:
        h.start()
    for h in hilos:
        h.join(timeout=30)
    # El segundo, serializado por pg_advisory_xact_lock, ya no es administrador.
    assert sorted(resultados.values()) == ["Su cuenta ya no tiene permiso para esta acción.", "ok"]
    with fabrica_sesiones()() as bd:
        assert servicio_usuarios.contar_administradores_activos(bd) == 1


def test_dos_desactivaciones_cruzadas_a_la_vez_dejan_uno(administracion_vacia: Session) -> None:
    a = crear_prueba(administracion_vacia, "a@ejemplo.cl", ("administrador",))
    b = crear_prueba(administracion_vacia, "b@ejemplo.cl", ("administrador",))
    barrera = threading.Barrier(2)

    def desactivar(actor: int, objetivo: int) -> None:
        with fabrica_sesiones()() as bd:
            barrera.wait()
            with suppress(ErrorUsuarios):
                desactivar_usuario(bd, actor, objetivo)

    hilos = [
        threading.Thread(target=desactivar, args=(a.id_usuario, b.id_usuario)),
        threading.Thread(target=desactivar, args=(b.id_usuario, a.id_usuario)),
    ]
    for h in hilos:
        h.start()
    for h in hilos:
        h.join(timeout=30)
    with fabrica_sesiones()() as bd:
        assert servicio_usuarios.contar_administradores_activos(bd) == 1


def test_no_se_quita_su_propio_rol_aunque_haya_otro_administrador(
    administracion_vacia: Session,
) -> None:
    a = crear_prueba(administracion_vacia, "a@ejemplo.cl", ("administrador",))
    crear_prueba(administracion_vacia, "b@ejemplo.cl", ("administrador",))
    with fabrica_sesiones()() as bd, pytest.raises(ErrorUsuarios) as error:
        editar_usuario(bd, a.id_usuario, a.id_usuario, "nuevo@ejemplo.cl", ["editor"])
    assert error.value.codigo == 409
    assert error.value.mensaje == MENSAJE_PROPIO_ROL
    # No se guarda nada del cambio: ni roles ni correo.
    assert roles(administracion_vacia, a.id_usuario) == {"administrador"}
    assert usuario(administracion_vacia, a.id_usuario).correo == a.correo
    assert auditoria(administracion_vacia) == [
        (a.id_usuario, "quitar_rol", f"{a.id_usuario}:administrador", "rechazado")
    ]
    # Cambiar solo su correo (sin tocar el rol) si puede.
    with fabrica_sesiones()() as bd:
        editar_usuario(bd, a.id_usuario, a.id_usuario, "nuevo@ejemplo.cl", ["administrador"])
    assert usuario(administracion_vacia, a.id_usuario).correo == "nuevo@ejemplo.cl"


def test_no_se_desactiva_a_si_mismo_aunque_haya_otro_administrador(
    administracion_vacia: Session,
) -> None:
    a = crear_prueba(administracion_vacia, "a@ejemplo.cl", ("administrador",))
    crear_prueba(administracion_vacia, "b@ejemplo.cl", ("administrador",))
    with fabrica_sesiones()() as bd, pytest.raises(ErrorUsuarios) as error:
        desactivar_usuario(bd, a.id_usuario, a.id_usuario)
    assert error.value.codigo == 409
    assert error.value.mensaje == MENSAJE_PROPIA_DESACTIVACION
    assert usuario(administracion_vacia, a.id_usuario).activo
    assert auditoria(administracion_vacia) == [
        (a.id_usuario, "desactivar", str(a.id_usuario), "rechazado")
    ]


def test_la_regla_del_ultimo_administrador_se_mantiene_para_acciones_sobre_otros(
    administracion_vacia: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Con el actor siempre administrador activo (revalidado bajo el bloqueo), quitarle el rol o
    desactivar a otro no deja la base sin administradores; la comprobacion queda como resguardo.
    Se simula que el conteo da cero para verificar que niega, revierte y audita «rechazado»."""
    a = crear_prueba(administracion_vacia, "a@ejemplo.cl", ("administrador",))
    b = crear_prueba(administracion_vacia, "b@ejemplo.cl", ("administrador",))
    monkeypatch.setattr(servicio_usuarios, "contar_administradores_activos", lambda _bd: 0)
    with fabrica_sesiones()() as bd, pytest.raises(ErrorUsuarios) as error:
        editar_usuario(bd, a.id_usuario, b.id_usuario, b.correo, [])
    assert error.value.mensaje == "Debe quedar al menos un administrador activo."
    with fabrica_sesiones()() as bd, pytest.raises(ErrorUsuarios) as error:
        desactivar_usuario(bd, a.id_usuario, b.id_usuario)
    assert error.value.mensaje == "Debe quedar al menos un administrador activo."
    monkeypatch.undo()
    assert roles(administracion_vacia, b.id_usuario) == {"administrador"}
    assert usuario(administracion_vacia, b.id_usuario).activo
    assert auditoria(administracion_vacia) == [
        (a.id_usuario, "quitar_rol", f"{b.id_usuario}:administrador", "rechazado"),
        (a.id_usuario, "desactivar", str(b.id_usuario), "rechazado"),
    ]


def test_si_falla_la_auditoria_no_se_guarda_el_cambio(
    administracion_vacia: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    a = crear_prueba(administracion_vacia, "a@ejemplo.cl", ("administrador",))
    otro = crear_prueba(administracion_vacia, "otro@ejemplo.cl", ("editor",))
    original = modulo_auditoria.registrar

    def falla_en(accion: str):  # -> funcion que falla solo en esa accion
        def registrar(bd: Session, **datos: object) -> None:
            if datos["accion"] == accion:
                raise RuntimeError("auditoria caida")
            original(bd, **datos)  # type: ignore[arg-type]

        return registrar

    casos = [
        ("crear", lambda bd: crear_usuario(bd, a.id_usuario, "n@ejemplo.cl", ["editor"])),
        ("asignar_rol", lambda bd: crear_usuario(bd, a.id_usuario, "m@ejemplo.cl", ["editor"])),
        (
            "quitar_rol",
            lambda bd: editar_usuario(bd, a.id_usuario, otro.id_usuario, otro.correo, []),
        ),
        (
            "editar",
            lambda bd: editar_usuario(
                bd, a.id_usuario, otro.id_usuario, "z@ejemplo.cl", ["editor"]
            ),
        ),
        ("desactivar", lambda bd: desactivar_usuario(bd, a.id_usuario, otro.id_usuario)),
        (
            "restablecer_contrasena",
            lambda bd: restablecer_usuario(bd, a.id_usuario, otro.id_usuario),
        ),
        (
            "cambiar_contrasena",
            lambda bd: cambiar_contrasena_propia(
                bd, otro.id_usuario, CLAVE, "nueva-clave-xyz", "nueva-clave-xyz"
            ),
        ),
    ]
    for accion, operacion in casos:
        monkeypatch.setattr(modulo_auditoria, "registrar", falla_en(accion))
        with fabrica_sesiones()() as bd, pytest.raises(RuntimeError):
            operacion(bd)
    monkeypatch.undo()
    fila = usuario(administracion_vacia, otro.id_usuario)
    assert (fila.correo, fila.activo, fila.debe_cambiar_contrasena) == (
        "otro@ejemplo.cl",
        True,
        False,
    )
    assert contrasenas.verificar(fila.hash_contrasena, CLAVE)
    assert roles(administracion_vacia, otro.id_usuario) == {"editor"}
    with fabrica_sesiones()() as bd:
        assert not servicio_usuarios.existe_correo(bd, "n@ejemplo.cl")
        assert not servicio_usuarios.existe_correo(bd, "m@ejemplo.cl")
    assert auditoria(administracion_vacia) == []


def test_si_falla_el_cambio_no_queda_auditoria(
    administracion_vacia: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    a = crear_prueba(administracion_vacia, "a@ejemplo.cl", ("administrador",))
    # La comprobacion previa no ve el duplicado: la restriccion unica detiene el INSERT.
    monkeypatch.setattr(servicio_usuarios, "existe_correo", lambda _bd, _c: False)
    with fabrica_sesiones()() as bd, pytest.raises(ErrorUsuarios) as error:
        crear_usuario(bd, a.id_usuario, "a@ejemplo.cl", ["editor"])
    assert error.value.mensaje == "Ya existe un usuario con ese correo."
    assert auditoria(administracion_vacia) == []


def test_cambiar_contrasena_propia_audita_el_fallo_y_el_exito(
    administracion_vacia: Session,
) -> None:
    u = crear_prueba(administracion_vacia, "u@ejemplo.cl", debe_cambiar=True)
    with fabrica_sesiones()() as bd, pytest.raises(ErrorUsuarios):
        cambiar_contrasena_propia(
            bd, u.id_usuario, "mala-xxxxxxx", "nueva-clave-xyz", "nueva-clave-xyz"
        )
    with fabrica_sesiones()() as bd:
        huella = cambiar_contrasena_propia(
            bd, u.id_usuario, CLAVE, "nueva-clave-xyz", "nueva-clave-xyz"
        )
    fila = usuario(administracion_vacia, u.id_usuario)
    assert huella == contrasenas.huella(fila.hash_contrasena)
    assert fila.debe_cambiar_contrasena is False
    assert [f[3] for f in auditoria(administracion_vacia)] == ["fallo", "exito"]


@pytest.mark.parametrize(
    "correo",
    [
        "sin-arroba",
        "",
        "jos\u00e9@ejemplo.cl",
        "nu\x00evo@ejemplo.cl",
        "admin\udcc3@ejemplo.cl",
        "con espacio@ejemplo.cl",
        "a@b",
        "x" * 110 + "@ejemplo.cl",
    ],
)
def test_correo_valido_exige_formato_simple_y_ascii_imprimible(correo: str) -> None:
    assert not servicio_usuarios.correo_valido(correo)


def test_correo_valido_acepta_un_correo_ascii_comun() -> None:
    assert servicio_usuarios.correo_valido("nombre.apellido+panel@inacap-ejemplo.cl")


def test_buscar_administrador_con_correo_no_valido_no_consulta_la_base() -> None:
    class SinBase:
        def scalar(self, *_a: object) -> None:
            raise AssertionError("no debia consultar la base")

    assert servicio_usuarios.buscar_administrador_por_correo(SinBase(), "a\udcc3@b.cl") is None  # type: ignore[arg-type]
