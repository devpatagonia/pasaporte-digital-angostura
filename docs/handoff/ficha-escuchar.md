# Ficha 2: botón «Escuchar» en las respuestas del asistente

Agente sugerido: Codex. Solo `movil/`; no toca `api/` ni `infra/`. Va **después** de las fichas 1, 3 y 4 (todas tocan
`HojaAsistente.tsx` o su contenedor): empieza solo cuando la ficha 4 esté revisada y confirmada en un commit.

## Antes de entregarla (lo confirma Gerald)

- [ ] La lectura en voz alta es **manual**: nunca empieza sola.
- [ ] Se autoriza instalar **una** dependencia: `expo-speech`, con `npx expo install expo-speech` (versión que
      corresponde al SDK 58). Ninguna otra.
- [ ] Solo se lee la respuesta del asistente, no las fuentes ni los mensajes del visitante.

## Objetivo

Que cada respuesta del asistente tenga un botón «Escuchar» que la lea en voz alta con la voz del propio teléfono o
iPad, y «Detener» mientras lee. La voz se genera **en el dispositivo**: no se envía audio ni texto adicional a
ningún servicio, y no cambia el aviso de privacidad.

## Alcance: qué puedes tocar

- `movil/src/ui/HojaAsistente.tsx` y `movil/src/ui/AsistenteFlotante.tsx` (o un componente nuevo pequeño en
  `movil/src/ui/`, por ejemplo `BotonEscuchar.tsx`, y su export en `index.ts`).
- `movil/package.json` y `movil/package-lock.json`, **solo** por la instalación de `expo-speech`.
- Pruebas Jest nuevas o ampliadas, y un flujo `movil/.maestro/AS-escuchar.yaml`.
- Documentación: `docs/especificacion/01_pantallas.md` (sección «Asistente del Centro»),
  `docs/especificacion/07_diseno_ui.md` y `docs/handoff/asistente.md`.

No toques: `api/`, `infra/`, `clienteAsistente.ts`, el esquema SQLite, la sincronización, ni otras dependencias.

## Comportamiento exacto

- Debajo de cada mensaje del **asistente** aparece el botón «Escuchar» (ícono de altavoz **y** texto). Al tocarlo,
  lee el texto de esa respuesta y el botón pasa a «Detener» (ícono y texto). Al tocar «Detener» o al terminar, vuelve
  a «Escuchar».
- Una sola lectura a la vez: si se toca «Escuchar» en otra respuesta, la anterior se detiene.
- La lectura se detiene siempre que: se cierra la hoja, llega o se envía una pregunta nueva, el visitante cambia de
  chat (si existe la ficha 1), se limpia el chat o se desmonta el componente.
- Idioma `es-CL` (si el sistema no lo tiene, que use el español disponible; no lo fuerces). Se lee `m.texto` tal
  como se muestra; la marca «Respuesta con búsqueda en la web» y las fuentes **no** se leen.
- Si la lectura falla o el teléfono no tiene voz instalada: aviso breve en el área de avisos de la hoja («No se pudo
  leer la respuesta en voz alta en este dispositivo.»), sin cerrar nada ni afectar el resto.
- Sin lectura automática en ningún caso.

## Verifica primero que corre en Expo Go

Antes de escribir la interfaz: instala el paquete, abre la app en Expo Go (emulador Android) y confirma que importar
y llamar a `Speech.speak` no rompe la app. Si `expo-speech` no funciona en Expo Go con SDK 58, **detente y repórtalo**;
no busques alternativas ni módulos nativos.

## Accesibilidad y diseño

Táctil de al menos 44 × 44 pt; etiqueta accesible que cambie con el estado («Escuchar esta respuesta» / «Detener la
lectura»); el estado se ve por texto e ícono, nunca solo por color; colores y espaciados desde `movil/src/tema/`. No
agregues textos que digan «prueba». Nuevos `testID`: `asistente-escuchar` (el botón; si hay varias respuestas usa un
sufijo con el índice del mensaje).

## Pruebas obligatorias

Jest, con `expo-speech` simulado (`jest.mock('expo-speech', ...)`): al tocar «Escuchar» se llama a `speak` con el
texto exacto de la respuesta y `language: 'es-CL'`; el botón cambia a «Detener»; «Detener» llama a `stop`; al terminar
(`onDone`) vuelve a «Escuchar»; leer otra respuesta detiene la anterior; cerrar la hoja y enviar una pregunta nueva
detienen la lectura; el texto leído no incluye la marca de web ni las fuentes; un error de lectura (`onError`) muestra
el aviso; los mensajes del visitante no tienen el botón.

Maestro, flujo nuevo `AS-escuchar.yaml` (modelo: `AS-asistente.yaml`, con `-ConInternet`): preguntar `hola`, tocar
«Escuchar» y ver que el botón cambia de estado o que, si el emulador no tiene voz, aparece el aviso de error; en
ambos casos la hoja sigue funcionando. Capturas en `docs/capturas/etapa-7/asistente/escuchar/`.

**Declara en el informe lo que no se puede verificar de forma automática:** que se oiga el audio. Eso lo comprueba
Gerald en un teléfono físico. No lo des por aprobado.

Regresión que debe seguir pasando: `AS-asistente`, `AS-web`, `AS-chats` (si la ficha 1 ya está) y la suite Jest.

## Prompt para copiar

```
Lee, en este orden: AGENTS.md (o GEMINI.md), CLAUDE.md, docs/handoff/README.md, docs/handoff/asistente.md y
docs/handoff/ficha-escuchar.md. Rama etapa-7-entrega.

Gerald te autoriza implementar SOLO la ficha 2 (botón «Escuchar» con expo-speech), con las decisiones y el alcance que
ahí se indican, incluida la instalación de UNA dependencia: expo-speech, con `npx expo install expo-speech` desde
movil/. No instales nada más. No hagas commit ni push. No toques archivos fuera de los que la ficha permite. No abras
ni muestres infra/.env. No toques el Metro del puerto 8081.

Antes de escribir código, resume en pocas líneas qué entendiste y qué archivos vas a tocar. Primero comprueba que
expo-speech corre en Expo Go; si no, detente y repórtalo. Si algo contradice otro documento o necesita una decisión
que la ficha no cubre, detente y pregunta.

Al terminar, deja los cambios sin confirmar y entrega el informe final de la ficha, con la salida real de cada
verificación.
```

## Informe final que debes entregar

1. Lista de archivos creados y modificados (`git status --short`), con la versión exacta de `expo-speech` que quedó en
   `package.json`.
2. Resultado de la comprobación en Expo Go (qué hiciste y qué viste).
3. Salida real de `npx tsc --noEmit`, `npm run lint`, `npm run format:check` y `npx jest --maxWorkers=2`.
4. Resultado de Maestro: `AS-escuchar`, `AS-asistente` y `AS-web`, con la ruta de las capturas.
5. Qué quedó sin cubrir (al menos el audio real) o qué decisión tomaste que no estaba en la ficha.
6. Confirmación de que no hay commits, no hay claves, no hay archivos fuera del alcance y tu Metro propio quedó
   detenido (si lo usaste).
