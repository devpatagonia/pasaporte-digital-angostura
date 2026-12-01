"""No fuga del contenido (parte 6b): el texto que se escribe en el borrador nunca llega a los
registros (pasaporte.*, sqladmin, uvicorn y la salida del proceso) ni a la auditoria, y ninguna
pagina muestra el texto de un error de la base (str(error), SQL, nombres de restricciones).
"""

import logging
import re
import secrets
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import servicio_contenido
from app.panel import vistas_contenido
from app.principal import app
from pruebas.conftest import ORIGEN_PANEL, _contexto_panel
from pruebas.contenido_ayuda import Entorno
from pruebas.panel_ayuda import auditoria_como_texto, ingresar

SIN_SQL = (
    "IntegrityError",
    "psycopg",
    "Traceback",
    "SELECT",
    "INSERT",
    "UPDATE ",
    "DETAIL",
    "duplicate key",
    "llave duplicada",
    "uq_",
    "ck_",
    "tg_",
)


@pytest.fixture
def clientes(entorno: Entorno) -> Iterator[dict[str, TestClient]]:
    registro = _contexto_panel().registro
    registro.vaciar()
    resultado = {}
    for actor in ("editor", "editor2", "publicador"):
        cliente = TestClient(
            app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
        )
        ingresar(cliente, getattr(entorno, actor).correo)
        resultado[actor] = cliente
    yield resultado
    for cliente in resultado.values():
        cliente.close()
    registro.vaciar()


def _huella(html: str) -> str:
    encontrada = re.search(r'name="huella" value="([0-9a-f]*)"', html)
    assert encontrada
    return encontrada[1]


def _sin_sql(html: str) -> None:
    for texto in SIN_SQL:
        assert texto not in html, texto


def test_el_contenido_no_llega_a_registros_ni_auditoria(
    entorno: Entorno,
    clientes: dict[str, TestClient],
    caplog: pytest.LogCaptureFixture,
    capfd: pytest.CaptureFixture[str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    marcador = f"MARCADOR6B{secrets.token_hex(6)}"
    editor, editor2, publicador = clientes["editor"], clientes["editor2"], clientes["publicador"]
    with caplog.at_level(logging.DEBUG):
        respuesta = editor.post("/admin/contenido/borrador/crear")
        pk = int(respuesta.headers["location"].rsplit("/", 1)[1])
        especie = {
            "codigo": "ESP-15",
            "nombre_comun": f"{marcador} común",
            "nombre_cientifico": f"{marcador} cientifico",
            "grupo": "fauna",
            "descripcion": f"{marcador}\r\ndescripción",
        }
        assert editor.post(f"/admin/contenido/especie/nueva/{pk}", data=especie).status_code == 303
        # Codigo repetido (comprobacion previa y, sin ella, la restriccion unica de la base).
        repetida = editor.post(f"/admin/contenido/especie/nueva/{pk}", data=especie)
        assert repetida.status_code == 409
        _sin_sql(repetida.text)
        monkeypatch.setattr(servicio_contenido, "_existe_codigo", lambda *_a: False)
        respaldo = editor.post(f"/admin/contenido/especie/nueva/{pk}", data=especie)
        monkeypatch.undo()
        assert respaldo.status_code == 409
        assert "Ya existe una especie con ese código en el borrador." in respaldo.text
        _sin_sql(respaldo.text)
        # Edicion de una estacion con el marcador, luego un conflicto de huella.
        ruta = f"/admin/contenido/estacion/editar/{pk}/EST-01"
        huella = _huella(editor.get(ruta).text)
        estacion = {
            "nombre": f"{marcador} n",
            "tema": "t",
            "orden": "1",
            "pos_x": "1",
            "pos_y": "1",
            "texto": marcador,
            "fuente": marcador,
            "licencia_imagen": marcador,
            "origen_imagen": marcador,
            "texto_alternativo": marcador,
            "especies": ["ESP-01", "ESP-02", "ESP-15"],
            "huella": huella,
        }
        assert editor.post(ruta, data=estacion).status_code == 303
        conflicto = editor2.post(ruta, data={**estacion, "nombre": f"{marcador} otro"})
        assert conflicto.status_code == 409
        _sin_sql(conflicto.text)
        # Campo invalido con el marcador, rechazo por rol con el marcador en el cuerpo.
        invalido = editor.post(ruta, data={**estacion, "nombre": marcador * 20})
        assert invalido.status_code == 422
        assert publicador.post(ruta, data=estacion).status_code == 403
        # Especie en uso; insignia con el marcador.
        en_uso = editor.post(
            f"/admin/contenido/especie/eliminar/{pk}/ESP-15",
            data={
                "huella": _huella(editor.get(f"/admin/contenido/especie/eliminar/{pk}/ESP-15").text)
            },
        )
        assert en_uso.status_code == 409
        insignia = {
            "codigo": "INS-05",
            "nombre": marcador,
            "descripcion": marcador,
            "tipo_regla": "estaciones_visitadas",
            "umbral": "99",
        }
        assert (
            editor.post(f"/admin/contenido/insignia/nueva/{pk}", data=insignia).status_code == 303
        )

        # Un error inesperado del servicio con el marcador en su texto: mensaje generico.
        def falla(*_a: object, **_k: object) -> None:
            raise RuntimeError(f"SELECT {marcador} FROM estacion")

        monkeypatch.setattr(vistas_contenido, "editar_insignia", falla)
        ruta_insignia = f"/admin/contenido/insignia/editar/{pk}/INS-05"
        datos = {**insignia, "huella": _huella(editor.get(ruta_insignia).text)}
        interno = editor.post(ruta_insignia, data=datos)
        assert interno.status_code == 500
        assert "No se pudo completar la acción por un error interno" in interno.text
        assert f"SELECT {marcador}" not in interno.text
        _sin_sql(interno.text)
        # Las paginas de lectura muestran el contenido (es el panel), pero nada mas.
        assert marcador in editor.get(f"/admin/contenido/details/{pk}").text

    salida = capfd.readouterr()
    registros = "\n".join(
        r.getMessage()
        for r in caplog.records
        if r.name.split(".")[0]
        in {"pasaporte", "app", "sqladmin", "uvicorn", "fastapi", "starlette"}
    )
    for texto in (registros, caplog.text, salida.out, salida.err, auditoria_como_texto(entorno.bd)):
        assert marcador not in texto
    assert "RuntimeError" in caplog.text  # el tipo si se registra


def test_publicar_no_filtra_el_contenido(
    entorno: Entorno,
    caplog: pytest.LogCaptureFixture,
    capfd: pytest.CaptureFixture[str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Parte 6c: ni los rechazos ni la publicacion copian el texto del contenido a mensajes,
    registros o auditoria (solo accion, entidad, id_version y resultado)."""
    from app import contenido as modulo_contenido
    from app.contenido import huella_version, leer_version
    from app.contenido_campos import DatosInsignia
    from app.servicio_contenido import (
        ErrorContenidoPanel,
        crear_borrador,
        crear_insignia,
    )
    from app.servicio_publicacion import publicar_borrador

    marcador = f"MARCADOR6C{secrets.token_hex(6)}"
    bd = entorno.bd
    mensajes: list[str] = []
    with caplog.at_level(logging.DEBUG):
        pk = crear_borrador(bd, entorno.editor.id_usuario)
        mal = DatosInsignia(marcador, marcador, "recorrido_completo", 3)  # incompleto
        crear_insignia(bd, entorno.editor.id_usuario, pk, "INS-09", mal)

        def huella() -> str:
            bd.rollback()
            contenido = leer_version(bd, pk)
            assert contenido is not None
            return huella_version(contenido)

        intentos = [
            (entorno.editor.id_usuario, huella()),  # rol
            (entorno.publicador.id_usuario, "0" * 64),  # huella vieja
            (entorno.publicador.id_usuario, huella()),  # incompleto
        ]
        for actor, revisada in intentos:
            with pytest.raises(ErrorContenidoPanel) as error:
                publicar_borrador(bd, actor, pk, revisada)
            mensajes.append(error.value.mensaje)
        bd.execute(
            text("UPDATE insignia SET umbral = 8 WHERE id_version = :v AND codigo = 'INS-09'"),
            {"v": pk},
        )
        bd.commit()
        with monkeypatch.context() as m:
            m.setattr(modulo_contenido, "TAMANO_MAXIMO_PAQUETE", 10)
            with pytest.raises(ErrorContenidoPanel) as error:
                publicar_borrador(bd, entorno.publicador.id_usuario, pk, huella())
            mensajes.append(error.value.mensaje)
        publicar_borrador(bd, entorno.publicador.id_usuario, pk, huella())

    salida = capfd.readouterr()
    for texto in (
        *mensajes,
        caplog.text,
        salida.out,
        salida.err,
        auditoria_como_texto(entorno.bd),
    ):
        assert marcador not in texto
