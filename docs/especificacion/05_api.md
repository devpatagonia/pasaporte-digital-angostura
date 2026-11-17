# 05 · API del servicio central (etapa 5)

Propuesta de partida. El Informe 2 fija: REST con JSON, contrato OpenAPI 3.1 generado por FastAPI y
versión en la ruta `/api/v1` (Tabla 41); Caddy enruta `/api`, `/admin` y `/e/{codigo}`; credencial de
sesión en la cabecera `Authorization`; lotes de hasta 200 eventos; responsable: Daniel.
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
| `POST /api/v1/sesiones` | Registra una sesión anónima y entrega su token | Body: uuid_sesion, numero_version, plataforma, version_app, version_aviso. Se guarda solo el hash del token |
| `POST /api/v1/eventos` | Recibe un lote (≤ 200) | `INSERT … ON CONFLICT (uuid_evento) DO NOTHING`; responde `{aceptados: [uuid], rechazados: [{uuid, motivo}]}`; un UUID repetido cuenta como aceptado |
| `DELETE /api/v1/sesiones/{uuid}` | Borrado a solicitud (HU14) | Cascada; ≤ 7 días (RNF09) |
| `GET /e/{codigo}` | Página informativa estática (sin la app) | Servida por Caddy |
| `/admin` | Panel SQLAdmin con roles (HU15–HU18) | Solo red interna |
