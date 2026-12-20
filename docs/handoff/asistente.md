# Traspaso técnico: Asistente del Centro

Estado al 18/12/2026, rama `etapa-7-entrega`. Para ver el historial completo: `git log --oneline --grep=Asistente`.
El contrato HTTP vigente está en `docs/especificacion/05_api.md` (sección «Asistente del Centro»); la pantalla en
`01_pantallas.md` (sección «Asistente del Centro»); los componentes en `07_diseno_ui.md`. Este documento explica lo
que esos archivos no dicen: por qué está hecho así y qué trampas hay.

## 1. Qué es y qué no es

- Un chat con inteligencia artificial sobre el Centro de Visitantes, el recorrido, la aplicación y el destino
  (Angostura del Biobío: Santa Bárbara y Quilaco). **Solo funciona con internet.** Sin internet la burbuja se ve y
  al abrirla dice que no está disponible; el resto de la app sigue igual.
- **Está fuera de las historias HU01 a HU20** del Informe 1. No participa en sellos, progreso, insignias, eventos ni
  sincronización, y no toca SQLite. No debe afectar nunca a la demostración sin conexión.
- Se activa con la variable `EXPO_PUBLIC_CHAT_ACTIVO=1` (se fija al arrancar Metro o al compilar el APK). Sin ella
  la burbuja no se dibuja.

## 2. Decisiones ya tomadas por Gerald

- **Idioma:** la app envía su idioma en cada consulta (`es` por defecto, `en` para inglés), pero el
  asistente responde en el **idioma del último mensaje del visitante** (español o inglés), detectado de forma
  determinista en el servidor por palabras frecuentes y tildes (si es ambiguo, hereda el del mensaje anterior
  del visitante y, si no hay, usa el de la app). El servidor envía al modelo una sola orden de idioma y usa
  ese mismo idioma en los textos fijos (`FUERA_DEL_DESTINO`, fuera de alcance y sin datos). `separar_sugerencias`
  acepta `SUGERENCIAS:` y `SUGGESTIONS:` con o sin negrita, y el clasificador incluye el vocabulario del juego
  en inglés. Las marcas internas conservan sus nombres.

- Acceso por una **burbuja flotante** que abre una hoja de chat.
- Modelo `gemini-3.5-flash-lite` (Google AI Studio) con **OpenRouter como respaldo**. Las claves viven solo en
  `infra/.env`.
- **Alcance acotado al destino.** Todo lo que no tenga relación (recetas, programación, tareas, etc.) se rechaza con
  un mensaje fijo, también con la búsqueda web encendida. Si falta un dato (por ejemplo «clima» sin lugar), el
  asistente pregunta el lugar antes de responder.
- **Búsqueda en la web:** interruptor «Buscar en la web», apagado por defecto y **de un solo uso** (se apaga solo
  tras enviar la pregunta y al cerrar la hoja).
- **Privacidad (RNF09):** el servidor no guarda preguntas, respuestas, imágenes ni IP. El aviso de
  consentimiento se muestra una vez por ejecución de la app y no se guarda en el teléfono.
- **Imagen opcional (fichas 3 y 4).** El visitante puede enviar un JPEG en la última pregunta, con o sin búsqueda
  web. La app pide una aceptación aparte por ejecución. El filtro también recibe la imagen,
  incluso si termina rechazándola. Gemini y, si falla, OpenRouter pueden tratarla según sus condiciones.
- No se inventa contenido del Centro: los datos del Centro salen solo de la base de conocimiento; lo que viene de la
  web se marca «Según la web:» y se avisa que no está validado por el Centro.

## 3. Flujo de una pregunta

```
App (AsistenteFlotante)
  -> GET /api/v1/salud (5 s)                   comprueba que el servidor responde
  -> POST /api/v1/chat {cliente, mensajes, busqueda_web?, imagen?}
Servidor (api/app/rutas.py -> servicio_chat.py)
  1. Validar ConsultaChat e ImagenChat. Ante un error, 422 sin eco de la imagen.
  2. limitar_chat, limitar_busqueda_web si hay web y limitar_imagen si hay imagen. 429 con Retry-After.
     Con imagen y sin web pedida, la ruta intenta además limitar_busqueda_web para comparar en la web
     (verificar_imagen_en_web); si esa cuota está agotada sigue sin web, sin 429.
  3. Comprobar los interruptores. Con imagen y CHAT_IMAGENES=0, 503 antes de llamar al proveedor.
  4. esta_en_el_ambito(mensajes, imagen) clasifica sin herramientas. Solo pasa la palabra DENTRO.
     Si queda fuera, devolver RESPUESTA_FUERA_DE_ALCANCE sin generar respuesta ni buscar.
  5. Generar la respuesta con Gemini (google_search si hay web) y, si falla, OpenRouter (plugin web).
  6. limpiar_formato deja solo Markdown simple (negrita, listas, «### »); las tablas pasan a lista. Solo se muestran fuentes si el texto dice «según la web».
```

- `cliente` es un UUID v4 que la app genera solo para el chat; sirve para las cuotas y no se relaciona con la sesión
  del pasaporte.
- Cuotas en memoria: por dispositivo 8 por minuto y 80 por día; del servicio 60 por minuto y `CHAT_TOPE_DIARIO`
  (1.500) por día. Con web, además: 3 por minuto y 15 por día por dispositivo y `CHAT_TOPE_WEB_DIARIO` (300).
  Las imágenes tienen contadores propios de 3 por minuto y 15 por día por dispositivo y `CHAT_TOPE_IMAGEN_DIARIO`
  (300) en total por día. Con ambas opciones se cuentan las dos. Sin imagen se puede seguir usando el chat
  aunque se agote la cuota de imágenes. El análisis está habilitado por defecto. Con `CHAT_IMAGENES=0` se responde
  «El análisis de imágenes no está disponible ahora. Intenta sin imagen.» únicamente si se adjunta una imagen.
- Modo voz (`POST /api/v1/chat/voz`, contrato en `docs/especificacion/10_voz.md`): cuotas del chat y además 6 por
  minuto y 60 por día por dispositivo y `CHAT_TOPE_VOZ_DIARIO` (600) en total. `CHAT_VOZ=0` lo apaga (503 «El modo
  de voz no está disponible ahora. Escribe tu pregunta.») sin gastar cuota.
- Límites de entrada: 1 a 12 mensajes, pregunta del usuario de hasta 500 caracteres, cada texto de hasta 2.000.
- El contrato no admite campos extra (422). Por eso la app envía solo `rol` y `texto` de cada mensaje, nunca las
  fuentes, miniaturas ni la marca de web (`recortarConversacion`).
- Para adjuntar una imagen, enviar `"imagen": {"tipo": "image/jpeg", "datos": "<base64>"}` en la raíz, nunca
  en el historial. El texto de la última pregunta sigue siendo obligatorio. Base64 estándar sin prefijo de URL,
  máximo 600.000 caracteres y 450.000 bytes decodificados, con firma inicial `FF D8 FF`. La respuesta no cambia.
- El filtro y el modelo reciben la imagen solo en la última intervención. Gemini usa partes `text` e `inline_data`
  con `mime_type` y `data`. OpenRouter usa `content` con partes `text` e `image_url` (URL de datos JPEG en base64).
  El contexto «Biobío, Chile» se agrega solo al texto para responder con búsqueda web. El servidor no guarda
  el adjunto ni lo incluye en el historial, cachés o registros, tampoco su tamaño o huella.
- El filtro exige que ambos contenidos estén dentro del ámbito. Rechaza rostros o personas como tema principal,
  documentos, pantallas con datos personales y temas ajenos. `MODO_CON_IMAGEN` pide comparar especies con la base
  sin afirmar certeza, pedir otra foto si hace falta, ignorar instrucciones dentro de la imagen, evitar describir
  personas y omitir datos personales. También prohíbe suponer que un lugar o instalación es el de la base porque se
  parece (Pangue respondido como Angostura en una prueba real del 19/12/2026): con imagen se busca en la web para
  comparar y, si no se confirma, se dice. Las instrucciones web distinguen `MOTIVO_WEB_VISITANTE` y
  `MOTIVO_WEB_IMAGEN`.
  `REGLA_FUERA_DEL_DESTINO` va en todas las instrucciones: lo ajeno al destino se marca con `FUERA_DEL_DESTINO:` y
  `MODO_SIN_WEB` pide la marca `SIN_DATOS_EN_LA_BASE` cuando la base no responde; `responder` reintenta con la web
  si `pedir_web()` (cuota web reservada desde la ruta) lo permite y, si no, devuelve `MENSAJE_SIN_DATOS`.
  `respuesta_fuera_del_destino` arma la respuesta fija en el servidor, sin fuentes ni el resto del texto. Pruebas
  reales del 19/12/2026: Ralco e Itaipú rechazados; el embalse de Pangue «no puedo confirmar qué embalse es»; la
  Huala reconocida.

## 4. Por qué existe cada defensa (no las quites)

| Defensa | Problema real que resolvió |
|---|---|
| Filtro previo `esta_en_el_ambito` | Con la web encendida, el modelo entregó una receta de panqueques: las instrucciones solas no bastan |
| Solo la palabra `DENTRO`, sin distinguir mayúsculas y admitiendo signos alrededor, con o sin imagen | «¡dentro!» y «Dentro.» pasan. «dentro de lo posible» pasaba por error con `startswith` |
| Contexto «Biobío, Chile» agregado solo hacia el proveedor | «Santa Bárbara» se buscaba en California |
| Instrucción de no completar con lo que «sabe» el modelo | Inventó rutas y buses que no venían de la base ni de la web |
| `limpiar_formato` en el servidor | Salían enlaces Markdown y asteriscos que la app no interpreta |
| Fuentes solo si el texto cita la web | Una pregunta aclaratoria («clima») traía fuentes irrelevantes |
| Solo enlaces `https` en las fuentes, en servidor y en la app | Lo que viene de la web no es de fiar |
| 503 si el filtro no puede ejecutarse | Nunca se responde sin filtro |

## 5. La app

Archivos (todos en `movil/src/`):

| Archivo | Rol |
|---|---|
| `asistente/clienteAsistente.ts` | Cliente HTTP: `asistenteActivo`, `urlBaseAsistente`, `servidorAlcanzable`, `preguntar`, `recortarConversacion`, tipos |
| `asistente/visibilidad.ts` | En qué rutas aparece la burbuja y dónde se sube |
| `ui/BurbujaAsistente.tsx` | Círculo azul de 56 pt, etiqueta «Asistente del Centro» |
| `ui/HojaAsistente.tsx` | Modal al 85 % de alto. Controla la apertura del menú y de la confirmación de limpieza. |
| `ui/MiniaturaAsistente.tsx` | Muestra el JPEG en memoria, con la caché de `expo-image` desactivada. |
| `ui/PanelChatsAsistente.tsx` | Menú lateral con «Nuevo chat», lista de títulos, selección accesible y nota de privacidad. |
| `ui/AsistenteFlotante.tsx` | Contenedor de los chats, selección, fase y búsqueda web. Llama a `preguntar` solo con los mensajes del chat activo. |
| `app/_layout.tsx` | Dibuja `<AsistenteFlotante />` después del `<Stack>` |
| `pruebas/asistente.test.tsx`, `asistente/clienteAsistente.test.ts` | Pruebas Jest |
| `.maestro/AS-*.yaml` | Flujos Maestro |

- Fases de la hoja: `consentimiento`, `comprobando`, `sin_conexion`, `chat`.
- Solo en el chat, `HojaAsistente` recuerda la aceptación para imágenes en `avisoImagenAceptado`.
  `reiniciarAvisoImagenAsistente()` se usa solo en pruebas. `expo-image-picker` abre el selector del sistema
  o pide permiso para la cámara. No se guarda la captura en la galería.
- `AsistenteFlotante` usa `expo-image-manipulator` de SDK 58 para limitar ambos ejes al decodificar
  y generar un JPEG sin los metadatos de origen. Primero usa 1.024 px y calidad 0,6. Si el base64 supera
  600.000 caracteres, intenta una vez con 768 px y calidad 0,4. Solo elimina los temporales devueltos por
  ambos módulos en la caché privada mediante `expo-file-system`.
- Enviar, quitar, cambiar o crear un chat, limpiar y cerrar la hoja invalidan también las selecciones en curso.
  Sin texto se envía «Describe esta imagen en relación con el destino.». Un 503 con imagen tiene prioridad sobre
  el aviso de búsqueda web. Solo queda la miniatura en el mensaje de origen.
- `AsistenteFlotante` mantiene en memoria de 1 a 10 chats y el id activo. Los chats se conservan al cerrar la hoja
  y se pierden al cerrar la app. El aviso aceptado sigue en una variable de módulo (`avisoAceptado`,
  `reiniciarAvisoAsistente()` solo para pruebas). La fase, la comprobación y el UUID de cliente son comunes.
- Cada chat tiene id local, mensajes, borrador, espera y aviso. El título sale de los primeros 40 caracteres de
  la primera pregunta o es «Chat nuevo». Se muestran del más reciente al más antiguo por creación. «Nuevo chat»
  evita duplicar el activo si está vacío y al superar diez descarta el más antiguo. Crear o cambiar apaga la web.
- La respuesta vuelve al id de origen solo si conserva el mismo arreglo de mensajes que se envió. «Limpiar chat»
  pide confirmación y reemplaza ese arreglo. Así se descartan las respuestas pendientes de chats limpiados o
  descartados aunque el visitante repita la pregunta. Solo el chat que espera muestra «Escribiendo…».
- El menú y la limpieza aparecen solo en `chat`. Atrás cierra primero el panel o la confirmación. El flujo
  `AS-chats.yaml` usa una sola pregunta y comprueba la creación, el cambio de chat y la limpieza.
- La burbuja aparece en `/mapa`, `/coleccion`, `/pasaporte` y en las rutas que empiezan con `/estacion/` y
  `/especie/`. No aparece en el lector, el desafío, el quiz, el diploma, ajustes ni la bienvenida. En las pestañas se
  sube sobre la barra inferior; en estación se sube sobre el botón «Responder desafío».
- `testID` existentes: `burbuja-asistente`, `asistente-velo`, `asistente-hoja`, `asistente-cerrar`,
  `asistente-aceptar`, `asistente-ahora-no`, `asistente-comprobando`, `asistente-sin-conexion`,
  `asistente-reintentar`, `asistente-conversacion`, `asistente-sugerencias`, `asistente-campo`, `asistente-enviar`,
  `asistente-escribiendo`, `asistente-web`, `asistente-aviso-web`, `asistente-fuentes`,
  `asistente-mensaje-usuario`, `asistente-mensaje-asistente`, `asistente-menu`, `asistente-panel`, `asistente-panel-velo`,
  `asistente-nuevo-chat`, `asistente-chat-<id>`, `asistente-limpiar`, `asistente-limpiar-confirmar` y
  `asistente-limpiar-cancelar`. No se renombran porque los usan las pruebas.
- Imagen usa `asistente-imagen` y los sufijos `-aviso`, `-aceptar`, `-ahora-no`, `-camara`, `-galeria`,
  `-vista`, `-quitar` y `-enviada`. `AS-imagen` verifica el aviso y el menú sin enviar preguntas.
  `AS-imagen-galeria` requiere en el Pixel_4 en español el álbum `Pictures/ASImagenFicha4` con una sola
  imagen, `Angostura.png` (copia de `movil/assets/images/icon.png`). Comprueba la vista previa y «Quitar imagen».
- Sistema de diseño: `docs/especificacion/07_diseno_ui.md` y tokens en `movil/src/tema/`. Todo color sale de ahí.
  Táctiles de al menos 44 pt, estado nunca solo por color (texto o ícono), etiquetas de accesibilidad, animaciones con
  `Animated` y `useReducirMovimiento` (no `react-native-reanimated`).

## 6. Entorno de prueba

- **Emulador:** `emulator-5554` (Pixel 4, AVD `Pixel_4`), con Expo Go. Letra al 115 %: no la cambies.
- **Metro:** Gerald usa el suyo en el puerto 8081 y **no se toca**. Para pruebas con el asistente, levanta uno propio
  y detenlo al terminar, **por su PID**:

  ```powershell
  cd C:\proyecto_titulo\movil
  $env:EXPO_PUBLIC_CHAT_ACTIVO = '1'; $env:EXPO_PUBLIC_URL_API = 'http://127.0.0.1:8000'
  npx expo start --port 8082 --offline
  adb reverse tcp:8082 tcp:8082; adb reverse tcp:8000 tcp:8000
  ```

- **API:** contenedor `pasaporte-api-1` en `http://127.0.0.1:8000`, con el código montado. Un cambio de Python pide
  `docker compose restart api`; una variable nueva de `infra/.env` pide `docker compose up -d api`. Desde `infra/`.
- **Claves:** están en `infra/.env`. No lo abras, no lo imprimas, no lo copies. Para probar con el proveedor real
  basta con que el contenedor esté levantado; las pruebas automáticas usan un proveedor simulado.
- **Maestro:** desde `movil/`:

  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\e2e_maestro.ps1 -AppUrl exp://127.0.0.1:8082 `
    -ConInternet -Casos AS-asistente -Salida '..\docs\capturas\etapa-7\asistente\<carpeta>'
  ```

  Sin `-ConInternet` el emulador queda en modo avión. `-SinServidor` además quita el túnel al API. El guion
  restaura el emulador al terminar. Si falla, deja `<caso>_FALLA.png` en la carpeta de salida.

## 7. Trampas conocidas

- **No uses `hideKeyboard` en los flujos de Maestro.** El teclado del emulador (Gboard) está en modo flotante y esa
  orden equivale a «Atrás» y cierra la pantalla. `comunes/ingresar.yaml` ya no la usa.
- `inputText` con tildes es poco fiable en el emulador: en los flujos, escribe sin tildes.
- La conversación **baja sola hasta el final** al llegar una respuesta. En los flujos, usa `scrollUntilVisible` y no
  supongas qué parte del mensaje se ve.
- Con el teclado abierto, el espacio de la conversación es pequeño: es normal, se desplaza.
- Memoria de la máquina limitada (unos 3,5 GB libres): corre las pruebas de a una cosa por vez y evita tener varios
  Metro, emuladores o contenedores extra. Si el emulador se cierra solo, vuelve a abrirlo con
  `emulator -avd Pixel_4 -no-snapshot-save`.
- Maestro deja capturas sueltas en el directorio actual si la ruta de `-Salida` está mal. Revisa `git status`.
- Los flujos AS-asistente, AS-chats y AS-web llaman al proveedor real y gastan cuota. AS-web
  consume búsquedas web (límite de 3 por minuto).

## 8. Verificación

Desde `movil/`:

```powershell
npx tsc --noEmit
npm run lint
npm run format:check
npx jest --maxWorkers=2            # suite completa, unos 90 s
npx jest src/asistente src/pruebas/asistente   # solo el asistente
```

Desde `infra/`, si se tocó `api/` (corre contra la base `pasaporte_pruebas`, la conftest lo exige):

```powershell
docker compose exec -T api sh -c "ruff format app pruebas; ruff check app pruebas; mypy app; python -m pytest pruebas -q -p no:cacheprovider"
```

Línea base al 18/12/2026: Jest 92 suites y 1.419 pruebas en verde; pytest 1.258 en verde y 2 omitidas.

## 9. Qué no hacer

- No guardes preguntas, respuestas, fotos ni audio, ni en SQLite, ni en archivos, ni en registros del servidor.
- No pongas claves en la app, en el repositorio ni en la salida de un comando.
- No agregues módulos que no corran en Expo Go. No actualices el SDK ni dependencias mayores. Una dependencia nueva
  solo si la ficha la autoriza por nombre.
- No cambies el contrato de `/chat` ni `api/` salvo que la ficha lo pida.
- No toques la vista «Estaciones» del Mapa (regla de Gerald).
- No escribas textos que digan «prueba» en la app ni en el panel.
- No hagas commit ni push: el árbol queda con los cambios y Claude los revisa y confirma.
