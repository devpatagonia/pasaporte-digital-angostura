"""Regenera api/openapi.json a partir de la aplicacion.

Uso (en el contenedor):  python -m app.generar_openapi
La prueba pruebas/test_openapi.py falla si el archivo quedo desactualizado.
"""

import json
from pathlib import Path

from app.principal import app

RUTA_OPENAPI = Path(__file__).resolve().parent.parent / "openapi.json"


def contenido_openapi() -> str:
    return json.dumps(app.openapi(), ensure_ascii=False, indent=2) + "\n"


def main() -> None:
    RUTA_OPENAPI.write_text(contenido_openapi(), encoding="utf-8", newline="\n")
    print(f"Escrito {RUTA_OPENAPI}")


if __name__ == "__main__":
    main()
