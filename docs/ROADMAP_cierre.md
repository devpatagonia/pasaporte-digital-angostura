# Roadmap de cierre · Pasaporte Digital Angostura

Objetivo: app terminada, APK instalable y presentación final el **21/12/2026**.
Punto de partida: 8/12/2026, rama `etapa-6-administracion`, 16 commits locales sin push (parte 6h: T1, T2 y T3
aprobados; T4 a medias).

Cómo usar este archivo con Claude Code: al abrir cada sesión, escribe
`Lee CLAUDE.md y docs/ROADMAP_cierre.md. Estamos en la fase N, paso X.` y pega el prompt del paso.
Marca cada casilla al terminar. Si algo de aquí contradice CLAUDE.md o los informes, Claude debe avisar antes de seguir.

---

## Reglas que siguen vigentes

- Ciclo por parte: análisis (si la parte es nueva) -> decisiones del guía -> implementación -> revisión independiente
  (subagente `revisor` en sesión nueva) -> prueba manual con capturas -> registro en `06_flujo_trabajo.md` -> push.
- El **push lo haces tú**, nunca el agente. Merge a `main` y tags solo cuando tú lo indiques.
- Commits pequeños en español, prefijo `HUxx:` o `Documentación:`, cuerpo de 2 a 6 líneas, **sin `Co-Authored-By`**.
  Claude Code agrega esa línea por defecto: desactiva la atribución en su configuración antes de empezar (en
  `.claude/settings.json`, la opción de atribución de commits de tu versión de Claude Code) y revisa el primer commit.
- Nunca `git add -A` ni `git add .`; `npm run format:check` antes de cada commit; suites completas antes del último
  commit de cada paso (pegar la línea final de pytest y de Jest en el informe).
- Nada de borrados sin autorización; `respaldar_bd.ps1` antes de tocar la base de desarrollo; pytest solo contra
  `pasaporte_pruebas` del stack de desarrollo, con el stack `pasaporte-6h` detenido.
- Sin emojis en el código. Solo módulos compatibles con Expo Go. No actualizar el SDK ni dependencias mayores.
- Las capturas van en commit propio («Capturas de …»).
- Delegación (CLAUDE.md): `especialista-api` (api/, infra/), `especialista-datos` (datos de movil/),
  `disenador-ui` (pantallas y componentes), `revisor` y `auditor-visual` (cierre).

## Calendario

| Fecha | Fase |
|---|---|
| 8–9 dic | Fase 0 (cerrar 6h) y Fase 1 (contenido real) en paralelo |
| 9–10 dic | Fase 2 (HU19 accesibilidad mínima) |
| 10–12 dic | Fase 3 (Bienvenida y lista compacta del mapa) |
| 12–13 dic | Fase 4 (revisión de la etapa 6, versión 0.6.0, merge y tag) |
| 13–20 dic | Fase 4b (mejoras para la presentación, en paralelo con las fases 5 y 6) |
| 14–15 dic | Fase 5 (APK y pruebas en teléfono real) |
| 16–19 dic | Fase 6 (demo, QR impresos, video de respaldo, diapositivas, informe) |
| 20 dic | Congelamiento de código (decisión del equipo, 12/12): APK final v1.0.0 y ensayo |
| 21 dic | Presentación |

## Fuera de alcance (trabajo futuro, documentado)

Cuenta con código de recuperación, banco de varias preguntas por estación, imágenes animadas por estación, vista
previa de estación sin contar visita, pruebas en iPad, stress test, SUS con 8 personas, CI en GitHub Actions.

---

## Fase 0 · Cerrar la parte 6h (8–9 dic)

- [x] **0.1 Ordenar la T4.** Prompt:
  ```
  Retomamos la T4 de la parte 6h (ver docs/pruebas/6h/README.md, decisión D7). Antes de medir:
  1. docs/pruebas/6h/rnf02/aceptacion.csv tiene una fila (EST-05, 761 ms) capturada durante el diagnóstico de la
     caché de Expo Go por un proxy temporal; no pertenece a la serie. Muévelo (no lo borres) a
     docs/revisiones/rnf02_diagnostico_aceptacion.csv.
  2. Actualiza la guía de T4 en docs/pruebas/6h/README.md: Expo Go en --no-dev guarda el bundle con clave fija
     "bundle" y lo reutiliza aunque se haga force-stop o expo start -c; antes de medir se borra el almacenamiento de
     Expo Go en el emulador y se comprueba "Android Bundled" en Metro; Metro se inicia una sola vez con
     EXPO_PUBLIC_MEDIR_RNF02=1 y sin EXPO_PUBLIC_SERIE_RNF02. Registra la causa en 06_flujo_trabajo.md.
  3. Commit "Documentación: documentar la caché de Expo Go para medir RNF02". Sin push. Detente.
  ```
- [x] **0.2 Correr las series (tú, en el emulador, unos 60 min).**
  1. Metro: `cd C:\proyecto_titulo\movil`, `Remove-Item Env:EXPO_PUBLIC_SERIE_RNF02 -ErrorAction SilentlyContinue`,
     `$env:EXPO_PUBLIC_MEDIR_RNF02 = "1"`, `npx expo start --go --localhost --no-dev --minify -c`.
  2. `adb reverse tcp:8081 tcp:8081` y `adb reverse --remove tcp:8000` (sin servidor).
  3. Emulador: Ajustes de Android -> Apps -> Expo Go -> Almacenamiento -> Borrar almacenamiento. Abrir
     `exp://127.0.0.1:8081` y confirmar `Android Bundled` en Metro.
  4. Serie de aceptación: `powershell -ExecutionPolicy Bypass -File infra\pruebas\medir_rnf02.ps1 -Serie aceptacion -Modo Captura`.
     Estaciones 1 a 8 por Escanear -> Ingresar código; tras cada 8, Ajustes -> Borrar mis datos -> Comenzar
     recorrido; hasta 30. Comprobar que aparece `[1/30]` en la primera.
  5. Serie `arranque_frio`: antes de cada apertura `adb shell am force-stop host.exp.exponent`, reabrir la URL,
     estación no visitada.
  6. Serie `reapertura`: 8 estaciones ya visitadas, `-Modo Auto` (si falla, `-Modo Captura -Continuar`).
- [x] **0.3 Registrar y cerrar.** Prompt:
  ```
  Las tres series de RNF02 están en docs/pruebas/6h/rnf02/. Calcula y registra en docs/pruebas/6h/README.md y
  06_flujo_trabajo.md: p95 (rango más próximo), mediana, máximo y cantidad sobre 2000 ms por serie; veredicto de
  KPI-07 con la serie de aceptación (emulador, Expo Go --no-dev; dispositivo físico pendiente para la Fase 5);
  explicación de los 2779 ms de la 6f con las series de diagnóstico. Commit "Documentación: registrar la medición de
  RNF02 en el emulador". Muestra git log --oneline -5 y git status -sb. Sin push. Detente.
  ```
- [x] **0.4 Push (tú).** `git push origin etapa-6-administracion` y `git status -sb` sin "ahead".

Terminado cuando: 6h registrada con CP-17, CP-18, auditorías, mypy y RNF02, y publicada.

## Fase 1 · Contenido real de las 8 estaciones (8–9 dic, en paralelo con la Fase 0)

Decisiones (marca una; recomendación en negrita):
- Marcado del contenido: **[ ] a) textos limpios + aviso único en la app «Contenido basado en fuentes públicas,
  pendiente de validación del Centro» y ajuste de la regla de CLAUDE.md para este archivo** · [ ] b) «[PRUEBA]» en
  todos los textos.
- Imágenes: **[ ] estaciones generadas con IA por ti + especies con fotos de licencia libre (Wikimedia Commons,
  iNaturalist CC) con atribución** · [ ] solo IA · [ ] sin imágenes nuevas.
- Se mantiene 1 desafío por estación (7 en total; EST-08 sin desafío). Sin cambios de modelo.

- [x] **1.1 Generar y validar el JSON.** Prompt (ajusta según las decisiones):
  ```
  Genera contenido/contenido_real.json a partir de docs/fuentes/contenido_recorrido_borrador.md, con el formato
  exacto de docs/especificacion/03_contenido.md: 8 estaciones (7 autoguiadas con 1 desafío de 3-4 opciones, una
  correcta, y 2 especies; EST-08 guiada sin desafío ni especies), 14 especies y las 4 insignias.
  Decisión de marcado: <a o b>. No inventes datos: todo dato debe venir del borrador o de sus fuentes citadas; lo que
  falte se deja marcado y listado. Desafíos con distractores creíbles y retroalimentación que enseñe algo.
  Valídalo con los validadores existentes (api: cargar_contenido en modo validación o su prueba; app: validarContenido)
  sin cargarlo aún en ninguna base. Entrégame la lista de datos faltantes o dudosos y detente.
  ```
- [x] **1.2 Revisar tú el contenido** (textos, preguntas, respuestas correctas). Corregir lo necesario.
- [ ] **1.3 Imágenes.** Las de IA las generas tú y las dejas en `contenido/imagenes/` (JPEG/WebP/PNG, <= 300 KB,
  lado mayor <= 1600 px, sin metadatos). Las de especies con licencia libre: que el agente proponga la lista con
  URL, autor y licencia; tú las descargas. Prompt de integración:
  ```
  Integra las imágenes de contenido/imagenes/ en contenido_real.json (manifiesto con sha256, tamano_bytes,
  tipo_mime; licencia_imagen, origen_imagen, texto_alternativo en cada estación/especie). Verifica que no traen
  metadatos y cumplen RNF12. Registra cada fuente y licencia en docs/fuentes/README.md.
  ```
- [x] **1.4 Usarlo en la app y en el servidor.** Prompt:
  ```
  Haz que la app empaquete contenido_real.json en lugar de contenido_prueba.json (copiar-contenido.mjs) con un
  número de versión mayor que cualquier versión de prueba, sin romper las pruebas que usan contenido_prueba.json
  (que se conserva para Jest y pytest). Si la decisión fue (a), agrega el aviso único (Ajustes > Acerca de o
  Bienvenida) y ajusta la regla de CLAUDE.md. Carga contenido_real.json en el stack de desarrollo con
  cargar_contenido (respaldar_bd.ps1 antes) y publícalo desde el panel como nueva versión. Commits HU05/Documentación.
  Suites completas en verde. Sin push. Detente.
  ```
- [x] **1.5 Prueba manual** en el emulador: las 8 estaciones, un desafío bien y mal (CP-07), colección. Capturas.

## Fase 2 · HU19 accesibilidad mínima (9–10 dic)

- [x] **2.1 Análisis corto.** Prompt:
  ```
  Parte HU19 (accesibilidad), alcance mínimo para el 21/12. Revisa contra RNF06 y la lista de accesibilidad de
  docs/especificacion/07_diseno_ui.md todas las pantallas de movil/src/app/ y los componentes de src/ui/:
  contraste >= 4,5:1 con los tokens de src/tema/, texto al 200 % sin cortes, táctiles >= 44x44,
  accessibilityLabel/Role en controles e imágenes, estado nunca solo por color. Incluye el panel: el mensaje genérico
  "«X» es obligatorio" de api/app/contenido_campos.py:118 sin concordancia de género. Entrégame la lista de
  problemas por pantalla, con severidad y costo, y detente. No corrijas aún.
  ```
- [x] **2.2 Decidir** qué se corrige (todo lo grave; lo menor solo si es barato).
- [x] **2.3 Corregir** (delegar en `disenador-ui` lo visual y en `especialista-api` el panel). Commits HU19.
- [ ] **2.4 Prueba manual**: fuente al máximo en 3 pantallas clave y TalkBack en el flujo Bienvenida -> estación ->
  desafío. Capturas.

## Fase 3 · Diseño imprescindible (10–12 dic)

- [x] **3.1 Bienvenida nueva** con el logo autorizado del Centro y los recursos de
  `docs/capturas/recursos-bienvenida/` y la propuesta `docs/capturas/propuesta-bienvenida.png`. Prompt:
  ```
  Delega en disenador-ui el rediseño de la Bienvenida según docs/capturas/propuesta-bienvenida.png y los recursos de
  docs/capturas/recursos-bienvenida/, con el logo autorizado (docs/fuentes/marca/) y las reglas de 04_marca.md y
  07_diseno_ui.md (nunca texto blanco sobre verde, naranja, celeste, lima o amarillo; colores solo de src/tema/).
  Respeta reducir movimiento y RNF06. Antes de codificar, muéstrame el plan de componentes y qué recursos usará
  (tamaño de cada imagen <= 300 KB). Detente tras el plan.
  ```
- [x] **3.2 Lista compacta del mapa (HU03)** según `docs/capturas/propuesta-mapa.png` y la observación O2
  (O2 resultó ser de CP-12, el aviso de borrados de la Bienvenida: corregida en `HU14: aviso de borrados redactado
  por cantidad`).
- [x] **3.3 Prueba manual** y capturas de ambas pantallas (incluida fuente al máximo). Automatizada con
  `infra/pruebas/capturar_pantallas.ps1`; capturas en `docs/capturas/etapa-6/paso-3.3/` (sin iPad ni horizontal).
- [ ] **3.4** Las capturas de propuesta y recursos que se usaron: commit propio («Capturas de …») si deben quedar.

- [x] **3.5 Temas de las estaciones (contenido v101).** Especies reubicadas por tema, estación 8 marcada como
  guiada en la estación y el mapa, y textos de EST-03 a EST-06 completados con fuentes web citadas.
- [x] **3.6 Quiz de práctica (HU08, ampliación pedida por el equipo).** Modo aparte desde el Pasaporte: el visitante
  elige todo el recorrido o una estación, dificultad (Fácil, Medio, Difícil) y 5, 10, 15 o 20 preguntas al azar.
  Banco de 120 preguntas con fuente en `contenido/banco_preguntas.csv`, cargado con `npm run banco:cargar`. No da
  sellos ni insignias, no se sincroniza y funciona sin conexión. Recorrido completo probado en el emulador (10
  preguntas, Todo el recorrido, Fácil); capturas con letra normal en `docs/capturas/etapa-6/paso-3.6/`.

- [x] **3.7 Fotos de las especies (contenido v102).** Las 14 especies tienen foto de Wikimedia Commons con
  autor y licencia en la ficha; créditos en `docs/fuentes/README.md`.

## Fase 4 · Cierre de la etapa 6 (12–13 dic)

- [x] **4.1 Revisión independiente** en sesión nueva con el subagente `revisor` sobre todo el rango de la etapa 6
  (desde el inicio de `etapa-6-administracion`), contra CLAUDE.md, RN, RNF y los CP. Informe en
  `docs/revisiones/revision_etapa6.md`.
- [x] **4.2 Auditoría visual** con `auditor-visual` sobre las capturas de `docs/capturas/etapa-6/`.
- [x] **4.3 Corregir** solo hallazgos importantes. Lo menor queda registrado como trabajo futuro.
  Revisión: I1 (PRG-118) corregido. Auditoría: I1, I3 e I4 corregidos, I2 eran capturas viejas; I5 resuelto con
  capturas nuevas (incluidos la Bienvenida al 200 % y el aviso de borrado). Estado en `docs/revisiones/auditoria_visual_etapa6.md`.
- [x] **4.4 Versión 0.6.0** en `movil/app.json` y `package.json`. Commit `Documentación: versión 0.6.0`.
- [x] **4.5 (tú)** push; luego, cuando lo decidas: `git switch main`, `git merge --no-ff etapa-6-administracion`,
  `git tag v0.6`, `git push origin main --tags`.

## Fase 4b · Mejoras para la presentación (13–20 dic)

Decisión del equipo (12/12): dejar la app y el panel lo más profesionales posible. Cada mejora entra en commits
propios, con pruebas en verde y verificada en el emulador; si no queda bien a tiempo, no entra. Nada contradice los
informes (el panel sigue siendo web, HU15); en el informe final se presentan como mejoras.

App del visitante (Expo Go, sin datos personales):
- [x] **M1 Fotos en todo.** Miniatura con foto en la Colección y foto con licencia libre en cada estación.
- [x] **M2 Diploma final.** Al completar el recorrido, diploma con sellos e insignias que se comparte como imagen.
- [x] **M3 Animaciones y vibración.** Celebración al ganar insignias, vibración suave, transiciones pulidas; respeta
  reducir movimiento.

Panel de administración (web):

Implementación de P1 a P4 en `etapa-7-entrega`. Se verificaron ingreso, inicio, indicadores y roles a 360 px
en Chrome de escritorio y del emulador Android con datos simulados. La suite de integración pasó.
En Android se registró una visita a EST-01 con la v103, consentimiento y envío aceptado. El cálculo
del tablero la incluye y oculta los resultados del mes por tener menos de cinco sesiones. Se llegó al
PIN de «Acceso del personal». Falta verificar el tablero y descargar el PDF en el navegador con sesión.

- [x] **P1 Tablero con gráficos** (HU18): visitas por estación, embudo del recorrido, aciertos por desafío,
  insignias. Sin CDN: todo se sirve desde el servidor (la demo va sin internet).
- [x] **P2 Imagen profesional:** tema con colores y logo de Colbún, login cuidado, textos claros.
- [x] **P3 QR imprimibles:** PDF A4 con los QR de las 8 estaciones. Verificado el 17/12: `pytest
  pruebas/test_panel_qr.py` (6 pruebas, descarga con sesión) y los 8 QR de la versión 103 leídos con un lector
  independiente (zxing-cpp). No se probó el clic de descarga en el navegador del emulador.
- [x] **P4 Panel en el celular:** panel cómodo en el navegador del teléfono y botón «Acceso del personal» en la app,
  tras el PIN existente (HU20), que lo abre en el navegador. Sin credenciales en la app.

Al 12/12, Jest aprobó 1.338 pruebas y pytest aprobó 1.213 en `pasaporte_pruebas`, incluidas las dos
mediciones opcionales. También pasaron Ruff y mypy. Capturas en `docs/capturas/etapa-7/fase-4b/`.

Defectos visuales, revisados el 17/12 en el emulador (capturas en `docs/capturas/etapa-7/defectos/`):
- [x] confeti descentrado: corregido; pasa las pruebas, falta verlo en pantalla (la captura no alcanza la ráfaga);
- [x] insignia de EST-03 bajo el pie al 200 %: corregido;
- [x] vista previa del diploma al 200 %: la imagen ya no cambia con la letra; Android recorta la miniatura de una
  imagen alta con cualquier tamaño;
- [x] contenido bajo la barra de estado al 200 %: no es de la app (el reloj de Android se corta igual en el escritorio);
- [x] foco de teclado tras Enter: solo con tecla física; con «Ir» del teclado en pantalla no ocurre. Sin cambios.

## Fase 5 · APK y prueba en teléfono real (14–15 dic)

Decisión de servidor en la demo (Android bloquea `http://` en builds de producción):
[ ] a) demo solo sin conexión · **[x] b) servidor Docker en el notebook** · [ ] c) API con HTTPS real en la nube.
Decisión del equipo (12/12): APK definitivo en el teléfono, conectado al servidor del notebook por la **zona con
cobertura inalámbrica móvil de Windows** (IP fija `192.168.137.1`, sin depender del Wi-Fi del lugar ni de internet),
por **HTTPS con Caddy**: el APK confía en la autoridad local de Caddy mediante su configuración de red de Android.
Plan B: HTTP al puerto 8000 solo en el APK de la demo. Si la red falla, la app sigue entera sin conexión.

- [ ] **5.1 Análisis y configuración.** Prompt:
  ```
  Prepara la generación de un APK instalable de la app (rama nueva desde main, p. ej. etapa-7-entrega). Analiza y
  propón, sin ejecutar builds aún: android.package, versionCode y version 1.0.0 en app.json; ícono adaptativo y
  splash con la marca autorizada; permiso de cámara con texto en español; eas.json con un perfil que genere APK
  (buildType apk); variables EXPO_PUBLIC_* para producción según la decisión de servidor <a/b/c> (con a, sin
  EXPO_PUBLIC_URL_API; la app debe funcionar entera sin red). Compara EAS Build en la nube (cuenta Expo gratuita)
  con la compilación local en Windows (prebuild + Gradle, requiere JDK y Android SDK; la carpeta android/ no se
  versiona) y recomienda una. Verifica que ningún módulo requiera algo fuera de Expo Go. Entrégame el plan y detente.
  ```
- [ ] **5.2 Generar el APK** según la opción elegida. Guardarlo fuera del repositorio (no se versiona).
- [ ] **5.3 Instalar en tu teléfono Android** y correr CP-01 a CP-09 en modo avión (CP-04 con cámara denegada; CP-02
  con un QR real generado por `movil/scripts/generar-qr.mjs`). 30 aperturas para RNF02 en el teléfono si alcanza el
  tiempo. Capturas.
- [ ] **5.4 Registro** en `06_flujo_trabajo.md` y tag `v1.0.0` cuando tú lo indiques.

## Fase 6 · Preparación de la entrega (16–19 dic)

- [ ] Imprimir los 8 QR de las estaciones (de `generar-qr.mjs`) para la demo en vivo.
- [ ] Guion de demo de 5–7 minutos: Bienvenida y aviso de datos -> escanear EST-01 -> estación con imagen ->
  desafío (mal y luego bien) -> colección -> pasaporte e insignia -> modo avión -> cierre forzado y recuperación
  (CP-09) -> panel web (publicación de una versión, indicadores) si hay servidor.
- [ ] **Video de respaldo** de la demo completa grabado desde el teléfono, por si algo falla en vivo.
- [ ] Diapositivas: problema, solución, arquitectura (local-first, sincronización idempotente), decisiones clave,
  evidencia de pruebas (CP-17, CP-18, RNF02, auditorías), limitaciones y trabajo futuro.
- [ ] Informe: actualizar lo pendiente que lista `06_flujo_trabajo.md` (Informe 2: Tabla 24, Tabla 26 y Anexo A,
  Tabla B1, Tabla A1, sección 3.4) y anexar la evidencia de `docs/pruebas/6h/`.
- [ ] APK final en un lugar accesible (Drive o pendrive) y en el teléfono de la demo.

## Fase 7 · Ensayo y holgura (20 dic)

- [ ] Ensayo completo con cronómetro, dos veces, en el teléfono de la demo y en modo avión.
- [ ] Batería, brillo, notificaciones silenciadas, datos de la app limpios antes de presentar.
- [ ] Holgura para lo que falle en los ensayos. No se agregan funciones nuevas desde el 20/12 (congelamiento).
