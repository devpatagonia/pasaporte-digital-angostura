# 06 · Flujo de trabajo, estructura y definición de terminado

## Estructura del repositorio
```
proyecto_titulo/
├── CLAUDE.md
├── .claude/                 settings.json y subagentes
├── movil/                   App Expo (se crea en la etapa 0)
│   ├── src/app/             Rutas Expo Router (ver 01_pantallas.md)
│   ├── src/dominio/         Lógica pura: codigos.ts, progreso.ts, insignias.ts (+ pruebas)
│   ├── src/datos/           SQLite: esquema, migraciones, repositorios, carga de contenido
│   ├── src/sincronizacion/  Cliente de sincronización (etapa 5)
│   ├── src/ui/              Componentes reutilizables (Boton, TarjetaEspecie, Sello…)
│   ├── src/tema/            colores.ts, tipografia.ts, espaciado.ts
│   └── assets/              marca/, imagenes/ (copiadas desde contenido/)
├── api/                     FastAPI (etapa 5)
├── infra/                   docker-compose.yml, Caddyfile (etapa 5)
├── contenido/               contenido_prueba.json, imagenes/
└── docs/                    informes/, especificacion/, fuentes/, modelo de datos
```
Las capas solo dependen hacia abajo: `app` → `ui` / `dominio` / `datos`; `dominio` no importa nada de
React ni de SQLite.

## Git (un solo desarrollador con Claude Code)
- Rama `main` siempre funcionando (abre en Expo Go).
- Una rama por etapa: `etapa-1-base-local`, `etapa-2-recorrido`, …
- Commits pequeños en español con la historia: `HU04: ingreso manual de código`.
- Al cerrar la etapa: subagente `revisor` → correcciones → merge a `main` → etiqueta `v0.N`.
- Etiquetas anotadas: cada etapa cerrada → `v0.N` (`v0.1` = etapa 1); la versión candidata del 19/11/2026 → `v1.0`.
  **`v0.4` cubre las etapas 3 y 4** (una sola rama, `etapa-3-4-pasaporte-coleccion`, y un solo merge); **no existe `v0.3`**.
- **Versión de la app:** `version` de `movil/app.json` (y `movil/package.json`) sube junto con cada etiqueta `v0.N`
  (etapa 5 → `0.5.0`; `v1.0` → `1.0.0`). Esa versión es la que llega al servidor como `version_app`.
- Repositorio remoto: GitHub `devpatagonia/pasaporte-digital-angostura` (privado). Nunca subir `.env`.

## Definición de terminado (cada historia)
1. Cumple sus criterios de aceptación (Informe 1, Anexo A) y su CP (Informe 2, Tabla 39).
2. `npx tsc --noEmit` sin errores, lint sin errores, pruebas en verde.
3. Probado en Expo Go en Android y, si está disponible, en el iPad.
4. Funciona en modo avión (para HU01–HU11).
5. Accesibilidad básica: etiquetas, contraste, texto al 200 %, estado no solo por color.
6. Sin datos personales; contenido provisional marcado `[PRUEBA]`.
7. Commit con el código de la historia.

## Despliegue (demostración en el PC del equipo)
- Un solo comando levanta PostgreSQL, la API y Caddy: `docker compose -f infra/docker-compose.yml up -d --build --wait`
  (detalle en `infra/README.md`; API en `api/README.md`).
- **Puertos:** Caddy en 80 (solo redirige) y 443 en todas las interfaces; la API solo en `127.0.0.1:8000` (túnel USB
  `adb reverse`); PostgreSQL sin publicar.
- **HTTPS de demostración:** `tls internal` con `DIRECCION_SITIO` (en `infra/.env`) = la IP del PC en la LAN. El
  certificado raíz de Caddy se exporta y se instala en el iPad y en Android (`infra/README.md`, sección 4); no cambia
  con `down`/`up`, solo con `down -v`.
- **Firewall:** abrir 80 y 443 solo en el perfil Privado durante la demostración y cerrarlos al terminar
  (`New-NetFirewallRule` / `Remove-NetFirewallRule`, `infra/README.md`, sección 5). El 8000 nunca se abre.
- **Verificación antes de la demostración:** `powershell -ExecutionPolicy Bypass -File infra\pruebas\verificar_stack.ps1 -Direccion <IP del PC>`.
- **Piloto:** dominio de TI con certificado ACME o emitido por TI; bloque comentado en `infra/Caddyfile`.

## Pedidos sugeridos para Claude Code (uno por etapa)
- **Etapa 0:** «Lee CLAUDE.md y docs/especificacion/06_flujo_trabajo.md. Inicializa git, crea el proyecto
  Expo con TypeScript en `movil/` con Expo SDK 58 y Expo Router (rutas en `movil/src/app`), TypeScript
  estricto, ESLint, Prettier y Jest con jest-expo. Crea la estructura de carpetas vacía y el tema
  provisional de 04_marca.md. Explica cada comando antes de ejecutarlo.»
- **Etapa 1:** «Lee 02_datos_locales.md y 03_contenido.md. Con el especialista-datos implementa el esquema
  SQLite, la carga de contenido_prueba.json y la sesión anónima. Luego, con el disenador-ui, agrega los tokens nuevos
  y los componentes base de `src/ui/` (07_diseno_ui.md) y construye las pantallas Bienvenida y Aviso de datos
  (01_pantallas.md). Pruebas de CP-01 y CP-09.»
- **Etapa 2:** «Implementa Mapa, Escanear y Estación según 01_pantallas.md y 07_diseno_ui.md (disenador-ui). La transacción de visita la hace
  el especialista-datos. Cubre CP-02 a CP-05.»
- **Etapa 3:** «Implementa el Pasaporte (HU09) según 07_diseno_ui.md, con el componente `Sello`.»
- **Etapa 4:** «Implementa Colección, Ficha de especie, Desafío e insignias. CP-06 a CP-08.»
- **Etapa 5:** «Lee 05_api.md. Crea la API FastAPI en `api/` y la infraestructura en `infra/`; el
  especialista-datos implementa la sincronización idempotente.»
- Al final de cada una: «Usa el revisor para revisar la etapa N.»

## Estado actual (actualizado el 22-12-2026; rama `etapa-7-entrega`)

Cada agente actualiza esta sección al terminar un trabajo (regla «Registro obligatorio» de `CLAUDE.md`).

Congelamiento de código y APK final v1.0.0: 20-12-2026. Presentación: lunes 21-12-2026. El merge a `main` y el tag
se hacen solo cuando exista el APK final y Gerald lo indique. El detalle de cada pantalla está en
`01_pantallas.md`; el de los datos, en `02_datos_locales.md`, `03_contenido.md` y `05_api.md`.

- **README del repositorio (22-12, Documentación).** `README.md` en la raíz: descripción, funciones, arquitectura,
  versiones, instalación, pruebas, enlaces a `docs/` y créditos. Enlaces comprobados contra los archivos versionados.
  Pendiente: decidir el push (en `main` se verá solo tras el merge).
- **Entregables de la Nota 3 (21-12, Documentación).** En `docs/entrega/` se agregan:
  - `Manual_tecnico_instalacion.md`: requisitos, versiones, arquitectura, instalación, base de datos, app, despliegue y
    solución de errores.
  - `esquema_postgresql.sql`: pg_dump `--schema-only` de la base de desarrollo, sin datos.
  - `Datos_y_perfiles_de_prueba.md`: los cuatro roles del panel, sin contraseñas, PIN ni claves.

  Además, `docs/inventario_desarrollo_resultados.md` sirve para el informe final. La cobertura del dominio no se midió:
  el proceso se detuvo porque el equipo se quedó sin memoria. Pendiente: pasar los tres documentos a PDF para el AAI.

- **Guías e inglés de la v105 (21-12, HU05, Codex).** Las siete estaciones abren la lista sin el sufijo
  `/index` y «Volver» desde una ficha sin historial regresa a la lista. Se recuperaron las siete traducciones
  para visitas abiertas en la v105 (RN01) y se actualizó la base del asistente. Los 15 casos nuevos fallaron
  antes de corregir y pasaron después. En `movil/` pasaron TypeScript, lint, formato y Jest completo
  (1.822 pruebas en 129 suites). Queda verificar las guías en el teléfono.
- **Portada en «Mi pasaporte» (21-12, HU09):** el encabezado muestra el río Biobío en Loncopangue (la foto de la estación 5) con el título en blanco encima. Prueba en `fondosEstacion.test.tsx`. Falta verlo en el teléfono.
- **Portada en las fichas de guía y 20 fotos nuevas (21-12, HU05):** la ficha de cada entrada de guía usa la portada con foto. Se sumaron fotos libres de Commons (con texto alternativo en español e inglés y crédito en `docs/fuentes/README.md`) a HIDRO-05/06/11/12, PARQUE-04/06/09, QUILACO-06/07/09/10 y SB-01/02/04/05/07/08/10/11/12. Por pedido de Gerald, las 8 que quedaban (HIDRO-01/10, PARQUE-01/02/03/05/08, QUILACO-04) llevan una foto parecida (Ralco, Pangue, Pemehue, un vivero, un canal); su texto alternativo dice lo que muestran y no las atribuye al lugar. Ya no queda entrada de guía sin foto.
- **Portada con foto en las fichas de la Colección (21-12, HU07):** la Ficha de especie y la Ficha de ave usan la misma portada que Estación (foto a todo el encabezado, nombre en blanco encima). Pruebas en `componentesFicha`, `especie` y `guiaAves`. Falta verlo en el teléfono.
- **Portada con foto en Estación (21-12, HU05):** la foto del tema ocupa todo el encabezado y el título va encima en blanco sobre un velo oscuro con degradado (como las referencias de Gerald). `EncabezadoConFoto` en `EncabezadoIlustrado.tsx`; prueba en `fondosEstacion.test.tsx`. Falta verlo en el teléfono.
- **Créditos de fotos ocultos (21-12):** por pedido de Gerald (estética), ninguna foto muestra el pie «Imagen: autor · licencia»: se quitó de `ImagenContenido` y del encabezado con foto; las pruebas ahora exigen que no aparezca. Los créditos siguen en los datos y en `docs/fuentes/README.md`. No se agrega pantalla de créditos: la app solo se presenta ante el jurado (decisión de Gerald, 21-12).
- **Foto del tema en el encabezado de cada estación (21-12, HU05):** las 8 estaciones reemplazan el dibujo del encabezado por una foto libre de Commons con «Imagen: autor · licencia» debajo (`src/datos/fondosEstacion.ts`, prop `foto` de `EncabezadoIlustrado`); 7 reutilizan fotos de las guías y la de EST-07 es nueva (`assets/estaciones/`). Prueba `fondosEstacion.test.tsx`; base del asistente regenerada. Falta verlo en el teléfono.
- **Guías de consulta en las estaciones 1 a 7 + contenido v106 (21-12, HU05):** cada estación abre sus guías desde su pantalla (marco genérico `guiasEstacion`, rutas `/guia-estacion/<id>`): EST-01 ciclo del agua + 8 especies del agua, EST-02 árboles nativos, EST-03 animales (y ahora la Guía de aves, que salió de la Colección), EST-04 «Cómo funciona la Central Angostura» (pasos e hitos), EST-05 Quilaco, EST-06 Santa Bárbara, EST-07 Parque Angostura (más la Guía de servicios). 37+ fotos de Commons con crédito en `movil/assets/guias/`; textos y fuentes en `contenido/guias/`; inglés en `guias.json`. El texto de las estaciones 1 a 7 se enriqueció con datos citados: **contenido 106** (copia en `assets/`, pruebas ajustadas de 105 a 106). La base del asistente las incluye (sección «Guías de consulta de las estaciones»). **Pendiente:** verlo en el teléfono (recargar Metro con `npx expo start --clear`).
- **Filtro de alcance con las guías y v106 publicada (21-12, especialista-api):** `CRITERIOS_ALCANCE` (chat escrito y voz) suma el bloque «LAS GUÍAS DE LAS ESTACIONES SON DENTRO» con el vocabulario que faltaba (árboles nativos, animales, la central, historia y fiestas de Quilaco y Santa Bárbara, el parque; español e inglés), ejemplos nuevos y la aclaración de que una receta con miel sigue FUERA. Pruebas nuevas en `test_chat.py` (23: vocabulario por palabra completa, 19 preguntas en español e inglés que pasan el filtro y una receta con miel que no). Respaldo previo `infra/respaldos/pasaporte_20261221_002020.dump`; `app.cargar_contenido` publicó la v106 (la 105 quedó retirada); `/version-vigente` da 106 (27.305 bytes, SHA-256 `2295f9f2…`) y el paquete coincide. Verificado en Docker contra `pasaporte_pruebas`: ruff, formato, mypy y `pytest test_chat*.py` (300 aprobadas, después de que se reformuló «pruebas» en la guía de la Central y se regeneró la base). **Pendiente:** probar el filtro con Gemini real en el teléfono.
- Guía de servicios (20/12/2026): los filtros de comuna y categoría van en un menú desplegable «Filtros» (muestra los activos, trae «Quitar filtros»); la búsqueda sigue visible. Traducido; base del asistente regenerada; jest 1798 en verde. Falta verlo en el teléfono.
- **Del 12 al 18-12:** pruebas automáticas CP-01 a CP-09 con Maestro; plano oficial del destino y guía de
  servicios en el Mapa (la vista «Estaciones» no se toca); asistente del Centro (`/chat` con Gemini y respaldo
  OpenRouter, búsqueda web, imagen opcional, menú de chats; ver `docs/handoff/asistente.md`). Desde el 17-12 la app
  y el panel no muestran textos que digan «prueba».
- **Guía de aves (19-12, HU07):** las 100 aves de la 1ª Guía de Aves del embalse, con buscador, filtro por grupo y
  ficha con foto libre de Commons, desde la Colección.
- **Desafío unificado con el quiz (HU08):** el desafío oficial es la pregunta 1 de una ronda del banco
  (`contenido/banco_preguntas.csv`, 183 preguntas con fuente y pista). Se retiró el quiz aparte del Pasaporte.
- **Ronda «Travesía del Biobío» (Fase A):** gotas, modos Explorador, Guardaparques y Experto, curva adaptativa,
  corriente (vibración y animación que respetan «reducir movimiento»), repaso y plumas. **Cambio de RN03 decidido
  por Gerald:** la estación con desafío se completa solo al superar una ronda; solo el primer intento del desafío
  oficial cuenta (RN05). Hay que actualizar el Informe 1 (RN03, CP-07).
- **Fase B:** comodines del parque (Binoculares y Pista del guía: 2, 1 o 0 según el modo); Gran Travesía de 20
  preguntas (se desbloquea con las 7 estaciones superadas y primero repite las falladas) y diploma con honores.
- **Insignias:** 18 en el contenido real, versión 105, ordenadas por familia y dificultad. Tipos de regla nuevos:
  `rondas_superadas` y `plumas_obtenidas` (migraciones 0012 del servidor y 012 local) y `vuelo_perfecto`,
  `racha_maxima` y `gran_travesia` (0013 y 013). Hay que actualizar el Informe 2 (Tabla 26 y Anexo A).
- **Pantalla compacta de la ronda (19-12):** la pregunta, los comodines y las cuatro opciones caben sin
  desplazarse a letra normal; el contador de comodines va junto a «Pregunta N de M» y los botones «Binoculares» y
  «Pista» miden según su texto (variante `compacto` de `Boton`).
- **Asistente y la app (19-12):** la base (`npm run asistente:base`) trae la sección «Cómo usar la aplicación»
  (pantallas, pestañas y el juego de la ronda) y el filtro de alcance acepta siempre las preguntas sobre la app y su
  juego. Pruebas del chat (123), ruff y mypy en verde; falta confirmarlo en el teléfono con Gemini real.
- **Instrucciones de Codex y Gemini (19-12):** `AGENTS.md` (local, excluido por `.gitignore`) y `GEMINI.md` piden
  analizar y recomendar antes de ejecutar cada pedido, y registrar lo hecho en esta sección.
- **Idiomas (19-12):** Gerald autorizó ampliar el alcance inicial del Informe 1. Bienvenida y Ajustes permiten
  elegir español o inglés sin conexión. SecureStore guarda la preferencia del dispositivo. Los catálogos de
  `movil/src/idiomas/` cubren la interfaz, el recorrido v105, preguntas y guías. Un texto nuevo del panel sin
  traducción conserva el original. El asistente envía el idioma elegido al servidor en cada pregunta.
  Falta revisar el inglés en el teléfono y la tableta, con modo avión, lector de pantalla y letra al 200 %,
  además de verificar respuestas reales en ambos idiomas tras desplegar la API.
- **Idioma del asistente (20-12):** `POST /api/v1/chat` recibe `idioma` (`es` por defecto, `en` para inglés)
  como idioma de la app, pero el servidor detecta de forma determinista el idioma del último mensaje del
  visitante por palabras frecuentes y tildes (si es ambiguo, usa el del mensaje anterior del visitante y, si no
  hay, el de la app). El servidor envía al modelo una sola orden de idioma (sin «Responde en español de Chile»
  fijo en `INSTRUCCIONES_BASE`) y usa ese mismo idioma efectivo para la respuesta, la atribución web
  («Según la web:» / «According to the web:») y los textos fijos (`FUERA_DEL_DESTINO`, fuera de alcance y sin
  datos). `separar_sugerencias` acepta `SUGERENCIAS:` y `SUGGESTIONS:` con o sin negrita; el clasificador
  incluye el vocabulario del juego en inglés. Verificado en Docker contra `pasaporte_pruebas`: `ruff format
  --check` (122 archivos), `ruff check`, `mypy` (47 archivos) y `pytest` en `test_chat.py`,
  `test_chat_imagen.py` y `test_openapi.py` (143 pruebas en verde), y reconstruida la imagen `api` (`healthy`).
  En `movil/`, `tsc --noEmit`, `npm run lint`, `npm run format:check` y Jest (1.588 pruebas en 102 suites) en
  verde. Pendiente probar en vivo en el teléfono respuestas en español, inglés y casos cruzados con Gemini.
- **Avatar del pasaporte, servidor (20-12, `08_avatar.md`):** migración 0014 (tabla `avatar`, sin relación con
  sesión ni eventos; la reversa se niega si quedan avatares), rutas `POST /avatares`, `PUT /avatares/respaldo`,
  `POST /avatares/recuperar` y `DELETE /avatares` (código de 16 símbolos que genera el servidor, solo su SHA-256
  en la base, cuotas por IP en memoria como huella HMAC). Íconos: huala, garza, martin_pescador, perdiz, turca y
  yeco. Caddy envía `X-IP-Cliente` solo en `/api/v1/avatares*`; falta reiniciar `caddy` para que lo tome. No se
  expone en el panel. Verificado en Docker contra `pasaporte_pruebas`: ruff, `ruff format --check`, mypy y pytest
  completo (1.465 aprobadas, 2 omitidas); `openapi.json` regenerado; desarrollo en `0014 (head)` y `/salud` 200.
- **Avatar, control de versión del respaldo, servidor (20-12, `08_avatar.md` y `05_api.md`):** migración 0015
  (`avatar.version_respaldo`, 0 sin respaldo y ≥ 1 con respaldo; las filas previas con respaldo quedaron en 1).
  `PUT /avatares/respaldo` acepta `version_base` opcional, responde 200 `{version_respaldo, actualizado_en}` (antes
  204) y, si otro teléfono guardó antes, 409 `respaldo_desactualizado` con `version_actual` sin escribir nada
  (gana el primero en guardar). Crear devuelve `version_respaldo: 0` y recuperar la incluye. Verificado en Docker
  contra `pasaporte_pruebas`: ruff, `ruff format --check`, mypy y pytest completo (1.486 aprobadas, 2 omitidas); `openapi.json`
  regenerado; desarrollo en `0015 (head)` y `/salud` 200.
- **Avatar, control de versión del respaldo, app (20-12, `02_datos_locales.md` «migración 015» y `08_avatar.md`):**
  migración local 015 (`avatar_local.version_respaldo`, NULL = desconocida en filas previas, y `desplazado`). El
  cliente guarda la versión al crear, recuperar y tras cada 200 (acepta 204), la manda como `version_base` y, ante
  409 `respaldo_desactualizado`, marca el avatar `desplazado` y no vuelve a llamar a la red (automático, reintento,
  al abrir ni «Respaldar ahora»). Al importar un pasaporte recuperado respalda al tiro con `forzar`.
  `useAvatar().estado` (`con_avatar`) expone `desplazado`. Verificado: `tsc --noEmit`, lint, `format:check` y Jest
  (1.689 pruebas en 112 suites) en verde. La tarjeta «Tu avatar» muestra el aviso «Tu pasaporte se abrió en otro
  teléfono…» con «Quitar el avatar de este teléfono» (español e inglés; Jest 1.690). **Pendiente:** probarlo en dos
  emuladores o teléfonos.
- **Avatar del pasaporte, capa de datos de la app (20-12, `02_datos_locales.md` «Avatar»):** migración local 014
  (`avatar_local` ligada a su sesión y filas `importada` sin evento, con triggers en lugar de la clave foránea a
  `evento`), `dominio/avatar.ts`, respaldo por códigos (`datos/respaldoAvatar.ts`), cliente con candado e intervalo
  de 30 s (`avatar/clienteAvatar.ts`), `useAvatar()` y `ProveedorAvatar` montado en `ProveedorDatos`, todo detrás de
  `EXPO_PUBLIC_AVATAR_ACTIVO=1`. Respaldo automático tras el COMMIT de visita, ronda y Gran Travesía
  (`alRegistrarAvance`). HU14 y HU20 borran el avatar local y su código. Faltan las pantallas. Verificado:
  `tsc --noEmit`, lint, `format:check` y Jest (1.645 pruebas en 109 suites) en verde.
- **Avatar del pasaporte, pantallas (20-12, `01_pantallas.md` «Avatar del pasaporte»):** tarjeta «Tu avatar» en
  el Pasaporte, `/avatar/crear`, `/avatar/codigo`, `/avatar/recuperar`, «Ya tengo un pasaporte» en Bienvenida y
  sección en Ajustes, todo detrás de `EXPO_PUBLIC_AVATAR_ACTIVO=1` y traducido. `qrcode` pasó a `dependencies`.
  Sin «Copiar» (no hay `expo-clipboard`) ni escaneo del QR al recuperar. Verificado: `tsc --noEmit`, lint,
  `format:check` y Jest (1.676 pruebas en 111 suites) en verde; falta probarlo en el teléfono con el servidor.
- **Desarrollo:** en Ajustes, «Nueva visita con el contenido vigente» y «Desbloquear la Gran Travesía» (solo en
  modo desarrollo). La v106 está publicada en el servidor de desarrollo (21-12).
- **Verificación del 19-12 con idiomas:** Jest aprobó 1.587 pruebas en 102 suites. TypeScript, ESLint y
  Prettier pasaron. La verificación anterior del servidor y el bundle se hizo antes de incorporar el inglés.
  En ella pytest aprobó 1.377 pruebas y omitió 2 contra `pasaporte_pruebas`. Ruff y mypy pasaron y el bundle
  de Android compiló.
- **Avatar probado en el emulador y autoguardado (20-12):** Gerald creó «Huala del Biobío 6049», vio su código y QR
  y lo encontró desde «Ya tengo un pasaporte» (7 estaciones, 9 insignias, 7 plumas). El autoguardado respalda al
  crear el avatar y reintenta cada minuto o al volver a la app si faltó la red (Jest 1.678 en verde).
- **Escanear el código de recuperación (20-12):** «Ya tengo un pasaporte» suma «Escanear mi código»: la cámara lee el QR
  del código, llena el campo y busca solo; rechaza otros QR sin llamar al servidor y maneja el permiso (español e
  inglés; Jest 1.692 en verde). **Pendiente:** probarlo con la cámara real (QR en otra pantalla o impreso).
- **Guardar y leer el código como imagen (20-12):** la pantalla del código suma «Guardar o enviar la imagen» (código
  y QR en PNG por la hoja de compartir) y pide guardarlo fuera del teléfono; «Ya tengo un pasaporte» suma «Leer
  desde una foto» (QR desde la galería). Sin dependencias nuevas; Jest 1.695 y bundle Android en verde.
  **Pendiente:** probar en el teléfono que la hoja ofrezca guardar en Fotos y que lea la captura.
- **Asistente al día con la app (20-12, Claude Code, pedido de Gerald):** la base no conocía el avatar, la recuperación del pasaporte, el idioma ni el modo voz (respondía que no había avatar). La guía de `generar-base-asistente.mjs` los explica y la base se regeneró; el servidor la lee en cada pregunta, sin reiniciar. Nuevo `--comprobar` y prueba `src/pruebas/baseAsistente.test.ts` (base al día y 17 funciones que debe explicar). Regla nueva en `CLAUDE.md` («Registro obligatorio») y `AGENTS.md`.
- **Filtro de alcance con avatar, idioma y modo voz (20-12, especialista-api):** el filtro dejaba FUERA «Si pierdo la aplicación pero tengo un avatar, ¿puedo recuperar mi progreso?». `CRITERIOS_ALCANCE` (chat escrito y voz) suma avatar, código de recuperación, recuperar, respaldo, autoguardado, idioma y modo voz (con inglés), dice que perder o recuperar el avance es DENTRO y trae ejemplos nuevos. Nueva prueba en `test_chat.py`; se acotó `test_casos_cruzados_…` a la regla IDIOMA (fallaba desde d412456 porque la base dice «en español y en inglés»). Verificado en Docker contra `pasaporte_pruebas`: ruff, formato, mypy y 215 pruebas `test_chat*.py` en verde; `api` reconstruida y la pregunta real ya responde con los pasos de «Ya tengo un pasaporte».
- **Modo voz, integración (20-12, Claude Code):** `voz-codex` y `voz-agy` unidas en `etapa-7-entrega`; la ruta `/asistente-voz` usa `useConversacionVoz` y `src/voz/puenteChat.ts` (en memoria) continúa el chat activo con su mismo `idCliente` y devuelve cada turno al chat. Jest completo 124 suites (1.767 pruebas) en verde, `tsc`, `eslint src` y formato. **Pendiente:** probar en teléfono (grabadora creada con `AudioModule.AudioRecorder`, umbrales del detector, altavoz en iPad, TalkBack y texto al 200 %).
- **Modo voz, lógica móvil (20-12, `voz-codex`):** detector, reductor, grabación temporal, cliente y lectura por turnos con pausa al salir de la app. Pasaron TypeScript, ESLint de `src`, formato y Jest de voz y asistente (51 pruebas). ESLint global marca `Buffer` en `scripts/copiar-contenido.mjs:28`. Conectado al integrar (ver «Modo voz, integración»); falta calibrar en teléfono.
- **Modo voz, voz natural (20-12, especialista-api, decisión de Gerald):** `/chat/voz` agrega `audio: {formato: "wav", datos} | null`, la respuesta (hasta 700 caracteres) leída con Gemini TTS (`api/app/servicio_tts.py`). Rota 3 modelos gratis; un 429 deja el modelo agotado hasta la medianoche del Pacífico; más de 12 s o un error pasan al siguiente, con 20 s de presupuesto; nunca da error. Variables `CHAT_VOZ_TTS`, `CHAT_VOZ_TTS_VOZ` (Sulafat) y `CHAT_VOZ_TTS_MODELOS` en `infra/.env.ejemplo`. Un fixture de `conftest.py` impide llamadas reales al TTS en pruebas. Verificado contra `pasaporte_pruebas`: ruff, formato, mypy y 248 pruebas `test_chat*`/`test_openapi*` (29 nuevas en `test_chat_voz_tts.py`); `openapi.json` regenerado y `api` reconstruida. **Pendiente:** que la app reproduzca `audio` y use la voz del teléfono con `null` (especialista-datos, `movil/`), y probarlo una vez en el teléfono cuidando la cuota (10 al día por modelo).
- **Modo voz, servidor (20-12, `10_voz.md` «Contrato» y `05_api.md`):** `POST /api/v1/chat/voz` (`ConsultaVoz`,
  `AudioVoz` con firma por formato, `RespuestaVoz`); `transcribir_y_clasificar` (una llamada con JSON validado,
  Gemini y luego OpenRouter) reemplaza al filtro en ese turno; la respuesta reutiliza el flujo de `/chat` (web
  automática y sus cuotas) en modo voz, sin sugerencias y con `limpiar_para_voz`. Cuotas `limitar_voz` (6/min,
  60/día, `CHAT_TOPE_VOZ_DIARIO` 600) e interruptor `CHAT_VOZ` en `infra/.env.ejemplo`; las instrucciones del chat
  escrito quedaron idénticas. Verificado: ruff, mypy y pytest (73 pruebas nuevas; suite completa 1.592 aprobadas y
  2 omitidas contra `pasaporte_pruebas`). **Pendiente:** probarlo con audio real del teléfono (fase 5).
- **Modo voz, voz elegida por el visitante (20-12, especialista-api, pedido de Gerald):** `ConsultaVoz.voz` opcional
  (una de las 30 voces prebuilt, `telefono` o null; otro valor 422 sin eco); con `telefono` el servidor no llama al TTS
  y `audio` es null; con una voz prebuilt `sintetizar_voz` la usa en vez de `CHAT_VOZ_TTS_VOZ`. `openapi.json`,
  `10_voz.md` y `05_api.md` al día. Verificado: ruff, mypy y pytest de chat y OpenAPI (265 aprobadas, 17 nuevas, todo
  simulado). App: «Voz de la respuesta» en la pantalla de voz (Cálida = Sulafat, Amigable = Achird, Animada = Puck, Del
  teléfono), recordada en SecureStore (`src/voz/preferenciaVoz.ts`); aviso cuando la voz elegida no sonó y respondió la del
  teléfono. Base del asistente regenerada; jest 1797 en verde.
- **Modo voz, voz cálida con acento chileno (20-12, especialista-api, pedido de Gerald):** los modelos `gemini-3.8-*`
  sintetizan por la API Interactions (`/v1beta/interactions`), con el estilo (`ESTILO_VOZ`: cálido, cercano, acento
  chileno; en inglés sin acento) en una anotación `speech_metadata` aparte del texto, así el modelo ya no lee la
  dirección en voz alta; `gemini-3.1-flash-tts-preview` sigue por `generateContent` con solo el texto. Rotación, 429,
  topes de 12 y 20 s, voz elegida y registros sin texto ni audio sin cambios; contrato HTTP igual. Verificado contra
  `pasaporte_pruebas`, todo simulado: ruff, formato, mypy y 278 pruebas `test_chat*`/`test_openapi*` (13 más); `api`
  reconstruida. **Pendiente:** escucharla una vez en el teléfono cuidando la cuota.
- **Panel, fase 6 · CSV de Vista general (20-12, Codex, `panel-codex`):** «Descargar CSV» envía el mes
  por POST a `/admin/vista-general/csv`. Solo el encargado exporta. `consultar_vista_general` suprime y
  audita `exportar` para ese mes. CSV para Excel de Chile con `celda_segura` en todas las celdas.
  Ruff y verificación aislada de Jinja y del CSV correctos. Pendientes: autorización de Gerald para pytest
  y revisión de la descarga en navegador y Excel.
- **Panel, fase 1 · Vista general (20-12, Codex, `panel-codex`):** `/admin/vista-general` para el encargado
  (`admin:view-vista-general`), filtro mensual, comparación de actividad, participación y avisos con
  `consultar_vista_general`. Ruff, formato, renderizado aislado de Jinja y `npm run format:check` correctos.
  Pytest en `pasaporte_pruebas` (`test_panel_*.py` y `test_vista_general.py`): 310 casos aprobados y uno
  aprobado al repetirlo tras excluir el origen de los enlaces de la comprobación de textos.
  Unida por Claude: el Inicio (`/admin/`) lleva al encargado a la Vista general (en `autenticacion.py`, al ingresar y
  al volver al inicio; los demás roles siguen en Inicio), con 3 pruebas de menú y matriz ajustadas y 2 nuevas
  (313 pruebas del panel en verde). **Pendiente:** verla en el navegador.
- **Panel, fase 1 · datos de la Vista general (20-12, `09_panel.md` «Fase 1 · contrato del servicio»):**
  `api/app/servicio_vista_general.py` con `consultar_vista_general(bd, id_actor, periodo)` (solo encargado, una
  transacción REPEATABLE READ con `statement_timeout`, auditoría `consultar`/`vista_general`/`AAAA-MM`): sesiones,
  pasaportes completados y tasa, sellos, respondidos y acierto en primer intento, especies (pares y distintas,
  RN06), insignias, avatares creados y con respaldo, rechazos del mes por 8 códigos fijos (los motivos se agrupan
  en SQL), versión en borrador y publicada, y los puntos 1 a 4 del mes anterior. Supresión de 1 a 4 por valor y
  por grupo, coherente con Indicadores (si allí se oculta KPI-01, KPI-04, el total de KPI-05 o una insignia,
  aquí también). Sin migraciones ni cambios en `api/app/panel/`. Verificado en Docker contra
  `pasaporte_pruebas`: `test_vista_general.py` (21), pytest completo (1.507 aprobadas, 2 omitidas), ruff,
  `ruff format --check` y `mypy app`.
- **Plan del panel web (20-12, `09_panel.md`):** el panel sigue web; fases 0 a 6 con lo posible según nuestros
  datos (un mes por consulta, supresión de menos de 5; rondas y plumas no llegan al servidor y pasan a la fase 5),
  lo descartado por RNF09 y el reparto: Claude datos y contrato, Codex vistas, agy estilos y gráficos, cada uno en su
  worktree (`C:\proyecto_titulo_codex` rama `panel-codex`, `C:\proyecto_titulo_agy` rama `panel-agy`). Reglas en
  `AGENTS.md` y `GEMINI.md`.
- **Panel web, fase 6 estilos y accesibilidad (20-12, rama `panel-agy`, agy):** solo en `api/app/panel/estaticos/`
  (`panel.css` y `panel.js`), sin colores fuera de `:root` y conservando `@media print`. Contraste ≥ 4,5:1
  (`.aviso.exito::before` en `--texto`, `::placeholder` en `--texto-suave`, `a:visited`, `[aria-invalid="true"]`,
  `:disabled` sin baja de contraste y contorno ≥ 3:1 en barras claras); táctiles ≥ 44 px en tablet y teléfono
  (enlaces en tablas, formularios, acciones, paginación, `::file-selector-button` y `.saltar:focus`); dos cortes
  (`64rem` tablet y `48rem` teléfono, más `26rem`), sincronización de menú con `matchMedia` y cierre fuera/Escape, y
  tablas con desbordamiento envueltas en `.tabla-desplazable` con `tabindex="0"`, `role="region"` y `aria-label`
  desde `caption` o el título anterior (también al abrir `<details>`). Unida a `etapa-7-entrega` por Claude, que
  ajustó `test_panel_imagen.py` al mecanismo nuevo de tablas; 305 pruebas del panel en verde.
- **Panel web, portada moderna y vidrio esmerilado (20-12, rama `panel-agy`, agy):** en `api/app/panel/estaticos/panel.css`
  y `api/app/panel/plantillas/sqladmin/login.html` (sin tocar lógica, sin CDN ni fuentes externas y solo con variables
  de `:root` más `color-mix()` con respaldo sólido previo). Fondo degradado celeste suave (≤ 15 % `--celeste`,
  contraste ≥ 4,62:1 en enlaces `--primario`), cabecera y barra de menú en vidrio claro con enlaces en píldora,
  tarjetas muy redondeadas (`20px`) casi opacas (`92 % --fondo`), cifras `.kpi-valor` grandes en peso liviano (`300`),
  botones redondeados, tablas y formularios en blanco opaco, y portada de ingreso en dos columnas (apilada en `≤ 48rem`)
  con `ave-ingreso.jpg` (`url_for('admin:statics')`) y crédito legible «Foto: delafuentedario, CC BY 4.0» sobre
  píldora casi opaca (`15,41:1`). Conserva táctiles ≥ 44 px (sumando `.contenido > a`), tablet/teléfono, `@media print`
  y `prefers-reduced-motion`. Validación estática de CSS, contrastes, respaldos, CSP y HTML en verde; **pendiente:**
  correr `pytest` del panel cuando Gerald autorice.
- **Panel web, rediseño «el río corre detrás» (20-12, Claude Code, pedido de Gerald):** banda con la foto del río
  Biobío tras la cabecera y el menú de vidrio; la lámina blanca del contenido sube sobre ella. Se quitaron las
  franjas de color de las cifras (`.kpi`), de la portada (`.seccion`) y de los avisos. Las tarjetas de la portada abren
  con una foto del territorio (presa, bosque, cormorán, roble, martín pescador, garza). Tipografía Archivo variable
  propia (`archivo-variable.woff2`, OFL, 76 KB, sin CDN), con títulos expandidos. Las cifras cuentan al cargar
  (`panel.js`) salvo con movimiento reducido, y las de texto («Menos de 5») van más chicas. Pie en «agua profunda» con
  la galería, el horario y los contactos del centro, Colbún S.A. y los créditos de las fotos, todo con fuente en
  `docs/fuentes/README.md` («Panel web: fotos, tipografía y pie de página»). Se unió `panel-codex` (CSV de la Vista
  general). Verificación: capturas a 1440 y 390 px y suite del panel (ver commit).
- **Guía de aves, filtro desplegable por grupo (20-12, HU07):** en `VistaGuiaAves.tsx` el buscador de texto sigue
  visible arriba y los 10 chips de grupo (`Todas` + los 9 grupos) quedan ocultos por defecto dentro del botón
  desplegable accesible `Filtrar por grupo: <grupo>` (`≥ 44 pt`, `expanded`), que se pliega al elegir una opción y
  muestra «Quitar filtro» cuando hay un grupo activo. Traducciones en `movil/src/idiomas/interfaz.json` y pruebas en
  `guiaAves.test.tsx` (español e inglés). Verificado en `movil/`: `tsc --noEmit`, `npm run lint`,
  `npm run format:check` y Jest completo (1.696 pruebas en 112 suites) en verde; pendiente verlo en el teléfono.
- **Modo voz del asistente, interfaz (20-12, rama `voz-agy`, agy, `10_voz.md`):** `movil/src/ui/EsferaVoz.tsx`
  con Reanimated (reacciona a `nivel`, respeta reducir movimiento y usa solo colores de `src/tema/`),
  `movil/src/app/asistente-voz.tsx` con `PantallaVoz({ conversacion })` exportado y el aviso exacto de voz antes del
  primer uso («Aceptar y conversar» / «Prefiero escribir», en memoria como el del asistente), botón «Conversar por
  voz» en `HojaAsistente.tsx` (solo con `EXPO_PUBLIC_VOZ_ACTIVO=1` y fase `chat` con conexión, conectado en
  `AsistenteFlotante.tsx`), traducciones en `movil/src/idiomas/interfaz.json` y pruebas Jest (`EsferaVoz.test.tsx`,
  `HojaAsistenteVoz.test.tsx`, `asistenteVoz.test.tsx`). Verificado en `movil/`: `tsc --noEmit`, `eslint src`,
  `npm run format:check` y Jest (`src/ui`, `src/app`, `src/idiomas`, `asistenteVoz.test.tsx`, `asistente.test.tsx`:
  27 suites, 491 pruebas en verde). **Pendiente:** probar
  en teléfono real (contraste, 200 % y lector de pantalla).
- **Pendiente:** prueba en el teléfono de la Fase B, de la pantalla compacta con pista y de las preguntas de la app
  al asistente, revisión independiente (`revisor`) de todo lo del 19-12, APK
  final, PR de `etapa-7-entrega` a `main` y tag.

## Fase 4b · Panel y diploma (12-12-2026)

- El tablero conserva el rol encargado, la consulta mensual auditada y la supresión de HU18.
  El editor y el publicador descargan el PDF desde Inicio o Contenido. Se comprobaron las ocho
  matrices del PDF A4 contra las URL de prueba de `movil/scripts/generar-qr.mjs`.
- Se verificaron ingreso, inicio, indicadores y roles a 360 px en Chrome de escritorio y del
  emulador Android con datos simulados.
  Se comprobó el ancho de página, la apertura y cierre del menú y la altura de los cuatro gráficos.
- El diploma cuenta solo primeros intentos de la sesión y versión en SQLite (RN05). La prueba
  de recorrido completo con un error seguido de un acierto muestra 6 de 7. Jest aprobó 1.338
  pruebas en 86 suites. También pasaron TypeScript, ESLint y Prettier.
- Ruff aprobó los 131 archivos. Mypy 1.20.2 pasó en los 45 módulos de `app` con la configuración
  de 6h. Con autorización para recrear `pasaporte_pruebas`, pytest aprobó 1.213 pruebas con las
  mediciones de indicadores y Argon2 activadas. Hubo una advertencia de obsolescencia de OpenTelemetry.
  En una ejecución previa el máximo de HU18 superó la meta de 1 s (1.517 ms). Al repetir la medición
  aislada, la mediana fue 594 ms y el máximo 622 ms. La suite completa volvió a pasar con la misma meta.
- En una prueba adicional por HTTP con TestClient y la v103 en `pasaporte_pruebas`, el encargado vio
  subir de 5 a 6 las visitas de EST-01 al enviar una visita simulada. El editor descargó el PDF A4 y
  se verificaron las ocho matrices QR. El tablero oculta los grupos de menos de cinco sesiones.
- Tras respaldar desarrollo, `app.cargar_contenido` publicó la v103 de `contenido/contenido_real.json`.
  La v101 quedó retirada y se conservaron todas las versiones anteriores. Se restableció el arranque
  normal de la API con `docker compose up -d api` desde `infra/`. Docker informó `healthy` y
  `GET /api/v1/salud` respondió 200.
- En Expo Go con `EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1` se cerró la visita previa de tres sellos conservando
  el avance local. En la nueva visita se aceptó el envío anónimo y se ingresó el código de EST-01.
  Ajustes mostró un envío, cero pendientes y cero rechazos. El servidor aceptó la visita de Android
  con la v103. El cálculo mensual de HU18 incluye el evento y oculta las cifras por el umbral de
  cinco sesiones. Se llegó al PIN de «Acceso del personal». Queda pendiente verificar el tablero y
  la descarga del PDF con sesión en el navegador del emulador.

## Pendientes registrados
- **HU03, decisión aprobada por Gerald el 27-11-2026.** La pantalla del recorrido abre en Mapa.
  Bajo el avance compartido, el selector local alterna entre el plano con su leyenda y sugerencia,
  y la lista actual de Estaciones. Solo se monta la vista seleccionada. Ambas usan la misma sesión y
  la misma acción al tocar cada estación. Mapa sigue seleccionado en la barra inferior.
- **Auditoría final (antes de la versión candidata):** (a) en Ingresar código, con el teclado abierto el botón atrás
  queda cortado arriba; revisar en Android y iPad; (b) capturas en **iPad** (no hay ninguna de la etapa 2; verifica
  `anchoMaximoContenido` y el plano); (c) estados sin captura de la versión actual: «Código reconocido», «Código no
  reconocido» sobre la cámara, permiso denegado con «Abrir ajustes», Estación ya visitada, Estación con especies
  desplazada hasta el final, mapa con sellos en letra normal, y Aviso, Estación y panel pendiente con letra máxima.
- **Antes de cargar el contenido real:** la pantalla Estación (`VistaEstacion`) no muestra la **imagen** de la estación ni su
  **licencia** (`imagen`, `licencia_imagen`), que 01_pantallas.md pide «si hay». Hoy todas son `null`; hay que dibujarlas
  (con la licencia visible y texto alternativo) antes de publicar contenido con imágenes.
- **Cerrado (carga local por versión):** [cargarContenido](../../movil/src/datos/cargaContenido.ts#L227) instala un
  número de versión superior en una transacción y conserva las versiones que siguen referenciadas. La sesión
  activa mantiene la versión con que empezó hasta su cierre (RN01).
- **Cerrado (decisión aprobada, etapa 5):** `plataforma` y `version_app` viajan **una sola vez**, en
  `POST /api/v1/sesiones`; ningún lote de eventos los lleva. El aviso de datos sigue diciendo la verdad («La
  plataforma (Android o iOS) y la versión de la app» se envían, una vez, al registrar la sesión). La app (`movil/`)
  deberá enviarlos en la parte 5b. Ver `05_api.md`.
- **Cerrado (decisión aprobada, etapa 5):** el envío de datos solo cambia el estado de los eventos
  (`pendiente` → `confirmado`/`rechazado`). Así el `ON DELETE CASCADE` de `evento` hacia `visita_estacion`,
  `respuesta_desafio` e `insignia_obtenida` no se dispara al enviar datos. HU14 borra toda la cola de la visita
  activa al eliminarla.
- **Cerrado (etapa 5):** `estacion.imagen_ruta`, `licencia_imagen` (opcionales) y `estacion.autoguiada` ya están
  en el DBML y el servidor los carga.
- **Hecho (etapa 5b, capa de datos y estado de la app):** carga de eventos con claves estables y traducción de la
  cola antigua (migraciones 003 y 004); validación y guardado de `opcion.orden` e `insignia.codigo`; token generado
  en la app y guardado en `expo-secure-store` (la columna `sesion.token` queda en desuso); registro de la sesión con
  `plataforma` y `version_app` una sola vez (migración 005, `registrada_en`); envío idempotente en lotes de 200 con
  espera creciente; hook `useSincronizacion()`; prueba extremo a extremo contra el servidor en Docker
  (`npm run e2e:sincronizacion`). Ver `02_datos_locales.md` y `movil/README.md`.
- **Hecho (etapa 5b, interfaz):** el estado de la sincronización se muestra en Ajustes con `useSincronizacion()`
  (estado, pendientes, enviados, rechazados, último envío correcto, causa del error permanente y botón «Enviar
  ahora»; `desactivado` sin consentimiento). Verificado en el emulador (ver tabla de casos verificados).
- **Lección (Expo Go):** cuando cambia `app.json` (por ejemplo la `version`), además de reiniciar Metro hay que cerrar
  Expo Go por completo (`adb shell am force-stop host.exp.exponent`), porque Expo Go conserva la configuración de la
  primera carga. Fue la causa de las sesiones con `version_app` 0.1.0 del 2026-11-21.
- **Resuelto (parte 5d, HTTPS):** se verificó en el emulador que Expo Go en Android **no** sincroniza por HTTPS con la
  CA local instalada como credencial de usuario (ver «Limitaciones conocidas» y la tabla de casos verificados). La demo
  en Android usa HTTP por el túnel `adb reverse`.
- **Lección (variables EXPO_PUBLIC_*):** `EXPO_PUBLIC_URL_API` se fija al arrancar Metro. Tras cambiarla hay que
  verificarla con `echo`, detener Metro, cerrar Expo Go con `adb shell am force-stop host.exp.exponent` y arrancar con
  `npx expo start -c`.
- **Pregunta abierta al centro (página `/e` y entrega de equipos):** ¿el centro puede facilitar equipos con la app
  instalada a visitantes sin la aplicación (Informe 1, línea 1376; Informe 2, línea 617 y Anexo D)? Mientras no se
  responda, la página `/e` lo redacta en condicional y marcado `[PRUEBA]`.
- **Parte 6e (HU14, CU-11, CP-12):** se borra solo la visita activa desde Ajustes → Privacidad. SQLite
  guarda la solicitud y elimina el avance en una transacción, conservando la versión vigente y toda
  versión anterior referenciada por visitas restantes (`purgarVersionesSinUso`, RN01). La app usa el
  UUID pendiente para limpiar `pasaporte.token.<uuid>` de SecureStore cuando termina la gestión. La
  confirmación central es un 204 tras borrar en cascada o comprobar que la sesión ya está ausente. Sin
  conexión, la petición queda pendiente y se reintenta con la app abierta (con espera creciente,
  `Retry-After` ante 429 y reconfirmación a 5 minutos ante registros dudosos). La migración 008 agrega
  `aviso_borrado` para conservar fallos y confirmaciones sin identificadores (RNF09) ante confirmaciones
  posteriores, nuevos borrados locales, nuevas visitas y cierres de la app; Bienvenida muestra un
  resumen simultáneo (fallidas, pendientes, confirmadas) y descarta solo las cotas finalizadas mostradas
  al pulsar «Entendido». **CP-12 verificado en Android (emulador) el 2026-11-29** (procedimiento en
  `movil/README.md`, capturas `etapa-6/92` a `101`); quedan pendientes iPad, VoiceOver, TalkBack y la
  verificación visual a 640 dp en iPad.
- **Verificado en Caddy (HU14, 2026-11-29):** tras recrear el contenedor `caddy` con el `infra/Caddyfile`
  vigente, `infra\pruebas\verificar_stack.ps1 -SinLevantar -ProbarCaidaApi` resultó en **95 pasan y 0
  fallan**, confirmando `DELETE /api/v1/sesiones/<uuid>` con la API caída → `502` sin UUID ni `"uri"` en
  el registro de Caddy.
- **Corregido (O1 de CP-12, `b0364f0`):** en la prueba manual de CP-12, el `reset` despachado tras
  `refrescarSesion` llegaba a una pantalla desmontada por `<Redirect>` y Expo Go mostraba un aviso que
  tapaba «Comenzar recorrido» (capturas `etapa-6/94a` a `94d`). Se eliminó en `b0364f0` dejando la
  navegación solo en `<Redirect>`; la repetición posterior fue verificada por Gerald sin el aviso (sin
  captura).
- **Corregido (O2 de CP-12, 11/12/2026):** con un borrado confirmado no descartado y otro pendiente, el
  resumen mostraba ambos estados a la vez (captura `etapa-6/101-cp12-texto-maximo.png`) y podía confundir
  al visitante; por RNF09 no se identifica la visita. `AvisoBorrado` ahora redacta cada línea por cantidad,
  también en singular («1 borrado confirmado por el servidor.», «1 borrado pendiente en el servidor.»,
  «1 borrado no se pudo confirmar en el servidor.»).
- **Aclaración aprobada por el guía (RNF09):** los siete días se cuentan desde la recepción de la
  solicitud por el servidor. El servicio ejecuta el borrado en esa misma petición. El teléfono
  elimina el avance al confirmar, aunque todavía no consiga comunicarse con el servidor.
- **Pendiente (purga local posterior al cierre):** definir y verificar la purga automática de visitas
  cerradas propuesta en el Informe 1 (HU14 cubre la visita activa y HU20 limpia por UUID al
  reiniciar el equipo con PIN). SecureStore no permite listar claves, por lo que los tokens
  huérfanos cuyo UUID se perdió siguen fuera de alcance.
- **Parte 6g (HU20, CU-12): decisiones del guía:**
  1. **Contrato HTTP (Opción B):** `GET /api/v1/configuracion-centro` separado de `/api/v1/version-vigente` y
     `/api/v1/versiones/{numero}/paquete` (que no cambian ni alteran su `ETag = "<sha256>"`); sin token ni
     consentimiento (RN09), sin escribir en BD ni en registros (RNF09), `Cache-Control: no-cache`,
     `ETag: "<sha256(pin_reinicio_hash + ':' + pin_sal)>"`, `304` con `If-None-Match` y `404` en español sin PIN.
  2. **Hash y sal del PIN:** `SHA-256(UTF-8("<pin_sal>:<pin>"))` en hexadecimal minúsculas (64 caracteres); sal
     aleatoria `secrets.token_hex(16)` (32 hex) renovada en cada cambio. Vectores de prueba compartibles en
     `api/pruebas/vectores_pin.json` que el tramo 2 reutilizará en Jest.
  3. **Formato del PIN:** 6 a 8 dígitos ASCII (`0`–`9`); rechaza todos los dígitos iguales y secuencias consecutivas
     ascendentes o descendentes; confirmación igual.
  4. **Reautenticación en el panel:** exige la contraseña actual del administrador, verificada con Argon2id en
     `hilos.en_hilo_argon2`, compartiendo el contador único de `api/app/intentos.py` (5 fallos bloquean 15 minutos y
     el quinto cierra todas las sesiones del administrador, mismo comportamiento que `VistaMiContrasena`).
  5. **Rol autorizado y auditoría:** solo rol `administrador` (releído dentro de la transacción bajo
     `pg_advisory_xact_lock(50_003)`); `GET` negado `403` sin auditar y `POST` negado `403` auditado como
     `rechazado`. Auditoría `cambiar_pin` sobre `configuracion_centro` en la misma transacción (falla cerrado); nunca
     guardar ni mostrar PIN, hash, sal ni contraseña en HTML, auditoría ni logs.
  6. **Modo equipo del centro:** `EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1` habilita en Ajustes la sección «Equipo del centro»
     con «Reiniciar dispositivo» y la consulta de `/api/v1/configuracion-centro`; sin ella (teléfono propio del
     visitante) la sección no aparece y la app nunca descarga el hash ni la sal (Informe 2, línea 491 y Tabla 29). En
     modo equipo del centro se mantiene HU14.
  7. **Avisos y borrados pendientes de HU14 al reiniciar (`borrado_pendiente.avisar`):** al reiniciar se vacía
     `aviso_borrado` y se conservan los `borrado_pendiente` de HU14, que se completan en el servidor (RNF09). La
     migración SQLite 009 agrega `borrado_pendiente.avisar` (`0` o `1`, por defecto `1`); el reinicio pone
     `avisar = 0` en los pendientes existentes y, al terminar, estos no escriben en `aviso_borrado`, para que el grupo
     siguiente no vea avisos de una visita ajena.
  - **Limitaciones aceptadas (parte 6g):** (a) el PIN es una barrera operativa (Informe 2, Tabla 24): al distribuir
    el hash SHA-256 + sal para verificación sin conexión (RNF01), se acepta el riesgo de fuerza bruta offline (los
    datos locales son anónimos bajo RNF09, el PIN no da acceso al panel ni a la API y solo se descarga en modo equipo
    del centro); (b) un visitante puede provocar un bloqueo local temporal de 5 minutos errando el PIN 5 veces;
    (c) retroceder el reloj del dispositivo se mitiga con `bloqueado_desde` (reprograma 5 min completos), pero
    adelantar el reloj manual puede saltar el bloqueo porque Expo Go no ofrece un reloj monotónico persistente entre
    reinicios; (d) un equipo sin conexión sigue aceptando el PIN anterior hasta reconectarse tras una rotación;
    (e) los tokens históricos huérfanos en SecureStore cuyo UUID ya no existe en SQLite siguen fuera de alcance;
    (f) en `/admin/configuracion` rige la misma limitación aceptada del contador único de `intentos.py` documentada
    para «Cambiar mi contraseña».
  - **Pendiente del Informe 2 (parte 6g, lo actualiza el usuario):** (a) Tabla 24 (CU-12): indicar que el hash con sal
    del PIN se obtiene desde el endpoint separado `GET /api/v1/configuracion-centro` en lugar de viajar dentro de
    `/api/v1/version-vigente`; (b) Tabla B1 (Anexo B, `configuracion_local`): agregar `bloqueado_desde` para mitigar
    retrocesos del reloj y documentar `borrado_pendiente.avisar`; (c) Tabla A1 (Anexo A): incorporar la acción
    `cambiar_pin` (entidad `configuracion_centro`) y las restricciones de fila única y formato hex de la migración 0010.
  - **Preguntas abiertas al centro (Anexo D, parte 6g):** (a) ¿el centro facilitará equipos propios a los visitantes y
    cuántos serán (Android / iPadOS)?; (b) ¿quién custodiará el PIN de reinicio, con qué frecuencia se rotará y qué
    administrador tendrá asignado ese rol?; (c) ¿los equipos del centro tendrán acceso a wifi interna al finalizar los
    recorridos para sincronizar eventos pendientes (CU-12 paso 5a) y recibir cambios de PIN?
  - **Revisión independiente (`docs/revisiones/revision-6g-hu20.md`, sin versionar):** apto con correcciones; I1, I2 y
    M1 a M5 corregidos en `a2db250`, `9395c27` y `16520ac`. Residuo aceptado: tras volver de segundo plano con un envío
    anterior aún colgado, un segundo toque en «Sincronizar antes» se ignora hasta que termine ese envío (no retiene el
    PIN ni bloquea Atrás ni reiniciar sin sincronizar). CP-19 y CP-20 verificados en Android el 2026-11-30; pendientes
    iPad, VoiceOver, TalkBack y el E2E `e2e_reinicio_pin.mjs` contra el stack.
- **Pendiente (auditoría final):** `npm audit` reporta 25 vulnerabilidades moderadas transitivas (expo, jest, glob,
  minimatch, node-forge), sin altas ni críticas y anteriores a la etapa 5; revisar y, si corresponde, ejecutar
  `pip-audit`.
- **Nota de historia (sin reescribir):** el commit `c290d29` no lleva prefijo HU y `7b640b0` contiene solo capturas pero
  se titula «HU13: capturas…» en vez de «Capturas de …».
- **Pruebas que la revisión de la etapa 5 no pudo hacer (quedan para la auditoría final):** CP-02 (estación abierta en
  2 s o menos) en teléfono real; modo avión y cierre forzado en Expo Go real (RNF01, CP-09); HTTPS con la CA local en el
  iPad; TalkBack y VoiceOver sobre las pantallas y la página nuevas; texto al 200 % en las pantallas nuevas; HTTP/2 (el
  `curl.exe` de Windows no lo soporta).
- **Pendiente (etapa 6, HU15-HU18, RN10):** la carga por archivo audita «publicar» (con `id_usuario` nulo) pero no el
  retiro de la versión anterior. Al implementar publicar y retirar desde la administración, auditar **ambas** acciones.
- **Pendiente (contraparte, etapa 6a):** que el centro apruebe la conservación de 90 días del registro de auditoría
  (Informe 2, Anexo A, Tabla A1), que el panel ya aplica con una purga diaria.
- **Pendiente (etapa 6a, por verificar):** el panel en Safari del iPad (envío de `Origin` y `Sec-Fetch-Site` en los
  formularios, cookie `__Host-` con la CA local instalada). Probado solo con las pruebas automáticas y `curl.exe`.
- **Pendiente del Informe 2 (etapa 6a, lo actualiza el usuario):** (a) incorporar `usuario_rol` a la Tabla 26
  y corregir la cardinalidad a cero o un desafío por estación (como en el DBML); (b) CU-16 menciona una «cobertura de sesiones con
  consentimiento» que el servidor no puede conocer (solo recibe las sesiones que aceptaron el envío); hay que
  reformularla; (c) en la Tabla A1, sustituir el campo `usuario_admin.rol` por la relación `usuario_rol`, que
  admite varios roles por cuenta. Incorporar `usuario_admin.debe_cambiar_contrasena`, `registro_auditoria.resultado`
  y las acciones de auditoría nuevas (retirar, desactivar, reactivar, desbloquear, asignar_rol, quitar_rol,
  restablecer_contrasena, cambiar_contrasena, cambiar_pin).
- **Pendiente (auditoría final):** configurar mypy en `api/` (dependencia de desarrollo y sección en `pyproject.toml`)
  y resolver los 19 errores que ya existían (`errores.py` líneas 108 y 117, `servicio_eventos.py:198` y
  `cargar_contenido.py`, donde se reutiliza la variable `e` en dos bucles y hay un tipo en `traducir_errores`).
- **Pendientes del Informe 2 (los actualiza el usuario):** (a) Tabla 26 y Anexo A con `especie.grupo`,
  `opcion.orden`, `insignia.codigo`, `estacion.autoguiada`, `estacion.imagen_ruta`, `estacion.licencia_imagen`,
  `sesion_visita.version_app` y `version_recorrido.origen` (y `id_creador`/`id_publicador` nulos solo si origen =
  archivo); (b) la redacción del CU de sincronización: la app genera la credencial (token), no el servidor;
  (c) el responsable de la API es Gerald, no Daniel; (d) parte 5b: el formato de la carga de eventos con claves
  estables (`codigo_estacion`, `orden_opcion`, `codigo_insignia`, con `tipo` dentro de la carga), la columna
  `token` de la sesión local en desuso (el token vive en el almacén seguro del dispositivo) y `registrada_en` en la
  sesión local; (e) parte 5d: la página `/e/{código}` corresponde a HU04 (escaneo del QR); y la sección de despliegue
  debe mencionar Caddy con autoridad certificadora local (`tls internal`) en la demostración y la limitación de Android
  descrita en «Limitaciones conocidas» (la demo en Android usa HTTP por el túnel `adb reverse`).
- **Pendiente del Informe 2 (HU14, CU-11 y CP-12):** incorporar la aclaración de que el plazo de
  siete días de RNF09 empieza al recibir la solicitud en el servidor. Registrar el borrado local
  inmediato sin conexión, el reintento central y el resultado de CP-12 cuando se verifique.
- **Pendiente del Informe 2 (HU03, Tabla 39, CP-05).** Gerald debe agregar el paso «Tocar Estaciones»
  después de verificar el plano, para comprobar en la lista las mismas dos estaciones con sello y
  seis pendientes del caso de prueba.
- **Cerrado en la parte 6b (CP-14, decisiones P5/P6 del guía):** las acciones negadas por rol deben quedar auditadas como
  «rechazado». Hasta la 6a, un «Sin permiso» por navegación directa (por ejemplo el editor en `/admin/usuarios/list`,
  captura `etapa-6/16-panel-editor-sin-permiso-usuarios.png`) no dejaba fila en la auditoría y se dejó para decidir.
  Decisión: todo **POST** que cambia algo y se niega por rol o por una regla queda como `rechazado` con el usuario de la
  sesión (también `/admin/usuarios/create`, `/edit` y las acciones de usuarios de la 6a); las **navegaciones GET**
  negadas, como la de la captura 16, **no** se auditan; un POST sin `Origin` válido (403 antes de la vista) o sin sesión
  (sin usuario a quien atribuirlo) tampoco. Pruebas: `api/pruebas/test_panel_rechazos.py` y
  `test_panel_contenido.py`.
- **Lección (consola del contenedor):** si en la terminal del contenedor se corrige con Retroceso una vocal con tilde,
  la consola puede entregar un byte suelto junto con el texto. Ya está corregido en `crear_administrador` (commit
  `97fe214`: valida el correo y la contraseña antes de consultar la base y los vuelve a pedir); conviene borrar la línea
  entera y escribirla de nuevo.
- **Pendientes de la prueba manual de la 6a (2026-11-23):** (a) el panel en Safari del iPad sigue sin probar (ver el
  pendiente de la etapa 6a más arriba); (b) la ficha de la cuenta bloqueada («Bloqueo: Sí», con «Bloqueado hasta») no se
  capturó: la evidencia de CP-13 es la auditoría (capturas 18 y 23).
- **Pendiente (auditoría final, dependencias del servidor):** (a) generar un `api/requirements.lock` con todas las
  dependencias transitivas fijadas (`pip freeze` en la imagen o `pip-compile`) e instalar desde él; hoy
  `requirements.txt` fija las directas y algunas transitivas (anyio, starlette, cffi…), pero no todas (por ejemplo
  `idna`); (b) fijar la imagen base del `Dockerfile` (`python:3.13.18-slim-trixie`) y las de Compose por digest
  (`@sha256:…`), no solo por etiqueta.

- **Hecho (parte 6c, pruebas automáticas; falta la prueba manual del guía con el emulador):** publicar desde el panel
  (HU17, CU-15, CP-14, CP-15, R4, P11, SP2.2) en `api/app/servicio_publicacion.py`. Orden de bloqueos: candado
  consultivo `CLAVE_BLOQUEO_CARGA` (el mismo de la carga por archivo y de `crear_borrador`) → borrador `FOR UPDATE` →
  publicada `FOR NO KEY UPDATE` (no bloquea el registro de sesiones) y `SET LOCAL lock_timeout = '5s'` traducido a 409.
  Verifica rol publicador, P11 (con historial completo), huella de contenido revisada, completitud (`revisar`), R4, paquete
  canónico con `validar_paquete` y tope de 80 MB; retira la anterior, publica con un único `UPDATE`, borra las
  observaciones y audita `retirar` y `publicar`. Toda negativa queda como `rechazado` (el 404 no se audita, decisión C4).
  Migración 0007: tabla `observacion_revision`, acción `devolver` (no cuenta como haber tocado el borrador) y transiciones
  de estado solo borrador→publicada y publicada→retirada. El paquete de la carga por archivo y el del panel pasan por
  `generar_paquete` (JSON canónico de una línea, sin `aviso` ni `estado`): mismo contenido, mismos bytes; v3 y v4 conservan
  sus bytes originales. La app lo acepta (`movil/src/actualizacion/paqueteCanonico.test.ts`). Pruebas clave comprobadas
  fallando sin su corrección: P11, historial incompleto, huella revisada, completitud, bytes idénticos, transiciones y
  borrado de observaciones.
- **Casos verificados en la prueba manual de la 6c (guía, 2026-11-24, capturas `etapa-6/54` a `76`):** migración 0007
  aplicada con respaldo previo (54); la app con la v4 y la sesión S1 con el texto `[PRUEBA v4]` (55, 56, 58); el
  borrador 5 con `[PRUEBA v5]` y su antigüedad (57, 59), que no llega a la app; el editor con «Sin permiso» en
  `/borrador/publicar` (60, CP-14); P11, donde el revisor con roles de editor y publicador ve «No puede publicar este
  borrador» (61); publicación de la versión 5 por un publicador que no tocó el borrador (62, 63), con `retirar` y
  `publicar` en la auditoría (64, CP-15); huella, tamaño y ETag del paquete iguales en el PC, con 304 con
  `If-None-Match` y 200 sin él (65); la app instaló la versión 5 (66); S1 siguió en `[PRUEBA v4]` y la sesión nueva S2
  mostró `[PRUEBA v5]` (67 a 69, RN01); sesiones por versión 3→5, 4→4 y 5→1, y `/versiones/3` y `/versiones/4` con 200
  (70); con el borrador 6, huella vieja rechazada con 409 (71), devolver con observaciones, que el editor ve sin autor
  (72, 74), un cambio en EST-04 (73) y el descarte del borrador (75), todo en la auditoría (76).
- **Pendiente (emulador):** actualizar Expo Go del emulador a la 58.0.6; se pospuso para no alterar la prueba de la 6c.
- **Para la demostración:** la versión publicada de prueba es ahora la 6 (la 5 quedó retirada); es contenido de prueba
  (`[PRUEBA]`) y el contenido real irá en una versión posterior, publicada desde el panel.
- **Decisión (guía, 6c):** las observaciones de revisión se borran al publicar (misma transacción) y al descartar
  (cascada); la ficha del borrador muestra su antigüedad y avisa desde los 60 días; el 404 al publicar no se audita.
- **Limitación conocida (publicación, M5 de la revisión de la 6c):** los guardados toman el borrador con `FOR SHARE` y
  no esperan detrás de un `FOR UPDATE` en cola, así que un flujo continuo de guardados puede demorar una publicación
  hasta el `lock_timeout` de 5 s, que responde 409 auditado como `rechazado` («Hay cambios en curso; intente de
  nuevo»). No hay interbloqueo y es poco probable (un editor guardando sin parar mientras otra persona publica).
- **Verificado (I2 de la revisión de la 6c, Android, guía, 2026-11-25, capturas `etapa-6/77` a `88`):** el editor creó
  la versión 6 con el Tema «[PRUEBA v6] Año nuevo: ñandú, cañón, árbol y lluvia» más el carácter U+1F33F (hoja, de 4
  bytes en UTF-8), escrito en el panel como contenido (81), y el publicador la publicó (83, 84; la versión 5 quedó
  retirada). `/api/v1/version-vigente` pasó de la v5 (10369 bytes, `cb136ba7…`, captura 82) a la v6 (10384 bytes,
  huella `b2aa3454b717fb6c596c58f235e7ec7725ee21124a35a7f98c91939cf2970896`, con el mismo `etag`, captura 85). En el
  emulador con Expo Go 58.0.5 la app instaló la versión 6 («Se instaló la versión 6», 86); la sesión anterior siguió
  en la v5 (87, RN01) y una sesión nueva mostró el texto exacto, con ñ, tildes y el carácter dibujados bien (88). Antes:
  77 a 80 (ajustes, versión 5 instalada, mapa y estación 1 con el texto v5). Así se comprobó en un dispositivo
  Android que la huella se calcula sobre los bytes UTF-8 (`Crypto.digestStringAsync`) y que `respuesta.text()` los
  decodifica bien. La prueba automática de referencia sigue con U+20BB7 (`contenido/referencia/`), sin cambios.
- **Pendiente (I2 en el iPad):** repetir la prueba anterior en el iPad, junto con la prueba HTTPS del iPad (RNF07, CA
  local de Caddy instalada y de confianza): instalar un paquete con tildes, ñ y un carácter de 4 bytes y comprobar que
  la huella y el tamaño instalados coinciden con los de `/api/v1/version-vigente`. Jest no cubre
  `Crypto.digestStringAsync` (`movil/src/actualizacion/expo/dependenciasActualizacionExpo.ts`) ni la decodificación UTF-8
  de `respuesta.text()` en cada sistema.
- **Parte 6f (imágenes de contenido, RNF12, HU05, HU16, HU17):**
  - **Decisiones del guía (30-11-2026):** (1.1) manifiesto `imagenes` en el JSON canónico (`sha256`, `tamano_bytes`, `tipo_mime`) junto con `licencia_imagen`, `origen_imagen` y `texto_alternativo` en `estacion` y `especie`, más `GET /api/v1/imagenes/{sha256}` inmutable y almacenamiento local en archivos con `expo-file-system`; (2.1) tabla `imagen_contenido` (`sha256` PK, `datos` `bytea`, `tipo_mime`, `tamano_bytes` con `CHECK` de `octet_length = tamano_bytes <= 307200` y formato hex del `sha256`); (3.1) `Pillow` fijo en `api/requirements.txt`, `Image.MAX_IMAGE_PIXELS` acotado, validación por decodificación real (nunca extensión ni `Content-Type`), eliminación sistemática de EXIF/XMP/ICC con GPS (RNF09), JPEG con `quality="keep"`, tamaño y SHA-256 sobre bytes saneados, `422` sin recomprimir si supera el tope, y decodificación fuera del bucle de eventos; (4.1) formatos `JPEG`, `WebP` y `PNG`, tope `307200` bytes (300 KiB) y lado mayor `<= 1600` px; (5.1) `origen_imagen` y `texto_alternativo` (`varchar(200)`, obligatorios si hay imagen) en PostgreSQL, SQLite, JSON y panel; (6.2) `ImagenContenido` (`expo-image`) en `VistaEstacion` y `VistaFichaEspecie` (`Hexagono` solo para el ícono de respaldo; miniatura de Colección queda para el bloque de diseño); (7) 2 imágenes sintéticas `[PRUEBA]` generadas por el equipo y regeneración del paquete de referencia en commit propio.
  - **Pendiente del Informe 2 (parte 6f, lo actualiza el usuario):** (a) Tabla 26 y Anexo A (diccionario de datos): agregar tabla `imagen_contenido` (`sha256`, `datos`, `tipo_mime`, `tamano_bytes`, `creada_en`) y columnas `imagen_sha256`, `origen_imagen` y `texto_alternativo` en `estacion` y `especie` (con sus `CHECK` y FK); (b) sección 3.4 / contrato de API: documentar el endpoint público `GET /api/v1/imagenes/{sha256}` (inmutable, `ETag`/`304`, `404` para borradores) y el manifiesto `imagenes` del paquete canónico con tope acumulado de 80 MB (RNF12).
  - **Registro histórico de la revisión independiente.** `15cfb47` y `e1f928e` también se commitearon con pytest en rojo. En ambos árboles el serializador ya emitía `imagenes`, el paquete de referencia aún carecía de esa clave y la prueba exigía igualdad byte por byte. Git permite comprobar la incompatibilidad de esos árboles con la prueba. `96231a8` regeneró el paquete de referencia al cierre del tramo 1 y quedó con `paqueteCanonico.test.ts` en rojo, corregido en el primer commit del tramo 2. Se conserva el historial. Los informes deben pegar la línea final de la corrida **completa** de pytest y, cuando corresponda, el resumen final de Jest completo.
  - **Correcciones aprobadas tras la revisión.** El panel conserva los bytes de imágenes limpias y quita metadatos cuando corresponde, incluida la orientación EXIF, con alfa de PNG de paleta preservado. La carga por archivo rechaza binarios con metadatos. El empaquetado copia las imágenes del manifiesto tras verificar tamaño y SHA-256. El arranque verifica los 80 MiB de JSON compacto UTF-8 más imágenes y completa las imágenes de la v3 empaquetada existente. La actualización exige tamaño y SHA-256 para reutilizar archivos. La purga relee referencias dentro del candado compartido con la instalación y conserva las imágenes de la sesión en curso (RN01). La app cuenta puntos de código Unicode en los campos con tope, igual que PostgreSQL.
  - **Comportamiento esperado (descarga y purga de imágenes):** los archivos confirmados en `documentDirectory/imagenes/` de una versión que finalmente no se instala (por ejemplo, si falla la confirmación de un archivo posterior o la instalación en SQLite no prospera) quedan en disco sin afectar la versión vigente hasta la siguiente purga (`purgarImagenesSinUso`).
  - **Verificación manual en Android (emulador, Expo Go, 2026-12-01, capturas `etapa-6/109-6f-*` a `118b-6f-*`):** demo v3 sin servidor con imagen de estación 16:9 y de especie 1:1 (`109`, `110`); estación y especie sin imagen (`111`, `112`); pie al 200 % (`113`); el panel rechaza 440 KB con motivo (`114`); revisión con vista previa, texto alternativo y peso (`115`); endpoint `GET /api/v1/imagenes/{sha256}` con `200`, `image/jpeg`, caché inmutable (`public, max-age=31536000, immutable`), `ETag = "<sha256>"`, `X-Content-Type-Options: nosniff`, `304` con `If-None-Match` y EXIF/GPS eliminado (`115b`); instalación de la v8 con verificación SHA-256 real de `expo-file-system` (`116`); RN01: la visita iniciada en v3 no muestra la imagen de la v8 (`117a`, `117b`) y la sesión nueva sí, desde archivo local (`118a`, `118b`). Procedimiento en `movil/README.md`.
  - **Limitación observada (prueba manual de la 6f):** en un emulador con una versión del servidor ya instalada (v7), la demo empaquetada v3 no se carga (comportamiento correcto: nunca se baja de versión); la prueba de la demo se hace con los datos de Expo Go borrados. D8 (v3 a v3 con imágenes) queda cubierto solo por Jest.
  - **Observación de rendimiento (parte 6f):** primera apertura de EST-01 en 2779 ms en modo desarrollo tras un bundle de 33 s (siguientes en 1900 y 1586 ms); no es representativo, la medición p95 queda para la 6h.
  - **Observación menor (sin corregir ahora, parte 6f):** el mensaje genérico de campo (`api/app/contenido_campos.py:118`) produce `«Licencia de la imagen» es obligatorio.` (falta de concordancia); se revisará en HU19. **Resuelto en HU19 (11-12-2026).**
  - **Pendientes (parte 6f):** TalkBack y VoiceOver sobre `ImagenContenido`, prueba en iPad y medición p95 en dispositivo.
- **HU19, accesibilidad mínima (11-12-2026).** Se corrigieron el contraste del borde de las opciones, los anuncios
  dobles en Android, el botón hexagonal con dos líneas, el orden de recorte de los avisos del escáner y los mensajes y
  etiquetas de error del panel. **Excepción a RNF06:** los títulos en Oswald crecen hasta 1,5× y las etiquetas de las
  pestañas hasta 1,3×, para no cortar palabras; el texto de lectura no tiene tope. Falta verificar en el teléfono el
  escáner al 200 % con un código no reconocido (podría recortar el estado) y TalkBack.
  [Análisis](../revisiones/analisis-hu19-accesibilidad.md).
- **Parte 6h (T1, 01-12-2026).** El stack `pasaporte-6h` verificó `pasaporte_pruebas` antes de
  migrar, publicó la v3 con contenido sintético y sirvió las dos imágenes del manifiesto por HTTPS
  con la CA local. La guardia rechazó un destino incorrecto y la segunda preparación conservó la misma
  versión vigente. El procedimiento y los informes están en [pruebas de la parte 6h](../pruebas/6h/README.md).
  - `pip-audit` detectó cero avisos en 31 dependencias de ejecución y 39 de desarrollo.
    npm 11.13.0 registró 26 moderadas, 1 alta (`zod`) y 1 crítica (`cross-spawn`) en el árbol completo.
    Con `--omit=dev` registró 21 moderadas y 1 crítica (`cross-spawn`). El guía aceptó el riesgo
    de `zod` en herramientas, pues corregirlo exige cambiar de versión mayor y el mapa Hermes
    confirmó su ausencia del bundle Android. Los avisos moderados quedan registrados sin acción.
  - **Riesgo aceptado de `cross-spawn` (GHSA-ghv9-86vm-4v8m).** Se retiró el override de `7.1.0`
    y el lock volvió a `7.0.6`. Con la versión corregida, el guía comprobó que lanzar Expo Go con
    `a` en la CLI de Expo SDK 58 en Windows daba `Cannot find native module 'ExpoCrypto'`, mientras
    abrir manualmente `exp://127.0.0.1:8081` funcionaba. El paquete pertenece a cadenas de herramientas
    de desarrollo y compilación, incluida `@expo/cli`, y no apareció en las 1.479 fuentes de Android
    inspeccionadas. Reevaluar cuando Expo publique una versión de la CLI compatible.
  - **Aviso alto de `ws` corregido (GHSA-37g9-w4hg-h9qr, 02-12-2026).** Se fijaron los overrides
    `ws@7.x` en `7.5.14` y `ws@8.x` en `8.23.0` (`e3bad9c`), tras verificar en el emulador Android
    que la apertura con `a` y la recarga con `r` en la CLI de Expo funcionan sin errores, junto con
    Prettier, TypeScript, `expo lint` y Jest completo (70/70, 1.143 pruebas). El paquete ya estaba
    ausente de las 1.479 fuentes del export Android. Al repetir las auditorías con npm 11.13.0,
    `ws` desapareció de ambos alcances: quedaron 27 moderadas, 1 alta (`zod`) y 1 crítica
    (`cross-spawn`) en el árbol completo, y 22 moderadas y 1 crítica (`cross-spawn`) con
    `--omit=dev`. [Cadenas y resultados](../pruebas/6h/README.md).
  - Línea base de tipado: mypy 1.20.2 con Python 3.13 registró 27 errores en 7 archivos de los 43
    revisados. Para el hardening posterior a la etapa 6 quedan los diagnósticos, los stubs de
    WTForms y la configuración permanente de mypy.
  - **T2, CP-18 aprobado (01-12-2026).** Cinco sesiones sintéticas enviaron 1.000 eventos lógicos
    en lotes de 200. El corte antes de enviar dejó cero filas y el descarte de la confirmación
    dejó 200 aceptadas. Tras ocho intentos de transporte, PostgreSQL y el cliente coincidieron
    por UUID en 1.000 aceptados, cero rechazados y cero pendientes (KPI-06 = 100 %). Se comprobaron
    cinco visitas, 995 respuestas y cero efectos extra tras repetir un lote confirmado.
    [Evidencia de CP-18](../pruebas/6h/cp18.json).
  - **T3, CP-17 aprobado (02-12-2026, D3).** Corrida única de solo lecturas con Locust `2.43.3` en
    `pasaporte-6h` por HTTPS con CA local (`50` usuarios, rampa `5/s`, `constant_pacing(5)`,
    `--reset-stats`, `600,53 s` efectivos, semilla `20261202`; Docker Desktop con `8` núcleos y
    `11,60 GiB` de RAM). Humo previo `200` en `/salud`, las tres rutas de la mezcla y ambas imágenes
    del manifiesto. Se registraron `6.010` solicitudes efectivas (`6.000` en el corte de
    `cp17_stats.csv`), cadencia de `10,01 solicitudes/s`, cero `5xx`, cero timeouts, cero `404` y
    cero otros errores (`KPI-08 = 0,00 %`, `< 1 %`, aprobado). Latencia `p95` global de `78 ms`
    (`73 ms` en `/version-vigente`, `78 ms` en `/paquete`, `83 ms` en `/imagenes/{sha256}`;
    `KPI-09 <= 2.000 ms`, aprobado). Salvedad: Locust y el servidor corrieron en el mismo equipo,
    sin red real; el resultado mide la capacidad de API, Caddy y PostgreSQL en ese hardware, no la
    latencia percibida en el wifi del centro. Se repite sobre la candidata.
    [Evidencia de CP-17](../pruebas/6h/cp17/resumen.json).
  - La medición de RNF02 queda para T4. La prueba de estrés se reserva para la candidata, sobre la
    que se repetirán las pruebas de aceptación.
  - **T4, diagnóstico previo a la medición.** Expo Go en `--no-dev` guarda el bundle con la clave
    fija `"bundle"` y lo reutiliza aunque se haga `force-stop` o `expo start -c`. Antes de medir se
    borra el almacenamiento de Expo Go en el emulador y se comprueba `Android Bundled` en Metro.
    La muestra tomada durante el diagnóstico (con un proxy temporal) no pertenece a ninguna serie.
    [Procedimiento](../pruebas/6h/README.md).
  - **T4, RNF02 cumplido en el emulador (11-12-2026, D7).** Tres series de 30 con `--no-dev --minify`, automatizadas
    por `adb`. Aceptación: mediana 221,5 ms, p95 280 ms, máximo 457 ms. Arranque en frío: p95 555 ms, máximo 558 ms.
    Reapertura: p95 191 ms, máximo 202 ms. Ninguna muestra sobre 2.000 ms ni descartada (KPI-07 aprobado). Los
    2.779 ms de la 6f eran propios del modo desarrollo. Pendiente: teléfono real e iPad.
    [Resultados](../pruebas/6h/README.md).
- **Pendiente (piloto, migraciones explícitas):** hoy el contenedor `api` ejecuta `alembic upgrade head` al arrancar, así
  que reiniciarlo aplica migraciones sin respaldo previo (ya pasó con la 0006 y pasará con la 0007). Propuesta, sin
  aplicar: una variable `MIGRAR_AL_ARRANCAR` (por omisión `0` en el piloto y `1` en desarrollo) que el comando de
  arranque lea; con `0` la API solo comprueba que `alembic current` sea `head` y se niega a arrancar si no lo es, con un
  mensaje que pide correr `infra
espaldar_bd.ps1` y después `docker compose run --rm api alembic upgrade head`. Así la
  migración es un paso explícito, precedido de respaldo.
- **Decisión (guía, revisión de la 6b): falla cerrado si la auditoría del borrador está incompleta.** La auditoría se
  purga a los 90 días (`api/app/auditoria.py`, `purgar`), así que un borrador más antiguo perdería el rastro de quién lo
  tocó. `usuarios_que_tocaron_borrador` devuelve `TocaronBorrador(usuarios, historial_completo)`; `historial_completo`
  es falso si ya no existe la fila `crear` / `version_recorrido` / `<id_version>` con resultado `exito`, y la 6c niega
  la publicación con `MENSAJE_HISTORIAL_INCOMPLETO` («El borrador tiene más de 90 días y su historial ya no está
  completo. Descártelo y cree uno nuevo.»). **Por qué basta con esa fila:** (1) todo borrador nace con ella
  (`crear_borrador` la escribe en la misma transacción; la carga por archivo no deja borradores, publica al instante);
  (2) es la fila más antigua del borrador, porque todo cambio posterior se audita después; (3) la purga borra por fecha
  (`ocurrido_en < ahora - 90 días`), es decir, en orden cronológico: si la fila `crear` sigue, todas las posteriores
  del mismo borrador también siguen. Un `crear` rechazado (segundo borrador) lleva el mismo `id_entidad` pero no cuenta,
  porque se exige `resultado = 'exito'`. Pruebas: `test_contenido_borrador.py`.
- **Pendiente (piloto, P13):** rol de base de datos de mínimo privilegio para la API. Hoy la API se conecta como
  superusuario de PostgreSQL y por eso podría saltarse los triggers de la migración 0005 (por ejemplo con
  `SET session_replication_role = replica`) o el CHECK de auditoría. En el piloto, un rol sin superusuario, dueño de
  nada, con solo SELECT, INSERT, UPDATE y DELETE sobre las tablas que usa (y las migraciones con otro rol).
- **Pendiente del Informe 2 (parte 6b, lo actualiza el usuario):** Tabla 26 y Anexo A con `especie.codigo` (ESP-NN,
  único por versión), la acción de auditoría `eliminar`, el índice de un solo borrador y los triggers de inmutabilidad;
  CU-14 con la copia del borrador desde la publicada y la regla de un solo borrador.
- **Casos verificados en la prueba manual de la 6b (guía, 2026-11-23 y 2026-11-24, capturas `etapa-6/24` a `53`):**
  cuentas de los cuatro roles (24); versión publicada en solo lectura, con estaciones, desafío, especies e
  insignias (25 a 29); crear el borrador como copia de la publicada, con «Completo» (30); código fijo al editar una
  estación (31); editar el tema (32) y mover la opción correcta del desafío (33, 34); decimal de tres cifras
  rechazado sin redondear, con «No se guardó nada» (35 a 37); quitar una especie de su única estación, con la
  completitud en «Incompleto», y volver a ponerla, otra vez «Completo» (38, 39, 43); edición simultánea rechazada con
  los datos actuales a la vista (40); eliminar una especie en uso, con aviso previo y rechazo al confirmar (41, 42);
  publicador con el borrador en solo lectura y «Sin permiso» al intentar editar (44 a 46); encargado sin la sección
  Contenido (47, 48); descartar el borrador con confirmación (49, 50); y la auditoría con `id_version`, en el panel y
  por SQL (51 a 53). Quedaron sin probar a mano: el panel en Safari del iPad y la publicación (parte 6c).
- **Decisión (auditoría de la 6b): qué no se audita.** Los errores de validación de campo (por ejemplo un decimal de
  tres cifras) no llegan al servicio y no dejan fila; tampoco las navegaciones GET denegadas (el «Sin permiso» al abrir
  una página). Se audita todo POST que llega al servicio y se niega o falla por una regla, como «rechazado».
- **Estado del borrador de la prueba:** el borrador (versión 5, id 3) se descartó al final de la prueba (captura 50);
  la parte 6c creará uno nuevo. El descarte quedó en la auditoría (fila 54, `eliminar`, `version_recorrido`, id 3).
- **Hecho (parte 6b, pruebas automáticas):** migración 0005 (relleno de
  `especie.codigo` desde el paquete, triggers, un borrador, reversa), carga por archivo como borrador y su negativa con
  un borrador (R1), crear, editar y descartar el borrador con huella, validación de campo, completitud equivalente a
  `validar_paquete`, roles y auditoría de rechazos, y no fuga de texto a registros ni auditoría. Cada prueba de
  seguridad clave se comprobó fallando sin su corrección (parche temporal restaurado con `git checkout`).
- **Limitación conocida (revisión de la 6b, no se corrige): reversa de la 0005 con versiones publicadas desde el
  panel.** Al subir a la 0005, el relleno de `especie.codigo` (`_codigos_de_especie` y `_claves_del_paquete` en
  `api/alembic/versions/0005_contenido_en_borrador.py`) empareja las filas de `especie` con las claves del paquete
  **por orden de `id_especie`**, porque la carga por archivo inserta las especies en el orden del paquete. Una versión
  que publique el panel (parte 6c) arma su paquete con `serializar`, que ordena las especies **por código**, y sus
  filas pueden tener otro orden de `id_especie` (copiadas de la publicada y luego agregadas o eliminadas). Si se
  bajara a 0004 y se volviera a subir, la 0005 no podría emparejarlas y se negaría con «el paquete no coincide»: falla
  de forma segura, sin inventar claves ni cambiar nada. No se arregla porque la reversa de la 0005 es solo de
  desarrollo (en la base de desarrollo ya se niega por las filas `eliminar` de la auditoría).
- **Decisión (revisión de la 6b): migración 0006 en vez de editar la 0005.** Los triggers de la 0005 se endurecen
  (un borrador no cambia de `origen` ni de `id_creador`; `SET search_path` en `contenido_versiones`,
  `tg_contenido_solo_en_borrador` y `tg_version_recorrido_inmutable`) con una migración nueva, porque la 0005 ya está
  aplicada en la base de desarrollo y publicada en la rama remota: Alembic no vuelve a correr una revisión aplicada, y
  bajar la 0005 en `pasaporte` se niega a propósito (tiene filas `eliminar` en la auditoría). Editarla habría dejado
  esa base con los triggers viejos sin aviso. Upgrade y downgrade probados en la base de pruebas
  (`test_migracion_0006.py`). **Pendiente del guía:** aplicar la 0006 a `pasaporte` (respaldo antes; la API la aplica
  sola al reiniciar, porque su contenedor corre `alembic upgrade head` al arrancar).
- **Pendiente (respaldo habitual, después del incidente del 23-11-2026):** hoy el respaldo es manual
  (`infra\respaldar_bd.ps1`, antes de cada trabajo con la base de desarrollo). Falta decidir un respaldo programado o
  habitual (por ejemplo una tarea programada de Windows diaria o al cerrar cada sesión de trabajo) y cuántos respaldos
  conservar; los respaldos tienen datos de la base y no salen del PC.
- **Pendiente (piloto, P13, después del incidente del 23-11-2026):** revisar si las pruebas deben conectarse con un rol
  propio sin permisos sobre la base de desarrollo (hoy usan el mismo superusuario que la API, que puede escribir en
  cualquier base del clúster). Las guardias de abajo lo evitan en el código, pero no en PostgreSQL.
- **Hecho (parte 6d, pruebas automáticas y CP-16 manual):** indicadores del encargado (HU18, CU-16,
  KPI-01, KPI-04, KPI-05, CP-16) en `api/app/servicio_indicadores.py` y `api/app/panel/vistas_indicadores.py`, con las
  decisiones del guía del 25/11/2026 y las correcciones de la revisión (I1 a I3, M4 a M8): un solo mes `AAAA-MM` por
  consulta (sin futuros, en hora de Chile), mes de la sesión por `creada_en`, grupo = denominador con
  `UMBRAL_GRUPO = 5`, total de KPI-05 oculto si alguna de sus filas lo está (sin supresión complementaria), filtro que
  solo elige filas ya suprimidas, CSV para Excel en Chile con `celda_segura`, auditoría de `consultar` y `exportar` en la
  misma transacción que la lectura (falla cerrado) y solo el rol encargado. Migración 0009: acción `consultar` e índice
  `ix_sesion_visita_creada_en`. Detalle en `05_api.md`, «Indicadores, parte 6d». La 0009 ya está aplicada en
  `pasaporte` (la aplicó la sesión principal con respaldo previo; comprobado el 25-11-2026 con un SELECT de solo
  lectura: `alembic_version` = 0009 e índice presente).
- **Decisión (fase 2 de la 6d, reemplazada por I1):** la primera versión ocultaba filas visibles de KPI-05 por
  supresión complementaria, con una cota medida en sesiones (dos filas de 4 pueden ser las mismas 4 sesiones). La
  revisión encontró semillas en que igual se despejaba una fila (177, 232, 605 y 774, con el generador de
  `test_indicadores_supresion.py`) y el guía aprobó una regla más simple.
- **Decisión (guía, revisión de la 6d):** (I2) un solo mes por consulta: con rangos, restar dos consultas que se
  solapan revelaba un mes pequeño; los campos `desde` y `hasta` dan 422. (I1) Si al menos una fila de KPI-05 está
  oculta (1 a 4 sesiones), el total de KPI-05 se oculta con la misma etiqueta; sin supresión complementaria de filas;
  KPI-01 y KPI-04 solo con la primaria. (I3) Propiedad con 2000 semillas más las fijadas: con todo lo visible (también
  la cota de KPI-04 sobre los denominadores de KPI-05), ninguna fila oculta se despeja. (M4) Prueba de RN01 en el
  numerador de KPI-04. (M5) Rol quitado entre el permiso de la vista y la transacción: 403 y `rechazado`. (M7) Las
  pruebas HTTP no dependen de la hora real. (M8) Tras un error, el formulario conserva el mes y la estación escritos.
  (M6 y M9) Solo se documentan (ver «Limitaciones conocidas»).
- **Decisión (guía, segunda revisión de 6d):** KPI-04 y KPI-05 muestran «No calculable» cuando ninguna sesión
  del mes tiene la estación en su versión. Para una estación disponible, los denominadores de 0 a 4 se ocultan y
  desde 5 se muestran. KPI-05 conserva «Sin desafío» y su total se oculta si alguna fila está oculta. KPI-01 muestra
  «No calculable» con 0 sesiones y se oculta con 1 a 4 o si alguna fila de KPI-04 está oculta. La regla de
  disponibilidad reemplaza la propuesta de tratar de forma especial los totales de KPI-05 con 1 a 4 sesiones.
  Una celda oculta solo por complemento, cuyo propio grupo es de 5 o más, puede ser deducible siempre que esa
  deducción no determine ninguna celda oculta por grupo pequeño. Se cubren con pruebas los tres casos discutidos
  en la fase 1 y las historias alternativas con dos versiones y el mismo resultado visible, incluido el encabezado.
- **Decisión (guía, revisión independiente de 6d):** una estación que estaba disponible para las sesiones del mes
  se muestra como «Sin desafío» en KPI-05 si ninguna de esas sesiones tenía un desafío en esa estación en su propia
  versión. La versión publicada aporta códigos a la lista y las estaciones sin sesiones se muestran como «No
  calculable». La regresión verifica que un desafío publicado después del mes deje visible el total histórico
  de 5/5 en pantalla y CSV.
- **Criterio de aceptación de privacidad (6d, M6):** con lo visible en una sola pantalla, incluido el encabezado,
  los conteos de visitas, primeras respuestas y aciertos de una fila oculta por grupo pequeño quedan
  indeterminados, incluso si se deduce una celda oculta por complemento. El denominador de disponibilidad de
  KPI-04 puede deducirse porque cuenta cuántas sesiones tenían la estación en su versión y mide composición
  del contenido.
- **CP-16 verificado a mano (25-11-2026, capturas 89a, 89b, 90 y 91 de `docs/capturas/etapa-6/`).** El
  encargado consultó noviembre de 2026 con todas las estaciones. El panel mostró 11 sesiones y el aviso
  «Resultados provisionales». KPI-01 dio 0/11. En KPI-04 se mostraron los ocho valores de EST-01 a EST-08,
  en orden, con numeradores 10, 2, 1, 2, 0, 0, 0 y 0, todos sobre 11. En KPI-05, EST-01 a EST-07 y el total
  quedaron «Oculto (protección de datos)» y EST-08 quedó «Sin desafío».
  - El CSV de la consulta con todas las estaciones abrió en Excel con configuración de Chile. Se verificaron
    las siete columnas, la coma decimal, la fila «Resultados provisionales» y los campos de numerador,
    denominador y porcentaje vacíos en las filas ocultas. Una primera exportación por error con el filtro
    EST-01 sirvió para comprobar que el CSV incluye KPI-01, las filas de KPI-04 y KPI-05 de esa estación y
    el total de KPI-05.
  - En la entidad `indicadores`, la auditoría registró `consultar` (97) y `exportar` (98) para
    `2026-11:EST-01`, y `consultar` (99 y 100) y `exportar` (101) para `2026-11` con todas las estaciones.
    Las cinco acciones fueron del encargado, con resultado `exito`. El registro guardó el periodo y el filtro
    cuando correspondía, con los resultados de los indicadores fuera de la auditoría.
  - Queda pendiente verificar en iPad que el teclado permita escribir el guion en el campo del mes.
- **Pendiente del Informe 2 (parte 6d, lo actualiza el usuario):**
  (a) CU-16 (Tabla 23), paso 3: «3. El sistema muestra los resultados, el número de sesiones incluidas en el cálculo y
  el aviso de que solo se consideran las sesiones cuyo envío fue aceptado y sincronizado; el servidor no conoce las
  sesiones sin consentimiento (RN09).» El paso 1 dice «un periodo»: precisar «un mes calendario (hora de Chile)»;
  con rangos, restar dos consultas que se solapan revelaría un mes con menos de cinco sesiones.
  (b) Sección 4.1, párrafo después de la Tabla 32: «el panel informa esa cobertura» pasa a «el panel informa cuántas
  sesiones incluye cada cálculo y advierte que no se conocen las sesiones sin consentimiento».
  (c) KPI-01 y KPI-04 (Tabla 32): «sesiones iniciadas» pasa a «sesiones registradas en el servidor (con envío
  aceptado)»; KPI-04 por estación: «sesiones cuya versión tiene la estación»; KPI-01: «todas las estaciones de la versión
  de la sesión, la guiada incluida».
  (d) Periodo de un mes por consulta (hora de Chile) y el mes de cada sesión según su registro en el servidor.
  (e) Definición de grupo: sesiones del denominador (sesiones distintas para el total de KPI-05). Usar «No
  calculable» para disponibilidad cero, «Oculto» para denominadores de 0 a 4 en estaciones disponibles y «Sin
  desafío» donde corresponde. Registrar la supresión de KPI-01 por una fila oculta de KPI-04 y del total de KPI-05
  por una fila oculta de KPI-05.
  (f) Tabla A1: entidad `indicadores` y acción `consultar` en `registro_auditoria` (con la `id_entidad` del mes).
  (g) CP-16 (Tabla 39), resultado esperado con las 10 sesiones de la prueba: KPI-01 40,0 % (4 de 10); KPI-04 100 % en
  EST-01 y EST-02, 70 % en EST-03 a EST-05 y 40 % en EST-06 a EST-08; KPI-05 visibles EST-01 (100 %), EST-02 (90 %)
  y EST-03 a EST-05 (100 %); ocultas EST-06 y EST-07 (4 sesiones); EST-08 «Sin desafío»; total de KPI-05 oculto; una
  fila `consultar` y una `exportar` en la auditoría, sin resultados.
  (h) Riesgo residual (ver «Limitaciones conocidas»): el mes en curso consultado día a día, eventos que llegan tarde,
  sesiones borradas (HU14) y los denominadores de KPI-04 por versión (M6).

## Incidente del 23-11-2026: filas borradas en la base de desarrollo

- **Qué se perdió.** En la base de desarrollo `pasaporte`: los 2 usuarios del panel de la prueba manual de la 6a
  (`admin@ejemplo.cl` y `usuario@ejemplo.cl`, correos de prueba, no de personas), sus 2 filas de `usuario_rol` y las
  24 filas de `registro_auditoria`. Las sesiones de visita, los eventos y las versiones 3 y 4 del contenido quedaron
  intactos.
- **Cuándo.** Entre las 10:35:11 UTC y las 13:24:17 UTC del 23-11-2026. Estimación aproximada: entre las 10:45 y las
  11:20 UTC.
- **Cómo se determinó.** En los archivos de datos de PostgreSQL hay una sola transacción (xid 31155) con los `DELETE`
  en el orden `usuario_rol` → `registro_auditoria` → `usuario_admin`, que es exactamente el de
  `vaciar_administracion()` de `api/pruebas/conftest.py`. `alembic_version` nunca retrocedió (ninguna prueba de
  migración corrió contra esa base) y las secuencias de la base de desarrollo quedaron en 2 (`usuario_admin`) y 24
  (`registro_auditoria`): ninguna prueba que cree usuarios o auditoría escribió en ella; solo se borró.
- **Causa probable (NO confirmada).** Una ejecución de pytest o de una sonda que importó las ayudas de las pruebas con
  la configuración apuntando a la base de desarrollo (por ejemplo, con la configuración de la app leída antes de que
  la conftest cambiara `POSTGRES_DB` a `<POSTGRES_DB>_pruebas`). No se pudo identificar el comando: la base no
  registra sentencias (y no se activará `log_statement`, RNF09).
- **Por qué no se restauró.** Reinsertar filas de auditoría reconstruidas a mano comprometería la confiabilidad del
  registro (RN10: la auditoría solo la escribe el sistema en el momento del hecho). Las cuentas de prueba se vuelven a
  crear con `crear_administrador` si hacen falta. La evidencia de la prueba manual de la 6a son las capturas 18 y 23 de
  `docs/capturas/etapa-6/`.
- **Guardias desde entonces.** (1) `api/pruebas/conftest.py` recrea la base de pruebas desde la base de mantenimiento
  `postgres` y, antes de la primera escritura, exige `SELECT current_database()` terminado en `_pruebas` en el motor
  de la app; si no, detiene toda la ejecución (`pytest.exit`, código 13). Cada función de limpieza y cada
  `_config_alembic` de las pruebas de migración repiten la comprobación (`api/pruebas/guardia_base.py`). (2) La app
  (`api/app/bd.py`) y `api/alembic/env.py` se niegan a usar una base sin `_pruebas` bajo pytest (`PYTEST_CURRENT_TEST`
  o `PASAPORTE_PRUEBAS=1`). (3) `api/pruebas/test_guardias_base.py` lo prueba contra bases temporales propias y se
  comprobó que falla sin cada guardia. (4) `infra\respaldar_bd.ps1` respalda la base de desarrollo (`pg_dump -Fc`,
  solo lectura; ver `infra/README.md`, sección 8). Además, reglas de `CLAUDE.md`: ningún agente corre pytest,
  `alembic downgrade`, sondas ni guiones con `DELETE`/`TRUNCATE` sin verificar que la base es la de pruebas; antes de
  trabajar con la base de desarrollo se corre el respaldo; los Postgres temporales se cierran con `docker rm -f -v`.

## Regla de emojis
No se usan emojis en código, pruebas, documentación ni páginas. Los símbolos ★ ✓ ✕ en comentarios y documentación
describen íconos vectoriales de la interfaz (estado nunca solo por color, RNF06) y no son emojis; se mantienen.

## Regla de imágenes
- Para probar en el panel (base de desarrollo) se puede usar cualquier imagen (de internet, generada
  con IA u otras), llenando licencia y origen con texto `[PRUEBA]` (por ejemplo,
  `[PRUEBA] sin licencia, solo desarrollo`).
- Lo que se versiona en el repositorio (`contenido/imagenes/`, empaquetado en la app) solo puede ser
  material propio, generado con IA o de licencia libre, marcado `[PRUEBA]`; nunca imágenes con
  derechos de terceros.
- Los campos de licencia, origen y texto alternativo siguen siendo obligatorios: para el contenido
  real del centro cumplen la atribución y el registro editorial (RN10).

## Limitaciones conocidas

- **HU14 y respaldos:** restaurar una copia central anterior al DELETE devuelve la visita a la base
  activa. Queda pendiente acordar con el centro el procedimiento de restauración y reconciliación
  de borrados.
- **HU14 y entrega tardía (riesgo residual acotado):** el servidor no conserva una constancia que vete
  registros futuros. Antes de entregar `POST /api/v1/sesiones` al transporte, el cliente persiste
  `registro_sesion_despachado` en SQLite; espera sus peticiones en curso (con una espera acotada a
  20 s tras abortar un timeout) antes de enviar `DELETE`; y si hubo posible despacho del registro sin
  confirmación (`registrada_en` nulo, incluidos borrados heredados de la migración 006 con credencial
  en SecureStore), tras el primer `204` programa una reconfirmación (`DELETE` adicional a los 5 min,
  persistida en SQLite y con temporizador independiente que no retrasa nuevas visitas) antes de retirar
  el token. Riesgo residual: si un `POST` ya despachado llegara al servidor después de esa ventana de
  5 min, o si la app no vuelve a abrirse con conexión para ejecutar la reconfirmación, la sesión podría
  volver a crearse en el servidor.
- **HU14 y clave de SecureStore en Android (riesgo aceptado, I3):** la app almacena la credencial de
  sesión en `expo-secure-store` bajo la clave `pasaporte.token.<uuid>` (usando el UUID anónimo de la
  sesión) para poder localizarla y retirarla al completar el borrado. En Android, errores del almacén o
  del sistema operativo podrían mostrar el nombre de esa clave en Logcat si se accede localmente a los
  registros del dispositivo. El UUID es un identificador anónimo sin datos personales (RNF09) y es
  distinto de la credencial secreta (token de 32 bytes), que nunca figura en el nombre de la clave, en
  SQLite, en la interfaz ni en registros de la app. El alcance se acota al acceso local a Logcat; la
  decisión aprobada es aceptar esta limitación sin modificar el código de producción. Mejora futura
  posible: usar un alias aleatorio persistido localmente para la clave en SecureStore en lugar del UUID.
- **HU14 y respuestas 204 frente a 401 (riesgo aceptado, M1):** en `DELETE /api/v1/sesiones/{uuid}` con
  credencial de formato válido, una sesión inexistente responde `204` y una sesión existente con
  credencial incorrecta responde `401`. Para quien conozca previamente un UUID aleatorio concreto, esa
  diferencia puede revelar un bit sobre su existencia en el servidor. Se aprobó conservar el contrato
  actual (detalle en `05_api.md`).
- **HU14 y comprobación indirecta de pantalla activa en Bienvenida (limitación menor aceptada, M1 de I6):**
  la lógica de anuncios accesibles en `movil/src/app/bienvenida.tsx` utiliza el estado de sesión
  (`sesion === null`) como señal de pantalla activa, sin comprobar explícitamente el foco de navegación
  (`useIsFocused()`) ni el estado de primer plano (`AppState`). Fue aceptada como no bloqueante por el
  modelo de navegación vigente (sin sesión activa, Bienvenida es la única pantalla visible). Debe
  considerarse durante el futuro rediseño de Bienvenida, al incorporar nuevas rutas públicas accesibles
  sin sesión y en la validación física de accesibilidad (TalkBack y VoiceOver).
- **Android:** la demostración usa **HTTP por el túnel `adb reverse`** (`EXPO_PUBLIC_URL_API=http://127.0.0.1:8000`).
  Expo Go no sincronizó por HTTPS con la CA local instalada como credencial de usuario (causa no confirmada; ver la
  tabla de casos verificados).
- **HTTPS con CA propia:** queda para el iPad (pendiente de probar, RNF07) y para el piloto con dominio real y
  certificado público.
- **Opción futura, solo si se necesita:** un development build que declare la CA en su configuración de seguridad de red.
- **Panel: bloqueo intencional de cuentas (riesgo aceptado, etapa 6a).** Cinco intentos fallidos bloquean una cuenta
  15 minutos, así que alguien en la LAN que conozca un correo puede bloquearla a propósito. Se acepta: el panel es de
  uso interno, el bloqueo es corto, la sesión ya abierta no se pierde y un administrador puede desbloquearla.
  Desde la corrección de seguridad de la 6a, los fallos de la contraseña actual en «Cambiar mi contraseña» se suman al
  mismo contador (`api/app/intentos.py`). El quinto fallo ahí, además, cierra **todas** las sesiones de esa cuenta;
  ese quinto fallo solo puede hacerse con una sesión abierta de ella, pero los cuatro anteriores pueden venir del
  ingreso, hechos por cualquiera (ver la entrada siguiente). Un bloqueo hecho desde el ingreso por un tercero no
  cierra la sesión abierta del dueño: solo le rechaza el cambio de contraseña (con el mensaje genérico y auditado como
  «bloqueado») hasta que venza o lo desbloquee un administrador. Mientras dure el bloqueo, el dueño tampoco puede volver
  a ingresar si cierra su sesión.
- **Panel: un solo contador para el ingreso y «Cambiar mi contraseña» (riesgo aceptado, etapa 6a).** Como los
  fallos de los dos se suman y solo el quinto hecho en «Cambiar mi contraseña» cierra las sesiones, quedan dos casos:
  - **Evasión del cierre de sesiones.** Quien tiene una sesión abierta de la cuenta sin conocer su contraseña (por
    ejemplo, un navegador que el dueño dejó abierto) puede hacer 4 fallos en «Cambiar mi contraseña» y el quinto en el
    ingreso: la cuenta queda bloqueada 15 minutos, pero la sesión no se cierra. Al vencer el bloqueo el contador
    vuelve a 0 y puede repetirlo: 4 intentos de la contraseña actual cada 15 minutos sin perder la sesión, el mismo
    ritmo que ya permite el ingreso, hasta que la sesión venza (a las 8 horas como máximo). Cada intento queda
    auditado (`cambiar_contrasena` «fallo» y `acceder` «fallo»).
  - **Cierre de sesiones provocado por un tercero.** Un tercero de la LAN que conoce el correo hace 4 fallos en el
    ingreso; si el dueño, con su sesión abierta, se equivoca una vez al teclear la contraseña actual en «Cambiar mi
    contraseña», ese es el quinto fallo: la cuenta queda bloqueada 15 minutos y se cierran todas sus sesiones.
  Se acepta por lo mismo que el bloqueo intencional: no cerrar sesiones por un bloqueo hecho desde el ingreso evita
  que un tercero de la LAN eche al dueño cuando quiera, y llevar contadores separados para el ingreso y el cambio iría
  contra la decisión de un solo contador (cinco intentos en total, vengan de donde vengan). El segundo caso necesita
  además un error del propio dueño, el bloqueo es corto y un administrador puede desbloquear la cuenta.
- **Panel: «Desbloquear» se audita aunque el bloqueo ya hubiera vencido.** La ficha ofrece «Desbloquear» con un
  bloqueo vigente o con intentos fallidos acumulados. Si el plazo ya venció pero el contador sigue en 5 (se limpia en el
  siguiente intento), el botón aparece y la acción queda auditada como `desbloquear` aunque en la práctica la cuenta ya
  no estaba bloqueada. Un POST directo sin bloqueo también se acepta y se audita (deja el contador en 0). Se acepta: no
  da acceso a nada, solo deja una fila de auditoría de más.
- **Panel: varias sesiones por usuario, sin tope.** Cada ingreso correcto crea una sesión nueva en el registro en
  memoria y no se cierra la anterior de otro navegador; no hay un número máximo por usuario. Se acepta para la
  demostración: cada sesión vence a los 30 minutos sin actividad o a las 8 horas, desactivar, restablecer o cambiar la
  contraseña cierra todas las del usuario, y reiniciar la API las cierra todas. Un tope por usuario queda para el piloto.
- **Panel: control de red en la demostración.** Caddy limita `/admin` a IP privadas, pero con Docker Desktop toda
  conexión llega desde la red interna de Docker (IP privada); el control real es el firewall de Windows (443 solo para
  la red Privada y la subred local, `infra/README.md`, sección 5).
- **Panel: sesiones en memoria.** El registro de sesiones vive en el proceso de la API: exige un solo proceso de Uvicorn
  (sin `--workers`) y reiniciar la API cierra todas las sesiones del panel (no se pierde ningún dato).
- **Panel: sin límite de intentos por IP (queda para el piloto).** Argon2id del panel (ingreso, cambio de contraseña,
  crear y restablecer usuarios) corre en un grupo de hilos propio de 4 (`api/app/panel/hilos.py`), así que una ráfaga
  de ingresos ya no ocupa los hilos ni las conexiones de `/api/v1`. Con 60 clientes de ingreso fallido simultáneos (8
  CPU, 2026-11-23), `/api/v1/salud` pasó de una mediana de 5,4 a 6,0 s (p95 de 7,2 a 7,7 s) a una de 16 a 20 ms (p95 de
  75 a 170 ms); el panel sigue atendiendo unos 10 ingresos por segundo y los demás esperan en su cola. Se reproduce con
  `pruebas/test_medicion_argon2.py` (`-e MEDIR_ARGON2=1`, ver su encabezado). Una ráfaga sí hace lento el ingreso al
  panel para todos mientras dure. La cola del limitador de Argon2id del panel (el `CapacityLimiter` de 4) no tiene
  tope: las peticiones que esperan ficha se acumulan en memoria, así que cuanto más larga la ráfaga, más espera cada
  ingreso al panel (y cada cambio, creación o restablecimiento de contraseña) para todos; `/api/v1` no se ve afectado,
  porque no usa ese limitador. Un límite por IP (en Caddy, que necesitaría un módulo que la imagen oficial no trae, o
  en la API) queda para el piloto; en la demostración el panel solo es alcanzable desde la LAN.
- **Panel: contenido en borrador (parte 6b).** (a) `imagen_ruta` y `licencia_imagen` se copian de la publicada pero no
  se editan en el panel (las imágenes llegan con el contenido real). (b) Los códigos de estación, especie e insignia se
  fijan al crearlos; para cambiar uno hay que eliminar y volver a crear. (c) Eliminar una estación no renumera las
  demás: la revisión lo marca y se corrige con la posición de otra estación. (d) La revisión del borrador y la huella
  se recalculan leyendo toda la versión en cada guardado; con 8 estaciones es instantáneo, con contenido mucho mayor
  habría que medir. (e) El número de un borrador descartado se reutiliza en el siguiente; la auditoría usa siempre el
  `id_version`, que no se reutiliza.
- **Indicadores: el mes en curso consultado día a día revela sesiones nuevas (riesgo aceptado, parte 6d).** Restar
  la consulta del mes en curso de ayer a la de hoy da las sesiones que se registraron hoy, aunque sean menos de cinco.
  Se acepta: los datos son anónimos, solo el encargado consulta, cada consulta queda auditada con su mes y la
  pantalla avisa «Resultados provisionales». Consultar solo meses cerrados lo evitaría.
- **Indicadores: rangos de meses que se solapan (ya no existe, I2).** La primera versión de la 6d permitía «desde» y
  «hasta»: un rango menos otro daba un mes que por sí solo podía tener menos de cinco sesiones. Desde la revisión se
  consulta un solo mes por vez y esos campos dan 422.
- **Indicadores: tamaños de grupos por disponibilidad de contenido (riesgo aceptado, M6).** El encabezado y los
  denominadores visibles de KPI-04 pueden revelar el denominador exacto de una fila oculta de KPI-04 cuando
  las versiones difieren en estaciones. Este conteo mide cuántas sesiones tenían la estación en su versión.
  «No calculable» también informa que la estación no estuvo disponible para ninguna sesión del mes. Se acepta esta
  información sobre disponibilidad. KPI-01 se oculta por complemento para proteger los conteos de visitas de
  estaciones con grupos pequeños. Su deducción es aceptable bajo la regla de la segunda revisión de 6d.
- **Indicadores: `celda_segura` (M9).** Cubre la lista de OWASP para la inyección en CSV (celdas que empiezan por `=`,
  `+`, `-`, `@`, tabulación o retorno de carro). Hoy el CSV solo lleva códigos y números validados, así que es una
  defensa de más; si algún día se exporta texto del contenido, habría que revisar la lista.
- **Indicadores: eventos que llegan tarde y sesiones borradas (riesgo aceptado, parte 6d).** El mes de una sesión no
  cambia (`creada_en`), pero sus eventos pueden llegar después y una sesión puede borrarse (HU14, en cascada): el
  resultado de un mes ya consultado puede cambiar, y la diferencia entre dos consultas habla de pocas sesiones. Se
  acepta por lo mismo; la auditoría no guarda resultados, así que no permite comparar consultas pasadas.
- **Indicadores: `creada_en` es el registro, no el inicio de la visita.** Una sesión que se sincroniza por primera vez
  al día siguiente (sin red o con el consentimiento dado después) cuenta en el mes de su registro. En la base de
  desarrollo, 10 de 11 sesiones se registraron en el mismo minuto de su primer evento y una 21 minutos después.

## Casos de prueba verificados en el teléfono
| Caso | Qué se verificó | Dispositivo | Fecha |
|---|---|---|---|
| CP-09 | Avance en cuatro estaciones → cierre forzado → avance recuperado | Android, Expo Go | 2026-11-15 |
| CP-07 (parte) | El primer intento de un desafío no muestra «Práctica»; los siguientes sí | Android, Expo Go | 2026-11-15 |
| HU13 envío | Sesión `ec68c341`: 8 eventos aceptados por el servidor, sin duplicados | Emulador Pixel 4 (Android), Expo Go, servidor en Docker | 2026-11-21 |
| HU13 sin conexión | Con `adb reverse --remove`, 3 eventos quedan pendientes; al reconectar pasan a 11 enviados («Al día») | Emulador Pixel 4 (Android), Expo Go | 2026-11-21 |
| HU13 sin consentimiento | Ninguna sesión llega al servidor; el envío queda desactivado y la app funciona igual | Emulador Pixel 4 (Android), Expo Go | 2026-11-21 |
| HU13 letra máxima | Sección «Envío de datos» con la letra al máximo, sin cortes | Emulador Pixel 4 (Android), Expo Go | 2026-11-21 |
| HU13 distribución de contenido | v4 descargada e instalada con verificación de tamaño y SHA-256 | Emulador Pixel 4 (Android), Expo Go, servidor en Docker | 2026-11-21 |
| RN01 (versiones) | La sesión iniciada en la v3 conserva su contenido tras instalar la v4; una sesión nueva usa la v4 | Emulador Pixel 4 (Android), Expo Go | 2026-11-21 |
| HU13 búsqueda sin conexión | Al buscar contenido nuevo sin conexión, error en texto y la app sigue con su contenido | Emulador Pixel 4 (Android), Expo Go | 2026-11-21 |
| HU04 página `/e` en PC | `https://<IP>/e/EST-03` en Chrome del PC con la CA local instalada: sin advertencia (capturas 13a, 13b, 13c) | Chrome de PC, Windows 11 | 2026-11-22 |
| HU04 página `/e` en Android | `https://<IP>/e/EST-03` en Chrome del emulador con la CA instalada como credencial de usuario: sin advertencia (14a, 14b) | Emulador Pixel 4 (Android), Chrome | 2026-11-22 |
| HU13 HTTPS en Expo Go (Android) | Con `EXPO_PUBLIC_URL_API=https://<IP del PC>` y la CA instalada, la app queda en «Sin conexión, se reintentará»; el backoff llega a 300 s y no se crean sesiones en el servidor (el conteo se mantiene en 8) (15a, 15b, 15c). Causa no confirmada: el logcat completo no muestra error de certificado. Hipótesis consistente: Android 7 o superior no confía en CA de usuario en apps que no lo declaran, y Expo Go es precompilado. | Emulador Pixel 4 (Android), Expo Go | 2026-11-22 |
| HU13 vuelta a HTTP | Con `EXPO_PUBLIC_URL_API=http://127.0.0.1:8000` por `adb reverse` y force-stop de Expo Go, los 2 pendientes se enviaron, Ajustes volvió a «Al día» y las sesiones pasaron de 8 a 9 (15d, 15e) | Emulador Pixel 4 (Android), Expo Go | 2026-11-22 |
| HU15 panel por HTTPS en PC | Primer administrador creado con `python -m app.crear_administrador` (id 1, captura `etapa-6/01-crear-administrador.png`); raíz de Caddy importada en el almacén del usuario de Windows (`04-importar-raiz-windows.png`); `https://<IP>/admin/login` en Chrome (`02-panel-ingreso.png`) muestra «La conexión es segura» (`03-panel-conexion-segura.png`); inicio, usuarios, ficha propia, roles, auditoría inicial y «Cambiar mi contraseña» del administrador (`05` a `10`) | Chrome de PC, Windows 11, servidor en Docker | 2026-11-23 |
| HU15 contraseña temporal | El administrador crea la cuenta 2 (editor) y la temporal se muestra una sola vez (`11-panel-usuario-creado-temporal.png`, `12-panel-usuario-editor-temporal.png`); al ingresar con ella, el panel solo ofrece cambiarla (`13-panel-cambio-obligatorio.png`) y tras el cambio confirma y cierra las demás sesiones (`14-panel-contrasena-cambiada.png`). Auditoría: `crear`, `asignar_rol`, `acceder` y `cambiar_contrasena` «exito» (registros 4 a 7, `18-sql-auditoria-bloqueo-cp13.png`) | Chrome de PC, Windows 11, servidor en Docker | 2026-11-23 |
| HU15 «Sin permiso» del editor | Con la cuenta editor, el inicio muestra «Sus roles: editor» y el menú solo «Inicio» y «Cambiar mi contraseña» (`15-panel-inicio-editor.png`); `/admin/usuarios/list` escrito a mano responde «Sin permiso» (`16-panel-editor-sin-permiso-usuarios.png`). Esta navegación no deja fila en la auditoría (pendiente de la 6c; decidido en la 6b: los GET negados no se auditan, los POST sí) | Chrome de PC, Windows 11, servidor en Docker | 2026-11-23 |
| CP-13 | Evidencia: la auditoría (`18-sql-auditoria-bloqueo-cp13.png` y `23-sql-auditoria-final-6a.png`, horas en UTC). Cinco `acceder` «fallo» de la cuenta 2 (registros 8 a 12, 01:29:04 a 01:30:04) y luego tres intentos «bloqueado» (13 a 15, 01:30:54 a 01:31:33), dentro de los 15 minutos; tres «fallo» con correo inexistente, sin `id_usuario` (16 a 18); al vencer el bloqueo, la cuenta 2 vuelve a ingresar con «exito» (19, 09:52:59). En pantalla, siempre el mensaje genérico (`17-panel-ingreso-fallido.png`). La consulta no muestra `bloqueado_hasta`: que los intentos «bloqueado» no extienden el plazo lo verifican `test_cp13_cinco_fallos_bloquean_y_el_sexto_correcto_se_rechaza` y `test_cp13_por_http` (pytest) | Chrome de PC, Windows 11, servidor en Docker | 2026-11-23 |
| HU15 propio rol (CU-17) | El administrador intenta quitarse el rol de administrador: «No puede quitarse su propio rol de administrador: debe hacerlo otro administrador.» (`19-panel-rechazo-quitar-rol-propio.png`); la auditoría registra `quitar_rol` `1:administrador` «rechazado» dos veces (`22-panel-auditoria-rechazos.png`; registros 22 y 23 en `23-sql-auditoria-final-6a.png`). La captura 19 muestra las casillas desmarcadas tras el rechazo; corregido en `44f2abd` (ahora vuelven los roles reales) | Chrome de PC, Windows 11, servidor en Docker | 2026-11-23 |
| HU15 restablecer contraseña de otro usuario | El administrador restablece la contraseña de la cuenta 2: temporal mostrada una sola vez (`20-panel-contrasena-restablecida.png`, oculta en la captura) y la ficha queda con contraseña temporal, 0 intentos y sin bloqueo (`21-panel-usuario-2-restablecido.png`). Auditoría: `restablecer_contrasena` de la entidad 2, «exito» (`22`; registro 24 en `23`). La ficha 21 aún ofrecía «Desbloquear» sin bloqueo; corregido en `6850b74` | Chrome de PC, Windows 11, servidor en Docker | 2026-11-23 |
| CP-12 | Con conexión: «Cancelar» conserva el avance; «Borrar esta visita» vuelve a Bienvenida con «El servidor confirmó el borrado.» sin identificadores; Atrás no regresa; «Entendido» descarta el aviso; nuevo recorrido normal. Conteos en PostgreSQL (sesiones/eventos/visitas/auditoría): `11/32/16/87` → `12/34/18/87` → `11/32/16/87` (cascada, auditoría sin cambios). Sin conexión (`adb reverse --remove`): borrado local inmediato y «Borrado en el servidor pendiente.» persiste tras cierre forzado; al reconectar con Bienvenida abierta pasa solo a confirmado; conteos `12/33/17/87` → `11/32/16/87`; «Comenzar recorrido» funciona sin pulsar «Entendido». Texto al máximo: resumen simultáneo legible. O1 (aviso del `reset` en `94a` a `94d`) corregido en `b0364f0` y verificado sin aviso en repetición posterior (sin captura). Caddy (`verificar_stack.ps1 -SinLevantar -ProbarCaidaApi`): 95 pasan, 0 fallan; `DELETE /api/v1/sesiones/<uuid>` con API caída → 502 sin UUID ni `"uri"` en el registro. Capturas `etapa-6/92` a `101` | Emulador Pixel 4 (Android), Expo Go, servidor en Docker | 2026-11-29 |
| CP-19 | Migración 0010 aplicada; PIN definido en `/admin/configuracion` (auditoría `cambiar_pin\|configuracion_centro\|1\|exito`, sin PIN, hash ni sal en pantalla); sin `EXPO_PUBLIC_MODO_EQUIPO_CENTRO` no aparece «Equipo del centro» y con `=1` sí; 4 fallos con intentos restantes (4 a 1) y campo vacío; el 5.º bloquea 5 minutos con campo y botón deshabilitados; bloqueo y avance intactos tras cierre forzado; con el reloj atrasado 10 minutos durante el bloqueo, este sigue vigente (reprogramado) y luego vence normalmente. Capturas `etapa-6/102a` a `105c` | Emulador Pixel 4 (Android), Expo Go, servidor en Docker | 2026-11-30 |
| CP-20 | Visitas sin conexión → «Hay 5 registros sin enviar» con «Sincronizar antes de reiniciar»; al reconectar y sincronizar pasa a la confirmación (qué se borra y que el contenido se conserva); tras confirmar, Bienvenida limpia sin aviso de borrado, Atrás no vuelve y el nuevo recorrido tiene 8 estaciones. Conteos en PostgreSQL (sesiones/eventos/visitas/auditoría): `11/32/16/87` → `13/35/18/89` → `15/41/22/89`: lo sincronizado se conserva y el reinicio no envía `DELETE` (auditoría +2 por el ingreso al panel y `cambiar_pin`). Sin consentimiento: «Hay 1 registro local sin enviar… se perderá al reiniciar», sin botón de sincronizar (RN09). Texto al máximo legible en la confirmación. Capturas `etapa-6/102a` y `106a` a `108b` | Emulador Pixel 4 (Android), Expo Go, servidor en Docker | 2026-11-30 |
| Parte 6f (HU05, HU16, HU17, RNF12) | Demo v3 sin servidor (datos de Expo Go borrados): imagen de estación 16:9 y de especie 1:1 (`109`, `110`), estación y especie sin imagen (`111`, `112`), pie al 200 % (`113`). Panel: rechazo de 440 KB con motivo (`114`), revisión con vista previa, texto alternativo y peso (`115`). Endpoint `GET /api/v1/imagenes/{sha256}`: `200`, `image/jpeg`, caché inmutable, `ETag = sha256`, `nosniff`, `304` y EXIF/GPS eliminado (`115b`). App: instalación de la v8 con verificación SHA-256 real de `expo-file-system` (`116`); RN01: la visita iniciada en v3 no muestra la imagen de la v8 (`117a`, `117b`) y la sesión nueva sí, desde archivo local (`118a`, `118b`). Primera apertura de EST-01 en 2779 ms en desarrollo tras bundle de 33 s (siguientes 1900 y 1586 ms; p95 queda para 6h) | Emulador Pixel 4 (Android), Expo Go, servidor en Docker | 2026-12-01 |

**Pendiente de la parte 5b:** revisión con TalkBack (lectura del estado, contadores y «Enviar ahora») y prueba en el
teléfono real (Android e iPad).
