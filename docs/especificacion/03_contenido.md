# 03 · Contenido del recorrido

Archivo de desarrollo: `contenido/contenido_prueba.json` (todo marcado `[PRUEBA]`).
Al iniciar, la app lo carga en SQLite si no hay una versión instalada (HU02). En la etapa 5 el mismo
formato se descarga desde la API como paquete versionado con huella SHA-256.

## Alcance acordado para la demostración
- 8 estaciones. Las 7 autoguiadas tienen **1 desafío** (3–4 opciones, exactamente una correcta)
  y **2 especies** cada una. La 8.ª (Tour de la Energía, guiada) no tiene desafío ni especies.
- 14 especies en total (algunas pueden repetirse entre estaciones; en la colección cuentan una vez).
- 4 insignias (abajo).
- Cada texto con su fuente. Cada imagen con su licencia y ≤ 300 KB (RNF12).
- El contenido real lo redacta el equipo a partir de fuentes citables y lo valida el centro
  (Informe 2, Tabla 30 y Anexo D). Registrar cada fuente en `docs/fuentes/README.md`.

## Formato (JSON)

```json
{
  "version": { "numero": 1, "estado": "PRUEBA" },
  "aviso": "Contenido provisional…",
  "estaciones": [
    {
      "codigo": "EST-01", "orden": 1, "nombre": "Ciclo de la vida", "tema": "…",
      "autoguiada": true, "pos_x": 12.0, "pos_y": 30.0,
      "texto": "[PRUEBA] …", "fuente": "…", "imagen": null, "licencia_imagen": null,
      "especies": ["ESP-01", "ESP-02"],
      "desafio": {
        "enunciado": "[PRUEBA] …",
        "retroalimentacion": "[PRUEBA] …",
        "opciones": [
          { "texto": "…", "es_correcta": true },
          { "texto": "…", "es_correcta": false },
          { "texto": "…", "es_correcta": false }
        ]
      }
    }
  ],
  "especies": [
    { "clave": "ESP-01", "nombre_comun": "…", "nombre_cientifico": "…",
      "estado_conservacion": "…", "descripcion": "…", "lugar_observacion": "…",
      "imagen": null, "licencia_imagen": null }
  ],
  "insignias": [
    { "nombre": "…", "descripcion": "…", "tipo_regla": "estaciones_visitadas", "umbral": 3 }
  ]
}
```

## Validaciones al cargar (si falla, no se instala y se informa el error)
- Códigos únicos con formato `EST-NN`; órdenes 1..N sin repetir.
- Cada desafío con 3–4 opciones y exactamente una correcta.
- Toda especie referenciada existe; toda imagen (de estación o de especie) tiene `licencia_imagen`. Sin imagen,
  la licencia puede ser `null`.
- Una especie no se repite dentro de la misma estación.
- El umbral de la insignia `recorrido_completo` es igual al total de estaciones.
- `pos_x` y `pos_y` entre 0 y 100.

## Insignias de la demostración

| Nombre | Regla | Umbral | Cubre |
|---|---|---|---|
| Primeros pasos | estaciones_visitadas | 3 | CP-08 |
| Naturalista | especies_descubiertas | 6 | HU06, HU10 |
| Mente curiosa | desafios_respondidos | 4 | HU08, HU10 |
| Pasaporte completo | recorrido_completo | 8 | KPI-01 |
