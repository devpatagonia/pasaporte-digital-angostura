"""Contrasenas del panel: Argon2id, politica 12-128, rehash, hash ficticio y temporal."""

import pytest
from argon2 import PasswordHasher, Type, extract_parameters

from app import contrasenas
from app.contrasenas import (
    ALFABETO_TEMPORAL,
    ErrorPolitica,
    generar_temporal,
    hash_ficticio,
    hashear,
    necesita_rehash,
    validar_politica,
    verificar,
)


def test_el_hash_es_argon2id_y_no_contiene_la_contrasena() -> None:
    hash_ = hashear("una-contrasena-larga")
    assert hash_.startswith("$argon2id$")
    assert "una-contrasena-larga" not in hash_
    assert verificar(hash_, "una-contrasena-larga")
    assert not verificar(hash_, "otra-contrasena-larga")


def test_usa_argon2id_con_los_parametros_fijados_en_el_codigo() -> None:
    """Valores literales (no PasswordHasher()): si cambian, debe ser a proposito."""
    parametros = extract_parameters(hashear("una-contrasena-larga"))
    assert parametros.type is Type.ID
    assert parametros.time_cost == 3
    assert parametros.memory_cost == 65536
    assert parametros.parallelism == 4
    assert parametros.hash_len == 32
    assert parametros.salt_len == 16
    assert hashear("una-contrasena-larga").startswith("$argon2id$v=19$m=65536,t=3,p=4$")
    assert hash_ficticio().startswith("$argon2id$v=19$m=65536,t=3,p=4$")


def test_un_hash_invalido_no_verifica_ni_lanza() -> None:
    assert not verificar("no-es-un-hash", "una-contrasena-larga")
    assert necesita_rehash("no-es-un-hash")


@pytest.mark.parametrize("largo", [12, 13, 127, 128])
def test_politica_acepta_entre_12_y_128(largo: int) -> None:
    validar_politica("a" * largo)


@pytest.mark.parametrize("valor", ["", "a" * 11, "a" * 129])
def test_politica_rechaza_fuera_de_rango_sin_repetir_el_valor(valor: str) -> None:
    with pytest.raises(ErrorPolitica) as error:
        validar_politica(valor)
    assert str(error.value) == "La contraseña debe tener entre 12 y 128 caracteres."


def test_cuenta_caracteres_y_no_bytes() -> None:
    validar_politica("ñ" * 12)  # 24 bytes en UTF-8, 12 caracteres
    with pytest.raises(ErrorPolitica):
        validar_politica("ñ" * 129)


def test_necesita_rehash_con_parametros_viejos() -> None:
    viejo = PasswordHasher(time_cost=1, memory_cost=8, parallelism=1).hash("una-contrasena-larga")
    assert verificar(viejo, "una-contrasena-larga")
    assert necesita_rehash(viejo)
    assert not necesita_rehash(hashear("una-contrasena-larga"))


def test_hash_ficticio_tiene_el_mismo_costo_y_se_calcula_una_vez() -> None:
    assert hash_ficticio() is hash_ficticio()
    assert extract_parameters(hash_ficticio()) == extract_parameters(hashear("x" * 12))


def test_temporal_cumple_la_politica_y_es_aleatoria() -> None:
    temporales = {generar_temporal() for _ in range(50)}
    assert len(temporales) == 50
    for temporal in temporales:
        validar_politica(temporal)
        grupos = temporal.split("-")
        assert [len(g) for g in grupos] == [4, 4, 4, 4]
        assert set("".join(grupos)) <= set(ALFABETO_TEMPORAL)
    assert not set("0O1lI") & set(ALFABETO_TEMPORAL)


def test_el_modulo_no_registra_nada(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level("DEBUG"):
        verificar(hashear("una-contrasena-larga"), "una-contrasena-larga")
        verificar(contrasenas.hash_ficticio(), "otra-contrasena-larga")
    assert "contrasena-larga" not in caplog.text


# ---------------------------------------------------------------------------
# Texto no codificable en UTF-8 (surrogates): nunca llega a Argon2 como excepcion
# ---------------------------------------------------------------------------
CON_SURROGATE = "clave-\udcc3-de-prueba"


def test_la_politica_rechaza_surrogates_con_su_propio_mensaje() -> None:
    assert not contrasenas.codificable(CON_SURROGATE)
    assert contrasenas.codificable("contraseña-con-eñe")
    with pytest.raises(ErrorPolitica) as error:
        validar_politica(CON_SURROGATE)
    assert str(error.value) == contrasenas.MENSAJE_CARACTERES
    assert "\udcc3" not in str(error.value)
    with pytest.raises(ErrorPolitica):
        hashear(CON_SURROGATE)
    validar_politica("contraseña-con-eñe")  # las letras con tilde si valen en la contrasena


def test_verificar_con_surrogates_da_false_sin_excepcion() -> None:
    hash_ = hashear("clave-\u00e9-de-prueba")
    assert verificar(hash_, "clave-\u00e9-de-prueba")
    assert verificar(hash_, CON_SURROGATE) is False
    assert verificar(hash_ficticio(), CON_SURROGATE) is False
