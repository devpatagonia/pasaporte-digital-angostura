"""Compone movil/src/dominio/guias/<guia>.ts a partir de fuentes_guias/<guia>.json (textos escritos a mano, con sus
fuentes) y datos/<guia>.json (lo consultado en Wikidata y Wikipedia). Uso:  python -I contenido/guias/componer.py <guia>
Cada entrada con `cientifico` suma sus datos (nombre científico, familia, categoría UICN) y la fuente de su artículo
de Wikipedia (id «wp-<codigo>»); las fuentes y los grupos van en la guía."""
import json, sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent
guia = sys.argv[1]
spec = json.loads((AQUI / "fuentes_guias" / f"{guia}.json").read_text(encoding="utf-8"))
datos = json.loads((AQUI / "datos" / f"{guia}.json").read_text(encoding="utf-8"))
fuentes = list(spec["fuentes"])
entradas = []
for e in spec["entradas"]:
    d = datos[e["codigo"]]
    ids = list(e["fuentes"])
    if e.get("cientifico"):
        if d["wikipedia"] and not any(f["id"] == f"wp-{e['codigo'].lower()}" for f in fuentes):
            idioma = "es" if d["wikipedia"].startswith("https://es.") else "en"
            fuentes.append({"id": f"wp-{e['codigo'].lower()}", "url": d["wikipedia"],
                            "titulo": f"Wikipedia{' (en inglés)' if idioma == 'en' else ''}: «{e['cientifico']}» (CC BY-SA 4.0)"})
        if d["wikipedia"] and f"wp-{e['codigo'].lower()}" not in ids:
            ids.insert(0, f"wp-{e['codigo'].lower()}")
    datos_ficha = list(e.get("datos", []))
    if e.get("cientifico"):
        datos_ficha.append({"etiqueta": "Nombre científico", "valor": e["cientifico"]})
        if d["familia"]:
            datos_ficha.insert(0, {"etiqueta": "Familia", "valor": d["familia"]})
        if d["uicn"]:
            datos_ficha.insert(1 if d["familia"] else 0, {"etiqueta": "Estado de conservación (UICN)", "valor": d["uicn"]})
    entrada = {"codigo": e["codigo"], "grupo": e["grupo"], "titulo": e["titulo"]}
    if e.get("subtitulo"): entrada["subtitulo"] = e["subtitulo"]
    if e.get("icono"): entrada["icono"] = e["icono"]
    entrada["secciones"] = e["secciones"]
    if datos_ficha: entrada["datos"] = datos_ficha
    if e.get("etiquetas"): entrada["etiquetas"] = e["etiquetas"]
    if e.get("alt"): entrada["textoAlternativo"] = e["alt"]
    entrada["fuentes"] = ids
    entradas.append(entrada)
usadas = {i for e in entradas for i in e["fuentes"]}
fuentes = [f for f in fuentes if f["id"] in usadas]
g = {k: spec[k] for k in ("id", "estacion", "titulo", "boton", "indicacion", "introduccion", "grupos")}
g["entradas"] = entradas
g["fuentes"] = fuentes
if spec.get("notaPie"): g["notaPie"] = spec["notaPie"]
const = "GUIA_" + guia.upper()
ts = (f"// {spec['comentario']}\n// Datos generados con contenido/guias/componer.py desde contenido/guias/fuentes_guias/{guia}.json.\n"
      "import type { GuiaEstacion } from '../guiasEstacion';\n\n"
      f"export const {const}: GuiaEstacion = " + json.dumps(g, ensure_ascii=False, indent=2) + ";\n")
(RAIZ / "movil" / "src" / "dominio" / "guias" / f"{guia}.ts").write_text(ts, encoding="utf-8")
print(guia, len(entradas), "entradas,", len(fuentes), "fuentes")
