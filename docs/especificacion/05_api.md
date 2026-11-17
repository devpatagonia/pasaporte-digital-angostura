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
| `GET /api/v1/version-vigente` | Número, huella y tamaño de la versión publicada | < 1 KB |
| `GET /api/v1/versiones/{numero}/paquete` | Paquete de contenido | ≤ 80 MB (RNF12); la app verifica la huella |
| `POST /api/v1/sesiones` | Registra una sesión anónima con la credencial que genera la app | Body: uuid_sesion, numero_version, plataforma, version_app, version_aviso, **token** (32 bytes aleatorios en base64url, 43 caracteres; lo genera la app). El servidor valida el formato y guarda solo su SHA-256; **la respuesta nunca devuelve el token**. Mismo uuid_sesion con el mismo token → 200 sin cambios (idempotente); con otro token → 409. Versión inexistente → 422 |
| `POST /api/v1/eventos` | Recibe un lote (≤ 200) | `Authorization: Bearer <token>` (401 si no coincide); 201 eventos → 413. `INSERT … ON CONFLICT (uuid_evento) DO NOTHING`; responde `{aceptados: [uuid], rechazados: [{uuid, motivo}]}`. Un UUID ya aceptado cuenta como aceptado. Los eventos identifican el contenido por claves estables (ver abajo) |
| `DELETE /api/v1/sesiones/{uuid}` | Borrado a solicitud (HU14) | Cascada; ≤ 7 días (RNF09) |
| `GET /e/{codigo}` | Página informativa estática (sin la app) | Servida por Caddy |
| `/admin` | Panel SQLAdmin con roles (HU15–HU18) | Solo red interna |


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
