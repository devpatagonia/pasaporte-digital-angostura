# Inventario de desarrollo y resultados (para el informe final)

Generado el 21/12/2026 desde el repositorio, rama `etapa-7-entrega`: historial de git, etiquetas y bitácora
(`docs/especificacion/06_flujo_trabajo.md`). Complementa `docs/inventario_diagramas.md`. Todo dato sale del repositorio.
Lo que solo sabe el equipo queda marcado al final como «lo completa el equipo».

## 1. Desarrollo por etapas (fechas reales)

- **Totales:** 625 commits entre el 31/10/2026 y el 21/12/2026, repartidos en 26 días con commits.
- **Autoría:** todos quedaron a nombre de la misma cuenta de git, así que el historial no sirve para separar el aporte
  de cada integrante.

| Etapa | Etiqueta | Fecha de cierre | Historias | Qué quedó construido |
|---|---|---|---|---|
| 0 | v0.0 | 31/10/2026 | — | Proyecto Expo SDK 58 en `movil/`, estructura por capas, tema con la paleta de Colbún, ESLint, Prettier y Jest |
| 1 | v0.1 | 02/11/2026 | HU01, HU02, HU11 | Sesión anónima, contenido local cargado en SQLite, aviso de datos y avance persistente |
| 2 | v0.2 | 09/11/2026 | HU03, HU04, HU05 | Mapa, lector QR con ingreso manual y pantalla de estación |
| 3 y 4 | v0.4 | 17/11/2026 | HU06 a HU11 | Pasaporte con sellos y porcentaje, colección y fichas de especies, desafíos (primer intento) e insignias |
| 5 | v0.5 | 22/11/2026 | HU12, HU13 | Consentimiento, API FastAPI con PostgreSQL, sincronización idempotente, distribución de versiones con SHA-256 y Caddy con HTTPS |
| 6 | v0.6 | 12/12/2026 | HU14 a HU20 | Panel SQLAdmin (usuarios y roles, edición, publicación con revisión, indicadores y CSV, auditoría), borrado de datos, accesibilidad y reinicio con PIN |
| 7 (entrega) | sin etiqueta | en curso al 21/12/2026 | HU21 y mejoras | Contenido real con fuentes citadas, asistente con IA y modo voz, avatar con respaldo, quiz por rondas, guías de estación, guía de aves y de servicios, diploma, español e inglés, y fotos de portada |

**Actividad por historia** (primer y último commit; número de commits con ese prefijo):

| Historia | Primer commit | Último commit | Commits |
|---|---|---|---|
| HU01 Sesión anónima | 31/10 | 11/12 | 12 |
| HU02 Contenido local | 31/10 | 11/12 | 9 |
| HU03 Mapa | 05/11 | 17/12 | 18 |
| HU04 Lector QR | 06/11 | 22/11 | 15 |
| HU05 Estación | 06/11 | 21/12 | 32 |
| HU06 Colección | 15/11 | 12/12 | 11 |
| HU07 Fichas de especies | 15/11 | 21/12 | 11 |
| HU08 Desafíos | 15/11 | 19/12 | 22 |
| HU09 Pasaporte | 06/11 | 21/12 | 11 |
| HU10 Insignias | 15/11 | 19/12 | 18 |
| HU11 Avance persistente | 17/11 | 17/12 | 4 |
| HU12 Consentimiento | 02/11 | 12/12 | 3 |
| HU13 Sincronización | 17/11 | 01/12 | 51 |
| HU14 Borrado de datos | 27/11 | 11/12 | 15 |
| HU15 Usuarios del panel | 22/11 | 17/12 | 37 |
| HU16 Edición de contenido | 23/11 | 01/12 | 42 |
| HU17 Publicación | 24/11 | 25/11 | 22 |
| HU18 Indicadores | 25/11 | 20/12 | 40 |
| HU19 Accesibilidad | 11/12 | 12/12 | 3 |
| HU20 Reinicio con PIN | 29/11 | 12/12 | 14 |
| HU21 Avatar | 20/12 | 20/12 | 9 |
| Asistente con IA y voz | 18/12 | 21/12 | 45 |

Desde el 13/12 hubo 174 commits. Los temas: asistente (44), documentación (56), indicadores (13), estación y guías (12),
avatar (9), desafíos con rondas (9) e insignias (6).

## 2. Decisiones técnicas que cambiaron respecto del Informe 2

**Funciones y reglas**
- **RN03 (decisión del 19/12/2026):** una estación con desafío queda completada al **superar una ronda** del quiz (sin
  quedarse sin gotas). El desafío oficial sigue siendo la pregunta 1 y solo el primer intento cuenta (RN05).
- **Insignias:** a los cuatro tipos de regla del informe se suman `rondas_superadas`, `plumas_obtenidas`, `vuelo_perfecto`,
  `racha_maxima` y `gran_travesia`. El contenido real (versión 106) trae 18 insignias.
- **Asistente con IA y modo voz:** usa Gemini (chat, búsqueda web, transcripción y voz) con OpenRouter de respaldo. Lo
  llama solo el servidor y funciona solo con internet. El resto de la app sigue funcionando sin conexión.
- **Avatar (HU21):** cuenta opcional sin datos personales, con código de recuperación y respaldo en el servidor.
- **Idiomas:** español de Chile e inglés, sin conexión.
- **Contenido real:** sale de fuentes web citadas (`docs/fuentes/README.md`) y la app muestra un aviso de que está
  pendiente de validación del Centro. Los créditos de las imágenes están en el repositorio y no se muestran en pantalla
  (decisión del 21/12/2026).

**Datos e infraestructura**
- **Base local:** se agregan `ronda_quiz`, `pregunta_fallada`, `gran_travesia`, `avatar_local`, `borrado_pendiente`,
  `aviso_borrado`, `configuracion_local` y `registro_sesion_despachado`.
- **Base central:** se agregan `avatar`, `imagen_contenido`, `observacion_revision`, `configuracion_centro`,
  `usuario_rol` y `registro_auditoria`.
- **Panel:** cuatro roles (administrador, editor, publicador y encargado). El publicador revisa y devuelve el borrador
  con observaciones o lo publica. La base impide que publique quien editó el borrador (separación de funciones).
- **Sin cambios respecto del informe:** el stack (Expo SDK 58, React Native 0.88, FastAPI, PostgreSQL 18, Caddy y Docker
  Compose), la arquitectura por capas, el funcionamiento sin conexión, la regla de oro de persistencia y la
  sincronización idempotente.

## 3. Resultados

### Historias de usuario

- **Implementadas:** HU01 a HU20 y la HU21 (avatar), que es nueva.
- **Pendiente:** la revisión de accesibilidad con TalkBack en teléfono real. HU19 se verificó en el emulador y con
  pruebas automáticas.

### Pruebas automáticas

- **App:** 130 conjuntos y 1.835 pruebas Jest aprobadas, con TypeScript estricto, ESLint y Prettier sin errores
  (21/12/2026).
- **Cobertura del dominio:** no se midió el 21/12/2026. La medición se detuvo porque el equipo se quedó sin memoria. La
  meta del informe es al menos 60 %. Para medirla, con el equipo liberado, desde `movil/`:
  `npx jest --coverage --collectCoverageFrom='src/dominio/**/*.ts'`.
- **Servidor:** 841 funciones de prueba pytest en 83 archivos de `api/pruebas/`, que corren contra PostgreSQL real en una
  base `_pruebas`. Hoy no se ejecutaron: las reglas del proyecto lo restringen y la base de desarrollo está en uso.

### Casos de prueba con evidencia en `docs/pruebas/6h/` y `docs/capturas/`

**Casos de la app y del servidor**

| Caso | Resultado |
|---|---|
| CP-07 (parte) y CP-09 | Aprobados en Android con Expo Go (15/11/2026). Tras un cierre forzado se recupera el 100 % del avance |
| HU13 | Envío sin duplicados, envío sin conexión y reconexión, sin consentimiento, distribución de versión con SHA-256 y RN01. Aprobados en el emulador (21/11/2026) |
| CP-12 | Borrado confirmado por el servidor. Aprobado |
| CP-13 | Bloqueo tras cinco intentos fallidos. Aprobado, con evidencia en la auditoría |
| CP-19 y CP-20 | PIN incorrecto y reinicio con PIN válido. Aprobados |

**CP-18 (lote con reintentos, RNF04): aprobado el 01/12/2026**
- Se enviaron 1.000 eventos en lotes de 200, con cortes de conexión.
- Al final quedaron 1.000 aceptados, 0 rechazados y 0 duplicados (KPI-06 = 100 %).

**CP-17 (carga, RNF03): aprobado el 02/12/2026**
- Locust con 50 usuarios durante 10 minutos: 6.010 solicitudes, 0 % de errores (KPI-08) y p95 global de 78 ms
  (KPI-09 ≤ 2 s).
- Salvedad: Locust y el servidor corrieron en el mismo equipo, así que no mide el Wi-Fi del centro.

**RNF02 (estación abierta en ≤ 2 s): cumplido en el emulador el 11/12/2026**
- Mediana de 221,5 ms y p95 de 280 ms, con un máximo de 457 ms.
- Falta medirlo en teléfono real.

**Auditorías y tipado**
- `npm audit` y `pip-audit` registrados (`docs/pruebas/6h/README.md`).
- La línea base de mypy quedó registrada.

## 4. Lo completa el equipo (no está en el repositorio)

- Cómo salió la presentación a Colbún del 28/11/2026. El repositorio solo tiene la preparación
  (`docs/TRASPASO_CODEX.md`, sección 13).
- Las correcciones que pidió la comisión en la predefensa.
- El aporte de cada integrante.
- La plantilla oficial de portada de INACAP.
- Las capturas de la app final: se pueden tomar del teléfono. Hay capturas por etapa en `docs/capturas/`.
