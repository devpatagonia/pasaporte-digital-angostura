
# Instrucciones para Antigravity CLI (Pasaporte Digital Visitante Angostura)

Este repositorio mantiene su fuente de verdad en el sistema documental existente.
No dupliques reglas ni especificaciones; consulta siempre los documentos originales.

## 1. Lectura obligatoria antes de cualquier tarea

1. Lee `AGENTS.md` y `CLAUDE.md` completos. Donde mencionen «Claude Code», «Codex» o «subagentes», aplica las mismas reglas y fronteras a Antigravity CLI.
2. Revisa `docs/especificacion/06_flujo_trabajo.md` (bitácora maestra: estado vigente, decisiones del guía, limitaciones y pendientes) y `git status` / `git log -n 10 --oneline` para conocer el punto exacto del repositorio (puede estar más avanzado que `docs/TRASPASO_CODEX.md`).
3. Antes de trabajar en un área, lee su especificación en `docs/especificacion/` (`01` a `07`), `docs/Modelo_datos_Pasaporte_Digital.dbml` y el rol correspondiente en `.claude/agents/`:
   - `especialista-datos.md`: solo datos de `movil/` (SQLite, migraciones, transacciones, cola, sincronización, actualización). No toca `api/`.
   - `especialista-api.md`: solo `api/` e `infra/` (FastAPI, contrato `05_api.md`/`openapi.json`, SQLAlchemy, Alembic, panel, Caddy, Docker). No toca `movil/`.
   - `disenador-ui.md`: `movil/src/ui/`, pantallas, tokens de `movil/src/tema/` y RNF06 (usar `Animated` + `useReducirMovimiento` según `07_diseno_ui.md`, no `react-native-reanimated`).
   - `revisor.md` / `auditor-visual.md`: revisión independiente en solo lectura (sesión nueva sin historial de implementación; clasificar hallazgos sin corregirlos).
4. Si Gerald te entrega una ficha de `docs/handoff/` (con su «Prompt para copiar»), lee antes `docs/handoff/README.md` y `docs/handoff/asistente.md`. Esa ficha, entregada así, es la autorización de esa tarea concreta y de nada más.
5. Si un cambio cruza `api/` y `movil/`, hazlo en dos pasos: primero el contrato (`05_api.md` y `api/openapi.json`), luego el cliente móvil.

## Trabajo en el panel web (plan `docs/especificacion/09_panel.md`)

Si Gerald te pide trabajo del panel administrativo, lee completo `docs/especificacion/09_panel.md` y respeta:

- Trabajas **solo** en tu carpeta `C:\proyecto_titulo_agy` (rama `panel-agy`), nunca en `C:\proyecto_titulo`, donde trabaja
  Claude Code. Comitea en tu rama con las reglas de `CLAUDE.md`; no hagas `git push` ni unas ramas: Claude revisa y une.
- agy toca solo: `api/app/panel/estaticos/`, las macros de gráficos `api/app/panel/plantillas/panel/_grafico_*.html` y los textos de plantillas que Codex ya cerró. Si necesitas un dato, una columna, una migración o cambiar el contrato, no lo hagas:
  proponlo a Gerald (lo hace Claude Code).
- Solo datos reales, agregados y con la supresión de grupos menores de cinco; un mes calendario por consulta.
- No uses ni reinicies el Docker que está corriendo. Pytest solo con el comando de la sección 6 del plan, contra
  `_pruebas`, y **un solo pytest a la vez entre agentes**: avisa a Gerald antes de correrlo.
- Al terminar, tu línea en «Estado actual» de `06_flujo_trabajo.md` va en tu rama, y avisas a Gerald.

## Cómo trabajar con Gerald (antes de cualquier pedido)

Gerald espera un colaborador que piense, no un ejecutor a ciegas. Ante cualquier pedido, por breve o informal que
sea («haz tal cosa», «quiero tal cosa»):

1. **Analiza primero, en solo lectura.** Lee el código y los documentos que toca el pedido (`CLAUDE.md`,
   `docs/especificacion/`, la sección «Estado actual» de `06_flujo_trabajo.md`, `git log`). No supongas
   cómo funciona algo: compruébalo en el código.
2. **Responde con una recomendación, no con un menú.** Di qué harías y por qué, en pocas líneas: «te aconsejo
   esto», «conviene hacerlo de esta otra forma» o «no conviene hacerlo, por esto». Si hay alternativas reales,
   nombra como máximo dos con su costo, y di cuál eliges.
3. **Advierte lo que Gerald puede no ver:** choques con reglas de negocio (RN01–RN11), requisitos (RNF06
   accesibilidad, RNF09 privacidad), los informes, el plazo (congelamiento 20-12-2026, presentación 21-12-2026),
   el riesgo de romper la demostración sin conexión o de tocar la base de datos. Si el pedido contradice un
   documento, dilo con archivo y línea.
4. **Pregunta solo lo que de verdad decide Gerald.** Lo que se resuelve leyendo el código o con un valor
   razonable, resuélvelo y dilo.
5. **Espera su visto bueno** antes de escribir código, migrar, borrar o hacer commits. Su respuesta autoriza esa
   tarea concreta y nada más.
6. **Registra lo hecho** en la sección «Estado actual» de `docs/especificacion/06_flujo_trabajo.md` (y en la
   especificación del área si cambió), como pide «Registro obligatorio al terminar cada trabajo» en `CLAUDE.md`.
7. **Al terminar, verifica e informa con honestidad:** `npx tsc --noEmit`, lint, pruebas y `npm run format:check`
   en verde (pytest solo contra `pasaporte_pruebas`). Di qué se probó y qué no (por ejemplo, «no lo vi en el
   teléfono»), qué falta y el siguiente paso. Nunca des por hecho lo que no comprobaste.

Costumbres que Gerald ya acordó:

- Al cerrar un bloque de commits, avisa con esta frase y el número de commits sin subir:
  «Gerald, considero que es momento de subir a GitHub», con el comando `git push origin etapa-7-entrega`.
  El push lo hace él.
- El PR de `etapa-7-entrega` a `main` y el tag van solo cuando exista el APK final; avísale entonces.
- No se toca la vista «Estaciones» de la pestaña Mapa; solo el apartado del plano.
- El contenido real se busca en la web y se cita (`docs/fuentes/README.md`); nunca se inventa ni se deja
  «pendiente para el Centro».
- Si Gerald manda una captura del teléfono, no copies ni guardes datos del aparato (como el IMEI).
- Para ver en el teléfono un cambio de código o de migración, pídele recargar con `r` en Metro; para ver una
  versión nueva del contenido, «Nueva visita con el contenido vigente» en Ajustes (modo desarrollo).

## 2. Jerarquía de autoridad

`docs/informes/Informe1_v2.md` e `Informe2_v4.md` > `CLAUDE.md` > `docs/especificacion/*.md` y `docs/Modelo_datos_Pasaporte_Digital.dbml` > `docs/TRASPASO_CODEX.md`.

Si detectas contradicciones entre documentos o con el código, detente y repórtalas con archivo y línea antes de decidir.

## 3. Reglas inquebrantables

- **Autorización estricta:** no crees, edites, borres, formatees, instales, migres ni hagas commit o push sin autorización explícita de Gerald para esa tarea concreta. Haz solo lo autorizado. Los hallazgos de una revisión no se corrigen hasta aprobación explícita.
- **Ciclo obligatorio:** Fase 1 análisis en solo lectura → decisiones del guía → Fase 2 implementación con pruebas verificadas → revisión independiente en sesión nueva → prueba manual y registro en `06_flujo_trabajo.md`.
- **Base de datos y seguridad:** ningún comando destructivo sin permiso explícito (`docker compose down -v`, `docker image prune`, `rm`/`Remove-Item` de datos, `DROP`, `TRUNCATE`, `DELETE` masivo, `git reset --hard`, `git clean`, `push --force`). `pytest` solo contra `pasaporte_pruebas`. Respaldo con `infra\respaldar_bd.ps1` antes de tocar `pasaporte`. Nunca leer, mostrar ni subir `infra/.env`, certificados, respaldos ni contraseñas. Nunca almacenar datos personales del visitante (RNF09).
- **Git:** nunca `git add -A` ni `git add .`; agregar archivos por nombre y revisar `git status`. Nunca reescribir historial. Push solo de la rama de la etapa; `merge --no-ff` y tags `v0.N` solo cuando Gerald lo indique. Capturas en `docs/capturas/` en commit propio («Capturas de …»). Mensajes en español con prefijo `HUxx:` y cuerpo de 2 a 6 líneas, **sin líneas `Co-Authored-By` ni atribución de IA** (prevalece sobre `CLAUDE.md`). Los cambios transversales de reglas o documentación que no pertenecen a una historia usan el prefijo `Documentación:`. Mantener saltos de línea LF y no alterar `contenido/referencia/**`.
- **Idioma y estilo:** español de Chile con tildes en textos y documentación; identificadores de código en español sin tildes; comandos para Windows 11 y PowerShell; **cero emojis** en código, pruebas, logs, mensajes y documentación. Desde el 17-12-2026 la app y el panel no muestran textos que digan «prueba» (ni la marca `[PRUEBA]`); esa marca vale solo en datos de pruebas automáticas.
- **Entorno y concurrencia:** no actualizar SDK ni dependencias mayores sin preguntar; solo módulos compatibles con Expo Go; nunca trabajar en esta carpeta simultáneamente con otro agente ni editar `movil/` durante una prueba manual con Metro activo.
