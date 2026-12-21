# Informe final

## Introducción

Este informe reúne en un solo documento el proyecto completo, como pide la guía de la Unidad 3: la formulación (Informe 1), el diseño (Informe 2) y la implementación de las semanas 10 a 16. Su estructura sigue el índice de la plantilla de exposición de la defensa:
- análisis de la problemática;
- análisis de la solución;
- objetivos;
- análisis técnico;
- análisis de sustentabilidad;
- conclusiones.

Agrega además los resultados de la implementación y las correcciones pedidas en la predefensa.

Pasaporte Digital Visitante Angostura es una aplicación móvil para Android e iOS que acompaña al visitante del Centro de Visitantes Angostura de Colbún S.A., ubicado en las comunas de Santa Bárbara y Quilaco, Región del Biobío. En cada estación, el visitante escanea un código QR o ingresa el código, ve el contenido, descubre especies, responde un desafío y avanza en su pasaporte con sellos, porcentaje e insignias. La aplicación funciona sin conexión. Los datos de la visita son anónimos y se envían a un servicio central solo si el visitante lo acepta.

El documento muestra que la solución se construyó, que cumple sus criterios de aceptación y que es factible en lo técnico, lo implementativo, lo económico, lo legal y lo ambiental. Los manuales de usuario y de instalación y la documentación de la base de datos se entregan como documentos aparte y se citan en el Anexo C.

## 1. Análisis de la problemática

### 1.1 Identificación del problema

**La organización.** Colbún S.A. genera y comercializa energía eléctrica en Chile y Perú, con 5.034 MW de capacidad instalada, de los cuales el 57 % es renovable (Colbún, 2026a). Su actividad principal es un servicio esencial según la Ley 21.663 de ciberseguridad (Ley N.º 21.663, 2024). La Central Angostura, de 323,8 MW, opera desde 2014, y el Parque Angostura recibe más de 130.000 visitas al año (Colbún, 2024). El Centro de Visitantes tiene ocho estaciones, las siete primeras autoguiadas, con un recorrido de unos 20 minutos (Servicio Nacional de Turismo [SERNATUR], s. f.).

**El diagnóstico.** En septiembre de 2026, el equipo hizo el recorrido como un turista y entrevistó al guía de turno. Encontró cuatro condiciones:
- El visitante no tiene un registro de las estaciones que recorrió ni de lo que descubrió.
- La experiencia depende de leer los paneles y de la disponibilidad del guía.
- El centro no tiene información sobre el uso de cada estación para mejorar sus contenidos.
- La señal móvil es muy débil y la red interna no es pública, así que la solución no puede depender de internet durante la visita.

**El problema.** El Centro de Visitantes Angostura no cuenta con un medio que acompañe al visitante durante el recorrido autoguiado, que le permita orientarse, profundizar en los contenidos y conservar un registro de lo descubierto, ni que entregue al centro información sobre el uso de cada estación. La escasa conectividad impide resolverlo con servicios que dependan de internet.

| Causas | Consecuencias |
|---|---|
| Contenidos solo en paneles físicos y en la explicación del guía | El visitante no sabe qué estaciones le faltan ni conserva un registro de su visita |
| Recorrido mayoritariamente autoguiado | La experiencia depende del interés espontáneo y de la lectura de paneles |
| Señal móvil escasa y red interna no pública | No se puede usar una solución en línea durante la visita |
| Sin registro de participación por estación | El centro no tiene datos para priorizar mejoras de contenido |

### 1.2 Afectados e interesados en el proyecto

| Interesado | Interés / influencia | Qué espera del proyecto |
|---|---|---|
| Visitantes: colegios, familias y turistas | Alta / baja | Una visita más clara y entretenida, sin entregar datos personales |
| Encargado del Centro de Visitantes (contraparte) | Alta / alta | Validar los contenidos y obtener indicadores de uso por estación |
| Guías y personal de atención | Alta / media | Un apoyo que no reemplace la visita guiada y que sea fácil de reiniciar entre grupos |
| TI y Ciberseguridad de Colbún | Media / alta | Que la solución no toque las redes de operación y cumpla la Ley 21.663 |
| Sostenibilidad, Comunidades y Legal | Media / alta | Buen uso de la marca, contenidos correctos y cumplimiento de la ley de datos personales |
| Equipo de proyecto | Alta / alta | Entregar una solución funcional, probada y documentada |
| Académico guía | Alta / alta | Evaluar y retroalimentar cada entrega |

Los afectados directos son los visitantes, porque cambia su forma de recorrer el centro, y el personal del centro, porque administra el contenido y los equipos compartidos. El público principal declarado son las delegaciones escolares, para las que un recorrido con objetivos visibles y retroalimentación inmediata resulta especialmente útil.

## 2. Análisis de la solución

La solución tiene tres partes integradas:
- **Aplicación móvil** en React Native con Expo, que trae el contenido empaquetado y guarda todo el avance en SQLite, en el propio teléfono.
- **Servicio central** en FastAPI con PostgreSQL, que publica las versiones aprobadas del contenido y recibe los eventos anónimos de la visita sin duplicarlos.
- **Panel de administración web**, con cuatro roles (administrador, editor, publicador y encargado), auditoría e indicadores exportables a CSV.

### 2.1 Alcance y restricciones

**Dentro del alcance (construido):**
- Recorrido de ocho estaciones sin conexión: mapa, lector QR con ingreso manual, contenido, especies, desafíos, pasaporte con sellos e insignias, y diploma final (HU01 a HU11).
- Consentimiento informado y sincronización sin duplicados (HU12 y HU13).
- Borrado de los datos a solicitud (HU14).
- Panel con usuarios y roles, edición, publicación con revisión, indicadores y auditoría (HU15 a HU18).
- Accesibilidad (HU19) y reinicio de equipos compartidos con PIN (HU20).
- Avatar opcional sin datos personales, con código de recuperación (HU21, agregada en la etapa 7).
- La aplicación en español de Chile y en inglés.
- Asistente con inteligencia artificial y modo voz, que funciona solo con conexión.

**Fuera del alcance:** publicación en Google Play y App Store, geolocalización, NFC y realidad aumentada, cuentas con datos personales, premios y rankings, integración con sistemas corporativos de Colbún y operación permanente 24/7.

**Restricciones:**
- **Tiempo:** 16 semanas académicas.
- **Equipo:** tres estudiantes sin experiencia previa en React Native, Expo ni FastAPI.
- **Plataforma:** desarrollo en Windows, sin equipos Mac. En iOS se prueba con Expo Go en un iPad.
- **Distribución:** sin la membresía de Apple Developer no se puede instalar en el iPhone de un visitante. Un piloto con público se haría en Android o con equipos del centro.
- **Conectividad:** la aplicación debe instalarse antes de la visita o en equipos preparados.
- **Contenido:** elaborado por el equipo a partir de fuentes públicas citadas. La aplicación avisa que está pendiente de validación del Centro.
- **Infraestructura:** usar el servidor local del centro depende de la autorización de TI.

### 2.2 Procesos de negocio involucrados

El proceso intervenido es el recorrido educativo del Centro de Visitantes, dentro de la actividad de relación con el territorio de la cadena de valor de Colbún. La solución no toca los procesos de generación eléctrica. Se modelaron tres procesos con BPMN 2.0.

**P1. Recorrido del visitante.** El guía orienta y ofrece la aplicación como alternativa voluntaria (RN08). Si el visitante la usa:
1. La aplicación crea una sesión anónima y muestra el aviso de datos.
2. Cada estación se habilita al leer su QR o ingresar su código (RN02).
3. Las especies se agregan a la colección (RN06).
4. El desafío se responde con retroalimentación; solo el primer intento cuenta (RN05).
5. El pasaporte se actualiza y evalúa las insignias (RN07).

Cada acción se guarda junto con su evento de sincronización, en la misma transacción.

![Figura 1. BPMN del proceso P1, Recorrido del visitante con Pasaporte Digital.](F1)

**P2. Gestión y publicación de contenidos.** El editor prepara un borrador en el panel. El publicador lo revisa y lo devuelve con observaciones o lo publica; la base impide que publique quien editó el borrador. La versión publicada queda inmutable, con su huella SHA-256 y su registro de auditoría (RN10). La aplicación descarga la versión nueva cuando hay conexión, verifica la huella y la usa en las sesiones que empiezan desde ese momento (RN01).

![Figura 2. BPMN del proceso P2, Gestión y publicación de contenidos.](F2)

**P3. Sincronización y análisis.** Si el visitante aceptó el envío (RN09), la aplicación envía lotes de hasta 200 eventos. El servidor los registra con `INSERT … ON CONFLICT DO NOTHING`, así que un reenvío no los duplica (RNF04). Ante un error temporal, la aplicación reintenta con una espera creciente. El encargado consulta los indicadores agregados en el panel, que ocultan los grupos de menos de cinco sesiones.

![Figura 3. BPMN del proceso P3, Sincronización y análisis de datos de visita.](F3)

## 3. Objetivos del proyecto

### 3.1 Objetivo general

Desarrollar, en un periodo de 16 semanas, una aplicación móvil multiplataforma de pasaporte digital para el Centro de Visitantes Angostura de Colbún, que funcione sin conexión a internet y registre las estaciones visitadas, los contenidos y especies descubiertos, el progreso y las insignias del visitante, complementada con un servicio central de sincronización y un panel administrativo, para enriquecer la experiencia educativa del recorrido y entregar al centro información agregada que apoye la mejora de sus contenidos.

### 3.2 Objetivos específicos

| ID | Objetivo específico | Cómo resuelve el problema | Resultado al cierre |
|---|---|---|---|
| OE1 | Diagnosticar el proceso de visita, las necesidades y las restricciones de conectividad del centro | Identifica qué le falta al visitante y al centro, y que no hay internet | Cumplido: visita al centro, entrevista y revisión documental (Informe 1) |
| OE2 | Especificar los requerimientos y diseñar la arquitectura, el modelo de datos y la experiencia de usuario | Convierte las necesidades en 20 historias con criterios verificables y un diseño sin conexión | Cumplido: Informe 2 con BPMN, UML, modelo de datos, infraestructura, KPI y SLA |
| OE3 | Implementar la aplicación local-first con mapa, lector QR, contenido, especies, desafíos, pasaporte e insignias | Orienta al visitante, profundiza el contenido y deja un registro personal | Cumplido: HU01 a HU11 funcionando en Android en modo avión |
| OE4 | Implementar el servicio central y el panel con control de acceso e indicadores | Entrega al centro datos de uso por estación y control sobre el contenido | Cumplido: HU12 a HU20 integradas; API documentada con OpenAPI |
| OE5 | Validar la solución con pruebas funcionales, de integración, rendimiento y seguridad | Demuestra que la solución es confiable | Cumplido en lo automatizado y en carga (sección 6). Quedan pendientes las pruebas de usabilidad con visitantes |
| OE6 | Documentar la solución y su implementación, y demostrar su funcionamiento | Permite que el centro la instale y la opere | Cumplido: manuales, documentación de la base de datos y demostración (Anexo C) |

## 4. Análisis técnico

### 4.1 Metodología de desarrollo

El proyecto usó Scrum (Schwaber y Sutherland, 2020), adaptado a la dedicación académica:
- **Product Owner:** Gerald Salazar.
- **Scrum Master:** rotativo; Daniel Beltran entre las semanas 11 y 16.
- **Desarrolladores:** los tres integrantes.

Los sprints fueron de dos semanas, con una Definición de Terminado: código revisado, criterios de aceptación cumplidos, pruebas aprobadas y documentación al día. El backlog se gestionó en Microsoft Planner y el código en Git y GitHub, con integración continua en GitHub Actions.

La construcción se ordenó por etapas, cada una cerrada con una etiqueta en el repositorio:

| Etapa | Cierre | Historias | Resultado |
|---|---|---|---|
| 0 | 31/10/2026 | — | Proyecto Expo, estructura por capas, tema de Colbún, lint y pruebas |
| 1 | 02/11/2026 | HU01, HU02, HU11 | Sesión anónima, contenido en SQLite y avance persistente |
| 2 | 09/11/2026 | HU03, HU04, HU05 | Mapa, lector QR con ingreso manual y pantalla de estación |
| 3 y 4 | 17/11/2026 | HU06 a HU10 | Pasaporte, colección, desafíos e insignias |
| 5 | 22/11/2026 | HU12, HU13 | Consentimiento, API, sincronización y HTTPS |
| 6 | 12/12/2026 | HU14 a HU20 | Panel, borrado, accesibilidad y reinicio con PIN |
| 7 | 21/12/2026 | HU21 y mejoras | Contenido con fuentes, asistente, avatar, quiz por rondas, guías, diploma e inglés |

La demostración sin conexión estuvo lista en la semana 12, como exigía el plan. El repositorio registra 625 commits entre el 31/10 y el 21/12/2026.

**Aporte de cada integrante.** Todos participaron en análisis, desarrollo, pruebas y documentación.
- **Juan Jara:** aplicación móvil (navegación, mapa, lector QR, persistencia local y cola de sincronización).
- **Daniel Beltran:** infraestructura y calidad del servicio (contenedores, respaldos, despliegue, y las pruebas de carga y de reintentos).
- **Gerald Salazar:** API y sincronización, panel e indicadores, experiencia de usuario, contenidos y aseguramiento de calidad.

### 4.2 Diseño de arquitectura

La arquitectura es cliente-servidor, con un cliente local-first y un servidor monolítico modular. La idea central es que la experiencia del visitante ocurre completa en el teléfono. El servidor solo distribuye el contenido aprobado y recibe datos anónimos cuando hay conexión. Si el servidor falla, la visita sigue y los eventos esperan su envío.

**Casos de uso.** El sistema tiene 17 casos de uso en dos subsistemas, la aplicación móvil y el panel. Los actores son el visitante, el personal del centro y los cuatro perfiles del panel.

![Figura 4. Diagrama de casos de uso.](F4)

**Componentes.** La aplicación se organiza en tres capas:
- **Interfaz:** las pantallas.
- **Dominio:** recorrido, progreso e insignias, consentimiento y sincronización. Es lógica pura y se prueba de forma aislada.
- **Persistencia:** SQLite.

El servidor tiene tres contenedores:
- **Caddy:** HTTPS.
- **FastAPI:** API y panel.
- **PostgreSQL:** base de datos central.

El asistente con IA es el único componente que usa un servicio externo (Gemini, con OpenRouter de respaldo). Solo lo llama el servidor y no interviene en el recorrido.

![Figura 5. Diagrama de componentes.](F5)

**Modelo de datos.** La base central tiene 19 tablas en cuatro grupos:
- contenido versionado;
- datos de la visita;
- avatar;
- administración.

Las reglas de negocio están en el propio esquema, además del código:
- una visita por sesión y estación;
- un índice único parcial para el primer intento (RN05);
- el UUID del evento como clave primaria, que impide duplicados;
- una sola opción correcta por desafío;
- separación de funciones al publicar.

El diccionario completo está en la documentación de la base de datos (Anexo C).

![Figura 6. Modelo lógico de la base de datos central (PostgreSQL).](F6)

### 4.3 Diseño de infraestructura

La topología es en estrella, con el servidor del centro (o el notebook en la demostración) como nodo central. Durante el recorrido no hay ningún enlace activo: el QR se lee de forma óptica y el contenido está en el teléfono. Los enlaces se usan solo para actualizar el contenido, sincronizar y administrar, siempre por HTTPS.

![Figura 7. Topología de comunicaciones.](F7)

El despliegue usa Docker Compose con tres contenedores. Es el mismo en la demostración (un notebook) y en un piloto (el servidor del centro). Requiere un equipo con 2 núcleos, 4 GB de RAM y 40 GB de disco. El respaldo de la base se hace con `pg_dump` y se verifica con SHA-256.

![Figura 8. Diagrama de despliegue e infraestructura.](F8)

### 4.4 Argumentación técnica: plataforma y compatibilidad

**Elección de la plataforma.** Se compararon alternativas con seis criterios ponderados: compatibilidad, curva de aprendizaje, tiempo de implementación, costo, soporte y escalabilidad. Además se hizo un análisis de sensibilidad (Informe 2, sección 2.1). Resultados:
- **React Native con Expo:** ganó porque es la única opción que permite desarrollar y probar en Android e iOS desde Windows, sin Mac ni pagos. Flutter exige un Mac para iOS.
- **PostgreSQL:** se eligió porque sus índices únicos parciales y `ON CONFLICT DO NOTHING` implementan directamente RN05 y RNF04.
- **FastAPI:** genera el contrato OpenAPI y usa Python, que el equipo ya conocía.

**Compatibilidad de hardware y software.**

| Elemento | Requisito | Verificación |
|---|---|---|
| Teléfono del visitante | Android 7 o superior, o iOS/iPadOS 16.4 o superior; cámara | Probado en Android con Expo Go y en el emulador. En iPad queda pendiente la revisión final |
| Servidor | Linux de 64 bits o Windows 11 con WSL 2; Docker Compose | Funcionando en un notebook con Windows 11 y Docker Desktop |
| Navegador del panel | Navegador moderno, también en el teléfono | Probado en Chrome de escritorio y en el del emulador a 360 px |
| Módulos de la app | Solo módulos compatibles con Expo Go, sin código nativo propio | Toda la app corre en Expo Go |
| Versiones | Expo SDK 58, React Native 0.88, Python 3.13 y PostgreSQL 18, fijadas durante el semestre | Sin actualizaciones mayores no planificadas |

## 5. Análisis de sustentabilidad

### 5.1 Factibilidad técnica

La solución es técnicamente factible, y quedó demostrado al construirla:
- **Conocimientos:** el equipo aprendió el stack durante el proyecto. El riesgo se mitigó con un prototipo de punta a punta en la primera etapa.
- **Hardware:** bastaron los computadores del equipo, un teléfono Android y un iPad. No se necesitó un Mac.
- **Conectividad:** el recorrido completo funciona en modo avión. Solo la sincronización, la actualización de contenido y el asistente requieren red.
- **Integraciones:** no hay conexión con sistemas corporativos ni con redes de operación de la central.

**Cumplimiento de criterios y estándares.** Las historias HU01 a HU21 cumplen sus criterios de aceptación «Dado–Cuando–Entonces» (sección 6). Las normas aplicadas son:
- ISO/IEC 25010 para clasificar los requisitos de calidad.
- ISO/IEC/IEEE 29119-3 para documentar las pruebas.
- OWASP MASVS y ASVS para los controles de seguridad.
- WCAG 2.2 para la accesibilidad: contraste de 4,5:1, texto al 200 % y objetivos táctiles de 44 × 44 pt.
- ISO/IEC 18004 para los códigos QR.
- OpenAPI 3.1 para el contrato de la API.
- RFC 9562 para los UUID.
- BPMN 2.0 y UML 2.5.1 para el modelado.

### 5.2 Factibilidad implementativa

La solución se puede poner en operación con un procedimiento corto y documentado en el manual técnico de instalación:
1. Instalar Docker.
2. Copiar el archivo de variables.
3. Levantar los contenedores (las migraciones se aplican solas).
4. Crear el administrador.
5. Cargar el contenido.
6. Imprimir los QR desde el panel.

Además:
- **Operación diaria:** el personal no necesita conocimientos técnicos. El panel funciona en el navegador, también en el teléfono, y los equipos compartidos se reinician con un PIN entre grupos.
- **Capacitación:** se entregan el manual de usuario (visitante y panel) y el manual técnico.
- **Dependencias por resolver con Colbún:** la autorización de TI para usar el servidor local, la validación del contenido por el Centro y la decisión de usar teléfonos propios o equipos del centro. Ninguna impide la demostración, que corre completa en el notebook.

### 5.3 Factibilidad económica

El proyecto es económicamente factible:
- **Licencias:** todo el software es de código abierto o gratuito, sin costo de licencias.
- **Desembolso de caja:** CLP 165.600 (traslados, códigos QR impresos y datos móviles, con un 15 % de contingencia).
- **Costo económico total:** CLP 4.953.600, incluyendo el trabajo valorizado del equipo (576 horas a CLP 8.000) y el uso de sus equipos (Informe 2, Tabla 14).

| Concepto | Monto (CLP) | Tipo |
|---|---|---|
| Trabajo del equipo (576 h × 8.000) | 4.608.000 | Valorizado |
| Computadores y dispositivos de prueba | 180.000 | Valorizado |
| Traslados, QR impresos y datos móviles | 144.000 | Caja |
| Contingencia (15 % de la caja) | 21.600 | Reserva |
| **Costo económico total** | **4.953.600** | |
| Apple Developer (99 USD al año) y Google Play (25 USD) | 122.804 | Fuera del alcance: solo si se publica en tiendas |

**Costo de operación para Colbún.** El servidor del centro es infraestructura existente y el certificado TLS puede ser gratuito. El asistente con IA usa la API de Gemini con topes diarios configurables, que limitan el gasto: 1.500 consultas al día en total, y 8 por minuto y 80 por día por dispositivo. El recorrido no depende del asistente, así que el centro puede desactivarlo si no quiere asumir ese costo.

**Valor que entrega:**
- un registro de la visita para cada visitante;
- indicadores de uso por estación que hoy no existen;
- contenido educativo disponible sin conexión.

Todo esto sin reemplazar al guía ni requerir personal adicional.

### 5.4 Factibilidad legal

- **Datos personales (Ley 19.628 y Ley 21.719, vigente desde el 1/12/2026):**
  - La aplicación no pide nombre, RUT, correo, ubicación ni fotos.
  - La sesión es anónima y el envío requiere un consentimiento informado y revocable (RN09).
  - El visitante puede pedir el borrado de sus datos (HU14).
  - El avatar opcional usa solo un apodo y un ícono, y el servidor guarda solo el hash de su código de recuperación.
  - El asistente no guarda el texto ni el audio de las consultas y le pide al visitante que no entregue datos personales.
- **Ciberseguridad (Ley 21.663):**
  - El servidor está aislado de las redes de operación.
  - Todo el tráfico va por HTTPS.
  - Las contraseñas se guardan con Argon2id, la cuenta se bloquea tras cinco intentos y hay roles con separación de funciones.
  - Cada cambio queda en la auditoría.
- **Propiedad intelectual:**
  - Las bibliotecas tienen licencias libres (MIT, BSD, Apache 2.0 y PostgreSQL).
  - Las fotos de especies y guías tienen licencia Creative Commons o de dominio público, con su crédito registrado en el repositorio.
  - El logo y los colores de Colbún se usan con autorización.
  - Los textos citan sus fuentes.
- **Pendiente:** el contenido debe ser validado por el Centro antes de presentarse como información oficial. La aplicación lo advierte con un aviso.

### 5.5 Factibilidad ambiental

La solución tiene un impacto ambiental bajo y es coherente con la certificación ISO 14001 de Colbún (Colbún, s. f.-b):
- **Hardware:** no requiere hardware nuevo. Usa los teléfonos de los visitantes y el servidor existente del centro, con requisitos modestos (2 núcleos y 4 GB de RAM).
- **Impresión:** el único material impreso son los ocho códigos QR de las estaciones.
- **Consumo de datos:** la aplicación funciona sin conexión y descarga el contenido una sola vez por versión, con imágenes de 300 KB como máximo.
- **Contenido:** refuerza la educación ambiental del centro, porque profundiza en el ciclo del agua, la flora y la fauna nativa y la relación de la central con su entorno.

## 6. Resultados de la implementación

**Historias de usuario.** Las 20 historias del Informe 1 y la HU21 (avatar) están implementadas. Quedan pendientes la revisión con TalkBack y VoiceOver en teléfono real (HU19 se verificó en el emulador y con pruebas automáticas) y la revisión final en iPad.

**Pruebas automáticas:**
- **Aplicación:** 1.835 pruebas Jest aprobadas en 130 conjuntos (21/12/2026), con TypeScript estricto, ESLint y Prettier sin errores.
- **Servidor:** 1.213 pruebas pytest aprobadas contra PostgreSQL real en la última ejecución completa (12/12/2026), además de Ruff y mypy.
- **Dependencias:** auditorías con `npm audit` y `pip-audit`.

**Casos de prueba y KPI:**

| Caso o indicador | Meta | Resultado |
|---|---|---|
| CP-09: avance tras cierre forzado (RNF01) | 100 % recuperado | Aprobado en Android |
| RNF02 / KPI-07: apertura de estación | p95 ≤ 2 s | p95 de 280 ms (mediana de 221,5 ms) en el emulador |
| HU13: sincronización sin conexión y reconexión | Sin pérdidas ni duplicados | Aprobado en el emulador |
| CP-12: borrado de datos | Confirmado por el servidor | Aprobado |
| CP-13: bloqueo tras cinco intentos | Bloqueo y auditoría | Aprobado |
| CP-17 / KPI-08 y KPI-09: carga con 50 usuarios durante 10 minutos | p95 ≤ 2 s; errores < 1 % | 6.010 solicitudes, p95 de 78 ms y 0 % de errores |
| CP-18 / KPI-06: 1.000 eventos con cortes y reintentos | Cero duplicados | 1.000 aceptados, 0 duplicados (100 %) |
| CP-19 y CP-20: reinicio con PIN | Bloqueo tras 5 intentos; reinicio con PIN válido | Aprobados |

**Limitaciones de los resultados:**
- La prueba de carga corrió con Locust y el servidor en el mismo equipo, así que no mide la red del centro.
- El tiempo de apertura se midió en el emulador.
- Las pruebas de usabilidad con visitantes (SUS, KPI-01 a KPI-03) no se hicieron: requieren el piloto en el centro.

## 7. Correcciones incorporadas tras la predefensa

La comisión evaluó bien la predefensa y pidió dos cambios:

| Corrección pedida | Cómo se atendió |
|---|---|
| Agregar los diagramas del informe | Los ocho diagramas (procesos BPMN, casos de uso, componentes, modelo de datos, topología y despliegue) quedaron en este informe y en la presentación, cada uno en su propia diapositiva |
| Poner menos texto en las diapositivas | Cada diapositiva lleva una idea, con un título y tres viñetas como máximo. Las cifras se muestran grandes y el detalle se explica en la exposición |

## 8. Conclusiones

Pasaporte Digital Visitante Angostura resuelve el problema planteado:
- **Para el visitante:** tiene un medio que lo orienta en el recorrido (estaciones visitadas y pendientes), profundiza los contenidos con especies, desafíos y guías, y le deja un registro personal en su pasaporte.
- **Para el centro:** obtiene, por primera vez, indicadores de uso por estación y de aciertos por desafío, sin recoger datos personales.
- **Sin internet:** la experiencia completa funciona sin conexión, que era la restricción decisiva del recinto.

Las decisiones técnicas se justificaron y se validaron en la práctica:
- **Arquitectura local-first:** hizo que una falla del servidor no afecte la visita.
- **Reglas en el esquema de la base:** llevar las reglas de negocio al esquema permitió comprobar con pruebas concretas que no hay duplicados (CP-18) y que solo cuenta el primer intento.
- **React Native con Expo:** permitió desarrollar para Android e iOS desde Windows sin costo.

Los resultados superan las metas de desempeño: la estación abre en 280 ms frente a la meta de 2 s, y la API responde en 78 ms con 0 % de errores.

En lo ético, el diseño protege al visitante:
- el uso es voluntario y el guía se mantiene;
- no hay rankings ni premios;
- el envío de datos requiere un consentimiento revocable;
- el contenido cita sus fuentes y advierte que está pendiente de validación.

El valor para Colbún es una herramienta de educación ambiental y territorial de bajo costo, que funciona en un recinto sin señal y entrega información para mejorar el centro.

Quedan como pasos siguientes:
1. Validar el contenido con el Centro.
2. Hacer un piloto con visitantes reales para medir la usabilidad (SUS) y recalibrar las metas de los indicadores.
3. Obtener la autorización de TI para el servidor local.
4. Publicar la aplicación en las tiendas, para que los visitantes la instalen antes de llegar.

## Referencias bibliográficas

Biblioteca del Congreso Nacional de Chile. (1999). Ley 19.628 sobre protección de la vida privada. https://www.bcn.cl/leychile/navegar?idNorma=141599

Biblioteca del Congreso Nacional de Chile. (2024). Ley 21.719 que regula la protección y el tratamiento de los datos personales y crea la Agencia de Protección de Datos Personales. https://www.bcn.cl/leychile/navegar?idNorma=1209272

Brooke, J. (1996). SUS: A “quick and dirty” usability scale. En P. W. Jordan, B. Thomas, B. A. Weerdmeester e I. L. McClelland (Eds.), Usability evaluation in industry (pp. 189–194). Taylor & Francis.

Colbún. (2024, 5 de diciembre). [Comunicado de prensa sobre los diez años de la Central Angostura]. https://colbun.cl/docs/default-source/noticias/2024/diciembre/05/cp-10-anos-central-angostura.pdf

Colbún. (2026a, marzo). [Presentación a inversionistas en Andean Conference]. https://colbun.cl/docs/default-source/documentos-inversionistas/presentaciones/2026/andean-conference-lv-presentation---mar26.pdf

Colbún. (s. f.-b). Acknowledgements. Recuperado el 28 de octubre de 2026, de https://colbun.cl/en/corporate/about-us/acknowledgements

Davis, K., Peabody, B. y Leach, P. (2024). Universally unique identifiers (UUIDs) (RFC 9562). Internet Engineering Task Force. https://www.rfc-editor.org/rfc/rfc9562

Expo. (2026, 15 de octubre). Expo SDK 58. https://expo.dev/changelog/sdk-58

International Organization for Standardization. (2023). Systems and software engineering — Systems and software Quality Requirements and Evaluation (SQuaRE) — Product quality model (ISO/IEC 25010:2023). https://www.iso.org/standard/78176.html

International Organization for Standardization e International Electrotechnical Commission. (2024). Information technology — Automatic identification and data capture techniques — QR code bar code symbology specification (ISO/IEC 18004:2024). https://www.iso.org/standard/83389.html

International Organization for Standardization, International Electrotechnical Commission e Institute of Electrical and Electronics Engineers. (2021). Software and systems engineering — Software testing — Part 3: Test documentation (ISO/IEC/IEEE 29119-3:2021).

Kleppmann, M., Wiggins, A., van Hardenberg, P. y McGranaghan, M. (2019). Local-first software: You own your data, in spite of the cloud. En Proceedings of the 2019 ACM SIGPLAN International Symposium on New Ideas, New Paradigms, and Reflections on Programming and Software (Onward! ’19). ACM. https://doi.org/10.1145/3359591.3359737

Ley N.º 21.663. (2024, 8 de abril). Ley marco de ciberseguridad. Diario Oficial de la República de Chile. https://www.diariooficial.interior.gob.cl/publicaciones/2024/04/08/43820/01/2475674.pdf

Object Management Group. (2011). Business Process Model and Notation (BPMN), version 2.0. https://www.omg.org/spec/BPMN/2.0/

Object Management Group. (2017). OMG Unified Modeling Language (OMG UML), version 2.5.1. https://www.omg.org/spec/UML/2.5.1/

OpenAPI Initiative. (2021). OpenAPI Specification v3.1.0. https://spec.openapis.org/oas/v3.1.0

OWASP Foundation. (s. f.-a). OWASP Mobile Application Security Verification Standard (MASVS). Recuperado el 25 de septiembre de 2026, de https://mas.owasp.org/MASVS/

OWASP Foundation. (s. f.-b). OWASP Application Security Verification Standard (ASVS). Recuperado el 29 de octubre de 2026, de https://owasp.org/www-project-application-security-verification-standard/

PostgreSQL Global Development Group. (s. f.). INSERT. PostgreSQL Documentation. Recuperado el 28 de octubre de 2026, de https://www.postgresql.org/docs/current/sql-insert.html

Schwaber, K. y Sutherland, J. (2020). The Scrum Guide: The definitive guide to Scrum: The rules of the game. https://scrumguides.org/scrum-guide.html

Servicio Nacional de Turismo. (s. f.). Angostura del Biobío. Chile es TUYO. Recuperado el 28 de octubre de 2026, de https://chileestuyo.cl/destino/angostura-biobio/

World Wide Web Consortium. (2024, 12 de diciembre). Web Content Accessibility Guidelines (WCAG) 2.2. https://www.w3.org/TR/WCAG22/

## Anexo A. Historias de usuario y su estado

| Historia | Descripción | Estado |
|---|---|---|
| HU01 | Iniciar el recorrido con una sesión anónima | Implementada |
| HU02 | Usar el contenido local sin conexión | Implementada |
| HU03 | Ver el mapa con las estaciones visitadas y pendientes | Implementada |
| HU04 | Habilitar una estación con QR o ingreso manual | Implementada |
| HU05 | Ver el contenido de la estación | Implementada |
| HU06 | Agregar especies a la colección | Implementada |
| HU07 | Ver la ficha de cada especie | Implementada |
| HU08 | Responder el desafío con retroalimentación | Implementada; desde el 19/12 en rondas de quiz |
| HU09 | Ver el pasaporte con sellos y porcentaje | Implementada |
| HU10 | Obtener insignias | Implementada; 18 insignias en el contenido real |
| HU11 | Conservar el avance tras cerrar la aplicación | Implementada |
| HU12 | Aceptar o rechazar el envío de datos | Implementada |
| HU13 | Sincronizar sin duplicados | Implementada |
| HU14 | Borrar los datos a solicitud | Implementada |
| HU15 | Administrar usuarios y roles del panel | Implementada |
| HU16 | Editar el contenido en borrador | Implementada |
| HU17 | Revisar y publicar versiones | Implementada |
| HU18 | Consultar y exportar indicadores | Implementada |
| HU19 | Accesibilidad | Implementada; falta la revisión con lector de pantalla en teléfono real |
| HU20 | Reiniciar un equipo compartido con PIN | Implementada |
| HU21 | Avatar opcional con código de recuperación | Implementada (nueva en la etapa 7) |

## Anexo B. Cambios respecto del Informe 2

| Cambio | Motivo |
|---|---|
| Una estación con desafío se completa al superar una ronda del quiz. La pregunta 1 sigue siendo el desafío oficial y solo cuenta el primer intento | Hacer el desafío más entretenido sin perder la métrica de RN05 (decisión del 19/12/2026) |
| Cinco tipos nuevos de regla de insignia, además de los cuatro originales | Premiar las rondas superadas y la constancia; el contenido real trae 18 insignias |
| Asistente con IA y modo voz | Responder preguntas del visitante sobre el centro; funciona solo con conexión y no guarda las consultas |
| Avatar opcional (HU21) | Recuperar el avance en otro teléfono sin datos personales |
| Aplicación en español e inglés | Atender a turistas extranjeros, propuesto como trabajo futuro en el Informe 1 |
| Cuatro roles en el panel. El publicador revisa y la base impide que publique quien editó | Separación de funciones (RN10) |
| Tablas nuevas en la base central: `avatar`, `imagen_contenido`, `observacion_revision`, `configuracion_centro`, `usuario_rol` y `registro_auditoria` | Dar soporte a las funciones anteriores |

Sin cambios respecto del Informe 2: el stack, la arquitectura por capas, el funcionamiento sin conexión, la regla de guardar cada acción con su evento y la sincronización sin duplicados.

## Anexo C. Documentos entregados con este informe

| Documento | Contenido |
|---|---|
| Manual de usuario | Uso de la aplicación por el visitante y del panel por cada perfil, con capturas |
| Manual técnico de instalación | Requisitos, tecnologías y versiones, arquitectura, instalación del entorno, configuración de la base y de Gemini, despliegue y solución de errores |
| Documentación de la base de datos | Script de creación y respaldo, modelo entidad-relación, diccionario de datos, datos de prueba y credenciales por perfil, sin claves reales |
| Código fuente | Repositorio del proyecto: aplicación en `movil/`, servidor en `api/` e infraestructura en `infra/` |
| Presentación | Defensa en la plantilla de exposición de INACAP |
