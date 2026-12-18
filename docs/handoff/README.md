# Traspaso de tareas a Codex y a Antigravity

Esta carpeta complementa `AGENTS.md` (Codex), `GEMINI.md` (Antigravity CLI), `CLAUDE.md` y
`docs/TRASPASO_CODEX.md`. No los reemplaza: las reglas de esos archivos siguen valiendo y, si algo de aquí las
contradice, valen ellas y se avisa a Gerald.

Un agente nuevo no conoce la conversación en la que se tomaron las decisiones. Todo lo que necesita saber está en
estos archivos y en el repositorio.

## Contenido

| Archivo | Para qué |
|---|---|
| `asistente.md` | Traspaso técnico del asistente del Centro: arquitectura, decisiones, defensas, entorno y trampas conocidas. Lectura obligatoria antes de cualquier ficha |
| `ficha-menu-lateral.md` | Tarea 1: menú lateral con «Nuevo chat», lista de chats y «Limpiar chat» (chats solo en memoria) |
| `ficha-escuchar.md` | Tarea 2: botón «Escuchar» que lee en voz alta la respuesta del asistente |
| `ficha-imagen-servidor.md` | Tarea 3: imagen en el asistente, parte del servidor (`api/`): contrato, filtro de alcance con imagen, cuotas |
| `ficha-imagen-app.md` | Tarea 4: imagen en el asistente, parte de la app: «Tomar foto», «Elegir de la galería», vista previa y aviso aparte |

Queda fuera de esta tanda, y no debe implementarse sin una ficha nueva: la entrada por voz con grabación, porque envía
audio a un tercero y requiere decisiones de privacidad de Gerald.

**Orden vigente (decidido por Gerald el 18/12/2026):** la ficha 1 ya está hecha; siguen la 3, la 4 y al final la 2.
La 3 va antes que la 4 porque `AGENTS.md` pide fijar primero el contrato y después el cliente. La 2 va después de la 4
porque ambas modifican `HojaAsistente.tsx`.

## Cómo se usa

1. **Un solo agente escribiendo a la vez** (regla de `AGENTS.md`). Las fichas de la app tocan los mismos archivos de
   la interfaz: se hacen en el orden de arriba, y cada una solo después de que la anterior esté revisada y confirmada
   en un commit.
2. Gerald abre una sesión nueva del agente, pega el bloque «Prompt para copiar» de la ficha y nada más. La
   autorización de esa ficha vale solo cuando Gerald la entrega así; sin eso, el agente solo lee.
3. El agente lee, en este orden: `AGENTS.md` o `GEMINI.md`, `CLAUDE.md`, `asistente.md` y la ficha. Después los
   archivos que va a tocar. Antes de escribir, resume en pocas líneas qué entendió y qué archivos tocará.
4. El agente implementa **sin hacer commit ni push**. Deja los cambios en el árbol de trabajo.
5. El agente entrega el informe de la sección «Informe final» de la ficha.
6. Claude revisa el diff, repite la verificación, agrega las capturas y hace los commits por nombre de archivo.
   Gerald hace el `git push`.

## Reparto sugerido

| Tarea | Agente | Motivo |
|---|---|---|
| Ficha 1, menú lateral | Antigravity CLI | Es sobre todo interfaz (`movil/src/ui/`) |
| Ficha 2, «Escuchar» | Codex | Es acotada, agrega una dependencia y se verifica con pruebas unitarias |
| Ficha 3, imagen (servidor) | Codex | Es `api/` con pytest y un contrato que hay que fijar con cuidado |
| Ficha 4, imagen (app) | Codex | Continúa el contrato de la ficha 3; si prefieres otro agente, que sea una sesión nueva |

Cualquiera de los dos puede hacer cualquiera de las fichas; lo que no se puede es que trabajen a la vez.

## Definición de terminado (vale para toda ficha)

Todo esto verde y pegado en el informe, con la salida real:

- Desde `movil/`: `npx tsc --noEmit`, `npm run lint`, `npm run format:check` y `npx jest --maxWorkers=2`.
- Si se tocó `api/`: ruff, mypy y pytest (ver `asistente.md`, sección 8). Solo la ficha 3 toca `api/`.
- El flujo de Maestro que pide la ficha, corriendo en el emulador, más los de regresión que la ficha nombre.
- La documentación que la ficha nombre, actualizada.
- Ningún texto que diga «prueba» en lo que ve el usuario de la app (decisión de Gerald del 17/12/2026).
- Sin emojis, sin claves, sin archivos fuera de los que la ficha permite tocar.

## Qué hace el agente si algo no calza

Se detiene y pregunta a Gerald. No decide por su cuenta: contradicción entre documentos, una decisión no cubierta por
la ficha, una prueba que solo pasa cambiando el comportamiento pedido, un módulo que no corre en Expo Go.
