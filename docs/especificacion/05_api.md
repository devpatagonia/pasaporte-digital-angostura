# 05 · API del servicio central (etapa 5)

Propuesta de partida. El Informe 2 fija: REST con JSON, contrato OpenAPI 3.1 generado por FastAPI y
versión en la ruta `/api/v1` (Tabla 41); Caddy enruta `/api`, `/admin` y `/e/{codigo}`; credencial de
sesión en la cabecera `Authorization`; lotes de hasta 200 eventos; responsable: **Gerald** (no Daniel: corrección pendiente en el Informe 2).
El contrato definitivo se guarda en `api/openapi.json`.

**Decisión aprobada (etapa 5):** `plataforma` y `version_app` viajan **una sola vez**, en `POST /api/v1/sesiones`,
y no en cada lote de eventos. Con eso el aviso de datos sigue siendo veraz (promete enviar la plataforma y la versión
de la app; se envían al registrar la sesión). **La app nunca borra eventos confirmados**: solo cambia su estado
(`pendiente`, `confirmado`, `rechazado`). Ver «Pendientes registrados» en `06_flujo_trabajo.md`.

| Método y ruta | Uso | Notas |
|---|---|---|
| `GET /api/v1/salud` | Endpoint de salud (KPI-10) | Verifica conexión a PostgreSQL |
| `GET /api/v1/version-vigente` | Número, huella y tamaño de la versión publicada | < 1 KB; sin token ni consentimiento; ETag/304 (parte 5c) |
| `GET /api/v1/versiones/{numero}/paquete` | Paquete de contenido | ≤ 80 MB (RNF12); la app verifica la huella; sin token ni consentimiento; ETag/304 (parte 5c) |
| `POST /api/v1/sesiones` | Registra una sesión anónima con la credencial que genera la app | Body: uuid_sesion, numero_version, plataforma, version_app, version_aviso, **token** (32 bytes aleatorios en base64url, 43 caracteres; lo genera la app). El servidor valida el formato y guarda solo su SHA-256; **la respuesta nunca devuelve el token**. Sesión nueva → 201; mismo uuid_sesion con el mismo token → 200 sin cambios (idempotente); con otro token → 409. Versión inexistente → 422 |
| `POST /api/v1/eventos` | Recibe un lote (≤ 200) | `Authorization: Bearer <token>` (401 si no coincide); 201 eventos → 413. `INSERT … ON CONFLICT (uuid_evento) DO NOTHING`; responde `{aceptados: [uuid], rechazados: [{uuid, motivo}]}`. Un UUID ya aceptado cuenta como aceptado. Los eventos identifican el contenido por claves estables (ver abajo) |
| `DELETE /api/v1/sesiones/{uuid}` | Borrado a solicitud (HU14) | Cascada; ≤ 7 días (RNF09) |
| `GET /e/{codigo}` | Página informativa estática (sin la app) | Servida por Caddy desde `infra/sitio/e/` (parte 5d): un solo `index.html` para todos los códigos |
| `/admin` | Panel SQLAdmin con roles (HU15–HU18) | Solo red interna. Hasta la etapa 6, Caddy responde 404 |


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
en C3, una versión con número menor que la publicada no se carga (igual que en la app, `03_contenido.md`).
RN10: la carga por archivo es una herramienta de despliegue sin usuario del panel, así que registra la acción
`publicar` en `registro_auditoria` con `id_usuario` nulo (`entidad = 'version_recorrido'`, `id_entidad` = su
`id_version`), en la **misma transacción** que la publicación: si la carga falla o no publica nada (versión ya
cargada), no queda auditoría. La auditoría con usuario llega en la etapa 6 con el panel.

## Contrato implementado (parte 5c): versiones de contenido

Dos rutas de solo lectura para que la app descargue una versión nueva del contenido. **No requieren token ni
consentimiento (RN09)**, porque no envían ni reciben datos del visitante: la app no manda `Authorization`,
`uuid_sesion` ni nada del dispositivo, y el servidor ignora cualquier cabecera de ese tipo.

**`GET /api/v1/version-vigente`.** 200 `{"numero": 3, "tamano_bytes": 14695, "sha256": "<64 hex>"}` de la versión
`publicada`. `sha256` y `tamano_bytes` corresponden al cuerpo exacto de su paquete. 404 «No hay ninguna versión de
contenido publicada.» si no hay ninguna publicada.

**`GET /api/v1/versiones/{numero}/paquete`.** 200 con el JSON de contenido, **mismo formato que
`contenido/contenido_prueba.json`** (`03_contenido.md`). `Content-Type: application/json; charset=utf-8`. El cuerpo
son los bytes que guardó el comando de carga al crear la versión (`version_recorrido.paquete`), servidos tal cual y
nunca regenerados por pedido: `sha256(cuerpo) = sha256` y `len(cuerpo) = tamano_bytes` (bytes UTF-8, sin BOM).
- Se entregan las versiones `publicada` y `retirada`: una retirada sigue disponible por su número (RN01).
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
| `/admin`, `/admin/*` | 404 (panel en la etapa 6) |
| cualquier otra | 404 «No encontrado.» (texto) |

**Cabeceras (todas las respuestas HTTPS).** `Strict-Transport-Security: max-age=86400` (sin `preload`; en el piloto
`31536000`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, sin
`Server`. `Content-Security-Policy`: en `/e/*` `default-src 'none'; style-src 'self'; script-src 'self'; img-src
'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` (y `Permissions-Policy` que niega cámara,
micrófono, ubicación, pagos y USB); en `/api/*` y los 404 `default-src 'none'; frame-ancestors 'none'`. Por esa CSP
`/api/v1/docs` solo se usa en `127.0.0.1:8000`.

**No se registran accesos (RNF09).** Caddy no tiene registro de accesos; su registro de errores y arranque pasa por un
filtro que borra IP, puerto y cabeceras del cliente (un 502 queda con método, ruta y estado). Caddy no reenvía
`X-Forwarded-For` a la API, que tampoco registra accesos. Lo comprueba `infra/pruebas/verificar_stack.ps1`.
