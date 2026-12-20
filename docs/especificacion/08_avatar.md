# 08 · Avatar del pasaporte y recuperación con código (20-12-2026)

Decisión de Gerald del 20-12-2026: cuenta **opcional** del pasaporte, sin datos personales, para recuperar el avance
al reinstalar o en otro teléfono. Amplía el alcance de los informes (actualizar Informe 1, HU nueva, y el Informe 2,
modelo de datos y contrato) y debe confirmarse con el Centro. Se activa con `EXPO_PUBLIC_AVATAR_ACTIVO=1`, como el
asistente: sin la bandera la app queda exactamente como antes y la demostración sin conexión no cambia.

## Principios
- **Opcional:** nada de la app queda detrás del avatar (RN08). Sin avatar todo funciona igual, también sin conexión.
- **Sin datos personales (RNF09):** ni nombre, ni correo, ni teléfono. El apodo **no es texto libre**: lo genera la
  app con un ícono de especie y un número («Huala del Biobío 4821»); el visitante puede pedir otro.
- **La llave es un código de recuperación al azar**, no algo del avatar: `XXXX-XXXX-XXXX-XXXX` con un alfabeto sin
  caracteres confundibles (sin 0/O, 1/I/L), unos 79 bits de azar (31^16). Lo genera el servidor, se muestra **una vez**
  (texto grande y QR) y el teléfono lo guarda en `expo-secure-store` para respaldar. El servidor guarda solo su
  SHA-256 (como los tokens de sesión) y limita los intentos de recuperación por IP.
- **Si se pierde el código, se pierde el pasaporte en la nube.** Se avisa con todas las letras al crearlo.
- **Consentimiento propio (RN09):** crear el avatar explica qué se guarda (solo el avance del juego) y pide aceptarlo
  aparte; es independiente del envío de datos anónimos para estadísticas. Borrar el avatar borra su respaldo (HU14).

## Qué se guarda: un respaldo del avance (no eventos)
El servidor guarda **una foto del avance** (JSON, ≤ 256 KB) por avatar, que reemplaza a la anterior. No se crean
tipos de evento nuevos ni se tocan los indicadores (las estadísticas siguen saliendo solo de los eventos anónimos).
Contenido del respaldo, por código (no por id local), con la versión del contenido:
- visitas (`visita_estacion`: código de estación, método, fecha), especies descubiertas (se derivan de las visitas);
- respuestas del desafío (`respuesta_desafio`: código, opción elegida por orden, acierto, primer intento, fecha);
- insignias (`insignia_obtenida`: código de insignia, fecha);
- rondas (`ronda_quiz`), Gran Travesía (`gran_travesia`) y preguntas falladas (`pregunta_fallada`).

## Recuperar
Bienvenida → «Ya tengo un pasaporte» → escribir o escanear el código → el servidor devuelve apodo, ícono y respaldo →
la app pregunta «¿Este es tu pasaporte? Huala del Biobío 4821» → al confirmar crea una sesión nueva e importa el
avance en una transacción. Lo importado **no** genera eventos de sincronización (ya se contó en su momento; evita
duplicar indicadores). Si el respaldo es de una versión de contenido que el teléfono no tiene, se importa por código
sobre la versión instalada y se omite lo que no exista en ella.

## Contrato propuesto (lo define `especialista-api`, ver `05_api.md`)
- `POST /api/v1/avatares` `{icono, apodo}` → `201 {id_avatar, apodo, icono, codigo, version_respaldo: 0}` (el código
  solo aquí).
- `PUT /api/v1/avatares/respaldo` con `Authorization: Bearer <codigo>` `{version_contenido, respaldo, version_base?}`
  → `200 {version_respaldo, actualizado_en}`. **Control de versión optimista (20-12-2026, migración 0015):** el
  teléfono manda como `version_base` la última `version_respaldo` que recibió (al crear, respaldar o recuperar). El
  servidor escribe solo si coincide, en una sola sentencia, e incrementa la versión. **Gana el primero en guardar:**
  si el pasaporte se recuperó en otro teléfono y ese ya respaldó, el teléfono con la versión vieja recibe `409
  {detalle, errores: null, codigo: "respaldo_desactualizado", version_actual}`, no se escribe nada y **deja de
  respaldar** (puede recuperar el pasaporte para seguir desde el avance guardado). Sin `version_base` (clientes
  antiguos) se acepta sin comparar. `401` si el código es inválido; `413` sobre 256 KiB.
- `POST /api/v1/avatares/recuperar` `{codigo}` → `200 {id_avatar, apodo, icono, version_contenido, respaldo,
  actualizado_en, version_respaldo}`; `404` genérico si no existe; `429` si se superan los intentos.
- `DELETE /api/v1/avatares` con `Authorization: Bearer <codigo>` → `204` (borra avatar y respaldo).
Migración del servidor `0014` (tabla `avatar`: id, apodo, icono, codigo_sha256 único, respaldo JSONB, versión,
creado_en, actualizado_en) y `0015` (`version_respaldo`: 0 sin respaldo, ≥ 1 con respaldo; las filas previas
quedaron en 1 si tenían respaldo) y migraciones locales `014` (tabla `avatar_local`: id_avatar, apodo, icono,
respaldado_en) y `015` (`version_respaldo`, NULL = desconocida en filas previas, y `desplazado`).

### Cliente de la app (control de versión; detalle en `02_datos_locales.md`, migración 015)
- Guarda `version_respaldo` al crear (0), al importar lo recuperado (la versión recibida) y tras cada `200` del
  respaldo, y la manda como `version_base` en cada PUT. Sin versión conocida (fila anterior a la 015, o un servidor
  antiguo que no la informó) el PUT va sin `version_base`. Acepta `204` de servidores antiguos sin cambiar la versión.
- Ante `409 respaldo_desactualizado` marca el avatar local como **desplazado**, devuelve `{ tipo: 'desplazado' }`
  y no vuelve a respaldar mientras lo esté: ni el automático tras un avance, ni el reintento cada minuto, ni al
  abrir. «Respaldar ahora» devuelve `desplazado` sin llamar a la red. `useAvatar().estado` (`con_avatar`) expone
  `desplazado: boolean`. Para salir, recupera el pasaporte de nuevo u «olvídalo en este teléfono»
  (`olvidarEnEsteTelefono()`).
- **Tomar el control al recuperar:** al importar un pasaporte recuperado, el teléfono nuevo respalda al tiro
  (forzado) con la versión recibida. Así el teléfono anterior queda desplazado en su próximo intento. Sin red,
  queda pendiente y lo sube el reintento.

## Pantallas
- **Pasaporte:** tarjeta «Tu avatar». Sin avatar: «Guarda tu pasaporte en la nube para recuperarlo en otro teléfono»
  y «Crear mi avatar» (necesita internet). Con avatar: ícono, apodo, «Último respaldo: …» y «Respaldar ahora».
- **Crear avatar:** elegir ícono (6 aves del embalse con foto en la app: huala, garza, martín pescador, perdiz, turca y yeco) y apodo generado con «Otro nombre»; aviso de qué se guarda y del
  código; «Crear mi avatar». Luego la pantalla del **código**: texto grande (se mantiene presionado para copiarlo),
  QR, «Guardar o enviar la imagen» (hoja de compartir: Fotos, WhatsApp, correo), instrucción de guardarlo fuera del
  teléfono y casilla «Ya guardé mi código» para continuar. Recuperar acepta escribirlo, escanearlo o leerlo desde
  una foto de la galería.
- **Bienvenida:** botón secundario «Ya tengo un pasaporte».
- **Ajustes:** «Ver mi código», «Borrar mi avatar de la nube».
- **Autoguardado (el visitante nunca tiene que respaldar a mano):** se respalda solo al crear el avatar, al abrir la
  app, tras cada visita, ronda o Gran Travesía (las insignias se ganan en esas mismas acciones) y, si un respaldo
  quedó pendiente por falta de red, se reintenta cada 1 minuto con la app abierta y al volver a ella. Sin avance
  pendiente no llama a la red. «Respaldar ahora» queda como opción extra.
