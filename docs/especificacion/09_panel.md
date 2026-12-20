# 09 · Mejoras del panel web (plan por fases y reparto entre agentes)

Decisión de Gerald (20-12-2026): el panel administrativo **sigue siendo web** (SQLAdmin, `api/app/panel/`); no se
integra en la app del visitante. Este documento ordena las mejoras posibles con nuestros datos y reglas, y reparte el
trabajo entre Claude Code, Codex y agy (Gemini) sin que se pisen. Es trabajo posterior a la versión candidata: nada
de esto se une a `etapa-7-entrega` sin pruebas en verde y revisión.

## 1. Reglas que valen para todo el plan

1. **Solo datos reales y agregados.** Nunca cifras de ejemplo en pantalla. Todo número nuevo pasa por la supresión
   de grupos menores de cinco de `api/app/servicio_indicadores.py` (RNF09): de 1 a 4 se muestra «menos de 5». Sin
   texto libre, IP, `uuid_sesion` ni tokens en pantalla, CSV o registros.
2. **Un mes calendario por consulta** (decisión del guía del 25-11-2026, I2): rangos que se solapan permiten restar y
   revelar grupos chicos. No hay rangos libres, días ni semanas sueltas. Sí se permite: comparar con el mes anterior
   y una serie de meses donde cada mes se suprime por separado.
3. **Primero el dato, después la pantalla.** Cada indicador nuevo nace como función del servicio con pruebas pytest
   (consulta agregada en SQL, REPEATABLE READ y `statement_timeout`, como los actuales); la vista solo la muestra.
4. **RN01:** cada sesión se mide contra su propia versión del recorrido.
5. **Lo que toca app y servidor va con el contrato primero** (`05_api.md` y `openapi.json`), luego el cliente.
6. **El panel no se traduce** (regla de `CLAUDE.md`: el panel publica en español) y no muestra textos con «prueba».
7. Gráficos **SVG dibujados en el servidor**, sin bibliotecas ni CDN externas (funcionan sin internet y no abren
   la política de seguridad de contenido).

## 2. Lo que ya existe (no se rehace)

- **Indicadores** (HU18): mes calendario con filtro por estación; KPI-01 (recorrido completo), KPI-04 (visitas por
  estación) y KPI-05 (acierto en primer intento); embudo «sesiones con al menos k estaciones»; insignias obtenidas;
  CSV para Excel de Chile con `celda_segura`.
- **Contenido** (versiones, revisión, publicación, imágenes, PDF de QR), **Usuarios**, **Roles**, **Auditoría**,
  **Configuración** y **Cambiar mi contraseña**.

## 3. Fases

| Fase | Qué entrega | Fuente de datos | Toca la app |
|---|---|---|---|
| 0 | Este documento, carpetas aparte (worktrees) y reglas en `AGENTS.md` y `GEMINI.md` | — | No |
| 1 | **Vista general** como primera pantalla: sesiones del mes, pasaportes completados y tasa, sellos, desafíos respondidos, acierto en primer intento, especies descubiertas (por estaciones visitadas, RN06), insignias otorgadas, avatares creados y con respaldo; avisos de operación (eventos rechazados del mes, versión en borrador sin publicar) | `sesion_visita`, `visita_estacion`, `respuesta_desafio`, `insignia_obtenida`, `estacion_especie`, `avatar`, `evento_sincronizacion`, `version_recorrido` | No |
| 2 | **Comparación con el mes anterior** (diferencia en puntos) y **serie de los últimos 12 meses** por indicador, cada mes suprimido por separado | las mismas | No |
| 3 | **Recorrido**: tiempo promedio entre la primera y la última visita de cada sesión (hora del teléfono, mismo reloj); estaciones más y menos visitadas; actividad por hora del día en hora de Chile (franja suprimida si tiene menos de 5); embudo como gráfico; insignias más y menos obtenidas | `visita_estacion.ocurrido_en`, `insignia_obtenida` | No |
| 4 | **Operación**: eventos recibidos, aceptados y rechazados por motivo; sesiones con consentimiento; sesiones por versión del recorrido; avatares creados y respaldados | `evento_sincronizacion`, `sesion_visita`, `avatar` | No |
| 5 | **Datos nuevos anónimos** (cada uno con migración, contrato y cliente): idioma de la sesión (`es`/`en`); evento de **ronda superada** con plumas y de **Gran Travesía** (hoy no llegan al servidor); contador diario de consultas al asistente (sin texto); contador de recuperaciones de avatar y de teléfonos desplazados (409); historial de disponibilidad del servidor (chequeo periódico de `/api/v1/salud`) | tablas o columnas nuevas | Sí (idioma, rondas) |
| 6 | **Reportes y acabado**: CSV por sección; panel cómodo en tablet y teléfono; contraste ≥ 4,5:1 y botones ≥ 44 px; Informe 2 (HU18 ampliada) y documentación | — | No |

## 4. Fuera de alcance (con su razón)

- Visitantes recurrentes, cohortes y «usuarios registrados» como personas: exige identificar (RNF09, RN11). Los
  avatares se cuentan, no se tratan como cuentas.
- Mapas de calor de interacciones: es seguimiento del visitante.
- Tipo o modelo de dispositivo: dato innecesario (solo existe `plataforma` para registrar la sesión).
- Ciencia ciudadana con foto o ubicación: RNF09.
- Visitantes físicos del centro: el sistema solo ve a quien usa la app; el panel lo aclara junto a cada total.
- Comunicaciones y avisos push: la app es sin conexión y sin notificaciones remotas.
- Rangos libres de fechas, días o semanas sueltas: regla 2.

## 5. Reparto de trabajo

| Responsable | Qué hace | Archivos que puede tocar |
|---|---|---|
| **Claude Code** con `especialista-api` | Funciones de indicadores y su supresión, migraciones, contrato de la fase 5, pruebas de servicio | `api/app/servicio_*.py`, `api/app/modelos.py`, `api/app/esquemas.py`, `api/app/rutas.py`, `api/alembic/`, `api/openapi.json`, `docs/especificacion/05_api.md`, este documento |
| **Claude Code** con `especialista-datos` | Fase 5 en la app (idioma, eventos de ronda y Gran Travesía) | `movil/` |
| **Codex** | Vistas y plantillas que muestran lo que ya calcula el servicio; sus pruebas pytest; CSV por sección (fase 6) | `api/app/panel/vistas*.py`, `api/app/panel/tablero.py`, `api/app/panel/plantillas/`, `api/pruebas/test_panel_*.py` |
| **agy (Gemini)** | Estilos, panel en pantallas chicas, componentes de gráficos SVG, textos y accesibilidad | `api/app/panel/estaticos/`, macros de gráficos en `api/app/panel/plantillas/panel/_grafico_*.html`, textos de plantillas que Codex ya cerró |
| **Claude Code** (sesión principal) | Revisa cada rama, la une, actualiza «Estado actual» y hace los commits finales | todo, al unir |

**Orden:** fase 0 (Claude) → en cada fase 1 a 4: Claude entrega la función del servicio y Codex su pantalla; agy
trabaja en paralelo en estilos y gráficos → fase 5 solo Claude (app y servidor) → fase 6 repartida (agy estilos y
accesibilidad, Codex CSV, Claude informes).

**Si a Codex le falta un dato**, no lo calcula en la vista: lo pide y Claude agrega la función. Las plantillas son
de Codex hasta que cierra la pantalla; después agy retoca sus estilos.

## 6. Cómo trabaja cada agente (carpetas aparte)

- Cada agente tiene su **worktree** de Git y su rama, creados desde `etapa-7-entrega`:
  - Codex: `C:\proyecto_titulo_codex`, rama `panel-codex`.
  - agy: `C:\proyecto_titulo_agy`, rama `panel-agy`.
  Nunca trabajan en `C:\proyecto_titulo` (allí trabaja Claude Code) ni hacen `git push`; comitean en su rama
  siguiendo las reglas de `CLAUDE.md` (prefijo, archivos por nombre, `format:check`, sin atribución de IA).
- **No usan el Docker que está corriendo** ni reinician `api`, `bd` o `caddy`.
- **Pruebas** (desde `C:\proyecto_titulo`, montando su carpeta sobre el código del contenedor de un solo uso):
  ```powershell
  docker compose -f infra/docker-compose.yml run --rm -v C:/proyecto_titulo_codex/api:/srv/api api pytest pruebas/test_panel_indicadores.py
  ```
  La conftest recrea `<POSTGRES_DB>_pruebas` al empezar: **un solo pytest a la vez entre todos los agentes**. Antes
  de correrlo, avisar a Gerald; si otro agente está corriendo pytest, esperar.
- **No hay vista previa en paralelo:** el panel solo acepta HTTPS por Caddy (origen y cookie `Secure`) y el
  contenedor `api` aplica `alembic upgrade head` a la base de desarrollo al arrancar, así que levantar otro contenedor
  con el código de una rama podría migrar la base real. Los cambios visuales se ven cuando Claude une la rama en
  `C:\proyecto_titulo` (con respaldo previo de la base); mientras tanto, agy verifica con las pruebas pytest del panel
  y revisando el HTML que generan.
- Al terminar, cada agente agrega su línea en «Estado actual» de `06_flujo_trabajo.md` **en su rama**, y avisa a
  Gerald. Claude revisa (pruebas, `ruff`, `mypy`, reglas) y une.
