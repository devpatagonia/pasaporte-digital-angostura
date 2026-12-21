"""Imprime el comienzo del artículo de Wikipedia en español de cada título dado (para leer los datos que se citarán).
Uso:  python -I contenido/guias/extractos.py <caracteres> "Título 1" "Título 2" …"""
import json, sys, time, urllib.error, urllib.parse, urllib.request

sys.stdout.reconfigure(encoding="utf-8")
N = int(sys.argv[1])
H = {"User-Agent": "PasaporteDigitalAngostura/1.0 (proyecto academico INACAP)"}
for t in sys.argv[2:]:
    u = "https://es.wikipedia.org/w/api.php?" + urllib.parse.urlencode(
        {"action": "query", "format": "json", "prop": "extracts", "explaintext": 1, "titles": t, "redirects": 1})
    for intento in range(8):
        try:
            datos = json.load(urllib.request.urlopen(urllib.request.Request(u, headers=H)))
            break
        except urllib.error.HTTPError as err:
            if err.code != 429:
                raise
            time.sleep(int(err.headers.get("Retry-After", "0") or 0) or 15 * (intento + 1))
    p = next(iter(datos["query"]["pages"].values()))
    time.sleep(1.5)
    x = (p.get("extract") or "").replace("\n\n", "\n")
    print("##", t, "|", p.get("title"), "\n", x[:N], "\n")
