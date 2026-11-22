"""POST /api/v1/eventos: idempotencia (RNF04), RN01, RN02, RN05 en la base y rechazos (C5)."""

import logging
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.modelos import EventoSincronizacion, RespuestaDesafio
from pruebas.conftest import SesionPrueba, conteos, nuevo_token


def _estado(bd: Session, uuid_evento: str) -> tuple[str, str | None] | None:
    bd.rollback()
    fila = bd.get(EventoSincronizacion, uuid.UUID(uuid_evento))
    return None if fila is None else (fila.estado, fila.motivo_rechazo)


def _instantanea(bd: Session, uuid_sesion: str) -> dict[str, list[tuple]]:
    """Contenido completo de las tablas de visita de una sesion (para comparar reenvios)."""
    bd.rollback()
    consultas = {
        "evento": "SELECT uuid_evento, tipo, carga::text, ocurrido_en, recibido_en, estado, "
        "motivo_rechazo FROM evento_sincronizacion WHERE uuid_sesion = :u ORDER BY uuid_evento",
        "visita": "SELECT * FROM visita_estacion WHERE uuid_sesion = :u ORDER BY uuid_evento",
        "respuesta": "SELECT * FROM respuesta_desafio WHERE uuid_sesion = :u ORDER BY uuid_evento",
        "insignia": "SELECT * FROM insignia_obtenida WHERE uuid_sesion = :u ORDER BY uuid_evento",
    }
    return {
        nombre: [tuple(f) for f in bd.execute(text(sql), {"u": uuid_sesion})]
        for nombre, sql in consultas.items()
    }


# ---------------------------------------------------------------------------
# Lote valido e idempotencia
# ---------------------------------------------------------------------------
def test_lote_valido_se_acepta_y_crea_las_filas(sesion: SesionPrueba, bd: Session) -> None:
    eventos = [
        sesion.visita("EST-01", "qr"),
        sesion.respuesta("EST-01", 2, True),  # incorrecta
        sesion.respuesta("EST-01", 1, False),  # reintento correcto (practica)
        sesion.visita("EST-02", "manual"),
        sesion.visita("EST-03", "qr"),
        sesion.insignia("INS-01"),
        sesion.cierre(),
    ]
    respuesta = sesion.enviar(eventos)
    assert respuesta.status_code == 200
    assert respuesta.json() == {
        "aceptados": [e["uuid_evento"] for e in eventos],
        "rechazados": [],
    }
    assert conteos(bd, sesion.uuid) == {
        "evento_sincronizacion": 7,
        "visita_estacion": 3,
        "respuesta_desafio": 2,
        "insignia_obtenida": 1,
    }
    # es_correcta la recalcula el servidor desde la opcion (no viaja en la carga).
    respuestas = bd.scalars(
        select(RespuestaDesafio).where(RespuestaDesafio.uuid_sesion == uuid.UUID(sesion.uuid))
    ).all()
    por_evento = {str(r.uuid_evento): r for r in respuestas}
    assert por_evento[eventos[1]["uuid_evento"]].es_correcta is False
    assert por_evento[eventos[1]["uuid_evento"]].es_primer_intento is True
    assert por_evento[eventos[2]["uuid_evento"]].es_correcta is True
    assert por_evento[eventos[2]["uuid_evento"]].es_primer_intento is False


def test_uuid_duplicado_dentro_del_lote_cuenta_como_aceptado_una_sola_fila(
    sesion: SesionPrueba, bd: Session
) -> None:
    visita = sesion.visita("EST-04")
    respuesta = sesion.enviar([visita, visita])
    assert respuesta.status_code == 200
    assert respuesta.json() == {
        "aceptados": [visita["uuid_evento"], visita["uuid_evento"]],
        "rechazados": [],
    }
    assert conteos(bd, sesion.uuid)["evento_sincronizacion"] == 1
    assert conteos(bd, sesion.uuid)["visita_estacion"] == 1


def test_reintento_del_mismo_lote_da_el_mismo_resultado_y_ninguna_fila_nueva(
    sesion: SesionPrueba, bd: Session
) -> None:
    eventos = [
        sesion.visita("EST-01"),
        sesion.respuesta("EST-01", 1, True),
        sesion.visita("EST-99"),  # rechazado y guardado
        sesion.respuesta("EST-01", 3, True),  # rechazado por RN05 y guardado
        {"tipo": "desconocido", "uuid_evento": str(uuid.uuid4())},  # rechazado, no guardado
        sesion.insignia("INS-02"),
    ]
    primera = sesion.enviar(eventos)
    assert primera.status_code == 200
    antes = _instantanea(bd, sesion.uuid)

    segunda = sesion.enviar(eventos)
    assert segunda.status_code == 200
    assert segunda.json() == primera.json()
    assert _instantanea(bd, sesion.uuid) == antes
    assert len(primera.json()["aceptados"]) == 3
    assert len(primera.json()["rechazados"]) == 3


def test_lote_de_200_eventos_se_acepta(sesion: SesionPrueba, bd: Session) -> None:
    eventos = [sesion.cierre() for _ in range(200)]
    respuesta = sesion.enviar(eventos)
    assert respuesta.status_code == 200
    assert len(respuesta.json()["aceptados"]) == 200
    assert conteos(bd, sesion.uuid)["evento_sincronizacion"] == 200


# ---------------------------------------------------------------------------
# Eventos invalidos dentro de un lote valido
# ---------------------------------------------------------------------------
def test_evento_invalido_se_rechaza_solo_sin_tumbar_el_lote(
    sesion: SesionPrueba, bd: Session
) -> None:
    buena_1 = sesion.visita("EST-05")
    mala = sesion.visita("EST-06", metodo="nfc")  # metodo no permitido
    buena_2 = sesion.visita("EST-07")
    respuesta = sesion.enviar([buena_1, mala, buena_2])

    assert respuesta.status_code == 200
    datos = respuesta.json()
    assert datos["aceptados"] == [buena_1["uuid_evento"], buena_2["uuid_evento"]]
    assert len(datos["rechazados"]) == 1
    assert datos["rechazados"][0]["uuid"] == mala["uuid_evento"]
    assert datos["rechazados"][0]["motivo"].startswith("Evento inválido:")
    assert "carga.metodo" in datos["rechazados"][0]["motivo"]
    # Carga invalida: no se guarda.
    assert _estado(bd, mala["uuid_evento"]) is None
    assert conteos(bd, sesion.uuid)["visita_estacion"] == 2


def test_tipo_desconocido_se_rechaza_y_no_se_guarda(sesion: SesionPrueba, bd: Session) -> None:
    desconocido = sesion.evento("foto_tomada", {"archivo": "x.jpg"})
    no_objeto = "texto suelto"
    valido = sesion.cierre()
    respuesta = sesion.enviar([desconocido, no_objeto, valido])
    assert respuesta.status_code == 200
    assert respuesta.json() == {
        "aceptados": [valido["uuid_evento"]],
        "rechazados": [
            {"uuid": desconocido["uuid_evento"], "motivo": "Tipo de evento desconocido."},
            {"uuid": None, "motivo": "El evento debe ser un objeto JSON."},
        ],
    }
    assert _estado(bd, desconocido["uuid_evento"]) is None
    assert conteos(bd, sesion.uuid)["evento_sincronizacion"] == 1


@pytest.mark.parametrize(
    "alterar",
    [
        lambda e: e["carga"].update(nombre="Ana"),  # RNF09: dato extra en la carga
        lambda e: e.update(ip="10.0.0.1"),  # dato extra en el evento
        lambda e: e["carga"].update(tipo="cierre_sesion"),  # carga.tipo distinto de tipo
        lambda e: e.update(ocurrido_en="2026-11-17T12:00:00"),  # sin zona horaria
        lambda e: e.update(uuid_evento="no-es-uuid"),
        lambda e: e["carga"].update(es_primer_intento="si"),
        lambda e: e["carga"].update(orden_opcion="1"),
    ],
)
def test_carga_invalida_se_rechaza_sin_guardarse(
    sesion: SesionPrueba, bd: Session, alterar
) -> None:
    evento = sesion.respuesta("EST-02", 1, True)
    alterar(evento)
    respuesta = sesion.enviar([evento])
    assert respuesta.status_code == 200
    assert respuesta.json()["aceptados"] == []
    assert respuesta.json()["rechazados"][0]["motivo"].startswith("Evento inválido:")
    assert conteos(bd, sesion.uuid)["evento_sincronizacion"] == 0


# ---------------------------------------------------------------------------
# Reglas de negocio en la base (RN02, RN05) y codigos inexistentes (C1, C5)
# ---------------------------------------------------------------------------
def test_primer_intento_repetido_se_rechaza_rn05(sesion: SesionPrueba, bd: Session) -> None:
    primero = sesion.respuesta("EST-03", 2, True)
    assert sesion.enviar([primero]).json()["aceptados"] == [primero["uuid_evento"]]

    # Otro evento que tambien dice ser primer intento del mismo desafio (otro lote).
    repetido = sesion.respuesta("EST-03", 1, True)
    reintento = sesion.respuesta("EST-03", 1, False)
    respuesta = sesion.enviar([repetido, reintento])
    assert respuesta.status_code == 200
    motivo = "Ya hay un primer intento para el desafío de la estación EST-03 en esta sesión (RN05)."
    assert respuesta.json() == {
        "aceptados": [reintento["uuid_evento"]],
        "rechazados": [{"uuid": repetido["uuid_evento"], "motivo": motivo}],
    }
    assert _estado(bd, repetido["uuid_evento"]) == ("rechazado", motivo)
    primeros = bd.execute(
        text("SELECT count(*) FROM respuesta_desafio WHERE uuid_sesion = :u AND es_primer_intento"),
        {"u": sesion.uuid},
    ).scalar_one()
    assert primeros == 1


def test_visita_repetida_se_rechaza_rn02(sesion: SesionPrueba, bd: Session) -> None:
    primera = sesion.visita("EST-02", "qr")
    segunda = sesion.visita("EST-02", "manual")  # otro uuid, misma estacion
    respuesta = sesion.enviar([primera, segunda])
    motivo = "La estación EST-02 ya fue visitada en esta sesión (RN02)."
    assert respuesta.json() == {
        "aceptados": [primera["uuid_evento"]],
        "rechazados": [{"uuid": segunda["uuid_evento"], "motivo": motivo}],
    }
    assert _estado(bd, segunda["uuid_evento"]) == ("rechazado", motivo)
    assert conteos(bd, sesion.uuid)["visita_estacion"] == 1


def test_insignia_repetida_se_rechaza(sesion: SesionPrueba, bd: Session) -> None:
    primera = sesion.insignia("INS-03")
    segunda = sesion.insignia("INS-03")
    respuesta = sesion.enviar([primera, segunda])
    assert respuesta.json()["aceptados"] == [primera["uuid_evento"]]
    assert respuesta.json()["rechazados"] == [
        {
            "uuid": segunda["uuid_evento"],
            "motivo": "La insignia INS-03 ya fue obtenida en esta sesión.",
        }
    ]
    assert conteos(bd, sesion.uuid)["insignia_obtenida"] == 1


@pytest.mark.parametrize(
    ("crear", "motivo"),
    [
        (lambda s: s.visita("EST-99"), "La estación EST-99 no existe en la versión 3."),
        (lambda s: s.respuesta("EST-42", 1, True), "La estación EST-42 no existe en la versión 3."),
        (lambda s: s.respuesta("EST-08", 1, True), "La estación EST-08 no tiene desafío."),
        (
            lambda s: s.respuesta("EST-01", 9, True),
            "La opción 9 no existe en el desafío de la estación EST-01.",
        ),
        (lambda s: s.insignia("INS-99"), "La insignia INS-99 no existe en la versión 3."),
    ],
)
def test_codigo_inexistente_se_rechaza_y_se_guarda_con_su_motivo(
    sesion: SesionPrueba, bd: Session, crear, motivo: str
) -> None:
    evento = crear(sesion)
    respuesta = sesion.enviar([evento])
    assert respuesta.status_code == 200
    assert respuesta.json() == {
        "aceptados": [],
        "rechazados": [{"uuid": evento["uuid_evento"], "motivo": motivo}],
    }
    assert _estado(bd, evento["uuid_evento"]) == ("rechazado", motivo)
    filas = conteos(bd, sesion.uuid)
    assert filas["evento_sincronizacion"] == 1
    assert filas["visita_estacion"] + filas["respuesta_desafio"] + filas["insignia_obtenida"] == 0


def test_reenvio_de_un_evento_rechazado_devuelve_el_mismo_motivo(
    sesion: SesionPrueba, bd: Session
) -> None:
    evento = sesion.insignia("INS-77")
    primera = sesion.enviar([evento]).json()
    segunda = sesion.enviar([evento]).json()
    assert primera == segunda
    assert segunda["rechazados"] == [
        {"uuid": evento["uuid_evento"], "motivo": "La insignia INS-77 no existe en la versión 3."}
    ]
    assert conteos(bd, sesion.uuid)["evento_sincronizacion"] == 1


# ---------------------------------------------------------------------------
# Otra sesion
# ---------------------------------------------------------------------------
def test_evento_de_otra_sesion_se_rechaza_sin_guardarse(
    sesion: SesionPrueba, otra_sesion: SesionPrueba, bd: Session
) -> None:
    ajeno = otra_sesion.visita("EST-01")  # lleva el uuid_sesion de la otra sesion
    propio = sesion.visita("EST-01")
    respuesta = sesion.enviar([ajeno, propio])  # con el token de `sesion`
    assert respuesta.json() == {
        "aceptados": [propio["uuid_evento"]],
        "rechazados": [
            {"uuid": ajeno["uuid_evento"], "motivo": "El evento pertenece a otra sesión."}
        ],
    }
    assert _estado(bd, ajeno["uuid_evento"]) is None
    assert conteos(bd, otra_sesion.uuid)["evento_sincronizacion"] == 0


def test_uuid_evento_existente_en_otra_sesion_se_rechaza_sin_escribir(
    sesion: SesionPrueba, otra_sesion: SesionPrueba, bd: Session
) -> None:
    original = otra_sesion.visita("EST-05")
    assert otra_sesion.enviar([original]).json()["aceptados"] == [original["uuid_evento"]]
    antes_otra = _instantanea(bd, otra_sesion.uuid)

    # La sesion propia envia un evento suyo, pero con el mismo uuid_evento.
    copia = sesion.visita("EST-05", uuid_evento=original["uuid_evento"])
    respuesta = sesion.enviar([copia])
    assert respuesta.json() == {
        "aceptados": [],
        "rechazados": [
            {
                "uuid": original["uuid_evento"],
                "motivo": "El uuid_evento ya está registrado en otra sesión.",
            }
        ],
    }
    assert conteos(bd, sesion.uuid) == dict.fromkeys(conteos(bd, sesion.uuid), 0)
    assert _instantanea(bd, otra_sesion.uuid) == antes_otra


# ---------------------------------------------------------------------------
# Autenticacion y tamano del lote
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    "cabeceras",
    [
        {},
        {"Authorization": "Bearer "},
        {"Authorization": "Bearer corto"},
        {"Authorization": f"Basic {nuevo_token()}"},
        {"Authorization": f"Bearer {nuevo_token()}"},  # formato valido, no registrado
    ],
)
def test_token_invalido_responde_401(
    sesion: SesionPrueba, cliente: TestClient, bd: Session, cabeceras: dict[str, str]
) -> None:
    respuesta = cliente.post(
        "/api/v1/eventos", json={"eventos": [sesion.cierre()]}, headers=cabeceras
    )
    assert respuesta.status_code == 401
    assert respuesta.headers["www-authenticate"] == "Bearer"
    assert respuesta.json()["detalle"] == "Credencial de sesión inválida o ausente."
    assert conteos(bd, sesion.uuid)["evento_sincronizacion"] == 0


def test_lote_de_201_eventos_responde_413(sesion: SesionPrueba, bd: Session) -> None:
    respuesta = sesion.enviar([sesion.cierre() for _ in range(201)])
    assert respuesta.status_code == 413
    assert respuesta.json()["detalle"] == "El lote supera el máximo de 200 eventos."
    assert conteos(bd, sesion.uuid)["evento_sincronizacion"] == 0


@pytest.mark.parametrize("cuerpo", [{"eventos": []}, {}, [], {"eventos": [], "extra": 1}])
def test_lote_vacio_o_mal_formado_responde_422(sesion: SesionPrueba, cliente, cuerpo) -> None:
    respuesta = cliente.post(
        "/api/v1/eventos", json=cuerpo, headers={"Authorization": f"Bearer {sesion.token}"}
    )
    assert respuesta.status_code == 422
    assert respuesta.json()["detalle"]


def test_el_token_nunca_aparece_en_los_registros(
    sesion: SesionPrueba, cliente: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.DEBUG):
        sesion.enviar([sesion.visita("EST-01")])
        cliente.post("/api/v1/eventos", json={"eventos": []}, headers={"Authorization": "x"})
    assert sesion.token not in caplog.text
