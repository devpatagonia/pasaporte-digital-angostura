"""Avatar del pasaporte (20-12-2026, docs/especificacion/08_avatar.md).

Crear -> respaldar -> recuperar -> borrar; normalizacion del codigo; 401, 404, 409, 413, 422 y 429;
control de version optimista del respaldo (0015); el codigo y la IP no aparecen en los registros;
solo el SHA-256 del codigo queda en la base. Cada prueba parte y termina sin avatares (la reversa
de la 0014 se niega si queda alguno) y con las cuotas en memoria vacias.
"""

import hashlib
import logging
import re
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import limite_avatar
from app.esquemas import ALFABETO_CODIGO
from app.principal import app
from app.servicio_avatar import (
    MAXIMO_CUERPO_RESPALDO,
    generar_codigo,
    huella_codigo,
    normalizar_codigo,
)
from pruebas.guardia_base import exigir_base_de_pruebas

CREAR = "/api/v1/avatares"
RESPALDO = "/api/v1/avatares/respaldo"
RECUPERAR = "/api/v1/avatares/recuperar"
FORMATO = re.compile(rf"^[{ALFABETO_CODIGO}]{{4}}(-[{ALFABETO_CODIGO}]{{4}}){{3}}$")
AVANCE: dict[str, Any] = {
    "visitas": [{"codigo_estacion": "EST-01", "metodo": "qr", "fecha": "2026-12-20T10:00:00Z"}],
    "insignias": [{"codigo_insignia": "INS-01", "fecha": "2026-12-20T10:05:00Z"}],
    "nota": "Ñandú del Biobío",
}


def _vaciar_avatares(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(text("DELETE FROM avatar"))
    bd.commit()


@pytest.fixture(autouse=True)
def limpio(bd: Session) -> Iterator[None]:
    limite_avatar.reiniciar()
    _vaciar_avatares(bd)
    yield
    limite_avatar.reiniciar()
    _vaciar_avatares(bd)


def _cliente(ip: str = "203.0.113.10") -> TestClient:
    return TestClient(app, client=(ip, 50000))


def _crear(cliente: TestClient, icono: str = "huala", apodo: str = "Huala del Biobío 4821"):
    return cliente.post(CREAR, json={"icono": icono, "apodo": apodo})


def _bearer(codigo: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {codigo}"}


# ---------------------------------------------------------------------------
# Codigo de recuperacion
# ---------------------------------------------------------------------------
def test_codigo_generado_tiene_el_formato_y_el_alfabeto() -> None:
    codigos = {generar_codigo() for _ in range(200)}
    assert len(codigos) == 200
    assert all(FORMATO.fullmatch(c) for c in codigos)
    assert not set("".join(codigos)) & set("0O1IL")


@pytest.mark.parametrize(
    ("texto", "esperado"),
    [
        ("ABCD-EFGH-JKMN-PQRS", "ABCDEFGHJKMNPQRS"),
        ("abcd-efgh-jkmn-pqrs", "ABCDEFGHJKMNPQRS"),
        (" abcd efgh  jkmn-pqrs ", "ABCDEFGHJKMNPQRS"),
        ("ABCDEFGHJKMNPQRS", "ABCDEFGHJKMNPQRS"),
        ("ABCD-EFGH-JKMN-PQR", None),  # 15 simbolos
        ("ABCD-EFGH-JKMN-PQRST", None),  # 17
        ("ABCD-EFGH-JKMN-PQR0", None),  # 0 no esta en el alfabeto
        ("ABCD-EFGH-JKMN-PQRI", None),
        ("ABCD_EFGH_JKMN_PQRS", None),
        ("", None),
    ],
)
def test_normalizacion_del_codigo(texto: str, esperado: str | None) -> None:
    assert normalizar_codigo(texto) == esperado


# ---------------------------------------------------------------------------
# Flujo completo
# ---------------------------------------------------------------------------
def test_crear_respaldar_recuperar_borrar(bd: Session) -> None:
    cliente = _cliente()
    creado = _crear(cliente, icono="martin_pescador", apodo="Martín pescador 17")
    assert creado.status_code == 201, creado.text
    datos = creado.json()
    assert set(datos) == {"id_avatar", "apodo", "icono", "codigo", "version_respaldo"}
    assert datos["version_respaldo"] == 0
    assert datos["icono"] == "martin_pescador" and datos["apodo"] == "Martín pescador 17"
    codigo = datos["codigo"]
    assert FORMATO.fullmatch(codigo)

    # Sin respaldo todavia: recuperar devuelve nulos.
    vacio = cliente.post(RECUPERAR, json={"codigo": codigo})
    assert vacio.status_code == 200
    assert vacio.json() == {
        "id_avatar": datos["id_avatar"],
        "apodo": "Martín pescador 17",
        "icono": "martin_pescador",
        "version_contenido": None,
        "respaldo": None,
        "actualizado_en": None,
        "version_respaldo": 0,
    }

    guardado = cliente.put(
        RESPALDO, json={"version_contenido": 105, "respaldo": AVANCE}, headers=_bearer(codigo)
    )
    assert guardado.status_code == 200, guardado.text
    assert guardado.json()["version_respaldo"] == 1

    recuperado = cliente.post(RECUPERAR, json={"codigo": codigo}).json()
    assert "codigo" not in recuperado
    assert recuperado["version_contenido"] == 105
    assert recuperado["version_respaldo"] == 1
    assert recuperado["actualizado_en"] == guardado.json()["actualizado_en"]
    assert recuperado["respaldo"] == AVANCE
    assert re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z", recuperado["actualizado_en"])

    # Un segundo respaldo reemplaza al primero.
    nuevo = {"visitas": []}
    assert (
        cliente.put(
            RESPALDO, json={"version_contenido": 106, "respaldo": nuevo}, headers=_bearer(codigo)
        ).status_code
        == 200
    )
    otra = cliente.post(RECUPERAR, json={"codigo": codigo}).json()
    assert (otra["version_contenido"], otra["respaldo"]) == (106, nuevo)

    # En la base: solo el SHA-256 del codigo normalizado, sin IP ni el codigo en claro.
    bd.rollback()
    fila = bd.execute(text("SELECT codigo_sha256, respaldo::text AS r FROM avatar")).one()
    assert fila.codigo_sha256 == hashlib.sha256(codigo.replace("-", "").encode()).hexdigest()
    columnas = set(
        bd.execute(
            text("SELECT column_name FROM information_schema.columns WHERE table_name = 'avatar'")
        ).scalars()
    )
    assert columnas == {
        "id_avatar",
        "apodo",
        "icono",
        "codigo_sha256",
        "respaldo",
        "version_contenido",
        "creado_en",
        "actualizado_en",
        "version_respaldo",
    }

    assert cliente.delete(CREAR, headers=_bearer(codigo)).status_code == 204
    assert cliente.post(RECUPERAR, json={"codigo": codigo}).status_code == 404
    assert cliente.delete(CREAR, headers=_bearer(codigo)).status_code == 401
    bd.rollback()
    assert bd.execute(text("SELECT count(*) FROM avatar")).scalar_one() == 0


def test_codigo_con_minusculas_espacios_y_guiones_vale_en_todas_las_rutas() -> None:
    cliente = _cliente()
    codigo = _crear(cliente).json()["codigo"]
    variante = " " + codigo.lower().replace("-", " - ") + " "
    sin_guiones = codigo.replace("-", "").lower()

    cuerpo = {"version_contenido": 1, "respaldo": {"a": 1}}
    assert cliente.put(RESPALDO, json=cuerpo, headers=_bearer(sin_guiones)).status_code == 200
    assert cliente.post(RECUPERAR, json={"codigo": variante}).status_code == 200
    assert cliente.delete(CREAR, headers=_bearer(sin_guiones)).status_code == 204


@pytest.mark.parametrize("icono", ["huala", "garza", "martin_pescador", "perdiz", "turca", "yeco"])
def test_acepta_los_seis_iconos(icono: str) -> None:
    respuesta = _crear(_cliente(), icono=icono)
    assert respuesta.status_code == 201
    assert respuesta.json()["icono"] == icono


@pytest.mark.parametrize(
    "cuerpo",
    [
        {"icono": "pudu", "apodo": "Pudú 12"},
        {"icono": "zorro_culpeo", "apodo": "Zorro 12"},
        {"icono": "huala", "apodo": "ab"},
        {"icono": "huala", "apodo": "x" * 41},
        {"icono": "huala", "apodo": "Huala <script>"},
        {"icono": "huala", "apodo": "correo@dominio.cl"},
        {"icono": "huala", "apodo": "   "},
        {"icono": "huala", "apodo": 1234},
        {"icono": "huala"},
        {"icono": "huala", "apodo": "Huala 1", "nombre": "Ana"},
    ],
)
def test_crear_rechaza_datos_invalidos(cuerpo: dict[str, Any]) -> None:
    respuesta = _cliente().post(CREAR, json=cuerpo)
    assert respuesta.status_code == 422
    assert respuesta.json()["detalle"] == "Datos de entrada inválidos."


def test_apodo_en_forma_descompuesta_se_guarda_en_nfc() -> None:
    descompuesto = "Garza del Biob" + "i\u0301" + "o 7"
    assert descompuesto != "Garza del Biobío 7"
    respuesta = _crear(_cliente(), icono="garza", apodo=descompuesto)
    assert respuesta.status_code == 201
    assert respuesta.json()["apodo"] == "Garza del Biobío 7"


# ---------------------------------------------------------------------------
# 401, 404, 413 y 422 del respaldo
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    "cabeceras",
    [
        {},
        {"Authorization": "Bearer"},
        {"Authorization": "Basic QUJDRA=="},
        {"Authorization": "Bearer ABCD-EFGH-JKMN-PQR0"},
        {"Authorization": "Bearer ABCD-EFGH-JKMN-PQRS"},  # bien formado, inexistente
    ],
)
def test_respaldo_y_borrado_con_codigo_invalido_dan_401(cabeceras: dict[str, str]) -> None:
    cliente = _cliente()
    _crear(cliente)
    cuerpo = {"version_contenido": 1, "respaldo": {}}
    for respuesta in (
        cliente.put(RESPALDO, json=cuerpo, headers=cabeceras),
        cliente.delete(CREAR, headers=cabeceras),
    ):
        assert respuesta.status_code == 401
        assert respuesta.json()["detalle"] == "Código de recuperación inválido o ausente."
        assert respuesta.headers["WWW-Authenticate"] == "Bearer"


@pytest.mark.parametrize(
    "cuerpo",
    [
        {"version_contenido": 1, "respaldo": [1, 2]},
        {"version_contenido": 0, "respaldo": {}},
        {"version_contenido": "1", "respaldo": {}},
        {"version_contenido": 1},
        {"respaldo": {}},
        {"version_contenido": 1, "respaldo": {}, "extra": 1},
        {"version_contenido": 1, "respaldo": {}, "version_base": -1},
        {"version_contenido": 1, "respaldo": {}, "version_base": "0"},
        {"version_contenido": 1, "respaldo": {}, "version_base": 1.5},
        {"version_contenido": 1, "respaldo": {}, "version_base": 2**31},
    ],
)
def test_respaldo_invalido_da_422(cuerpo: dict[str, Any]) -> None:
    cliente = _cliente()
    codigo = _crear(cliente).json()["codigo"]
    assert cliente.put(RESPALDO, json=cuerpo, headers=_bearer(codigo)).status_code == 422


def test_respaldo_con_nulo_unicode_da_422_sin_500() -> None:
    cliente = _cliente()
    codigo = _crear(cliente).json()["codigo"]
    cuerpo = {"version_contenido": 1, "respaldo": {"texto": "a\u0000b"}}
    respuesta = cliente.put(RESPALDO, json=cuerpo, headers=_bearer(codigo))
    assert respuesta.status_code == 422
    assert cliente.post(RECUPERAR, json={"codigo": codigo}).json()["respaldo"] is None


def test_respaldo_sobre_256_kib_da_413_y_no_cambia_nada() -> None:
    cliente = _cliente()
    codigo = _crear(cliente).json()["codigo"]
    relleno = "x" * MAXIMO_CUERPO_RESPALDO
    grande = cliente.put(
        RESPALDO,
        json={"version_contenido": 1, "respaldo": {"r": relleno}},
        headers=_bearer(codigo),
    )
    assert grande.status_code == 413
    assert grande.json()["detalle"] == "El respaldo supera el máximo de 256 KiB."
    assert cliente.post(RECUPERAR, json={"codigo": codigo}).json()["respaldo"] is None


def test_respaldo_justo_bajo_el_tope_se_acepta() -> None:
    cliente = _cliente()
    codigo = _crear(cliente).json()["codigo"]
    base = b'{"version_contenido":1,"respaldo":{"r":""}}'
    relleno = "x" * (MAXIMO_CUERPO_RESPALDO - len(base))
    crudo = base.replace(b'""', f'"{relleno}"'.encode())
    assert len(crudo) == MAXIMO_CUERPO_RESPALDO
    respuesta = cliente.put(
        RESPALDO,
        content=crudo,
        headers={**_bearer(codigo), "Content-Type": "application/json"},
    )
    assert respuesta.status_code == 200


def test_respaldo_sin_content_length_sobre_el_tope_da_413() -> None:
    cliente = _cliente()
    codigo = _crear(cliente).json()["codigo"]

    def trozos() -> Iterator[bytes]:
        yield b'{"version_contenido":1,"respaldo":{"r":"'
        for _ in range(MAXIMO_CUERPO_RESPALDO // 4096 + 1):
            yield b"x" * 4096
        yield b'"}}'

    respuesta = cliente.put(
        RESPALDO,
        content=trozos(),
        headers={**_bearer(codigo), "Content-Type": "application/json"},
    )
    assert respuesta.status_code == 413


@pytest.mark.parametrize("codigo", ["ABCD-EFGH-JKMN-PQRS", "nada", "ABCD-EFGH-JKMN-PQR0", ""])
def test_recuperar_inexistente_o_mal_formado_da_404_generico(codigo: str) -> None:
    respuesta = _cliente().post(RECUPERAR, json={"codigo": codigo})
    assert respuesta.status_code == 404
    assert respuesta.json() == {"detalle": "Recurso no encontrado.", "errores": None}


def test_recuperar_con_cuerpo_invalido_da_422_sin_repetir_el_valor() -> None:
    respuesta = _cliente().post(RECUPERAR, json={"codigo": 12345678})
    assert respuesta.status_code == 422
    assert "12345678" not in respuesta.text


# ---------------------------------------------------------------------------
# Control de version optimista del respaldo (migracion 0015)
# ---------------------------------------------------------------------------
MENSAJE_409 = (
    "Otro teléfono guardó un respaldo más reciente de este pasaporte. Este teléfono dejó de "
    "respaldar; recupera el pasaporte con el código para seguir desde el avance guardado."
)


def _respaldar(
    cliente: TestClient,
    codigo: str,
    respaldo: dict[str, Any],
    version_base: int | None = None,
    version_contenido: int = 105,
):
    cuerpo: dict[str, Any] = {"version_contenido": version_contenido, "respaldo": respaldo}
    if version_base is not None:
        cuerpo["version_base"] = version_base
    return cliente.put(RESPALDO, json=cuerpo, headers=_bearer(codigo))


def _estado(bd: Session) -> tuple[int, Any]:
    bd.rollback()
    fila = bd.execute(text("SELECT version_respaldo, respaldo FROM avatar")).one()
    return fila.version_respaldo, fila.respaldo


def test_crear_devuelve_version_respaldo_0() -> None:
    respuesta = _crear(_cliente())
    assert respuesta.status_code == 201
    assert respuesta.json()["version_respaldo"] == 0


def test_respaldo_con_version_base_correcta_incrementa(bd: Session) -> None:
    cliente = _cliente()
    codigo = _crear(cliente).json()["codigo"]
    for esperada in (1, 2, 3):
        r = _respaldar(cliente, codigo, {"n": esperada}, version_base=esperada - 1)
        assert r.status_code == 200, r.text
        datos = r.json()
        assert set(datos) == {"version_respaldo", "actualizado_en"}
        assert datos["version_respaldo"] == esperada
        assert re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z", datos["actualizado_en"])
    assert _estado(bd) == (3, {"n": 3})


@pytest.mark.parametrize("version_base", [0, 1, 5])
def test_respaldo_con_version_base_distinta_da_409_sin_cambios(
    bd: Session, version_base: int
) -> None:
    cliente = _cliente()
    codigo = _crear(cliente).json()["codigo"]
    assert _respaldar(cliente, codigo, {"n": 1}, version_base=0).status_code == 200
    assert _respaldar(cliente, codigo, {"n": 2}, version_base=1).status_code == 200
    antes = cliente.post(RECUPERAR, json={"codigo": codigo}).json()

    r = _respaldar(cliente, codigo, {"pisar": True}, version_base=version_base, version_contenido=9)
    assert r.status_code == 409
    assert r.json() == {
        "detalle": MENSAJE_409,
        "errores": None,
        "codigo": "respaldo_desactualizado",
        "version_actual": 2,
    }
    assert _estado(bd) == (2, {"n": 2})
    despues = cliente.post(RECUPERAR, json={"codigo": codigo}).json()
    assert despues == antes  # ni el respaldo, ni la version del contenido, ni la fecha cambiaron


def test_dos_telefonos_gana_el_primero_en_guardar(bd: Session) -> None:
    telefono_a = _cliente("203.0.113.21")
    telefono_b = _cliente("203.0.113.22")
    codigo = _crear(telefono_a).json()["codigo"]
    version_a = 0
    r = _respaldar(telefono_a, codigo, {"de": "A", "n": 1}, version_base=version_a)
    version_a = r.json()["version_respaldo"]
    assert version_a == 1

    # B recupera el pasaporte con el codigo y sigue desde la version del servidor.
    recuperado = telefono_b.post(RECUPERAR, json={"codigo": codigo}).json()
    assert recuperado["version_respaldo"] == 1
    assert recuperado["respaldo"] == {"de": "A", "n": 1}
    r = _respaldar(telefono_b, codigo, {"de": "B"}, version_base=recuperado["version_respaldo"])
    assert r.status_code == 200 and r.json()["version_respaldo"] == 2

    # A sigue respaldando solo con su version vieja: 409 y no pisa a B.
    r = _respaldar(telefono_a, codigo, {"de": "A", "n": 2}, version_base=version_a)
    assert r.status_code == 409
    assert r.json()["codigo"] == "respaldo_desactualizado"
    assert r.json()["version_actual"] == 2
    assert _estado(bd) == (2, {"de": "B"})

    # B sigue respaldando sin problema.
    r = _respaldar(telefono_b, codigo, {"de": "B", "n": 2}, version_base=2)
    assert r.status_code == 200 and r.json()["version_respaldo"] == 3


def test_respaldo_sin_version_base_se_acepta_e_incrementa(bd: Session) -> None:
    """Clientes antiguos: sin version_base no se compara, pero la version sube igual."""
    cliente = _cliente()
    codigo = _crear(cliente).json()["codigo"]
    assert _respaldar(cliente, codigo, {"n": 1}, version_base=0).status_code == 200
    assert _respaldar(cliente, codigo, {"n": 2}, version_base=1).status_code == 200
    r = _respaldar(cliente, codigo, {"viejo": True})
    assert r.status_code == 200 and r.json()["version_respaldo"] == 3
    assert _estado(bd) == (3, {"viejo": True})
    # Un telefono nuevo con la version 2 ya no puede pisarlo.
    assert _respaldar(cliente, codigo, {"n": 3}, version_base=2).status_code == 409


def test_recuperar_devuelve_la_version_respaldo() -> None:
    cliente = _cliente()
    codigo = _crear(cliente).json()["codigo"]
    assert cliente.post(RECUPERAR, json={"codigo": codigo}).json()["version_respaldo"] == 0
    _respaldar(cliente, codigo, {"n": 1}, version_base=0)
    _respaldar(cliente, codigo, {"n": 2}, version_base=1)
    assert cliente.post(RECUPERAR, json={"codigo": codigo}).json()["version_respaldo"] == 2


def test_codigo_invalido_con_version_base_da_401_y_no_409() -> None:
    cliente = _cliente()
    _crear(cliente)
    r = _respaldar(cliente, "ABCD-EFGH-JKMN-PQRS", {"n": 1}, version_base=7)
    assert r.status_code == 401
    assert r.json()["detalle"] == "Código de recuperación inválido o ausente."
    assert "version_actual" not in r.json()


def test_respaldos_simultaneos_con_la_misma_version_solo_uno_gana(bd: Session) -> None:
    cliente = _cliente()
    codigo = _crear(cliente).json()["codigo"]
    telefonos = 6

    def respaldar(n: int) -> int:
        return _respaldar(_cliente(), codigo, {"telefono": n}, version_base=0).status_code

    with ThreadPoolExecutor(max_workers=telefonos) as grupo:
        codigos = list(grupo.map(respaldar, range(telefonos)))
    assert sorted(codigos) == [200] + [409] * (telefonos - 1)
    version, respaldo = _estado(bd)
    assert version == 1 and set(respaldo) == {"telefono"}


# ---------------------------------------------------------------------------
# Cuotas por IP (429 con Retry-After)
# ---------------------------------------------------------------------------
def test_recuperar_admite_10_intentos_por_ip_en_15_minutos() -> None:
    cliente = _cliente("198.51.100.1")
    codigo = _crear(cliente).json()["codigo"]
    for n in range(10):
        # Se cuentan correctos y fallidos.
        cuerpo = {"codigo": codigo if n % 2 else "ABCD-EFGH-JKMN-PQRS"}
        assert cliente.post(RECUPERAR, json=cuerpo).status_code in (200, 404)
    bloqueado = cliente.post(RECUPERAR, json={"codigo": codigo})
    assert bloqueado.status_code == 429
    assert 1 <= int(bloqueado.headers["Retry-After"]) <= 15 * 60
    assert bloqueado.json()["detalle"] == "Demasiadas solicitudes. Intenta más tarde."
    # Otra IP no queda afectada.
    assert _cliente("198.51.100.2").post(RECUPERAR, json={"codigo": codigo}).status_code == 200


def test_crear_admite_10_por_ip_por_hora() -> None:
    cliente = _cliente("198.51.100.3")
    for _ in range(10):
        assert _crear(cliente).status_code == 201
    bloqueado = _crear(cliente)
    assert bloqueado.status_code == 429
    assert 1 <= int(bloqueado.headers["Retry-After"]) <= 3600
    assert _crear(_cliente("198.51.100.4")).status_code == 201


def test_la_cabecera_ip_cliente_no_se_acepta_si_no_viene_de_caddy() -> None:
    cliente = _cliente("198.51.100.5")
    for n in range(10):
        cabecera = {"X-IP-Cliente": f"192.0.2.{n}"}
        r = cliente.post(CREAR, json={"icono": "huala", "apodo": "Huala 1"}, headers=cabecera)
        assert r.status_code == 201
    # Las 10 contaron para la IP real de la conexion: suplantar la cabecera no evita el limite.
    otra = cliente.post(
        CREAR, json={"icono": "huala", "apodo": "Huala 1"}, headers={"X-IP-Cliente": "192.0.2.99"}
    )
    assert otra.status_code == 429


def test_la_cabecera_ip_cliente_se_usa_si_viene_del_proxy(monkeypatch: pytest.MonkeyPatch) -> None:
    from app import servicio_avatar

    monkeypatch.setattr(servicio_avatar, "_ips_proxy", lambda _nombre: {"172.18.0.9"})
    proxy = _cliente("172.18.0.9")
    for _ in range(10):
        assert _crear(proxy, apodo="Yeco 1").status_code == 201
    # Las 10 de la misma IP reenviada agotan su cuota...
    for _ in range(10):
        r = proxy.post(
            CREAR, json={"icono": "yeco", "apodo": "Yeco 2"}, headers={"X-IP-Cliente": "192.0.2.1"}
        )
        assert r.status_code == 201
    r = proxy.post(
        CREAR, json={"icono": "yeco", "apodo": "Yeco 3"}, headers={"X-IP-Cliente": "192.0.2.1"}
    )
    assert r.status_code == 429
    # ...sin afectar a otra IP detras del mismo proxy.
    r = proxy.post(
        CREAR, json={"icono": "yeco", "apodo": "Yeco 4"}, headers={"X-IP-Cliente": "192.0.2.2"}
    )
    assert r.status_code == 201


def test_la_memoria_de_cuotas_no_guarda_la_ip_en_claro() -> None:
    ip = "198.51.100.77"
    _cliente(ip).post(RECUPERAR, json={"codigo": "nada"})
    claves = list(limite_avatar._recuperaciones)
    assert claves and all(ip not in c for c in claves)
    assert all(re.fullmatch(r"[0-9a-f]{64}", c) for c in claves)


# ---------------------------------------------------------------------------
# Registros
# ---------------------------------------------------------------------------
def test_el_codigo_y_la_ip_no_aparecen_en_los_registros(caplog: pytest.LogCaptureFixture) -> None:
    ip = "198.51.100.88"
    cliente = _cliente(ip)
    with caplog.at_level(logging.DEBUG):
        codigo = _crear(cliente).json()["codigo"]
        cliente.put(
            RESPALDO, json={"version_contenido": 1, "respaldo": {"a": 1}}, headers=_bearer(codigo)
        )
        cliente.put(
            RESPALDO, json={"version_contenido": 1, "respaldo": [1]}, headers=_bearer(codigo)
        )
        cliente.post(RECUPERAR, json={"codigo": codigo.lower()})
        cliente.post(RECUPERAR, json={"codigo": "ZZZZ-ZZZZ-ZZZZ-ZZZZ"})
        cliente.delete(CREAR, headers=_bearer(codigo))
        cliente.delete(CREAR, headers=_bearer(codigo))
    registrado = caplog.text
    normalizado = codigo.replace("-", "")
    for secreto in (codigo, normalizado, codigo.lower(), "ZZZZ-ZZZZ-ZZZZ-ZZZZ", ip):
        assert secreto not in registrado
    huella = huella_codigo(codigo)
    assert huella is not None and huella not in registrado


# ---------------------------------------------------------------------------
# Contrato y panel
# ---------------------------------------------------------------------------
def test_openapi_documenta_las_rutas_del_avatar() -> None:
    esquema = app.openapi()
    rutas = esquema["paths"]
    assert set(rutas["/api/v1/avatares"]) == {"post", "delete"}
    assert set(rutas["/api/v1/avatares/respaldo"]) == {"put"}
    assert set(rutas["/api/v1/avatares/recuperar"]) == {"post"}
    assert rutas["/api/v1/avatares"]["delete"]["security"] == [{"codigoRecuperacion": []}]
    assert "codigo" not in esquema["components"]["schemas"]["AvatarRecuperado"]["properties"]
    put = rutas["/api/v1/avatares/respaldo"]["put"]
    assert {"200", "401", "409", "413", "422"} <= set(put["responses"])
    assert "version_base" in esquema["components"]["schemas"]["RespaldoEntrada"]["properties"]
    assert "version_base" not in esquema["components"]["schemas"]["RespaldoEntrada"]["required"]
    iconos = esquema["components"]["schemas"]["AvatarEntrada"]["properties"]["icono"]["enum"]
    assert iconos == ["huala", "garza", "martin_pescador", "perdiz", "turca", "yeco"]


def test_el_panel_no_expone_la_tabla_avatar(contexto_panel: Any) -> None:
    from app.modelos import Avatar

    vistas = contexto_panel.admin.views
    assert vistas
    assert all(getattr(v, "model", None) is not Avatar for v in vistas)
    assert not any("avatar" in str(getattr(v, "identity", "")).lower() for v in vistas)
