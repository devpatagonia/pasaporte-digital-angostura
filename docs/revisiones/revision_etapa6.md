# Revisión independiente · Cierre de la etapa 6 (paso 4.1 del roadmap de cierre)

- **Alcance revisado:** `0994bb2..HEAD` en `etapa-6-administracion` (226 commits, HEAD `b44bc01`): HU15–HU18 (panel
  SQLAdmin), HU14 (borrado), HU19 (accesibilidad), HU20 (reinicio con PIN), contenido real v101, marca de la estación
  guiada (HU05), Bienvenida y lista compacta del mapa (HU01, HU03) y quiz de práctica (HU08 ampliado: `b338239`,
  `3273a48`, `b44bc01`).
- **Rol:** revisor independiente en solo lectura. No participé en la implementación y no apliqué correcciones.
- **Fecha:** 2026-12-12.
- **Referencias:** `CLAUDE.md`, `docs/ROADMAP_cierre.md`, `docs/especificacion/01`, `03`, `06` y `07`, Informe 1 v2
  (HU08 y Anexo A), revisiones previas de la etapa (`revision-hu14-final.md`, `revision_6f.md`,
  `revision-6g-hu20.md`).

**Veredicto:** apto con una corrección. Hay un hallazgo importante, que es de contenido y no de código. El código, las
reglas de negocio y los casos CP-01 a CP-09 cumplen en las pruebas automáticas. Quedan pendientes las pruebas en
teléfono real (Fase 5) y la auditoría visual de las capturas del quiz (paso 4.2).

---

## Resumen

- El **quiz de práctica** cumple lo pedido. No escribe en SQLite y no genera eventos, sellos ni insignias. No toca
  `repoDesafios` (RN03 y RN05 del desafío de estación siguen igual) y funciona sin conexión: el banco va empaquetado
  y las estaciones se leen de la versión de la sesión, solo con `SELECT`. Lo verifican el código y una prueba que
  cuenta las filas de `respuesta_desafio`, `evento` y `visita_estacion` antes y después de jugar.
- El **contenido real** v101 y el **banco de 120 preguntas** citan su fuente y no llevan `[PRUEBA]` ni datos
  personales. Las copias de `movil/assets/contenido/` son idénticas byte a byte, y el CSV coincide pregunta por
  pregunta con el JSON. Una pregunta (PRG-118) reproduce una cifra de la fuente que es **físicamente imposible**
  (hallazgo I1).
- El **panel** usa Argon2id, una cookie `__Host-` firmada, sesiones en el servidor, matriz de roles y auditoría en la
  misma transacción (RN10). El filtro por red privada de Caddy ya está documentado como no efectivo con Docker
  Desktop; ahí el control es el firewall de Windows. **HU14** y **HU20** mantienen corregidos los hallazgos I1 e I2 de
  la revisión 6g.
- **Verificaciones:** `tsc`, lint, Prettier, ruff y pytest en verde. Jest queda en verde sin cobertura; con
  cobertura, una prueba superó su tiempo límite (M1).

---

## Resultado de las verificaciones (ejecutadas en esta revisión)

| Verificación | Dónde | Resultado |
|---|---|---|
| `npx tsc --noEmit` | `movil/` | Sin errores (código de salida 0) |
| `npm run lint` (`expo lint`) | `movil/` | Sin errores ni advertencias (código de salida 0) |
| `npm run format:check` | `movil/` (raíz del proyecto Prettier) | «All matched files use Prettier code style!» (código de salida 0) |
| `npx jest` | `movil/` | **Test Suites: 80 passed, 80 total · Tests: 1245 passed, 1245 total** (80,9 s) |
| `npx jest --coverage` | `movil/` | Test Suites: 1 failed, 79 passed · Tests: 1 failed, 1244 passed (198,7 s): excede los 30 s en `src/pruebas/pasaporte.test.tsx:124` (ver M1). Sola, la suite pasa con 28 de 28. Cobertura total: 95,1 % de sentencias y 93 % de ramas; `dominio/quiz.ts`: 94,04 % (meta ≥ 60 % en dominio) |
| `ruff check --no-cache .` y `ruff format --check --no-cache .` | `api/`, dentro del contenedor `pasaporte-api-1` en ejecución (`docker exec`, sin crear ni recrear contenedores) | «All checks passed!» · «126 files already formatted» |
| `mypy` | `api/` | **No ejecutado:** no está instalado en la imagen de la API ni en el equipo (la línea base de 27 errores figura como trabajo futuro en el roadmap) |
| `pytest` | `api/`, `docker exec pasaporte-api-1 python -m pytest -q -p no:cacheprovider` | **1184 passed, 2 skipped in 561.63s (0:09:21)**. Las 2 omitidas son mediciones lentas que se activan a propósito: `MEDIR_INDICADORES=1` y `MEDIR_ARGON2=1` |

**Base de pytest verificada antes de correrlo:** en el contenedor, `POSTGRES_DB=pasaporte`. `api/pruebas/conftest.py:22-25`
fuerza `POSTGRES_DB=pasaporte_pruebas`, y `api/pruebas/guardia_base.py` detiene toda la ejecución (código 13) si
`SELECT current_database()` no termina en `_pruebas`. El stack `pasaporte-6h` está detenido (exited hace 9 días). No
se detuvo, recreó ni modificó ningún contenedor, y la base `pasaporte` no se tocó.

---

## Hallazgos

### Importantes (bloquean el cierre)

#### I1 · La pregunta PRG-118 del banco afirma una generación físicamente imposible (61.713.000 MWh en 10 años)

- **Ubicación:** `contenido/banco_preguntas.csv:119`; `contenido/banco_preguntas.json:2585` y `:2597` (y la copia
  idéntica en `movil/assets/contenido/banco_preguntas.json`); `docs/fuentes/contenido_recorrido_borrador.md:52`.
- **Evidencia:** la respuesta correcta es «Más de 61 millones de MWh» y la retroalimentación dice «Entre 2014 y 2024
  generó 61.713.000 MWh de energía renovable». La cifra coincide con el comunicado de Colbún citado
  (`cp-10-anos-central-angostura.pdf`, descargado y leído en esta revisión: «generación de energía renovable por
  61.713.000 MWh»), pero la fuente se equivoca. Con la capacidad instalada que informa el mismo documento (323,8 MW), el
  máximo teórico funcionando a plena carga los 10 años es 323,8 MW × 87.600 h ≈ **28,4 millones de MWh**, menos de la
  mitad de lo que dice la pregunta. El mismo párrafo del comunicado tiene otra incoherencia evidente: el equivalente a
  «más de 13.600.000 millones de personas».
- **Por qué importa:** el banco va sin `[PRUEBA]` y se muestra como contenido real, con fuente, a visitantes y a la
  comisión. Citar la fuente no corrige un dato imposible, y una persona del Centro o de la comisión lo puede detectar
  en la demostración.
- **Corrección propuesta:** reemplazar PRG-118 por otra pregunta difícil de EST-08 con un dato verificable. Por
  ejemplo, «¿Cuántas viviendas abastece su capacidad?» → «Unas 278 mil», del mismo comunicado. No basta con borrarla:
  `bancoPreguntas.test.ts:31` exige al menos 5 preguntas por estación y dificultad, y EST-08 difícil tiene exactamente
  5. Después se regenera con `npm run banco:cargar` y se corrige la nota del borrador
  (`contenido_recorrido_borrador.md:52`) para advertir que esa cifra del comunicado no es confiable.

### Menores (quedan como trabajo futuro)

#### M1 · Jest con cobertura: una prueba del Pasaporte excede su tiempo límite

- **Ubicación:** `movil/src/pruebas/pasaporte.test.tsx:124` y `movil/package.json:71` (`testTimeout: 30000`).
- **Evidencia:** `npx jest --coverage` dio 1 falla («Exceeded timeout of 30000 ms») en «la tarjeta “Pon a prueba lo que
  aprendiste” abre el quiz de práctica (/quiz)», y la suite tardó 138,8 s. Sola, la suite pasa (28 de 28 en 92,7 s) y
  `npx jest` completo queda en verde. Es la primera prueba que monta el Pasaporte con SQLite real: se vuelve lenta con
  la instrumentación de cobertura y la carga en paralelo.
- **Corrección propuesta:** dar a esa suite un tiempo límite propio (`jest.setTimeout(60_000)` al inicio del archivo)
  o correr la cobertura con `--maxWorkers=50%`. Hay que hacerlo antes del CI de GitHub Actions (trabajo futuro).

#### M2 · La excepción de `[PRUEBA]` de `CLAUDE.md` no nombra el banco de preguntas

- **Ubicación:** `CLAUDE.md:30-32`. La excepción solo nombra `contenido/contenido_real.json`.
- **Evidencia:** `contenido/banco_preguntas.csv` y sus JSON son contenido real sin marca, con fuente por pregunta.
  Lo documentan `docs/fuentes/README.md` (sección «Banco de preguntas del quiz») y `03_contenido.md`, pero la regla
  de trabajo, leída literalmente, exigiría `[PRUEBA]`.
- **Corrección propuesta:** que el usuario amplíe la excepción de `CLAUDE.md` a `contenido/banco_preguntas.csv` y
  sus JSON (un commit `Documentación:`). Ningún agente debe editar `CLAUDE.md` por su cuenta.

#### M3 · El quiz no está registrado en `06` y hay un cambio local de configuración

- **Contexto:** mientras se hacía esta revisión, la sesión principal agregó dos commits fuera del rango revisado:
  `1ae87bd` («Capturas del quiz de práctica (paso 3.6)», 6 capturas en `docs/capturas/etapa-6/paso-3.6/`) y
  `0da8058` (marca el paso 3.6 como hecho). Ninguno lleva `Co-Authored-By`. Las capturas quedan para la auditoría
  visual (paso 4.2).
- **Ubicación:** `docs/especificacion/06_flujo_trabajo.md` no menciona el quiz; `.claude/settings.json` está
  modificado sin commit (agrega `"attribution": {"commit": "", "pr": ""}`).
- **Corrección propuesta:** registrar el quiz en `06` (casos verificados y capturas `paso-3.6`) como ampliación de
  HU08. El quiz no está en el Informe 1: los criterios de HU08 en el Anexo A hablan solo del desafío de estación, así
  que conviene dejar constancia de que el guía lo aceptó. El cambio de `.claude/settings.json` lo decide el usuario:
  sirve para cumplir la regla de commits sin atribución.

#### M4 · 108 commits del rango llevan `Co-Authored-By` (del 22 al 25 de noviembre)

- **Evidencia:** `git log 0994bb2..HEAD` tiene 108 commits HU15–HU18 con `Co-Authored-By: Claude …`, todos anteriores a
  `b8e45b4` (29/11, «Documentación: actualizar la regla de commits sin Co-Authored-By»). Desde entonces ningún commit
  la lleva.
- **Corrección propuesta:** ninguna en el historial. `CLAUDE.md` prohíbe reescribirlo y la rama ya está subida.
  Basta dejar constancia en `06` de que la regla rige desde el 29/11. Todos los commits del rango tienen prefijo
  `HUxx:`, `Documentación:` o `Capturas de …`.

#### M5 · Otros detalles de los mensajes de commit

- **Evidencia:** 7 commits de HU15 van sin tildes («contrasenas», «migracion», «auditoria», «documentacion»,
  «espanol»: `e22c1e8`, `c57b503`, `81f3904`, `8984ca1`, `a5c45c2`, `95e54a5`, `41bcaea`). Al menos 24 commits no
  tienen cuerpo, entre ellos `579c202`, `c74bef6`, `90009aa` y `ac6ac7a`, y el roadmap pide un cuerpo de 2 a 6
  líneas.
- **Corrección propuesta:** ninguna en el historial. Cuidarlo en los commits que vienen.

#### M6 · El fondo de la Bienvenida no figura en el registro de fuentes

- **Ubicación:** `docs/fuentes/README.md:13-14` y `docs/fuentes/marca/autorizacion.md:41-49`. Ambos registran el logo
  de Angostura del Biobío y la mascota, pero no `movil/assets/bienvenida/fondo-telefono.jpg` ni `fondo-tableta.jpg`.
  `07_diseno_ui.md:151` los describe como «paisaje entregado por el Centro».
- **Corrección propuesta:** agregar una fila por cada fondo en la tabla de `docs/fuentes/README.md`, con origen y
  autorización, y nombrarlos en la sección 4 de `autorizacion.md`.

#### M7 · Fuente sin dirección en PRG-041

- **Ubicación:** `contenido/banco_preguntas.csv:42`, fuente «1ª Guía de Aves del embalse Angostura; Colbún (2024)».
- **Evidencia:** la guía no tiene dirección en `docs/fuentes/README.md` (solo se menciona en la línea 75). La cifra
  («más de 100», 101 especies) sí está en el comunicado de Colbún, que también se cita y tiene dirección.
- **Corrección propuesta:** dejar solo «Colbún, 10 años de Central Angostura (2024)» o agregar la dirección de la guía.

#### M8 · En la mitad del banco la respuesta correcta es la opción más larga

- **Evidencia:** en 60 de las 120 preguntas la opción correcta es la de texto más largo (por ejemplo PRG-002, PRG-014 y
  PRG-109). Al azar, con 3 opciones por pregunta, se esperaría cerca de un tercio. Así se puede adivinar sin saber.
- **Corrección propuesta:** al revisar el banco, alargar algunos distractores o acortar algunas respuestas
  correctas. No bloquea: es práctica, no cuenta para nada (RN05).

---

## Verificado sin hallazgos

- **Quiz de práctica (HU08 ampliado):**
  - `movil/src/app/quiz.tsx` no importa repositorios de escritura. Solo llama a `estadoRecorrido` (lectura) y a
    `cargarBancoQuiz`, que lee el JSON empaquetado sin red.
  - `src/dominio/quiz.ts` es lógica pura, y el historial (`src/quiz/historial.ts`) vive en memoria, con 200 códigos
    como máximo. No hay migraciones ni datos personales (RNF09).
  - La pantalla acepta una sola respuesta por pregunta, aunque se toque dos veces (`setFase` funcional), y la prueba
    lo cubre. El desafío de estación conserva RN03 y RN05: `repoDesafios.ts` no cambió en el rango, y
    `desafio.test.tsx` y `repoDesafios.test.ts` pasan después de extraer `TarjetaPregunta`,
    `RetroalimentacionRespuesta` y `SelectorOpciones` de `VistaDesafio`.
  - Accesibilidad: opciones con rol `radio` y estado `selected`, `checked` y `disabled`; ícono y texto («no
    disponible», candado), no solo color; retroalimentación con rol `alert`, ícono, texto y «Fuente: …»; barra
    `progressbar` con `accessibilityValue`; mensaje final sin rankings (RN07).
  - Las pruebas de `src/pruebas/quiz.test.tsx` corren contra SQLite real.
- **Banco de preguntas:**
  - 120 preguntas: 5 por estación y dificultad en las 8 estaciones (40 fáciles, 40 medias, 40 difíciles).
  - Todas tienen fuente y ninguna lleva `[PRUEBA]`. No aparecen correos, RUT, teléfonos ni coordenadas.
  - CSV y JSON coinciden en enunciado, opciones, correcta, retroalimentación, estación, dificultad y fuente, con 0
    diferencias (comparación hecha en esta revisión).
  - SHA-256 idéntico entre `contenido/` y `movil/assets/contenido/` (`ec4d626d…`), y la prueba lo exige byte a byte.
- **Contenido real v101:**
  - `version.numero = 101` y `estado = "REAL"`; 8 estaciones, 14 especies, 7 desafíos y 4 insignias.
  - EST-08 es guiada (`autoguiada: false`), sin desafío ni especies.
  - No lleva `[PRUEBA]`. El aviso «pendiente de validación del Centro» se muestra una vez, en Ajustes
    (`ajustes.tsx:178`).
  - Copia idéntica en `movil/assets/contenido/` (`f10dc4f8…`). Las fichas y los textos remiten a
    `docs/fuentes/README.md` y al borrador, con sus direcciones.
  - La app empaqueta la v101 (`prepararDatosLocales.ts`) y respeta RN01 en las sesiones abiertas.
- **Panel (HU15–HU18):**
  - Ingreso con mensaje genérico, hash ficticio para igualar tiempos, `FOR UPDATE`, bloqueo a los 5 fallos por 15
    min sin extender el plazo, y auditoría «acceder» sin correo, IP ni agente de usuario (`api/app/panel/acceso.py`).
  - Cookie `__Host-panel` con Secure, HttpOnly, SameSite=Strict y sid de 256 bits firmado con HMAC-SHA256. Las
    sesiones viven en memoria, indexadas por el hash del sid, y vencen a los 30 min de inactividad o a las 8 h.
  - En cada petición se releen el usuario y los roles: si cambia la contraseña o se desactiva la cuenta, la sesión se
    revoca (`sesiones.py`, `autenticacion.py`).
  - Publicar, retirar y devolver quedan auditados en la misma transacción (RN10), también en la carga por archivo
    (`cargar_contenido.py:686-710`).
  - CSP estricta y `no-store` en `/admin`; la API escucha solo en `127.0.0.1:8000` y la base no publica puertos.
  - Las dependencias nuevas de Python están fijadas (`api/requirements.txt`).
- **HU14 y HU20:**
  - `DELETE /api/v1/sesiones/{uuid}` exige Bearer con su propia credencial, responde 204 idempotente, tiene límite
    de frecuencia y no audita (RNF09).
  - Las correcciones de la revisión 6g siguen vigentes: los borrados ordenan primero las filas `fase = 'limpiar'` y
    la red caída no corta el bucle (`repoBorrado.ts:121`, `borradosPendientes.ts`); `limpiarEstadoSensible` repone
    `sincronizando` y los efectos dependen de `uuidSesion` (`reiniciar-dispositivo.tsx:55, 92-103`).
- **Regla de oro y RNF04:** ningún archivo del rango cambia `repoVisitas`, `repoDesafios` ni el registro de
  insignias. Las tablas nuevas (`borrado_pendiente`, `configuracion_local`, imágenes) no son acciones del visitante,
  y la cola de eventos sigue con UUID e idempotencia.
- **RNF09:** el único `console.log` de producción es el marcador de RNF02 (código de estación y ms, sin UUID), y solo
  se activa con `__DEV__` o `EXPO_PUBLIC_MEDIR_RNF02=1`. No se usan ubicación, fotos ni contactos.
- **Expo Go y versiones:** el SDK sigue en 58 y React Native en 0.88.1. La única dependencia nueva de la app es
  `expo-file-system ~58.0.15`, compatible con Expo Go; los `overrides` de `ws` son parches de seguridad. No hay
  `expo-dev-client` ni módulos nativos propios.
- **RNF12:** las imágenes de contenido y de la Bienvenida pesan ≤ 300 KB (la mayor, `fondo-tableta.jpg`, 216 KB). El
  único archivo sobre 300 KB es `assets/images/icon.png` (799 KB), que es el ícono de la app y no cambió en el rango.
- **RNF02:** serie de aceptación en el emulador con `--no-dev`: p95 de 280 ms, máximo 457 ms y 0 muestras sobre
  2.000 ms (`docs/pruebas/6h/README.md:415-421`).

---

## Estado de los casos CP-01 a CP-09

| CP | Estado | Evidencia |
|---|---|---|
| CP-01 | Cumple (automatizado) · teléfono real pendiente | `datos/repoSesion.test.ts`: sesión sin datos personales y 8 estaciones de la v101 (`contenidoReal.test.ts`) |
| CP-02 | Cumple (automatizado y emulador) · teléfono real pendiente | `repoVisitas`, `abrirEstacion` y `escanear.test.tsx`; RNF02 con p95 de 280 ms en el emulador (6h) |
| CP-03 | Cumple (automatizado) | `repoVisitas`, `abrirEstacion`, `escanear` e `ingresarCodigo.test.tsx`: mensaje de error y ninguna visita |
| CP-04 | Cumple (automatizado) · cámara denegada en teléfono pendiente | `ingresarCodigo.test.tsx` y `vistasRecorrido.test.tsx`: el ingreso manual de la estación 2 habilita igual que el QR |
| CP-05 | Cumple (automatizado) | `consultas.test.ts` y `mapa.test.tsx`: 2 visitadas y 6 pendientes, con texto e ícono; la lista compacta mantiene el estado junto al nombre |
| CP-06 | Cumple (automatizado) | `coleccion.test.ts` y `coleccion.test.tsx`; en v101, EST-01 tiene dos especies (pitra y huala) |
| CP-07 | Cumple (automatizado y emulador, paso 1.5) | `repoDesafios.test.ts` y `desafio.test.tsx`: solo cuenta el primer intento; el quiz no interviene |
| CP-08 | Cumple (automatizado) | `insignias.test.ts` y `cp08.test.tsx`: INS-01 «Visita 3 estaciones» se otorga una vez y avisa |
| CP-09 | Cumple (automatizado) · cierre forzado en teléfono pendiente | `recuperacion.test.ts`, `pasaporte.test.ts` e `insignias.test.ts`: 100 % del avance recuperado al reabrir la base |

## No verificable aquí

- CP-01 a CP-09 en modo avión en un teléfono Android real y en iPad (Fase 5), incluidos CP-02 en ≤ 2 s en hardware
  real, CP-04 con la cámara denegada por el sistema y CP-09 con cierre forzado real.
- Auditoría visual de las capturas del quiz (`paso-3.6`, commit `1ae87bd`, paso 4.2).
- HU19: fuente al máximo y TalkBack/VoiceOver reales (paso 2.4 pendiente).
- Panel: firewall de Windows limitado a la subred local durante la demostración (`infra/README.md`, sección 5) y
  acceso real desde un navegador de la LAN.
- `mypy` (no está instalado en la imagen ni en el equipo).
