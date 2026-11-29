"""HU14 / CP-12 contra PostgreSQL real."""

import logging
from concurrent.futures import ThreadPoolExecutor, TimeoutError
from threading import Event
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update
from starlette.applications import Starlette
from starlette.routing import Route

from app import limite_borrado, rutas
from app.modelos import RegistroAuditoria, SesionVisita
from app.panel.middlewares import ErroresPanel
from app.principal import app
from app.seguridad import hash_token
from app.servicio_indicadores import KPI_04, OCULTO, Mes, calcular_en_transaccion, suprimir
from pruebas.conftest import SesionPrueba, conteos, nuevo_token
from pruebas.indicadores_ayuda import Datos, en_chile, periodo, vaciar


def _borrar(sesion, token=None):
    return sesion.cliente.delete(
        f"/api/v1/sesiones/{sesion.uuid}",
        headers={"Authorization": f"Bearer {token or sesion.token}"},
    )


def test_borra_en_cascada_y_permite_repetir_sin_auditar(bd, sesion, otra_sesion):
    eventos = [
        sesion.visita(),
        sesion.respuesta("EST-01", 1, True),
        sesion.insignia(),
        sesion.visita("EST-99"),
    ]
    resultado = sesion.enviar(eventos).json()
    assert len(resultado["aceptados"]) == 3
    assert len(resultado["rechazados"]) == 1
    assert all(conteos(bd, sesion.uuid).values())
    auditorias = bd.scalar(select(func.count()).select_from(RegistroAuditoria))
    primera = _borrar(sesion)
    repetida = _borrar(sesion)
    assert (primera.status_code, primera.content) == (204, b"")
    assert (repetida.status_code, repetida.content) == (204, b"")
    assert not any(conteos(bd, sesion.uuid).values())
    assert bd.get(SesionVisita, UUID(sesion.uuid)) is None
    assert bd.get(SesionVisita, UUID(otra_sesion.uuid)) is not None
    assert sesion.enviar([sesion.visita()]).status_code == 401
    assert bd.scalar(select(func.count()).select_from(RegistroAuditoria)) == auditorias


def test_autenticacion_y_uuid(bd, sesion, otra_sesion):
    ruta = f"/api/v1/sesiones/{sesion.uuid}"
    for cabeceras in ({}, {"Authorization": "Bearer invalido"}):
        respuesta = sesion.cliente.delete(ruta, headers=cabeceras)
        assert respuesta.status_code == 401
        assert respuesta.headers["WWW-Authenticate"] == "Bearer"
    assert _borrar(sesion, otra_sesion.token).status_code == 401
    assert sesion.cliente.delete("/api/v1/sesiones/invalido").status_code == 422
    assert bd.get(SesionVisita, UUID(sesion.uuid)) is not None


def test_limites_y_expiracion(cliente, monkeypatch):
    ahora = 100.0
    monkeypatch.setattr(limite_borrado, "monotonic", lambda: ahora)
    monkeypatch.setattr(limite_borrado, "_solicitudes", limite_borrado.deque())
    monkeypatch.setattr(limite_borrado, "MAXIMO_GLOBAL", 6)
    ruta = f"/api/v1/sesiones/{uuid4()}"
    cabeceras = {"Authorization": f"Bearer {nuevo_token()}"}
    for _ in range(5):
        assert cliente.delete(ruta, headers=cabeceras).status_code == 204
    respuesta = cliente.delete(ruta, headers=cabeceras)
    assert (respuesta.status_code, respuesta.headers["Retry-After"]) == (429, "60")
    assert cliente.delete(ruta).status_code == 401
    assert len(limite_borrado._solicitudes) == 5
    assert (
        cliente.delete(ruta, headers={"Authorization": f"Bearer {nuevo_token()}"}).status_code
        == 204
    )
    respuesta = cliente.delete(ruta, headers={"Authorization": f"Bearer {nuevo_token()}"})
    assert (respuesta.status_code, respuesta.headers["Retry-After"]) == (429, "60")
    assert cliente.delete(ruta).status_code == 401
    ahora += 60
    assert cliente.delete(ruta, headers=cabeceras).status_code == 204


def test_cabeceras_mal_formadas_no_ocupan_cupo(cliente, monkeypatch):
    monkeypatch.setattr(limite_borrado, "_solicitudes", limite_borrado.deque())
    monkeypatch.setattr(limite_borrado, "MAXIMO_GLOBAL", 1)
    ruta = f"/api/v1/sesiones/{uuid4()}"
    for cabecera in ("Basic secreto", "Bearer corto"):
        assert cliente.delete(ruta, headers={"Authorization": cabecera}).status_code == 401
    assert not limite_borrado._solicitudes
    cabeceras = {"Authorization": f"Bearer {nuevo_token()}"}
    assert cliente.delete(ruta, headers=cabeceras).status_code == 204
    assert cliente.delete(ruta, headers={"Authorization": "Bearer corto"}).status_code == 401


def test_fallos_inesperados_registran_la_plantilla_sin_uuid(caplog, capfd, monkeypatch):
    centinela = uuid4()

    def fallar(*_args):
        raise RuntimeError(str(centinela))

    monkeypatch.setattr(rutas, "limitar_borrado", fallar)

    async def visitar(request):
        fallar(request.path_params["uuid"])

    panel = Starlette(routes=[Route("/visitas/{uuid}", visitar)])
    # HTTPX es el cliente de prueba y registra sus propias URLs en INFO.
    caplog.set_level(logging.WARNING, logger="httpx2")
    with caplog.at_level(logging.DEBUG):
        cliente = TestClient(app)
        cabeceras = {"Authorization": f"Bearer {nuevo_token()}"}
        respuesta = cliente.delete(f"/api/v1/sesiones/{centinela}", headers=cabeceras)
        assert respuesta.status_code == 500
        respuesta_panel = TestClient(ErroresPanel(panel)).get(f"/visitas/{centinela}")
        assert respuesta_panel.status_code == 500
    salida = capfd.readouterr()
    for canal in (caplog.text, salida.out, salida.err, respuesta.text, respuesta_panel.text):
        assert str(centinela) not in canal
    assert "DELETE /api/v1/sesiones/{uuid}" in caplog.text
    assert "GET /visitas/{uuid}" in caplog.text


def test_fallo_revierte_y_el_registro_no_incluye_datos(bd, sesion, caplog, monkeypatch):
    def fallar(conexion, uuid, huella):
        conexion.delete(conexion.get(SesionVisita, uuid))
        conexion.flush()
        raise RuntimeError(f"{uuid} {sesion.token} {huella}")

    monkeypatch.setattr(rutas, "borrar_sesion", fallar)
    respuesta = _borrar(sesion)
    assert respuesta.status_code == 500
    registros = [r.getMessage() for r in caplog.records if r.name == "pasaporte.api"]
    assert registros == ["Error de borrado de sesión: RuntimeError"]
    assert all(
        valor not in respuesta.text
        for valor in (sesion.uuid, sesion.token, hash_token(sesion.token))
    )
    assert bd.get(SesionVisita, UUID(sesion.uuid)) is not None


def test_canales_de_registro_api_no_exponen_uuid_token_ni_huella(
    bd, sesion, otra_sesion, caplog, capfd, monkeypatch
):
    """Comprueba ausencia de UUID, token y huella en logging, stdout, stderr y respuestas API.

    Esta prueba valida la capa de aplicación (FastAPI/Uvicorn). El comportamiento de Caddy en
    ejecución —incluida la excepción documentada de la cabecera Location en la redirección
    HTTP a HTTPS— se verifica aparte contra el stack levantado.
    """
    uuid_centinela = sesion.uuid
    token_sesion = sesion.token
    huella_sesion = hash_token(token_sesion)
    token_ajeno = otra_sesion.token
    huella_ajena = hash_token(token_ajeno)
    token_malo = "token-mal-formado-centinela-123"
    uuid_invalido = "uuid-invalido-centinela"
    ruta = f"/api/v1/sesiones/{uuid_centinela}"

    # HTTPX es el cliente de prueba y registra sus propias URLs en INFO.
    caplog.set_level(logging.WARNING, logger="httpx2")
    capfd.readouterr()
    respuestas = []
    with caplog.at_level(logging.DEBUG):
        # 422: UUID mal formado con credencial válida de otra sesión.
        r_422 = sesion.cliente.delete(
            f"/api/v1/sesiones/{uuid_invalido}",
            headers={"Authorization": f"Bearer {token_ajeno}"},
        )
        assert r_422.status_code == 422
        respuestas.append(r_422)

        # 401: sin cabecera, cabecera mal formada y credencial de otra sesión.
        r_401 = [
            sesion.cliente.delete(ruta),
            sesion.cliente.delete(ruta, headers={"Authorization": f"Bearer {token_malo}"}),
            _borrar(sesion, token_ajeno),
        ]
        assert [r.status_code for r in r_401] == [401, 401, 401]
        respuestas.extend(r_401)

        # 429: límite excedido sobre una sesión inexistente con el mismo token ajeno.
        monkeypatch.setattr(limite_borrado, "_solicitudes", limite_borrado.deque())
        monkeypatch.setattr(limite_borrado, "MAXIMO_GLOBAL", 1)
        ruta_ausente = f"/api/v1/sesiones/{uuid4()}"
        assert (
            sesion.cliente.delete(
                ruta_ausente, headers={"Authorization": f"Bearer {token_ajeno}"}
            ).status_code
            == 204
        )
        r_429 = sesion.cliente.delete(ruta, headers={"Authorization": f"Bearer {token_ajeno}"})
        assert r_429.status_code == 429
        respuestas.append(r_429)

        # 500: excepción con UUID, token y huella en borrar_sesion.
        monkeypatch.setattr(limite_borrado, "_solicitudes", limite_borrado.deque())
        monkeypatch.setattr(limite_borrado, "MAXIMO_GLOBAL", 600)
        borrar_real = rutas.borrar_sesion

        def fallar_una_vez(_bd, _uuid, huella):
            raise RuntimeError(f"fuga {uuid_centinela} {token_sesion} {huella}")

        monkeypatch.setattr(rutas, "borrar_sesion", fallar_una_vez)
        r_500 = _borrar(sesion)
        assert r_500.status_code == 500
        respuestas.append(r_500)

        # 204: borrado real y repetición idempotente.
        monkeypatch.setattr(rutas, "borrar_sesion", borrar_real)
        r_204 = _borrar(sesion)
        r_204_rep = _borrar(sesion)
        assert (r_204.status_code, r_204_rep.status_code) == (204, 204)
        respuestas.extend([r_204, r_204_rep])

    salida = capfd.readouterr()
    canales = [
        caplog.text,
        salida.out,
        salida.err,
        *(r.text for r in respuestas),
        *(f"{k}: {v}" for r in respuestas for k, v in r.headers.items()),
    ]
    sensibles = (
        uuid_centinela,
        uuid_invalido,
        token_sesion,
        huella_sesion,
        token_ajeno,
        huella_ajena,
        token_malo,
    )
    for canal in canales:
        for secreto in sensibles:
            assert secreto not in canal
    assert bd.get(SesionVisita, UUID(uuid_centinela)) is None


def test_delete_espera_al_lote_y_borra_sus_eventos(bd, sesion, monkeypatch):
    entro_lote, liberar_lote, entro_delete = Event(), Event(), Event()
    procesar = rutas.procesar_lote
    borrar = rutas.borrar_sesion

    def esperar_lote(*args):
        entro_lote.set()
        assert liberar_lote.wait(5)
        return procesar(*args)

    def avisar_delete(*args):
        entro_delete.set()
        return borrar(*args)

    monkeypatch.setattr(rutas, "procesar_lote", esperar_lote)
    monkeypatch.setattr(rutas, "borrar_sesion", avisar_delete)
    with ThreadPoolExecutor(max_workers=2) as hilos:
        lote = hilos.submit(sesion.enviar, [sesion.visita()])
        try:
            assert entro_lote.wait(5)
            peticion = hilos.submit(_borrar, sesion)
            assert entro_delete.wait(5)
            with pytest.raises(TimeoutError):
                peticion.result(timeout=0.2)
        finally:
            liberar_lote.set()
        assert lote.result(timeout=5).status_code == 200
        assert peticion.result(timeout=5).status_code == 204
    assert not any(conteos(bd, sesion.uuid).values())


def test_indicadores_del_mes_reflejan_el_borrado(bd, cliente):
    vaciar(bd)
    try:
        datos = Datos(bd)
        datos.version()
        sesiones = [SesionPrueba(cliente, 101) for _ in range(5)]
        mes = periodo(Mes(2026, 11))
        for sesion in sesiones:
            assert sesion.enviar([sesion.visita()]).status_code == 200
        # El indicador usa el mes de creacion de la sesion, fijado para esta prueba.
        bd.execute(update(SesionVisita).values(creada_en=en_chile(2026, 11, 17)))
        bd.commit()
        antes = calcular_en_transaccion(bd, mes)
        assert antes.kpi04["EST-01"].numerador == 5
        assert suprimir(antes, mes).sesiones == 5
        assert _borrar(sesiones[0]).status_code == 204
        despues = calcular_en_transaccion(bd, mes)
        assert despues.kpi04["EST-01"].numerador == 4
        publicado = suprimir(despues, mes)
        assert publicado.sesiones is None
        assert next(f for f in publicado.de(KPI_04) if f.estacion == "EST-01").estado == OCULTO
    finally:
        vaciar(bd)
