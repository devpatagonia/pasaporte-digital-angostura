# Modo voz del asistente (20/12/2026)

Funcionalidad adicional, fuera de HU01–HU20 (como el asistente): conversación por voz **manos libres, por turnos**
(half-duplex) con el asistente del Centro, como una audioguía. Solo con internet; sin él, el resto de la app funciona
igual. Desactivable sin tocar código: `EXPO_PUBLIC_VOZ_ACTIVO=1` en la app y `CHAT_VOZ=0` en el servidor.

## Prueba técnica (fase 0, 20/12/2026)

Con el modelo del asistente (`gemini-3.5-flash-lite`, Gemini directo y `google/gemini-3.5-flash-lite` en OpenRouter)
y una pregunta hablada sintetizada:

| Formato | Gemini directo | OpenRouter |
|---|---|---|
| WAV 16 kHz mono (`audio/wav` / `wav`) | transcripción exacta, 4,1 s | exacta, 2,1 s |
| AAC ADTS (`audio/aac` / `aac`) | exacta, 2,6 s | exacta, 1,8 s |
| M4A AAC (`audio/mp4` / `m4a`) | exacta, 2,5 s | exacta, 1,7 s |
| Inglés, WAV | exacta, `idioma: en` | — |
| Solo ruido, WAV | `transcripcion: ""`, `FUERA` | — |

Cada audio de ~4 s usó menos de 200 tokens de entrada. La salida JSON con esquema funcionó en ambos proveedores.
**Decisión:** la app graba **M4A AAC mono, 16 kHz, 32 kbps** en Android e iOS (formato nativo de `expo-audio`).

## Flujo de un turno

1. El visitante abre el modo voz desde el asistente. La primera vez ve el aviso de voz (abajo) y lo acepta.
2. Se pide el permiso de micrófono (`requestRecordingPermissionsAsync`). Negado: se explica y se ofrece escribir.
3. **Escuchando:** se graba con medición de nivel (`isMeteringEnabled`, lectura cada 100 ms). Los primeros 400 ms
   miden el ruido del lugar. El detector (`detectorVoz.ts`) decide inicio, fin, «sin voz» o tope.
4. **Procesando:** se envía el audio a `POST /api/v1/chat/voz` con el historial en texto.
5. **Hablando:** la app lee la respuesta con `expo-speech` (voz del teléfono). El micrófono está apagado mientras
   habla (half-duplex: nunca se graba la propia respuesta).
6. Al terminar la lectura (`onDone`) y tras 300 ms, vuelve a escuchar. El ciclo sigue hasta «Terminar».

## Detector de voz (`src/voz/detectorVoz.ts`, lógica pura)

Recibe muestras `{ nivelDb, tMs }` (dBFS, -160 a 0; sin medición se trata como silencio) y devuelve un estado.

| Parámetro | Valor inicial | Uso |
|---|---|---|
| `calibracionMs` | 400 | Ruido de fondo = mediana de esas muestras |
| `margenInicioDb` | 10 | Voz si nivel ≥ ruido + 10 dB… |
| `nivelMinimoVozDb` | -50 | …y nivel ≥ -50 dB |
| `inicioMs` | 200 | Voz sostenida para dar por iniciada la intervención |
| `margenSilencioDb` | 6 | Silencio si nivel < ruido + 6 dB |
| `silencioFinMs` | 1200 | Silencio sostenido tras hablar: fin de la intervención |
| `vozMinimaMs` | 400 | Menos voz que esto: no se envía (`sin_voz`) |
| `esperaSinVozMs` | 8000 | Sin inicio en este tiempo: se descarta y se vuelve a escuchar |
| `maximoMs` | 15000 | Tope de una grabación: se corta y se envía |
| `inactividadMs` | 60000 | Sin ninguna intervención: se cierra el modo voz |

Los valores se calibran en teléfonos reales (fase 5). El ruido de fondo se reestima en cada turno.

## Contrato `POST /api/v1/chat/voz` (servidor)

Sin autenticación, tag `asistente`, no guarda ni registra audio, transcripciones ni respuestas.

- **Entrada:** `{ "cliente": <UUID v4>, "mensajes": [{rol, texto}], "idioma": "es"|"en",
  "audio": { "formato": "m4a"|"aac"|"wav", "datos": "<base64>" }, "voz": <voz> | "telefono" | null }`.
  - `voz` (opcional; el visitante la elige dentro del modo voz, decisión de Gerald del 20/12/2026): una de las 30 voces
    prebuilt de Gemini TTS, escrita exactamente como en la lista (`Zephyr`, `Puck`, `Charon`, `Kore`, `Fenrir`, `Leda`,
    `Orus`, `Aoede`, `Callirrhoe`, `Autonoe`, `Enceladus`, `Iapetus`, `Umbriel`, `Algieba`, `Despina`, `Erinome`,
    `Algenib`, `Rasalgethi`, `Laomedeia`, `Achernar`, `Alnilam`, `Schedar`, `Gacrux`, `Pulcherrima`, `Achird`,
    `Zubenelgenubi`, `Vindemiatrix`, `Sadachbia`, `Sadaltager`, `Sulafat`), o el literal `telefono`. Ausente o
    `null`: la voz por defecto del servidor (`CHAT_VOZ_TTS_VOZ`, Sulafat). Otro valor (otra mayúscula, vacío, número)
    da 422 `{campo: "cuerpo.voz", mensaje: "valor no permitido"}` sin repetir el valor ni llamar a ningún proveedor.
  - `mensajes`: historial previo en texto, de 0 a 11, mismas reglas de largo que `/chat`. Si no está vacío,
    empieza con `usuario` y termina con `asistente`. Opcional (por defecto `[]`); `idioma` también (por defecto `es`).
  - `audio.datos`: base64 estándar de hasta 400.000 caracteres (≤ 300.000 bytes, unos 15 s a 32 kbps más margen).
    Se valida la firma: M4A con `ftyp` en los bytes 4 a 8, AAC ADTS con `FF F1`/`FF F9`, WAV con `RIFF…WAVE`.
    Sin campos extra; un incumplimiento da 422 sin repetir los datos (`hide_input_in_errors`).
- **Proceso:** cuota general del chat y cuota de voz (abajo). Luego **una llamada de transcripción y filtro**
  (`transcribir_y_clasificar`: audio + últimas 4 intervenciones, salida JSON
  `{transcripcion, idioma, ambito}`, temperatura 0, Gemini y luego OpenRouter). Reemplaza al filtro previo de
  `/chat` para ese turno, así que el filtro sigue siendo una llamada independiente de la que responde.
  - Gemini recibe el audio como `inline_data` (m4a → `audio/mp4`, aac → `audio/aac`, wav → `audio/wav`) con
    `responseMimeType: application/json` y `responseSchema`; OpenRouter, como `input_audio` con
    `response_format: json_object`. Una salida que no sea ese JSON (o con idioma o ámbito fuera de los valores
    permitidos) cuenta como fallo y se pasa al siguiente proveedor.
  - Transcripción vacía o de solo ruido (sin letras ni cifras): 200 con `escuchado: false` y sin llamar al modelo
    que responde. El `idioma` de la salida es entonces el de la consulta.
  - Transcripción de más de 500 caracteres: se responde un mensaje fijo pidiendo una pregunta más corta, y
    `transcripcion` vuelve recortada a 500 caracteres (termina en «…») para que la app pueda guardarla en el
    historial, que no admite preguntas más largas.
  - Idioma efectivo: el que detectó la transcripción (para la respuesta, los mensajes fijos y el campo `idioma`).
  - `ambito` distinto de `DENTRO`: mensaje fijo de fuera de alcance, como en `/chat`.
  - `DENTRO`: se genera la respuesta con el mismo `_generar` de `/chat` (base de conocimiento, regla de foco,
    `FUERA_DEL_DESTINO`, reintento con la web si la base no tiene el dato, cuotas web) en **modo voz**.
- **Modo voz de las instrucciones:** 2 a 4 oraciones, lenguaje natural y cercano, sin Markdown, listas, enlaces,
  URL, emojis ni siglas técnicas; números y horarios escritos para leerse; no repetir datos curiosos ya dichos en
  la conversación; sin línea `SUGERENCIAS`. Si usa la web, empieza con «Según la web» y no lee direcciones.
  El servidor además limpia el texto para voz (`limpiar_para_voz`: quita Markdown, URL y símbolos).
- **Salida 200:** `{ "escuchado": bool, "transcripcion": str, "idioma": "es"|"en", "respuesta": str,
  "fuentes": [{titulo, url}], "audio": { "formato": "wav", "datos": "<base64>" } | null }`. Con
  `escuchado: false`, `transcripcion` y `respuesta` van vacías y `audio` es `null`.
- **Voz natural (`audio`, decisión de Gerald del 20/12/2026):** voces de Gemini TTS gratis mientras dure la cuota; con
  `audio: null` la app lee `respuesta` con la voz del teléfono. Implementación en `api/app/servicio_tts.py`
  (`sintetizar_voz(texto, idioma, voz=None) -> bytes | None`, que nunca lanza error hacia la ruta).
  - Solo se sintetiza si `escuchado` es true, `respuesta` (ya pasada por `limpiar_para_voz`) no está vacía y tiene
    hasta 700 caracteres, y la consulta no pidió `voz: "telefono"` (en ese caso no se llama al TTS, `audio` es `null`
    y no se gasta cuota). También se sintetizan los mensajes fijos (fuera de alcance, pregunta larga).
  - Voz: la que eligió el visitante en `voz`; sin elección, `CHAT_VOZ_TTS_VOZ`. La misma voz se usa en todos los
    modelos de la rotación.
  - Estilo (pedido de Gerald del 20/12/2026: cálida, cercana y con acento chileno, sin leer la instrucción): por qué
    hay dos llamadas. Con `generateContent` el estilo tenía que ir dentro del texto («Dilo con calidez…: texto») y en
    la prueba en el teléfono del 20-12-2026 el modelo leía esa dirección en voz alta. La API Interactions separa el
    estilo del texto en una anotación, y en llamadas reales con los dos modelos 3.8 se pronunció solo la respuesta.
  - Llamada de los modelos `gemini-3.8-*` (Interactions): `POST https://generativelanguage.googleapis.com/v1beta/interactions`
    con la misma `GEMINI_API_KEY` en `x-goog-api-key` y el cuerpo
    `{"model": <modelo>, "input": [{"type": "user_input", "content": [{"type": "text", "text": <respuesta limpia>,
    "annotations": [{"type": "speech_metadata", "style": <estilo>}]}]}], "response_format": {"type": "audio"},
    "generation_config": {"speech_config": [{"voice": <voz>}]}}`. `text` es solo la respuesta; el estilo
    (`ESTILO_VOZ`) depende del idioma efectivo: en español «cálido, cercano y entusiasta, con acento chileno, como una
    guía de parque que conversa con un visitante»; en inglés «warm, friendly and enthusiastic, like a park guide
    chatting with a visitor» (sin acento chileno). El audio es el `data` (base64) del **último** bloque de
    `content[]` con `type == "audio"` dentro de los `steps[]` con `type == "model_output"`. Una respuesta sin audio o
    con otra forma cuenta como fallo de ese modelo y pasa al siguiente.
  - Llamada de `gemini-3.1-flash-tts-preview` (generación anterior, no comprobada con Interactions) y de cualquier otro
    modelo de `CHAT_VOZ_TTS_MODELOS`: `POST …/models/{modelo}:generateContent` con `responseModalities: ["AUDIO"]` y
    `prebuiltVoiceConfig.voiceName`, y **solo el texto**, sin dirección de estilo (la leería en voz alta). Audio en
    `candidates[0].content.parts[].inlineData`.
  - Audio (ambas llamadas): si llega WAV (`RIFF…WAVE`, lo normal: 24 kHz) se entrega igual; si llega PCM sin cabecera
    (`audio/L16` o `audio/pcm` en `mime_type`/`mimeType`, toma `rate=` del mime o 24 kHz) se envuelve en WAV mono de
    16 bits. Otro formato cuenta como fallo de ese modelo.
  - Rotación en orden: `gemini-3.8-flash-lite-tts`, `gemini-3.8-flash-tts`, `gemini-3.1-flash-tts-preview` (cuota
    gratis de 3 por minuto y 10 por día cada uno). Un **429** marca el modelo como agotado en memoria hasta la
    próxima medianoche de `America/Los_Angeles` y pasa al siguiente. Otro error, una respuesta sin audio o un
    intento de **más de 12 s** pasan al siguiente sin marcarlo. Presupuesto total de 20 s por turno (la app espera
    45 s): si no quedan al menos 2 s, no se prueba otro modelo. Si ninguno entrega audio, `audio: null`.
  - Variables: `CHAT_VOZ_TTS` (1 por defecto; 0 apaga y `audio` es siempre `null`), `CHAT_VOZ_TTS_VOZ` (Sulafat por
    defecto; se valida contra las 30 voces prebuilt y una inválida vuelve a Sulafat) y `CHAT_VOZ_TTS_MODELOS` (lista
    separada por comas, opcional; solo minúsculas, cifras, punto y guion).
  - Privacidad: no se guarda ni registra el texto ni el audio; el registro dice solo el modelo y un motivo fijo
    (cuota agotada, HTTP nnn, tiempo agotado, sin conexión, respuesta no válida o sin audio). Tarda unos 6 a 8 s por
    ~14 s de audio (~670 KB de WAV, ~900 KB en base64).
  - Pruebas en `api/pruebas/test_chat_voz_tts.py`, con el proveedor simulado (distingue la URL de Interactions y la de
    `generateContent`, y sus formas de respuesta). Las dos llamadas pasan por `enviar_tts`, así que el fixture autouse
    `sin_voz_natural_real` de `conftest.py` impide que cualquier prueba llame de verdad a Gemini TTS por cualquiera de
    las dos URL.
- **429** (`Retry-After`): cuotas del chat (8/min y 80/día por `cliente`) y además de voz: 6 por minuto y 60 por día
  por `cliente`, y `CHAT_TOPE_VOZ_DIARIO` (600 por defecto) en total.
- **503:** «El modo de voz no está disponible ahora. Escribe tu pregunta.» si `CHAT_VOZ=0`, sin claves o si
  ningún proveedor transcribe. Los demás 503 como en `/chat` (p. ej. si ningún proveedor genera la respuesta).
  El interruptor y las claves se revisan **antes** de las cuotas, así que un modo apagado no gasta cuota.
- Implementación: `api/app/rutas.py` (`conversar_por_voz`), `api/app/servicio_chat.py` (`responder_voz`,
  `transcribir_y_clasificar`, `limpiar_para_voz`), `api/app/limite_chat.py` (`limitar_voz`); pruebas en
  `api/pruebas/test_chat_voz.py`. Variables `CHAT_VOZ` y `CHAT_TOPE_VOZ_DIARIO` documentadas en `infra/.env.ejemplo`.

## App (`movil/src/voz/`)

| Archivo | Qué hace | Responsable |
|---|---|---|
| `tipos.ts` | Contrato común: estados, turnos, configuración, interfaz `ConversacionVoz` del gancho | Claude Code |
| `detectorVoz.ts` | Detector de la tabla de arriba, puro | Codex |
| `maquinaConversacion.ts` | Reductor de estados y transiciones, puro | Codex |
| `textoParaVoz.ts` | Limpia la respuesta para leerla (respaldo del servidor) | Codex |
| `voces.ts` | Elige la voz del teléfono: idioma exacto, luego variante (es-CL, es-419, es-US, es-MX, es-ES / en-US, en-GB), prefiere calidad `Enhanced` | Codex |
| `grabadora.ts` | Envoltorio de `expo-audio`: permiso, modo de audio, grabar con medición, detener y borrar el archivo | Codex |
| `lector.ts` | Envoltorio de `expo-speech`: hablar, detener, eventos de fin | Codex |
| `preferenciaVoz.ts` | Voz elegida en «Voz de la respuesta» (Cálida = Sulafat, Amigable = Achird, Animada = Puck, Del teléfono = `telefono`), recordada en SecureStore (`pasaporte.voz`); viaja como `voz` en `/chat/voz`. Si la elegida no suena, se lee con la del teléfono y la pantalla lo avisa | Claude Code |
| `reproductor.ts` | Reproduce la voz natural (`audio` WAV del servidor) desde la caché y borra el archivo; si no suena en 4 s, el gancho lee con `lector.ts` | Claude Code |
| `../asistente/clienteVoz.ts` | Cliente de `/chat/voz` (tiempo máximo 45 s, mismos tipos de error que `preguntar`) | Codex |
| `useConversacionVoz.ts` | Gancho que une todo y cumple `ConversacionVoz` | Codex |
| `../app/asistente-voz.tsx` | Pantalla del modo voz | agy |
| `../ui/EsferaVoz.tsx` | Esfera animada (Reanimated) que reacciona a `nivel` | agy |
| `../ui/HojaAsistente.tsx` | Botón «Conversar por voz» (solo con `EXPO_PUBLIC_VOZ_ACTIVO=1` y con conexión) | agy |
| `../idiomas/interfaz.json` | Textos en español e inglés | agy |

Reglas de la app:

- El archivo de audio se borra apenas se envía o se descarta. Nada de voz se guarda en SQLite ni en la cola.
- Al salir de la pantalla o pasar a segundo plano (`AppState` distinto de `active`) se detiene la grabación y la
  lectura y el modo queda en pausa. No hay grabación en segundo plano (`enableBackgroundRecording: false`).
- iOS: durante la grabación `setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })`; antes de leer,
  `allowsRecording: false` para que el sonido salga por el altavoz y no por el auricular.
- Los turnos de voz se agregan a la misma conversación del asistente (texto), así que quedan en el chat.
- Estados siempre con texto e ícono, no solo color (RNF06); la transcripción se anuncia con región viva.
- Botones: Silenciar/Activar micrófono, Interrumpir (detiene la lectura y vuelve a escuchar), Terminar.

## Aviso de voz (antes del primer uso)

«Para entender lo que dices, tu voz se envía al servicio de IA de Google (Gemini) a través del servidor del Centro.
No se guarda ni en el teléfono ni en el servidor. Habla solo de tu visita; no digas tu nombre ni datos personales.»
Botones «Aceptar y conversar» y «Prefiero escribir». La decisión se guarda en el teléfono y se puede cambiar.

## Reparto y ramas

Claude Code integra en `etapa-7-entrega` (servidor con `especialista-api`, contrato, uniones, pruebas en teléfono,
revisión). Codex en `C:\proyecto_titulo_codex`, rama `voz-codex`. agy en `C:\proyecto_titulo_agy`, rama `voz-agy`.
Nunca dos agentes en la misma carpeta; solo Claude Code corre pytest; Codex y agy corren solo Jest, `tsc` y lint, y
nunca levantan Expo. Cada agente agrega su línea en «Estado actual» de `06_flujo_trabajo.md`.
