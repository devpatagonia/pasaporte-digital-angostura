# Revisión independiente · Parte 6g (HU20, CU-12, CP-19, CP-20)

- **Alcance revisado:** `8587318..HEAD` (7 commits en `etapa-6-administracion`: `45859fc`, `a02328a`, `4c3673d`, `b142d6d`, `48ce56a`, `fdd35b7`, `ea4e4d0`).
- **Rol:** revisor independiente en solo lectura (sin participación en la implementación; sin correcciones aplicadas).
- **Fecha:** 2026-11-30.

**Veredicto:** apto con correcciones

---

## Hallazgos

### Bloqueante

Ninguno.

### Importante

#### I1 · Un borrado pendiente previo de HU14 que falla por red bloquea la limpieza local de credenciales (`fase = 'limpiar'`) de HU20 mientras no haya conexión

- **Ubicación:** `movil/src/sincronizacion/borradosPendientes.ts:39-88` y `movil/src/datos/repoBorrado.ts:117-121`.
- **Qué ocurre:** `borradosPendientes(db)` devuelve las filas en `ORDER BY rowid`, y en `procesarBorradosPendientes`, cuando `solicitarBorrado` responde `{ estado: 'reintentar' }` (red caída, timeout, 5xx o 429), la línea 87 ejecuta `break;`, abortando el recorrido del resto de la cola. Aunque las filas encoladas por `reiniciarDispositivoLocal` tienen `fase = 'limpiar'` y no realizan ninguna petición de red, quedan detrás de cualquier borrado pendiente anterior de HU14 (menor `rowid`) y nunca alcanzan las líneas 107–108 (`almacenTokens.borrar` y `terminarLimpiezaToken`).
- **Escenario que lo reproduce:**
  1. Equipo del centro con `EXPO_PUBLIC_URL_API` configurada (`urlBase !== null`).
  2. Visitante 1 sincroniza su sesión `S1` y ejecuta HU14 («Borrar mis datos de este teléfono») sin conexión: `S1` queda en `borrado_pendiente` (`rowid = 1`, `fase = 'pendiente'`, `evidencia_envio = 1`).
  3. Visitante 2 inicia `S2`, acepta envío y sincroniza cuando hay red (su token queda en SecureStore).
  4. Sin conexión (modo avión, wifi caída o servidor con 5xx/429), el guía ejecuta HU20 («Reiniciar dispositivo»): `reiniciarDispositivoLocal` marca `avisar = 0` en `S1` e inserta `S2` en `borrado_pendiente` (`rowid = 2`, `fase = 'limpiar'`, `avisar = 0`).
  5. `sincronizar('borrado')` llama a `procesarBorradosPendientes`: procesa `S1` primero, `solicitarBorrado` falla por red (`'reintentar'`) y el `break` de la línea 87 sale del bucle sin tocar `S2`. Lo mismo se repite en cada reintento o reapertura mientras `S1` no logre comunicarse con el servidor.
- **Consecuencia:** La credencial de `S2` (y su fila en `borrado_pendiente`) permanece retenida en SecureStore de forma indefinida mientras el dispositivo siga sin conexión o el servidor responda con error transitorio al `DELETE` de `S1`, pese a que la limpieza de `S2` es puramente local. Las pruebas existentes (`movil/src/sincronizacion/reinicioDispositivo.test.ts`, ejecutada: 6/6 en verde) no detectan este fallo porque prueban la recuperación sin red con `urlBase: null` (que hace `continue` en la línea 82) y la convivencia con HU14 solo con HTTP `204`.
- **Corrección sugerida:** Ordenar `borradosPendientes` priorizando la limpieza local (`ORDER BY CASE WHEN fase = 'limpiar' THEN 0 ELSE 1 END, rowid`) y, en `procesarBorradosPendientes`, reemplazar el `break` en `resultado.estado === 'reintentar'` por una bandera `redNoDisponible = true` que omita más llamadas a `solicitarBorrado` pero continúe limpiando todas las filas con `fase === 'limpiar'`. Agregar una prueba de regresión en `movil/src/sincronizacion/reinicioDispositivo.test.ts` con un borrado pendiente previo de HU14, `urlBase` configurada y `fetch` fallando por red.

#### I2 · Pasar a segundo plano durante «Sincronizar antes de reiniciar» deja `enCurso` y `sincronizando` trabados al volver al paso de PIN

- **Ubicación:** `movil/src/app/reiniciar-dispositivo.tsx:88-96, 175-180, 207-212, 274-280, 283-322` y `movil/src/ui/VistaReinicioDispositivo.tsx:255-257`.
- **Qué ocurre:** `sincronizarAntes()` activa `enCurso.current = true` y `setSincronizando(true)` mientras espera `sincronizacion.enviarAhora()` (operación de red que puede demorar hasta 15 s por lote/registro). Si durante ese envío la app pasa a segundo plano (`AppState` distinto de `'active'`), `limpiarEstadoSensible()` incrementa `generacionSeguridad.current` y devuelve `paso` a `'pin'`, pero no restablece `sincronizando` ni libera `enCurso.current`. Adicionalmente, los bloques `finally` de `validarPin` (líneas 274–280), `sincronizarAntes` (líneas 318–321) y `confirmarReinicio` (líneas 353–356) modifican el estado (incluido `setPin('')` en `validarPin`) sin verificar `generacionSeguridad.current === gen`.
- **Escenario que lo reproduce:**
  1. Con eventos pendientes, consentimiento aceptado y URL configurada, el guía valida el PIN y llega al paso «Registros pendientes».
  2. Toca «Sincronizar antes de reiniciar» mientras la red está lenta o colgada (`enviarAhora()` queda en vuelo).
  3. Antes de que venza el envío, la pantalla se bloquea o el guía cambia de app (`AppState` emite `'background'`) y vuelve 1–2 segundos después (`AppState` emite `'active'`).
  4. La pantalla muestra el paso `'pin'`. Como `paso.tipo === 'pin'`, `VistaReinicioDispositivo` calcula `bloquearVolver = false` (línea 255) y `paso.verificando = false`, por lo que tanto el botón Atrás como el campo de PIN y «Validar PIN» aparecen habilitados.
  5. Sin embargo, tocar Atrás entra en `if (sincronizando || reiniciando) return;` (línea 176) y tocar «Validar PIN» entra en `if (enCurso.current || ...)` (línea 208): ambos toques se ignoran en silencio, sin indicador de carga, y el PIN recién tecleado permanece en el campo hasta que termine o venza el `enviarAhora()` abandonado.
- **Consecuencia:** Tras un cambio breve a segundo plano durante una sincronización lenta, el flujo de reinicio queda visualmente habilitado pero inoperante (no valida PIN ni deja volver a Ajustes) durante varios segundos y retiene el PIN tecleado en estado hasta la resolución del envío previo. La suite `movil/src/pruebas/reiniciarDispositivo.test.tsx` (ejecutada: 17/17 en verde) no cubre este caso porque solo prueba segundo plano con `enviarAhora` inactivo.
- **Corrección sugerida:** Usar referencias independientes por operación (al menos separar la sincronización previa de la validación de PIN y la navegación atrás) en lugar de un `enCurso` compartido entre pasos; restablecer `sincronizando` a `false` en `limpiarEstadoSensible()` (el cliente `sincronizador.ts` ya serializa los envíos y `reiniciarDispositivo()` espera cualquier `enCurso` activo); y resguardar las escrituras de `finally` (`setPin('')`, `setVerificando(false)`, `setSincronizando(false)`) con `generacionSeguridad.current === gen`. Agregar prueba en `movil/src/pruebas/reiniciarDispositivo.test.tsx`.

### Menor

#### M1 · Los efectos de `reiniciar-dispositivo.tsx` dependen de la referencia completa del objeto `sesion`

- **Ubicación:** `movil/src/app/reiniciar-dispositivo.tsx:98-147`.
- **Qué ocurre:** `cargarEstadoPin`, `useFocusEffect`, el oyente de `AppState` y el temporizador de fin de bloqueo incluyen el objeto `sesion` completo en sus arreglos de dependencias, aunque internamente solo consultan `sesion === null`.
- **Escenario que lo reproduce:** Si `ProveedorDatos.refrescarSesion()` vuelve a leer la misma sesión activa desde SQLite y actualiza el contexto con un objeto nuevo del mismo `uuid_sesion` mientras `/reiniciar-dispositivo` está abierta, `useFocusEffect` ejecuta su función de limpieza (`limpiarEstadoSensible()`), incrementando `generacionSeguridad`, borrando el PIN escrito, devolviendo `paso` desde `'pendientes'` o `'confirmacion'` a `'pin'` y reiniciando los efectos. Actualmente es latente (ningún proceso en segundo plano llama a `refrescarSesion()` con esta pantalla abierta), pero frágil ante futuras llamadas a `refrescarSesion()`.
- **Consecuencia:** Un refresco de la misma sesión activa abortaría un intento en curso o revocaría sin motivo la validación del PIN.
- **Corrección sugerida:** Derivar `const uuidSesion = sesion?.uuid_sesion ?? null;` (o `const haySesion = sesion !== null;`, prefiriendo `uuidSesion` para sí limpiar si realmente cambia de sesión) y usar ese primitivo en las dependencias.

#### M2 · Doble toque y concurrencia entre «Actualizar configuración» y «Validar PIN»

- **Ubicación:** `movil/src/app/reiniciar-dispositivo.tsx:187-212` y `movil/src/ui/VistaReinicioDispositivo.tsx:419-444`.
- **Qué ocurre:** `actualizarConfiguracion()` solo revisa el estado React `actualizandoConfig` (sin `useRef`), y en `paso.tipo === 'pin'` el botón «Validar PIN» no se deshabilita mientras `paso.actualizando` es `true` ni `validarPin()` verifica si hay una actualización de configuración en curso.
- **Escenario que lo reproduce:** (a) Dos toques rápidos en «Actualizar configuración ahora» antes de que React aplique el re-render entran ambos en `actualizarConfiguracion()` (el HTTP se deduplica por el candado de `actualizadorCentro`, pero ambos ejecutan `setResultadoConfig` y `cargarEstadoPin()`); (b) en el paso `'pin'`, pulsar «Actualizar configuración del centro» y de inmediato «Validar PIN» ejecuta `verificarPinLocal` contra el hash anterior en paralelo con la descarga del nuevo hash.
- **Consecuencia:** Trabajo redundante de estado/consulta y carrera menor entre la actualización manual del PIN y una validación simultánea.
- **Corrección sugerida:** Proteger `actualizarConfiguracion` con un `useRef`, impedir `validarPin()` mientras está activo y pasar `deshabilitado={paso.bloqueado || paso.actualizando}` (y opcionalmente en `editable` del campo) en `VistaReinicioDispositivo.tsx`.

#### M3 · VoiceOver en iOS/iPadOS no anuncia los resultados de «Actualizar configuración» ni el aviso informativo de sincronización parcial

- **Ubicación:** `movil/src/ui/VistaReinicioDispositivo.tsx:236-248, 325-348, 446-469, 507-539`.
- **Qué ocurre:** En iOS/iPadOS el efecto `AccessibilityInfo.announceForAccessibility` solo cubre `alertaActiva` (`alertaPin`, `errorReinicio` y `avisoSincronizacion` cuando `huboErrorSincronizacion === true`). Los avisos de `resultadoConfig` (incluidos sus errores, como falta de red o ausencia de PIN en el servidor) y el aviso no-error de sincronización parcial dependen solo de `accessibilityLiveRegion="polite"`, que no tiene efecto en VoiceOver de iOS.
- **Escenario que lo reproduce:** En un iPad con VoiceOver activado (RNF06, RNF07), en el estado `sin_pin` el guía pulsa «Actualizar configuración ahora» sin red o sin PIN en el servidor: el mensaje de error se renderiza en `resultado-config-centro`, pero VoiceOver no lo verbaliza.
- **Consecuencia:** Retroalimentación incompleta para usuarios de lector de pantalla en iPadOS.
- **Corrección sugerida:** Anunciar también en iOS los cambios no nulos de `resultadoConfig?.texto` y de `paso.tipo === 'pendientes' ? paso.avisoSincronizacion : null` mediante `AccessibilityInfo.announceForAccessibility`.

#### M4 · La guía manual de CP-20 en `movil/README.md` no contempla el autoenvío a los 2 s ni alinea el paso 1 con su bloque de comandos

- **Ubicación:** `movil/README.md:166-173, 186-197, 223-227`.
- **Qué ocurre:** (a) El paso 5 (CP-20, líneas 223–227) indica registrar avance en 3 estaciones «con conexión y consentimiento aceptado» y luego abrir «Reiniciar dispositivo» para comprobar la advertencia de pendientes y pulsar «Sincronizar antes de reiniciar». Como `sincronizador.ts` envía automáticamente los eventos tras `ESPERA_TRAS_EVENTO_MS = 2_000` (2 s), al llegar a «Reiniciar dispositivo» con conexión activa ya habrá 0 pendientes y la app saltará directo a confirmación; (b) en el paso 1 (líneas 166–173) el texto menciona «y carga contenido:», pero el bloque PowerShell solo ejecuta respaldo, `up -d --wait` y `alembic current`; además en el paso 3 (líneas 190–197) el bloque ejecuta `echo $env:...` sin mostrar las asignaciones `$env:... = ...`.
- **Escenario que lo reproduce:** Seguir al pie de la letra el procedimiento manual de `movil/README.md` para probar CP-20 (CU-12 paso 5a).
- **Consecuencia:** Quien ejecute la prueba manual no logrará ver el paso «Registros pendientes» ni probar «Sincronizar antes de reiniciar» salvo que desconecte primero la red al visitar las 3 estaciones.
- **Corrección sugerida:** Precisar en el paso 5 que las 3 visitas (con consentimiento aceptado) deben registrarse sin conexión (`adb reverse --remove-all` o modo avión), luego validar el PIN para verificar la pantalla de pendientes y restablecer la conexión justo antes de tocar «Sincronizar antes de reiniciar»; y alinear el enunciado y comandos de los pasos 1 y 3.

#### M5 · Desactualizaciones documentales menores tras implementar 6g

- **Ubicación:** `docs/especificacion/06_flujo_trabajo.md:151-152` y `docs/especificacion/02_datos_locales.md:141`.
- **Qué ocurre:** (a) `docs/especificacion/06_flujo_trabajo.md:151-152` mantiene el texto «Para HU20 queda pendiente la limpieza por UUID al reiniciar el equipo con PIN», contradiciendo lo ya implementado en 6g y la limitación (e) de la línea 187 del mismo archivo; (b) el comentario de la tabla `ajuste` en `docs/especificacion/02_datos_locales.md:141` no menciona la nueva clave `'centro.ultima_consulta'` (sí documentada en la línea 473).
- **Escenario que lo reproduce:** Lectura cruzada de `06_flujo_trabajo.md` y `02_datos_locales.md` frente al código de 6g.
- **Consecuencia:** Inconsistencia menor de documentación interna.
- **Corrección sugerida:** Actualizar la línea 151–152 de `06_flujo_trabajo.md` para dejar solo la purga automática posterior al cierre y los tokens huérfanos históricos sin UUID, y agregar `'centro.ultima_consulta'` al comentario de la tabla `ajuste` en `02_datos_locales.md:141`.

---

## No verificado

- Ejecución en Docker de `pytest` (`test_migracion_0010.py`, `test_servicio_configuracion.py`, `test_configuracion_centro.py`, `test_panel_configuracion.py`, `test_panel_rutas.py`) y `ruff` contra `pasaporte_pruebas` (no hubo hallazgos en servidor que exigieran reprobación puntual; se auditaron código y pruebas estáticamente).
- Ejecución completa de toda la suite Jest de `movil/`, `npx tsc --noEmit`, `npm run lint` y `npm run format:check` (solo se ejecutaron los dos archivos puntuales ligados a I1 e I2: `src/sincronizacion/reinicioDispositivo.test.ts` y `src/pruebas/reiniciarDispositivo.test.tsx`, ambos en verde: 23/23 pruebas).
- Ejecución de `movil/scripts/e2e_reinicio_pin.mjs` contra la API y PostgreSQL de desarrollo (prohibida por la autorización).
- Prueba en dispositivos/emuladores reales: Expo Go en Android e iPadOS (RNF07), texto al 200 % con teclado real abierto (RNF06), TalkBack y VoiceOver reales, HTTPS con certificado raíz de Caddy en iPad y panel `/admin/configuracion` en navegador real (incluido Safari en iPad).

---

## Verificado sin hallazgos

- **Servidor · Migración 0010 (`api/alembic/versions/0010_configuracion_centro_pin.py`, `api/app/modelos.py`, `docs/Modelo_datos_Pasaporte_Digital.dbml`):** comprobación previa de a lo sumo 1 fila y formato hexadecimal minúsculas (64/32) antes de crear restricciones, sin exponer valores almacenados en errores; índice único `uq_configuracion_centro_unica` sobre `((true))` y `CHECK` `ck_configuracion_centro_hash_hex` / `ck_configuracion_centro_sal_hex` coherentes entre migración, modelo SQLAlchemy (`CONVENCION_NOMBRES`) y DBML; `downgrade()` retira solo restricciones e índice sin borrar filas ni tabla.
- **Servidor · Servicio del PIN (`api/app/servicio_configuracion.py`):** cálculo `SHA-256(UTF-8("<sal>:<pin>"))` con sal `secrets.token_hex(16)` renovada en cada rotación y comparación `hmac.compare_digest`; validación de 6 a 8 dígitos ASCII rechazando todos iguales y secuencias consecutivas ascendentes/descendentes y exigiendo confirmación igual; `pg_advisory_xact_lock(50_003)`, `FOR UPDATE` en usuario y configuración, relectura de `activo` y rol `administrador` dentro de la transacción, contador único de `intentos.py` con `hash_ficticio()` durante bloqueo y `ErrorBloqueoPin` al 5.º fallo, y auditoría `cambiar_pin` sobre `configuracion_centro` en la misma transacción (falla cerrado con `rollback`).
- **Servidor · Endpoint público (`api/app/rutas.py`, `api/app/esquemas.py`, `api/openapi.json`, `docs/especificacion/05_api.md`):** `GET /api/v1/configuracion-centro` separado de `/version-vigente` y `/paquete` (que no cambian ni alteran su `ETag`), sin `security` ni consentimiento, `Cache-Control: no-cache`, `ETag: "<sha256(pin_reinicio_hash + ':' + pin_sal)>"`, soporte `304` con `If-None-Match` (`"..."`, `W/"..."`, lista, `*`), `404` en español sin PIN (incluso con `If-None-Match: *`) y sin escrituras en BD ni registros de aplicación.
- **Servidor · Panel `/admin/configuracion` (`api/app/panel/vistas_configuracion.py`, `configuracion.html`, `autorizacion.py`, `aplicacion.py`):** solo rol `administrador` en `MATRIZ` (`LIST`/`EDIT`); `GET` negado `403` sin auditar y `POST` negado `403` auditado como `rechazado` vía `_RechazosAuditados`/`negar_post`; `HEAD` `200`; `Origin`/`Sec-Fetch-Site` cubiertos por `OrigenPanel`; verificación Argon2id en `hilos.en_hilo_argon2` (`argon2=True`); 5.º fallo (`ErrorBloqueoPin`) revoca todas las sesiones del administrador, borra cookie y renderiza sin menú, sin «Cerrar sesión» ni datos de estado; respuestas `400`/`422` sin eco de lo tecleado; plantilla libre de scripts/estilos/eventos en línea (cumple `CSP_PANEL` y Caddy).
- **Datos móviles · Migración 009, `dominio/pin.ts` y `repoPin.ts`:** `009_configuracion_local.sql` sincronizada con `migraciones.generado.ts`, tabla `configuracion_local` de fila única (`id = 1`) con `CHECK` de hex y pares NULL coherentes, más `borrado_pendiente.avisar` (`DEFAULT 1`, `CHECK (avisar IN (0, 1))`); `compararHashesPin` recorre los 64 caracteres con XOR sin cortocircuito; bloqueo de 5 fallos por 5 minutos persistido en SQLite, sin evaluar SHA-256 ni extender plazo durante bloqueo, reprogramando 5 minutos completos ante reloj atrasado o fechas ilegibles/incoherentes y conservando el bloqueo si la hora actual es ilegible; vencimiento y acierto reinician el contador a 0; `guardarPinCentro` conserva cualquier bloqueo vigente.
- **Datos móviles · `actualizadorCentro.ts`, `clienteContenido.ts`, `ProveedorActualizacion.tsx`, `reiniciarDispositivoLocal` y `sincronizador.reiniciarDispositivo` (salvo I1):** modo equipo del centro activado únicamente por `EXPO_PUBLIC_MODO_EQUIPO_CENTRO === '1'`, con cero red y cero escrituras fuera de ese valor; `If-None-Match`/`304` sin reescribir SQLite, `404` sin escribir PIN y consumiendo intervalo, errores sin consumir intervalo, sin `Authorization` ni datos del visitante; `reiniciarDispositivoLocal` elimina todas las sesiones (activas y cerradas, con cascada) en una sola transacción, conserva `configuracion_local` y el contenido vigente, purga versiones sin uso, vacía `aviso_borrado` y `ultimo_envio_correcto`, marca `avisar = 0` en los `borrado_pendiente` previos de HU14 (relectura atómica de `avisar` dentro de `prepararLimpiezaToken` evita avisos incluso ante un `DELETE` de HU14 en vuelo) y nunca envía `DELETE` al servidor por el reinicio; espera acotada de 20 s (`ESPERA_TRAS_ABORTO_MS`) ante `POST` abortados en vuelo.
- **Interfaz móvil (`ajustes.tsx`, `reiniciar-dispositivo.tsx`, `VistaReinicioDispositivo.tsx`, salvo I2 y M1–M3):** sección «Equipo del centro» visible solo con bandera `'1'` manteniendo HU14; PIN enmascarado (`secureTextEntry`, `maxLength={8}`, sin autocompletar ni autocorrección), borrado al verificar, salir o pasar a segundo plano y revocación del PIN validado al salir o pasar a segundo plano; vuelta a Bienvenida únicamente mediante `<Redirect href="/bienvenida" />` sin `reset` ni `replace` (O1 de CP-12); RN09 cumplido (sin consentimiento nunca se ofrece «Sincronizar antes de reiniciar» ni se usa red); RNF06 cumplido en contraste (tokens de `src/tema`, nunca texto blanco sobre verde, naranja, celeste, lima o amarillo; botón `acento` usa `#1A1A1A`), objetivos táctiles ≥ 48 pt (≥ 44 pt) sin alto fijo en textos ni botones y estados siempre con ícono + texto; RNF09 cumplido (ningún hash, sal ni PIN en textos, etiquetas ni registros).
- **Pruebas y vectores compartidos:** `api/pruebas/vectores_pin.json` (5 vectores) se lee y valida realmente en ambos lados (`api/pruebas/test_servicio_configuracion.py` y `movil/src/dominio/pin.test.ts`, `repoPin.test.ts`, `actualizadorCentro.test.ts`). Las pruebas existentes verifican lógica real contra PostgreSQL y SQLite (concurrencia, rollbacks, `charCodeAt` sin cortocircuito, relectura tras reabrir SQLite, cabeceras CSP/ETag), con las únicas brechas ligadas a I1 e I2.
- **Script E2E (`movil/scripts/e2e_reinicio_pin.mjs`):** lee el PIN desde `E2E_PIN_CENTRO` sin imprimirlo, no altera `configuracion_centro`, comprueba integridad de la sesión en PostgreSQL tras el reinicio local y `limpiarServidor()` ejecuta únicamente `DELETE FROM sesion_visita WHERE uuid_sesion = '${u}'` sobre el UUID v4 aleatorio creado por la propia ejecución; no puede borrar datos ajenos.
- **Reglas del repositorio y Git (`8587318..HEAD`):** los 7 commits están en español de Chile con tildes, prefijo `HU20:` y cuerpo descriptivo, sin `Co-Authored-By` ni atribución de IA; cero emojis en código, pruebas, mensajes y documentación; cero usos de `react-native-reanimated`; saltos de línea LF en todos los archivos del rango; sin exposición de `infra/.env` ni secretos.
