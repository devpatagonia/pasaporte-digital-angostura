"""Genera contenido_prueba_v4.json: la v3 de prueba con version.numero = 4 y un cambio visible.

Sirve solo para probar en desarrollo que la app descarga una version nueva del servidor. Vive en
api/herramientas_dev/; no reemplaza contenido/contenido_prueba.json ni la copia de movil/.

Uso (en el contenedor):  python -m herramientas_dev.generar_contenido_v4
Lee la v3 de RUTA_CONTENIDO (en Docker: /contenido/contenido_prueba.json). Una prueba
(pruebas/test_versiones.py) falla si el archivo quedo desactualizado respecto de la v3.
"""

import copy
import json
import os
import sys
from pathlib import Path
from typing import Any

RUTA_V4 = Path(__file__).resolve().parent / "contenido_prueba_v4.json"
NUMERO_ORIGEN = 3
NUMERO_V4 = 4
ESTACION_CAMBIADA = "EST-01"
MARCADOR = "[PRUEBA v4]"
TEXTO_V4 = (
    f"{MARCADOR} Texto de la estación 1 cambiado en la versión 4 del contenido de prueba. "
    "Si lo ve en la app, la versión nueva se descargó del servidor. No es contenido real."
)


def ruta_v3() -> Path:
    return Path(os.environ.get("RUTA_CONTENIDO", "/contenido/contenido_prueba.json"))


def derivar_v4(v3: dict[str, Any]) -> dict[str, Any]:
    numero = v3["version"]["numero"]
    if numero != NUMERO_ORIGEN:
        raise ValueError(
            f"Se esperaba la versión {NUMERO_ORIGEN} como origen y llegó la {numero}; "
            "revise este generador antes de regenerar."
        )
    v4 = copy.deepcopy(v3)
    v4["version"]["numero"] = NUMERO_V4
    estacion = next(e for e in v4["estaciones"] if e["codigo"] == ESTACION_CAMBIADA)
    estacion["texto"] = TEXTO_V4
    return v4


def serializar(datos: dict[str, Any]) -> bytes:
    # Mismo formato que contenido_prueba.json: 2 espacios, UTF-8 sin escapar, sin salto final.
    return json.dumps(datos, ensure_ascii=False, indent=2).encode("utf-8")


def contenido_v4(origen: Path | None = None) -> bytes:
    return serializar(derivar_v4(json.loads((origen or ruta_v3()).read_bytes())))


def main() -> int:
    RUTA_V4.write_bytes(contenido_v4())
    print(f"Escrito {RUTA_V4.name} (versión {NUMERO_V4}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
