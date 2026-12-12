# Análisis Fase 1 · Parte 6g (HU20, CU-12, CP-19, CP-20)

Fecha: 2026-11-29
Rama revisada: `etapa-6-administracion` (cabeza `8587318`)
Alcance: análisis de diseño y decisiones propuestas para el reinicio seguro de dispositivos compartidos con PIN del centro (HU20, CU-12, CP-19, CP-20), antes de pasar a Fase 2 de implementación.

Fuentes consultadas: `CLAUDE.md`, `GEMINI.md`, `docs/informes/Informe1_v2.md` (HU20, Anexo A, RN11), `docs/informes/Informe2_v4.md` (CU-12 Tabla 24, CP-19 y CP-20 Tabla 39, Tabla 26, sección 3.6 y Tabla 29, Anexo A Tabla A1, Anexo B Tabla B1, Anexo C, Anexo D), `docs/Modelo_datos_Pasaporte_Digital.dbml`, `docs/especificacion/01_pantallas.md`, `02_datos_locales.md`, `05_api.md`, `06_flujo_trabajo.md`, y el código vigente en `api/` y `movil/`.

---

## 1. Contrato del servidor: cómo llega el PIN a la app

### Situación actual

- `GET /api/v1/version-vigente` (`api/app/rutas.py:81-102`, `api/app/servicio_versiones.py:52-66`) devuelve `{"numero", "tamano_bytes", "sha256"}` de la versión `publicada`, con `ETag: "<sha256>"` (igual a la huella exacta del paquete), `Cache-Control: no-cache`, y responde `304` si `If-None-Match` coincide.
- `GET /api/v1/versiones/{numero}/paquete` sirve los bytes inmutables guardados en `version_recorrido.paquete`, con el mismo `ETag: "<sha256>"`.
- `Informe2_v4.md` (Tabla 24, línea 484) señala en precondiciones que el PIN «llegó al dispositivo junto con la consulta de la versión vigente (solo su hash con sal)».
- `movil/src/actualizacion/clienteContenido.ts` consulta `/api/v1/version-vigente` con intervalo mínimo de 1 hora (`INTERVALO_CONSULTA_MS`), sin `Authorization` ni datos del visitante (RN09, RNF09).

### Evaluación de opciones

| Criterio | Opción A: extender `/api/v1/version-vigente` | Opción B: endpoint propio `GET /api/v1/configuracion-centro` | Opción C: incluir el PIN en el paquete de contenido |
|---|---|---|---|
| Efecto en RN01 e inmutabilidad de versiones | No toca `version_recorrido.paquete` ni RN01. | No toca `version_recorrido.paquete` ni RN01. | **Rompe la inmutabilidad** (`tg_version_recorrido_inmutable`, `ck_version_recorrido_paquete`, `contenido/referencia/`): rotar el PIN exigiría publicar una versión nueva completa del recorrido (hasta 80 MB, RNF12) y mezclaría roles (administrador vs editor/publicador). **Descartada.** |
| Efecto en ETag y 304 | **Tensión directa:** hoy `ETag` de `version-vigente` es exactamente `"<sha256>"` del paquete (`05_api.md:223-226`, `api/app/esquemas.py:56`, `test_versiones.py:83`). Si el PIN cambia sin nueva versión y `ETag` no cambia, un `304` oculta la rotación del PIN. Si `ETag` pasa a ser compuesto (paquete + PIN), se rompe la equivalencia `ETag == sha256` ya documentada y probada en 5c y 6c. | **Sin impacto:** `version-vigente` y `/paquete` conservan contrato, pruebas y `ETag = "<sha256>"`. El nuevo endpoint tiene su propio `ETag` derivado del hash+sal vigente y responde `304` de forma independiente. | N/A (descartada). |
| Efecto en `05_api.md` y `api/openapi.json` | Modifica `VersionVigente` (campo adicional `pin_reinicio: {hash, sal} | null`) y redefine el ETag de `/version-vigente`. | Agrega una ruta de solo lectura sin romper clientes ni pruebas existentes; documenta un esquema nuevo y limpio en `05_api.md` y `openapi.json`. | Rompería el esquema del paquete de contenido (`03_contenido.md`) y la referencia canónica. |
| Dependencia entre versión publicada y PIN | Si no hay versión publicada (`404`), el equipo no puede recibir el PIN. | Independiente: el equipo puede recibir o refrescar el PIN aunque no exista versión publicada o aunque el contenido esté al día (`304`). | Peor acoplamiento aún. |
| Exposición a teléfonos de visitantes | Todo teléfono de visitante que consulte versión recibe siempre el hash y la sal del PIN. | Permite que solo los equipos en modo equipo del centro consulten el endpoint (ver sección 6). | Todo teléfono descarga el hash en el paquete. |
| Tamaño y carga | ~220 bytes (< 1 KB, Tabla 27); 1 solicitud. | ~150 bytes (< 1 KB); 1 solicitud adicional solo en equipos del centro (o junto al ciclo de actualización). | Hasta 80 MB por rotación de PIN. |

### DECISIÓN PROPUESTA (Punto 1)

Adoptar la **Opción B**: agregar `GET /api/v1/configuracion-centro` (o `GET /api/v1/pin-reinicio`) de solo lectura, sin token ni consentimiento (como `version-vigente`), sin registrar accesos ni datos del cliente (RNF09), con `Cache-Control: no-cache` y `ETag` propio igual a `"<sha256(pin_reinicio_hash + ':' + pin_sal)>"` (con soporte `If-None-Match` → `304`).

- Respuesta `200`: `{"pin_reinicio_hash": "<64 hex>", "pin_sal": "<32 hex>"}`.
- Respuesta `404` («No hay un PIN de reinicio configurado.») si aún no existe fila en `configuracion_centro` (mismo patrón que `version-vigente` sin versión publicada).
- En la app, se consulta dentro del mismo ciclo de actualización (al abrir y al volver a primer plano, respetando intervalo) y también bajo demanda desde la pantalla de reinicio cuando el equipo aún no tiene PIN o el guía necesita refrescarlo tras una rotación.
- Se registra en `06_flujo_trabajo.md` la aclaración para actualizar la redacción de la Tabla 24 en `Informe2_v4.md` («junto con la consulta de la versión vigente» → «en una consulta separada que acompaña la verificación de versión vigente»).

### PREGUNTA ABIERTA (Punto 1)

Confirmar con Gerald si aprueba **Opción B** (endpoint propio, preserva intactos `version-vigente`, su ETag y `test_versiones.py`) o si prefiere **Opción A** (extender `version-vigente` cambiando su ETag a un hash compuesto paquete+PIN para seguir literalmente la Tabla 24).

---

## 2. Datos: PostgreSQL, algoritmo de hash y SQLite local

### 2.1 Base central (`configuracion_centro`, migración Alembic `0010`)

**Hallazgo en el código actual:** la tabla `configuracion_centro` **ya existe** desde `api/alembic/versions/0001_esquema_inicial_segun_el_dbml.py:44-57` y en `api/app/modelos.py:162-170`, y la acción `'cambiar_pin'` **ya existe** en `ck_registro_auditoria_accion` desde la migración `0004` (`api/app/modelos.py:82`). Sin embargo, `configuracion_centro` carece hoy de restricciones de unicidad y de formato en PostgreSQL.

**DECISIÓN PROPUESTA (Migración `0010_configuracion_centro_pin.py`):**

1. Verificar antes de crear restricciones que no existan más de una fila ni valores inválidos (falla con mensaje claro sin cambiar nada, mismo patrón que `0004`).
2. Agregar índice único sobre expresión constante `uq_configuracion_centro_unica` sobre `((true))` en `configuracion_centro`: garantiza en la base la regla «un registro por centro» del DBML (`docs/Modelo_datos_Pasaporte_Digital.dbml:282`) sin interferir con `id_config` (`Identity`).
3. Agregar restricciones `CHECK`:
   - `ck_configuracion_centro_hash_hex`: `pin_reinicio_hash ~ '^[0-9a-f]{64}$'`
   - `ck_configuracion_centro_sal_hex`: `pin_sal ~ '^[0-9a-f]{32}$'`
4. `downgrade` retira el índice y ambos `CHECK` (la tabla se conserva porque pertenece a `0001`).
5. No modificar `registro_auditoria`: ya admite `accion = 'cambiar_pin'` y `entidad` no tiene `CHECK`.

### 2.2 Sal, algoritmo de hash y viabilidad en Expo Go

- **Especificación vigente:** `Informe2_v4.md` (Anexo A, líneas 1216–1217) y `Modelo_datos_Pasaporte_Digital.dbml` (líneas 283–284) fijan `pin_reinicio_hash char(64)` (SHA-256 del PIN con sal) y `pin_sal char(32)` (sal aleatoria renovada en cada cambio). La Tabla 24 (línea 489) declara explícitamente que el PIN es una barrera operativa y acepta el riesgo de fuerza bruta offline si se extrae el hash.
- **Evaluación de alternativas en Expo Go (regla de `CLAUDE.md`: sin código nativo propio):**
  - **Argon2id:** **inviable en Expo Go.** Requiere módulos nativos C o WebAssembly; Hermes en Expo Go no ofrece Argon2 nativo ni soporte WASM estable para 64 MiB en Android 7+ (RNF07), y su formato PHC no cabe en `CHAR(64)`.
  - **PBKDF2-HMAC-SHA256:** `expo-crypto` (`~58.0.7`) no expone `pbkdf2` ni `crypto.subtle` nativo en Hermes. Implementarlo iterando `expo-crypto.digestStringAsync` sobre el puente nativo sería lento por el costo de puente por iteración; hacerlo en JS puro exigiría agregar una nueva dependencia npm (como `@noble/hashes`), consumiría cientos de milisegundos en Android 7 de gama baja bloqueando el hilo JS, y **tampoco eliminaría** la limitación declarada frente a fuerza bruta con GPU sobre un PIN de 6 dígitos (solo la encarecería).
  - **SHA-256 con sal de 128 bits (`expo-crypto.digestStringAsync`):** ya está instalado, probado en Android con caracteres UTF-8 (capturas 77–88 de 6c), cuesta < 5 ms, coincide exactamente con `CHAR(64)` / `CHAR(32)` del DBML y con la limitación declarada de Tabla 24, y no agrega dependencias.

**DECISIÓN PROPUESTA (Hash y sal):**

- Mantener **SHA-256 con sal aleatoria de 16 bytes** (`secrets.token_hex(16)` → 32 caracteres hex minúsculas, renovada en cada cambio de PIN).
- Fijar la fórmula exacta y compartida entre API y app: `SHA-256(UTF-8("<pin_sal>:<pin>"))` en hexadecimal minúsculas (64 caracteres). El separador `:` delimita sal y PIN de forma inequívoca.
- Compartir vectores de prueba conocidos entre `pytest` y `Jest` para asegurar compatibilidad byte a byte.

### PREGUNTA ABIERTA (Punto 2)

Confirmar si mantenemos **SHA-256 con sal** (fiel al DBML, Tabla A1 y Tabla 24, sin nuevas dependencias) o si Gerald prefiere evaluar PBKDF2-HMAC-SHA256 en JS puro (implicaría agregar dependencia y actualizar DBML e Informe 2).

### 2.3 Migración SQLite local (`009_configuracion_local.sql`)

**Divergencia detectada:** `Informe2_v4.md` (Anexo B, Tabla B1, línea 1232) define la tabla `configuracion_local` con `pin_reinicio_hash, pin_sal, intentos_fallidos, bloqueado_hasta`, mientras que `02_datos_locales.md:141` y `001_inicial.sql:124` sugerían guardar claves sueltas en `ajuste`. Por jerarquía de autoridad (`Informe2_v4.md` > `02_datos_locales.md`), corresponde crear `configuracion_local`.

**DECISIÓN PROPUESTA (Migración `009_configuracion_local.sql`):**

Crear la tabla de fila única `configuracion_local`:

- `id INTEGER PRIMARY KEY CHECK (id = 1)` (garantiza a lo sumo una fila).
- `pin_reinicio_hash TEXT` (nulo si aún no se recibió el PIN; si existe, exactamente 64 caracteres hex minúsculas).
- `pin_sal TEXT` (nulo si aún no se recibió el PIN; si existe, exactamente 32 caracteres hex minúsculas).
- `intentos_fallidos INTEGER NOT NULL DEFAULT 0 CHECK (intentos_fallidos >= 0)`.
- `bloqueado_hasta TEXT` (ISO 8601 UTC; nulo si no hay bloqueo).
- `bloqueado_desde TEXT` (ISO 8601 UTC; nulo si no hay bloqueo; permite detectar retrocesos del reloj del dispositivo).
- `CHECK ((pin_reinicio_hash IS NULL) = (pin_sal IS NULL))` (evita hash sin sal o sal sin hash).
- `CHECK ((bloqueado_hasta IS NULL) = (bloqueado_desde IS NULL))` (coherencia del bloqueo).

Tras agregar la migración, regenerar `migraciones.generado.ts` con `npm run migraciones:generar` y actualizar `02_datos_locales.md`.

---

## 3. Panel de administración

### 3.1 Roles autorizados

- `Informe2_v4.md` (Tabla A1, línea 1218) atribuye `actualizado_por` al «Usuario administrador que cambió el PIN».
- El panel no tiene superusuario implícito (`api/app/panel/autorizacion.py`).

**DECISIÓN PROPUESTA:** Solo el rol **`administrador`** puede ver el estado del PIN y cambiarlo (nueva entrada en `MATRIZ` bajo identidad `configuracion` con acciones `Action.LIST` y `Action.EDIT`). Los roles `editor`, `publicador` y `encargado` no ven la sección y reciben `403` (GET sin auditar; POST auditado como `rechazado`). La página `/admin/roles` se actualiza automáticamente desde `MATRIZ`.

**PREGUNTA ABIERTA:** Confirmar si solo `administrador` cambia el PIN o si el `encargado` también debería poder hacerlo (recordando que en `usuario_rol` una misma cuenta puede tener ambos roles si el centro lo necesita).

### 3.2 Ruta, formulario y validación

- **Ruta propuesta:** `GET, POST /admin/configuracion` en una nueva `VistaConfiguracion(_RechazosAuditados, BaseView)`, registrada en `api/app/panel/aplicacion.py` y agregada al inventario de `api/pruebas/test_panel_rutas.py`.
- **Vista GET:** muestra si existe un PIN configurado, la fecha/hora de última actualización (en hora de Chile con `hora_chile` / `desfase_chile`) y el correo del administrador que lo actualizó. Nunca muestra el PIN, su hash ni su sal. Advierte explícitamente que: (a) el PIN no se puede recuperar después de guardarlo; (b) no se debe reutilizar una clave usada en otros sistemas; (c) los equipos del centro recibirán el nuevo PIN cuando vuelvan a conectarse.
- **Campos del formulario POST:**
  - `contrasena_actual` (contraseña actual del administrador autenticado): **DECISIÓN PROPUESTA** exigirla para proteger una acción sensible ante una sesión dejada abierta en un navegador de la LAN. Se verifica con Argon2id en `hilos.en_hilo_argon2` (`argon2=True`), reutilizando el contador único de `api/app/intentos.py` (5 fallos → bloqueo 15 min y cierre de todas las sesiones del usuario, igual que `VistaMiContrasena`).
  - `pin_nuevo` (`type="password"`, `inputmode="numeric"`, `autocomplete="new-password"`).
  - `pin_confirmacion` (`type="password"`, `inputmode="numeric"`, `autocomplete="new-password"`).
- **Validación del PIN (DECISIÓN PROPUESTA):**
  - Solo dígitos ASCII (`^[0-9]{6,8}$`): mínimo 6, máximo 8 dígitos (evita PIN triviales de 4 dígitos y sigue siendo ágil en pantalla táctil; rechaza dígitos Unicode como `١` o `²`, espacios, controles y surrogates).
  - Rechazar combinaciones triviales básicas: todos los dígitos iguales (`000000`–`999999`) y secuencias consecutivas simples (`123456`, `654321`, etc.).
  - `pin_nuevo` y `pin_confirmacion` deben coincidir.
  - Todo error de formato responde `422` con mensaje en español junto al campo, sin guardar ni auditar, y **sin devolver jamás** los valores tecleados en la respuesta HTML.

**PREGUNTA ABIERTA:** Confirmar (a) largo de **6 a 8 dígitos ASCII** y rechazo de secuencias triviales; (b) si se exige la **contraseña actual** del administrador al cambiar el PIN o basta con la sesión activa.

### 3.3 Auditoría y reglas del panel

- **Auditoría (`RN10`):** acción `'cambiar_pin'`, entidad `'configuracion_centro'`, `id_entidad = str(config.id_config)` en éxito (o `'-'` en rechazo previo), `id_usuario = actor`, `resultado` en `('exito', 'rechazado', 'fallo', 'bloqueado')`. **Nunca** se guarda el PIN, ni su hash, ni su sal, ni la contraseña.
- **Concurrencia y transacción (falla cerrado):**
  - Toma `pg_advisory_xact_lock(50_003)` (siguiendo `50_001` de contenido y `50_002` de administradores).
  - Relee dentro de la transacción que el actor sigue activo y con rol `administrador` (patrón M5 de 6d: si perdió el rol en medio, responde `403` y audita `rechazado`).
  - Si se exige contraseña actual, la verificación Argon2id corre en el limitador aislado `hilos.en_hilo_argon2` (no degrada `/api/v1`).
  - Inserta o actualiza la fila única de `configuracion_centro` y llama a `auditoria.registrar(...)` en la **misma transacción**: si la auditoría falla, todo hace rollback y el PIN no cambia.
- **Reglas del panel ya cubiertas por la infraestructura de `/admin`:**
  - `OrigenPanel` exige `Origin: https://<DIRECCION_SITIO>` y `Sec-Fetch-Site: same-origin` en POST (`403` sin auditar).
  - `CabecerasPanel` fija `Cache-Control: no-store`, CSP estricta (sin scripts ni estilos en línea), `Referrer-Policy: same-origin`, `X-Frame-Options: DENY` y `X-Content-Type-Options: nosniff`.
  - `ErroresPanel` y `FiltroSinTrazas` evitan filtrar trazas o parámetros SQL (`hide_parameters=True`); `IntegrityError` se traduce por nombre de restricción.
  - `AutenticacionPanel` bloquea el acceso mientras `debe_cambiar_contrasena = true`.
  - Sin rutas `delete`, `export`, `import` ni `@action` GET.

---

## 4. App: flujo de «Reiniciar dispositivo», verificación local, bloqueo y casos borde

### 4.1 Flujo en Ajustes y pantalla dedicada

**DECISIÓN PROPUESTA:** En `movil/src/app/(tabs)/ajustes.tsx` agregar la sección «Equipo del centro» con el botón «Reiniciar dispositivo», que navega a una pantalla dedicada del stack `movil/src/app/reiniciar-dispositivo.tsx` (mismo patrón que `ingresar-codigo.tsx`: botón «Volver», `ScrollView`, soporta texto al 200 % y teclado numérico sin recortes, a diferencia de `Alert.alert`).

Secuencia (CU-12, Tabla 24):

1. **Estado sin PIN configurado:** si `configuracion_local` no tiene `pin_reinicio_hash` ni `pin_sal` (equipo sin conexión desde la instalación o centro sin PIN definido en el panel), la pantalla **falla cerrado**: no permite reiniciar ni acepta ningún PIN por defecto. Muestra un aviso claro («Este equipo aún no tiene el PIN del centro. Conéctalo a la red del centro para actualizar la configuración.») y ofrece el botón «Actualizar configuración ahora» (consulta inmediata al servidor ignorando el intervalo).
2. **Paso de ingreso de PIN:** campo numérico enmascarado (`secureTextEntry`, `keyboardType="number-pad"`, sin autocompletar ni autocorrección) y botón «Validar PIN». El texto del PIN se borra del estado React inmediatamente después de validar, al salir de la pantalla o al pasar la app a segundo plano (`AppState !== 'active'`).
3. **Verificación local con tiempo constante (`movil/src/dominio/pin.ts`):**
   - Calcula `SHA-256("<pin_sal>:<pin>")` con `expo-crypto.digestStringAsync`.
   - Compara los 64 caracteres hex con una función en tiempo constante (acumulador XOR sobre todos los caracteres, sin cortocircuito) tras comprobar que ambas cadenas tienen largo exacto de 64 y son hex válidas.
4. **Bloqueo por 5 intentos fallidos durante 5 minutos (CU-12 4a, CP-19):**
   - Toda verificación y actualización de contadores ocurre en una transacción SQLite sobre `configuracion_local`.
   - **Persistencia ante cierre forzado:** `intentos_fallidos`, `bloqueado_hasta` y `bloqueado_desde` se guardan en SQLite; cerrar o forzar el cierre de la app conserva el contador y el bloqueo.
   - **Si está bloqueado (`ahora < bloqueado_hasta`):** rechaza sin evaluar el PIN, sin extender el plazo, y muestra el tiempo restante (con ícono + texto, `accessibilityLiveRegion="assertive"`).
   - **Resistencia a retroceso de reloj:** si `bloqueado_hasta` está activo y el reloj del dispositivo retrocede (`ahora < bloqueado_desde` o `bloqueado_hasta - ahora > 5 min`) o alguna fecha resulta ilegible (`NaN`), **nunca se levanta el bloqueo**: se recalcula y persiste un plazo completo de 5 minutos desde `ahora` (`bloqueado_desde = ahora`, `bloqueado_hasta = ahora + 5 min`), aplicando el mismo patrón aprobado en HU14 (`borradosPendientes.ts:52-60`). Así, atrasar el reloj nunca acorta el bloqueo ni lo deja atascado por horas.
   - **Al vencer el bloqueo (`ahora >= bloqueado_hasta`):** se reinician `intentos_fallidos = 0`, `bloqueado_hasta = NULL`, `bloqueado_desde = NULL` antes de evaluar el nuevo intento.
   - **En cada fallo (1 a 4):** `intentos_fallidos += 1` y muestra error («PIN incorrecto. Te quedan N intentos.»). En el **5.º fallo:** fija `bloqueado_desde = ahora` y `bloqueado_hasta = ahora + 5 min` y muestra «Reinicio bloqueado por 5 minutos.» (CP-19).
   - **En acierto:** reinicia `intentos_fallidos = 0`, `bloqueado_hasta = NULL`, `bloqueado_desde = NULL`.
   - **Rotación de PIN durante bloqueo:** al recibir un hash+sal desde el servidor, **nunca** se borra un bloqueo vigente; si el hash cambió y no hay bloqueo vigente, se reinicia `intentos_fallidos = 0`.
5. **Paso 5 / 5a: advertencia por eventos sin enviar y oferta de sincronizar antes (CU-10):**
   - Una vez validado el PIN, se consulta en SQLite el total de eventos con `estado = 'pendiente'` (en todas las sesiones locales, activa o cerradas) y si existen sesiones con `consentimiento = 'aceptado'` y eventos pendientes.
   - **Si hay eventos pendientes y alguna sesión con consentimiento aceptado y URL configurada:** muestra advertencia con el conteo («Hay N registros sin enviar al servidor. Si reinicias ahora, se perderán.») y ofrece el botón principal **«Sincronizar antes de reiniciar»** (invoca `sincronizacion.enviarAhora()`, es decir CU-10, mostrando estado de envío y releyendo los pendientes al terminar) junto a la acción secundaria «Reiniciar sin sincronizar».
   - **Si hay eventos pendientes pero sin consentimiento aceptado (RN09):** advierte que se eliminará el avance local y **NO** ofrece sincronizar ni llama a la red (cumplimiento estricto de RN09).
   - **Si no hay eventos pendientes (o ya quedaron en 0 tras sincronizar):** pasa directo a la confirmación final.
6. **Confirmación final y retorno a Bienvenida:**
   - Explica explícitamente que se eliminará la sesión, el avance y la cola local, y que **el contenido del recorrido se conservará**.
   - Al confirmar: ejecuta el reinicio, limpia estados en memoria (`vaciarAvisos()`, `reiniciarSellosVistos()`), llama a `refrescarSesion()` y deja la navegación a Bienvenida únicamente en el `<Redirect href="/bienvenida" />` (evitando el `reset` que provocó el hallazgo O1 en CP-12, commit `b0364f0`).
   - Accesibilidad (RNF06): todos los controles ≥ 44×44 pt, contraste ≥ 4,5:1 con tokens de `movil/src/tema/`, estado con ícono + texto, animaciones opcionales con `Animated` + `useReducirMovimiento` (nunca `react-native-reanimated`).

---

## 5. Reutilización de HU14, diferencias, borrado central y limpieza de tokens por UUID

### 5.1 ¿Se solicita borrado central (`DELETE /api/v1/sesiones/{uuid}`) al reiniciar un equipo del centro?

**DECISIÓN PROPUESTA: NO.**

- **Fundamento en los informes:**
  - `Informe1_v2.md` Anexo A (línea 1314): HU20 exige eliminar «la sesión y el avance local sin afectar el contenido instalado».
  - `Informe2_v4.md` Tabla 24 (líneas 485–487): el paso 7 elimina «la sesión, el avance y la cola de eventos, conserva el contenido instalado y vuelve a la pantalla de inicio», y el paso 5a ofrece **sincronizar antes (CU-10)** precisamente para conservar esos datos anónimos en el servidor para los indicadores del centro (HU18, RN11).
  - Pedir `DELETE` central tras sincronizar destruiría los registros recién enviados y contradiría CU-12. El borrado central es exclusivo de HU14 (CU-11, derecho del visitante bajo RNF09).

### 5.2 Qué se reutiliza de HU14 y qué difiere

| Aspecto | HU14 (`borrarVisitaLocal` / `borrarVisita`) | HU20 (`reiniciarDispositivoLocal` / `reiniciarDispositivo`) |
|---|---|---|
| Sesiones eliminadas en SQLite | Solo la sesión activa (`WHERE uuid_sesion = ? AND cerrada_en IS NULL`). | **Todas** las sesiones locales (activas y cerradas), arrastrando por `ON DELETE CASCADE` `evento`, `visita_estacion`, `respuesta_desafio`, `insignia_obtenida` y `registro_sesion_despachado`. |
| Solicitud `DELETE` al servidor | Sí (si hubo evidencia de envío o token). | **No.** |
| Limpieza de tokens en SecureStore por UUID | Inserta en `borrado_pendiente` (`fase = 'pendiente'`), luego pasa a `'limpiar'` y borra `pasaporte.token.<uuid>`. | **Reutiliza la fase `'limpiar'`:** en la misma transacción SQLite, antes de `DELETE FROM sesion`, inserta todos los `uuid_sesion` eliminados en `borrado_pendiente` con `evidencia_envio = 0, registro_posiblemente_despachado = 0, registrada_en = NULL, fase = 'limpiar'` (`INSERT OR IGNORE`). `procesarBorradosPendientes` salta la red, borra `pasaporte.token.<uuid>` en SecureStore y elimina la fila. Sobrevive a cierres forzados. **Cierra el pendiente de `06_flujo_trabajo.md:151-153`.** |
| Transportes en vuelo | Reutiliza `borrando` y `crearRastreadorTransportes` (espera acotada a 20 s tras aborto) antes de limpiar SecureStore. | **Reutiliza exactamente el mismo mecanismo** para todas las sesiones reiniciadas, evitando carreras con un `POST` en curso. |
| Conservación de contenido y RN01 | Llama a `purgarVersionesSinUso(tx, vigente.id_version)`: conserva la versión vigente y purga versiones antiguas sin sesiones. | **Reutiliza `purgarVersionesSinUso(tx, vigente.id_version)`**: conserva intacta la versión vigente y purga versiones antiguas que quedaron sin sesiones. Conserva `configuracion_local` y ajustes de actualización de contenido. |
| `sincronizacion.ultimo_envio_correcto` | Se borra de `ajuste`. | **Igual:** se borra de `ajuste` (el siguiente grupo no debe ver la hora de envío del grupo anterior). |
| `aviso_borrado` (avisos finalizados de HU14) | Se conserva hasta que el visitante pulse «Entendido». | **DECISIÓN PROPUESTA:** se limpia (`DELETE FROM aviso_borrado`) al reiniciar, para que el siguiente grupo empiece en Bienvenida limpia sin avisos de un visitante anterior. |
| `borrado_pendiente` previos de HU14 (`fase <> 'limpiar'`) | Se procesan en segundo plano hasta confirmar. | **DECISIÓN PROPUESTA:** **se conservan intactos** para honrar el compromiso de privacidad (RNF09) de un visitante anterior que pidió HU14 sin conexión. |

**Nota sobre el pendiente de tokens huérfanos históricos:** como ya documenta `06_flujo_trabajo.md:152-153`, `expo-secure-store` no permite enumerar claves; por tanto, HU20 garantiza la limpieza de todos los tokens cuyo `uuid_sesion` exista en SQLite al momento del reinicio (activas y cerradas), pero no puede borrar claves históricas cuyo UUID ya se perdió antes.

---

## 6. Distinción entre equipo del centro y teléfono propio de un visitante

### Qué indican los informes

- `Informe2_v4.md` (línea 491): «CU-12 solo aplica a los equipos que el centro facilite a los visitantes (sección 3.6). En el teléfono propio del visitante no existe reinicio: el visitante borra sus datos con CU-11.»
- `Informe2_v4.md` (Tabla 29, líneas 615–618): teléfono propio cubre `CU-01 a CU-11`; equipo del centro cubre `CU-01 a CU-12` (instalado por el equipo o TI antes de la temporada); demostración académica cubre `CU-01 a CU-17`.

### Riesgos de exponer «Reiniciar dispositivo» en teléfonos de visitantes

1. **Confusión de uso:** el visitante ve dos opciones destructivas en Ajustes («Borrar mis datos de este teléfono» y «Reiniciar dispositivo»), toca la equivocada y se encuentra con un pedido de PIN que no conoce.
2. **Descarga innecesaria del hash del PIN:** todo teléfono de visitante almacenaría `pin_reinicio_hash` y `pin_sal` en SQLite sin necesidad funcional.
3. **Desviación respecto a `Informe2_v4.md:491`.**

### Opciones evaluadas

- **Opción 1 (recomendada): bandera de entorno en tiempo de empaquetado `EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1`.**
  - En la distribución para teléfonos propios (valor ausente o `0`): la sección «Equipo del centro» no aparece en Ajustes y la app no consulta `/api/v1/configuracion-centro`.
  - En equipos del centro (instalados por TI/equipo antes de la temporada) y en la demostración académica (`EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1`, junto a `EXPO_PUBLIC_URL_API`): se habilita «Reiniciar dispositivo» y la descarga del PIN.
  - Compatible con Expo Go, sin código nativo, sin gestos ocultos que perjudiquen RNF06.
  - Conforme a Tabla 29 (`CU-01 a CU-12`), en modo equipo del centro **se mantiene también HU14** («Borrar mis datos de este teléfono»), de modo que un visitante en equipo prestado aún puede solicitar el borrado central si lo desea.
- **Opción 2: activación por gesto oculto o ajuste en el dispositivo.** Peor accesibilidad (RNF06) y más complejo de mantener/probar.
- **Opción 3: mostrarla siempre en Ajustes rotulada «Personal del centro».** Evita otra variable de entorno en la demostración, pero contradice `Informe2_v4.md:491` y mantiene los riesgos de confusión y descarga innecesaria.

### DECISIÓN PROPUESTA (Punto 6)

Adoptar la **Opción 1 (`EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1`)**, documentada junto a `EXPO_PUBLIC_URL_API` en `movil/README.md` (recordando la lección de Expo Go: tras cambiar variables `EXPO_PUBLIC_*`, hacer `force-stop` y `npx expo start -c`).

### PREGUNTA ABIERTA (Punto 6)

Confirmar con Gerald si aprueba `EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1` (Opción 1) o si prefiere mostrar la opción siempre rotulada «Personal del centro» (Opción 3).

---

## 7. Seguridad y privacidad

### 7.1 Limitación declarada del PIN

Conforme a `Informe2_v4.md` (Tabla 24, línea 489), el PIN es una **barrera operativa**, no un control criptográfico fuerte: dado que el hash y la sal se entregan para verificación local sin conexión (RNF01), un atacante con acceso a la red de la API o al SQLite del dispositivo puede obtener el hash SHA-256 y aplicar fuerza bruta offline contra un PIN numérico corto. Se acepta proporcionalmente al riesgo (OWASP MASVS) porque:

- Los datos locales son estrictamente anónimos y sin datos personales (RNF09).
- Quien tiene acceso físico no supervisado al dispositivo podría igualmente borrar los datos de la app desde el sistema operativo.
- El PIN no protege ni da acceso al panel `/admin`, a la API ni a otras sesiones.

### 7.2 Qué se registra y qué no (RN10, RNF09)

- **Se persiste en el servidor:** `configuracion_centro` (`pin_reinicio_hash`, `pin_sal`, `actualizado_por`, `actualizado_en`) y una fila en `registro_auditoria` (`accion = 'cambiar_pin'`, `entidad = 'configuracion_centro'`, `id_entidad`, `id_usuario`, `resultado`, `ocurrido_en`).
- **Se persiste en el dispositivo:** `configuracion_local` (`pin_reinicio_hash`, `pin_sal`, `intentos_fallidos`, `bloqueado_hasta`, `bloqueado_desde`).
- **Nunca se persiste, registra ni expone:** el PIN en claro (ni en BD, ni en auditoría, ni en HTML, ni en logs de FastAPI/Uvicorn/Caddy/Metro), ni la contraseña del administrador, ni IP, ni User-Agent, ni UUID de sesión en logs. Los intentos fallidos de PIN en el dispositivo son **estrictamente locales** y nunca se envían al servidor.

### 7.3 Riesgos nuevos y mitigaciones

1. **Extracción del hash del PIN (endpoint público / SQLite):** aceptado en Tabla 24; mitigado parcialmente con PIN de 6–8 dígitos ASCII, sal aleatoria de 128 bits renovada en cada rotación, rechazo de secuencias triviales, advertencia en el panel de no reutilizar claves institucionales, y no descargar el hash en teléfonos de visitantes (Opción B + Opción 1).
2. **Bloqueo intencional de 5 minutos por un visitante (DoS local):** un visitante podría errar el PIN 5 veces y dejar bloqueado el reinicio por 5 minutos. Impacto bajo y temporal; mitigado ubicando la opción al final de Ajustes bajo «Equipo del centro».
3. **Adelanto del reloj del dispositivo:** retroceder el reloj se mitiga en código (`bloqueado_desde` reprograma 5 min completos), pero **adelantar** el reloj del sistema +6 minutos permitiría saltar el bloqueo porque Expo Go no ofrece un reloj monotónico persistente entre reinicios. Se declara como limitación conocida (en equipos del centro administrados por TI puede restringirse el cambio manual de hora).
4. **Desfase tras rotación de PIN (equipos offline):** un equipo sin conexión sigue aceptando el PIN anterior hasta reconectarse. Mitigado con aviso en el panel tras cambiar el PIN y botón «Actualizar configuración ahora» en la app.
5. **Pérdida de eventos pendientes al reiniciar sin sincronizar:** mitigado con advertencia explícita + oferta de sincronizar antes (CU-10) + confirmación final.
6. **Carrera entre envío en vuelo y limpieza de tokens:** mitigado reutilizando `borrando` y `crearRastreadorTransportes` del sincronizador.
7. **Cambio de PIN desde navegador desatendido en la LAN:** mitigado exigiendo la contraseña actual del administrador (Argon2id aislado + bloqueo de 5 fallos) junto al vencimiento de sesión de 30 min.

---

## 8. Pruebas necesarias y verificación manual de CP-19 y CP-20

### 8.1 Pruebas automatizadas en el servidor (`pytest` contra `pasaporte_pruebas`)

- **Migración `0010`:** `upgrade`/`downgrade`, rechazo de segunda fila en `configuracion_centro`, rechazo de hash/sal no hex o largo inválido.
- **Servicio y panel (`test_panel_configuracion.py`):**
  - Matriz de roles: solo `administrador` accede y guarda; otros roles y sin rol → `403` (GET sin auditar, POST auditado como `rechazado`); rol quitado entre vista y transacción → `403` auditado.
  - Validación de PIN (6–8 dígitos ASCII, no Unicode, no triviales, confirmación igual) → `422` sin auditar y sin devolver valores tecleados.
  - Creación inicial y rotación: sal distinta cada vez, hash `SHA-256("<sal>:<pin>")` verificado, fila única bajo concurrencia.
  - Re-autenticación (si se aprueba): contraseña actual verificada con Argon2id en hilo aislado, 5 fallos bloquean 15 min y cierran sesiones.
  - Falla cerrado: error al auditar revierte el cambio de PIN.
  - No fuga: PIN, contraseña, hash y sal ausentes de `registro_auditoria`, logs (`caplog`) y HTML; `Cache-Control: no-store`; `Origin` inválido → `403` sin auditar.
  - Actualización de `test_panel_rutas.py` (inventario + matriz rol × ruta) y `vaciar_administracion` en `conftest.py`.
- **API pública (`test_configuracion_centro.py`):** `404` sin PIN, `200` con PIN (< 1 KB), `ETag` y `304`, cambio de `ETag` al rotar PIN, sin token ni consentimiento, sin logs ni escrituras en BD, y `test_openapi.py` en verde.
- Calidad: `ruff check`, `ruff format --check` y `mypy` en archivos tocados.

### 8.2 Pruebas automatizadas en la app (`Jest` + RNTL)

- **Dominio (`src/dominio/pin.test.ts`):** vectores compartidos con Python, comparación en tiempo constante, reglas de bloqueo (1..4 fallos, 5.º bloqueo 5 min, no extensión durante bloqueo, reinicio al vencer y al acertar, retroceso de reloj y fechas inválidas).
- **Datos y migración (`src/datos/repoPin.test.ts`, `migraciones.test.ts`):** migración `009` sobre `008`, persistencia tras reabrir SQLite, `reiniciarDispositivoLocal` (borra sesiones activas/cerradas y avance, encola todos los UUID en `borrado_pendiente` fase `'limpiar'`, limpia `aviso_borrado` y `ultimo_envio_correcto`, conserva `borrado_pendiente` de HU14 en curso, conserva contenido vigente y `configuracion_local`, purga versiones antiguas sin uso, rollback ante fallo).
- **Sincronización y actualización (`borradosPendientes.test.ts`, `sincronizador.test.ts`, `actualizadorContenido.test.ts`):** `reiniciarDispositivo()` limpia SecureStore sin enviar `DELETE` ni crear `aviso_borrado`, espera transportes en vuelo y se recupera tras cierre forzado; descarga del PIN preserva bloqueo vigente.
- **Pantallas (`pruebas/reiniciarDispositivo.test.tsx`, `pruebas/ajustes.test.tsx`):** visibilidad condicional por `EXPO_PUBLIC_MODO_EQUIPO_CENTRO`, CP-19 (5 fallos → bloqueo 5 min y avance intacto), CP-20 (con pendientes + sincronizar antes solo con consentimiento; sin conexión; confirmación y retorno a Bienvenida), estado sin PIN, accesibilidad RNF06 y texto al 200 %.
- Calidad: `npx tsc --noEmit`, `npm run lint`, `npm run format:check`, `npm test`, `npm run test:cobertura` (≥ 60 % en dominio).

### 8.3 Prueba extremo a extremo (E2E contra Docker)

- Nuevo script `movil/scripts/e2e_reinicio_pin.mjs` (con `node:sqlite`, sin nuevas dependencias): descarga el PIN desde la API real, verifica el hash calculado en la app contra el servidor, sincroniza una sesión de prueba con 3 estaciones, ejecuta `reiniciarDispositivo()` y comprueba que SQLite queda limpia, SecureStore sin token, contenido intacto **y la sesión sincronizada sigue intacta en PostgreSQL** (luego limpia solo la sesión sintética creada).

### 8.4 Prueba manual de CP-19 y CP-20: alcance en emulador

- **Cabe casi por completo en el emulador Android (Pixel 4 + Expo Go + Docker + Chrome en PC):**
  1. Respaldo con `infra\respaldar_bd.ps1` y migración `0010`.
  2. Definir PIN de prueba en `https://<IP>/admin/configuracion` (Chrome) y verificar fila `cambiar_pin` sin PIN en auditoría.
  3. Abrir Expo Go en el emulador (`EXPO_PUBLIC_URL_API=http://127.0.0.1:8000` y `EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1`), confirmar recepción del PIN.
  4. **CP-19 (también desconectando `adb reverse` / modo avión):** avanzar en estaciones, ingresar 5 PIN incorrectos, verificar bloqueo de 5 minutos, forzar cierre (`adb shell am force-stop host.exp.exponent`), reabrir y confirmar que el bloqueo persiste y el avance está intacto (y probar retroceso de reloj en Ajustes de Android).
  5. **CP-20:** con avance en 3 estaciones, probar oferta de «Sincronizar antes» (CU-10) y confirmación final; comprobar retorno a Bienvenida sin aviso de borrado, contenido intacto (nuevo recorrido con las 8 estaciones) y sesiones sincronizadas intactas en PostgreSQL. Probar también sin conexión y con texto al 200 %.
- **Queda fuera del emulador (auditoría final en equipos físicos):** iPad real con Expo Go (iPadOS 16.4+, HTTPS con CA local, ancho 640+ dp, VoiceOver), TalkBack en teléfono Android real y formulario del panel en Safari del iPad.

---

## 9. Plan de implementación en commits pequeños

Respetando la frontera contrato primero (`especialista-api`) → datos app (`especialista-datos`) → interfaz (`disenador-ui` / sesión principal) → verificación independiente (`revisor` en sesión nueva):

| Orden | Commit propuesto | Especialista | Contenido principal | Tamaño | Riesgo |
|---|---|---|---|---|---|
| 1 | `HU20: endurecer configuracion_centro y agregar servicio del PIN` | `especialista-api` | Migración `0010` (unicidad y CHECKs hex), `modelos.py`, `servicio_configuracion.py`, `conftest.py` (`vaciar_administracion`), `pytest` de migración y servicio. | Pequeño–Mediano | Bajo |
| 2 | `HU20: exponer configuración del PIN en la API y actualizar contrato` | `especialista-api` | `GET /api/v1/configuracion-centro` (o extensión de `version-vigente`), ETag/304, `openapi.json`, `05_api.md`, `DBML`, `pytest`. | Pequeño | Bajo (Opción B) / Medio (Opción A) |
| 3 | `HU20: vista de configuración del PIN en el panel de administración` | `especialista-api` | `vistas_configuracion.py`, plantilla `configuracion.html`, `autorizacion.py`, `aplicacion.py`, `test_panel_rutas.py`, `test_panel_configuracion.py`. | Mediano | Medio |
| 4 | `HU20: tabla configuracion_local, verificación de PIN y reinicio local` | `especialista-datos` | Migración `009_configuracion_local.sql` + generado, `dominio/pin.ts`, `datos/repoPin.ts`, `02_datos_locales.md`, pruebas Jest. | Mediano | Medio |
| 5 | `HU20: sincronización del PIN y limpieza coordinada de sesiones y tokens` | `especialista-datos` | Cliente de configuración del PIN, integración en `actualizacion/`, `sincronizador.reiniciarDispositivo()`, bandera `EXPO_PUBLIC_MODO_EQUIPO_CENTRO`, pruebas Jest. | Mediano | Medio |
| 6 | `HU20: pantalla y flujo de reinicio de dispositivo en Ajustes` | `disenador-ui` + sesión principal | `ui/VistaReinicioDispositivo.tsx`, ruta `app/reiniciar-dispositivo.tsx`, sección en `ajustes.tsx`, `01_pantallas.md`, pruebas RNTL y accesibilidad 200 %. | Mediano | Medio |
| 7 | `HU20: prueba extremo a extremo y guía manual de CP-19 y CP-20` | Sesión principal | `movil/scripts/e2e_reinicio_pin.mjs`, procedimiento en `movil/README.md` y notas en `api/README.md`. | Pequeño | Bajo |
| Post | Revisión independiente (`revisor`) → correcciones aprobadas → prueba manual CP-19 y CP-20 → commit propio `Capturas de la prueba manual CP-19 y CP-20` → registro en `06_flujo_trabajo.md`. | `revisor` / Gerald / sesión principal | Cierre formal de la parte 6g según ciclo obligatorio. | — | — |

---

## 10. Preguntas abiertas y contradicciones detectadas

### 10.1 Contradicciones y divergencias entre documentos y código

1. **Tabla local `configuracion_local` frente a tabla `ajuste`:**
   - `docs/informes/Informe2_v4.md:1232` (Anexo B, Tabla B1) define la tabla `configuracion_local` (`pin_reinicio_hash, pin_sal, intentos_fallidos, bloqueado_hasta`).
   - `docs/especificacion/02_datos_locales.md:140-143` y `movil/src/datos/migraciones/001_inicial.sql:123-126` omiten `configuracion_local` y comentan guardar esas claves en `ajuste`.
   - *Resolución propuesta:* crear `configuracion_local` en migración `009` (`Informe2_v4.md` prevalece).
2. **Disponibilidad de «Reiniciar dispositivo» en teléfonos de visitantes:**
   - `docs/informes/Informe2_v4.md:491` y `Informe2_v4.md:615-617` (Tabla 29) establecen que en el teléfono propio del visitante no existe reinicio (`CU-01 a CU-11`) y solo existe en equipos del centro (`CU-01 a CU-12`).
   - `docs/especificacion/01_pantallas.md:224` lista «Reiniciar dispositivo (personal del centro)» dentro de `Ajustes` sin condición de visibilidad.
   - *Resolución propuesta:* ocultarlo en teléfonos de visitantes con `EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1`.
3. **Entrega del PIN «junto con `version-vigente`» frente a `ETag == sha256` del paquete:**
   - `docs/informes/Informe2_v4.md:484` (Tabla 24) dice que el PIN llega junto con la consulta de la versión vigente.
   - `docs/especificacion/05_api.md:179-180,223-226`, `api/app/esquemas.py:56` y `api/app/rutas.py:87` fijan `ETag = "<sha256>"` del paquete para `/version-vigente`, lo que impide reflejar una rotación del PIN sin romper esa equivalencia o causar `304` obsoletos.
   - *Resolución propuesta:* Opción B (endpoint propio consultado junto al ciclo de actualización) y registrar el ajuste para `Informe2_v4.md`.
4. **Falta de restricción de fila única en `configuracion_centro`:**
   - `docs/informes/Informe2_v4.md:1215` y `docs/Modelo_datos_Pasaporte_Digital.dbml:282` indican «un registro por centro», pero `api/alembic/versions/0001_esquema_inicial_segun_el_dbml.py:44-57` y `api/app/modelos.py:162-170` no tienen restricción que impida múltiples filas.
   - *Resolución propuesta:* agregar `uq_configuracion_centro_unica` y CHECKs hex en la migración `0010`.
5. **Tabla A1 de `Informe2_v4.md` desactualizada respecto a `cambiar_pin`:**
   - `docs/informes/Informe2_v4.md:1213` lista solo cinco acciones de auditoría, aunque la línea `1218` exige auditar el cambio de PIN y el código ya incluye `cambiar_pin` (`api/app/modelos.py:82`, `0004:53`). Ya figura como pendiente del usuario en `06_flujo_trabajo.md:173-175`.
6. **Acceso a Ajustes sin sesión activa (`movil/src/app/(tabs)/ajustes.tsx:40`):**
   - Hoy `Ajustes` redirige a `/bienvenida` cuando `sesion === null`. Para reiniciar una visita activa no afecta (coincide con CU-12 y CP-20), pero un guía no puede ver si el PIN llegó al equipo desde Bienvenida sin iniciar una sesión; en la práctica el PIN se descarga automáticamente al abrir la app y al volver a primer plano.

*(Nota: el cambio de «reinicio con confirmación» en `Informe1_v2.md:1314` a «reinicio protegido con PIN del centro» en `Informe2_v4.md:484-491` no es una contradicción sino un refinamiento formalizado en Anexo C, Tabla C1, línea `1245`.)*

### 10.2 PREGUNTAS ABIERTAS para Gerald (antes de iniciar Fase 2)

1. **Contrato HTTP (Punto 1):** ¿Apruebas **Opción B** (`GET /api/v1/configuracion-centro` independiente) o prefieres **Opción A** (extender `/api/v1/version-vigente` con ETag compuesto)?
2. **Hash del PIN (Punto 2):** ¿Confirmamos **SHA-256 con sal de 16 bytes** (`SHA-256("<sal>:<pin>")`) según DBML, Tabla A1 y Tabla 24?
3. **Formato del PIN (Punto 3):** ¿Apruebas **6 a 8 dígitos ASCII** rechazando secuencias triviales básicas?
4. **Re-autenticación en el panel (Punto 3):** ¿Exigimos la **contraseña actual** del administrador en `/admin/configuracion` (con Argon2id aislado e `intentos.py`) o basta con la sesión activa?
5. **Rol autorizado (Punto 3):** ¿Confirmamos solo el rol **`administrador`** (según Tabla A1)?
6. **Modo equipo del centro (Punto 6):** ¿Apruebas `EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1` (Opción 1) o prefieres mostrar siempre la opción rotulada «Personal del centro» (Opción 3)?
7. **Avisos y borrados pendientes de HU14 al reiniciar (Punto 5):** ¿Confirmas limpiar `aviso_borrado` (resultados ya finalizados) pero conservar cualquier `borrado_pendiente` de HU14 que aún no haya confirmado el servidor?

### 10.3 PREGUNTAS ABIERTAS para el centro / contraparte (Anexo D)

1. ¿El centro facilitará equipos propios a los visitantes y cuántos serán (Android / iPadOS)? (`Informe2_v4.md:1263`).
2. ¿Quién custodiará el PIN de reinicio, con qué frecuencia se rotará y qué administrador tendrá asignado ese rol? (`Informe2_v4.md:1263`).
3. ¿Los equipos del centro tendrán acceso a wifi interna al finalizar los recorridos para sincronizar eventos pendientes (CU-12 paso 5a) y recibir cambios de PIN?
