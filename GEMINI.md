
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
