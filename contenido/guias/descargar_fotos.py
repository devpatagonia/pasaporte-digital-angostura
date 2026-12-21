"""Descarga las fotos de las guías de estación desde Wikimedia Commons y genera sus créditos y su registro en la app.

Entrada: fotos.json, un objeto {codigo: {...}} por foto:
  - de Commons:  {"commons": "Nombre del archivo.jpg", "recorte": [izq, arriba, der, abajo]}  (recorte opcional, 0 a 1)
  - ya incluida: {"credito": {"origen": "Autor / Wikimedia Commons", "licencia": "CC BY-SA 4.0", "pagina": "https://…"}}
    (la imagen ya está en movil/assets/guias/<codigo>.jpg; se usa para las fotos que se recortaron a mano).
Salida: movil/assets/guias/<codigo>.jpg (≤ 300 KB, RNF12), movil/src/dominio/creditosGuias.generado.ts,
        movil/src/datos/imagenesGuias.generado.ts y contenido/guias/creditos.json.
Una foto que ya existe y ya tiene crédito no se vuelve a descargar. Uso (raíz del repositorio):
  python contenido/guias/descargar_fotos.py
"""

from __future__ import annotations

import json
import re
import sys
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "aves"))
import generar_aves as g  # noqa: E402

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent
ACTIVOS = RAIZ / "movil" / "assets" / "guias"
CREDITOS_JSON = AQUI / "creditos.json"


def recortar(contenido: bytes, recorte: list[float] | None) -> bytes:
    if not recorte:
        return contenido
    import io

    from PIL import Image

    im = Image.open(io.BytesIO(contenido)).convert("RGB")
    ancho, alto = im.size
    im = im.crop((int(recorte[0] * ancho), int(recorte[1] * alto), int(recorte[2] * ancho), int(recorte[3] * alto)))
    salida = io.BytesIO()
    im.save(salida, "JPEG", quality=92)
    return salida.getvalue()


def main() -> int:
    ACTIVOS.mkdir(parents=True, exist_ok=True)
    fotos: dict[str, dict] = json.loads((AQUI / "fotos.json").read_text(encoding="utf-8"))
    creditos: dict[str, dict] = (
        json.loads(CREDITOS_JSON.read_text(encoding="utf-8")) if CREDITOS_JSON.exists() else {}
    )
    for codigo, f in fotos.items():
        destino = ACTIVOS / f"{codigo}.jpg"
        if "credito" in f:
            if not destino.exists():
                print("FALTA la imagen", destino, file=sys.stderr)
                return 1
            creditos[codigo] = f["credito"]
            continue
        if destino.exists() and codigo in creditos:
            continue
        meta = g.metadatos_commons(f["commons"])
        contenido = recortar(g.pedir(meta["miniatura"]).content, f.get("recorte"))
        tam = g.guardar_jpeg(contenido, destino)
        autor = re.sub(r"\s*\[\d+\]\s*$", "", meta["autor"] or "").strip()
        autor = autor.replace("Marcelo A Contreras …", "Marcelo A Contreras (Panoramio)").rstrip(" …")
        creditos[codigo] = {
            "origen": f"{autor} / Wikimedia Commons" if autor else "Wikimedia Commons",
            "licencia": meta["licencia"],
            "pagina": meta["pagina"],
        }
        print(codigo, tam, "bytes |", creditos[codigo]["licencia"], "|", meta["autor"], flush=True)
        CREDITOS_JSON.write_text(json.dumps(creditos, ensure_ascii=False, indent=2), encoding="utf-8")
    CREDITOS_JSON.write_text(json.dumps(creditos, ensure_ascii=False, indent=2), encoding="utf-8")
    codigos = sorted(fotos)
    publicos = {c: {"origen": creditos[c]["origen"], "licencia": creditos[c]["licencia"]} for c in codigos}
    (RAIZ / "movil" / "src" / "dominio" / "creditosGuias.generado.ts").write_text(
        "// ARCHIVO GENERADO por contenido/guias/descargar_fotos.py. No editar a mano.\n"
        "export const CREDITOS_GUIAS: Readonly<Record<string, { origen: string; licencia: string }>> = "
        + json.dumps(publicos, ensure_ascii=False, indent=2)
        + ";\n",
        encoding="utf-8",
    )
    lineas = "".join(f"  '{c}': require('../../assets/guias/{c}.jpg') as number,\n" for c in codigos)
    (RAIZ / "movil" / "src" / "datos" / "imagenesGuias.generado.ts").write_text(
        "// ARCHIVO GENERADO por contenido/guias/descargar_fotos.py. No editar a mano.\n"
        "export const IMAGENES_GUIAS: Readonly<Record<string, number>> = {\n" + lineas + "};\n",
        encoding="utf-8",
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
