# 03 · Contenido del recorrido

La app empaqueta `contenido/contenido_real.json` (versión **106**; copia en `movil/assets/contenido/`, con
`npm run contenido:copiar`; una prueba exige que sean idénticas). Va sin marcas `[PRUEBA]`; la app avisa en Ajustes que
está pendiente de validación del Centro. `contenido/contenido_prueba.json` (todo marcado `[PRUEBA]`, versión 3) se
conserva para Jest, pytest y los guiones e2e. Las versiones nuevas del panel deben ser mayores que 106.
La 101 (12/12/2026) aplica la revisión de temas contra el museo: cada especie va en la estación de su tema,
los textos de las estaciones 3 a 6 se completaron con fuentes citadas y la 8.ª nombra la represa.
La 102 (12/12/2026) agrega una foto con licencia libre a cada una de las 14 especies (créditos en
`docs/fuentes/README.md`).
La 103 (12/12/2026) agrega una foto con licencia libre (16:9) a cada una de las 8 estaciones (créditos en el mismo
README).
La 104 (19/12/2026) pasa de 4 a 15 insignias (INS-05 a INS-15) y usa los tipos de regla nuevos `rondas_superadas` y
`plumas_obtenidas` (ver «Tipos de regla de las insignias»).
La 106 (21/12/2026) solo enriquece con datos citados el texto de las estaciones 1 a 7 (mismas 18 insignias, desafíos y especies).
El catálogo `movil/src/idiomas/recorrido.json` conserva también las siete traducciones de la 105 para que las visitas
iniciadas con esa versión puedan seguir en inglés sin conexión (RN01).
La 105 (19/12/2026) pasa a 18 insignias: INS-16 `vuelo_perfecto` (umbral 1), INS-17 `racha_maxima` (umbral 10) e
INS-18 `gran_travesia` (umbral 1), tipos nuevos de la migración 0013.
Al iniciar, la app lo carga en SQLite si no hay versión instalada (HU02) o si su `version.numero` es **mayor** que el
instalado. Con el mismo número no recarga nada, aunque el JSON haya cambiado. Un número menor o un JSON inválido
(con algo ya instalado) se descarta. El detalle y el trato de RN01 están en `02_datos_locales.md`, «Recarga del
contenido por versión». En la etapa 5 el mismo formato se descarga desde la API como paquete versionado con huella
SHA-256.

Versión actual del contenido de prueba: **3** (etapa 5: `orden` en cada opción y `codigo` en cada insignia, para que
los eventos identifiquen el contenido por claves estables; antes, versión 2 con `grupo` en las especies).
El servidor carga este mismo archivo con el mismo número de versión (comando de carga; idempotente por número).

## Alcance acordado para la demostración
- 8 estaciones. Las 7 autoguiadas tienen **1 desafío** (3–4 opciones, exactamente una correcta).
  La 8.ª (Tour de la Energía, guiada) no tiene desafío ni especies, y la app la marca como «Estación
  guiada» en la estación y en el mapa.
- Cada especie va en la estación cuyo tema le corresponde; una estación puede tener **0 o más** especies.
  En `contenido_real.json`: EST-01 Ciclo de la vida 2 (pitra, huala), EST-02 Flora local 6 (los árboles del
  Arboretum), EST-03 Fauna local 5 (aves), EST-07 Destino turístico 1 (martín pescador) y EST-04 a EST-06
  ninguna, porque su tema no es biológico. El contenido de prueba conserva 2 por estación (tabla de abajo).
- 14 especies en total (algunas pueden repetirse entre estaciones; en la colección cuentan una vez).
- 15 insignias en `contenido_real.json` (v104) y 4 en el contenido de prueba (abajo).
- Cada texto con su fuente. Cada imagen con su licencia y ≤ 300 KB (RNF12).
- El contenido real lo redacta el equipo a partir de fuentes citables y lo valida el centro
  (Informe 2, Tabla 30 y Anexo D). Registrar cada fuente en `docs/fuentes/README.md`.

## Formato (JSON)

```json
{
  "version": { "numero": 2, "estado": "PRUEBA" },
  "aviso": "Contenido provisional…",
  "estaciones": [
    {
      "codigo": "EST-01", "orden": 1, "nombre": "Ciclo de la vida", "tema": "…",
      "autoguiada": true, "pos_x": 12.0, "pos_y": 30.0,
      "texto": "[PRUEBA] …", "fuente": "…",
      "imagen": null, "licencia_imagen": null, "origen_imagen": null, "texto_alternativo": null,
      "especies": ["ESP-01", "ESP-02"],
      "desafio": {
        "enunciado": "[PRUEBA] …",
        "retroalimentacion": "[PRUEBA] …",
        "opciones": [
          { "orden": 1, "texto": "…", "es_correcta": true },
          { "orden": 2, "texto": "…", "es_correcta": false },
          { "orden": 3, "texto": "…", "es_correcta": false }
        ]
      }
    }
  ],
  "especies": [
    { "clave": "ESP-01", "nombre_comun": "…", "nombre_cientifico": "…", "grupo": "flora",
      "estado_conservacion": "…", "descripcion": "…", "lugar_observacion": "…",
      "imagen": null, "licencia_imagen": null, "origen_imagen": null, "texto_alternativo": null }
  ],
  "imagenes": [
    { "sha256": "<64 hex minúsculas>", "tamano_bytes": 5658, "tipo_mime": "image/png" }
  ],
  "insignias": [
    { "codigo": "INS-01", "nombre": "…", "descripcion": "…", "tipo_regla": "estaciones_visitadas", "umbral": 3 }
  ]
}
```

## Validaciones al cargar (si falla, no se instala y se informa el error)
- Códigos únicos con formato `EST-NN`; órdenes 1..N sin repetir.
- Cada desafío con 3–4 opciones y exactamente una correcta. Cada opción lleva `orden` (1..N, sin repetir dentro del
  desafío); los eventos de respuesta la identifican por ese número. Cada estación tiene a lo sumo un desafío.
- Cada insignia lleva `codigo` (`INS-NN`, único en la versión); los eventos de insignia la identifican por él.
  La app (`src/dominio/contenido.ts`, parte 5b) y el servidor validan ambas al cargar. Si falta un `orden` o un
  `codigo`, o se repite, la versión no se instala y se informa el error, p. ej. «Estacion 3 desafio: los "orden" de
  las opciones deben ser 1..3 sin repetir» o «Insignia 2: "codigo" debe tener formato INS-NN». La app guarda ambos
  en SQLite (`opcion.orden`, `insignia.codigo`; migración 003). El `orden` no tiene que coincidir con la posición
  en la lista.
- Cada especie lleva `clave` con formato `ESP-NN` (`ESP-01`…), única en la versión; las estaciones la nombran en su
  lista `especies`. Desde la parte 6b el servidor la guarda como `especie.codigo` (migración 0005) y rechaza una clave
  con otro formato al cargar; en el panel el código se fija al crear la especie y no se edita.
- `"estado": "PRUEBA"` en `version` **no es un estado del servidor**: el servidor guarda las versiones cargadas desde
  archivo con `origen = 'archivo'` y `estado = 'publicada'` (retira la publicada anterior en la misma transacción).
- **Imágenes (parte 6f, RNF12, RNF06):** constantes únicas compartidas entre API y app: tamaño máximo por imagen
  **`307200` bytes (300 KiB)**, lado mayor **`<= 1600` px**, formatos admitidos **`image/jpeg`**, **`image/webp`** y
  **`image/png`**, y tamaño total de la versión (bytes del JSON canónico + suma de `tamano_bytes` de todas las imágenes
  únicas en `imagenes`) **`<= 83886080` bytes (80 MiB)**.
- En cada estación y cada especie, `imagen` es `null` o el `sha256` (64 hex minúsculas) de una entrada presente en el
  manifiesto raíz `imagenes`. Si `imagen` no es `null`, son obligatorios `licencia_imagen`, `origen_imagen` y
  `texto_alternativo` (1..200 caracteres, no vacíos). Si `imagen` es `null`, los tres metadatos deben ser `null` (u
  omitirse en JSON anteriores sin imagen).
- El manifiesto `imagenes` lista sin repetir (ordenado por `sha256`) todas y solo las imágenes referenciadas por al
  menos una estación o especie de la versión; cada entrada declara `sha256`, `tamano_bytes` (`1..307200`) y
  `tipo_mime` (`image/jpeg`, `image/webp` o `image/png`).
- Toda especie referenciada existe.
- Una especie no se repite dentro de la misma estación (sí puede estar en dos estaciones: en la colección cuenta una vez).
- Toda especie aparece en al menos una estación (si no, nunca podría descubrirse).
- Cada especie tiene `grupo` obligatorio: `"flora"` o `"fauna"`, en minúsculas. Si falta: «Especie N: falta "grupo"
  (debe ser "flora" o "fauna")». Con otro valor: «Especie N: "grupo" debe ser "flora" o "fauna" (se recibio …)».
- `estado_conservacion` y `lugar_observacion` pueden ser `null`.
- El umbral de la insignia `recorrido_completo` es igual al total de estaciones.
- `tipo_regla` es uno de los seis tipos de la sección «Tipos de regla de las insignias»; otro valor se rechaza.
- `pos_x` y `pos_y` entre 0 y 100.

## Grupo de las especies de prueba

Se asigna por el tema de la estación donde aparece cada especie. En las estaciones sin tema biológico se asigna una
especie de cada grupo, para dejar 7 de flora y 7 de fauna. Es provisional, como todo el contenido `[PRUEBA]`.

| Estación | Especies | Grupo |
|---|---|---|
| EST-01 Ciclo de la vida | ESP-01 · ESP-02 | flora · fauna |
| EST-02 Flora local | ESP-03 · ESP-04 | flora · flora |
| EST-03 Fauna local | ESP-05 · ESP-06 | fauna · fauna |
| EST-04 Proyecto hidroeléctrico | ESP-07 · ESP-08 | flora · fauna |
| EST-05 Comuna de Quilaco | ESP-09 · ESP-10 | flora · fauna |
| EST-06 Comuna de Santa Bárbara | ESP-11 · ESP-12 | flora · fauna |
| EST-07 Destino turístico | ESP-13 · ESP-14 | flora · fauna |

## Banco de preguntas del quiz de práctica (12/12/2026)

> **19/12/2026:** el quiz se unificó con el desafío de cada estación: el banco aporta las preguntas 2..N del Desafío
> (las de esa estación y la dificultad elegida); la pregunta 1 es siempre el desafío oficial del contenido. Ver
> `01_pantallas.md`, «Desafío».

Ampliación del desafío pedida por el equipo. El **desafío de cada estación no cambia** (1 pregunta, «Completada»,
primer intento, insignias y eventos). El quiz es un **modo de práctica aparte**: el visitante elige «Todo el
recorrido» o una estación, la dificultad (Fácil, Medio, Difícil) y 5, 10, 15 o 20 preguntas, que salen al azar
prefiriendo las no vistas en la sesión de la app. No da sellos ni insignias, no escribe en SQLite, no genera eventos
ni se sincroniza, y funciona sin conexión (RNF01, RNF09).

- **Fuente editable:** `contenido/banco_preguntas.csv` (UTF-8, separador `;`, comillas dobles cuando hace falta).
  Columnas: `codigo` (`PRG-NNN`), `estacion` (`EST-NN` del contenido real), `dificultad` (`facil`, `medio`,
  `dificil`), `enunciado`, `correcta`, `distractor_1`, `distractor_2`, `distractor_3` (opcional), `retroalimentacion`
  `fuente` y `pista` (19/12/2026). La correcta va siempre en su columna: la app mezcla el orden de las opciones.
- **Pistas (comodín «Pista del guía», 19/12/2026):** `pista` es una oración de hasta 120 caracteres, amable con
  niños, que orienta sin decir la respuesta ni descartar opciones por nombre; sale solo de la retroalimentación y la
  fuente de esa misma pregunta. Las pistas de los desafíos oficiales van en `contenido/pistas_desafios.csv`
  (columnas `estacion;pista`, una fila por estación autoguiada EST-01 a EST-07), basadas solo en el texto de la
  estación y la retroalimentación del desafío; EST-08 (guiada, sin desafío) no tiene. En la app: `pista` en
  `PreguntaBanco` y `PreguntaQuiz`, y `pistaDesafio(codigoEstacion)` en `src/dominio/quiz.ts` (`null` si no hay).
- **Carga masiva:** `npm run banco:cargar` (en `movil/`) valida la planilla y `pistas_desafios.csv`, y escribe
  `contenido/banco_preguntas.json` (con `pista` en cada pregunta y el objeto `pistas_desafio`,
  `{"EST-01": "...", ...}`) y su copia idéntica en `movil/assets/contenido/`. Si hay errores no escribe nada y los
  lista por fila.
- **Validaciones** (script y `validarBanco` en `src/dominio/quiz.ts`): códigos únicos, estación existente, dificultad
  conocida, textos y fuente no vacíos, 3 o 4 opciones distintas con una sola correcta, sin `[PRUEBA]` y al menos
  **20 preguntas por dificultad** (alcanza para un quiz de 20 en todo el recorrido). Pistas: presentes, de hasta 120
  caracteres, sin el texto literal de la opción correcta y (en el script) sin la palabra «prueba»; las 7 estaciones
  autoguiadas con pista de desafío.
- **Banco actual (versión 1, ampliado el 19/12/2026):** 183 preguntas, todas con fuente citada
  (`docs/fuentes/README.md`): 24 por estación en EST-01 a EST-07 (8 por dificultad) y 15 en EST-08 (5 por
  dificultad). Las rondas de una sola estación sacan de ahí sus preguntas; las cantidades que no alcanzan se muestran
  deshabilitadas.
- El banco no pasa por el servidor ni por el panel: se actualiza editando la planilla, cargándola y publicando una
  nueva compilación de la app.

## Tipos de regla de las insignias

Desde el 19/12/2026 hay nueve tipos: seis desde la v104 (15 insignias, migración 0012) y tres más desde la v105
(18 insignias, migración 0013). La app calcula el otorgamiento y envía `insignia_obtenida` con el código `INS-NN`; el
servidor solo acepta, valida y guarda el tipo (CHECK `ck_insignia_tipo_regla`).

| `tipo_regla` | Qué cuenta en la sesión | Umbral válido |
|---|---|---|
| `estaciones_visitadas` | Estaciones distintas visitadas | 1 a total de estaciones |
| `recorrido_completo` | Estaciones distintas visitadas | Exactamente el total de estaciones (si no, error) |
| `especies_descubiertas` | Especies distintas de la colección | 1 a especies presentes en las estaciones |
| `desafios_respondidos` | Desafíos distintos con respuesta | 1 a estaciones con desafío |
| `rondas_superadas` | Estaciones distintas de la versión con al menos una ronda del desafío superada | 1 a estaciones con desafío (7 en la v104) |
| `plumas_obtenidas` | Suma, por estación, de las mejores plumas (0 a 3) de la sesión | 1 a 3 × estaciones con desafío (21 en la v104) |
| `vuelo_perfecto` | Estaciones distintas con una ronda superada con 3 plumas en modo Experto | 1 a estaciones con desafío (7 en la v105) |
| `racha_maxima` | Mejor racha de aciertos seguidos de la sesión, en una ronda o en la Gran Travesía de 20 preguntas | 1 a 20 |
| `gran_travesia` | La sesión superó la Gran Travesía | Exactamente 1 |

El umbral siempre va de 1 a 32767 (error fuera de ese rango). Un umbral mayor que el máximo de la tabla no impide
cargar ni publicar (tampoco en `gran_travesia`, solo `recorrido_completo` exige su valor), igual que en los cuatro
tipos anteriores: el servidor y el panel lo muestran como advertencia
(«Insignia INS-15: pide 22 plumas, pero la versión tiene 7 estaciones con desafío (21 plumas como máximo); nadie
podría obtenerla.»).

## Insignias de la demostración

| Nombre | Regla | Umbral | Cubre |
|---|---|---|---|
| Primeros pasos (INS-01) | estaciones_visitadas | 3 | CP-08 |
| Naturalista (INS-02) | especies_descubiertas | 6 | HU06, HU10 |
| Mente curiosa (INS-03) | desafios_respondidos | 4 | HU08, HU10 |
| Pasaporte completo (INS-04) | recorrido_completo | 8 | KPI-01 |
