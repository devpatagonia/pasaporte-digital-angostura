"""Regenera el paquete canonico de referencia (bytes exactos) en contenido/referencia/.

Archivos (contrato en docs/especificacion/05_api.md, parte 5c):
- contenido_fuente.json: el contenido de prueba de entrada, escrito a mano (formato de
  03_contenido.md). Este guion NO lo cambia.
- paquete_canonico.json: los bytes exactos de generar_paquete(contenido) para esa fuente (el
  paquete canonico unico que guardan la carga por archivo y la publicacion del panel).
- paquete_canonico.sha256.json: {"sha256": <hex del SHA-256 de esos bytes>, "tamano_bytes": <n>}.

Nunca se ejecuta solo: se corre a mano cuando un cambio a proposito del formato canonico hace fallar
pruebas/test_paquete_referencia.py, y el resultado se revisa y se confirma en su propio commit (la
app tiene una prueba que lee los mismos archivos). Uso (PowerShell, desde la raiz del repositorio;
/contenido del contenedor es de solo lectura, por eso se monta la carpeta aparte):

    docker compose -f infra/docker-compose.yml run --rm --no-deps `
      -v "${PWD}/contenido/referencia:/referencia" api `
      python -m herramientas_dev.regenerar_paquete_referencia --directorio /referencia

(En una sola linea es COMANDO_REGENERAR, el que muestra la prueba al fallar.) No usa la base.
"""

import argparse
import hashlib
import json
import sys
from pathlib import Path

from app.cargar_contenido import contenido_de_paquete, leer_json, validar_paquete
from app.config import obtener_configuracion
from app.contenido import generar_paquete

FUENTE = "contenido_fuente.json"
PAQUETE = "paquete_canonico.json"
HUELLA = "paquete_canonico.sha256.json"
COMANDO_REGENERAR = (
    "docker compose -f infra/docker-compose.yml run --rm --no-deps "
    '-v "${PWD}/contenido/referencia:/referencia" api '
    "python -m herramientas_dev.regenerar_paquete_referencia --directorio /referencia"
)


def directorio_referencia() -> Path:
    """contenido/referencia junto al contenido de prueba (en Docker: /contenido/referencia)."""
    return Path(obtener_configuracion().ruta_contenido).parent / "referencia"


def paquete_de_fuente(crudo: bytes) -> bytes:
    """generar_paquete del contenido de la fuente (validada como la carga por archivo)."""
    return generar_paquete(contenido_de_paquete(validar_paquete(leer_json(crudo))))


def huella_de_paquete(paquete: bytes) -> dict[str, object]:
    return {"sha256": hashlib.sha256(paquete).hexdigest(), "tamano_bytes": len(paquete)}


def regenerar(directorio: Path) -> tuple[bytes, dict[str, object]]:
    paquete = paquete_de_fuente((directorio / FUENTE).read_bytes())
    # El paquete tambien pasa la validacion del paquete publicado (paquete_publicable).
    validar_paquete(leer_json(paquete))
    huella = huella_de_paquete(paquete)
    (directorio / PAQUETE).write_bytes(paquete)
    texto = json.dumps(huella, ensure_ascii=False, indent=2) + "\n"
    (directorio / HUELLA).write_bytes(texto.encode("utf-8"))
    return paquete, huella


def main(argumentos: list[str] | None = None) -> int:
    lector = argparse.ArgumentParser(description="Regenera el paquete canónico de referencia.")
    lector.add_argument(
        "--directorio",
        type=Path,
        default=None,
        help="Carpeta con contenido_fuente.json (por omisión, referencia/ junto al contenido)",
    )
    args = lector.parse_args(argumentos)
    directorio = args.directorio or directorio_referencia()
    _paquete, huella = regenerar(directorio)
    print(
        f"Paquete de referencia regenerado en {directorio}: {huella['tamano_bytes']} bytes, "
        f"SHA-256 {huella['sha256']}. Revise el cambio y confírmelo en su propio commit."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
