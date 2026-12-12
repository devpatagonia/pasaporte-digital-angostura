"""Comando de carga de contenido (decision C3): idempotente por numero; retira la anterior.

Estas pruebas vacian las tablas al empezar para controlar que versiones existen. Las demas pruebas
vuelven a cargar la v3 real con la fixture `contenido`, asi que el orden no importa.
"""

import copy
import hashlib
import io
import json
from pathlib import Path
from typing import Any

import pytest
from PIL import Image
from sqlalchemy import event, select, text
from sqlalchemy.orm import Session

from app import cargar_contenido
from app.cargar_contenido import (
    ErrorContenido,
    cargar_archivo,
    cargar_paquete,
    main,
    validar_paquete,
)
from app.config import obtener_configuracion
from app.contenido import generar_paquete, leer_version
from app.modelos import (
    Especie,
    Estacion,
    ImagenContenido,
    Insignia,
    Opcion,
    RegistroAuditoria,
    VersionRecorrido,
)
from pruebas.guardia_base import exigir_base_de_pruebas

RUTA = Path(obtener_configuracion().ruta_contenido)
TABLAS_CONTENIDO = (
    "version_recorrido",
    "estacion",
    "especie",
    "estacion_especie",
    "desafio",
    "opcion",
    "insignia",
)


def _vaciar(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(
        text(
            f"TRUNCATE {', '.join(TABLAS_CONTENIDO)}, sesion_visita, registro_auditoria, "
            "imagen_contenido CASCADE"
        )
    )
    bd.commit()


def _auditoria(bd: Session) -> list[RegistroAuditoria]:
    bd.rollback()
    return list(bd.scalars(select(RegistroAuditoria).order_by(RegistroAuditoria.id_registro)))


def _json_real() -> dict[str, Any]:
    return json.loads(RUTA.read_bytes())


def _datos(numero: int) -> dict[str, Any]:
    datos = copy.deepcopy(_json_real())
    datos["version"]["numero"] = numero
    return datos


def _sintetico(numero: int) -> bytes:
    """El JSON real con otro numero de version, como bytes (lo que lee el comando)."""
    return json.dumps(_datos(numero), ensure_ascii=False).encode("utf-8")


def _conteos(bd: Session) -> dict[str, int]:
    bd.rollback()
    return {t: bd.execute(text(f"SELECT count(*) FROM {t}")).scalar_one() for t in TABLAS_CONTENIDO}


def _versiones(bd: Session) -> dict[int, tuple[str, str]]:
    bd.rollback()
    return {v.numero: (v.estado, v.origen) for v in bd.scalars(select(VersionRecorrido))}


@pytest.fixture
def vacia(bd: Session) -> Session:
    _vaciar(bd)
    return bd


@pytest.mark.parametrize(("formato", "mime"), [("JPEG", "image/jpeg"), ("WEBP", "image/webp")])
@pytest.mark.parametrize("con_metadatos", [False, True])
def test_carga_verifica_binarios_sin_recodificarlos(
    vacia: Session, tmp_path: Path, formato: str, mime: str, con_metadatos: bool
) -> None:
    exif = Image.Exif()
    if con_metadatos:
        exif[271] = "Cámara de prueba"
    salida = io.BytesIO()
    parametros = {"exif": exif.tobytes()} if con_metadatos else {}
    Image.effect_noise((64, 64), 40).convert("RGB").save(
        salida, format=formato, quality=71, **parametros
    )
    binario = salida.getvalue()
    sha = hashlib.sha256(binario).hexdigest()
    (tmp_path / "imagen.bin").write_bytes(binario)
    datos = _json_real()
    for elemento in datos["estaciones"] + datos["especies"]:
        if elemento["imagen"] is not None:
            elemento["imagen"] = sha
    datos["imagenes"] = [{"sha256": sha, "tamano_bytes": len(binario), "tipo_mime": mime}]
    crudo = json.dumps(datos).encode()
    if con_metadatos:
        with pytest.raises(ErrorContenido, match="contiene metadatos de imagen"):
            cargar_paquete(vacia, crudo, directorio_imagenes=tmp_path)
        assert vacia.get(ImagenContenido, sha) is None
        assert _versiones(vacia) == {}
    else:
        assert cargar_paquete(vacia, crudo, directorio_imagenes=tmp_path).resultado == "cargada"
        imagen = vacia.get(ImagenContenido, sha)
        assert imagen is not None and imagen.datos == binario


def test_texto_alternativo_cuenta_caracteres_unicode() -> None:
    datos = _json_real()
    datos["estaciones"][0]["texto_alternativo"] = "a" * 199 + "\U00020bb7"
    validar_paquete(datos)
    datos["estaciones"][0]["texto_alternativo"] = "a" * 200 + "\U00020bb7"
    with pytest.raises(ErrorContenido, match="texto_alternativo"):
        validar_paquete(datos)


def test_carga_el_contenido_real_con_su_numero_y_campos(vacia: Session) -> None:
    bd = vacia
    resultado = cargar_archivo(bd, RUTA)
    assert resultado.resultado == "cargada"
    assert resultado.numero == _json_real()["version"]["numero"] == 3

    assert _conteos(bd) == {
        "version_recorrido": 1,
        "estacion": 8,
        "especie": 14,
        "estacion_especie": 14,
        "desafio": 7,
        "opcion": 21,
        "insignia": 4,
    }
    version = bd.scalars(select(VersionRecorrido)).one()
    assert (version.estado, version.origen) == ("publicada", "archivo")
    assert version.id_creador is None and version.id_publicador is None
    # La huella es la del paquete canonico de lo guardado (C1, parte 6c), no la del archivo.
    contenido = leer_version(bd, version.id_version)
    assert contenido is not None
    assert version.huella_sha256 == hashlib.sha256(generar_paquete(contenido)).hexdigest()
    assert version.publicada_en is not None

    est08 = bd.scalars(select(Estacion).where(Estacion.codigo == "EST-08")).one()
    assert est08.autoguiada is False
    assert (
        est08.imagen_sha256 is None
        and est08.licencia_imagen is None
        and est08.origen_imagen is None
        and est08.texto_alternativo is None
    )
    assert sorted(bd.scalars(select(Insignia.codigo))) == ["INS-01", "INS-02", "INS-03", "INS-04"]
    assert sorted(set(bd.scalars(select(Opcion.orden)))) == [1, 2, 3]
    # especie.codigo = la «clave» de cada especie del paquete (migracion 0005).
    claves = {e["clave"]: e["nombre_comun"] for e in _json_real()["especies"]}
    assert dict(bd.execute(select(Especie.codigo, Especie.nombre_comun)).tuples().all()) == claves


def test_cargar_dos_veces_la_misma_version_no_hace_nada(vacia: Session) -> None:
    bd = vacia
    assert cargar_archivo(bd, RUTA).resultado == "cargada"
    antes = _conteos(bd)
    huella_antes = bd.scalars(select(VersionRecorrido.huella_sha256)).one()

    segunda = cargar_archivo(bd, RUTA)
    assert segunda.resultado == "ya_cargada"
    assert segunda.mensaje() == "La versión 3 ya estaba cargada; no se hizo nada."
    assert _conteos(bd) == antes
    assert bd.scalars(select(VersionRecorrido.huella_sha256)).one() == huella_antes


def test_la_version_3_retira_la_2_en_la_misma_transaccion(vacia: Session) -> None:
    bd = vacia
    v2 = cargar_paquete(bd, _sintetico(2))
    assert (v2.resultado, v2.retirada) == ("cargada", None)
    assert _versiones(bd) == {2: ("publicada", "archivo")}

    v3 = cargar_archivo(bd, RUTA)
    assert (v3.resultado, v3.numero, v3.retirada) == ("cargada", 3, 2)
    assert v3.mensaje() == "Versión 3 cargada y publicada. La versión 2 quedó retirada."
    assert _versiones(bd) == {2: ("retirada", "archivo"), 3: ("publicada", "archivo")}
    # Cada version conserva su propio contenido (RN01).
    assert _conteos(bd)["estacion"] == 16

    # Repetir no hace nada, ni con la 3 ni con la 2 ya existente.
    antes = _conteos(bd)
    assert cargar_archivo(bd, RUTA).resultado == "ya_cargada"
    assert cargar_paquete(bd, _sintetico(2)).resultado == "ya_cargada"
    assert _conteos(bd) == antes
    assert _versiones(bd) == {2: ("retirada", "archivo"), 3: ("publicada", "archivo")}


def test_una_sesion_puede_ligarse_a_una_version_retirada(vacia: Session, cliente) -> None:
    from pruebas.conftest import cuerpo_sesion

    cargar_paquete(vacia, _sintetico(2))
    cargar_archivo(vacia, RUTA)
    respuesta = cliente.post("/api/v1/sesiones", json=cuerpo_sesion(2))
    assert respuesta.status_code == 201
    assert respuesta.json()["numero_version"] == 2


def test_version_menor_que_la_publicada_no_se_carga(vacia: Session) -> None:
    bd = vacia
    cargar_archivo(bd, RUTA)
    antes = _conteos(bd)
    with pytest.raises(ErrorContenido, match="menor que la publicada"):
        cargar_paquete(bd, _sintetico(1))
    assert _conteos(bd) == antes
    assert _versiones(bd) == {3: ("publicada", "archivo")}


@pytest.mark.parametrize(
    ("alterar", "mensaje"),
    [
        (lambda d: d["estaciones"][0]["desafio"]["opciones"][1].update(es_correcta=True), "una"),
        (lambda d: d["estaciones"][0]["desafio"]["opciones"][1].update(orden=1), "orden"),
        (lambda d: d["estaciones"][0]["desafio"]["opciones"][2].pop("orden"), "falta el campo"),
        (lambda d: d["insignias"][1].update(codigo="INS-01"), "insignia deben ser únicos"),
        (lambda d: d["insignias"][0].pop("codigo"), "falta el campo"),
        (lambda d: d["estaciones"][1].update(codigo="EST-01"), "estación deben ser únicos"),
        (lambda d: d["estaciones"][1].update(orden=1), "orden"),
        (lambda d: d["especies"][0].update(grupo="hongo"), "valor no permitido"),
        (lambda d: d["estaciones"][1].update(imagen="a.webp"), "imagen"),
        (lambda d: d["estaciones"][1].update(imagen="a" * 64), "licencia_imagen"),
        (
            lambda d: d["estaciones"][1].update(
                imagen="a" * 64, licencia_imagen="CC", texto_alternativo="Alt"
            ),
            "origen_imagen",
        ),
        (
            lambda d: d["estaciones"][1].update(
                imagen="a" * 64, licencia_imagen="CC", origen_imagen="Orig"
            ),
            "texto_alternativo",
        ),
        (
            lambda d: d["estaciones"][1].update(
                imagen="a" * 64, licencia_imagen="CC", origen_imagen="Orig", texto_alternativo="Alt"
            ),
            "no figuran en «imagenes»",
        ),
        (
            lambda d: d["estaciones"][0]["especies"].append("ESP-99"),
            "especie referenciada que no existe: ESP-99",
        ),
        (lambda d: d["insignias"][3].update(umbral=5), "umbral 8"),
        # La clave de la especie se guarda como especie.codigo: formato ESP-NN (0005).
        (lambda d: d["especies"][0].update(clave="especie-1"), "clave"),
        # Solo digitos ASCII: \d de Pydantic aceptaba otros digitos Unicode.
        (lambda d: d["estaciones"][0].update(codigo="EST-٠١"), "codigo"),
        (lambda d: d["especies"][0].update(clave="ESP-٠١"), "clave"),
        (lambda d: d["insignias"][0].update(codigo="INS-٠١"), "codigo"),
        (lambda d: d["estaciones"][0].update(codigo="EST-01\n"), "codigo"),
    ],
)
def test_contenido_invalido_no_escribe_nada(vacia: Session, alterar, mensaje: str) -> None:
    bd = vacia
    datos = _datos(5)
    alterar(datos)
    with pytest.raises(ErrorContenido, match=mensaje):
        cargar_paquete(bd, json.dumps(datos).encode())
    assert _conteos(bd) == dict.fromkeys(TABLAS_CONTENIDO, 0)


@pytest.mark.parametrize(
    ("especies_est_01", "mensaje"),
    [
        (["ESP-01", "ESP-02", "ESP-99"], "especie referenciada que no existe: ESP-99"),
        (
            ["ESP-01", "ESP-02", "ESP-98", "ESP-99"],
            "especies referenciadas que no existen: ESP-98, ESP-99",
        ),
        (["ESP-02"], "especie que no aparece en ninguna estación: ESP-01"),
        ([], "especies que no aparecen en ninguna estación: ESP-01, ESP-02"),
    ],
)
def test_mensajes_de_especies_con_uno_y_con_varios_codigos(
    especies_est_01: list[str], mensaje: str
) -> None:
    # Solo valida (no escribe): la EST-01 del contenido real tiene ESP-01 y ESP-02.
    datos = _datos(5)
    assert datos["estaciones"][0]["especies"] == ["ESP-01", "ESP-02"]
    datos["estaciones"][0]["especies"] = especies_est_01
    with pytest.raises(ErrorContenido) as error:
        cargar_contenido.validar_paquete(datos)
    assert mensaje in str(error.value)
    assert "[" not in str(error.value)  # sin la lista de Python ['ESP-99']


def test_comando_de_carga(vacia: Session, capsys: pytest.CaptureFixture[str]) -> None:
    assert main([]) == 0
    assert capsys.readouterr().out.strip() == "Versión 3 cargada y publicada."
    assert main(["--ruta", str(RUTA)]) == 0
    assert capsys.readouterr().out.strip() == "La versión 3 ya estaba cargada; no se hizo nada."
    # --archivo se mantiene como sinonimo de --ruta.
    assert main(["--archivo", str(RUTA)]) == 0
    assert capsys.readouterr().out.strip() == "La versión 3 ya estaba cargada; no se hizo nada."
    assert main(["--ruta", "/no/existe.json"]) == 1
    assert "No se pudo leer" in capsys.readouterr().err


def test_guarda_el_paquete_canonico_de_lo_cargado(vacia: Session) -> None:
    """Decision C1 (parte 6c): no los bytes del archivo, sino generar_paquete de lo guardado."""
    bd = vacia
    cargar_archivo(bd, RUTA)
    bd.rollback()
    fila = bd.execute(
        select(
            VersionRecorrido.id_version,
            VersionRecorrido.paquete,
            VersionRecorrido.tamano_bytes,
            VersionRecorrido.huella_sha256,
        )
    ).one()
    contenido = leer_version(bd, fila.id_version)
    assert contenido is not None
    canonico = generar_paquete(contenido)
    assert fila.paquete == canonico
    assert fila.tamano_bytes == len(canonico)
    assert fila.huella_sha256 == hashlib.sha256(canonico).hexdigest()


def test_mismo_numero_con_otro_contenido_avisa_y_no_hace_nada(vacia: Session) -> None:
    bd = vacia
    cargar_archivo(bd, RUTA)
    antes = _conteos(bd)
    # Mismo contenido con otros bytes: no hay nada distinto que avisar.
    mismo = cargar_paquete(bd, _sintetico(3))
    assert (mismo.resultado, mismo.huella_distinta) == ("ya_cargada", False)
    datos = _datos(3)
    datos["insignias"][0]["nombre"] = "[PRUEBA] otro nombre"
    resultado = cargar_paquete(bd, json.dumps(datos, ensure_ascii=False).encode("utf-8"))
    assert (resultado.resultado, resultado.huella_distinta) == ("ya_cargada", True)
    assert "huella distinta" in resultado.mensaje()
    assert _conteos(bd) == antes


# ---------------------------------------------------------------------------
# RN10: la publicacion por archivo queda auditada en la misma transaccion
# ---------------------------------------------------------------------------
def test_publicar_queda_auditado_sin_usuario_en_la_misma_transaccion(vacia: Session) -> None:
    bd = vacia
    cargar_paquete(bd, _sintetico(2))
    cargar_archivo(bd, RUTA)
    registros = _auditoria(bd)
    versiones = {v.id_version: v for v in bd.scalars(select(VersionRecorrido))}
    # M3: al cargar la 3 se retira la 2, y eso tambien queda auditado sin usuario (como el panel).
    assert [(r.accion, r.entidad, r.id_usuario) for r in registros] == [
        ("publicar", "version_recorrido", None),
        ("retirar", "version_recorrido", None),
        ("publicar", "version_recorrido", None),
    ]
    numeros = [versiones[int(r.id_entidad)].numero for r in registros]
    assert numeros == [2, 2, 3]
    # now() es la hora de inicio de la transaccion: igualdad exacta = misma transaccion. La fila
    # «retirar» de la 2 es de la transaccion que publico la 3.
    publicar_2, retirar_2, publicar_3 = registros
    assert publicar_2.ocurrido_en == versiones[int(publicar_2.id_entidad)].publicada_en
    assert retirar_2.ocurrido_en == publicar_3.ocurrido_en
    assert publicar_3.ocurrido_en == versiones[int(publicar_3.id_entidad)].publicada_en
    assert all(r.resultado == "exito" for r in registros)

    # Repetir una carga ya hecha no publica nada, asi que no audita nada.
    assert cargar_archivo(bd, RUTA).resultado == "ya_cargada"
    assert len(_auditoria(bd)) == 3


def test_sin_publicada_la_carga_no_audita_retirar(vacia: Session) -> None:
    cargar_archivo(vacia, RUTA)
    assert [(r.accion, r.id_usuario) for r in _auditoria(vacia)] == [("publicar", None)]


def test_si_la_publicacion_falla_no_queda_auditoria(
    vacia: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    bd = vacia

    def fallar(**_: Any) -> Insignia:
        # Ocurre despues de insertar (flush) la version y las estaciones, antes de publicar.
        raise RuntimeError("falla simulada al guardar las insignias")

    monkeypatch.setattr(cargar_contenido, "Insignia", fallar)
    with pytest.raises(RuntimeError, match="falla simulada"):
        cargar_archivo(bd, RUTA)
    assert _auditoria(bd) == []
    assert _conteos(bd) == dict.fromkeys(TABLAS_CONTENIDO, 0)

    # Una version rechazada por la regla de negocio tampoco deja auditoria.
    monkeypatch.undo()
    cargar_archivo(bd, RUTA)
    with pytest.raises(ErrorContenido, match="menor que la publicada"):
        cargar_paquete(bd, _sintetico(1))
    assert len(_auditoria(bd)) == 1


def test_la_carga_escribe_el_contenido_en_borrador_y_publica_al_final(vacia: Session) -> None:
    """La version se inserta como borrador; retirar la anterior y publicar van al final."""
    bd = vacia
    cargar_paquete(bd, _sintetico(2))
    sentencias: list[tuple[str, Any]] = []

    def anotar(_conexion: Any, _cursor: Any, sql: str, parametros: Any, *_resto: Any) -> None:
        sentencias.append((" ".join(sql.split()), parametros))

    motor = bd.get_bind()
    event.listen(motor, "before_cursor_execute", anotar)
    try:
        assert cargar_archivo(bd, RUTA).resultado == "cargada"
    finally:
        event.remove(motor, "before_cursor_execute", anotar)

    def indice(prefijo: str) -> int:
        return next(i for i, (s, _p) in enumerate(sentencias) if s.startswith(prefijo))

    insercion = indice("INSERT INTO version_recorrido")
    assert sentencias[insercion][1]["estado"] == "borrador"
    contenido = ("estacion", "especie", "estacion_especie", "desafio", "opcion", "insignia")
    ultima_de_contenido = max(
        i
        for i, (s, _p) in enumerate(sentencias)
        if s.startswith(tuple(f"INSERT INTO {t} " for t in contenido))
    )
    cambios = [
        (i, p["estado"])
        for i, (s, p) in enumerate(sentencias)
        if s.startswith("UPDATE version_recorrido SET estado=")
    ]
    assert [estado for _i, estado in cambios] == ["retirada", "publicada"]
    (retirar, _), (publicar, _) = cambios
    assert "publicada_en=now()" in sentencias[publicar][0]
    assert insercion < ultima_de_contenido < retirar < publicar
    assert _versiones(bd) == {2: ("retirada", "archivo"), 3: ("publicada", "archivo")}


# ---------------------------------------------------------------------------
# R1 (parte 6b): con un borrador del panel la carga no cambia nada
# ---------------------------------------------------------------------------
MENSAJE_BORRADOR = (
    "Hay un borrador del panel (versión {n}). Publíquelo o descártelo en el panel antes de "
    "cargar un archivo. No se cambió nada."
)


def _borrador(bd: Session, numero: int) -> None:
    bd.add(VersionRecorrido(numero=numero, estado="borrador", origen="archivo"))
    bd.commit()


def test_con_un_borrador_la_carga_falla_con_salida_1_y_no_cambia_nada(
    vacia: Session, capsys: pytest.CaptureFixture[str]
) -> None:
    bd = vacia
    cargar_paquete(bd, _sintetico(2))
    _borrador(bd, 3)
    antes = (_conteos(bd), _versiones(bd), len(_auditoria(bd)))

    assert main(["--ruta", str(RUTA)]) == 1  # la v3 es justo el numero del borrador
    salida = capsys.readouterr()
    assert salida.err.strip() == MENSAJE_BORRADOR.format(n=3)
    assert salida.out == ""
    with pytest.raises(ErrorContenido) as error:
        cargar_paquete(bd, _sintetico(9))  # otro numero: tambien falla
    assert str(error.value) == MENSAJE_BORRADOR.format(n=3)
    assert (_conteos(bd), _versiones(bd), len(_auditoria(bd))) == antes


def test_la_idempotencia_se_comprueba_antes_que_el_borrador(
    vacia: Session, capsys: pytest.CaptureFixture[str]
) -> None:
    """Una version ya cargada responde «ya estaba cargada» aunque haya un borrador (salida 0)."""
    bd = vacia
    cargar_archivo(bd, RUTA)
    _borrador(bd, 4)
    assert main(["--ruta", str(RUTA)]) == 0
    assert capsys.readouterr().out.strip() == "La versión 3 ya estaba cargada; no se hizo nada."
    assert _versiones(bd) == {3: ("publicada", "archivo"), 4: ("borrador", "archivo")}


# Una version sin paquete (cargada antes de la migracion 0002) solo puede existir con la base en
# 0002: su recarga se prueba en pruebas/test_migraciones.py.


@pytest.mark.parametrize(
    ("crudo", "mensaje"),
    [
        (b"\xef\xbb\xbf" + RUTA.read_bytes(), "BOM"),
        ('{"version": "ñ"}'.encode("latin-1"), "UTF-8"),
        (b'{"version": ', "no es JSON válido"),
    ],
)
def test_archivo_que_no_es_json_utf8_no_se_carga(vacia: Session, crudo: bytes, mensaje: str):
    with pytest.raises(ErrorContenido, match=mensaje):
        cargar_paquete(vacia, crudo)
    assert _conteos(vacia) == dict.fromkeys(TABLAS_CONTENIDO, 0)
