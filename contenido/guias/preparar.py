"""Prepara una guía de estación: consulta Wikidata y Wikipedia de las entradas con `cientifico` y deja las fotos por
descargar en fotos.json. Uso:  python -I contenido/guias/preparar.py <guia>   (lee fuentes_guias/<guia>.json)
Escribe datos/<guia>.json con lo consultado (familia, categoría UICN, artículo y extracto de Wikipedia) para
leerlo y escribir los textos de la ficha; el texto de cada ficha lo escribe una persona, citando sus fuentes."""
import json, sys, urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "aves"))
sys.stdout.reconfigure(encoding="utf-8")
import generar_aves as g  # noqa: E402

AQUI = Path(__file__).resolve().parent
UICN = {"Q211005": "Preocupación menor (LC)", "Q719675": "Casi amenazada (NT)", "Q278113": "Vulnerable (VU)",
        "Q96377276": "En peligro (EN)", "Q11394": "En peligro (EN)", "Q219127": "En peligro crítico (CR)",
        "Q3245245": "Datos insuficientes (DD)"}
guia = sys.argv[1]
spec = json.loads((AQUI / "fuentes_guias" / f"{guia}.json").read_text(encoding="utf-8"))
especies = [e for e in spec["entradas"] if e.get("cientifico")]
datos = g.wikidata([e["cientifico"] for e in especies]) if especies else {}
fotos = json.loads((AQUI / "fotos.json").read_text(encoding="utf-8"))
salida = {}
for e in spec["entradas"]:
    d = datos.get(e.get("cientifico", ""), {})
    foto = e.get("foto") or {}
    archivo = foto.get("commons") or (urllib.parse.unquote(d["imagen"].rsplit("/", 1)[1]) if d.get("imagen") else None)
    url = e.get("wikipedia") or d.get("eswiki")
    if archivo and e["codigo"] not in fotos:
        fotos[e["codigo"]] = {"commons": archivo, **({"recorte": foto["recorte"]} if foto.get("recorte") else {})}
    extracto = g.extracto_wikipedia(url) if url and url.startswith("https://es.wikipedia.org") else None
    salida[e["codigo"]] = {"familia": d.get("familia"), "uicn": UICN.get((d.get("iucn") or "").rsplit("/", 1)[-1]),
                           "wikipedia": url, "imagen": archivo, "extracto": extracto}
    print(e["codigo"], e["titulo"], "|", salida[e["codigo"]]["familia"], "|", salida[e["codigo"]]["uicn"], "|",
          archivo or "SIN FOTO", "|", "wp" if url else "SIN WIKIPEDIA")
(AQUI / "datos").mkdir(exist_ok=True)
(AQUI / "datos" / f"{guia}.json").write_text(json.dumps(salida, ensure_ascii=False, indent=2), encoding="utf-8")
(AQUI / "fotos.json").write_text(json.dumps(dict(sorted(fotos.items())), ensure_ascii=False, indent=2), encoding="utf-8")
