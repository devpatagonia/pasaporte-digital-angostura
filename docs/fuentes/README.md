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

### Fotos de las especies (versión 102, 12/12/2026)

Fotos de Wikimedia Commons elegidas por el equipo, con licencia CC0, CC BY o CC BY-SA. Cada una se recortó en
cuadrado centrado en la especie (la ficha la muestra 1:1), se redujo a 1200 px o menos y 300 KB o menos (RNF12) y se
guardó como JPEG sin metadatos. La app muestra bajo la foto «Imagen: <autor> / Wikimedia Commons · <licencia>»
(`origen_imagen` y `licencia_imagen` de cada especie). Las versiones reducidas de las fotos CC BY-SA mantienen esa
licencia. Varias se tomaron fuera del Biobío o en jardines botánicos; son la misma especie.

| Archivo | Descripción | Origen | Fecha | Licencia |
|---|---|---|---|---|
| `contenido/imagenes/ESP-01.jpg` | Pitra (1200 × 1200 px, 290.086 bytes, SHA-256 `9687e3eacdccbf587b0999dba7488249df7160fb8bd76980afe442099bb54719`) | Consultaplantas, https://commons.wikimedia.org/wiki/File:Myrceugenia_exsucca_2c.JPG | 12/12/2026 | CC BY-SA 4.0 |
| `contenido/imagenes/ESP-02.jpg` | Huala (1080 × 1080 px, 293.676 bytes, SHA-256 `87a96b35731e7bcf738952170e5400942ac7df0afd64c49992d6607fec6fd86f`) | delafuentedario, https://commons.wikimedia.org/wiki/File:Great_Grebe_Podiceps_major,_La_Laguna,_Valpara%C3%ADso,_Chile_1.jpg | 12/12/2026 | CC BY 4.0 |
| `api/app/panel/estaticos/ave-ingreso.jpg` | Copia de ESP-02 (Huala) para el ingreso del panel web; el crédito «Foto: delafuentedario, CC BY 4.0» se muestra en esa pantalla | delafuentedario, https://commons.wikimedia.org/wiki/File:Great_Grebe_Podiceps_major,_La_Laguna,_Valpara%C3%ADso,_Chile_1.jpg | 20/12/2026 | CC BY 4.0 |
| `contenido/imagenes/ESP-03.jpg` | Roble (1200 × 1200 px, 260.864 bytes, SHA-256 `0ff6e08618481817c046f3be38ce414f7c6fafcb0c9e3fffa5b54d308cba5c33`) | Krzysztof Ziarnek, Kenraiz, https://commons.wikimedia.org/wiki/File:Nothofagus_obliqua_kz01.jpg | 12/12/2026 | CC BY 4.0 |
| `contenido/imagenes/ESP-04.jpg` | Raulí (1200 × 1200 px, 286.018 bytes, SHA-256 `0fee8521dc78c719ae8c2bfedb039fc0ce2087ad40ef22d795e5560dbd79183a`) | Warren Bohmwald, https://commons.wikimedia.org/wiki/File:Nothofagus_alpina_-_Warren_Bohmwald_-_458879123.jpeg | 12/12/2026 | CC0 (dominio público) |
| `contenido/imagenes/ESP-05.jpg` | Perdiz chilena (960 × 960 px, 290.754 bytes, SHA-256 `9168f294b9273a8901bb6abf1047ddb5aa0e47719f73cfb1bab0d007842b1f72`) | Pablo Maass Zepeda, https://commons.wikimedia.org/wiki/File:Nothoprocta_perdicaria_-_Pablo_Maass_Zepeda_-_581896197.jpeg | 12/12/2026 | CC BY-SA 4.0 |
| `contenido/imagenes/ESP-06.jpg` | Turca (1200 × 1200 px, 294.555 bytes, SHA-256 `3a7312b5c7711224d0d66a868a01a3c26227a45ebda0e9ca5b554df24e94a701`) | Craigthebirder, https://commons.wikimedia.org/wiki/File:Moustached_turca.jpg | 12/12/2026 | CC BY-SA 4.0 |
| `contenido/imagenes/ESP-07.jpg` | Cormorán yeco (1200 × 1200 px, 95.016 bytes, SHA-256 `cc4f3ccce605c79960dd0f4d8df0ac270e3233c4e96225f34a4a4d11d9ab7b9a`) | Charles J. Sharp, https://commons.wikimedia.org/wiki/File:Neotropic_cormorant_(Nannopterum_brasilianum_brasilianum)_in_flight_Maipo.jpg | 12/12/2026 | CC BY-SA 4.0 |
| `contenido/imagenes/ESP-08.jpg` | Garza grande (1200 × 1200 px, 72.924 bytes, SHA-256 `6a3500d703e561e52f99344ad62068177022a88e68b0ac0e8e8fb234a808437b`) | Hobbyfotowiki, https://commons.wikimedia.org/wiki/File:Great_egret_(great_egret_(Ardea_alba)_at_Federsee,_Germany)_at_Federsee.jpg | 12/12/2026 | CC0 (dominio público) |
| `contenido/imagenes/ESP-09.jpg` | Guindo santo (960 × 960 px, 290.219 bytes, SHA-256 `98b04d4943e53a8370fdbced86e99a60e980200b7a598bbf12b0e6c76a8b7d00`) | Daderot, https://commons.wikimedia.org/wiki/File:Eucryphia_glutinosa_-_Botanischer_Garten_Freiburg_-_DSC06438.jpg | 12/12/2026 | CC0 (dominio público) |
| `contenido/imagenes/ESP-10.jpg` | Corcolén (921 × 921 px, 226.872 bytes, SHA-256 `7759452273fa3b0d8b92296f5974d74dd64170972633d3c96fc7a7645bbc4427`) | Dick Culbert from Gibsons, B.C., Canada, https://commons.wikimedia.org/wiki/File:Azara_integrifolia_(8643721777).jpg | 12/12/2026 | CC BY 2.0 |
| `contenido/imagenes/ESP-11.jpg` | Ciprés de la cordillera (1080 × 1080 px, 301.102 bytes, SHA-256 `8f897442654e1100cc5a2d4312227fe9c91ba6dd7e39270c2d2fb12149ffa868`) | Krzysztof Ziarnek, Kenraiz, https://commons.wikimedia.org/wiki/File:Austrocedrus_chilensis_kz05.jpg | 12/12/2026 | CC BY 4.0 |
| `contenido/imagenes/ESP-12.jpg` | Coihue (1200 × 1200 px, 296.925 bytes, SHA-256 `1f8eacd126aa63ea26727ff901139a5e8345677ab92be8a4852da4a34a56d47e`) | Warren Bohmwald, https://commons.wikimedia.org/wiki/File:Nothofagus_dombeyi_-_Warren_Bohmwald_-_458885887.jpeg | 12/12/2026 | CC0 (dominio público) |
| `contenido/imagenes/ESP-13.jpg` | Churrín del norte (1100 × 1100 px, 231.562 bytes, SHA-256 `e33eecde50fe348f267e4fb311f9cc5b0ebb5d0821af871e59ffa669ed69431d`) | Thibaud Aronson, https://commons.wikimedia.org/wiki/File:Scytalopus_fuscus_355136174.jpg | 12/12/2026 | CC BY-SA 4.0 |
| `contenido/imagenes/ESP-14.jpg` | Martín pescador (1200 × 1200 px, 155.543 bytes, SHA-256 `f621cd50942ae348deadc09eaf077519502c4093c6acbe3753908d8e14a71931`) | Giles Laurent, https://commons.wikimedia.org/wiki/File:003_Ringed_kingfisher_flying_with_a_fish_in_Encontro_das_%C3%81guas_State_Park_Photo_by_Giles_Laurent.jpg | 12/12/2026 | CC BY-SA 4.0 |

ESP-14 lleva la atribución que pide su autor («Giles Laurent, gileslaurent.com»). ESP-10 muestra *Azara integrifolia*;
el contenido mantiene el corcolén como *Azara* sp.

### Fotos de las estaciones (versión 103, 12/12/2026)

Fotos de Wikimedia Commons con licencia CC BY-SA, elegidas por tema de cada estación. Cada una se recortó en 16:9 (la
estación la muestra así), se redujo a 1600 px de ancho o menos y 300 KB o menos (RNF12) y se guardó como JPEG sin
metadatos; las reducciones mantienen la licencia CC BY-SA. La app muestra bajo la foto «Imagen: <autor> / Wikimedia
Commons · <licencia>». EST-04 y EST-08 son fotos reales de la construcción de la presa Angostura (1/10/2013); el
nombre del autor aparece truncado en Panoramio, su origen. EST-02 y EST-03 son del Biobío pero no del parque, y EST-02
incluye pinos y eucaliptos (lo dice su texto alternativo).

| Archivo | Descripción | Origen | Fecha | Licencia |
|---|---|---|---|---|
| `contenido/imagenes/EST-01.jpg` | Ciclo de la vida: río Biobío desde el puente de Quilaco (2011) (1600 × 900 px, 231.329 bytes, SHA-256 `f21c80cd6a86dce5a2adc254ca03a1b67a6c9200f065fa4dfc7e743d7835d5e7`) | Sebastianperezlizana, https://commons.wikimedia.org/wiki/File:Rio_bio_bio_desde_puente_quilaco.jpg | 12/12/2026 | CC BY-SA 3.0 |
| `contenido/imagenes/EST-02.jpg` | Flora local: robles en otoño, con pinos y eucaliptos, en Chiguayante (2017) (1440 × 810 px, 303.489 bytes, SHA-256 `67b5a41a0e667413a2311273db08d90f8cdb421a798e399f10aad50f81cf299f`) | Tadeoska, https://commons.wikimedia.org/wiki/File:Bosque_mixto_chiguayantino.jpg | 12/12/2026 | CC BY-SA 4.0 |
| `contenido/imagenes/EST-03.jpg` | Fauna local: cormorán yeco en la región del Biobío (2018) (1600 × 900 px, 209.695 bytes, SHA-256 `f935ece5d4636fb1b120771b88c953e32e560fbffb09b86bb400e3e902570abd`) | Fernando Pizarro C, https://commons.wikimedia.org/wiki/File:Phalacrocorax_brasilianus_brasilianus.jpg | 12/12/2026 | CC BY-SA 4.0 |
| `contenido/imagenes/EST-04.jpg` | Proyecto hidroeléctrico: obras de la presa Angostura (2013) (1600 × 900 px, 236.925 bytes, SHA-256 `9e6817e4f05e2db2c76c28b156c0f952d20a55ca7230da1348d6fe61d32b7bbd`) | Marcelo A Contreras (Panoramio), https://commons.wikimedia.org/wiki/File:Construcci%C3%B3n_Presa_Angostura_-_panoramio_(1).jpg | 12/12/2026 | CC BY-SA 3.0 |
| `contenido/imagenes/EST-05.jpg` | Comuna de Quilaco: Plaza de Armas (2022) (1280 × 720 px, 294.990 bytes, SHA-256 `aa3efad5e84788497e87b97fb3014e6eb9617bd931bb01b10d9fe25188ffffab`) | LuisCG11, https://commons.wikimedia.org/wiki/File:Quilaco_-_Plaza_de_armas_de_Quilaco_(2).jpg | 12/12/2026 | CC BY-SA 4.0 |
| `contenido/imagenes/EST-06.jpg` | Comuna de Santa Bárbara: Santuario Santa Bárbara (2022) (1600 × 900 px, 298.579 bytes, SHA-256 `fdd6f0cd4bdb5b3801776d9d61bf05d1f1e83aafe277c83ad354776779d5787e`) | LuisCG11, https://commons.wikimedia.org/wiki/File:Santa_B%C3%A1rbara_-_Santuario_Santa_B%C3%A1rbara.jpg | 12/12/2026 | CC BY-SA 4.0 |
| `contenido/imagenes/EST-07.jpg` | Destino turístico: río Biobío desde el puente de Quilaco (2022) (1600 × 900 px, 305.914 bytes, SHA-256 `ea035f5993cb5b61ade68522d3481bcd5ecb05290ff94a6a7e9760c60548a532`) | LuisCG11, https://commons.wikimedia.org/wiki/File:Quilaco_-_Puente_sobre_r%C3%ADo_Biob%C3%ADo.jpg | 12/12/2026 | CC BY-SA 4.0 |
| `contenido/imagenes/EST-08.jpg` | Tour de la Energía: presa Angostura en construcción (2013) (1600 × 900 px, 224.748 bytes, SHA-256 `ad09168485a200da340869382b167abafdab4447df7cfabb475805f58a9c58e7`) | Marcelo A Contreras (Panoramio), https://commons.wikimedia.org/wiki/File:Construcci%C3%B3n_Presa_Angostura_-_panoramio.jpg | 12/12/2026 | CC BY-SA 3.0 |

### Plano oficial del destino y fichas de la pestaña Mapa (17/12/2026)

Plano ilustrado del destino Angostura del Biobío que entregó el usuario, tomado de la web oficial del destino
(angosturadelbiobio.cl; el plano trae al pie la lista de atractivos, servicios y festividades). Se guardó el original en
`docs/fuentes/mapa/plano-angostura-original.png` (1012 × 757 px) y se optimizó a JPEG en
`movil/assets/mapa/plano-angostura.jpg` (209 KB, bajo el límite de 300 KB de RNF12). **Pendiente:** confirmar con el
Centro de Visitantes el permiso de uso del plano; no se conoce su licencia. La posición de cada número sobre la imagen
se midió a mano y se comprobó dibujándola encima.

Las descripciones de `movil/src/dominio/puntosMapa.ts` se redactaron con lo que publica el sitio oficial (leído el
17/12/2026; los datos de horarios y estados pueden cambiar):

| Punto del plano | Página consultada |
|---|---|
| Santuario Santa Bárbara | https://angosturadelbiobio.cl/?p=4941 |
| Plaza de Armas Isabel Riquelme | https://angosturadelbiobio.cl/?p=4932 |
| Parque Apícola | https://angosturadelbiobio.cl/?p=5662 |
| Laguna Danubio Azul | https://angosturadelbiobio.cl/?p=5675 |
| Costanera Mirador Biobío | https://angosturadelbiobio.cl/?p=5654 |
| Centro Histórico Cultural | https://angosturadelbiobio.cl/?p=4909 |
| Mirador Parque Angostura (Mirador Central Angostura y Mirador Huequecura) | https://angosturadelbiobio.cl/?p=4385 y https://angosturadelbiobio.cl/?p=4381 |
| Playa Pública Santa Bárbara y Playa Pública Quilaco | https://angosturadelbiobio.cl/?p=4387 |
| Cordillera Siete Picos, Trikauco | https://angosturadelbiobio.cl/?p=5366 |
| Santuario Santa Teresa Aguas Blancas | https://angosturadelbiobio.cl/?p=4936 |
| Cordillera Pepa (Cerro La Pepa) | https://angosturadelbiobio.cl/?p=5640 |
| La Higuera (Balneario Higuera) | https://angosturadelbiobio.cl/?p=5609 |
| Centro de Visitantes | https://angosturadelbiobio.cl/?p=4383 |
| Reserva Pemehue (Reserva Nacional Altos de Pemehue) | https://angosturadelbiobio.cl/?p=5670 |
| Balsadero Callaqui | https://angosturadelbiobio.cl/?p=5628 |
| Arboretum | https://angosturadelbiobio.cl/?p=4126 |
| Puente Quilaco | https://angosturadelbiobio.cl/?p=4934 y https://angosturadelbiobio.cl/?page_id=3204 |
| Servicios: cabañas, campings, restaurantes, aventura, spa | https://angosturadelbiobio.cl/?page_id=5190, ?page_id=6151, ?page_id=6184 y ?page_id=6196 |

Sin ficha en el sitio oficial (la app lo dice y cita solo el plano): Cerro El Calvario de Los Notros, Balneario Los
Llanos, Parque Recreativo, Oficina de Turismo, Mirador Quilaco y Mirador Presa. Las diez festividades solo tienen el
nombre y el mes que trae el plano: no aparecen en el sitio oficial ni en las búsquedas hechas.

### Guía de servicios del destino (17/12/2026)

Folleto oficial del destino Angostura del Biobío con los servicios turísticos de Santa Bárbara y Quilaco y sus «Datos
prácticos», que entregó el usuario. Original en `docs/fuentes/guia/folleto-servicios-original.png` (1012 × 762 px). Se
transcribió a mano, ampliando cada zona de la imagen, en `movil/src/dominio/guiaServicios.ts` (84 negocios y 3 oficinas);
los teléfonos van tal como se imprimen. Son datos de negocios y oficinas públicas, no de visitantes. **Pendiente:**
confirmar el permiso de uso del folleto y, como los datos del folleto pueden estar desactualizados, que el Centro
valide teléfonos y marcas. Tres números del folleto traen 10 dígitos (El Medio Pollo, Juanita y Santa Sofía de Bajo
Mininco, «43 2 197 4198») y no se corrigieron.

### Rasgos visuales de la Central Angostura para el asistente (19/12/2026)

Los usa `MODO_CON_IMAGEN` (`api/app/servicio_chat.py`) para reconocer la central en una foto, como a una especie.

| Rasgo | Fuente | Consulta |
|---|---|---|
| Presa de hormigón rodillado de unos 50 m de altura | https://www.ciperchile.cl/?p=2099 | 19/12/2026 |
| Vertedero con seis compuertas radiales | https://www.13.cl/c/programas/megaproyectos/capitulos/central-angostura-asi-funciona-la-hidroelectrica-que-abastece | 19/12/2026 |
| Muro largo y curvo a ras del embalse, con camino al lado | Foto del Mirador Central Angostura, https://angosturadelbiobio.cl/?p=4385 | 19/12/2026 |
| Estructura metálica amarilla sobre las compuertas, compuertas azules, cascada hacia el río, cerros con bosque detrás | Confirmación del equipo (Gerald, 19/12/2026) con fotos del vertedero | 19/12/2026 |

### Panel web: fotos, tipografía y pie de página (20/12/2026)

Fotos del panel en `api/app/panel/estaticos/`, recortadas y reducidas desde las mismas fotos de Wikimedia Commons que
usa la app (tablas de arriba), como JPEG sin metadatos. Las reducciones de las fotos CC BY-SA mantienen esa licencia.
El pie del panel muestra el crédito de cada una.

| Archivo | Origen (archivo de la app) | Autor | Tamaño | Licencia |
|---|---|---|---|---|
| `paisaje-biobio.jpg` | `EST-01.jpg`, río Biobío desde el puente de Quilaco | Sebastianperezlizana | 1600 × 900 px, 200.993 bytes | CC BY-SA 3.0 |
| `territorio-presa.jpg` | `EST-08.jpg`, presa Angostura en construcción | Marcelo A Contreras (Panoramio) | 720 × 480 px, 56.070 bytes | CC BY-SA 3.0 |
| `territorio-bosque.jpg` | `EST-02.jpg`, bosque mixto en otoño | Tadeoska | 720 × 480 px, 92.559 bytes | CC BY-SA 4.0 |
| `territorio-cormoran.jpg` | `ESP-07.jpg`, cormorán yeco | Charles J. Sharp | 720 × 480 px, 31.796 bytes | CC BY-SA 4.0 |
| `territorio-roble.jpg` | `ESP-03.jpg`, roble | Krzysztof Ziarnek, Kenraiz | 720 × 480 px, 76.612 bytes | CC BY 4.0 |
| `territorio-martin-pescador.jpg` | `ESP-14.jpg`, martín pescador | Giles Laurent, gileslaurent.com | 720 × 480 px, 47.145 bytes | CC BY-SA 4.0 |
| `territorio-garza.jpg` | `ESP-08.jpg`, garza grande | Hobbyfotowiki | 720 × 480 px, 24.320 bytes | CC0 |

Tipografía: `archivo-variable.woff2` es Archivo (The Archivo Project Authors, https://github.com/Omnibus-Type/Archivo),
descargada de https://github.com/google/fonts/tree/main/ofl/archivo el 20/12/2026 y recortada al alfabeto latino
(76.272 bytes, SHA-256 `d03d17f56547b5ae13904eb72469029abb2e485539fee1401f2276e9bd0391ec`). Licencia SIL Open Font
License 1.1, copiada en `archivo-licencia-OFL.txt`.

Datos del pie (consultados el 20/12/2026; los horarios y teléfonos pueden cambiar):

| Dato | Fuente |
|---|---|
| Horario, teléfono de visitas coordinadas, entrada liberada y descripción del Centro de Visitantes | https://angosturadelbiobio.cl/?p=4383 (ya usada en la pestaña Mapa) |
| Correo `cdv@parqueangostura.cl` y teléfono de turismo de Quilaco | Folleto oficial de servicios del destino (`docs/fuentes/guia/`, sección «Guía de servicios del destino») |
| Ubicación «ruta Q-61-R, comunas de Quilaco y Santa Bárbara» | Superintendencia del Medio Ambiente, https://snifa.sma.gob.cl/General/Descargar/1104009485 (sitúa la central en la ruta Q-61-R; no se publica el kilómetro porque las fuentes no coinciden) |
| Dirección de Colbún S.A. (Av. Apoquindo 4775, piso 11, Las Condes) | Memoria 2024 de Colbún, https://www.colbun.cl/docs/default-source/sala-de-prensa/memoria/2504_colbun_memoria2024_v9_.pdf |
| Teléfono de Colbún S.A. (+56 2 2460 4000) | https://stockanalysis.com/quote/snse/COLBUN/company/ y https://www.portalchile.org/empresa/colbun-s-a-96505760 |

El teléfono de turismo de Santa Bárbara no se muestra en el panel: el folleto lo imprime con un dígito de más.

### Banco de preguntas del quiz (`contenido/banco_preguntas.csv`, 12/12/2026)

Cada una de las 120 preguntas cita su fuente en la columna `fuente`. Además de las fuentes de arriba, se usaron:
https://es.wikipedia.org/wiki/Ciclo_hidrol%C3%B3gico, https://es.wikipedia.org/wiki/R%C3%ADo_Biob%C3%ADo y
https://es.wikipedia.org/wiki/Central_hidroel%C3%A9ctrica (EST-01 y EST-08);
https://www.mch.cl/angostura-la-primera-gran-hidroelectrica-que-entra-en-operacion-en-casi-diez-anos/ y
https://www.mch.cl/colegio-de-ingenieros-analiza-la-puesta-en-marcha-de-la-central-hidroelectrica-angostura/ (llenado
del embalse, distancia a Los Ángeles y caudal de diseño); https://angosturadelbiobio.cl/?p=15248 (Laguna Cañicura);
https://angosturadelbiobio.cl/?p=4030 (sendero Huequecura, más de 15 especies nativas) y
https://chileestuyo.cl/destacado/centro-de-visitantes-2/ (8 estaciones, la octava guiada).

**Ampliación del banco (19/12/2026):** 63 preguntas nuevas (PRG-121 a PRG-183), 3 por dificultad en EST-01 a EST-07
(EST-08 no cambia), para rondas de hasta 20 preguntas de una estación. Cada dato se verificó leyendo la página ese
día. Fuentes principales, además de las de arriba: Wikipedia en español (Ciclo hidrológico, Río Biobío, Elaenia
albiceps, Myrceugenia exsucca, Nothofagus obliqua, Nothofagus dombeyi, Austrocedrus chilensis, Vultur gryphus,
Campephilus magellanicus, Vanellus chilensis, Patagona gigas, Quilaco y Santa Bárbara (Chile));
https://www.13.cl/c/programas/megaproyectos/capitulos/central-angostura-asi-funciona-la-hidroelectrica-que-abastece
(presa, vertedero, bocatoma, túneles y muro de cierre); la nota de El Dínamo (08/07/2014) y la de Diario Concepción
(26/10/2017) ya citadas; y las fichas de angosturadelbiobio.cl: Arboretum (?p=4126), Centro de Visitantes (?p=4383),
Mirador Central Angostura (?p=4385), Playas públicas (?p=4387), Puente Quilaco (?p=4934), Plaza de Armas Isabel
Riquelme (?p=4932), Centro Histórico Cultural (?p=4909), Parque Apícola (?p=5662), Balneario Higuera (?p=5609),
Balsadero Callaqui (?p=5628), Cerro La Pepa (?p=5640) y Cordillera Siete Picos (?p=5366).

**Pistas del comodín «Pista del guía» (19/12/2026):** la columna `pista` del banco y `contenido/pistas_desafios.csv`
no agregan datos: cada pista se deriva solo de la retroalimentación y la fuente de su misma pregunta (o, en los siete
desafíos oficiales, del texto de la estación y la retroalimentación del desafío), sin decir la respuesta.

**Decisión del equipo (12/12/2026):** el contenido se completa de forma autónoma con fuentes web confiables y
citadas; no se espera información del Centro.

**Confirmaciones del equipo (11/12/2026).** El Centro no entregará bases de datos oficiales, así que bastan fuentes
web confiables. Huala, cormorán yeco, garza grande y martín pescador están registradas en el parque según los
monitoreos de avifauna de Colbún. La cifra de 93 aves es la de los monitoreos 2017-2020 y la de más de 100 es la de
la 1ª Guía de Aves del embalse Angostura. El churrín del norte se mantiene como endémico y el corcolén como *Azara* sp.

## Guías de consulta de las estaciones (20 y 21/12/2026)

Cada estación de la 1 a la 7 abre, desde su pantalla, una guía de consulta (`movil/src/dominio/guias/<id>.ts`). Cada dato
sale de fuentes web citadas en la propia guía (sección «Fuentes» de cada ficha); nada se inventó ni se pidió al Centro.
Los datos de especies (familia, estado de conservación UICN) vienen de Wikidata y se citan como tal.

| Estación | Guía (`id`) | Fuentes principales |
|---|---|---|
| EST-01 Ciclo de la vida | Ciclo del agua y especies del agua (`agua`) | USGS, Escuela de Ciencias del Agua, «El ciclo del agua» (dominio público): https://www.usgs.gov/water-science-school/science/el-ciclo-del-agua-water-cycle-spanish; Wikipedia, «Río Biobío»: https://es.wikipedia.org/wiki/R%C3%ADo_Biob%C3%ADo (nace en la laguna Galletué, 380 km, segundo más largo, tercera cuenca); El Dínamo y MCH (embalse de 641 ha, mínima regulación); Wikipedia de cada especie |
| EST-02 Flora local | Árboles nativos (`flora`) | Wikipedia de cada especie; Diario Concepción, 26/10/2017 (Arboretum) |
| EST-03 Fauna local | Animales de la zona (`fauna`) y Guía de aves del embalse (`aves`, ya existente, ahora se abre aquí) | Wikipedia, «Santa Bárbara (Chile)», «Flora y fauna»; Wikipedia de cada especie |
| EST-04 Proyecto hidroeléctrico | Cómo funciona la Central Angostura (`hidro`) | Bonneville Power Administration (EE. UU., dominio público), «Generación de energía eléctrica: De agua a vatios»; El Dínamo (08/07/2014); MCH (2014); Wikipedia, «Central hidroeléctrica Angostura»; Colbún, 10 años de Central Angostura (2024) |
| EST-05 Comuna de Quilaco | Guía de Quilaco (`quilaco`) | Wikipedia, «Quilaco»; Municipalidad de Quilaco, Plan Municipal de Cultura 2026-2030 (Red Cultura): https://www.cultura.gob.cl/redcultura/wp-content/uploads/sites/69/2026/10/pmc-quilaco-2026-2030.pdf |
| EST-06 Comuna de Santa Bárbara | Guía de Santa Bárbara (`santabarbara`) | Wikipedia, «Santa Bárbara (Chile)»; Ministerio de las Culturas, lanzamiento de Ül (09/12/2024) |
| EST-07 Destino turístico | Guía del Parque Angostura (`parque`); además se abre la Guía de servicios | Sitio oficial Angostura del Biobío (`?p=4381`, `4383`, `4385`, `4387`, `5366`, `5662`); Diario Concepción; Colbún, 10 años de Central Angostura (2024); Wikipedia, «Quilaco» |

**Textos de las estaciones (versión 106, 21/12/2026).** Se sumaron datos citados al texto de las estaciones 1 a 7 (EST-01:
Biobío 380 km y cuenca; EST-02: inauguración del 26/10/2017; EST-03: reptiles; EST-04: tres turbinas Francis y 180.000
hogares, MCH; EST-05: complejo Pitrén; EST-06: valle de Nelkewe y Oficina Municipal de la Miel; EST-07: Centro de Visitantes y
temporada de playas). Cada estación conserva su campo `fuente`.

**Fotos** (Wikimedia Commons, redimensionadas a ≤ 300 KB, RNF12; algunas recortadas para quitar un objeto o una marca de
agua). Los créditos de cada foto también están en `contenido/guias/creditos.json` y en la ficha dentro de la app. Las
fotos de la turbina, el generador y las líneas de transmisión (estación 4) son de otras instalaciones y la guía lo avisa.

| Archivo | Autor y página | Fecha | Licencia |
|---|---|---|---|
| `movil/assets/guias/AGUA-01.jpg` (12.049 bytes) | Lycaon.cl. https://commons.wikimedia.org/wiki/File:Galaxias_maculatus.jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/AGUA-02.jpg` (74.920 bytes) | Pablo R Reyes Lobao-Tello. https://commons.wikimedia.org/wiki/File:Percilia_irwini.png | 21/12/2026 | CC BY 3.0 |
| `movil/assets/guias/AGUA-03.jpg` (19.622 bytes) | J. H. Richard. https://commons.wikimedia.org/wiki/File:Trichomycterus_areolatus.jpg | 21/12/2026 | Public domain |
| `movil/assets/guias/AGUA-04.jpg` (50.637 bytes) | Mike Anderson. https://commons.wikimedia.org/wiki/File:Female_Rainbow_Trout_in_hand.JPG | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/AGUA-05.jpg` (93.955 bytes) | José Grau de Puerto Montt. https://commons.wikimedia.org/wiki/File:Caudiverbera.jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/AGUA-06.jpg` (73.009 bytes) | Mono Andes. https://commons.wikimedia.org/wiki/File:Rhinoderma_darwinii.jpg | 21/12/2026 | CC BY-SA 2.0 |
| `movil/assets/guias/AGUA-07.jpg` (84.131 bytes) | Philippe Amelant. https://commons.wikimedia.org/wiki/File:Myocastor_coypus_-_ragondin.jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/AGUA-08.jpg` (99.816 bytes) | Consultaplantas. https://commons.wikimedia.org/wiki/File:Myrceugenia_exsucca_3c.JPG | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/CICLO-01.jpg` (131.724 bytes) | TRTPUWU. https://commons.wikimedia.org/wiki/File:Volcan_Lonquimay_despues_de_una_caida_de_nieve_(2024).jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/CICLO-02.jpg` (87.814 bytes) | Ersepulveda. https://commons.wikimedia.org/wiki/File:Laguna_Galletue_desde_mirador_(sector_Litrancura).jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/CICLO-03.jpg` (186.071 bytes) | LuisCG11. https://commons.wikimedia.org/wiki/File:Quilaco_-_Puente_sobre_r%C3%ADo_Biob%C3%ADo.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/CICLO-04.jpg` (214.277 bytes) | Carlos Teixidor Cadenas. https://commons.wikimedia.org/wiki/File:Bosque_de_araucarias._Cerro_junto_a_Icalma._Regi%C3%B3n_de_La_Araucan%C3%ADa._Chile.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/CICLO-05.jpg` (137.707 bytes) | Marcelo A Contreras (Panoramio). https://commons.wikimedia.org/wiki/File:Construcci%C3%B3n_Presa_Angostura_-_panoramio_(2).jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/CICLO-06.jpg` (133.135 bytes) | Serdna31. https://commons.wikimedia.org/wiki/File:Desembocadura_del_Rio_bio_bio.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/CICLO-07.jpg` (232.658 bytes) | Krzysztof Ziarnek. Kenraiz. https://commons.wikimedia.org/wiki/File:Nothofagus_obliqua_kz11.jpg | 21/12/2026 | CC BY 4.0 |
| `movil/assets/guias/CICLO-08.jpg` (159.837 bytes) | Carolina Ramos C. https://commons.wikimedia.org/wiki/File:Atardecer_Lago_Galletue.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/FAUNA-01.jpg` (87.517 bytes) | Carlos. https://commons.wikimedia.org/wiki/File:Puma_-_49044464307.jpg | 21/12/2026 | CC BY 2.0 |
| `movil/assets/guias/FAUNA-02.jpg` (150.970 bytes) | Inao Vásquez. https://commons.wikimedia.org/wiki/File:Chingue_(Conepatus_chinga)_Inao_V%C3%A1squez_001.jpg | 21/12/2026 | CC BY-SA 2.0 |
| `movil/assets/guias/FAUNA-03.jpg` (59.667 bytes) | Jaime E. Jimenez. https://commons.wikimedia.org/wiki/File:Pudupuda_hem_8_FdoVidal_Villarr_08Abr06-PhotoJimenez.JPG | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/FAUNA-04.jpg` (144.147 bytes) | Lauchaseca. https://commons.wikimedia.org/wiki/File:Liolaemus_Tenuis.jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/FAUNA-05.jpg` (110.538 bytes) | Lycaon.cl. https://commons.wikimedia.org/wiki/File:Culebra_de_cola_larga.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/FAUNA-06.jpg` (182.363 bytes) | Austral blizzard. https://commons.wikimedia.org/wiki/File:Tachymenis_chilensis.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/FAUNA-07.jpg` (83.734 bytes) | Leufu. https://commons.wikimedia.org/wiki/File:Aegla.JPG | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/FLORA-01.jpg` (82.171 bytes) | Dick Culbert from Gibsons. B.C.. Canada. https://commons.wikimedia.org/wiki/File:Nothofagus_obliqua_(8645995778).jpg | 21/12/2026 | CC BY 2.0 |
| `movil/assets/guias/FLORA-02.jpg` (147.658 bytes) | Pato Novoa. https://commons.wikimedia.org/wiki/File:Nothofagus_alpina._Raul%C3%AD_by_Pato_Novoa.jpg | 21/12/2026 | CC BY 2.0 |
| `movil/assets/guias/FLORA-03.jpg` (157.398 bytes) | Wikimedia Commons. https://commons.wikimedia.org/wiki/File:Nothofagus_dombeyi.jpg | 21/12/2026 | Public domain |
| `movil/assets/guias/FLORA-04.jpg` (182.635 bytes) | Dick Culbert from Gibsons. B.C.. Canada. https://commons.wikimedia.org/wiki/File:Austrocedrus_chilensis_Maule_River.jpg | 21/12/2026 | CC BY 2.0 |
| `movil/assets/guias/FLORA-05.jpg` (40.049 bytes) | Kurt Stüber. https://commons.wikimedia.org/wiki/File:Eucryphia_glutinosa2.jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/FLORA-06.jpg` (99.816 bytes) | Consultaplantas. https://commons.wikimedia.org/wiki/File:Myrceugenia_exsucca_3c.JPG | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/FLORA-07.jpg` (118.325 bytes) | Stan Shebs. https://commons.wikimedia.org/wiki/File:Azara_petiolaris_1.jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/HIDRO-02.jpg` (118.098 bytes) | Wasrts. https://commons.wikimedia.org/wiki/File:Turbine_Runner._Francis_Type.JPG | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/HIDRO-03.jpg` (69.068 bytes) | Qurren. https://commons.wikimedia.org/wiki/File:Okukiyotsu_II_power_station_B1.jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/HIDRO-04.jpg` (76.346 bytes) | Judgefloro. https://commons.wikimedia.org/wiki/File:0460_jfPulo_Fields_Rice_Sunsets_San_Rafael_Bulacanfvf_13.JPG | 21/12/2026 | Public domain |
| `movil/assets/guias/HIDRO-07.jpg` (74.299 bytes) | Marcelo A Contreras (Panoramio). https://commons.wikimedia.org/wiki/File:Construcci%C3%B3n_Presa_Angostura_-_panoramio_(1).jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/HIDRO-08.jpg` (70.784 bytes) | Marcelo A Contreras (Panoramio). https://commons.wikimedia.org/wiki/File:Construcci%C3%B3n_Presa_Angostura_-_panoramio.jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/HIDRO-09.jpg` (94.134 bytes) | Marcelo A Contreras (Panoramio). https://commons.wikimedia.org/wiki/File:Construcci%C3%B3n_Presa_Angostura_-_panoramio_(2).jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/PARQUE-07.jpg` (123.753 bytes) | LuisCG11. https://commons.wikimedia.org/wiki/File:Quilaco_-_Puente_sobre_r%C3%ADo_Biob%C3%ADo.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/QUILACO-01.jpg` (79.702 bytes) | Yastay. https://commons.wikimedia.org/wiki/File:Cer%C3%A1mica_complejo_Pitren_01.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/QUILACO-02.jpg` (49.439 bytes) | Sebastianperezlizana. https://commons.wikimedia.org/wiki/File:Rio_bio_bio_desde_puente_quilaco.jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/QUILACO-03.jpg` (191.163 bytes) | LuisCG11. https://commons.wikimedia.org/wiki/File:Quilaco_-_Plaza_de_armas_de_Quilaco_(1).jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/QUILACO-05.jpg` (137.172 bytes) | LuisCG11. https://commons.wikimedia.org/wiki/File:Quilaco_-_Escudo.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/QUILACO-08.jpg` (121.856 bytes) | EinfachFrankfurt1955. https://commons.wikimedia.org/wiki/File:Der_Bio_Bio_bei_Loncopangue.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/SB-03.jpg` (132.533 bytes) | LuisCG11. https://commons.wikimedia.org/wiki/File:Santa_B%C3%A1rbara_-_Plaza_de_Armas.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/SB-06.jpg` (56.605 bytes) | Cuidro. https://commons.wikimedia.org/wiki/File:Santa_B%C3%A1rbara_VIII_Regi%C3%B3n.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/SB-09.jpg` (141.718 bytes) | LuisCG11. https://commons.wikimedia.org/wiki/File:Santa_B%C3%A1rbara_-_Santuario_Santa_B%C3%A1rbara.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/HIDRO-05.jpg` (49.439 bytes) | Sebastianperezlizana. https://commons.wikimedia.org/wiki/File:Rio_bio_bio_desde_puente_quilaco.jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/HIDRO-06.jpg` (94.035 bytes) | Catalinaguirre. https://commons.wikimedia.org/wiki/File:La_belleza_de_Alto_BioBio.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/HIDRO-11.jpg` (135.961 bytes) | LuisCG11. https://commons.wikimedia.org/wiki/File:Quilaco_-_Av._Arturo_Prat_(1).jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/HIDRO-12.jpg` (108.899 bytes) | Bastet&Anubis. https://commons.wikimedia.org/wiki/File:Tropelhueno.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/PARQUE-04.jpg` (108.899 bytes) | Bastet&Anubis. https://commons.wikimedia.org/wiki/File:Tropelhueno.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/PARQUE-06.jpg` (101.240 bytes) | Jason Quinn. https://commons.wikimedia.org/wiki/File:Blackneck_swan_pair_hornopiren_chile_feb_2010.jpg Copia de la foto de la Guía de aves (AVE-001). | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/PARQUE-09.jpg` (168.870 bytes) | R.A.T.P. https://commons.wikimedia.org/wiki/File:Las_Canteras._-_panoramio_(2).jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/QUILACO-06.jpg` (108.961 bytes) | BlueInOrbit. https://commons.wikimedia.org/wiki/File:Colmena_de_abejas.jpg | 21/12/2026 | CC0 |
| `movil/assets/guias/QUILACO-07.jpg` (104.695 bytes) | Ccarosio. https://commons.wikimedia.org/wiki/File:Cabras_Paso_Pehuenche.JPG | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/QUILACO-09.jpg` (105.003 bytes) | Ralf Christian Gamper. https://commons.wikimedia.org/wiki/File:Chivos_-_Flickr_-_rgamper.jpg | 21/12/2026 | CC BY-SA 2.0 |
| `movil/assets/guias/QUILACO-10.jpg` (197.408 bytes) | LuisCG11. https://commons.wikimedia.org/wiki/File:Quilaco_-_Plaza_de_armas_de_Quilaco_(2).jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/SB-01.jpg` (45.637 bytes) | Jaime.Santa. https://commons.wikimedia.org/wiki/File:Complejo_Pitren_y_Vergel.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/SB-02.jpg` (118.455 bytes) | Pazuag. https://commons.wikimedia.org/wiki/File:Bosques_de_Pemehue.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/SB-04.jpg` (130.045 bytes) | LuisCG11. https://commons.wikimedia.org/wiki/File:Santa_Barbara_-_Ilustre_Municipalidad_(1).jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/SB-05.jpg` (106.183 bytes) | Pazuag. https://commons.wikimedia.org/wiki/File:Volcan_Callaqui_desde_Paso_Las_Bayas,_Pitril.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/SB-07.jpg` (94.615 bytes) | Catalinaguirre. https://commons.wikimedia.org/wiki/File:El_rio_dulce_de_Bio_bio.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/SB-08.jpg` (60.509 bytes) | Pazuag. https://commons.wikimedia.org/wiki/File:Vista_al_sur_desde_Pemehue.jpg | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/SB-10.jpg` (155.080 bytes) | R.A.T.P. https://commons.wikimedia.org/wiki/File:Las_Canteras._-_panoramio_(3).jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/SB-11.jpg` (102.139 bytes) | Vocería de Gobierno. https://commons.wikimedia.org/wiki/File:Baile_de_cueca_en_Parada_Militar_2024.jpg | 21/12/2026 | CC BY-SA 2.0 |
| `movil/assets/guias/SB-12.jpg` (45.311 bytes) | Gmagno. https://commons.wikimedia.org/wiki/File:Kultrun_MNHN.jpg | 21/12/2026 | CC BY-SA 3.0 |
| `movil/assets/guias/HIDRO-01.jpg` (78.509 bytes) | Albinfo. https://commons.wikimedia.org/wiki/File:Embalse_Ralco.JPG Foto parecida, no del lugar exacto (pedido del usuario, 21/12/2026). | 21/12/2026 | CC0 |
| `movil/assets/guias/HIDRO-10.jpg` (104.349 bytes) | Ignaciomorgan. https://commons.wikimedia.org/wiki/File:Enel-Generacion-Central-Ralco.jpg Foto parecida, no del lugar exacto (pedido del usuario, 21/12/2026). | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/PARQUE-01.jpg` (66.672 bytes) | Charlie danvers. https://commons.wikimedia.org/wiki/File:Dentro_centro_interpretacion_todas_las_aguas_del_mundo.jpg Foto parecida, no del lugar exacto (pedido del usuario, 21/12/2026). | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/PARQUE-02.jpg` (79.864 bytes) | Christianfotografo. https://commons.wikimedia.org/wiki/File:Central_pangue_alto_bio-bio.jpg Foto parecida, no del lugar exacto (pedido del usuario, 21/12/2026). | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/PARQUE-03.jpg` (181.800 bytes) | Rodolfo Ditzel Lacoa. https://commons.wikimedia.org/wiki/File:Entrada_Senderos_2.jpg Foto parecida, no del lugar exacto (pedido del usuario, 21/12/2026). | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/PARQUE-05.jpg` (207.542 bytes) | Thayne Tuason. https://commons.wikimedia.org/wiki/File:Mexico_City-_Viveros_de_Coyoacan-_native_oak_tree_seedlings.jpg Foto parecida, no del lugar exacto (pedido del usuario, 21/12/2026). | 21/12/2026 | CC BY 4.0 |
| `movil/assets/guias/PARQUE-08.jpg` (82.597 bytes) | Pazuag. https://commons.wikimedia.org/wiki/File:Laguna_Santa_Rosa_altos_de_pemehue.jpg Foto parecida, no del lugar exacto (pedido del usuario, 21/12/2026). | 21/12/2026 | CC BY-SA 4.0 |
| `movil/assets/guias/QUILACO-04.jpg` (118.981 bytes) | Carlos Figueroa Rojas. https://commons.wikimedia.org/wiki/File:Canal_en_Hijuelas_20231005_01.jpg Foto parecida, no del lugar exacto (pedido del usuario, 21/12/2026). | 21/12/2026 | CC BY-SA 4.0 |

**Foto del encabezado de cada estación (21/12/2026).** Siete reutilizan fotos de las guías (EST-01 `CICLO-08`, EST-02
`CICLO-07`, EST-03 `FAUNA-03`, EST-04 `HIDRO-02`, EST-05 `QUILACO-08`, EST-06 `SB-06`, EST-08 `HIDRO-09`; créditos en la
tabla de arriba). La de EST-07 es nueva:

| Archivo | Autor y página | Fecha | Licencia |
|---|---|---|---|
| `movil/assets/estaciones/EST-07.jpg` (159.052 bytes) | Bastet&Anubis, https://commons.wikimedia.org/wiki/File:Tropelhueno.jpg (camping Tropelhueno, cerca de Quilaco) | 21/12/2026 | CC BY-SA 4.0 |

**Cómo se generan.** `contenido/guias/`: `fuentes_guias/<id>.json` (texto en español) → `preparar.py` (Wikidata, Wikipedia,
Commons) → `componer.py` (escribe `movil/src/dominio/guias/<id>.ts`) → `descargar_fotos.py` (fotos y créditos). Las
traducciones salen con `faltantes.mjs` y `traducir.py` hacia `movil/src/idiomas/guias.json`.
La guía `agua` (EST-01) se editó a mano en `agua.ts`, que es su fuente de verdad.

## Aves del embalse Angostura (19/12/2026)

- **Cifra de 101 especies y cámaras en vivo:** nota de Colbún del 05/12/2024 por los 10 años de la Central
  («un sector de avistamiento de aves en el embalse que alberga 101 especies identificadas»; «pueden ser vistas
  remotamente por cámaras conectadas en vivo con el Centro de Visitantes»):
  https://www.colbun.cl/en/corporate/press-room/news-and-press-releases/2024/12/05/central-y-parque-angostura-celebran-su-primera-decada-con-casi-un-millon-y-medio-de-visitas-y-600-emprendimientos-incubados
- **1ª Guía de Aves del embalse Angostura (Complejo Biobío de Colbún, diciembre de 2023, «casi cien páginas»):**
  https://www.colbun.cl/corporativo/sala-de-prensa/noticias-y-comunicados/detalle/2023/12/20/angostura-ya-cuenta-con-su-1era-guia-de-aves-de-su-embalse
  (la nota dice «más de 100 especies»; la guía completa no está publicada en internet).
- **Listado de 100 especies** (`contenido/aves/lista_guia_colbun_2023.json`): transcrito de la guía. Confirmación
  del equipo (Gerald, 19/12/2026). Falta una especie para llegar a 101.
- **Datos de cada ave** (`contenido/aves/aves_angostura.json` y `.csv`, generados por
  `contenido/aves/generar_aves.py`): orden, familia, nombre en inglés y categoría UICN de **Wikidata**; descripción
  de **Wikipedia en español** (extracto, CC BY-SA 4.0, con su enlace por ave); fotografía de **Wikimedia Commons**
  con su licencia libre y autor por ave (93 fotos nuevas, ≤ 300 KB cada una, RNF12). Las 7 aves que ya están en la
  Colección usan su ficha e imagen actuales. Lo que no tiene fuente queda en null (longitud, peso, temporadas,
  estado de conservación en Chile y 8 categorías UICN).
