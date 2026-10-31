# 06 · Flujo de trabajo, estructura y definición de terminado

## Estructura del repositorio
```
proyecto_titulo/
├── CLAUDE.md
├── .claude/                 settings.json y subagentes
├── movil/                   App Expo (se crea en la etapa 0)
│   ├── src/app/             Rutas Expo Router (ver 01_pantallas.md)
│   ├── src/dominio/         Lógica pura: codigos.ts, progreso.ts, insignias.ts (+ pruebas)
│   ├── src/datos/           SQLite: esquema, migraciones, repositorios, carga de contenido
│   ├── src/sincronizacion/  Cliente de sincronización (etapa 5)
│   ├── src/ui/              Componentes reutilizables (Boton, TarjetaEspecie, Sello…)
│   ├── src/tema/            colores.ts, tipografia.ts, espaciado.ts
│   └── assets/              marca/, imagenes/ (copiadas desde contenido/)
├── api/                     FastAPI (etapa 5)
├── infra/                   docker-compose.yml, Caddyfile (etapa 5)
├── contenido/               contenido_prueba.json, imagenes/
└── docs/                    informes/, especificacion/, fuentes/, modelo de datos
```
Las capas solo dependen hacia abajo: `app` → `ui` / `dominio` / `datos`; `dominio` no importa nada de
React ni de SQLite.

## Git (un solo desarrollador con Claude Code)
- Rama `main` siempre funcionando (abre en Expo Go).
- Una rama por etapa: `etapa-1-base-local`, `etapa-2-estaciones`, …
- Commits pequeños en español con la historia: `HU04: ingreso manual de código`.
- Al cerrar la etapa: subagente `revisor` → correcciones → merge a `main` → etiqueta `v0.N`.
- Repositorio remoto: GitHub `devpatagonia/pasaporte-digital-angostura` (privado). Nunca subir `.env`.

## Definición de terminado (cada historia)
1. Cumple sus criterios de aceptación (Informe 1, Anexo A) y su CP (Informe 2, Tabla 39).
2. `npx tsc --noEmit` sin errores, lint sin errores, pruebas en verde.
3. Probado en Expo Go en Android y, si está disponible, en el iPad.
4. Funciona en modo avión (para HU01–HU11).
5. Accesibilidad básica: etiquetas, contraste, texto al 200 %, estado no solo por color.
6. Sin datos personales; contenido provisional marcado `[PRUEBA]`.
7. Commit con el código de la historia.

## Pedidos sugeridos para Claude Code (uno por etapa)
- **Etapa 0:** «Lee CLAUDE.md y docs/especificacion/06_flujo_trabajo.md. Inicializa git, crea el proyecto
  Expo con TypeScript en `movil/` con Expo SDK 58 y Expo Router (rutas en `movil/src/app`), TypeScript
  estricto, ESLint, Prettier y Jest con jest-expo. Crea la estructura de carpetas vacía y el tema
  provisional de 04_marca.md. Explica cada comando antes de ejecutarlo.»
- **Etapa 1:** «Lee 02_datos_locales.md y 03_contenido.md. Con el especialista-datos implementa el esquema
  SQLite, la carga de contenido_prueba.json y la sesión anónima. Luego, con el disenador-ui, agrega los tokens nuevos
  y los componentes base de `src/ui/` (07_diseno_ui.md) y construye las pantallas Bienvenida y Aviso de datos
  (01_pantallas.md). Pruebas de CP-01 y CP-09.»
- **Etapa 2:** «Implementa Mapa, Escanear y Estación según 01_pantallas.md y 07_diseno_ui.md (disenador-ui). La transacción de visita la hace
  el especialista-datos. Cubre CP-02 a CP-05.»
- **Etapa 3:** «Implementa el Pasaporte (HU09) según 07_diseno_ui.md, con el componente `Sello`.»
- **Etapa 4:** «Implementa Colección, Ficha de especie, Desafío e insignias. CP-06 a CP-08.»
- **Etapa 5:** «Lee 05_api.md. Crea la API FastAPI en `api/` y la infraestructura en `infra/`; el
  especialista-datos implementa la sincronización idempotente.»
- Al final de cada una: «Usa el revisor para revisar la etapa N.»
