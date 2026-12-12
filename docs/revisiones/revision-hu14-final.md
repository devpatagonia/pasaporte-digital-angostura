# Revisión independiente · Tramo final HU14 (borrado de sesión, CU-11, CP-12, RNF09)

Alcance revisado: rango `b6cb2c3..HEAD` (commits `cbfe259`, `7edd4e9`, `b19d919`, `0716a69`, `b8e45b4`, `015daaf`; 33 archivos) e `infra/Caddyfile` (`request>uri delete`).

## Veredicto

**Apto con correcciones**: no hay hallazgos bloqueantes en el código de servidor, datos locales ni interfaz, pero existe una contradicción documental en infraestructura sobre el filtrado de `request>uri` en Caddy y algunos huecos menores de cobertura y consistencia.

## Hallazgos

### Bloqueante

Sin hallazgos bloqueantes.

### Importante

1. **Contradicción documental sobre `request>uri delete` en Caddy y ausencia de comprobación en `verificar_stack.ps1`**
   - **Ubicación:** `infra/README.md:130-132`, `infra/Caddyfile:23-25`, `infra/Caddyfile:36`, `api/README.md:366-367` e `infra/pruebas/verificar_stack.ps1:496-515`.
   - **Qué ocurre:** `infra/Caddyfile:36` agrega `request>uri delete` dentro de `log default { format filter { wrap json; fields { ... } } }`, directiva válida en Caddy v2 que suprime el campo `request.uri` en los registros de error (como un 502 de `reverse_proxy`) para evitar que quede el UUID de `DELETE /api/v1/sesiones/{uuid}`. Sin embargo, `infra/README.md:130-132` sigue afirmando lo contrario: que el filtro «borra la IP, el puerto y las cabeceras del cliente» y que «Un error 502 (API caída) queda así, con método, **ruta** y estado, sin IP». El comentario en `infra/Caddyfile:23-25` y `api/README.md:366-367` tampoco mencionan que el filtro elimina `request>uri`. Además, `infra/pruebas/verificar_stack.ps1` (`-ProbarCaidaApi`) solo prueba `GET /api/v1/salud` y busca direcciones IP en los logs de Caddy, sin comprobar la ausencia de `request.uri` ni de un UUID ante un 502 en `DELETE /api/v1/sesiones/{uuid}`.
   - **Escenario concreto que lo reproduce:** Recrear el contenedor `caddy` con el `infra/Caddyfile` vigente, detener el servicio `api`, enviar `DELETE https://<DIRECCION_SITIO>/api/v1/sesiones/<uuid>` y revisar `docker compose -f infra/docker-compose.yml logs caddy`. El registro JSON del 502 aparecerá sin `request.uri` (sin ruta), contradiciendo lo descrito en `infra/README.md:131-132`. A la inversa, si se prueba contra un contenedor `caddy` que aún no se recreó con el nuevo `Caddyfile`, un 502 sí incluiría la ruta con el UUID y `verificar_stack.ps1` no lo detectaría.
   - **Consecuencia:** Documentación inconsistente con la configuración real de privacidad (RNF09) y riesgo de confusión al ejecutar la verificación manual de Caddy en CP-12.
   - **Corrección sugerida:** Actualizar `infra/README.md:130-132`, el comentario de `infra/Caddyfile:23-25` y `api/README.md:366-367` para indicar que el filtro de Caddy también elimina `request>uri` (de modo que un 502 registra método y estado, sin ruta, IP ni cabeceras). Opcionalmente, ampliar `-ProbarCaidaApi` en `infra/pruebas/verificar_stack.ps1` para enviar una petición con un UUID de prueba y comprobar que ni el UUID ni `request.uri` aparecen en `logs caddy`. Antes de la prueba manual CP-12, recordar recrear `caddy` (`up -d --force-recreate caddy`) para que el filtro esté activo.

### Menor

1. **Asimetría ante fecha inválida del dispositivo al pasar por primera vez a fase `reconfirmar`**
   - **Ubicación:** `movil/src/sincronizacion/borradosPendientes.ts:94-95` (en contraste con `movil/src/sincronizacion/borradosPendientes.ts:55-58`).
   - **Qué ocurre:** Cuando un registro ya está en `reconfirmar` y `deps.ahora()` entrega una hora inválida, las líneas 55-58 comprueban `Number.isFinite(cuando.getTime())` antes de llamar a `cuando.toISOString()`, evitando lanzar una excepción y difiriendo el plazo completo de 5 minutos. En cambio, al recibir el primer `204` de una sesión con `registro_posiblemente_despachado === 1` y `registrada_en === null`, la línea 95 llama directamente a `cuando.toISOString()` sin validar `Number.isFinite(cuando.getTime())`.
   - **Escenario concreto que lo reproduce:** Inyectar `deps.ahora = () => 'hora-invalida'` sobre un borrado en fase `'pendiente'` con `registro_posiblemente_despachado = 1` y `registrada_en = null` cuyo primer `DELETE` devuelve `204`. `cuando.toISOString()` lanza `RangeError: Invalid time value`, el bloque `catch` (línea 106) asigna `reintentarEnMs ??= 0`, la fila permanece en fase `'pendiente'` y el sincronizador programa un reintento en 5 s en vez de diferir la reconfirmación.
   - **Consecuencia:** En producción `deps.ahora` usa `new Date().toISOString()`, por lo que el impacto práctico es muy bajo; solo ante un reloj o proveedor anómalo produciría un reintento temprano del primer `DELETE` (idempotente) en vez de diferir 5 minutos como en la rama ya protegida.
   - **Corrección sugerida:** Aplicar la misma guarda `if (Number.isFinite(cuando.getTime()))` antes de `programarReconfirmacion` en las líneas 94-97 y, si la fecha es inválida, diferir igualmente con `recordarReconfirmacion(PLAZO_RECONFIRMACION_MS)` y `continue`.

2. **Hueco de cobertura en la prueba de no exposición de la API para `422` y error previo a `borrar_sesion` con token/huella**
   - **Ubicación:** `api/pruebas/test_borrado_sesion.py:147-231`.
   - **Qué ocurre:** `test_canales_de_registro_api_no_exponen_uuid_token_ni_huella` comprueba 401, 429, 500 (forzado dentro de `borrar_sesion`) y 204, pero no ejercita `422` (un valor centinela mal formado en `{uuid}` junto con una cabecera `Authorization: Bearer <token>` válida) ni un error no controlado en `ErroresInesperados` (antes de `borrar_sesion`, p. ej. en `limitar_borrado`) cuyo mensaje de excepción incluya token y huella además del UUID. Por inspección de `api/app/errores.py:74-85` y `121-152`, el código actual sí protege esos casos, pero las pruebas no detectarían una regresión en la traducción de errores `422`.
   - **Escenario concreto que lo reproduce:** Si una modificación futura en `api/app/errores.py:traducir_errores` incluyera `error["input"]` en los mensajes de validación `422`, `test_borrado_sesion.py` seguiría pasando en verde.
   - **Consecuencia:** Menor cobertura ante regresiones en respuestas `422` o excepciones tempranas del endpoint `DELETE`.
   - **Corrección sugerida:** Agregar en `test_canales_de_registro_api_no_exponen_uuid_token_ni_huella` una solicitud `DELETE /api/v1/sesiones/uuid-invalido-centinela` con `Authorization: Bearer <token_ajeno>` verificando `422` y ausencia de la cadena centinela, token y huella en todos los canales.

3. **Huecos menores y comentario inexacto en las pruebas de integración de Bienvenida y migración 008**
   - **Ubicación:** `movil/src/pruebas/bienvenidaBorrado.test.tsx:138`, `movil/src/pruebas/bienvenidaBorrado.test.tsx:173-181` y `movil/src/datos/migraciones/migraciones.test.ts:288-355`.
   - **Qué ocurre:**
     - En `bienvenidaBorrado.test.tsx:138`, el comentario indica «A ya falló y B + C siguen pendientes», pero en ese instante la visita C aún tiene `evidencia_envio = 0` (solo se marca cuando el bucle avanza a C tras resolverse B), de modo que el resumen visible cuenta 1 pendiente (B), no 2.
     - Tras pulsar «Entendido» en `bienvenidaBorrado.test.tsx:175-181`, se comprueba la interfaz, pero no se verifica en SQLite que `aviso_borrado` quedó vacío mientras `borrado_pendiente` conserva la visita C; tampoco se cubre desde el botón «Entendido» de `Bienvenida` la llegada concurrente de un aviso nuevo (esto sí está cubierto en `repoBorrado.test.ts` y `ProveedorSincronizacion.test.tsx`).
     - En `migraciones.test.ts:288-355`, la prueba de la migración 008 no inserta otra clave distinta en `ajuste` (por ejemplo `sincronizacion.ultimo_envio_correcto`) para confirmar explícitamente que el `DELETE FROM ajuste WHERE clave = 'privacidad.resultado_borrado'` conserva el resto de los ajustes.
   - **Escenario concreto que lo reproduce:** Si alguien eliminara accidentalmente la cláusula `WHERE` del `DELETE FROM ajuste` en `008_avisos_borrado.sql`, las pruebas actuales de la migración 008 pasarían igual.
   - **Consecuencia:** Pequeños puntos ciegos de regresión en migración 008 e integración UI-SQLite, más un comentario engañoso para futuros mantenedores.
   - **Corrección sugerida:** Precisar el comentario en `bienvenidaBorrado.test.tsx:138`, añadir aserciones sobre `aviso_borrado` y `borrado_pendiente` tras pulsar «Entendido», y sumar una clave adicional en `ajuste` dentro de los casos de la migración 008 en `migraciones.test.ts`.

4. **Sección «Estructura» de `api/README.md` desactualizada para HU14**
   - **Ubicación:** `api/README.md:375-388`.
   - **Qué ocurre:** En el listado de módulos de `api/app/`, `rutas.py` (línea 381) no incluye `DELETE /sesiones/{uuid}` y falta listar `limite_borrado.py` (agregado y modificado en HU14).
   - **Escenario concreto que lo reproduce:** Comparar `api/README.md:378-390` con los archivos reales en `api/app/` y los cambios de `cbfe259`.
   - **Consecuencia:** Referencia de navegación del código incompleta en el README de la API.
   - **Corrección sugerida:** Actualizar la descripción de `rutas.py` y añadir la entrada de `limite_borrado.py` en la sección «Estructura» de `api/README.md`.

5. **Prefijo de los commits documentales transversales `b8e45b4` y `015daaf`**
   - **Ubicación:** Historial git (`b8e45b4` y `015daaf`) frente a `CLAUDE.md:26` y `GEMINI.md:29`.
   - **Qué ocurre:** Ambos commits usan el prefijo `Documentación:` en lugar de `HUxx:`. Son cambios transversales de reglas del repositorio (no asociados a una historia de usuario concreta), pero ni `CLAUDE.md` ni `GEMINI.md` explicitan una excepción de prefijo para commits documentales fuera de una HU (solo contemplan `HUxx:` y `Capturas de …`).
   - **Escenario concreto que lo reproduce:** Ejecutar `git log --oneline b6cb2c3..HEAD` y contrastarlo con la regla «Mensajes en español con prefijo `HUxx:`».
   - **Consecuencia:** Divergencia formal menor respecto a la convención escrita (sin impacto técnico; los 4 commits de HU14 sí llevan el prefijo `HU14:` correcto).
   - **Corrección sugerida:** No reescribir el historial (prohibido por `CLAUDE.md:33` y `GEMINI.md:29`). Si Gerald desea permitir ese prefijo para cambios transversales, añadir la aclaración en `CLAUDE.md` y `GEMINI.md` en una oportunidad futura, o anotarlo en la bitácora de `06_flujo_trabajo.md`.

## No verificado

- **TalkBack (Android) y VoiceOver (iOS/iPadOS):** no verificables sin dispositivo físico. En particular, debe comprobarse en Android que la primera aparición de `AvisoBorrado` (cuando el componente pasa de `null` a montarse con `accessibilityLiveRegion` y `accessibilityRole="alert"`) se anuncie de forma confiable, además de los reanuncios cuando cambia la cota manteniendo el mismo texto.
- **Disposición visual real de `Bienvenida` con `AvisoBorrado` a 640 dp y texto al 200 %:** Jest no ejecuta Yoga; `bienvenida.test.tsx` simula alturas estimadas. La ausencia de recortes, el comportamiento de `desplazarSoloSiDesborda` y la legibilidad en Android e iPad quedan para la prueba manual CP-12.
- **Caddy en ejecución y registros de 502 reales:** por instrucción explícita no se aplicó `infra/Caddyfile` al contenedor en ejecución ni se ejecutó `verificar_stack.ps1 -ProbarCaidaApi`. La efectividad efectiva de `request>uri delete` en `caddy:2.11.9-alpine` en vivo queda pendiente de comprobación al recrear Caddy.
- **Suite `pytest` contra PostgreSQL (`api/pruebas/test_borrado_sesion.py`):** no se ejecutó en esta sesión para no generar artefactos de respaldo innecesarios cuando los hallazgos de `api/` quedaron confirmados por inspección estática; se verificó la presencia de la guardia `pasaporte_pruebas` en `api/pruebas/conftest.py:22-98` y `api/app/bd.py:15-48`.
- **Resto de la suite completa de Jest, `tsc --noEmit`, ESLint, Prettier y Ruff:** fuera del alcance de ejecución puntual autorizado (solo se ejecutaron `movil/src/datos/migraciones/migraciones.test.ts` y `movil/src/pruebas/bienvenidaBorrado.test.tsx`: 2 suites, 19 pruebas en verde).

## Verificado sin hallazgos

- **API `DELETE /api/v1/sesiones/{uuid}` (`api/app/rutas.py`, `api/app/seguridad.py`, `api/app/servicio_sesiones.py`, `api/app/limite_borrado.py`, `api/app/modelos.py`):** autenticación `Bearer` de 32 bytes canónicos validada antes de consumir cupo; cabeceras ausentes o mal formadas responden `401` con `WWW-Authenticate: Bearer` sin consumir cuota; límite de 5 por credencial y 600 globales por ventana de 60 s con `Lock` y reloj monotónico devolviendo `429` y `Retry-After` entero positivo; bloqueo `FOR UPDATE` compartido entre `borrar_sesion` y `sesion_autenticada` (`POST /eventos`); borrado en cascada por claves foráneas existentes conservando versiones del catálogo central y sin escribir en `registro_auditoria`; idempotencia con `204` sin cuerpo; `api/openapi.json` coherente con el endpoint.
- **Protección de logs y errores de la API (`api/app/errores.py`, `api/app/panel/middlewares.py`, `api/app/principal.py`):** `ErroresInesperados` y `ErroresPanel` registran solo método, plantilla de ruta (o `[ruta sin plantilla]`, nunca la ruta cruda) y tipo de excepción sin relanzar a Uvicorn; `eliminar_sesion` captura excepciones y registra solo el nombre de clase respondiendo `500` genérico.
- **Migraciones SQLite 006, 007 y 008 (`movil/src/datos/migraciones/`):** `migraciones.generado.ts` coincide exactamente con los archivos `.sql`; `007_registro_despachado.sql` crea `registro_sesion_despachado` con cascada, migra `borrado_pendiente` preservando el orden y exige `CHECK ((fase = 'reconfirmar') = (reconfirmar_en IS NOT NULL))`; `008_avisos_borrado.sql` crea `aviso_borrado` con `AUTOINCREMENT` y sin identificadores de sesión (RNF09), traslada valores válidos de `privacidad.resultado_borrado` y retira la clave previa. Verificado además ejecutando `migraciones.test.ts` contra `node:sqlite` real.
- **Persistencia local, reintentos, reconfirmación, espera acotada y limpieza de SecureStore (`repoBorrado.ts`, `repoSincronizacion.ts`, `borradosPendientes.ts`, `sincronizador.ts`, `clienteApi.ts`, `ProveedorSincronizacion.tsx`):**
  - `borrarVisitaLocal` guarda `borrado_pendiente`, elimina la sesión en cascada, borra `sincronizacion.ultimo_envio_correcto` y ejecuta `purgarVersionesSinUso` (RN01) en una única transacción atómica, sin tocar `aviso_borrado`.
  - `crearRastreadorTransportes` acota a 20 s (`ESPERA_TRAS_ABORTO_MS`) la espera de transportes abortados (incluso con señal ya abortada) y resuelve limpiamente promesas, oyentes y temporizadores al llamar a `detener()`.
  - `borradosPendientes` persiste la marca `registro_sesion_despachado` antes del `POST`, respeta `Retry-After` (acotado a 300 s) ante `429`, rechaza respuestas inesperadas como `200` (portal cautivo) reintentando, programa reconfirmación a 5 min con temporizador independiente que no retrasa nuevas visitas, reprograma de forma segura ante retroceso de reloj o fecha corrupta, registra el resultado en `aviso_borrado` en la misma transacción que pasa a fase `'limpiar'` (idempotente), retira la clave de SecureStore y reanuda limpiamente tras cierres forzados sin dejar estados atascados en «pendiente» (incluida la pérdida del token en SecureStore).
  - `secuenciaRefresco` evita que un refresco rezagado pise resultados más recientes o restaure un aviso descartado; el descarte por cotas (`id_aviso <= hastaId*`) nunca elimina pendientes ni resultados llegados en paralelo.
- **Interfaz y accesibilidad RNF06 / RNF09 (`movil/src/ui/AvisoBorrado.tsx`, `movil/src/app/bienvenida.tsx`, `movil/src/ui/Boton.tsx`, `movil/src/tema/`):**
  - Objetivos táctiles: botón «Entendido» usa `Boton` con `minHeight: altoBoton` (48 pt >= 44 pt).
  - Contraste: texto normal `#1A1A1A` (~17,4:1), texto error `#B3261E` (~7,6:1) y texto del botón secundario `#3C6CB1` (~5,3:1) sobre `#FFFFFF`, todos >= 4,5:1; ningún texto blanco sobre verde, naranja, celeste, lima o amarillo.
  - Estado nunca solo por color: cada categoría lleva ícono decorativo (`accessible={false}`) más texto explícito en singular y plural; región `alert` con `accessibilityLiveRegion` (`assertive` ante fallos, `polite` en el resto) y `accessibilityLabel` limpia.
  - Escalado de texto: sin `allowFontScaling={false}`, sin `numberOfLines` ni alturas fijas en `AvisoBorrado`; `Bienvenida` usa `Pantalla` con `desplazarSoloSiDesborda` y mantiene «Comenzar recorrido» al pie sin bloquearlo.
  - RNF09: ningún UUID, token, cota interna (`hastaId*`, `id_aviso`) ni código HTTP aparece en texto visible, etiquetas accesibles ni anuncios (verificado además ejecutando `bienvenidaBorrado.test.tsx`).
- **Coherencia documental principal (`docs/especificacion/01_pantallas.md`, `02_datos_locales.md`, `05_api.md`, `06_flujo_trabajo.md`, `movil/README.md`):** describen con fidelidad el flujo de HU14, los riesgos aceptados (I3, M1, M1 de I6, ventana de 5 min, respaldos anteriores al borrado), `purgarVersionesSinUso`, las migraciones 006-008 y el procedimiento CP-12.
- **Reglas del repositorio en el rango `b6cb2c3..HEAD`:** cero líneas `Co-Authored-By` ni atribución de IA en los 6 commits; cero emojis en todo el diff; sin uso de `react-native-reanimated` en `movil/src/` (el paquete en `movil/package.json` es de la etapa 0 y no se importa); identificadores en español sin tildes; todos los 33 archivos modificados con saltos de línea LF; español de Chile con tildes en textos y documentación.
