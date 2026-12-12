# Fuentes del contenido

Registra aquí cada material de Colbún o del Centro de Visitantes: qué es, de dónde salió
(URL o "entregado por el centro" + fecha) y su licencia. El modelo de datos exige fuente por
estación y licencia por imagen.

| Archivo | Descripción | Origen | Fecha | Licencia |
|---|---|---|---|---|
| — | Temas generales del centro | https://angosturadelbiobio.cl/?p=4383 | 30/10/2026 | Consulta pública |
| — | 8 estaciones, 7 autoguiadas, 20 min | https://chileestuyo.cl/destacado/centro-de-visitantes-2/ | 30/10/2026 | Consulta pública |
| — | 101 especies de aves identificadas | https://colbun.cl/docs/default-source/noticias/2024/diciembre/05/cp-10-anos-central-angostura.pdf | 30/10/2026 | Consulta pública |
| `@expo-google-fonts/oswald` (Oswald 600 y 700) | Tipografía de títulos cortos y cifras de la app (`src/tema/tipografia.ts`) | https://fonts.google.com/specimen/Oswald (paquete npm `@expo-google-fonts/oswald`) | 05/11/2026 | SIL Open Font License 1.1 (uso libre, incluido embebido en apps; texto de la licencia en el paquete) |
| `docs/capturas/recursos-bienvenida/logo-angostura-biobio*.webp` | Logo de la marca Angostura del Biobío (Bienvenida) | Entregado por el Centro de Visitantes (Colbún) | Sept. 2026 | Uso autorizado por el encargado del centro (`docs/fuentes/marca/autorizacion.md`, sección 4) |
| `docs/capturas/recursos-bienvenida/mascota*.webp` | Mascota del Centro de Visitantes (Bienvenida) | Entregada por el Centro de Visitantes (Colbún) | Sept. 2026 | Uso autorizado por el encargado del centro (`docs/fuentes/marca/autorizacion.md`, sección 4) |
| `contenido/imagenes/prueba_estacion_01.png` | `[PRUEBA]` Ilustración sintética de estación (embalse y cerros, 800 × 450 px, 7.062 bytes, SHA-256 `a45bba02080ff5483378470bc26b051dbe30a652e9090612ed3de2f773da7d76`) | `[PRUEBA]` imagen sintética generada por el equipo | 30/11/2026 | `[PRUEBA]` imagen sintética generada por el equipo |
| `contenido/imagenes/prueba_especie_01.png` | `[PRUEBA]` Ilustración sintética de especie de flora (600 × 600 px, 8.393 bytes, SHA-256 `e715a860703a4ec1ab28eac223f7bfe63d3354088c79b80a1e858835ccb49356`) | `[PRUEBA]` imagen sintética generada por el equipo | 30/11/2026 | `[PRUEBA]` imagen sintética generada por el equipo |

## Fuentes de `contenido/contenido_real.json` (pendiente de validación del Centro)

Los textos de las estaciones y los desafíos salen de `contenido_recorrido_borrador.md`, que cita sus fuentes. Las
fichas de especies son redacción propia a partir de estas páginas, consultadas el 11/12/2026 (fuentes secundarias,
salvo la del ciprés). El Inventario Nacional de Especies (`especies.mma.gob.cl`) no respondió ese día.

| Especie | Fuentes de la ficha |
|---|---|
| ESP-01 Pitra | https://es.wikipedia.org/wiki/Myrceugenia_exsucca |
| ESP-02 Huala | https://es.wikipedia.org/wiki/Podiceps_major |
| ESP-03 Roble | https://es.wikipedia.org/wiki/Nothofagus_obliqua |
| ESP-04 Raulí | https://es.wikipedia.org/wiki/Nothofagus_alpina |
| ESP-05 Perdiz chilena | https://www.avesdechile.cl/064.htm y https://es.wikipedia.org/wiki/Nothoprocta_perdicaria |
| ESP-06 Turca | https://www.avesdechile.cl/170.htm y https://es.wikipedia.org/wiki/Pteroptochos_megapodius |
| ESP-07 Cormorán yeco | https://en.wikipedia.org/wiki/Neotropic_cormorant y https://es.wikipedia.org/wiki/Phalacrocorax_brasilianus |
| ESP-08 Garza grande | https://es.wikipedia.org/wiki/Ardea_alba |
| ESP-09 Guindo santo | https://en.wikipedia.org/wiki/Eucryphia_glutinosa |
| ESP-10 Corcolén (género) | https://es.wikipedia.org/wiki/Azara_(planta) |
| ESP-11 Ciprés de la cordillera | https://es.wikipedia.org/wiki/Austrocedrus_chilensis; estado de conservación: RCE, proceso 14 (MMA) |
| ESP-12 Coihue | https://es.wikipedia.org/wiki/Nothofagus_dombeyi |
| ESP-13 Churrín del norte | https://www.avesdechile.cl/458.htm; endemismo según https://angosturadelbiobio.cl/?cat=10 |
| ESP-14 Martín pescador | https://es.wikipedia.org/wiki/Megaceryle_torquata |

### Revisión de temas (versión 101, 12/12/2026)

El equipo comparó cada estación con el tema que le asigna el museo. Las especies pasaron a la estación de su tema
(los árboles del Arboretum a Flora local y las aves del embalse a Fauna local; las estaciones 4, 5 y 6 quedaron sin
especies) y estos textos se completaron con fuentes consultadas el 12/12/2026:

| Estación | Qué se agregó | Fuentes |
|---|---|---|
| EST-03 Fauna local | Mamíferos de la precordillera (puma, zorro, chingue, pudú, coipo), peces nativos (bagre grande, puye) y el monitoreo de peces del embalse | https://es.wikipedia.org/wiki/Santa_B%C3%A1rbara_(Chile), sección «Flora y Fauna» (fuente secundaria, a escala de comuna); https://colbun.cl/docs/default-source/noticias/2024/diciembre/05/cp-10-anos-central-angostura.pdf («monitoreo de fauna íctica») |
| EST-04 Proyecto hidroeléctrico | Diseño y construcción: estudio ambiental aprobado en 2009, obras desde febrero de 2010, etapas (caminos y túneles; presa y caverna de máquinas de 59 × 177 m), más de 4.000 trabajadores (34 % de Santa Bárbara y Quilaco), embalse de 641 ha, ríos Biobío y Huequecura | https://www.eldinamo.cl/ambiente/2014/07/08/colbun-inaugura-central-angostura-el-mayor-proyecto-hidroelectrico-en-10-anos-en-chile/; 323,8 MW según Colbún (2024) |
| EST-05 Comuna de Quilaco | Tradiciones por localidad: Fiesta de la Cereza (Loncopangue), Fiesta del Chivo (Piñiquihue), Cruz de Mayo, artesanía en lana y madera, miel y doma de caballos; la comuna no tiene una celebración común | Plan Municipal de Cultura de Quilaco 2026-2030, https://www.cultura.gob.cl/redcultura/wp-content/uploads/sites/69/2026/10/pmc-quilaco-2026-2030.pdf (págs. 20, 45, 49 y 52); https://es.wikipedia.org/wiki/Quilaco («inexistencia de tradiciones y celebraciones comunes») |
| EST-06 Comuna de Santa Bárbara | Fiesta patronal del 4 de diciembre en el único santuario de Chile dedicado a Santa Bárbara, Capital Nacional de la Miel, Festival de la Miel en febrero y cantos pewenche (Ül, 2024) | https://es.wikipedia.org/wiki/Santa_B%C3%A1rbara_(Chile), secciones «Economía» y «Cultura» (fuente secundaria); https://www.cultura.gob.cl/plan-lectura/fomento-lector-en-santa-barbara-culmino-con-el-lanzamiento-de-ul-repertorio-de-cantos-pewenche/ |
| EST-08 Tour de la Energía | Nombra la represa en la visita guiada | Tema del museo entregado por el equipo (12/12/2026) |

No se encontró en fuentes web ningún mamífero registrado en el parque mismo: la lista de EST-03 es la de la comuna
de Santa Bárbara y el texto lo dice así («en la precordillera»).

### Banco de preguntas del quiz (`contenido/banco_preguntas.csv`, 12/12/2026)

Cada una de las 120 preguntas cita su fuente en la columna `fuente`. Además de las fuentes de arriba, se usaron:
https://es.wikipedia.org/wiki/Ciclo_hidrol%C3%B3gico, https://es.wikipedia.org/wiki/R%C3%ADo_Biob%C3%ADo y
https://es.wikipedia.org/wiki/Central_hidroel%C3%A9ctrica (EST-01 y EST-08);
https://www.mch.cl/angostura-la-primera-gran-hidroelectrica-que-entra-en-operacion-en-casi-diez-anos/ y
https://www.mch.cl/colegio-de-ingenieros-analiza-la-puesta-en-marcha-de-la-central-hidroelectrica-angostura/ (llenado
del embalse, distancia a Los Ángeles y caudal de diseño); https://angosturadelbiobio.cl/?p=15248 (Laguna Cañicura);
https://angosturadelbiobio.cl/?p=4030 (sendero Huequecura, más de 15 especies nativas) y
https://chileestuyo.cl/destacado/centro-de-visitantes-2/ (8 estaciones, la octava guiada).

**Decisión del equipo (12/12/2026):** el contenido se completa de forma autónoma con fuentes web confiables y
citadas; no se espera información del Centro.

**Confirmaciones del equipo (11/12/2026).** El Centro no entregará bases de datos oficiales, así que bastan fuentes
web confiables. Huala, cormorán yeco, garza grande y martín pescador están registradas en el parque según los
monitoreos de avifauna de Colbún. La cifra de 93 aves es la de los monitoreos 2017-2020 y la de más de 100 es la de
la 1ª Guía de Aves del embalse Angostura. El churrín del norte se mantiene como endémico y el corcolén como *Azara* sp.
