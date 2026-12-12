"""Servicio de configuracion del centro y calculo del PIN de reinicio (HU20, CU-12)."""

import hashlib
import json
import logging
import re
import threading
from collections import Counter
from collections.abc import Callable
from pathlib import Path

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import auditoria as modulo_auditoria
from app import contrasenas
from app.bd import fabrica_sesiones
from app.errores import ErrorApi
from app.intentos import DURACION_BLOQUEO, MAXIMO_FALLOS
from app.modelos import ConfiguracionCentro
from app.panel.acceso import acceder
from app.servicio_configuracion import (
    ACCION_CAMBIAR_PIN,
    ENTIDAD_CONFIGURACION,
    MENSAJE_ACTUAL_INCORRECTA,
    MENSAJE_PIN_CONFIRMACION,
    MENSAJE_PIN_FORMATO,
    MENSAJE_PIN_TRIVIAL,
    MENSAJE_SIN_PIN,
    ErrorBloqueoPin,
    ErrorConfiguracion,
    calcular_hash_pin,
    cambiar_pin_reinicio,
    configuracion_publica,
    estado_configuracion,
    etag_configuracion,
    generar_sal,
    huella_etag,
    validar_pin,
    verificar_pin,
)
from pruebas.panel_ayuda import (
    CLAVE,
    RelojFalso,
    auditoria,
    auditoria_como_texto,
    crear_usuario,
    usuario,
)

RUTA_VECTORES = Path(__file__).resolve().parent / "vectores_pin.json"
PIN_VALIDO = "482915"
PIN_VALIDO_2 = "7391042"
CLAVE_MALA = "clave-incorrecta-1234"


# ---------------------------------------------------------------------------
# Vectores compartibles (tramo 2 los reutiliza en Jest) y calculo del hash
# ---------------------------------------------------------------------------
def test_vectores_compartidos_coinciden_con_la_formula_y_el_etag() -> None:
    datos = json.loads(RUTA_VECTORES.read_text(encoding="utf-8"))
    vectores = datos["vectores"]
    assert len(vectores) >= 5
    for vector in vectores:
        pin = vector["pin"]
        sal = vector["pin_sal"]
        esperado = vector["pin_reinicio_hash"]
        etag_esperado = vector["etag"]
        # Verificacion directa contra la formula fijada por el guia.
        directo = hashlib.sha256(f"{sal}:{pin}".encode()).hexdigest()
        etag_directo = f'"{hashlib.sha256(f"{esperado}:{sal}".encode()).hexdigest()}"'
        assert esperado == directo
        assert etag_esperado == etag_directo
        # Verificacion con las funciones del servicio.
        assert calcular_hash_pin(sal, pin) == esperado
        assert verificar_pin(pin, sal, esperado) is True
        assert verificar_pin(vector["pin_incorrecto"], sal, esperado) is False
        assert etag_configuracion(esperado, sal) == etag_esperado
        assert f'"{huella_etag(esperado, sal)}"' == etag_esperado


def test_generar_sal_produce_32_hex_minusculas_y_cambia_cada_vez() -> None:
    sales = {generar_sal() for _ in range(10)}
    assert len(sales) == 10
    for sal in sales:
        assert re.fullmatch(r"[0-9a-f]{32}", sal)


def test_verificar_pin_rechaza_entradas_invalidas_sin_excepcion() -> None:
    sal = "0123456789abcdef0123456789abcdef"
    pin_hash = calcular_hash_pin(sal, PIN_VALIDO)
    assert verificar_pin("48291\ud800", sal, pin_hash) is False
    assert verificar_pin(None, sal, pin_hash) is False
    assert verificar_pin(PIN_VALIDO, "A" * 32, pin_hash) is False
    assert verificar_pin(PIN_VALIDO, sal, "A" * 64) is False


# ---------------------------------------------------------------------------
# Validacion del PIN (decision 3)
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    "pin",
    ["482915", "004829", "7391042", "90482716", "123457", "987653", "102030"],
)
def test_validar_pin_acepta_pines_validos_de_6_a_8_digitos_ascii(pin: str) -> None:
    assert validar_pin(pin, pin) == pin


@pytest.mark.parametrize(
    "pin",
    [
        "",
        "12345",
        "48291",
        "123456789",
        " 482915",
        "482915 ",
        "482 915",
        "482915\n",
        "48291a",
        "482-915",
        "١٢٣٤٥٦",  # digitos arabigo-indicos
        "²²²²²²",  # superindices
        "４８２９１５",  # ancho completo
        "48291\x00",
        "48291\ud800",
        None,
    ],
)
def test_validar_pin_rechaza_formato_invalido(pin: object) -> None:
    with pytest.raises(ErrorConfiguracion) as error:
        validar_pin(pin, pin)
    assert (error.value.codigo, error.value.mensaje, error.value.campo) == (
        422,
        MENSAJE_PIN_FORMATO,
        "pin_nuevo",
    )


@pytest.mark.parametrize(
    "pin",
    [
        "000000",
        "111111",
        "7777777",
        "99999999",
        "012345",
        "123456",
        "456789",
        "0123456",
        "1234567",
        "3456789",
        "01234567",
        "12345678",
        "23456789",
        "987654",
        "654321",
        "543210",
        "9876543",
        "6543210",
        "98765432",
        "76543210",
    ],
)
def test_validar_pin_rechaza_todos_iguales_y_secuencias_consecutivas(pin: str) -> None:
    with pytest.raises(ErrorConfiguracion) as error:
        validar_pin(pin, pin)
    assert (error.value.codigo, error.value.mensaje, error.value.campo) == (
        422,
        MENSAJE_PIN_TRIVIAL,
        "pin_nuevo",
    )
    assert pin not in error.value.mensaje


def test_validar_pin_exige_confirmacion_igual() -> None:
    with pytest.raises(ErrorConfiguracion) as error:
        validar_pin(PIN_VALIDO, "482916")
    assert (error.value.codigo, error.value.mensaje, error.value.campo) == (
        422,
        MENSAJE_PIN_CONFIRMACION,
        "pin_confirmacion",
    )
    assert PIN_VALIDO not in error.value.mensaje


# ---------------------------------------------------------------------------
# Creacion, rotacion, consultas y auditoria en PostgreSQL
# ---------------------------------------------------------------------------
def test_estado_y_configuracion_publica_sin_pin(administracion_vacia: Session) -> None:
    estado = estado_configuracion(administracion_vacia)
    assert estado.configurado is False
    assert estado.actualizado_en is None
    assert estado.actualizado_por_correo is None
    with pytest.raises(ErrorApi) as error:
        configuracion_publica(administracion_vacia)
    assert (error.value.codigo, error.value.detalle) == (404, MENSAJE_SIN_PIN)


def test_crear_y_rotar_pin_renueva_sal_mantiene_fila_unica_y_audita(
    administracion_vacia: Session,
    reloj_falso: RelojFalso,
    caplog: pytest.LogCaptureFixture,
) -> None:
    bd = administracion_vacia
    admin1 = crear_usuario(bd, "admin1@ejemplo.cl", ("administrador",))
    admin2 = crear_usuario(bd, "admin2@ejemplo.cl", ("administrador",))

    with caplog.at_level(logging.DEBUG):
        primero = cambiar_pin_reinicio(bd, admin1.id_usuario, CLAVE, PIN_VALIDO, PIN_VALIDO)
    assert primero.creado is True
    assert primero.actualizado_en == reloj_falso.actual

    fila1 = bd.scalar(select(ConfiguracionCentro))
    assert fila1 is not None
    sal1 = fila1.pin_sal
    hash1 = fila1.pin_reinicio_hash
    assert fila1.id_config == primero.id_config
    assert fila1.actualizado_por == admin1.id_usuario
    assert fila1.actualizado_en == reloj_falso.actual
    assert hash1 == calcular_hash_pin(sal1, PIN_VALIDO)
    assert verificar_pin(PIN_VALIDO, sal1, hash1) is True

    estado1 = estado_configuracion(bd)
    assert estado1.configurado is True
    assert estado1.actualizado_en == reloj_falso.actual
    assert estado1.actualizado_por_correo == "admin1@ejemplo.cl"
    assert not hasattr(estado1, "pin_reinicio_hash")
    assert not hasattr(estado1, "pin_sal")

    publica1 = configuracion_publica(bd)
    assert (publica1.pin_reinicio_hash, publica1.pin_sal) == (hash1, sal1)
    assert publica1.etag == etag_configuracion(hash1, sal1)

    # Rotacion por otro administrador, incluso con el mismo PIN: renueva sal, hash y ETag.
    reloj_falso.avanzar(minutes=10)
    with caplog.at_level(logging.DEBUG):
        segundo = cambiar_pin_reinicio(bd, admin2.id_usuario, CLAVE, PIN_VALIDO, PIN_VALIDO)
    assert segundo.creado is False
    assert segundo.id_config == primero.id_config
    assert segundo.actualizado_en == reloj_falso.actual

    bd.expire_all()
    filas = list(bd.scalars(select(ConfiguracionCentro)))
    assert len(filas) == 1
    fila2 = filas[0]
    sal2 = fila2.pin_sal
    hash2 = fila2.pin_reinicio_hash
    assert sal2 != sal1
    assert hash2 != hash1
    assert verificar_pin(PIN_VALIDO, sal2, hash2) is True
    assert etag_configuracion(hash2, sal2) != publica1.etag
    assert fila2.actualizado_por == admin2.id_usuario

    assert auditoria(bd, ACCION_CAMBIAR_PIN) == [
        (admin1.id_usuario, ACCION_CAMBIAR_PIN, str(primero.id_config), "exito"),
        (admin2.id_usuario, ACCION_CAMBIAR_PIN, str(primero.id_config), "exito"),
    ]
    # Nunca se guarda ni registra el PIN, hash, sal ni contrasena.
    texto_auditoria = auditoria_como_texto(bd)
    for secreto in (PIN_VALIDO, CLAVE, sal1, hash1, sal2, hash2):
        assert secreto not in texto_auditoria
        assert secreto not in caplog.text


# ---------------------------------------------------------------------------
# Rol releido en la transaccion y falla cerrado si falla la auditoria
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("roles", [(), ("editor",), ("publicador",), ("encargado",)])
def test_solo_administrador_puede_cambiar_el_pin(
    administracion_vacia: Session, roles: tuple[str, ...]
) -> None:
    bd = administracion_vacia
    u = crear_usuario(bd, "otro@ejemplo.cl", roles)
    with pytest.raises(ErrorConfiguracion) as error:
        cambiar_pin_reinicio(bd, u.id_usuario, CLAVE, PIN_VALIDO, PIN_VALIDO)
    assert error.value.codigo == 403
    assert bd.scalar(select(ConfiguracionCentro)) is None
    assert auditoria(bd, ACCION_CAMBIAR_PIN) == [
        (u.id_usuario, ACCION_CAMBIAR_PIN, "-", "rechazado")
    ]


def test_administrador_desactivado_recibe_403_auditado(administracion_vacia: Session) -> None:
    bd = administracion_vacia
    u = crear_usuario(bd, "inactivo@ejemplo.cl", ("administrador",), activo=False)
    with pytest.raises(ErrorConfiguracion) as error:
        cambiar_pin_reinicio(bd, u.id_usuario, CLAVE, PIN_VALIDO, PIN_VALIDO)
    assert error.value.codigo == 403
    assert bd.scalar(select(ConfiguracionCentro)) is None
    assert auditoria(bd, ACCION_CAMBIAR_PIN) == [
        (u.id_usuario, ACCION_CAMBIAR_PIN, "-", "rechazado")
    ]


def test_fallo_al_auditar_revierte_el_cambio_de_pin(
    administracion_vacia: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    bd = administracion_vacia
    admin = crear_usuario(bd, "admin.falla@ejemplo.cl", ("administrador",))
    primero = cambiar_pin_reinicio(bd, admin.id_usuario, CLAVE, PIN_VALIDO, PIN_VALIDO)
    antes = configuracion_publica(bd)

    def falla(*_args: object, **_kwargs: object) -> None:
        raise RuntimeError("fallo simulado de auditoria")

    monkeypatch.setattr(modulo_auditoria, "registrar", falla)
    with pytest.raises(RuntimeError, match="fallo simulado"):
        cambiar_pin_reinicio(bd, admin.id_usuario, CLAVE, PIN_VALIDO_2, PIN_VALIDO_2)

    bd.expire_all()
    despues = configuracion_publica(bd)
    assert despues == antes
    assert auditoria(bd, ACCION_CAMBIAR_PIN) == [
        (admin.id_usuario, ACCION_CAMBIAR_PIN, str(primero.id_config), "exito")
    ]


# ---------------------------------------------------------------------------
# Contrasena actual y contador unico de intentos.py (decision 4)
# ---------------------------------------------------------------------------
def _intentar(id_usuario: int, actual: str, pin: str = PIN_VALIDO) -> object:
    with fabrica_sesiones()() as bd:
        return cambiar_pin_reinicio(bd, id_usuario, actual, pin, pin)


def test_cinco_fallos_de_contrasena_bloquean_y_bloqueado_no_extiende_plazo(
    administracion_vacia: Session,
    reloj_falso: RelojFalso,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    bd = administracion_vacia
    admin = crear_usuario(bd, "bloqueo.pin@ejemplo.cl", ("administrador",))
    for n in range(1, MAXIMO_FALLOS):
        with pytest.raises(ErrorConfiguracion) as error:
            _intentar(admin.id_usuario, CLAVE_MALA)
        assert type(error.value) is ErrorConfiguracion
        assert (error.value.codigo, error.value.mensaje) == (400, MENSAJE_ACTUAL_INCORRECTA)
        assert usuario(bd, admin.id_usuario).intentos_fallidos == n

    with pytest.raises(ErrorBloqueoPin) as error_bloqueo:
        _intentar(admin.id_usuario, CLAVE_MALA)
    assert (error_bloqueo.value.codigo, error_bloqueo.value.mensaje) == (
        400,
        MENSAJE_ACTUAL_INCORRECTA,
    )
    fila = usuario(bd, admin.id_usuario)
    assert fila.intentos_fallidos == MAXIMO_FALLOS
    assert fila.bloqueado_hasta == reloj_falso.actual + DURACION_BLOQUEO
    assert bd.scalar(select(ConfiguracionCentro)) is None

    # Durante el bloqueo: incluso con contrasena correcta usa hash ficticio y no extiende plazo.
    plazo = fila.bloqueado_hasta
    reloj_falso.avanzar(minutes=2)
    hashes: list[str] = []
    original = contrasenas.verificar
    monkeypatch.setattr(contrasenas, "verificar", lambda h, c: hashes.append(h) or original(h, c))
    with pytest.raises(ErrorConfiguracion) as error_durante:
        _intentar(admin.id_usuario, CLAVE)
    monkeypatch.setattr(contrasenas, "verificar", original)
    assert not isinstance(error_durante.value, ErrorBloqueoPin)
    assert hashes == [contrasenas.hash_ficticio()]
    assert usuario(bd, admin.id_usuario).bloqueado_hasta == plazo
    assert [f[3] for f in auditoria(bd, ACCION_CAMBIAR_PIN)] == ["fallo"] * 5 + ["bloqueado"]

    # Al vencer el bloqueo, el contador vuelve a cero y el cambio funciona.
    reloj_falso.avanzar(minutes=15)
    resultado = _intentar(admin.id_usuario, CLAVE)
    assert resultado is not None
    fila_final = usuario(bd, admin.id_usuario)
    assert (fila_final.intentos_fallidos, fila_final.bloqueado_hasta) == (0, None)


def test_contador_compartido_con_el_ingreso_y_422_no_cuenta(
    administracion_vacia: Session, reloj_falso: RelojFalso
) -> None:
    bd = administracion_vacia
    admin = crear_usuario(bd, "compartido@ejemplo.cl", ("administrador",))
    # Errores 422 del PIN no cuentan como fallos de contrasena ni se auditan.
    with pytest.raises(ErrorConfiguracion) as error_pin:
        cambiar_pin_reinicio(bd, admin.id_usuario, CLAVE_MALA, "123456", "123456")
    assert error_pin.value.codigo == 422
    assert usuario(bd, admin.id_usuario).intentos_fallidos == 0
    assert auditoria(bd, ACCION_CAMBIAR_PIN) == []

    # 3 fallos en ingreso + 2 en cambiar_pin bloquean la cuenta.
    for _ in range(3):
        assert acceder(bd, admin.correo, CLAVE_MALA) is None
    with pytest.raises(ErrorConfiguracion) as cuarto:
        _intentar(admin.id_usuario, CLAVE_MALA)
    assert type(cuarto.value) is ErrorConfiguracion
    with pytest.raises(ErrorBloqueoPin):
        _intentar(admin.id_usuario, CLAVE_MALA)
    assert usuario(bd, admin.id_usuario).bloqueado_hasta == reloj_falso.actual + DURACION_BLOQUEO
    assert acceder(bd, admin.correo, CLAVE) is None
    assert auditoria(bd, "acceder")[-1][3] == "bloqueado"


# ---------------------------------------------------------------------------
# Concurrencia (pg_advisory_xact_lock + FOR UPDATE)
# ---------------------------------------------------------------------------
def _en_paralelo(tareas: list[Callable[[], object]]) -> list[object]:
    barrera = threading.Barrier(len(tareas))
    resultados: list[object] = []
    candado = threading.Lock()

    def correr(tarea: Callable[[], object]) -> None:
        barrera.wait()
        try:
            resultado = tarea()
        except Exception as error:
            resultado = error
        with candado:
            resultados.append(resultado)

    hilos = [threading.Thread(target=correr, args=(t,)) for t in tareas]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join(timeout=60)
    assert len(resultados) == len(tareas)
    return resultados


def test_concurrencia_dos_administradores_mantienen_fila_unica(
    administracion_vacia: Session,
) -> None:
    bd = administracion_vacia
    admin1 = crear_usuario(bd, "conc1@ejemplo.cl", ("administrador",))
    admin2 = crear_usuario(bd, "conc2@ejemplo.cl", ("administrador",))

    resultados = _en_paralelo(
        [
            lambda: _intentar(admin1.id_usuario, CLAVE, PIN_VALIDO),
            lambda: _intentar(admin2.id_usuario, CLAVE, PIN_VALIDO_2),
        ]
    )
    assert all(not isinstance(r, Exception) for r in resultados)
    bd.rollback()
    filas = list(bd.scalars(select(ConfiguracionCentro)))
    assert len(filas) == 1
    assert [f[3] for f in auditoria(bd, ACCION_CAMBIAR_PIN)] == ["exito", "exito"]
    assert {f[2] for f in auditoria(bd, ACCION_CAMBIAR_PIN)} == {str(filas[0].id_config)}


def test_carrera_de_fallos_simultaneos_cuenta_exactamente_cinco(
    administracion_vacia: Session,
) -> None:
    bd = administracion_vacia
    admin = crear_usuario(bd, "carrera.pin@ejemplo.cl", ("administrador",))
    simultaneos = 8
    resultados = _en_paralelo(
        [lambda: _intentar(admin.id_usuario, CLAVE_MALA) for _ in range(simultaneos)]
    )
    assert all(isinstance(r, ErrorConfiguracion) for r in resultados)
    assert sum(isinstance(r, ErrorBloqueoPin) for r in resultados) == 1
    assert Counter(f[3] for f in auditoria(bd, ACCION_CAMBIAR_PIN)) == {
        "fallo": MAXIMO_FALLOS,
        "bloqueado": simultaneos - MAXIMO_FALLOS,
    }
    fila = usuario(bd, admin.id_usuario)
    assert fila.intentos_fallidos == MAXIMO_FALLOS and fila.bloqueado_hasta is not None
    assert ENTIDAD_CONFIGURACION in auditoria_como_texto(bd)
