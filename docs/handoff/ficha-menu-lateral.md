# Ficha 1: menú lateral del asistente, nuevo chat y limpiar chat

Agente sugerido: Antigravity CLI. Solo `movil/`; no toca `api/` ni `infra/`. Va antes que la ficha 2.

## Antes de entregarla (lo confirma Gerald)

Estas decisiones las propuso Claude y Gerald debe confirmarlas al entregar la ficha. Si cambia alguna, se edita aquí
antes de pegar el prompt.

- [ ] Los chats viven **solo en memoria**: se pierden al cerrar la app. No se guardan en SQLite.
- [ ] Máximo 10 chats a la vez; al crear el undécimo se descarta el más antiguo.
- [ ] Se puede **limpiar** el chat actual y **crear** chats nuevos, pero no borrar un chat suelto de la lista.

## Objetivo

Que la hoja del asistente tenga, como en las apps de chat conocidas:

1. Un **menú lateral desplegable** con «Nuevo chat» y la lista de chats de esta sesión.
2. **Varios chats** independientes: cada uno con su conversación.
3. **«Limpiar chat»** en el encabezado: vacía el chat actual.

## Alcance: qué puedes tocar

- `movil/src/ui/HojaAsistente.tsx`, `movil/src/ui/AsistenteFlotante.tsx`, `movil/src/ui/index.ts`.
- Un componente nuevo en `movil/src/ui/` para el panel (por ejemplo `PanelChatsAsistente.tsx`), con su prueba.
- `movil/src/pruebas/asistente.test.tsx` y pruebas nuevas.
- Un flujo nuevo `movil/.maestro/AS-chats.yaml`.
- Documentación: `docs/especificacion/01_pantallas.md` (sección «Asistente del Centro»),
  `docs/especificacion/07_diseno_ui.md` (fila `HojaAsistente` y la del panel nuevo) y `docs/handoff/asistente.md`
  (sección 5, para reflejar el nuevo estado).

No toques: `api/`, `infra/`, `clienteAsistente.ts` (la forma de preguntar no cambia), el esquema SQLite, la
sincronización, la vista «Estaciones» del Mapa, ni ninguna dependencia (no instales nada).

## Comportamiento exacto

**Estado (en `AsistenteFlotante`, en memoria):**
- Lista de chats `{ id, mensajes }` y el id del chat activo. Siempre existe al menos un chat (el inicial, vacío).
- El título de un chat es su primera pregunta recortada a 40 caracteres; sin preguntas, «Chat nuevo».
- El aviso de consentimiento, la fase y la comprobación de conexión **no cambian**: siguen siendo uno por ejecución.

**Encabezado de la hoja** (solo en la fase `chat`): botón de menú a la izquierda del título, «Limpiar chat» y «Cerrar».
En las demás fases se ve igual que hoy, sin menú ni limpiar.

**Panel lateral:**
- Entra desde la izquierda dentro de la propia hoja (ancho cercano al 80 %), con un velo que, al tocarlo, lo cierra.
- Contenido: título «Chats», botón «Nuevo chat», la lista (el chat activo marcado con texto o ícono, no solo con
  color) y una nota breve: «Los chats se guardan solo mientras la aplicación está abierta.»
- «Nuevo chat»: crea un chat vacío y lo activa. Si el chat activo ya está vacío, no crea otro: solo cierra el panel.
- Tocar un chat de la lista lo activa y cierra el panel.
- Al cambiar de chat o crear uno nuevo, el interruptor «Buscar en la web» queda apagado.
- Animación con `Animated` y `useReducirMovimiento` (sin animación si se pidió reducir movimiento).
- El botón «Atrás» de Android cierra primero el panel y, si no está abierto, la hoja.
- Al abrir el panel, el foco del lector de pantalla va a su título.

**«Limpiar chat»:**
- Pide confirmación antes de borrar («¿Borrar los mensajes de este chat?», con «Borrar» y «Cancelar»).
- Vacía solo el chat activo, que vuelve a mostrar las sugerencias de preguntas. No toca los demás chats.
- Está deshabilitado (con el estado accesible correspondiente) si el chat activo no tiene mensajes.

**Caso límite importante:** si hay una pregunta en curso y el visitante cambia de chat, la respuesta, al llegar, se
guarda en el chat donde se hizo la pregunta, **no** en el que esté activo en ese momento. Y si ese chat fue limpiado
mientras tanto, la respuesta se descarta. El indicador «Escribiendo…» se muestra solo en el chat que espera la
respuesta.

La conversación que se envía a la API es siempre la del chat activo.

## Accesibilidad y diseño

Táctiles de al menos 44 × 44 pt, etiquetas de accesibilidad en español (por ejemplo «Abrir menú de chats», «Limpiar
chat», «Nuevo chat»), estado nunca solo por color, contraste según `04_marca.md`, texto ampliable al 200 %. Todo
color y espaciado sale de `movil/src/tema/`. Nuevos `testID`: `asistente-menu`, `asistente-panel`,
`asistente-nuevo-chat`, `asistente-chat-<id>`, `asistente-limpiar`, `asistente-limpiar-confirmar`,
`asistente-limpiar-cancelar`. No renombres los `testID` existentes.

## Pruebas obligatorias

Jest (`movil/src/pruebas/`): abrir y cerrar el panel; «Nuevo chat» crea un chat y no duplica uno vacío; cambiar de
chat conserva cada conversación; «Limpiar chat» pide confirmación, cancelar no borra, confirmar vacía solo el activo;
deshabilitado si está vacío; el título del chat sale de la primera pregunta; el límite de 10 chats; la respuesta que
llega después de cambiar de chat va al chat correcto; el interruptor web se apaga al cambiar de chat; el menú no
aparece fuera de la fase `chat`; la conversación enviada a la API es la del chat activo.

Maestro, flujo nuevo `AS-chats.yaml` (modelo: `AS-asistente.yaml`; se corre con `-ConInternet`): aceptar el aviso,
preguntar `hola`, abrir el menú y ver el chat listado, «Nuevo chat» y ver las sugerencias sin mensajes, volver al
primer chat y ver su mensaje, «Limpiar chat» con confirmación y ver las sugerencias. Capturas en
`docs/capturas/etapa-7/asistente/chats/`. Una sola pregunta al proveedor real, nada más.

Regresión que debe seguir pasando: `AS-asistente`, `AS-oculta`, `AS-web` y el resto de la suite Jest. Lee en
`asistente.md` las trampas del emulador antes de escribir el flujo.

## Prompt para copiar

```
Lee, en este orden: AGENTS.md (o GEMINI.md), CLAUDE.md, docs/handoff/README.md, docs/handoff/asistente.md y
docs/handoff/ficha-menu-lateral.md. Rama etapa-7-entrega.

Gerald te autoriza implementar SOLO la ficha 1 (menú lateral, nuevo chat y limpiar chat), con las decisiones y el
alcance que ahí se indican. Las decisiones de la lista «Antes de entregarla» están confirmadas. No hagas commit ni
push. No toques archivos fuera de los que la ficha permite. No instales dependencias. No abras ni muestres
infra/.env. No toques el Metro del puerto 8081 ni la vista Estaciones del Mapa.

Antes de escribir código, resume en pocas líneas qué entendiste y qué archivos vas a tocar. Si algo contradice otro
documento o necesita una decisión que la ficha no cubre, detente y pregunta.

Al terminar, deja los cambios sin confirmar y entrega el informe final de la ficha, con la salida real de cada
verificación.
```

## Informe final que debes entregar

1. Lista de archivos creados y modificados (`git status --short`).
2. Salida real de `npx tsc --noEmit`, `npm run lint`, `npm run format:check` y `npx jest --maxWorkers=2` (resumen de
   suites y pruebas).
3. Resultado de Maestro: `AS-chats`, `AS-asistente`, `AS-oculta` y `AS-web`, con la ruta de las capturas.
4. Qué quedó sin cubrir o qué decisión tomaste que no estaba en la ficha, y por qué.
5. Confirmación de que no hay commits, no hay claves, no hay archivos fuera del alcance y tu Metro propio quedó
   detenido (si lo usaste).
