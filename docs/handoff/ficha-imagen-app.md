# Ficha 4: imagen en el asistente, parte de la app (agregar imagen y tomar foto)

Agente sugerido: Codex (o Antigravity CLI). Solo `movil/`; no toca `api/` ni `infra/`. Empieza **solo después** de que la
ficha 3 (servidor) esté revisada y confirmada en un commit: la app consume el contrato que esa ficha deja en
`docs/especificacion/05_api.md`.

## Antes de entregarla (decisiones ya confirmadas por Gerald el 18/12/2026)

- Una imagen por pregunta, de la galería o de la cámara, con **vista previa** y botón «Quitar» antes de enviar.
- **Aceptación aparte** la primera vez que se use una imagen, por ejecución de la app. No se guarda en el teléfono.
- **No se guarda nada:** la imagen se descarta al enviar, al quitarla, al cambiar de chat y al cerrar la hoja. La
  captura de la cámara no va a la galería.
- La imagen se **reduce en el teléfono** (unos 1.024 px por lado, JPEG comprimido) antes de enviarla; eso elimina los
  metadatos, incluida la ubicación.
- Solo temas del destino (lo decide el servidor). Compatible con «Buscar en la web»; son interruptores independientes.
- Se autoriza instalar **dos** dependencias, con `npx expo install` desde `movil/`: `expo-image-picker` y
  `expo-image-manipulator`. Ninguna otra.

## Objetivo

Que en el chat del asistente el visitante pueda adjuntar una foto (tomada en el momento o elegida de la galería) a su
pregunta, y que el asistente la analice, para consultas como «¿qué especie es esta?» o «¿qué lugar es este?».

## Alcance: qué puedes tocar

- `movil/src/asistente/clienteAsistente.ts` y su prueba.
- `movil/src/ui/HojaAsistente.tsx`, `movil/src/ui/AsistenteFlotante.tsx`, `movil/src/ui/index.ts` y componentes
  nuevos pequeños en `movil/src/ui/` (por ejemplo `VistaPreviaImagenAsistente.tsx`).
- `movil/package.json` y `movil/package-lock.json`, **solo** por las dos dependencias.
- `movil/app.json`: solo la configuración de permisos descrita abajo.
- `movil/src/pruebas/asistente.test.tsx`, pruebas nuevas y un flujo `movil/.maestro/AS-imagen.yaml`.
- Documentación: `docs/especificacion/01_pantallas.md`, `docs/especificacion/07_diseno_ui.md` y
  `docs/handoff/asistente.md`.

No toques: `api/`, `infra/`, SQLite, la sincronización, la vista «Estaciones» del Mapa ni otras dependencias.

## Verifica primero que corre en Expo Go

Instala los dos paquetes, abre la app en Expo Go (emulador Android) y confirma que importarlos y llamar a sus
funciones no rompe la app. Lee la documentación de la versión **instalada** en `node_modules` (la API de
`expo-image-manipulator` cambió entre versiones). Si alguno no funciona en Expo Go con SDK 58, **detente y repórtalo**;
no busques alternativas ni módulos nativos.

## Comportamiento exacto

**Controles.** En el área de entrada, junto al campo, un botón «Imagen» (ícono y texto o etiqueta accesible) que abre
un menú pequeño con «Tomar foto» y «Elegir de la galería». Deshabilitado mientras el asistente está respondiendo.

**Aviso de consentimiento aparte.** La primera vez que el visitante toca «Imagen» en esta ejecución de la app, se
muestra una capa como la de «Limpiar chat» (misma técnica que ya usa la hoja), con este texto y dos botones
«Aceptar y continuar» y «Ahora no»:

> La imagen se envía por internet a nuestro servidor y a un servicio de inteligencia artificial de Google para
> analizarla. No la guardamos. Evita fotos con personas, rostros, documentos o datos personales. Para reconocer
> especies, las respuestas son solo orientativas y pueden tener errores.

«Ahora no» cierra la capa y no abre la cámara ni la galería. La aceptación vive en una variable de módulo (como
`avisoAceptado`), con una función `reiniciar…` solo para pruebas; no se guarda en el teléfono.

**Obtener la imagen.**
- «Tomar foto»: pide permiso de cámara con `expo-image-picker` y abre la cámara. Sin permiso o con permiso denegado:
  aviso breve en la hoja («No hay permiso para usar la cámara. Puedes elegir una foto de la galería.»), sin cerrar
  nada.
- «Elegir de la galería»: selector del sistema, una sola imagen. No fuerces permisos de lectura si el selector del
  sistema no los necesita.
- Si el visitante cancela, no pasa nada.

**Reducir antes de enviar.** Con `expo-image-manipulator`, redimensiona a un máximo de 1.024 px en el lado mayor,
guarda como JPEG con compresión alrededor de 0,6 y pide el resultado en base64. Si el base64 supera 600.000
caracteres, reintenta una vez con menos tamaño y más compresión; si aun así supera el tope, avisa («La imagen es
demasiado grande. Intenta con otra.») y no la adjunta.

**Vista previa.** Debajo de los mensajes y sobre el campo: una miniatura (con etiqueta accesible «Imagen adjunta») y un
botón «Quitar imagen» de al menos 44 pt. Con una imagen adjunta se puede enviar aunque el campo de texto esté vacío:
en ese caso la app envía el texto por defecto «Describe esta imagen en relación con el destino.».

**Enviar.** `preguntar(deps, mensajes, busquedaWeb, imagen?)` agrega al cuerpo
`imagen: { tipo: 'image/jpeg', datos }` solo cuando hay imagen, tal como define la ficha 3. Solo viaja la imagen de la
pregunta actual: `recortarConversacion` sigue enviando solo `rol` y `texto` de los mensajes anteriores.

**Un solo uso, como «Buscar en la web».** La imagen pendiente se descarta al enviar, al quitarla, al **cambiar de chat
o crear uno nuevo**, al limpiar el chat y al cerrar la hoja. El estado vive en `AsistenteFlotante`.

**En la conversación.** El mensaje del visitante muestra la miniatura de lo que envió. Esa miniatura vive solo en
memoria (por ejemplo, un `data:` URI del JPEG reducido), forma parte del mensaje de ese chat y desaparece al limpiar el
chat o cerrar la app. Nunca escribas la imagen en disco por tu cuenta. Los archivos temporales que creen el selector o
el manipulador en la caché de la app se eliminan con la API de `expo-file-system` (ya instalada) una vez leída la
imagen; es la única forma de borrado autorizada, y solo sobre esos archivos temporales.

**Errores del servidor.** Un 503 cuando se envió imagen: aviso «El análisis de imágenes no está disponible ahora.
Puedes volver a preguntar sin imagen.», con un nuevo resultado `imagen_no_disponible` en `ResultadoAsistente` (si se
enviaron imagen y web a la vez, prevalece este mensaje). Cualquier otro fallo mantiene los avisos actuales. El 429 y la
respuesta «Eso no está disponible en este asistente» se muestran como siempre.

**Sin conexión.** Todo esto solo existe dentro del chat, que ya exige internet; no cambia nada fuera de él.

## Permisos para el APK

Agrega `expo-image-picker` a los `plugins` de `app.json` con textos de permiso en español. Como `expo-camera` ya declara
el permiso de cámara con el texto «La cámara se usa solo para leer los códigos QR de las estaciones.», que dejaría de
ser cierto, **actualiza el texto en los dos plugins** a algo equivalente a: «La cámara se usa para leer los códigos QR
de las estaciones y, si lo eliges, para tomar una foto que envías al asistente.». Mantén en `expo-camera`
`microphonePermission: false` y `recordAudioAndroid: false`, y desactiva el micrófono también en `expo-image-picker`.
No agregues permisos de ubicación ni de grabación de audio. Informa en el informe final qué permisos quedan declarados
en el APK.

## Accesibilidad y diseño

Táctiles de al menos 44 × 44 pt, etiquetas en español, estado nunca solo por color, colores y espaciados desde
`movil/src/tema/`, texto ampliable al 200 %, sin textos que digan «prueba». Animaciones solo con `Animated` y
`useReducirMovimiento`. Nuevos `testID`: `asistente-imagen` (botón), `asistente-imagen-camara`,
`asistente-imagen-galeria`, `asistente-imagen-aviso`, `asistente-imagen-aceptar`, `asistente-imagen-ahora-no`,
`asistente-imagen-vista`, `asistente-imagen-quitar`. No renombres los existentes.

## Pruebas obligatorias

Jest, con `expo-image-picker`, `expo-image-manipulator` y `expo-file-system` simulados: el botón abre el menú y no abre
nada antes de aceptar el aviso; «Ahora no» no abre cámara ni galería; el aviso se muestra una sola vez por ejecución;
permiso de cámara denegado muestra el aviso; la imagen se reduce con los parámetros pedidos y, si supera el tope, se
reintenta una vez y luego se rechaza; la vista previa y «Quitar imagen»; se puede enviar solo con imagen y sale el
texto por defecto; el cuerpo enviado incluye `imagen` solo en esa pregunta y los mensajes anteriores no la llevan; la
imagen se descarta al enviar, al cambiar de chat, al crear chat, al limpiar y al cerrar la hoja; el mensaje del
visitante muestra la miniatura y esta no se envía en preguntas siguientes; el 503 con imagen muestra el aviso
correspondiente; los controles de imagen se deshabilitan mientras se espera la respuesta; la respuesta que llega a otro
chat no mezcla imágenes; interacción con «Buscar en la web» activa a la vez. En `clienteAsistente.test.ts`: cuerpo con y
sin `imagen`, `imagen_no_disponible`.

Maestro, flujo nuevo `AS-imagen.yaml` (modelo: `AS-asistente.yaml`, con `-ConInternet`): abrir el menú «Imagen», ver
«Tomar foto» y «Elegir de la galería», comprobar que aparece el aviso aparte, y que «Ahora no» no abre el selector.
Capturas en `docs/capturas/etapa-7/asistente/imagen/`. Si puedes automatizar con estabilidad la elección de una imagen
de la galería del emulador (por ejemplo cargándola con `adb push` a `/sdcard/Pictures`), hazlo en un segundo flujo y
verifica que aparece la vista previa; **sin llamar al proveedor real**. Si no es estable, decláralo.

**Declara en el informe lo que no se puede verificar de forma automática:** la captura real con la cámara, que el
análisis real de una foto funcione y que se vea bien en un teléfono físico o en un iPad. Eso lo comprueban Claude y
Gerald. No lo des por aprobado.

Regresión: corre solo los flujos que no envían preguntas (`AS-imagen`, el de galería si lo hiciste y `AS-oculta`) y toda
la suite Jest. `AS-asistente`, `AS-web` y `AS-chats` consumen cuota del proveedor real: decláralos pendientes y Claude los
corre al revisar. No crees servidores simulados ni scripts fuera del alcance.

## Prompt para copiar

```
Lee, en este orden: AGENTS.md, CLAUDE.md, docs/handoff/README.md, docs/handoff/asistente.md,
docs/especificacion/05_api.md (sección Asistente del Centro) y docs/handoff/ficha-imagen-app.md. Rama
etapa-7-entrega.

Gerald te autoriza implementar SOLO la ficha 4 (imagen en el asistente, parte de la app), con las decisiones y el
alcance que ahí se indican, que están confirmadas, incluida la instalación de DOS dependencias con
`npx expo install` desde movil/: expo-image-picker y expo-image-manipulator. No instales nada más. No hagas commit ni
push. No toques api/ ni infra/. No abras ni muestres infra/.env. No toques el Metro del puerto 8081. El borrado de
archivos temporales de caché se hace solo con la API de expo-file-system, como indica la ficha.

Antes de escribir código, resume en pocas líneas qué entendiste y qué archivos vas a tocar. Primero comprueba que los
dos paquetes corren en Expo Go; si no, detente y repórtalo. Si algo contradice otro documento o necesita una decisión
que la ficha no cubre, detente y pregunta.

Al terminar, deja los cambios sin confirmar y entrega el informe final de la ficha, con la salida real de cada
verificación.
```

## Informe final que debes entregar

1. Lista de archivos creados y modificados (`git status --short`), con las versiones exactas instaladas de
   `expo-image-picker` y `expo-image-manipulator`, y los permisos que quedan declarados en `app.json`.
2. Resultado de la comprobación en Expo Go (qué hiciste y qué viste).
3. Salida real de `npx tsc --noEmit`, `npm run lint`, `npm run format:check` y `npx jest --maxWorkers=2`.
4. Resultado de Maestro: `AS-imagen` (y el segundo flujo si lo hiciste), `AS-asistente`, `AS-web`, `AS-chats` y
   `AS-oculta`, con la ruta de las capturas.
5. Qué quedó sin cubrir o qué decisión tomaste que no estaba en la ficha, y por qué.
6. Confirmación de que no hay commits, no hay claves, no hay archivos fuera del alcance, no se llamó a proveedores
   reales y tu Metro propio quedó detenido (si lo usaste).
