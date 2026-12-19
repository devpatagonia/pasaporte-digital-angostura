"""Completa la lista de la 1ª Guía de Aves del embalse Angostura (Colbún, 2023) con datos citables.

Entrada: lista_guia_colbun_2023.json (100 aves; nombres confirmados por el equipo, 19/12/2026).
Salida: aves_angostura.json, aves_angostura.csv e imagenes/AVE-xxx.jpg (≤ 300 KB, RNF12).

Fuentes por ave (todas quedan citadas en el campo `fuentes`):
- Wikidata: taxonomía (orden y familia), nombre en inglés y categoría UICN.
- Wikipedia en español: descripción (extracto, CC BY-SA 4.0, con su enlace).
- Wikimedia Commons: fotografía con licencia libre, autor y enlace.
Lo que no tiene fuente queda en null: no se inventa nada.

Las 7 aves que ya están en la Colección (contenido_real.json) no se duplican: se enlazan con
`especie_coleccion` y usan la imagen que ya tienen.

Uso (desde la raíz del repositorio):  python contenido/aves/generar_aves.py
"""

from __future__ import annotations

import csv
import html
import io
import json
import re
import sys
import time
import urllib.parse
from pathlib import Path

import requests
from PIL import Image

CARPETA = Path(__file__).resolve().parent
RAIZ = CARPETA.parent.parent
ENTRADA = CARPETA / "lista_guia_colbun_2023.json"
SALIDA_JSON = CARPETA / "aves_angostura.json"
SALIDA_CSV = CARPETA / "aves_angostura.csv"
IMAGENES = CARPETA / "imagenes"
CACHE = CARPETA / ".cache_fuentes.json"  # no se versiona (ver .gitignore de la carpeta)

FUENTE_GUIA = {
    "titulo": "1ª Guía de Aves del embalse Angostura (Colbún S.A., Complejo Biobío, 2023)",
    "url": "https://www.colbun.cl/corporativo/sala-de-prensa/noticias-y-comunicados/detalle/2023/12/20/"
    "angostura-ya-cuenta-con-su-1era-guia-de-aves-de-su-embalse",
    "nota": "Listado confirmado por el equipo (Gerald Salazar, 19/12/2026)",
}
CABECERAS = {"User-Agent": "PasaporteDigitalAngostura/1.0 (proyecto academico INACAP)"}
MAXIMO_BYTES = 300 * 1024
ANCHO = 800
UICN = {
    "Q211005": "Preocupación menor (LC)",
    "Q719675": "Casi amenazada (NT)",
    "Q278113": "Vulnerable (VU)",
    "Q11394": "En peligro (EN)",
    "Q219127": "En peligro crítico (CR)",
    "Q3245245": "Datos insuficientes (DD)",
}

# Sinónimos taxonómicos: solo para buscar en Wikidata; la lista conserva el nombre de la guía.
SINONIMOS = {
    "Charadrius collaris": ["Anarhynchus collaris"],
    "Astur chilensis": ["Accipiter chilensis"],
    "Sylviorthorhynchus desmursii": ["Sylviorthorhynchus desmurii"],
    "Dryobates lignarius": ["Veniliornis lignarius", "Picoides lignarius"],
    "Leistes loyca": ["Sturnella loyca"],
}

# Artículos de Wikipedia en español que Wikidata no enlaza a la especie.
ARTICULOS_ES = {
    "Speculanas specularis": "https://es.wikipedia.org/wiki/Speculanas_specularis",
    "Bubulcus ibis": "https://es.wikipedia.org/wiki/Ardea_ibis",
    "Pyrope pyrope": "https://es.wikipedia.org/wiki/Pyrope_pyrope",
}

sesion = requests.Session()
sesion.headers.update(CABECERAS)


def pedir(url: str, **kw) -> requests.Response:
    for intento in range(8):
        try:
            r = sesion.get(url, timeout=60, **kw)
        except requests.ConnectionError:
            time.sleep(10 * (intento + 1))  # conexión cortada por el servidor: se reintenta
            continue
        if r.status_code == 429 or r.status_code >= 500:
            # Se respeta la pausa que pide Wikimedia (Retry-After) o una espera creciente.
            espera = r.headers.get("Retry-After", "")
            time.sleep(int(espera) if espera.isdigit() else 10 * (intento + 1))
            continue
        r.raise_for_status()
        time.sleep(1.0)
        return r
    raise RuntimeError(f"Sin respuesta tras varios intentos: {url}")


def wikidata(nombres: list[str]) -> dict[str, dict]:
    valores = " ".join(f'"{n}"' for n in nombres)
    consulta = f"""
SELECT ?nombre ?item ?iucn ?imagen ?eswiki ?en ?orden ?familia WHERE {{
  VALUES ?nombre {{ {valores} }}
  ?item wdt:P225 ?nombre .
  OPTIONAL {{ ?item wdt:P141 ?iucn }}
  OPTIONAL {{ ?item wdt:P18 ?imagen }}
  OPTIONAL {{ ?eswiki schema:about ?item; schema:isPartOf <https://es.wikipedia.org/> }}
  OPTIONAL {{ ?item wdt:P1843 ?en FILTER(LANG(?en) = "en") }}
  OPTIONAL {{ ?item wdt:P171+ ?o . ?o wdt:P105 wd:Q36602; wdt:P225 ?orden }}
  OPTIONAL {{ ?item wdt:P171+ ?f . ?f wdt:P105 wd:Q35409; wdt:P225 ?familia }}
}}"""
    r = pedir(
        "https://query.wikidata.org/sparql",
        params={"query": consulta, "format": "json"},
    )
    datos: dict[str, dict] = {}
    for fila in r.json()["results"]["bindings"]:
        v = {k: x["value"] for k, x in fila.items()}
        d = datos.setdefault(v["nombre"], {})
        for clave in ("item", "iucn", "imagen", "eswiki", "en", "orden", "familia"):
            if clave in v and clave not in d:
                d[clave] = v[clave]
    return datos


def extracto_wikipedia(url_articulo: str) -> str | None:
    titulo = urllib.parse.unquote(url_articulo.rsplit("/", 1)[1])
    r = pedir(
        "https://es.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(titulo, safe="")
    )
    texto = (r.json().get("extract") or "").strip()
    return texto or None


def metadatos_commons(archivo: str) -> dict:
    r = pedir(
        "https://commons.wikimedia.org/w/api.php",
        params={
            "action": "query",
            "titles": "File:" + archivo,
            "prop": "imageinfo",
            "iiprop": "url|extmetadata",
            "iiurlwidth": ANCHO,
            "format": "json",
        },
    )
    pagina = next(iter(r.json()["query"]["pages"].values()))
    info = pagina["imageinfo"][0]
    meta = info.get("extmetadata", {})

    def limpio(clave: str) -> str | None:
        valor = meta.get(clave, {}).get("value")
        if not valor:
            return None
        return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", valor))).strip() or None

    return {
        "miniatura": info.get("thumburl") or info["url"],
        "pagina": info.get("descriptionurl"),
        "licencia": limpio("LicenseShortName"),
        "autor": limpio("Artist"),
    }


def guardar_jpeg(contenido: bytes, destino: Path) -> int:
    imagen = Image.open(io.BytesIO(contenido)).convert("RGB")
    imagen.thumbnail((ANCHO, ANCHO))
    for calidad in (82, 74, 66, 58, 50):
        bufer = io.BytesIO()
        imagen.save(bufer, "JPEG", quality=calidad, optimize=True, progressive=True)
        if bufer.tell() <= MAXIMO_BYTES:
            destino.write_bytes(bufer.getvalue())
            return bufer.tell()
    raise ValueError(f"No cabe en {MAXIMO_BYTES} bytes: {destino.name}")


def main() -> int:
    aves = json.loads(ENTRADA.read_text(encoding="utf-8"))
    real = json.loads((RAIZ / "contenido" / "contenido_real.json").read_text(encoding="utf-8"))
    coleccion = {e["nombre_cientifico"]: e for e in real["especies"]}
    cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}

    nombres = [a["nombre_cientifico"] for a in aves]
    if "wikidata" not in cache:
        cache["wikidata"] = wikidata(nombres)
        CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=1), encoding="utf-8")
    faltan = {
        alterno: nombre
        for nombre, alternos in SINONIMOS.items()
        if not cache["wikidata"].get(nombre, {}).get("imagen")
        for alterno in alternos
    }
    if faltan:
        for alterno, d in wikidata(list(faltan)).items():
            previo = cache["wikidata"].setdefault(faltan[alterno], {})
            for clave, valor in d.items():
                previo.setdefault(clave, valor)
        CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=1), encoding="utf-8")
    wd = cache["wikidata"]
    cache.setdefault("wikipedia", {})
    cache.setdefault("commons", {})

    sin_datos, sin_foto = [], []
    for ave in aves:
        nombre = ave["nombre_cientifico"]
        d = wd.get(nombre, {})
        fuentes = [FUENTE_GUIA]
        if not d:
            sin_datos.append(nombre)
        if d.get("item"):
            fuentes.append({"titulo": f"Wikidata: {nombre}", "url": d["item"]})
        ave["nombre_ingles"] = d.get("en")
        ave["taxonomia"]["orden"] = d.get("orden")
        ave["taxonomia"]["familia"] = d.get("familia")
        ave["conservacion"]["uicn"] = UICN.get((d.get("iucn") or "").rsplit("/", 1)[-1])
        ave["avistamiento"]["presencia_angostura"] = "confirmada_guia_colbun_2023"

        if not d.get("eswiki") and nombre in ARTICULOS_ES:
            d["eswiki"] = ARTICULOS_ES[nombre]
        if d.get("eswiki"):
            if d["eswiki"] not in cache["wikipedia"]:
                cache["wikipedia"][d["eswiki"]] = extracto_wikipedia(d["eswiki"])
            ave["descripcion"] = cache["wikipedia"][d["eswiki"]]
            if ave["descripcion"]:
                fuentes.append(
                    {
                        "titulo": "Wikipedia en español (CC BY-SA 4.0)",
                        "url": d["eswiki"],
                    }
                )

        propia = coleccion.get(nombre)
        if propia:
            # Ya está en la Colección: no se duplica, se enlaza y usa su imagen.
            ave["especie_coleccion"] = propia["clave"]
            ave["multimedia"]["fotografias"] = [
                {
                    "archivo": f"contenido/imagenes/{propia['clave']}.jpg",
                    "licencia": propia.get("licencia_imagen"),
                    "origen": propia.get("origen_imagen"),
                    "texto_alternativo": propia.get("texto_alternativo"),
                }
            ]
        else:
            ave["especie_coleccion"] = None
            destino = IMAGENES / f"{ave['codigo']}.jpg"
            if d.get("imagen"):
                archivo = urllib.parse.unquote(d["imagen"].rsplit("/", 1)[1])
                if archivo not in cache["commons"]:
                    cache["commons"][archivo] = metadatos_commons(archivo)
                meta = cache["commons"][archivo]
                if not destino.exists():
                    peso = guardar_jpeg(pedir(meta["miniatura"]).content, destino)
                    print(f"  {destino.name}: {peso // 1024} KB")
                ave["multimedia"]["fotografias"] = [
                    {
                        "archivo": f"contenido/aves/imagenes/{destino.name}",
                        "licencia": meta["licencia"],
                        "autor": meta["autor"],
                        "origen": meta["pagina"],
                        "texto_alternativo": (
                            f"Fotografía de {ave['nombre_comun'].lower()} ({nombre})."
                        ),
                    }
                ]
                fuentes.append({"titulo": "Wikimedia Commons (fotografía)", "url": meta["pagina"]})
            else:
                sin_foto.append(nombre)
        ave["fuentes"] = fuentes
        ave["estado_validacion"] = "lista_confirmada_por_equipo"
        ave["fecha_validacion"] = "2026-12-19"
        CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=1), encoding="utf-8")

    SALIDA_JSON.write_text(json.dumps(aves, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    with SALIDA_CSV.open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(
            [
                "codigo",
                "nombre_comun",
                "nombre_cientifico",
                "nombre_ingles",
                "orden",
                "familia",
                "categoria",
                "uicn",
                "especie_coleccion",
                "imagen",
                "licencia_imagen",
                "descripcion",
            ]
        )
        for a in aves:
            foto = (a["multimedia"]["fotografias"] or [{}])[0]
            w.writerow(
                [
                    a["codigo"],
                    a["nombre_comun"],
                    a["nombre_cientifico"],
                    a["nombre_ingles"] or "",
                    a["taxonomia"]["orden"] or "",
                    a["taxonomia"]["familia"] or "",
                    a["categoria"],
                    a["conservacion"]["uicn"] or "",
                    a["especie_coleccion"] or "",
                    foto.get("archivo", ""),
                    foto.get("licencia") or "",
                    a["descripcion"] or "",
                ]
            )
    print(f"Aves: {len(aves)} · sin Wikidata: {sin_datos} · sin foto: {sin_foto}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
