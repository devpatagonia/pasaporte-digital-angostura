"""Une, en orden, los textos que faltan (falta.json, de faltantes.mjs) con su traducción (en.json: lista de textos en
inglés) y los suma a movil/src/idiomas/guias.json. Uso:  python -I contenido/guias/traducir.py falta.json en.json"""
import json, sys
falta = json.load(open(sys.argv[1], encoding="utf-8"))
en = json.load(open(sys.argv[2], encoding="utf-8"))
assert len(falta) == len(en), f"faltan {len(falta)} textos y hay {len(en)} traducciones"
ruta = "movil/src/idiomas/guias.json"
try:
    actual = json.load(open(ruta, encoding="utf-8"))
except FileNotFoundError:
    actual = {}
actual.update(dict(zip(falta, en)))
json.dump(actual, open(ruta, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
open(ruta, "a", encoding="utf-8").write("\n")
print(len(actual), "traducciones en guias.json")
