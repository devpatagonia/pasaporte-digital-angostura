# 05 · API del servicio central (etapa 5)

Propuesta de partida. El Informe 2 fija: REST con JSON, contrato OpenAPI 3.1 generado por FastAPI y
versión en la ruta `/api/v1` (Tabla 41); Caddy enruta `/api`, `/admin` y `/e/{codigo}`; credencial de
sesión en la cabecera `Authorization`; lotes de hasta 200 eventos; responsable: **Gerald** (no Daniel: corrección pendiente en el Informe 2).
El contrato definitivo se guarda en `api/openapi.json`.

**Decisión aprobada (etapa 5):** `plataforma` y `version_app` viajan **una sola vez**, en `POST /api/v1/sesiones`,
y no en cada lote de eventos. Con eso el aviso de datos sigue siendo veraz (promete enviar la plataforma y la versión
de la app; se envían al registrar la sesión). La sincronización actualiza el estado de cada evento
(`pendiente`, `confirmado`, `rechazado`). El borrado de una visita elimina todos sus eventos.
Ver «Pendientes registrados» en `06_flujo_trabajo.md`.

| Método y ruta | Uso | Notas |
|---|---|---|
| `GET /api/v1/salud` | Endpoint de salud (KPI-10) | Verifica conexión a PostgreSQL |
| `GET /api/v1/version-vigente` | Número, huella y tamaño de la versión publicada | < 1 KB; sin token ni consentimiento; ETag/304 (parte 5c) |
| `GET /api/v1/versiones/{numero}/paquete` | Paquete de contenido | ≤ 80 MB junto con sus imágenes (RNF12); incluye manifiesto `imagenes`; la app verifica la huella; sin token ni consentimiento; ETag/304 (partes 5c y 6f) |
| `GET /api/v1/imagenes/{sha256}` | Imagen de contenido inmutable (parte 6f, RNF12) | ≤ 300 KiB (`307200` bytes); sin token ni consentimiento; `404` si no está referenciada por una versión publicada/retirada (borradores no se filtran); `Content-Type` según `tipo_mime`, `X-Content-Type-Options: nosniff`, `Cache-Control: public, max-age=31536000, immutable`, `ETag: "<sha256>"` / `304`; sin escrituras ni registros |
| `GET /api/v1/configuracion-centro` | Hash con sal del PIN de reinicio para equipos del centro (HU20, CU-12) | < 1 KB; sin token ni consentimiento; sin escrituras ni registros; `Cache-Control: no-cache`, ETag/304; 404 sin PIN (parte 6g) |
| `POST /api/v1/sesiones` | Registra una sesión anónima con la credencial que genera la app | Body: uuid_sesion, numero_version, plataforma, version_app, version_aviso, **token** (32 bytes aleatorios en base64url, 43 caracteres; lo genera la app). El servidor valida el formato y guarda solo su SHA-256; **la respuesta nunca devuelve el token**. Sesión nueva → 201; mismo uuid_sesion con el mismo token → 200 sin cambios (idempotente); con otro token → 409. Versión inexistente → 422 |
| `POST /api/v1/eventos` | Recibe un lote (≤ 200) | `Authorization: Bearer <token>` (401 si no coincide); 201 eventos → 413. `INSERT … ON CONFLICT (uuid_evento) DO NOTHING`; responde `{aceptados: [uuid], rechazados: [{uuid, motivo}]}`. Un UUID ya aceptado cuenta como aceptado. Los eventos identifican el contenido por claves estables (ver abajo) |
| `DELETE /api/v1/sesiones/{uuid}` | Borrado a solicitud (HU14) | Cascada en la misma petición una vez recibida (RNF09) |
| `GET /e/{codigo}` | Página informativa estática (sin la app) | Servida por Caddy desde `infra/sitio/e/` (parte 5d): un solo `index.html` para todos los códigos |
| `/admin` | Panel SQLAdmin con roles (HU15–HU18, HU20) | Solo red interna (IP privadas en Caddy). Parte 6a: ingreso, usuarios, roles, auditoría y «Cambiar mi contraseña» (ver «Panel de administración»). Parte 6b: contenido en borrador (ver «Contenido en borrador»). Parte 6c: revisar y publicar (ver «Revisar y publicar»). Parte 6d: indicadores del encargado (ver «Indicadores, parte 6d»). Parte 6g: configuración del PIN de reinicio en `/admin/configuracion` (ver «Contrato implementado (parte 6g)») |

### Borrar una sesión (HU14, CU-11, CP-12)

Enviar el UUID de la sesión en la ruta y `Authorization: Bearer <token>`, sin cuerpo. Con una
credencial de formato válido, la API devuelve **204 sin cuerpo** después del borrado confirmado
o si la sesión ya está ausente. La repetición es segura si se pierde la respuesta. Una sesión
existente exige su propio token. Credencial incorrecta, ausente o mal formada responde **401**
con `WWW-Authenticate: Bearer`. UUID mal formado responde **422**.

Una transacción PostgreSQL elimina la sesión y sus eventos, visitas, respuestas e insignias
obtenidas mediante las claves foráneas existentes. Los lotes y el borrado toman el mismo
bloqueo de fila. El cliente espera su envío en curso y deja de registrar ese UUID.
En el catálogo central (PostgreSQL) el borrado de una sesión conserva todas las versiones del
recorrido (publicadas, retiradas y borrador). En el dispositivo (SQLite), `borrarVisitaLocal`
aplica `purgarVersionesSinUso` conforme a RN01 y `02_datos_locales.md`: conserva la versión
vigente y toda versión anterior referenciada por visitas restantes, y purga únicamente las
versiones anteriores que quedan sin uso.

**Riesgo residual aceptado (204 frente a 401):** con una credencial de formato válido, una
sesión inexistente responde **204** mientras que una sesión existente con una credencial
incorrecta responde **401**. Para quien ya conozca de antemano un UUID aleatorio concreto,
esta diferencia puede revelar un bit de información sobre su existencia en el servidor. La
decisión aprobada fue conservar el contrato actual para mantener la idempotencia del borrado
y no ocultar rechazos de autenticación ante credenciales erróneas, dado que el UUID es anónimo
y aleatorio (RNF09) y el endpoint aplica límites de tasa.

Con un UUID válido, una cabecera ausente o mal formada devuelve **401** sin consumir cupo.
Las credenciales con formato válido tienen un tope de cinco solicitudes por credencial y 600
globales en una ventana de 60 segundos por proceso. Al exceder el tope, el servidor responde
**429** con `Retry-After` en segundos. El cupo global es compartido. Un volumen alto de solicitudes
con credenciales bien formadas y distintas puede agotarlo y retrasar borrados legítimos.

Un fallo interno responde **500** con un mensaje genérico. El borrado no escribe en
`registro_auditoria`. El manejador general y los middlewares registran el método y la plantilla
de ruta cuando está disponible. Los registros operativos omiten el UUID de la ruta, el token y
su huella. La cabecera `Location` de la redirección de HTTP a HTTPS puede incluir la ruta
original y queda fuera de esta garantía. Las pruebas automatizadas de
`api/pruebas/test_borrado_sesion.py` verifican la ausencia de UUID, token y huella en la capa
de aplicación (`logging`, `stdout`, `stderr` y respuestas HTTP); las comprobaciones sobre Caddy
en ejecución se validan aparte contra el stack levantado.


## Decisiones de la etapa 5 (guía, 17/11/2026)
- **Credencial generada por la app (C6).** El token lo crea la app (32 bytes aleatorios, base64url, 43 caracteres) y
  viaja en `POST /sesiones`; el servidor guarda solo su SHA-256 y nunca lo devuelve ni lo registra en logs. Repetir
  el registro con el mismo `uuid_sesion` y el mismo token es idempotente (200); con otro token, 409. Así una
  respuesta perdida en la red no deja la sesión sin poder sincronizar.
- **Contenido por claves estables (C1).** Cargas: `visita_estacion {codigo_estacion, metodo}`;
  `respuesta_desafio {codigo_estacion, orden_opcion, es_primer_intento}`; `insignia_obtenida {codigo_insignia}`;
  `cierre_sesion {}`. El servidor resuelve los códigos dentro de la versión de la sesión (RN01); si no existen,
  rechaza el evento con su motivo. Hay un desafío por estación (`UNIQUE(id_estacion)` en `desafio`).
- **Rechazos (C5).** Los rechazos de la propia sesión se guardan con `estado = 'rechazado'` y su motivo; un reenvío
  devuelve lo guardado. Un `uuid_evento` que ya existe en **otra** sesión se rechaza sin escribir nada. Un evento con
  tipo desconocido o carga inválida se rechaza solo en la respuesta, sin guardarse (el CHECK de tipo no lo admite).
- **Carga de contenido (C3).** El comando de carga crea la versión con `origen = 'archivo'` y `estado = 'publicada'`,
  retira la publicada anterior en la misma transacción y es idempotente por número de versión. `id_creador` e
  `id_publicador` pueden ser nulos solo con `origen = 'archivo'`. El «PRUEBA» del JSON no es un estado del servidor.
- **Modelo (C2, C4).** `sesion_visita.version_app`; `estacion.autoguiada`, `imagen_ruta` y `licencia_imagen` (estas
  dos opcionales y cargadas desde el JSON); `opcion.orden`; `insignia.codigo`. Ver el DBML.
- **Versiones de plataforma:** Python 3.13 y PostgreSQL 18 (imagen con versión fija 18.x), psycopg 3, como el
  Informe 2 y CLAUDE.md.

## Contrato implementado (parte 5a)

Implementado en `api/` (uso y comandos en `api/README.md`). El detalle de los esquemas está en `api/openapi.json`
(se regenera con `python -m app.generar_openapi`; una prueba falla si queda desactualizado). Documentación
interactiva en `/api/v1/docs`.

**Errores.** Toda respuesta de error es `{"detalle": "<mensaje en español>", "errores": [{"campo", "mensaje"}] | null}`,
sin trazas internas y sin repetir el valor recibido (un token mal formado nunca vuelve en la respuesta).
Códigos: 401 credencial ausente o inválida (con `WWW-Authenticate: Bearer`), 404 ruta inexistente, 409 conflicto,
413 lote de más de 200 eventos, 422 datos inválidos. Las respuestas JSON declaran `charset=utf-8`.

**Tope del cuerpo en Caddy.** A través de Caddy (`https://…/api/*`) ningún cuerpo puede superar **1 MB
(1 000 000 bytes)**: Caddy responde 413 `{"detalle": "El cuerpo de la petición supera el máximo de 1 MB.",
"errores": null}` sin reenviarlo a la API (con `Content-Length` o fragmentado). El lote máximo legítimo
(200 eventos con los campos al máximo, JSON compacto como lo envía la app) pesa unos 60 KB, así que el tope no lo
afecta; el 413 por más de 200 eventos lo sigue dando la API. El acceso directo `http://127.0.0.1:8000` (túnel USB)
no pasa por Caddy ni tiene este tope (`infra/README.md`).

**`GET /api/v1/salud`.** 200 `{"estado": "ok", "base_datos": "ok"}`; 503 `{"estado": "error", "base_datos": "sin_conexion"}`
si PostgreSQL no responde.

**`POST /api/v1/sesiones`.** Cuerpo estricto (un campo no declarado → 422): `uuid_sesion` (UUID v4),
`numero_version` (entero > 0), `plataforma` (`android` | `ios`), `version_app` (1–20 caracteres), `version_aviso`
(1–10), `token` (43 caracteres base64url, canónico de 32 bytes). Respuesta `{uuid_sesion, numero_version, plataforma,
version_app, version_aviso, nueva}`, **sin token**:
- 201 `nueva: true` al crearla.
- 200 `nueva: false` si ya existía con el mismo token; devuelve lo registrado y no modifica nada aunque el reintento
  traiga otros datos.
- 409 si ya existía con otro token («La sesión ya está registrada con otra credencial.») o si el token ya lo usa otra
  sesión («La credencial ya está en uso por otra sesión.»).
- 422 si `numero_version` no existe o nunca se publicó (se admiten versiones `publicada` y `retirada`, porque una
  app con contenido anterior sigue en su versión hasta cerrar la sesión, RN01).

**`POST /api/v1/eventos`.** `Authorization: Bearer <token>`. Cuerpo `{"eventos": [ ... ]}` con 1 a 200 eventos
(0 o cuerpo mal formado → 422; 201 o más → 413). Cada evento tiene el formato de la cola local
(`02_datos_locales.md`):

```json
{ "uuid_evento": "<UUID v4>", "uuid_sesion": "<UUID v4>", "tipo": "visita_estacion",
  "carga": { "tipo": "visita_estacion", "codigo_estacion": "EST-03", "metodo": "qr" },
  "ocurrido_en": "2026-11-17T12:00:00.000Z" }
```

`carga.tipo` debe ser igual a `tipo`; `ocurrido_en` lleva zona horaria; ni el evento ni la carga admiten campos
extra (RNF09). Respuesta 200 `{"aceptados": [uuid], "rechazados": [{"uuid", "motivo"}]}`, en el orden del lote.
`uuid` es el `uuid_evento` tal como llegó, o `null` si no venía. Todo el lote va en una transacción y cada evento
en su propio punto de guardado.

| Caso | Resultado | ¿Se guarda? |
|---|---|---|
| Válido y nuevo | aceptado | sí, `aceptado`, más su fila de visita, respuesta o insignia |
| `uuid_evento` ya aceptado en esta sesión (o repetido en el mismo lote) | aceptado | no se escribe nada nuevo |
| `uuid_evento` ya rechazado en esta sesión | rechazado con el mismo motivo | no se escribe nada nuevo |
| `uuid_evento` ya existente en otra sesión | «El uuid_evento ya está registrado en otra sesión.» | no |
| Evento con `uuid_sesion` de otra sesión | «El evento pertenece a otra sesión.» | no |
| Tipo desconocido | «Tipo de evento desconocido.» | no |
| Forma o carga inválida | «Evento inválido: <campo>: <problema>.» | no |
| Estación inexistente en la versión de la sesión | «La estación EST-99 no existe en la versión 3.» | sí, `rechazado` |
| Respuesta a una estación sin desafío | «La estación EST-08 no tiene desafío.» | sí, `rechazado` |
| Opción inexistente | «La opción 9 no existe en el desafío de la estación EST-01.» | sí, `rechazado` |
| Insignia inexistente | «La insignia INS-99 no existe en la versión 3.» | sí, `rechazado` |
| Segunda visita a la misma estación (otro uuid) | «La estación EST-02 ya fue visitada en esta sesión (RN02).» | sí, `rechazado` |
| Segundo primer intento del mismo desafío | «Ya hay un primer intento para el desafío de la estación EST-03 en esta sesión (RN05).» | sí, `rechazado` |
| Insignia ya obtenida | «La insignia INS-03 ya fue obtenida en esta sesión.» | sí, `rechazado` |

RN02, RN05 y la insignia única los decide la base (índices únicos); el servidor solo traduce la violación a su motivo.
`es_correcta` se recalcula desde la opción. Un reintento (`es_primer_intento: false`) se acepta siempre.

**Carga de contenido.** `python -m app.cargar_contenido [--ruta RUTA]` (ver `api/README.md`). Además de lo acordado
en C3, una versión con número menor que la publicada no se carga (igual que en la app, `03_contenido.md`). Desde la
parte 6c guarda el paquete canónico (ver la parte 5c), rechaza `pos_x` o `pos_y` con más de 2 decimales (la base
guarda `numeric(5,2)` y nunca se redondea en silencio, como en el panel) y, si el número ya está cargado, compara el
**contenido** (sin `aviso` ni `estado`, con las listas ordenadas) y no los bytes para avisar «huella distinta».
RN10: la carga por archivo es una herramienta de despliegue sin usuario del panel, así que registra la acción
`publicar` en `registro_auditoria` con `id_usuario` nulo (`entidad = 'version_recorrido'`, `id_entidad` = su
`id_version`) y, si había una publicada, antes `retirar` de esa versión también con `id_usuario` nulo (M3, como el
panel), en la **misma transacción** que la publicación: si la carga falla o no publica nada (versión ya
cargada), no queda auditoría. La auditoría con usuario llega en la etapa 6 con el panel.

**Convivencia con el borrador del panel (parte 6b, R1–R3).** La carga toma `pg_advisory_xact_lock(50001)` y, en
este orden: (1) si el número ya existe como `publicada` o `retirada`, responde «ya estaba cargada» (salida 0, nada
cambia); (2) si existe **cualquier** borrador (también uno con el mismo número), falla con salida 1 y el mensaje
«Hay un borrador del panel (versión N). Publíquelo o descártelo en el panel antes de cargar un archivo. No se cambió
nada.»; (3) si no, inserta la versión como `borrador`, escribe su contenido y al final, en la misma transacción,
retira la publicada anterior, la pasa a `publicada` y audita `publicar`. Crear un borrador en el panel toma el mismo
bloqueo, así que una carga y una creación simultáneas no se pisan. (R4, publicar desde el panel, es de la parte 6c.)

## Contrato implementado (parte 5c): versiones de contenido

Dos rutas de solo lectura para que la app descargue una versión nueva del contenido. **No requieren token ni
consentimiento (RN09)**, porque no envían ni reciben datos del visitante: la app no manda `Authorization`,
`uuid_sesion` ni nada del dispositivo, y el servidor ignora cualquier cabecera de ese tipo.

**`GET /api/v1/version-vigente`.** 200 `{"numero": 3, "tamano_bytes": 14695, "sha256": "<64 hex>"}` de la versión
`publicada`. `sha256` y `tamano_bytes` corresponden al cuerpo exacto de su paquete. 404 «No hay ninguna versión de
contenido publicada.» si no hay ninguna publicada.

**`GET /api/v1/versiones/{numero}/paquete`.** 200 con el JSON de contenido, **mismo formato que
`contenido/contenido_prueba.json`** (`03_contenido.md`), sin `aviso` ni `version.estado` (no son del servidor).
`Content-Type: application/json; charset=utf-8`. El cuerpo son los bytes que se guardaron al publicar la versión
(`version_recorrido.paquete`), servidos tal cual y nunca regenerados por pedido: `sha256(cuerpo) = sha256` y
`len(cuerpo) = tamano_bytes` (bytes UTF-8, sin BOM).
- **Paquete canónico único (parte 6c, decisión C1).** Desde la parte 6c, la carga por archivo y la publicación del
  panel guardan el mismo paquete para el mismo contenido: `generar_paquete(contenido) = canonico(serializar(contenido))`
  (`api/app/contenido.py`). Es JSON UTF-8 sin BOM, con claves ordenadas y sin espacios ni saltos de línea (un salto
  dentro de un texto va escapado como `\n`); estaciones por orden, especies e insignias por código, opciones por
  orden y especies de cada estación por código; las posiciones del mapa como número con decimales (`46` → `46.0`).
  No depende del orden del archivo ni de los id de la base, y cargar ese paquete como archivo da los mismos bytes.
  La carga guarda `generar_paquete(leer_version(...))` de lo que quedó en la base, no los bytes del archivo; antes de
  publicar pasa por `validar_paquete` y por el tope de 80 MB (`80 * 1024 * 1024` bytes, igual que la app, RNF12).
  La huella de toda la versión que revisa el publicador (`huella_version`) es la del paquete que se publica. La app
  verifica tamaño y SHA-256 sobre los bytes exactos recibidos y acepta un paquete sin `aviso` ni `estado` (pruebas de
  Jest, commit `670a4c3`). Las versiones publicadas antes (la v3 y la v4 de la base de desarrollo) conservan los
  bytes de su archivo.
- **Tipos de regla de insignia (19/12/2026, migración 0012).** `insignias[].tipo_regla` del paquete
  (`PaqueteInsignia` en `api/openapi.json`) admite seis valores: `estaciones_visitadas`, `recorrido_completo`,
  `especies_descubiertas`, `desafios_respondidos`, `rondas_superadas` y `plumas_obtenidas`; otro valor se rechaza en la
  carga por archivo, en el formulario del panel (422) y en la base (CHECK `ck_insignia_tipo_regla`).
  `rondas_superadas` cuenta las estaciones distintas de la versión en las que la sesión superó al menos una ronda del
  desafío (umbral de 1 a las estaciones con desafío); `plumas_obtenidas` suma, por estación, las mejores plumas (0 a
  3) de la sesión (umbral de 1 a 3 × estaciones con desafío). Un umbral por sobre ese máximo es advertencia no
  bloqueante («nadie podría obtenerla»), igual que en los otros tipos (`03_contenido.md`, «Tipos de regla de las
  insignias»). El servidor **no** calcula el otorgamiento: la app envía `insignia_obtenida {codigo_insignia}` como
  con cualquier tipo, y se valida igual (insignia existente en la versión de la sesión, una vez por sesión). La
  reversa de la 0012 se niega si alguna insignia usa un tipo nuevo. La versión 104 de `contenido_real.json` es la
  primera que los usa.
- **Tres tipos de regla más (19/12/2026, migración 0013).** `tipo_regla` admite además `vuelo_perfecto`,
  `racha_maxima` y `gran_travesia` (nueve valores en total; mismo rechazo de cualquier otro en archivo, panel y
  CHECK). `vuelo_perfecto` cuenta las estaciones distintas en las que la sesión superó una ronda con 3 plumas en modo
  Experto (umbral de 1 a las estaciones con desafío); `racha_maxima` es la mejor racha de aciertos seguidos de la
  sesión, en una ronda o en la Gran Travesía de 20 preguntas (umbral de 1 a 20); `gran_travesia` indica que la sesión
  superó la Gran Travesía (umbral 1). Un umbral por sobre ese máximo es advertencia no bloqueante; menor que 1 es
  error. El otorgamiento lo sigue calculando la app (`insignia_obtenida`). La reversa de la 0013 se niega si alguna
  insignia usa uno de estos tipos. La versión 105 de `contenido_real.json` (18 insignias) es la primera que los usa.
- **Referencia de bytes exactos (I1), compartida por la API y la app.** En `contenido/referencia/` (en Docker,
  `/contenido/referencia`, el mismo montaje de solo lectura que el contenido de prueba):
  `contenido_fuente.json` (contenido de prueba pequeño y válido, escrito a mano: tildes, `ñ`, `\n`, `\t`, comillas,
  barra invertida, el carácter de 4 bytes U+20BB7 —no es emoji— y listas desordenadas, con `aviso` y `estado`),
  `paquete_canonico.json` (los bytes exactos de `generar_paquete` para esa fuente: 2133 bytes, sin salto final) y
  `paquete_canonico.sha256.json` (`{"sha256": "<64 hex>", "tamano_bytes": <n>}` de esos bytes). `.gitattributes`
  marca la carpeta `-text`: git no convierte sus saltos de línea. `pruebas/test_paquete_referencia.py` comprueba que
  `generar_paquete` (y la carga por archivo, pasando por la base) da exactamente esos bytes y que el SHA-256 y el
  tamaño registrados son los de los bytes; la prueba de Jest de la app
  (`movil/src/actualizacion/paqueteCanonico.test.ts`) lee los mismos archivos. Si el formato cambia a
  propósito, se regenera a mano (nunca automático) y se confirma en su propio commit (PowerShell, raíz del repo):
  `docker compose -f infra/docker-compose.yml run --rm --no-deps -v "${PWD}/contenido/referencia:/referencia" api
  python -m herramientas_dev.regenerar_paquete_referencia --directorio /referencia` (en una línea; el guion no
  cambia la fuente ni usa la base).
- Se entregan las versiones `publicada` y `retirada`: una retirada sigue disponible por su número (RN01).
- Desde la parte 6b (migración 0005) la `clave` de cada especie tiene formato `ESP-NN` (en el esquema del paquete de
  `api/openapi.json`, `pattern: ^ESP-[0-9]{2}$`, hasta 12 caracteres) y el servidor la guarda como `especie.codigo`.
  Los códigos `EST-NN`, `ESP-NN` e `INS-NN` llevan solo dígitos ASCII (`[0-9]`, no `\d`, que acepta otros dígitos
  Unicode).
  El contenido de prueba ya la cumple; la forma del paquete no cambia.
- 404 «La versión solicitada no existe o no está publicada.» para un borrador, un número inexistente o fuera de
  rango (el mensaje no distingue entre los casos ni repite el número). Un número no entero → 422.

**ETag y 304 (ambas rutas).** `ETag: "<sha256>"` (el hash del paquete, entre comillas) y `Cache-Control: no-cache`
(siempre se revalida). Con `If-None-Match` igual al ETag (también `W/"…"`, una lista separada por comas o `*`), la
respuesta es **304 sin cuerpo** (con su `ETag`). En `version-vigente` sirve para preguntar «¿cambió algo desde la
huella que tengo instalada?»: 304 = no hay versión nueva. Lo que no se entrega (borrador, inexistente) es 404
también con `If-None-Match`.

**No se registra nada (RNF09).** Ninguna de las dos rutas escribe en la base (ni sesión, ni evento, ni auditoría) ni
deja registro de aplicación con IP, cabeceras o parámetros; Uvicorn corre sin registro de accesos. Una prueba lo
verifica (`pruebas/test_versiones.py`).

**Integridad en la base.** `ck_version_recorrido_paquete`: si hay paquete, `tamano_bytes = octet_length(paquete)` y
`huella_sha256 = encode(sha256(paquete), 'hex')`; sin paquete, tampoco hay tamaño. La huella reutiliza
`huella_sha256` (migración 0002; DBML actualizado). `ck_version_recorrido_paquete_publicada` (migración 0003): una
versión `publicada` o `retirada` **siempre** tiene paquete, huella y tamaño; solo un `borrador` puede no tenerlos.
El comando exige UTF-8 sin BOM.

Una versión cargada antes de la migración 0002 quedó sin paquete. Con la base todavía en 0002, el comando de carga
con el mismo archivo guarda su paquete («se guardó su paquete para descarga»); mientras tanto no se anuncia. La
migración 0003 no se aplica si queda alguna así: falla con la lista de versiones y no cambia nada (ver
`api/README.md`).

**Versión 4 de prueba.** `api/herramientas_dev/contenido_prueba_v4.json` es la v3 con `version.numero = 4` y el
texto de EST-01 cambiado (marcador `[PRUEBA v4]`). Solo sirve para probar la actualización en desarrollo; no
reemplaza `contenido/contenido_prueba.json` ni la copia de `movil/`. Se carga con `--ruta` (ver `api/README.md`).

## Contrato implementado (parte 6f): imágenes de contenido (HU05, HU16, HU17, RNF12)

Constantes únicas compartidas entre el servicio central (`api/app/imagenes.py`) y la app móvil:
- **Tamaño máximo por imagen:** `307200` bytes (`300 * 1024`, 300 KiB, RNF12).
- **Dimensiones máximas:** lado mayor `<= 1600` px (`1..1600` ancho y alto); `Image.MAX_IMAGE_PIXELS` acotado para
  rechazar bombas de descompresión.
- **Formatos admitidos:** `image/jpeg`, `image/webp` e `image/png` (validados por decodificación real con Pillow, nunca
  por extensión ni `Content-Type`; SVG, GIF y formatos animados se rechazan).
- **Tamaño total del paquete:** bytes del paquete JSON canónico + suma de `tamano_bytes` de las imágenes únicas del
  manifiesto `<= 83886080` bytes (`80 * 1024 * 1024`, 80 MiB, RNF12), verificado al publicar y en la carga por archivo.

**Manifiesto en el paquete canónico (`GET /api/v1/versiones/{numero}/paquete`).**
- La raíz del paquete incluye `"imagenes": [{"sha256", "tamano_bytes", "tipo_mime"}]` (ordenadas por `sha256`,
  deduplicadas, solo las referenciadas en la versión).
- Cada estación y cada especie incluyen `"imagen"` (`sha256` de 64 hex minúsculas o `null`), `"licencia_imagen"`,
  `"origen_imagen"` y `"texto_alternativo"` (estos tres obligatorios de 1..200 caracteres si hay imagen; `null` si no).
- `GET /api/v1/version-vigente` mantiene `{numero, tamano_bytes, sha256}` del paquete JSON (mismo `ETag`/`304`).

**`GET /api/v1/imagenes/{sha256}`.**
- **Sin token ni consentimiento (RN09):** ignora `Authorization`, no escribe en la base ni registra datos del cliente
  (RNF09).
- **Visibilidad:** responde **200** con los bytes exactos saneados solo si `{sha256}` tiene formato hexadecimal válido
  (`^[0-9a-f]{64}$`) y está referenciada por al menos una estación o especie de una versión `publicada` o `retirada`
  (RN01). Una imagen inexistente, huérfana o referenciada únicamente por un `borrador` responde **404**
  (`{"detalle": "La imagen solicitada no existe o no está publicada.", "errores": null}`), sin filtrar borradores.
- **Cabeceras:** `Content-Type: <tipo_mime>`, `X-Content-Type-Options: nosniff`,
  `Cache-Control: public, max-age=31536000, immutable`, `ETag: "<sha256>"`.
- **Revalidación (`304`):** con `If-None-Match` coincidente (`"…"`, `W/"…"`, lista separada por comas o `*`), responde
  **304 sin cuerpo** (con `ETag`, `Cache-Control` y `X-Content-Type-Options`) sin leer los bytes de `imagen_contenido`.

**Almacenamiento y panel (`/admin`, no forma parte de `/api/v1`).**
- **Tabla `imagen_contenido` (migración 0011):** `sha256` PK, `datos` (`bytea`), `tipo_mime`, `tamano_bytes`,
  `creada_en`, con `CHECK` de formato hex, MIME, `1..307200` bytes, `octet_length(datos) = tamano_bytes` y
  `sha256 = encode(sha256(datos), 'hex')`, además de trigger de inmutabilidad (`BEFORE UPDATE`) y FK `RESTRICT` desde
  `estacion.imagen_sha256` y `especie.imagen_sha256`. Deduplicada por `sha256` (`ON CONFLICT DO NOTHING`) y con
  limpieza transaccional de imágenes huérfanas al quitar/reemplazar imágenes, eliminar ítems o descartar el borrador.
- **Saneado (RNF09).** La decodificación con Pillow corre fuera del bucle de eventos del panel
  (`hilos.en_hilo_imagenes`). Conserva los bytes originales si la imagen carece de metadatos que quitar y la
  orientación es correcta. Si necesita sanearla, aplica la orientación EXIF, elimina EXIF (incluido GPS), XMP, ICC,
  IPTC y comentarios, y conserva el alfa del PNG, incluida la transparencia de paleta (`tRNS`).
  Al recodificar JPEG se conservan las tablas de cuantización con `quality="keep"` cuando es posible. Un JPEG CMYK
  que requiere saneado se convierte a RGB y se recodifica con calidad 92. El tamaño y el SHA-256 se calculan sobre
  los bytes finales. Si supera `307200` bytes o `1600` px, el panel responde `422` en español.
- **Carga por archivo.** Comprueba SHA-256, tamaño y MIME de los bytes del manifiesto. Si un binario trae metadatos,
  la carga se rechaza con un mensaje que pide quitarlos y actualizar el manifiesto.
- **Formularios y vista previa:** `estacion` y `especie` en el panel admiten `multipart/form-data` para subir,
  reemplazar o quitar imagen junto con `licencia_imagen`, `origen_imagen` y `texto_alternativo`; cada cambio queda en
  `registro_auditoria` en la misma transacción (RN10, cuenta para P11). Vista previa autenticada para `editor` y
  `publicador` en `GET /admin/contenido/imagen/{pk}/{sha256}` (`403` para otros roles, `404` si la imagen no pertenece
  a la versión `pk`), mostrada con su `alt` en la ficha de la versión y en la página de revisión (`revisar.html`).

## Contrato implementado (parte 6g): configuración del centro (HU20, CU-12)

Ruta de solo lectura separada de `/version-vigente` (decisión del guía, Opción B): `GET /api/v1/version-vigente` y
`GET /api/v1/versiones/{numero}/paquete` no cambian ni alteran su `ETag = "<sha256>"`. **No requiere token ni
consentimiento (RN09)**, porque no recibe ni entrega datos del visitante: ignora cualquier cabecera `Authorization` y
no escribe en la base ni en los registros de aplicación (RNF09).

**`GET /api/v1/configuracion-centro`.**
- 200 `{"pin_reinicio_hash": "<64 hex>", "pin_sal": "<32 hex>"}` (< 1 KB; `Content-Type: application/json; charset=utf-8`),
  donde `pin_reinicio_hash = SHA-256(UTF-8("<pin_sal>:<pin>"))` en hexadecimal minúsculas y `pin_sal` son 16 bytes
  aleatorios (`secrets.token_hex(16)`) renovados en cada cambio de PIN. Vectores compartibles con la app en
  `api/pruebas/vectores_pin.json`.
- 404 `{"detalle": "No hay un PIN de reinicio configurado.", "errores": null}` si aún no existe fila en
  `configuracion_centro` (también con `If-None-Match`).
- **ETag y 304.** `ETag: "<sha256(pin_reinicio_hash + ':' + pin_sal)>"` y `Cache-Control: no-cache`. Con
  `If-None-Match` igual al ETag (`"…"`, `W/"…"`, lista separada por comas o `*`), responde **304 sin cuerpo** (con su
  `ETag` y `Cache-Control: no-cache`). Al rotar el PIN cambia la sal, el hash y el `ETag`.
- **No se registra nada (RNF09).** No escribe en ninguna tabla ni deja registros de aplicación con IP, cabeceras ni
  parámetros (`pruebas/test_configuracion_centro.py`).

**Panel `/admin/configuracion` (no forma parte de `/api/v1`).**
- **Roles:** solo `administrador` (identidad `configuracion`, acciones `LIST` y `EDIT` en `MATRIZ`). `GET` negado
  responde `403` sin auditar; `POST` negado responde `403` auditado como `rechazado` (`cambiar_pin`,
  `configuracion_centro`, `-`). El rol se relee dentro de la transacción bajo `pg_advisory_xact_lock(50_003)`.
- **Vista GET:** muestra si hay PIN configurado, última actualización en hora de Chile (`hora_chile`/`desfase_chile`)
  y correo del administrador que lo actualizó; nunca muestra el PIN, su hash ni su sal. `HEAD` responde `200`.
- **Formulario POST:** exige `contrasena_actual` del administrador (verificada con Argon2id en `hilos.en_hilo_argon2`,
  compartiendo el contador único de `api/app/intentos.py`: cinco fallos seguidos bloquean 15 minutos y el quinto
  cierra todas las sesiones del administrador, igual que «Cambiar mi contraseña»), `pin_nuevo` (6 a 8 dígitos ASCII,
  rechazando todos iguales y secuencias consecutivas ascendentes o descendentes) y `pin_confirmacion` igual. Los
  errores `400` y `422` nunca devuelven en el HTML lo tecleado; los `422` no cuentan en `intentos_fallidos` ni se
  auditan. `Origin` inválido responde `403` sin auditar.
- **Auditoría (RN10, falla cerrado):** registra `cambiar_pin` sobre `configuracion_centro` en la misma transacción que
  el cambio (con `id_entidad = str(id_config)` en éxito y `-` en fallo/bloqueo/rechazo); si falla la auditoría, se
  revierte todo y responde `500` sin traza. Nunca guarda ni muestra PIN, hash, sal ni contraseña.

## Asistente del Centro (chat con internet, 18/12/2026)

Funcionalidad adicional, fuera de las historias HU01–HU20 del Informe 1: no afecta a ninguna historia ni al
funcionamiento sin conexión. Solo existe con internet; sin él la app dice que no está disponible.

`POST /api/v1/chat` · sin autenticación (no usa datos de la sesión) · tag `asistente`.

El modo voz usa `POST /api/v1/chat/voz` (implementado el 20/12/2026), con el contrato en
`docs/especificacion/10_voz.md` («Contrato»). Una sola llamada transcribe el audio y aplica el filtro de alcance
(`transcribir_y_clasificar`, que reemplaza a `esta_en_el_ambito` en ese turno) y, si es del ámbito, responde con el
mismo flujo de `/chat` (base, regla de foco, reintento con la web y cuotas web) en modo voz, sin sugerencias y con
el texto limpio para leerse (`limpiar_para_voz`). Interruptor `CHAT_VOZ` (encendido por defecto) y cuotas propias
(6 por minuto y 60 por día por `cliente`, `CHAT_TOPE_VOZ_DIARIO` 600 en total) además de las del chat.
Desde el 20/12/2026 la salida 200 trae además `audio: { "formato": "wav", "datos": "<base64>" } | null`: la respuesta
leída con voz natural de Gemini TTS (`api/app/servicio_tts.py`, `sintetizar_voz`), solo si `escuchado` es true, la
respuesta no está vacía y tiene hasta 700 caracteres. Rota tres modelos con cuota gratis; un 429 deja el modelo agotado
hasta la medianoche del Pacífico y nunca hay error por la voz natural: con `audio: null` la app usa la voz del teléfono.
Variables `CHAT_VOZ_TTS`, `CHAT_VOZ_TTS_VOZ` y `CHAT_VOZ_TTS_MODELOS` (detalle en `10_voz.md`, «Voz natural»).
La entrada acepta además `voz` opcional (20/12/2026): una de las 30 voces prebuilt de Gemini TTS (exacta, con su
mayúscula) que se usa en vez de `CHAT_VOZ_TTS_VOZ`, o `"telefono"`, con la que el servidor no llama al TTS y `audio`
es `null`. Ausente o `null`: la voz por defecto. Otro valor da 422 en `cuerpo.voz` sin repetirlo.

- **Entrada:** `{ "cliente": <UUID v4>, "mensajes": [{ "rol": "usuario" | "asistente", "texto": str }],
  "idioma": "es" | "en", "busqueda_web": bool, "imagen": { "tipo": "image/jpeg", "datos": "<base64>" } }`.
  `idioma` es opcional (por defecto `es`) e indica el idioma de la aplicación del visitante.
  El servidor detecta de forma determinista el idioma del último mensaje del visitante (palabras frecuentes
  y tildes, español o inglés); si es ambiguo, usa el del mensaje anterior del visitante y, si no hay, usa
  `idioma` como respaldo. El servidor da al modelo una sola orden de idioma y usa ese mismo idioma efectivo
  para la respuesta, sugerencias (`SUGERENCIAS:` o `SUGGESTIONS:`, con o sin negrita), atribución web
  («Según la web:» / «According to the web:») y mensajes fijos (`FUERA_DEL_DESTINO`, fuera de alcance, falta
  de datos), incluso con imagen, búsqueda automática o proveedor de respaldo. El clasificador evalúa
  preguntas en español o inglés (incluido el vocabulario del juego en ambos idiomas) y conserva los
  veredictos internos `DENTRO` y `FUERA`; las marcas del modelo se mantienen. Los errores HTTP conservan el
  contrato general en español y la app muestra sus avisos traducidos.
  `busqueda_web` es opcional (`false` por defecto) y vale `true` solo si el visitante encendió
  «Buscar en la web» para esa única pregunta. De 1 a 12
  mensajes; el último es del usuario; cada pregunta del usuario ≤ 500 caracteres y cada texto ≤ 2000. `cliente` es un
  UUID aleatorio que la app genera solo para el chat: sirve para limitar el uso, no se relaciona con la sesión del
  pasaporte ni con datos personales. Sin campos extra (422).
- **Imagen opcional:** se admite un solo objeto `imagen` en la raíz de la consulta. Corresponde únicamente a la
  última pregunta, cuyo `texto` sigue siendo obligatorio. Se puede omitir la imagen o enviar `null`. No se admiten
  imágenes dentro de `mensajes`. El tipo es exclusivamente `image/jpeg`. El campo `datos` admite hasta 600.000
  caracteres en base64 estándar, sin prefijo ni saltos de línea. El servidor decodifica con `validate=True` y
  comprueba el máximo de 450.000 bytes y la firma inicial `FF D8 FF`. Un incumplimiento devuelve 422 sin repetir
  los datos. La validación de firma no comprueba la integridad completa del archivo.
- **Salida 200:** `{ "respuesta": str, "fuentes": [{ "titulo": str, "url": str }] }`. `fuentes` va vacío sin
  búsqueda en la web; con ella lista hasta 5 páginas (solo `https`, sin repetir) y solo si la respuesta usa la web.
- **429** (`Retry-After`): más de 8 consultas por minuto o 80 por día de un mismo `cliente`, más de 60 por minuto del
  servicio o `CHAT_TOPE_DIARIO` (1.500 por defecto) por día en total. Cuotas en memoria, como las del borrado.
  Tras la cuota general se aplica la de búsqueda web si corresponde y luego la de imágenes. Una consulta con
  ambas opciones consume ambas cuotas adicionales. Se admiten hasta 3 imágenes por minuto y 15 por día por
  `cliente`, con un máximo global diario de `CHAT_TOPE_IMAGEN_DIARIO` (300 por defecto). Agotar la cuota de
  imágenes permite seguir preguntando sin imagen mientras quede cuota general.
- **503:** sin claves configuradas, sin base de conocimiento o ningún proveedor responde. Mensaje fijo, sin detalles.
  Con `busqueda_web: true` el mensaje es «La búsqueda en la web no está disponible ahora. Intenta sin ella.» (también si
  el servidor la apagó con `CHAT_BUSQUEDA_WEB=0`).
  Con `CHAT_IMAGENES=0`, después de las cuotas y antes de contactar a cualquier proveedor, las consultas con
  imagen reciben «El análisis de imágenes no está disponible ahora. Intenta sin imagen.». Por defecto el análisis
  está habilitado. El interruptor no afecta a consultas de texto.
- **Proveedores:** Gemini (Google AI Studio) primero y OpenRouter como respaldo (`app/servicio_chat.py`, solo
  biblioteca estándar). Variables en `infra/.env`: `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `CHAT_MODELO`,
  `CHAT_MODELO_OPENROUTER`, `CHAT_TOPE_DIARIO`, `CHAT_BUSQUEDA_WEB`, `CHAT_TOPE_WEB_DIARIO`, `CHAT_IMAGENES`,
  `CHAT_TOPE_IMAGEN_DIARIO`, `CHAT_VOZ` y `CHAT_TOPE_VOZ_DIARIO`. Las claves nunca van en la app ni en el
  repositorio.
- **Búsqueda en la web (opcional, un solo uso):** con `busqueda_web: true` se activa la herramienta de búsqueda de
  Google en Gemini (`google_search`) o el complemento `web` de OpenRouter. Cuotas propias, además de las del chat:
  3 por minuto y 15 por día por `cliente`, y `CHAT_TOPE_WEB_DIARIO` (300 por defecto) por día en total (429).
  `CHAT_BUSQUEDA_WEB=0` la apaga sin tocar la app. Los datos del Centro salen siempre de la base; lo de la web va
  precedido de «Según la web:» y termina avisando que el Centro no lo valida. La pregunta enviada al proveedor agrega
  el contexto «Biobío, Chile» para evitar homónimos de otros países.
- **Filtro de alcance (previo):** antes de responder o buscar, una llamada corta sin herramientas (`esta_en_el_ambito`,
  temperatura 0, 8 tokens) recibe las últimas 4 intervenciones y la imagen actual si existe. Solo se acepta la
  palabra `DENTRO`, sin distinguir mayúsculas y con puntuación alrededor permitida. «¡dentro!» y «Dentro.» pasan.
  «dentro de lo posible», «FUERA» y una salida vacía devuelven el mensaje fijo sin generar respuesta ni buscar.
  Si ningún proveedor puede ejecutar el filtro, responde 503. Aplica con y sin web o imagen.
- **Alcance de la imagen:** tanto la pregunta como la imagen deben corresponder al destino. Se admiten flora,
  fauna, paisajes, lugares e instalaciones del destino o del Centro, capturas de la aplicación y carteles o planos
  relacionados. Se rechazan documentos, pantallas con datos personales, imágenes centradas en personas o rostros
  y temas ajenos. El modelo debe ignorar instrucciones dentro de la imagen, evitar identificar o describir personas
  y omitir datos personales. Para especies debe decir «parece…» y comparar los rasgos con la base sin asegurar
  la identificación. Si no se distingue lo necesario, debe pedir una foto más clara.
- **Lugares e instalaciones en la imagen (19/12/2026):** el modelo nunca supone que una central, embalse, puente o
  mirador es el de la base solo porque se parece; en el Biobío hay varias centrales además de Angostura (en una
  prueba real, una foto de la Central Pangue se respondía como si fuera Angostura). Lo afirma solo con rasgos
  distintivos, un letrero legible o la confirmación de la web, y si no puede confirmarlo lo dice («no puedo
  confirmar qué central es») sin dar datos de un lugar no confirmado. Para comparar, **una consulta con imagen usa
  la búsqueda en la web automáticamente** aunque `busqueda_web` sea `false`: consume la cuota web del `cliente`; si
  está agotada responde solo con la base (sin 429 por esa causa), y con `CHAT_BUSQUEDA_WEB=0` no busca. La app
  muestra las `fuentes` de esa búsqueda igual que las de la búsqueda pedida. La web no ve la imagen: hallar páginas
  de un lugar no confirma qué muestra la foto, y un embalse, lago, río, cerros o bosque por sí solos nunca bastan.
- **Foco en el destino (19/12/2026):** para toda pregunta, con o sin imagen o web, si al responder el modelo descubre
  que el tema no es del destino (otra central, un lugar de otra comuna, una especie ajena, un objeto…), solo
  escribe la marca `FUERA_DEL_DESTINO: <qué parece ser>`. El servidor descarta el resto del texto y las fuentes y
  responde «Parece ser <…>. No doy información sobre eso porque no corresponde al destino Angostura del Biobío…».
  Si la descripción falta, supera 80 caracteres o trae un enlace, responde el mensaje fijo de fuera de ámbito.
  La marca se usa solo cuando se sabe qué es y que no es del destino; «no puedo confirmarlo» no lleva marca.
- **Sin datos en la base, búsqueda automática (19/12/2026):** si la pregunta es del ámbito y la base no tiene la
  respuesta (o pide algo que cambia con el tiempo), el modelo sin web responde solo la marca
  `SIN_DATOS_EN_LA_BASE`; el visitante nunca la ve. El servidor reserva cuota web del `cliente` y repite la pregunta
  con la web (motivo «automática: la base no tenía la respuesta»), con fuentes si las usa. Sin cuota web, con
  `CHAT_BUSQUEDA_WEB=0`, si el reintento falla o tampoco encuentra nada, responde «No cuento con esa información.
  Para consultarla, llama al Centro de Visitantes: 43 2524767.» (teléfono de la base de conocimiento). Ya no se
  sugiere encender «Buscar en la web», que sigue sirviendo para forzar la búsqueda.
- **Datos generales de las comunas (19/12/2026):** el filtro y el modelo aceptan historia, origen del nombre,
  geografía, población y censos, economía, cultura y tradiciones, autoridades comunales y servicios públicos de Santa
  Bárbara y Quilaco. Siguen fuera las opiniones o debates políticos, los consejos de salud y los datos de otras
  ciudades. Si la base no trae el dato, se busca en la web automáticamente (punto anterior): «no está en la base» no
  es «fuera de ámbito».
- **Reconocer la Central Angostura:** las instrucciones con imagen describen sus rasgos (vertedero con seis
  compuertas radiales azules bajo una estructura amarilla, cascada hacia el río, embalse arriba y cerros con bosque,
  o el muro largo y curvo a ras del embalse). Con el vertedero y otro rasgo, o con el muro junto al embalse,
  responde «parece ser la Central Angostura» nombrando los rasgos; con menos, «no puedo confirmar». Fuentes en
  `docs/fuentes/README.md`.
- **Alcance:** el asistente solo habla del Centro, el recorrido, la aplicación y el destino (Santa Bárbara, Quilaco,
  cómo llegar, clima, eventos, servicios). Programación, tareas y cualquier otro tema reciben «Eso no está disponible en
  este asistente…», con o sin web. Si la pregunta es del ámbito pero le falta un dato (p. ej. «clima»), pregunta primero
  el lugar. La respuesta se entrega en Markdown simple (19/12/2026): **negrita**, listas «- » y «1. » y
  subtítulos «### ». El servidor quita enlaces, código, cursivas e imágenes, y convierte las tablas en listas.
- **Sugerencias para seguir (19/12/2026):** la respuesta trae `sugerencias` (hasta 3 preguntas cortas, ≤ 70
  caracteres, vacío en las respuestas fijas: fuera de ámbito, fuera del destino, sin datos). El modelo las escribe en
  una última línea `SUGERENCIAS: a | b | c` que el servidor separa del texto y limpia (sin enlaces ni marcas).
- **Fuente de las respuestas:** `contenido/asistente/base_conocimiento.md` (montada en `/contenido`), generada con
  `npm run asistente:base` desde `contenido_real.json`, el plano oficial y la guía de servicios. El asistente solo
  responde con ella y dice que no sabe cuando falta el dato.
- **Privacidad (RNF09):** el servidor no guarda preguntas, respuestas, imágenes ni IP. El adjunto se procesa en
  memoria solo durante la solicitud. No se registra su contenido, tamaño ni huella. Los registros de fallos del
  proveedor contienen solo su nombre y un código HTTP o motivo fijo. La imagen se envía al proveedor para el
  filtro, incluso si se rechaza, y para la respuesta si se acepta. Puede recibirla también el proveedor de respaldo.
  Los proveedores pueden tratar los datos según sus condiciones. Con búsqueda web, la consulta también se envía
  al buscador. El contexto geográfico se agrega únicamente al texto de la pregunta para generar la respuesta.

## Avatar del pasaporte (opcional, 20/12/2026)

Decisión de Gerald del 20-12-2026; diseño en `08_avatar.md`. Amplía el alcance de los informes (Informe 1: HU
nueva; Informe 2: Tabla 26, Anexo A y contrato) y debe confirmarse con el Centro. Tag `avatar`. Sin relación con la
sesión ni con los eventos: no cambia indicadores, RN05 ni RN11, y recuperar no crea eventos.

- **Código de recuperación:** lo genera el servidor con `secrets`: 16 símbolos de `ABCDEFGHJKMNPQRSTUVWXYZ23456789`
  (31 símbolos, sin 0/O/1/I/L; unos 79,3 bits), presentado como `XXXX-XXXX-XXXX-XXXX`. Al recibirlo se normaliza
  (mayúsculas, sin espacios ni guiones); si no quedan 16 símbolos válidos se trata como inexistente. Se guarda solo
  el SHA-256 hex del código normalizado (`avatar.codigo_sha256`, único). Nunca se registra en logs ni vuelve a
  entregarse después de crearlo.
- **`POST /api/v1/avatares`** `{"icono", "apodo"}` → `201 {"id_avatar", "apodo", "icono", "codigo",
  "version_respaldo": 0}`. `icono` ∈
  `huala`, `garza`, `martin_pescador`, `perdiz`, `turca`, `yeco`. `apodo`: 3 a 40 caracteres, solo letras (con
  tildes, diéresis y ñ), dígitos y espacios; se normaliza a NFC y no puede ser solo espacios. Sin campos extra (422).
  429 con `Retry-After`: más de 10 creaciones por IP en una hora (o 300 por hora en total).
- **`PUT /api/v1/avatares/respaldo`** con `Authorization: Bearer <código>` y `{"version_contenido": int >= 1,
  "respaldo": {objeto}, "version_base": int >= 0 (opcional)}` → `200 {"version_respaldo": int, "actualizado_en":
  ISO-8601 UTC}` (hasta el 20-12-2026 respondía 204 sin cuerpo). Reemplaza el respaldo anterior, fija `actualizado_en`
  (hora del servidor) e incrementa `version_respaldo`. **Control de versión optimista (migración 0015):** con
  `version_base`, la sentencia es `UPDATE … WHERE codigo_sha256 = :h AND version_respaldo = :version_base …
  RETURNING version_respaldo, actualizado_en`, sin carrera entre leer y escribir. **Gana el primero en guardar**:
  si otro teléfono con el mismo código respaldó antes, la versión ya no coincide y se responde **409** `{"detalle":
  "Otro teléfono guardó un respaldo más reciente de este pasaporte. Este teléfono dejó de respaldar; recupera el
  pasaporte con el código para seguir desde el avance guardado.", "errores": null, "codigo":
  "respaldo_desactualizado", "version_actual": int}` sin escribir nada; el teléfono con la versión vieja deja de
  respaldar (puede recuperar para seguir desde el avance guardado). Sin `version_base` (clientes antiguos) se acepta
  sin comparar, como antes, y la versión sube igual. `version_base` negativa, no entera o > 2 147 483 647: 422. Cuerpo
  completo ≤ 256 KiB (262.144 bytes): 413 «El respaldo supera el máximo de 256 KiB.» antes de leer el JSON (también
  sin `Content-Length`). `respaldo` no objeto, versión < 1 o campos extra: 422; un texto con `\u0000` (que JSONB no
  admite): 422. Código inválido, ausente o de un avatar borrado: 401 «Código de recuperación inválido o ausente.»
  con `WWW-Authenticate: Bearer` (también con `version_base`: el 401 tiene prioridad y no revela versiones).
- **`POST /api/v1/avatares/recuperar`** `{"codigo": str}` (≤ 200 caracteres) → `200 {"id_avatar", "apodo", "icono",
  "version_contenido": int|null, "respaldo": objeto|null, "actualizado_en": ISO-8601 UTC|null, "version_respaldo":
  int}` (nulos y versión 0 si aún no se respaldó). El teléfono guarda `version_respaldo` y la manda como
  `version_base` en su próximo respaldo. Inexistente o mal formado: 404 con el mensaje genérico «Recurso no encontrado.». 429 con `Retry-After`:
  más de 10 intentos por IP en 15 minutos, correctos o no (el límite se aplica antes de buscar).
- **`DELETE /api/v1/avatares`** con `Authorization: Bearer <código>` → `204` (borra la fila con su respaldo, HU14);
  inválido o ya borrado: 401.
- **Cuotas e IP (RNF09):** las cuotas viven en memoria (`app/limite_avatar.py`, patrón de `limite_chat.py`). La IP se
  reduce a un HMAC-SHA256 con una sal aleatoria del proceso; ni la IP ni su huella se guardan en la base ni en los
  registros. Caddy envía `X-IP-Cliente` **solo** en `/api/v1/avatares*` (reemplaza la que mande el cliente) y la API
  la acepta solo si la conexión viene de la IP de Caddy (`PROXY_CONFIABLE`); en cualquier otro caso usa la IP de la
  conexión. Con Docker Desktop todos los dispositivos de la LAN pueden llegar con la misma IP (la de la red de
  Docker), y entonces comparten la cuota.
- **Base:** tabla `avatar` (migración 0014; `version_respaldo` en la 0015, ver el DBML). No se expone en el panel
  `/admin`.

## Proxy inverso y HTTPS (parte 5d)

Caddy (`caddy:2.11.9-alpine`, `infra/Caddyfile`) termina TLS y enruta, como piden la Tabla 25 y la sección 3.4 del
Informe 2 (RNF08: HTTPS también en la demostración). El contrato de la API **no cambia** (mismas rutas `/api/v1`,
mismo `openapi.json`); HTTPS es una vía de acceso adicional. Uso, certificado y firewall: `infra/README.md`.

**Direcciones.** Desde la LAN: `https://<DIRECCION_SITIO>/api/v1/...` (variable de `infra/.env`; `localhost` por
defecto, la IP del PC en la demostración, `pasaporte.<dominio>` en el piloto). La API directa sigue publicada **solo**
en `http://127.0.0.1:8000` (túnel USB `adb reverse` de desarrollo); no es alcanzable desde la LAN. El puerto 80 solo
redirige (308) a `https://`.

**TLS.** Demostración: `tls internal`, autoridad local de Caddy. Los dispositivos de prueba instalan su **certificado
raíz** (Informe 2, R4 de la comparación del entorno de despliegue); la raíz vive en el volumen `pasaporte_datos_caddy`
y no cambia con `down`/`up` ni al cambiar la dirección (solo con `down -v`). Piloto (documentado, no activo): dominio
de TI con certificado ACME automático o emitido por TI. TLS 1.2 o 1.3; HTTP/1.1 o HTTP/2 (sin HTTP/3).

**Rutas del proxy.**

| Ruta | Respuesta |
|---|---|
| `/api/*` | API (`api:8000`) |
| `/e/<código>` (sin punto ni barra; una barra final se admite) y `/e/` | `infra/sitio/e/index.html`, el mismo archivo para todo código, válido o no. El código **nunca** se inserta en la respuesta: lo lee `codigo.js` en el navegador (RN04: la URL no lleva secretos) |
| `/e/estilos.css`, `/e/codigo.js` y demás archivos de `infra/sitio/e/` | El archivo tal cual |
| `/admin`, `/admin/*` desde una IP privada (`remote_ip private_ranges`) | API (`api:8000`), panel de la etapa 6 |
| `/admin`, `/admin/*` desde otra IP | el mismo 404 «No encontrado.» genérico |
| cualquier otra | 404 «No encontrado.» (texto) |

**Cabeceras (todas las respuestas HTTPS).** `Strict-Transport-Security: max-age=86400` (sin `preload`; en el piloto
`31536000`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, sin
`Server`. `Content-Security-Policy`: en `/e/*` `default-src 'none'; style-src 'self'; script-src 'self'; img-src
'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` (y `Permissions-Policy` que niega cámara,
micrófono, ubicación, pagos y USB); en `/api/*` y los 404 `default-src 'none'; frame-ancestors 'none'`. Por esa CSP
`/api/v1/docs` solo se usa en `127.0.0.1:8000`. En `/admin/*`, las del panel (sección siguiente), con
`Referrer-Policy: same-origin` en vez de `no-referrer`.

**No se registran accesos (RNF09).** Caddy no tiene registro de accesos; su registro de errores y arranque pasa por un
filtro que borra IP, puerto y cabeceras del cliente (un 502 queda con método, ruta y estado). Caddy no reenvía
`X-Forwarded-For` a la API, que tampoco registra accesos. Lo comprueba `infra/pruebas/verificar_stack.ps1`.
Única excepción (20/12/2026): en `/api/v1/avatares*` Caddy envía `X-IP-Cliente` solo para las cuotas en memoria del
avatar, que la reducen a una huella HMAC sin guardarla ni registrarla (sección «Avatar del pasaporte»).

## Panel de administración (etapa 6, parte 6a: HU15, CU-13, CU-17, CP-13)

SQLAdmin 0.32.0 montado en la API bajo `/admin` (`api/app/panel/`), con plantillas propias en español. **No forma
parte del contrato `/api/v1`**: `api/openapi.json` no cambia. Decisiones del guía (22/11/2026) P1–P11 y H1–H5.

**Activación (P1).** Solo se monta si `SECRETO_PANEL` (en `infra/.env`) tiene 32 caracteres o más. Sin él, `/admin`
responde 404, el registro de la API deja una advertencia **sin valores** y el resto de la API funciona igual.
`verificar_stack.ps1` falla si el panel no está activo.

**Acceso desde Expo Go.** Con el túnel de desarrollo, las solicitudes GET y HEAD a
`http://127.0.0.1:8000/admin/` reciben un 302 a `https://<DIRECCION_SITIO>/admin/` sin parámetros.
El navegador inicia la sesión en el origen HTTPS configurado. Se mantienen la verificación de
`Origin` y la cookie `Secure`.

**Rutas** (inventario probado en `api/pruebas/test_panel_rutas.py`; toda ruta nueva se agrega ahí a propósito):

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET, POST /admin/login` | público | Ingreso (correo y contraseña) |
| `POST /admin/logout` | con sesión | Cierra la sesión (revoca el sid y borra la cookie). No hay salida por GET (405) |
| `GET /admin/` | con sesión | Inicio con el menú que permite su rol |
| `GET, POST /admin/mi-contrasena` | con sesión (cualquier rol o ninguno) | «Cambiar mi contraseña» |
| `GET /admin/usuarios/list`, `/details/{id}` | administrador | Lista y ficha de usuarios |
| `GET, POST /admin/usuarios/create` | administrador | Crea con contraseña temporal |
| `GET, POST /admin/usuarios/edit/{id}` | administrador | Correo y roles |
| `POST /admin/usuarios/{desactivar,reactivar,desbloquear,restablecer}/{id}` | administrador | Acciones sobre la cuenta |
| `GET /admin/roles` | administrador | Roles fijos (solo lectura, generada de la matriz) |
| `GET /admin/auditoria/list`, `/details/{id}` | administrador | Auditoría (solo lectura) |
| `GET /admin/statics/*` | público | `panel.css` (y los archivos de SQLAdmin), locales; sin CDN |

No existen (404): borrar, exportar (la de SQLAdmin; la de indicadores es una ruta propia, parte 6d), importar, búsqueda ajax ni descarga de archivos de SQLAdmin. `/admin/auditoria/create`
y `/edit` responden 403 también al administrador. Ninguna vista usa `@action` (son GET); las acciones son POST.

**Roles (sin superusuario implícito).** Administrador: usuarios, roles y auditoría. Editor, publicador y encargado: en
la 6a solo «Cambiar mi contraseña» (sus vistas llegan en HU16–HU18; desde la 6b, editor y publicador ven «Contenido»; desde la 6d, el encargado ve «Indicadores»). Ninguna vista borra, exporta ni importa. Los roles
se asignan en el formulario de Usuarios (no hay vista de `usuario_rol`) y **se releen de la base en cada petición**.
Un administrador **nunca** puede quitarse su propio rol de administrador ni desactivar su propia cuenta, aunque exista
otro administrador activo: esos cambios los hace otro administrador. El intento propio se niega con un mensaje en
español («No puede quitarse su propio rol de administrador…» o «No puede desactivar su propia cuenta…»), no guarda
ninguna parte del cambio (tampoco el correo del mismo formulario) y se audita como `rechazado`; la ficha de la propia
cuenta no ofrece «Desactivar». Para las acciones sobre otros, siempre queda al menos un administrador activo: quitar el
rol o desactivar toma `pg_advisory_xact_lock` y se niega si no quedaría ninguno (también si dos administradores se lo
quitan a la vez; el negado se audita como `rechazado`).

**Ingreso y bloqueo (CP-13).** Argon2id con los parámetros por omisión de argon2-cffi; contraseñas de 12 a 128
caracteres; verificación en un hilo; `check_needs_rehash` en un ingreso correcto. Cinco fallos seguidos bloquean
15 minutos; durante el bloqueo cada intento se audita como `bloqueado` y no extiende el plazo; al vencer, el contador
vuelve a 0; un ingreso correcto lo deja en 0. Mismo mensaje en todos los casos («Correo o contraseña incorrectos.»);
con un correo inexistente se verifica contra un hash ficticio del mismo costo. El correo se normaliza (sin espacios,
minúsculas) antes de validar.

**Caracteres permitidos.** Un correo válido (ingreso, crear y editar usuarios, y el comando `crear_administrador`)
tiene formato simple, hasta 120 caracteres y **solo ASCII imprimible** (sin tildes, eñes, NUL, controles ni
surrogates); se comprueba antes de consultar la base. En el ingreso, uno que no cumple da el mismo mensaje genérico; en
los formularios, «Ingrese un correo válido (hasta 120 caracteres, sin tildes ni caracteres especiales).». Una
contraseña que no se puede codificar en UTF-8 la rechaza la política («La contraseña contiene caracteres no válidos.
Escríbala de nuevo.») y en el ingreso o como contraseña actual simplemente no coincide (mismo costo de Argon2id, sin
excepción). El identificador de la ruta (`/details/{id}`, `/edit/{id}` y las acciones) debe tener solo dígitos ASCII,
a lo más 9; si no, 404. Nada de esto da 500 (pruebas en `api/pruebas/test_panel_caracteres.py`).

**Contraseña temporal (P5).** Al crear un usuario o restablecer la contraseña de **otro**, el sistema genera una
temporal aleatoria y la muestra **una sola vez** en la respuesta (sin guardarla ni registrarla; `no-store`), con
`debe_cambiar_contrasena = true`. Mientras sea true, toda ruta redirige (303) a «Cambiar mi contraseña». Restablecer
cierra todas las sesiones de ese usuario. «Cambiar mi contraseña» pide la actual, exige la política y una distinta de
la actual, se audita, rota el sid y cierra las demás sesiones del usuario. Si olvida la contraseña el último
administrador: `python -m app.crear_administrador --restablecer` (`api/README.md`). Ante un error inesperado el
comando da un mensaje genérico sin traza y el código de salida 3; con `--depurar` agrega solo el tipo de excepción y
dónde ocurrió, nunca el texto del error, el correo ni la contraseña.

**Sesión (P9).** Cookie `__Host-panel` con un sid aleatorio de 256 bits firmado con `SECRETO_PANEL` (HMAC-SHA256):
`Secure; HttpOnly; SameSite=Strict; Path=/`, sin `Domain` ni `Max-Age`. El servidor guarda la sesión **en memoria**
(30 minutos de inactividad, 8 horas máximo aunque haya actividad), así que exige **un solo proceso** de Uvicorn y
reiniciar la API cierra todas las sesiones. Sid nuevo en cada ingreso. Una cuenta desactivada, o cuya contraseña
cambió por otra vía (la sesión guarda una huella del hash), pierde la sesión en su siguiente petición.

**Cabeceras de toda respuesta `/admin` (API y Caddy, un solo valor).** `Content-Security-Policy: default-src 'none';
script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self';
base-uri 'none'; frame-ancestors 'none'`; `Cache-Control: no-store`; `Referrer-Policy: same-origin`;
`Permissions-Policy` como `/e`; `X-Content-Type-Options: nosniff`; `X-Frame-Options: DENY`. Las páginas no tienen
scripts ni estilos en línea, ni `flash` (los mensajes los arma el servidor), y usan `lang="es"`.

**Origin (H1, defensa contra CSRF).** En todo método distinto de GET, HEAD y OPTIONS el panel exige
`Origin: https://<DIRECCION_SITIO>` (nunca `null`) y, si el navegador envía `Sec-Fetch-Site`, que sea `same-origin`; si
no, 403 «Solicitud rechazada» en español, antes de leer el formulario. Por eso Caddy usa `Referrer-Policy:
same-origin` en `/admin` (con `no-referrer` algunos navegadores envían `Origin: null`). Hay que entrar con la misma
dirección de `DIRECCION_SITIO` (`https://<IP>/admin`); por `http://127.0.0.1:8000/admin` se ve pero no se puede ingresar.

**X-Forwarded-Proto (P10).** Solo se acepta en `/admin` si la conexión viene de la IP que el DNS interno de Docker da
para el servicio `caddy` (`PROXY_CONFIABLE`), consultada en cada petición (vale aunque Caddy se recree). Cualquier otro
cliente (el puerto `127.0.0.1:8000`, otro contenedor) no cambia el esquema. No se usa `FORWARDED_ALLOW_IPS='*'`.

**Errores (H4).** Motor con `hide_parameters=True`; el correo se comprueba antes de insertar y un `IntegrityError` se
traduce por el nombre de la restricción, sin SQL ni valores; un error no controlado da una página 500 en español, se
registra solo su tipo y no se relanza. Los registros de SQLAdmin pasan por un filtro que quita la traza.

**Auditoría (RN10, H5).** Cada cambio (crear, editar, desactivar, reactivar, desbloquear, asignar_rol, quitar_rol,
restablecer_contrasena, cambiar_contrasena) y cada ingreso (`acceder`: exito, fallo, bloqueado o rechazado) se
registra en la **misma transacción** que el cambio: si una falla, no queda ninguna. `id_usuario` es quien actúa (en
`acceder`, la cuenta si existe; nulo si no). **Nunca** se guarda el correo tecleado, la contraseña, la IP ni el agente
de usuario. Se conservan 90 días (Informe 2, Anexo A, Tabla A1): la API purga lo más antiguo al arrancar y una vez al
día; si la purga falla, la API sigue. Nunca se borra un usuario.

**Límites.** Caddy corta todo cuerpo de más de 1 MB en `/admin` (413). Desde una IP no privada `/admin` da el 404
genérico; con Docker Desktop toda conexión llega desde la red interna de Docker, así que en la demostración el control
de red real es el firewall de Windows (`infra/README.md`, sección 5).

## Contenido en borrador (etapa 6, parte 6b: HU16, CU-14)

En la fase 4b el editor y el publicador pueden descargar `GET /admin/contenido/qr`. El PDF usa
una página A4 por estación de la versión publicada, en orden. Los QR de prueba coinciden con
`movil/scripts/generar-qr.mjs` incluso si el panel se abre por IP. Sin versión publicada o sin
estaciones, el panel responde 409 y ofrece volver a la lista de versiones.

Vista «Contenido» del panel (`api/app/panel/vistas_contenido.py`, servicio `api/app/servicio_contenido.py`). Tampoco
forma parte del contrato `/api/v1`: la app sigue viendo solo versiones publicadas o retiradas (`version-vigente` y su
ETag no cambian al crear o editar un borrador, y `POST /sesiones` con el número del borrador responde 422).

**Rutas** (además de las de la tabla de la parte 6a; inventario en `api/pruebas/test_panel_rutas.py`):

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /admin/contenido/list`, `/details/{id}` | editor, publicador | Versiones y su contenido completo (solo lectura), con la revisión del borrador |
| `POST /admin/contenido/borrador/crear` | editor | Crea el borrador (copia de la publicada) |
| `GET, POST /admin/contenido/borrador/descartar/{id}` | editor | Confirmación (GET) y descarte (POST) |
| `GET, POST /admin/contenido/{estacion,especie,insignia}/nueva/{id}` | editor | Formulario y alta en el borrador |
| `GET, POST /admin/contenido/{estacion,especie,insignia}/editar/{id}/{código}` | editor | Formulario y guardado |
| `GET, POST /admin/contenido/{estacion,especie,insignia}/eliminar/{id}/{código}` | editor | Confirmación y baja |

`/admin/contenido/create` y `/edit/{id}` (las de SQLAdmin) responden 403 a todos; borrar, exportar e importar no
existen (404). `{id}` es el `id_version` (nunca el número, que se reutiliza tras descartar); `{código}` debe tener la
forma `EST-NN`, `ESP-NN` o `INS-NN` completa (dígitos ASCII, sin salto de línea final: `EST-01%0A` da 404), si
no, 404.

**Reglas.**
- **Un solo borrador** (índice `uq_version_recorrido_borrador`). Se crea copiando por completo la publicada vigente
  (estaciones, especies con su código, relaciones, desafíos, opciones e insignias; `imagen_ruta` y `licencia_imagen` se
  copian pero no se editan en la 6b); sin publicada, vacío. `numero` = el mayor de todas las versiones + 1,
  `origen = 'panel'`, `id_creador` = quien lo crea. Crear toma el mismo `pg_advisory_xact_lock(50001)` que la carga por
  archivo (R2).
- **Inmutabilidad en la base (migración 0005).** Triggers: el contenido solo se escribe en un borrador y una versión
  publicada o retirada solo cambia de estado. Cada guardado toma la versión con `FOR SHARE` (409 si ya no es borrador)
  y la fila con `FOR UPDATE`; descartar (y publicar, en la 6c) toma `FOR UPDATE` sobre la versión. La migración 0006
  endurece esos triggers: un borrador tampoco cambia de `origen` ni de `id_creador`, y las tres funciones fijan
  `search_path` (el esquema de las tablas y `pg_temp` al final), así una tabla temporal no las suplanta.
- **Códigos fijos.** El código de estación, especie e insignia se escribe al crearla y no se edita. Una especie se
  asigna a estaciones de la misma versión desde el formulario de la estación. Eliminar una especie que usa alguna
  estación se rechaza con la lista de esas estaciones. Eliminar una estación quita su desafío, opciones y relaciones.
- **Una sola acción para reordenar.** En el formulario de la estación, elegir la posición de otra estación las
  intercambia; las opciones tienen su posición (1 a N) y la correcta se marca con un botón de opción. El servicio lo
  resuelve con un paso intermedio en una transacción (sin restricciones diferibles).
- **Edición simultánea.** El formulario lleva oculta la huella SHA-256 de la estación (con desafío, opciones y
  especies), la especie o la insignia; si cambió, 409 «Otro editor cambió esta estación mientras usted la editaba; se
  muestran los datos actuales. No se guardó nada.». El descarte se confirma con la huella de toda la versión.
- **Validación en dos niveles.** (1) De campo en cada guardado (`api/app/contenido_campos.py`): `\r\n` pasa a `\n` y
  se quitan espacios a los lados antes de validar y de calcular huellas; se rechazan NUL, caracteres de control,
  surrogates, los separadores U+2028 y U+2029 y los controles bidi U+202A–U+202E y U+2066–U+2069 (en todo campo,
  también en los de varias líneas), y textos solo con espacios; largos de cada columna (textos largos hasta 5000); códigos `EST-NN`, `ESP-NN`,
  `INS-NN`; posiciones de 0 a 100 con a lo más 2 decimales (más decimales se rechazan, nunca se redondea); orden 1 a
  99; umbral 1 a 32767; regla entre los seis tipos de «Tipos de regla de insignia». Error → 422 con el mensaje junto
  a cada campo. (2) Completitud de la versión
  (`api/app/contenido_completitud.py`), reutilizable en la 6c: la misma regla que `validar_paquete` (probado: sin
  errores si y solo si `validar_paquete` acepta la serialización), más advertencias no bloqueantes de umbral
  inalcanzable. La ficha del borrador muestra ambas listas; guardar no se bloquea.
- **Errores.** Mensajes en español armados por el servicio; un error de integridad se traduce por el nombre de la
  restricción; nunca se muestra `str(error)`; ningún formulario da 500 por lo que se envíe.

**Roles.** Editor: ver, crear, editar y eliminar dentro del borrador, y descartarlo. Publicador: ver todas las
versiones, incluido el borrador, sin editarlas (desde la parte 6c además revisa y publica; ver más abajo). Administrador y encargado: sin contenido. La página «Roles» sale de la
matriz.

**Auditoría.** Acciones `crear`, `editar` y `eliminar` en la misma transacción que el cambio. `id_entidad` usa siempre
`id_version`: `12` (entidad `version_recorrido`), `12:EST-03` (`estacion`; el desafío y sus opciones van con entidad
`desafio` y el mismo id), `12:ESP-04` (`especie`), `12:EST-03:ESP-04` (`estacion_especie`) y `12:INS-02`
(`insignia`). Un guardado sin cambios no audita. Nunca se copia texto del contenido a la auditoría ni a los registros.
**Rechazos:** todo POST que cambia algo y se niega por rol o por una regla (versión que no es borrador, segundo
borrador, edición simultánea, código o posición repetidos, especie en uso) queda como `rechazado` con el usuario de la
sesión, también los POST de usuarios de la 6a por quien no es administrador. No se auditan: las navegaciones GET
negadas, los errores de formato de un campo (422), lo que no existe (404), un POST sin `Origin` válido (403 antes de
la vista) ni un POST sin sesión (no hay usuario: redirige al ingreso).

**Para la parte 6c (P11).** `usuarios_que_tocaron_borrador(id_version)` (en el servicio) devuelve quienes crearon o
cambiaron con éxito el borrador según la auditoría (`resultado = 'exito'`, `accion` crear, editar o eliminar,
`entidad` de contenido —`version_recorrido`, `estacion`, `desafio`, `especie`, `estacion_especie` o `insignia`— e
`id_entidad = id` o que empieza por `id:`). La entidad se filtra porque las cuentas también se auditan con un id
numérico: editar la cuenta 12 (`usuario_admin`, `12`) no es tocar el borrador 12. Los rechazados no cuentan como haber
editado. Consulta exacta:

```sql
SELECT DISTINCT id_usuario FROM registro_auditoria
WHERE resultado = 'exito' AND id_usuario IS NOT NULL
  AND accion IN ('crear', 'editar', 'eliminar')
  AND entidad IN ('version_recorrido', 'estacion', 'desafio', 'especie', 'estacion_especie', 'insignia')
  AND (id_entidad = :v OR id_entidad LIKE :v || ':%');
```

Devuelve `TocaronBorrador(usuarios, historial_completo)`. **Falla cerrado:** `historial_completo` es `false` si ya no
está la fila `crear` / `version_recorrido` / `<id_version>` con resultado `exito` (la auditoría se purga a los 90
días); entonces la 6c niega la publicación con «El borrador tiene más de 90 días y su historial ya no está completo.
Descártelo y cree uno nuevo.» (`MENSAJE_HISTORIAL_INCOMPLETO`). Por qué basta esa fila: ver
`06_flujo_trabajo.md`, parte 6c.

## Revisar y publicar (etapa 6, parte 6c: HU17, CU-15, CP-14, CP-15)

Servicio `api/app/servicio_publicacion.py`; vista en `api/app/panel/vistas_contenido.py`. Tampoco forma parte del
contrato `/api/v1`: la app ve la versión nueva por `version-vigente` (su ETag cambia al publicar). Decisiones del guía
(24/11/2026) C1, C2, C4, P2, P3, P5 y P11.

**Rutas** (además de las de las partes 6a y 6b; inventario en `api/pruebas/test_panel_rutas.py`):

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET, POST /admin/contenido/borrador/publicar/{id}` | publicador | Página de revisión (contenido completo, completitud, antigüedad y observaciones) y publicación |
| `POST /admin/contenido/borrador/devolver/{id}` | publicador | Devuelve el borrador con una observación (SP2.2) |

**Matriz.** La acción propia `publicar` de la vista «Contenido» es solo del rol publicador (revisar, devolver y
publicar). La
página «Roles» sale de la matriz. El editor, el administrador y el encargado reciben 403 (el POST se audita como
`rechazado`; el GET no). En la ficha del borrador, el publicador ve «Revisar y publicar». Origin y Sec-Fetch-Site como todo POST del panel (403 «Solicitud rechazada»,
sin auditar).

**Publicar (todo en una transacción).**
1. `SET LOCAL lock_timeout = '5s'`; luego, en este orden, `pg_advisory_xact_lock(50001)` (el de la carga por archivo
   y de crear borrador), el borrador `FOR UPDATE` y la publicada `FOR NO KEY UPDATE` (no choca con el `FOR KEY SHARE`
   de las claves foráneas: `POST /api/v1/sesiones` sobre la versión vigente no espera a la publicación). Si un
   bloqueo no llega en 5 s: 409 «Hay cambios en curso; intente de nuevo.», auditado.
2. Solo un borrador (409 si ya está publicada o retirada); rol publicador activo (403).
3. **P11:** quien aparece en `usuarios_que_tocaron_borrador` (creó o editó con éxito; un rechazo o devolver no
   cuentan) recibe
   403 «Usted creó o editó este borrador: por separación de funciones, debe publicarlo otra persona con el rol de
   publicador. No se publicó nada.» La página de revisión se lo avisa y no le muestra el botón. Con el historial incompleto (fila `crear` purgada), 409
   `MENSAJE_HISTORIAL_INCOMPLETO`. La base respalda con `ck_version_recorrido_separacion_funciones`, traducida con el
   mismo mensaje.
4. **Huella revisada (SP2.2):** el formulario lleva oculta `huella_version` de lo que se mostró; si el borrador
   cambió, 409 «El borrador cambió desde que usted lo revisó; se muestra el contenido actual…» y la página muestra lo
   actual con su huella nueva.
5. **Completitud obligatoria** (`revisar` sin errores; si no, 409 «El borrador está incompleto (N puntos por
   resolver)…»), **R4** (número del borrador mayor que el de la publicada; 409) y el **paquete canónico**
   (`paquete_publicable`: `validar_paquete` y tope de 80 MB; 409 si lo supera). Si `validar_paquete` rechazara algo
   que `revisar` aceptó (no debería: pruebas/test_publicacion_paquete.py), responde 409 «El borrador no cumple las
   reglas del paquete de contenido.» y el registro `pasaporte.publicacion` anota solo `campo: regla` (ubicación y
   tipo de error de Pydantic), nunca el valor ni el mensaje (M7).
6. Borra las observaciones (P2), retira la publicada, publica el borrador con un único `UPDATE` (estado, paquete,
   `huella_sha256`, `tamano_bytes`, `id_publicador`, `publicada_en`) y audita `retirar` y `publicar` (con el
   publicador). La huella publicada es la que se revisó. Un solo reloj (M2): `publicada_en` y las dos filas de
   auditoría llevan la misma hora, `reloj.ahora()` leído una vez (la carga por archivo usa `now()` de la base para
   todo lo que escribe: un solo reloj dentro de cada camino).

Toda negativa queda `rechazado` (acción `publicar`, entidad `version_recorrido`, `id_version`) en su propia
transacción; lo que no existe (404) no se audita (C4). Después de publicar, la versión es inmutable (triggers de la
0005 a la 0008). Migración 0008 (M1): `tg_contenido_solo_en_borrador` deja pasar un DELETE cuya versión ya no existe
solo en `observacion_revision` (la cascada del descarte del borrador); en estacion, especie, estacion_especie,
desafio, opcion e insignia ese DELETE se rechaza como cualquier cambio fuera de un borrador.

**Transiciones (migración 0007, P3).** Solo borrador → publicada y publicada → retirada; retirada es terminal y nada
vuelve a borrador. Un borrador con observaciones no pasa a publicada (publicar las borra antes).

**Devolver con observaciones (SP2.2).** En la página de revisión, el publicador escribe una observación para el
equipo editor (1 a 2000 caracteres, con las mismas reglas que los textos largos del contenido: `\r\n` → `\n`, sin
espacios a los lados, sin NUL, controles, U+2028/U+2029 ni controles bidi; el formulario advierte «No escriba datos
personales»). Se guarda en `observacion_revision` y se audita `devolver` (entidad `version_recorrido`, `id_version`)
**sin el texto**, en la misma transacción; el texto nunca va a la auditoría ni a los registros. El editor la ve en la
ficha del borrador, la más nueva primero. Se borran al publicar (en la misma transacción) y al descartar el borrador
(en cascada). Devolver **no** cuenta como haber tocado el borrador para P11. Texto inválido: 422 junto al campo, sin
guardar ni auditar; rol que no es publicador (403) o versión que no es borrador (409): `rechazado`; lo que no existe
(404): sin auditar. Si la devolución falla con 409 (p. ej. cambios en curso) o 500, la página de revisión vuelve con
el texto escrito en el formulario (M4); ese texto solo va en esa respuesta, nunca a los registros ni a la auditoría.

**Antigüedad (P5).** La ficha del borrador y la página de revisión muestran cuándo se creó (su fila `crear` de la
auditoría, sin columna nueva) y hace cuántos días; desde los 60 días avisan que a los 90 la purga de la auditoría
impedirá publicarlo; sin esa fila, «Historial incompleto» y no se ofrece publicar.

## Indicadores, parte 6d (HU18, CU-16, KPI-01, KPI-04, KPI-05, CP-16)

En la fase 4b, la pantalla agrega gráficos SVG y tablas accesibles. El embudo cuenta sesiones
que visitaron al menos N estaciones de su versión sobre las sesiones del mes. Para cada insignia,
el denominador incluye las sesiones cuya versión la ofrece. Ambos cálculos se hacen en la
transacción de consulta, con una sola auditoría. Se ocultan los grupos de 1 a 4 sesiones y,
si se oculta KPI-01, también se ocultan el embudo y las cifras de insignias. El filtro de
estación afecta las filas de KPI-04 y KPI-05. El CSV conserva los tres KPI originales.

Servicio `api/app/servicio_indicadores.py`; vista `api/app/panel/vistas_indicadores.py` (plantilla
`panel/indicadores.html`). Tampoco forma parte del contrato `/api/v1`: `api/openapi.json` no cambia. Decisiones del
guía (25/11/2026) 1 a 10, con las correcciones de la revisión I1 a I3 y M4 a M8.

**Rutas** (además de las de las partes 6a a 6c; inventario en `api/pruebas/test_panel_rutas.py`):

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /admin/indicadores` | encargado | Formulario (mes y estación) y resultados de un mes; audita `consultar`. `HEAD` responde 200 sin consultar ni auditar |
| `POST /admin/indicadores/csv` | encargado | El mismo resultado como CSV; audita `exportar` |

La ruta del CSV se llama `view-indicadores_csv`: el panel quita toda ruta de SQLAdmin llamada `export`
(`RUTAS_QUITADAS`), y `/admin/indicadores/export/csv` sigue en 404.

**Periodo: un solo mes por consulta (I2).** El campo `mes` es `AAAA-MM` (solo dígitos ASCII, año 2000 o posterior);
vacío, el mes en curso; nunca un mes futuro. No hay rangos: con «desde» y «hasta», restar dos consultas que se solapan
(octubre-noviembre menos noviembre) daba un mes que por sí solo podía tener menos de cinco sesiones. Los campos
`desde` o `hasta` de la consulta por rango, si llegan, dan 422 («Los indicadores se consultan de un mes a la vez:
indique solo el mes (AAAA-MM).»), en vez de ignorarse en silencio. Otros errores 422 en español, sin auditar: «Indique
el mes como AAAA-MM (por ejemplo, 2026-11).» (también `2026-10:2026-11`) y «El mes no puede ser futuro.». Los límites
son las 00:00 del día 1 del mes y del siguiente en hora de Chile (`America/Santiago`), convertidas a UTC, y el periodo
es `[inicio, fin)`: abril de 2026 dura 30 días y 1 hora (el 2026-04-04 tiene 25 h) y septiembre 30 días menos 1 hora
(el 2026-09-06 tiene 23 h). Si es el mes en curso, la pantalla y el CSV dicen «Resultados provisionales». El filtro
`estacion` es `EST-NN` (otra forma, o un código que no está en el mes: 422 «Elija una estación de la lista.»). Tras
un error, el formulario conserva el mes escrito (texto de a lo más 20 caracteres imprimibles, escapado) y la estación
si tiene la forma `EST-NN` (M8); el campo del mes es de texto (`type="text"`), porque el navegador vacía un
`type="month"` con un valor inválido.

**Qué sesión cuenta.** El mes de una sesión lo define `sesion_visita.creada_en` (hora del servidor al registrarla;
índice `ix_sesion_visita_creada_en`, migración 0009). Cuentan todos sus eventos aceptados, lleguen cuando lleguen.
Solo se leen `visita_estacion` y `respuesta_desafio`, que existen solo para eventos aceptados; cada unión con
`estacion` exige `e.id_version = ses.id_version` (RN01, también en el numerador de KPI-04: M4). Las versiones
retiradas cuentan igual, contra su propio contenido.

| Indicador | Numerador | Denominador (grupo) |
|---|---|---|
| KPI-01 Recorrido completo | Sesiones que visitaron todas las estaciones de la versión de la sesión (EST-08 incluida) | Sesiones del mes |
| KPI-04 Uso por estación (por código EST-NN) | Sesiones que visitaron la estación | Sesiones cuya versión tiene ese código |
| KPI-05 Comprensión inmediata (por código) | Respuestas correctas en el primer intento | Respuestas en el primer intento (una por sesión y desafío, RN05) |
| KPI-05 total | Suma de las correctas | Suma de las respuestas; el grupo se mide en **sesiones distintas** |

Los reintentos (`es_primer_intento = false`) quedan fuera del cálculo. «Mal y después bien» cuenta como mal.
En KPI-05, un desafío está disponible si al menos una sesión del mes lo tenía en esa estación en su propia
versión. Una estación disponible para alguna sesión que carecía de desafío en todas esas versiones se muestra
como «Sin desafío». La lista reúne los códigos de las versiones de las sesiones del mes y los de la versión
publicada. Así, una estación retirada sigue apareciendo si alguna sesión del mes la tenía. Los códigos que
solo aporta la versión publicada se muestran como «No calculable».

**Supresión (RNF09, `UMBRAL_GRUPO = 5`).** Una estación está disponible si su código existe en la versión de al menos
una sesión del mes. En KPI-04 y KPI-05, «No calculable» indica disponibilidad cero. Si está disponible, un denominador
de 0 a 4 muestra «Oculto (protección de datos)» sin números y de 5 o más muestra la fila calculada. En KPI-05 el
umbral aplica a las filas con desafío disponible. KPI-01 se muestra «No calculable» en un mes vacío y «Oculto»
con 1 a 4 sesiones o si alguna fila de KPI-04 está oculta. El total de KPI-05 se oculta si alguna de sus filas
está oculta. En un mes vacío todos los indicadores quedan «No calculable».

**Criterio de aceptación de privacidad.** Los conteos de visitas, primeras respuestas y aciertos de una fila
oculta por grupo pequeño quedan indeterminados con lo visible en la misma pantalla, incluido el encabezado.
Una celda oculta solo por complemento, cuyo propio grupo es de 5 o más, puede deducirse si esa deducción conserva
la protección de dichos conteos. Se acepta como M6 que se deduzca el denominador de disponibilidad de KPI-04
(cuántas sesiones tenían la estación en su versión), porque mide composición del contenido.
Las pruebas de supresión generan sesiones de dos versiones y comprueban historias con conteos de comportamiento
distintos y el mismo resultado publicable, incluido el encabezado. El servidor recibe las visitas y primeras
respuestas como eventos independientes. La supresión se calcula sobre la tabla completa y el filtro por
estación selecciona filas ya suprimidas. La pantalla y el CSV salen del mismo resultado ya suprimido. «Sesiones
incluidas en este cálculo: N» (o «menos de 5»), con la nota fija: «Solo incluye sesiones cuyo envío de datos fue
aceptado y que llegaron al servidor. El servidor no sabe cuántas sesiones no aceptaron el envío ni cuántos eventos
faltan por enviar. Un dispositivo compartido cuenta como una sesión (RN11).»

**CP-16 (10 sesiones, valores esperados).** KPI-01 40,0 % (4 de 10). KPI-04: 100 % en EST-01 y EST-02, 70 % en EST-03
a EST-05 y 40 % en EST-06 a EST-08. KPI-05: visibles EST-01 (100 %), EST-02 (90 %) y EST-03 a EST-05 (100 %, 7
sesiones cada una); ocultas EST-06 y EST-07 (4 sesiones); EST-08 «Sin desafío»; total oculto. Auditoría: una fila
`consultar` y una `exportar`, sin resultados.

**CSV.** `;` como separador, coma decimal, UTF-8 con BOM, CRLF, sin línea `sep=`. Columnas
`Indicador;Estación;Mes;Numerador;Denominador;Porcentaje;Estado`; porcentaje con un decimal (`ROUND_HALF_UP` con
`Decimal`), sin el signo; estado «Calculado», «Oculto (protección de datos)», «No calculable» o «Sin desafío». Las
filas ocultas van con los números vacíos. Si es el mes en curso, la primera fila es `Aviso;;AAAA-MM;;;;Resultados
provisionales`. Solo códigos y números (ningún texto del contenido). Toda celda pasa por `celda_segura`: si empieza por
`=`, `+`, `-`, `@`, tabulación o retorno de carro (la lista de OWASP para la inyección en CSV), se le antepone `'`;
hoy solo salen códigos y números validados, así que es una defensa de más (M9). Archivo
`indicadores_AAAA-MM_AAAAMMDD-HHMM.csv` (el mes consultado y la hora de Chile), `Content-Disposition: attachment`,
`text/csv; charset=utf-8`, con las cabeceras del panel (`no-store`, `nosniff`).

**Transacción y auditoría.** Las cuatro consultas son agregadas en SQL (ninguna fila de sesión llega a Python), en una
transacción `REPEATABLE READ` con `SET LOCAL statement_timeout = '10s'` (si se agota: 503 «La consulta tardó
demasiado.», sin auditar). En la misma transacción se relee el rol encargado y se audita `consultar` o `exportar`
(entidad `indicadores`, `id_entidad` = el mes, `2026-11`, más `:EST-03` si se filtró); nunca resultados, conteos ni
contenido, y nada de eso va a los registros. Si la auditoría falla, no se muestra la página ni se entrega el CSV
(página 500 sin traza).

**Roles.** Solo el encargado (vista `indicadores`: `ver la lista` = consultar, y la acción propia `exportar`); sin
superusuario implícito: el administrador, el editor y el publicador no ven la sección. Un GET sin permiso da 403 sin
auditar; un POST de exportar sin permiso da 403 y queda `rechazado` (acción `exportar`, con el mes si es válido o
`-`, nunca lo tecleado). Si el rol se quita entre la llegada del POST y la transacción, el servicio lo niega y la vista
lo audita igual como `rechazado` (M5). Sin sesión, con Origin inválido o con un mes inválido: sin auditar, como en el
resto del panel.

**Riesgos residuales (aceptados, ver `06_flujo_trabajo.md`, «Limitaciones conocidas»).** (a) El encabezado y los
denominadores visibles de KPI-04 pueden revelar el tamaño de grupos de disponibilidad cuando las versiones difieren
en estaciones (M6). KPI-01 se oculta por complemento para proteger el conteo de visitas de los grupos pequeños.
(b) El mes en curso consultado día a día
revela las sesiones nuevas de cada día. (c) Los eventos que llegan tarde y los borrados de HU14 cambian un mes ya
consultado.

**Rendimiento.** `pruebas/test_indicadores_rendimiento.py` (se activa con `MEDIR_INDICADORES=1`) siembra 10.000
sesiones de un mes con 8 visitas y 7 primeros intentos cada una, más otras 10.000 en otro mes; meta: menos de 1 s.
