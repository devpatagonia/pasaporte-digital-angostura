"""Gestion de imagenes en el panel (HU16, HU17, RNF09, RNF12) y tope total de 80 MB."""

import io
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import text

from app import contenido as modulo_contenido
from app.contenido import leer_version
from app.imagenes import validar_y_sanear
from app.principal import app
from pruebas.conftest import ORIGEN_PANEL, _contexto_panel
from pruebas.contenido_ayuda import IMAGEN, Entorno, auditoria
from pruebas.panel_ayuda import ingresar
from pruebas.test_imagenes import _jpeg_con_gps, _png_bomba_dimensiones, _png_ruido_pesado
from pruebas.test_panel_contenido import _borrador, _formulario_estacion

ACTORES = ("editor", "publicador", "administrador", "encargado")


@pytest.fixture
def clientes(entorno: Entorno) -> Iterator[dict[str, TestClient]]:
    registro = _contexto_panel().registro
    registro.vaciar()
    resultado = {}
    for actor in ACTORES:
        cliente = TestClient(
            app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
        )
        ingresar(cliente, getattr(entorno, actor).correo)
        resultado[actor] = cliente
    yield resultado
    for cliente in resultado.values():
        cliente.close()
    registro.vaciar()


def _png_color(color: tuple[int, int, int]) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 48), color).save(buf, format="PNG")
    return buf.getvalue()


def _formulario_especie_basico(html: str) -> dict[str, str]:
    import re

    datos: dict[str, str] = {}
    for nombre, valor in re.findall(r'<input[^>]*name="([^"]+)"[^>]*value="([^"]*)"', html):
        datos[nombre] = valor.replace("&#34;", '"').replace("&amp;", "&")
    for nombre, valor in re.findall(
        r'<textarea[^>]*name="([^"]+)"[^>]*>(.*?)</textarea>', html, re.S
    ):
        datos[nombre] = valor.replace("&#34;", '"').replace("&amp;", "&").replace("&#39;", "'")
    grupo = re.search(r'<option value="([^"]+)" selected', html)
    if grupo:
        datos["grupo"] = grupo.group(1)
    datos.pop("quitar_imagen", None)
    return datos


def test_flujo_completo_subir_deduplicar_revisar_publicar_reemplazar_y_quitar(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(entorno, clientes)
    crudo_jpeg = _jpeg_con_gps()
    esperada = validar_y_sanear(crudo_jpeg)

    # 1. Editor sube JPEG con GPS en EST-01.
    html_est = clientes["editor"].get(f"/admin/contenido/estacion/editar/{pk}/EST-01").text
    datos_est = _formulario_estacion(html_est)
    datos_est["licencia_imagen"] = "[PRUEBA] CC BY 4.0"
    datos_est["origen_imagen"] = "[PRUEBA] Centro de Visitantes Angostura"
    datos_est["texto_alternativo"] = "[PRUEBA] Embalse Angostura rodeado de bosque nativo"
    r_subir = clientes["editor"].post(
        f"/admin/contenido/estacion/editar/{pk}/EST-01",
        data=datos_est,
        files={"archivo_imagen": ("embalse.jpg", crudo_jpeg, "image/jpeg")},
    )
    assert r_subir.status_code == 303, r_subir.text

    # Auditoria registrada en la misma transaccion (RN10).
    assert any(
        accion == "editar" and entidad == "estacion" and id_ent == f"{pk}:EST-01" and res == "exito"
        for _, accion, entidad, id_ent, res in auditoria(entorno.bd)
    )

    # 2. Deduplicacion: editor sube la MISMA imagen en ESP-01 -> 1 sola fila en imagen_contenido.
    html_esp = clientes["editor"].get(f"/admin/contenido/especie/editar/{pk}/ESP-01").text
    datos_esp = _formulario_especie_basico(html_esp)
    datos_esp["licencia_imagen"] = "[PRUEBA] CC BY 4.0"
    datos_esp["origen_imagen"] = "[PRUEBA] Arboretum Angostura"
    datos_esp["texto_alternativo"] = "[PRUEBA] Hoja de roble nativo en el Arboretum"
    r_esp = clientes["editor"].post(
        f"/admin/contenido/especie/editar/{pk}/ESP-01",
        data=datos_esp,
        files={"archivo_imagen": ("roble.jpg", crudo_jpeg, "image/jpeg")},
    )
    assert r_esp.status_code == 303, r_esp.text

    entorno.bd.rollback()
    # Deduplicacion: v3 ya tenia IMAGEN y v4 usa una sola fila nueva para EST-01 y ESP-01.
    shas_tras_dedup = set(
        entorno.bd.execute(text("SELECT sha256 FROM imagen_contenido")).scalars().all()
    )
    assert shas_tras_dedup == {IMAGEN, esperada.sha256}

    # 3. Vista previa autenticada en el panel y revision del publicador con alt.
    ruta_previa = f"/admin/contenido/imagen/{pk}/{esperada.sha256}"
    for actor in ("editor", "publicador"):
        prev = clientes[actor].get(ruta_previa)
        assert prev.status_code == 200
        assert prev.content == esperada.datos
        assert prev.headers["content-type"] == "image/jpeg"
        assert prev.headers["x-content-type-options"] == "nosniff"
    for actor in ("administrador", "encargado"):
        assert clientes[actor].get(ruta_previa).status_code == 403

    rev = clientes["publicador"].get(f"/admin/contenido/borrador/publicar/{pk}")
    assert rev.status_code == 200
    assert ruta_previa in rev.text
    assert 'alt="[PRUEBA] Embalse Angostura rodeado de bosque nativo"' in rev.text
    assert 'alt="[PRUEBA] Hoja de roble nativo en el Arboretum"' in rev.text
    assert "[PRUEBA] Centro de Visitantes Angostura" in rev.text

    # 4. Mientras es borrador, el endpoint publico devuelve 404.
    publico = TestClient(app)
    assert publico.get(f"/api/v1/imagenes/{esperada.sha256}").status_code == 404

    # 5. Publicar: el paquete incluye el manifiesto deduplicado y el endpoint publico entrega 200.
    import re

    huella = re.search(r'name="huella" value="([0-9a-f]{64})"', rev.text)
    assert huella is not None
    pub = clientes["publicador"].post(
        f"/admin/contenido/borrador/publicar/{pk}",
        data={"huella": huella.group(1)},
    )
    assert pub.status_code == 303, pub.text

    paq = publico.get("/api/v1/versiones/4/paquete")
    assert paq.status_code == 200
    cuerpo = paq.json()
    assert cuerpo["imagenes"] == [
        {
            "sha256": esperada.sha256,
            "tamano_bytes": esperada.tamano_bytes,
            "tipo_mime": "image/jpeg",
        }
    ]
    assert cuerpo["estaciones"][0]["imagen"] == esperada.sha256
    assert cuerpo["estaciones"][0]["origen_imagen"] == "[PRUEBA] Centro de Visitantes Angostura"
    assert (
        cuerpo["estaciones"][0]["texto_alternativo"]
        == "[PRUEBA] Embalse Angostura rodeado de bosque nativo"
    )
    assert cuerpo["especies"][0]["imagen"] == esperada.sha256
    assert publico.get(f"/api/v1/imagenes/{esperada.sha256}").status_code == 200

    # 6. Nuevo borrador (v5): reemplazar imagen en EST-01 y luego quitarla limpia huerfanas del
    #    borrador pero conserva la imagen de la v4 publicada.
    pk5 = _borrador(entorno, clientes)
    png_nuevo = _png_color((140, 183, 64))
    saneado_png = validar_y_sanear(png_nuevo)

    html5 = clientes["editor"].get(f"/admin/contenido/estacion/editar/{pk5}/EST-01").text
    datos5 = _formulario_estacion(html5)
    datos5.pop("quitar_imagen", None)
    r_reemp = clientes["editor"].post(
        f"/admin/contenido/estacion/editar/{pk5}/EST-01",
        data=datos5,
        files={"archivo_imagen": ("nueva.png", png_nuevo, "image/png")},
    )
    assert r_reemp.status_code == 303, r_reemp.text
    entorno.bd.rollback()
    assert set(entorno.bd.execute(text("SELECT sha256 FROM imagen_contenido")).scalars().all()) == {
        IMAGEN,
        esperada.sha256,
        saneado_png.sha256,
    }

    # Quitar la imagen nueva en EST-01: la PNG huerfana desaparece y las de v3 y v4 siguen intactas.
    html5b = clientes["editor"].get(f"/admin/contenido/estacion/editar/{pk5}/EST-01").text
    datos5b = _formulario_estacion(html5b)
    datos5b["quitar_imagen"] = "1"
    r_quitar = clientes["editor"].post(
        f"/admin/contenido/estacion/editar/{pk5}/EST-01",
        data=datos5b,
    )
    assert r_quitar.status_code == 303, r_quitar.text
    entorno.bd.rollback()
    shas_restantes = set(
        entorno.bd.execute(text("SELECT sha256 FROM imagen_contenido")).scalars().all()
    )
    assert shas_restantes == {IMAGEN, esperada.sha256}
    assert saneado_png.sha256 not in shas_restantes
    est_sin_img = leer_version(entorno.bd, pk5)
    assert est_sin_img is not None
    est01_v5 = est_sin_img.estacion("EST-01")
    assert est01_v5 is not None
    assert est01_v5.imagen_sha256 is None
    assert est01_v5.licencia_imagen is None
    assert est01_v5.origen_imagen is None
    assert est01_v5.texto_alternativo is None


def test_panel_rechaza_svg_gif_bomba_pesada_y_metadatos_faltantes(
    entorno: Entorno, clientes: dict[str, TestClient]
) -> None:
    pk = _borrador(entorno, clientes)
    html = clientes["editor"].get(f"/admin/contenido/estacion/editar/{pk}/EST-01").text
    base = _formulario_estacion(html)
    base["licencia_imagen"] = "[PRUEBA] CC BY 4.0"
    base["origen_imagen"] = "[PRUEBA] Equipo"
    base["texto_alternativo"] = "[PRUEBA] Descripcion valida"

    gif = io.BytesIO()
    Image.new("RGB", (20, 20), (10, 20, 30)).save(gif, format="GIF")
    casos = [
        (
            "falsa.jpg",
            b"<svg xmlns='http://www.w3.org/2000/svg'/>",
            "image/jpeg",
            "JPEG, WebP o PNG",
        ),
        ("anim.gif", gif.getvalue(), "image/gif", "Formato no permitido"),
        ("bomba.png", _png_bomba_dimensiones(10_000, 10_000), "image/png", "dimensiones máximas"),
        ("pesada.png", _png_ruido_pesado(), "image/png", "300 KB"),
    ]
    for nombre, contenido_bytes, mime, esperado in casos:
        r = clientes["editor"].post(
            f"/admin/contenido/estacion/editar/{pk}/EST-01",
            data=base,
            files={"archivo_imagen": (nombre, contenido_bytes, mime)},
        )
        assert r.status_code == 422, (nombre, r.status_code)
        assert esperado in r.text, nombre

    # Subir imagen valida sin origen ni texto alternativo -> 422 con error por campo.
    incompleto = _formulario_estacion(html)
    incompleto["licencia_imagen"] = "[PRUEBA] CC BY 4.0"
    incompleto["origen_imagen"] = ""
    incompleto["texto_alternativo"] = ""
    r_inc = clientes["editor"].post(
        f"/admin/contenido/estacion/editar/{pk}/EST-01",
        data=incompleto,
        files={"archivo_imagen": ("ok.png", _png_color((10, 100, 200)), "image/png")},
    )
    assert r_inc.status_code == 422
    # El error nombra el campo con la misma etiqueta visible del formulario (HU19).
    assert "Error: Complete «Origen o autor de la imagen»." in r_inc.text
    assert "Error: Complete «Texto alternativo (accesibilidad)»." in r_inc.text


def test_publicar_rechaza_total_json_mas_imagenes_mayor_a_80_mb(
    entorno: Entorno, clientes: dict[str, TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    pk = _borrador(entorno, clientes)
    png = _png_color((71, 158, 80))
    saneado = validar_y_sanear(png)

    html = clientes["editor"].get(f"/admin/contenido/estacion/editar/{pk}/EST-01").text
    datos = _formulario_estacion(html)
    datos["licencia_imagen"] = "[PRUEBA] CC BY 4.0"
    datos["origen_imagen"] = "[PRUEBA] Equipo"
    datos["texto_alternativo"] = "[PRUEBA] Estacion con imagen"
    r = clientes["editor"].post(
        f"/admin/contenido/estacion/editar/{pk}/EST-01",
        data=datos,
        files={"archivo_imagen": ("est.png", png, "image/png")},
    )
    assert r.status_code == 303

    # Fijamos el tope por sobre el JSON solo, pero por debajo de JSON + imagen (verifica la suma).
    leida = leer_version(entorno.bd, pk)
    assert leida is not None
    tam_json = len(modulo_contenido.generar_paquete(leida))
    assert tam_json < tam_json + saneado.tamano_bytes
    monkeypatch.setattr(modulo_contenido, "TAMANO_MAXIMO_PAQUETE", tam_json + 10)

    rev = clientes["publicador"].get(f"/admin/contenido/borrador/publicar/{pk}")
    import re

    huella = re.search(r'name="huella" value="([0-9a-f]{64})"', rev.text)
    assert huella is not None
    pub = clientes["publicador"].post(
        f"/admin/contenido/borrador/publicar/{pk}",
        data={"huella": huella.group(1)},
    )
    assert pub.status_code == 409
    assert "RNF12" in pub.text
    assert "No se publicó nada" in pub.text
    # Quedo auditado como rechazado.
    assert any(
        accion == "publicar" and id_ent == str(pk) and res == "rechazado"
        for _, accion, _, id_ent, res in auditoria(entorno.bd)
    )
