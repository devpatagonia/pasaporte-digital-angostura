# Informe 2 v4 — Pasaporte Digital Visitante Angostura

> Conversión a texto del Informe de la Unidad 2 (ES2, entregado el 29/10/2026). Las figuras no se incluyen; los diagramas fuente están en `docs/`.

## Introducción

El presente informe corresponde a la segunda entrega del proyecto de título Pasaporte Digital Visitante Angostura: una aplicación móvil multiplataforma para Android e iOS que acompaña al visitante durante el recorrido de las estaciones del Centro de Visitantes Angostura, de Colbún S.A., ubicado en las comunas de Santa Bárbara y Quilaco, Región del Biobío. En cada estación, el visitante escanea un código QR, accede al contenido del lugar, descubre especies y elementos del entorno, responde desafíos breves y registra su avance en un pasaporte con sellos, progreso e insignias. Todo esto funciona sin conexión a internet, porque la señal móvil del recinto es muy débil y su red interna no es pública.

La formulación de la Unidad 1 definió el problema, los requerimientos expresados en 20 historias de usuario, los requisitos no funcionales y una arquitectura preliminar. Este informe desarrolla el diseño que permite construir y validar la solución. En primer lugar, justifica con un análisis comparativo cuantitativo la selección de cada tecnología y de la metodología, junto con los estudios de factibilidad técnica, económica e implementativa, y detalla el presupuesto con los elementos gratuitos y pagados. Luego especifica la arquitectura mediante procesos de negocio BPMN, casos de uso, componentes, modelo de datos con su diccionario, topología de comunicaciones, infraestructura y arquitectura general.

A continuación se formulan los indicadores clave de desempeño con sus características SMART y los acuerdos de nivel de servicio, el plan de pruebas con sus casos y las normas y estándares incorporados. Finalmente, se presenta el plan de implementación, que comprende la gestión de disponibilidad, la gestión de continuidad y el plan de mantención, y se revisa el cronograma, con la estructura de desglose del trabajo, los hitos, la planificación en Microsoft Planner y el registro de riesgos actualizado.

Los diagramas que se indican en la sección III se elaboran con una herramienta de modelado UML y BPMN y se incorporan en los espacios reservados para cada figura. El texto que acompaña a cada espacio describe los elementos que el diagrama debe contener, de modo que la figura y su explicación sean coherentes.

## Detalle de las Tecnologías a implementar

### 2.1 Análisis cualitativo/cuantitativo de las tecnologías que serán implementadas

Esta sección compara al menos dos alternativas reales para cada decisión tecnológica y metodológica relevante, según la Guía 2.2 de la asignatura, y completa el análisis cualitativo de la Tabla 24 del Informe 1. Las alternativas se evalúan con el método de suma ponderada, una técnica de decisión multicriterio en la que cada alternativa recibe una nota por criterio y su puntaje final es la suma de esas notas multiplicadas por el peso del criterio (Triantaphyllou, 2000).

#### 2.1.1 Método de evaluación

Criterios y escala. Se usan los seis criterios de la Guía 2.2: costo, compatibilidad, curva de aprendizaje, escalabilidad, soporte y comunidad, y tiempo de implementación. Cada alternativa recibe una nota de 1 a 5 por criterio, donde 5 es siempre lo más favorable para el proyecto. Para que las notas no dependan de impresiones, cada nivel de la escala se ancla a una condición observable y a una fuente de evidencia, según la Tabla 1.

**Tabla 1. Escala de medición por criterio**

| Criterio | Qué se mide y fuente | Nota 5 | Nota 4 | Nota 3 | Nota 2 | Nota 1 |
|---|---|---|---|---|---|---|
| Costo | Desembolso que la alternativa exige al proyecto durante el semestre, comparado con el presupuesto de caja de CLP 165.600 (Tabla 14). Fuente: precios y licencias oficiales. | 0 CLP. | Hasta 10 % de la caja (≤ 16.560). | Más de 10 % y hasta 50 % (≤ 82.800). | Más de 50 % y hasta 100 % (≤ 165.600). | Supera la caja. |
| Compatibilidad | Cumplimiento de los requisitos de compatibilidad definidos para cada decisión (Rn en cada tabla). Fuente: documentación oficial. | Cumple todos los requisitos. | Cumple todos; uno requiere un componente adicional. | Cumple todos, pero uno con limitaciones que afectan el uso o dos con componentes adicionales. | Un requisito solo se cumple con recursos adicionales (hardware, pago) o desarrollo propio que lo reemplace. | No cumple un requisito. |
| Curva de aprendizaje | Distancia entre la alternativa y los conocimientos del equipo (Python, JavaScript y SQL adquiridos en la carrera; sin experiencia en React Native, Expo ni FastAPI). | Tecnología ya dominada por el equipo. | Lenguaje conocido; framework o herramienta nueva de alcance acotado. | Lenguaje conocido; framework nuevo con conceptos adicionales significativos. | Un lenguaje o paradigma nuevo. | Dos o más lenguajes nuevos o varias tecnologías nuevas a la vez. |
| Escalabilidad | Capacidad de crecer en carga, funciones o número de centros sin rediseñar. Fuente: documentación oficial y arquitectura. | Crece sin cambios de diseño, incluso horizontalmente. | Crece con ajustes de configuración. | Crece con limitaciones o dependencias externas. | Crece solo con un rediseño parcial. | No crece más allá del caso actual. |
| Soporte y comunidad | Calidad de la documentación oficial, respaldo organizacional y adopción. Fuente: documentación y Stack Overflow (2025), cuando existe el dato. | Documentación oficial completa, respaldo de una organización o fundación y adopción masiva (≥ 15 % en su categoría). | Documentación oficial completa y adopción amplia (5 % a 15 %). | Documentación oficial con comunidad acotada o soporte desigual entre plataformas. | Documentación parcial y comunidad pequeña. | Sin mantenimiento activo. |
| Tiempo de implementación | Trabajo adicional para obtener la funcionalidad que el proyecto necesita. Fuente: documentación oficial y alcance de las historias. | La funcionalidad viene incluida. | Requiere configuración o desarrollo menor. | Requiere desarrollo adicional moderado. | Requiere desarrollo adicional significativo. | Duplica el trabajo (dos bases de código o varios servicios). |

Nota. Elaboración propia. Los conocimientos del equipo corresponden a lo declarado por sus integrantes.

Pesos. El equipo repartió 100 puntos entre los criterios según su relación con las restricciones y riesgos registrados en el Informe 1, como resume la Tabla 2. Para verificar que el orden resultante no fuera arbitrario, se realizó además una comparación por pares: cada criterio se comparó con los otros cinco, asignando 1 si es más importante, 0,5 si es igual de importante y 0 si es menos importante (Tabla 3). El orden de la comparación por pares coincide con el orden de los pesos asignados.

**Tabla 2. Pesos de los criterios y su justificación**

| Criterio | Peso | Restricción o riesgo que lo justifica |
|---|---|---|
| Compatibilidad | 25 % | Requisito excluyente: Android e iOS desarrollados desde Windows sin Mac, y operación completa sin conexión (RNF01, RNF07). |
| Curva de aprendizaje | 20 % | Riesgo de mayor puntaje del Informe 1: inexperiencia del equipo con el stack (P × I = 16). |
| Tiempo de implementación | 20 % | Riesgo de sobrecarga y alcance excesivo (P × I = 16); demostración funcional en la semana 12. |
| Costo | 15 % | Presupuesto de caja acotado (CLP 165.600) y sin fondos para licencias. |
| Soporte y comunidad | 10 % | Sin un integrante experto, la documentación y la comunidad son la principal ayuda para resolver problemas. |
| Escalabilidad | 10 % | Carga de un solo centro, sin crecimiento masivo previsto; importa que no impida un piloto futuro. |

**Tabla 3. Comparación por pares de los criterios**

| Criterio (fila frente a columna) | Comp. | Curva | Tiempo | Costo | Soporte | Escal. | Suma | Orden |
|---|---|---|---|---|---|---|---|---|
| Compatibilidad | — | 1 | 1 | 1 | 1 | 1 | 5,0 | 1.º |
| Curva de aprendizaje | 0 | — | 0,5 | 1 | 1 | 1 | 3,5 | 2.º |
| Tiempo de implementación | 0 | 0,5 | — | 1 | 1 | 1 | 3,5 | 2.º |
| Costo | 0 | 0 | 0 | — | 1 | 1 | 2,0 | 4.º |
| Soporte y comunidad | 0 | 0 | 0 | 0 | — | 0,5 | 0,5 | 5.º |
| Escalabilidad | 0 | 0 | 0 | 0 | 0,5 | — | 0,5 | 5.º |

Cálculo. El puntaje ponderado de cada alternativa es Σ (nota del criterio × peso del criterio) / 100, con un máximo de 5,00. En cada tabla, la celda indica la nota y la evidencia que la sustenta. Para comprobar que el resultado no depende de los pesos elegidos, la sección 2.1.10 repite el cálculo con otros dos juegos de pesos.

#### 2.1.2 Plataforma de desarrollo móvil

Requisitos de compatibilidad: R1 desarrollar y probar en Android e iOS desde Windows, sin Mac; R2 leer códigos QR con la cámara; R3 almacenar datos localmente de forma persistente y transaccional; R4 funcionar completo sin conexión.

**Tabla 4. Comparación de plataformas de desarrollo móvil**

| Criterio (peso) | Nativa (Kotlin y Swift) | Flutter | React Native con Expo | Aplicación web progresiva (PWA) |
|---|---|---|---|---|
| Costo (15 %) | 2: instalar en el iPad sin Xcode exige Apple Developer Program, 99 USD ≈ CLP 98.045 (59 % de la caja), o comprar un Mac. | 2: misma condición que la nativa para iOS. | 5: React Native y Expo son de licencia MIT; Expo Go es gratuita. | 5: estándares web; se aloja en el mismo servidor. |
| Compatibilidad (25 %) | 2: R1 solo con un Mac o con cuenta pagada y compilación en la nube. | 2: R1 requiere Xcode, que solo funciona en macOS (Flutter, s. f.). | 5: R1 con Expo Go en el teléfono Android y el iPad; R2 con expo-camera; R3 con expo-sqlite; R4 con contenido empaquetado (Expo, s. f.-a, s. f.-b). | 3: R3 con limitación: Safari borra el almacenamiento de un sitio tras 7 días sin uso si no se agregó a la pantalla de inicio (Wilander, 2020). |
| Curva de aprendizaje (20 %) | 1: dos lenguajes nuevos. | 2: un lenguaje nuevo (Dart). | 4: TypeScript sobre JavaScript conocido; framework nuevo. | 4: JavaScript conocido; APIs del navegador nuevas. |
| Escalabilidad (10 %) | 5: acceso completo a cada plataforma. | 4: una base de código; extensiones nativas con configuración. | 4: una base de código; módulos nativos mediante development build si se requieren. | 3: depende de las capacidades de cada navegador. |
| Soporte y comunidad (10 %) | 5: documentación oficial de Google y Apple. | 5: documentación oficial y respaldo de Google. | 5: documentación oficial y respaldo de Meta y Expo. | 3: soporte desigual de las capacidades PWA entre navegadores. |
| Tiempo de implementación (20 %) | 1: dos bases de código. | 3: una base de código, pero sin un equivalente a Expo Go para probar en el iPad desde Windows. | 4: configuración menor; Expo Go acelera el ciclo de prueba. | 4: desarrollo menor; requiere configurar service worker y caché. |
| Puntaje ponderado | 2,20 | 2,70 | 4,50 | 3,70 |

Conclusión. Se selecciona React Native con Expo SDK 58. Es la única alternativa que cumple los cuatro requisitos sin hardware ni pagos adicionales, lo que la convierte en la única viable para un equipo que trabaja en Windows. La aplicación web progresiva queda como contingencia si Expo Go dejara de soportar el SDK del proyecto, aunque su limitación de almacenamiento en iOS exige instalarla en la pantalla de inicio.

#### 2.1.3 Framework del servicio central

Requisitos de compatibilidad: R1 validar las entradas con tipos; R2 generar documentación OpenAPI; R3 integrarse con un panel de administración; R4 acceder a PostgreSQL mediante un ORM.

**Tabla 5. Comparación de frameworks para la API**

| Criterio (peso) | FastAPI (Python) | Django REST Framework (Python) | Express (Node.js) |
|---|---|---|---|
| Costo (15 %) | 5: licencia MIT. | 5: licencia BSD. | 5: licencia MIT. |
| Compatibilidad (25 %) | 5: R1 con Pydantic, R2 automática (FastAPI, s. f.), R3 con SQLAdmin, R4 con SQLAlchemy. | 4: R2 requiere un paquete adicional; R3 con el administrador de Django. | 3: R1 y R2 requieren bibliotecas y configuración adicionales; R3 no incluido. |
| Curva de aprendizaje (20 %) | 4: Python conocido; framework acotado. | 3: Python conocido; framework amplio con ORM, configuración y serializadores propios. | 4: el mismo lenguaje de la aplicación móvil. |
| Escalabilidad (10 %) | 4: crece agregando procesos o réplicas. | 4: crece agregando procesos o réplicas. | 4: crece agregando procesos o réplicas. |
| Soporte y comunidad (10 %) | 4: 14,8 % de uso (Stack Overflow, 2025). | 4: Django, 12,6 % de uso (Stack Overflow, 2025). | 5: 19,9 % de uso (Stack Overflow, 2025). |
| Tiempo de implementación (20 %) | 4: validación y documentación incluidas; el panel requiere configuración. | 4: el panel incluido compensa la configuración del framework. | 3: validación, documentación y panel se construyen aparte. |
| Puntaje ponderado | 4,40 | 3,95 | 3,80 |

Conclusión. Se selecciona FastAPI. Entrega la validación tipada y la documentación OpenAPI que exige el contrato de sincronización con el menor trabajo adicional. La ventaja de Express, compartir lenguaje con la aplicación, no compensa construir aparte la validación, la documentación y el panel.

#### 2.1.4 Motor de base de datos central

Requisitos de compatibilidad: R1 insertar sin duplicar e informar qué filas se insertaron (sincronización idempotente, RNF04); R2 exigir unicidad solo sobre el primer intento de cada desafío (RN05); R3 almacenar identificadores UUID; R4 almacenar la carga de los eventos en formato JSON.

**Tabla 6. Comparación de motores de base de datos**

| Criterio (peso) | PostgreSQL 18 | MySQL 8.4 |
|---|---|---|
| Costo (15 %) | 5: licencia PostgreSQL, gratuita. | 5: edición Community, licencia GPL, gratuita. |
| Compatibilidad (25 %) | 5: R1 con INSERT … ON CONFLICT DO NOTHING RETURNING; R2 con índice único parcial; R3 con tipo uuid nativo; R4 con jsonb (PostgreSQL Global Development Group [PGDG], s. f.-a, s. f.-b, s. f.-c). | 3: R1 con INSERT IGNORE, que también convierte otros errores en advertencias (Oracle, s. f.); R2 sin índices parciales, se emula con una columna generada; R3 como BINARY(16). |
| Curva de aprendizaje (20 %) | 4: SQL conocido; funciones nuevas acotadas. | 5: motor usado por el equipo en la versión 1 del proyecto. |
| Escalabilidad (10 %) | 4: réplicas de lectura y escalamiento vertical. | 4: réplicas de lectura y escalamiento vertical. |
| Soporte y comunidad (10 %) | 5: 55,6 % de uso (Stack Overflow, 2025). | 5: 40,5 % de uso (Stack Overflow, 2025). |
| Tiempo de implementación (20 %) | 4: las reglas RN05 y RNF04 se declaran en el esquema. | 4: las reglas se emulan con una columna generada y validaciones. |
| Puntaje ponderado | 4,50 | 4,20 |

Conclusión. Se selecciona PostgreSQL 18, la versión estable durante el semestre; la versión 19 está anunciada para el 19 de noviembre de 2026 (PGDG, 2026). PostgreSQL implementa la idempotencia y la regla del primer intento directamente en el esquema, en lugar de emularlas. La ventaja de MySQL en la curva de aprendizaje no compensa esa diferencia.

#### 2.1.5 Persistencia local en el dispositivo

Requisitos de compatibilidad: R1 guardar el avance y su evento de sincronización en una misma operación atómica (RNF01); R2 consultar el avance por estación, especie y desafío; R3 conservar los datos tras un cierre forzado de la aplicación.

**Tabla 7. Comparación de mecanismos de persistencia local**

| Criterio (peso) | expo-sqlite | AsyncStorage |
|---|---|---|
| Costo (15 %) | 5: incluido en Expo, licencia MIT. | 5: biblioteca comunitaria, licencia MIT. |
| Compatibilidad (25 %) | 5: R1 con transacciones que confirman o revierten un conjunto de operaciones (Expo, s. f.-b); R2 con consultas SQL; R3 persistente. | 2: R1 y R2 se cumplen solo con lógica propia, porque guarda pares clave-valor sin transacciones ni consultas. |
| Curva de aprendizaje (20 %) | 4: SQL conocido; API nueva acotada. | 5: API mínima de lectura y escritura. |
| Escalabilidad (10 %) | 5: maneja volúmenes mayores con índices. | 2: con más datos, exige rediseñar el almacenamiento. |
| Soporte y comunidad (10 %) | 5: documentación oficial y respaldo de Expo. | 4: documentación de la comunidad de React Native. |
| Tiempo de implementación (20 %) | 4: crear el esquema y las consultas. | 3: programar la cola de eventos y la consistencia manualmente. |
| Puntaje ponderado | 4,60 | 3,45 |

Conclusión. Se selecciona expo-sqlite. Es la única opción que garantiza que el avance y su evento se guarden juntos o no se guarden, condición necesaria para no perder ni duplicar datos sin conexión.

#### 2.1.6 Estilo arquitectónico

Requisitos de compatibilidad: R1 completar el recorrido sin conexión; R2 entregar datos agregados al centro; R3 desplegarse en un solo servidor del centro.

**Tabla 8. Comparación de estilos arquitectónicos**

| Criterio (peso) | Cliente local-first con monolito modular | Cliente en línea con monolito | Cliente local-first con microservicios |
|---|---|---|---|
| Costo (15 %) | 5: software libre; sin servicios pagados. | 5: software libre; sin servicios pagados. | 5: software libre; sin servicios pagados. |
| Compatibilidad (25 %) | 5: R1, R2 y R3. | 1: no cumple R1, porque la señal móvil es muy débil y la red interna no es pública. | 5: R1, R2 y R3, con más contenedores. |
| Curva de aprendizaje (20 %) | 3: la sincronización agrega conceptos nuevos, acotados porque los eventos solo se agregan (Kleppmann et al., 2019). | 4: patrón cliente-servidor conocido. | 1: sincronización, comunicación entre servicios y orquestación nuevas a la vez. |
| Escalabilidad (10 %) | 4: crece con más procesos de la API y escalamiento vertical. | 4: crece con más procesos de la API. | 5: cada servicio crece por separado. |
| Soporte y comunidad (10 %) | 4: patrón documentado, menos frecuente. | 5: patrón estándar. | 4: patrón documentado, con más piezas que operar. |
| Tiempo de implementación (20 %) | 3: desarrollo moderado de la cola y la sincronización. | 4: desarrollo menor. | 1: varios servicios que construir y desplegar. |
| Puntaje ponderado | 4,00 | 3,50 | 3,30 |

Conclusión. Se selecciona un cliente local-first con un servidor monolítico modular. Es la única combinación compatible con la conectividad real del centro que el equipo puede construir en el plazo. Los microservicios cumplen los requisitos, pero no existe una carga que justifique su complejidad.

#### 2.1.7 Panel de administración

Requisitos de compatibilidad: R1 gestionar contenido con roles; R2 registrar auditoría; R3 reutilizar los modelos de datos de la API.

**Tabla 9. Comparación de alternativas para el panel**

| Criterio (peso) | SQLAdmin sobre FastAPI | Aplicación web separada en React |
|---|---|---|
| Costo (15 %) | 5: licencia BSD. | 5: licencia MIT. |
| Compatibilidad (25 %) | 5: R1, R2 y R3 sobre los modelos SQLAlchemy (SQLAdmin, s. f.). | 4: R3 requiere una capa de API adicional para la administración. |
| Curva de aprendizaje (20 %) | 4: Python conocido; biblioteca acotada. | 3: otra aplicación con enrutamiento, formularios y autenticación propios. |
| Escalabilidad (10 %) | 3: personalización visual limitada. | 5: interfaz a medida sin límites. |
| Soporte y comunidad (10 %) | 3: documentación oficial, comunidad acotada. | 5: ecosistema React masivo. |
| Tiempo de implementación (20 %) | 5: vistas de listado y edición incluidas. | 2: desarrollo significativo de pantallas y permisos. |
| Puntaje ponderado | 4,40 | 3,75 |

Conclusión. Se selecciona SQLAdmin. Reutiliza los modelos y la autenticación de la API y no agrega otra aplicación que construir y mantener. Su personalización limitada es aceptable para un panel de uso interno.

#### 2.1.8 Entorno de despliegue del servicio central

El servidor del piloto lo define la contraparte: un servidor de Colbún en el centro, sujeto a la autorización de TI (Informe 1, sección 7.7). Por eso no se pondera y la comparación se limita al entorno de la demostración académica. Requisitos de compatibilidad: R1 reproducir el despliegue del servidor del centro; R2 operar sin internet en la sala de evaluación; R3 ser accesible desde los dispositivos de prueba; R4 usar HTTPS.

**Tabla 10. Comparación de entornos para la demostración**

| Criterio (peso) | Notebook del equipo con Docker Compose | Plataforma en la nube con plan gratuito |
|---|---|---|
| Costo (15 %) | 5: equipo propio y software libre. | 5: plan gratuito. |
| Compatibilidad (25 %) | 4: R1, R2 y R3; R4 requiere instalar el certificado raíz de la autoridad local de Caddy en los dos dispositivos de prueba. | 3: R2 con limitación, porque depende de internet en la sala; entorno distinto al de destino. |
| Curva de aprendizaje (20 %) | 4: Docker nuevo, de alcance acotado. | 3: plataforma nueva con su configuración de red y variables. |
| Escalabilidad (10 %) | 2: un solo equipo; para el piloto se traslada al servidor del centro. | 5: recursos ampliables. |
| Soporte y comunidad (10 %) | 4: documentación oficial de Docker. | 4: documentación del proveedor. |
| Tiempo de implementación (20 %) | 5: el mismo archivo de Compose del desarrollo. | 3: configuración adicional de despliegue. |
| Puntaje ponderado | 4,15 | 3,60 |

Conclusión. Se selecciona el notebook con Docker Compose para la demostración. Prueba el mismo despliegue que se instalaría en el servidor del centro y no depende de internet en la sala. La nube queda como escenario alternativo solo si TI no autoriza el servidor local.

#### 2.1.9 Metodología de desarrollo

Requisitos de compatibilidad: R1 producir incrementos con fecha alineados con los hitos de la asignatura; R2 definir roles y responsabilidades; R3 funcionar con una dedicación limitada de la contraparte; R4 integrarse con la EDT y Microsoft Planner exigidos por la Guía 2.1.

**Tabla 11. Comparación de metodologías**

| Criterio (peso) | Scrum | Programación Extrema (XP) | Kanban |
|---|---|---|---|
| Costo (15 %) | 5: sin licencias; Planner incluido en Microsoft 365 institucional. | 5: sin licencias. | 5: sin licencias. |
| Compatibilidad (25 %) | 5: R1 con sprints de duración fija; R2 con roles definidos; R3 con revisiones por sprint; R4 con el backlog en Planner (Schwaber y Sutherland, 2020). | 2: R3 solo con un cliente disponible de forma continua, condición central de XP (Beck y Andres, 2004). | 3: R1 con limitación, porque no define incrementos con fecha ni revisiones periódicas (Anderson, 2010). |
| Curva de aprendizaje (20 %) | 4: marco conocido en la carrera; eventos nuevos acotados. | 2: paradigma nuevo: desarrollo guiado por pruebas y programación en pareja continua. | 5: tablero de tareas ya usado en Jira. |
| Escalabilidad (10 %) | 4: se adapta a más integrantes o equipos. | 3: pensada para equipos pequeños y colocalizados. | 4: se adapta a más integrantes. |
| Soporte y comunidad (10 %) | 5: guía oficial y material de la asignatura. | 4: literatura de referencia. | 4: literatura de referencia. |
| Tiempo de implementación (20 %) | 3: los eventos consumen horas del equipo. | 3: sus prácticas consumen horas del equipo. | 4: menor carga de gestión. |
| Puntaje ponderado | 4,30 | 2,95 | 4,10 |

Conclusión. Se selecciona Scrum, adaptado a tres integrantes. La diferencia con Kanban es estrecha (0,20 puntos) y se explica por el requisito R1: la asignatura evalúa por hitos con incrementos demostrables, que Scrum produce por diseño. Como prácticas técnicas de apoyo, y no como otra metodología, se incorporan programación en pareja en las tareas de mayor riesgo, revisión de código antes de integrar, pruebas unitarias en la lógica de dominio e integración continua.

#### 2.1.10 Análisis de sensibilidad

Se repitió el cálculo con dos juegos de pesos alternativos: pesos iguales (16,7 % cada criterio) y una prioridad técnica que favorece compatibilidad (30 %), escalabilidad (20 %) y soporte (20 %) frente a costo, curva de aprendizaje y tiempo (10 % cada uno). La Tabla 12 muestra los resultados.

**Tabla 12. Puntajes bajo tres juegos de pesos**

| Decisión | Seleccionada: base / iguales / técnica | Segunda alternativa: base / iguales / técnica | ¿Cambia la selección? |
|---|---|---|---|
| Plataforma móvil | React Native con Expo: 4,50 / 4,50 / 4,60 | PWA: 3,70 / 3,67 / 3,40 | No |
| Framework de la API | FastAPI: 4,40 / 4,33 / 4,40 | Django REST Framework: 3,95 / 4,00 / 4,00 | No |
| Base de datos | PostgreSQL: 4,50 / 4,50 / 4,60 | MySQL: 4,20 / 4,33 / 4,10 | No |
| Persistencia local | expo-sqlite: 4,60 / 4,67 / 4,80 | AsyncStorage: 3,45 / 3,50 / 3,10 | No |
| Estilo arquitectónico | Local-first con monolito: 4,00 / 4,00 / 4,20 | Local-first con microservicios: 3,30 / 3,50 / 4,00 | No |
| Panel | SQLAdmin: 4,40 / 4,17 / 4,10 | Web en React: 3,75 / 4,00 / 4,20 | Sí, con prioridad técnica |
| Entorno de demostración | Notebook con Docker: 4,15 / 4,00 / 3,80 | Nube: 3,60 / 3,83 / 3,80 | Empate con prioridad técnica |
| Metodología | Scrum: 4,30 / 4,33 / 4,50 | Kanban: 4,10 / 4,17 / 3,90 | No |

La selección se mantiene en seis de las ocho decisiones con cualquiera de los tres juegos de pesos. En el panel y en el entorno de demostración, el resultado depende de priorizar el tiempo y la curva de aprendizaje. Esa prioridad corresponde a las restricciones reales del proyecto (Tabla 2), por lo que se mantienen SQLAdmin y el notebook. Si el proyecto continuara después del semestre con más tiempo disponible, el panel debería reevaluarse.

#### 2.1.11 Estudio de factibilidad

Factibilidad técnica. Viable, con un riesgo en conocimientos que se mitiga en la planificación.

**Tabla 13. Factibilidad técnica**

| Dimensión | Situación | Conclusión |
|---|---|---|
| Conocimientos | El equipo conoce Python, JavaScript y SQL, pero no ha trabajado con React Native, Expo ni FastAPI. | Viable con mitigación: prototipo técnico de punta a punta al inicio del sprint 1, documentación oficial, programación en pareja en tareas de mayor riesgo y prioridad al núcleo de historias M. |
| Hardware | Tres computadores con Windows 11, un teléfono Android y un iPad con iPadOS 16.4 o superior, mínimo del SDK 58 (Expo, 2026). | Viable: no se requiere Mac ni hardware adicional. |
| Software | Todo el stack es de código abierto o tiene un plan gratuito suficiente (Tabla 14). | Viable. |
| Conectividad | Señal móvil muy débil en el centro y red interna con portal de acceso. | Viable por diseño: el recorrido completo funciona en modo avión; solo la sincronización, opcional, requiere red. |
| Integraciones | No se requiere integración con sistemas corporativos ni con redes de operación de la central. | Viable: la única dependencia externa es alojar el servicio central en el servidor del centro. |

Factibilidad económica. Viable. El proyecto requiere un desembolso de CLP 165.600 y un costo económico total de CLP 4.953.600, incluido el trabajo valorizado del equipo. Ninguna licencia tiene costo. La Tabla 14 detalla cada elemento, incluidos los gratuitos y los costos que quedan fuera del alcance.

**Tabla 14. Presupuesto detallado del proyecto**

| Ítem | Licencia o condición | Cálculo | Monto (CLP) | Tipo | Justificación |
|---|---|---|---|---|---|
| A. Recursos humanos |  |  |  |  |  |
| Trabajo del equipo | Tres estudiantes, 12 h semanales cada uno durante 16 semanas. | 576 h × 8.000 | 4.608.000 | Valorizado | Tarifa interna de referencia para estimar el esfuerzo; no es una remuneración acordada. |
| B. Hardware propio |  |  |  |  |  |
| Computadores con Windows 11 | Propiedad de los integrantes. | 3 × 40.000 | 120.000 | Valorizado | Uso y desgaste durante el semestre (supuesto interno). |
| Teléfono Android e iPad | Propiedad de los integrantes. | 2 × 30.000 | 60.000 | Valorizado | Dispositivos físicos de prueba exigidos por RNF07. |
| C. Software y servicios de desarrollo |  |  |  |  |  |
| React Native, Expo SDK 58 y Expo Go | Licencia MIT; Expo Go gratuita en Google Play y App Store. | — | 0 | Gratuito | Desarrollo y prueba en dispositivos físicos desde Windows. |
| EAS Build | Plan gratuito: 15 compilaciones Android y 15 iOS, con cola de baja prioridad (Expo, s. f.-c). | — | 0 | Gratuito | Solo si se requiere compilar; la demostración usa Expo Go. |
| TypeScript y Node.js | Licencias Apache 2.0 y MIT. | — | 0 | Gratuito | Lenguaje y entorno de ejecución de la aplicación. |
| Python, FastAPI, SQLAlchemy, Alembic, Pydantic, Uvicorn y SQLAdmin | Licencias de código abierto (PSF, MIT y BSD). | — | 0 | Gratuito | Servicio central y panel. |
| PostgreSQL 18 | Licencia PostgreSQL. | — | 0 | Gratuito | Base de datos central. |
| Docker Engine y Docker Compose | Licencia Apache 2.0. | — | 0 | Gratuito | Despliegue reproducible; en un servidor Linux de Colbún no requiere Docker Desktop. |
| Docker Desktop | Gratuito para uso personal y educativo; pagado para empresas grandes (Docker Inc., s. f.). | — | 0 | Gratuito | Solo en los notebooks del equipo, con fines educativos. |
| Caddy | Licencia Apache 2.0. | — | 0 | Gratuito | Proxy inverso con HTTPS. |
| Git y GitHub Free | Repositorios privados y 2.000 minutos mensuales de GitHub Actions. | — | 0 | Gratuito | Control de versiones e integración continua. |
| Visual Studio Code | Licencia gratuita de Microsoft. | — | 0 | Gratuito | Editor de código. |
| Jest, React Native Testing Library, pytest y Locust | Licencias MIT. | — | 0 | Gratuito | Pruebas unitarias, de integración y de carga. |
| Microsoft Planner | Incluido en la cuenta Microsoft 365 institucional de INACAP. | — | 0 | Gratuito | Seguimiento exigido por la Guía 2.1. |
| Herramienta de modelado UML y BPMN | Plan gratuito o educativo (condiciones por verificar al usarla). | — | 0 | Gratuito | Diagramas de la sección III. |
| D. Gastos de caja |  |  |  |  |  |
| Traslados al centro | Ida y vuelta desde Los Ángeles. | 4 visitas × 25.000 | 100.000 | Caja | Levantamiento, validación de contenidos y pruebas en el recinto. |
| Códigos QR impresos | Impresión resistente para pruebas. | 8 estaciones × 3.000 | 24.000 | Caja | Un código por estación para las pruebas funcionales y de usabilidad. |
| Conectividad para pruebas | Datos móviles. | 4 meses × 5.000 | 20.000 | Caja | Pruebas de sincronización con red móvil. |
| Subtotal de caja |  | 100.000 + 24.000 + 20.000 | 144.000 | Caja |  |
| Contingencia | 15 % del subtotal de caja. | 0,15 × 144.000 | 21.600 | Reserva | Variación de precios o una visita adicional. |
| E. Infraestructura de operación |  |  |  |  |  |
| Notebook para la demostración | Uno de los computadores del ítem B. | — | 0 | Incluido en B | Escenario A de despliegue. |
| Servidor del centro para el piloto | Infraestructura existente de Colbún. | — | 0 | Aporte de la organización | Escenario B; no se valoriza por falta de antecedentes. |
| Certificado TLS del piloto | Emitido por TI de Colbún o por una autoridad gratuita. | — | 0 | Gratuito | HTTPS exigido por RNF08. |
| Totales |  |  |  |  |  |
| Necesidad total de caja |  | 144.000 + 21.600 | 165.600 | Desembolso | Monto que el equipo debe financiar. |
| Aportes valorizados |  | 4.608.000 + 120.000 + 60.000 | 4.788.000 | Valorizado | Sin desembolso. |
| Costo económico total |  | 165.600 + 4.788.000 | 4.953.600 | Total | Coincide con la Tabla 21 del Informe 1. |
| F. Fuera del alcance (no sumados) |  |  |  |  |  |
| Apple Developer Program | 99 USD anuales (Apple Inc., s. f.). | 99 × 990,35 | 98.045 | No incluido | Solo para distribuir en iPhone de terceros; publicar no se evalúa. |
| Cuenta de desarrollador de Google Play | 25 USD, pago único. | 25 × 990,35 | 24.759 | No incluido | Solo para publicar en Google Play. |
| Servidor en la nube (escenario C) | Contratado por Colbún. | — | A cotizar | No incluido | Solo si TI no autoriza el servidor local. |
| Computador Mac | — | — | 0 | Costo evitado | No se requiere gracias a Expo Go. |

Nota. Elaboración propia. Montos en pesos chilenos. Conversión con el dólar observado de CLP 990,35, vigente el 26 de octubre de 2026 (Emol, 2026).

Factibilidad implementativa. Viable con un alcance acotado y priorizado.

**Tabla 15. Factibilidad implementativa**

| Dimensión | Situación | Conclusión |
|---|---|---|
| Tiempo | 576 horas de capacidad en 16 semanas; construcción en tres sprints entre las semanas 10 y 15, con la demostración formativa en la semana 12. | Ajustado: el sprint 1 debe entregar el recorrido sin conexión para la demostración. |
| Complejidad | La sincronización es el componente más complejo. | Acotada: eventos que solo se agregan, UUID por evento y restricción única en PostgreSQL. |
| Dependencia de terceros | Aprobación de Expo Go en la App Store; autorización de TI de Colbún; validación de contenidos por la contraparte. | Mitigada: proyecto fijado en el SDK 58 con development build como alternativa; demostración en notebook; contenido sintético rotulado mientras se valida. |
| Capacidad del equipo | Tres integrantes con dedicación parcial y sin experiencia en el stack. | Viable si se retiran primero las historias S y C cuando haya atraso, sin tocar las M. |

Conclusión de factibilidad. El stack seleccionado (React Native con Expo, FastAPI, PostgreSQL, expo-sqlite, SQLAdmin, Docker y Scrum) es factible en lo técnico, lo económico y lo implementativo. Es la combinación que mejor equilibra la compatibilidad con Android e iOS desde Windows, la operación sin conexión que exige el centro y la capacidad real de un equipo sin experiencia previa en estas tecnologías.

### 2.2 Herramientas, aplicaciones, lenguajes y componentes que serán implementados

La Tabla 16 corresponde a la ficha del stack tecnológico de la Guía 2.2. Las versiones se fijan durante el semestre para evitar cambios incompatibles; cualquier actualización sigue la gestión de cambios de la sección 6.3.

**Tabla 16. Ficha del stack tecnológico**

| Componente | Tecnología o herramienta | Uso en el proyecto | Justificación |
|---|---|---|---|
| Lenguajes | TypeScript en modo estricto; Python 3.13; SQL. | Aplicación móvil; API y panel; esquema y consultas. | TypeScript detecta errores de tipo antes de ejecutar (RNF11); Python es el lenguaje de FastAPI. |
| Framework móvil | React Native 0.88 con Expo SDK 58 y Expo Router. | Pantallas, navegación y acceso a cámara y almacenamiento. | Sección 2.1.2. |
| Bibliotecas móviles | expo-camera, expo-sqlite, react-native-svg y expo-crypto. | Lectura QR; persistencia local; mapa ilustrado con marcadores; generación de UUID. | Módulos oficiales del SDK 58, compatibles con Expo Go. |
| Framework del servidor | FastAPI con Pydantic y Uvicorn. | API REST de contenidos, sesiones, eventos e indicadores. | Sección 2.1.3. |
| Acceso a datos | SQLAlchemy 2, psycopg 3 y Alembic. | Modelos, consultas parametrizadas y migraciones versionadas del esquema. | Evita inyección SQL y permite reproducir el esquema en cada ambiente. |
| Base de datos | PostgreSQL 18 (central) y SQLite mediante expo-sqlite (dispositivo). | Datos centrales y datos locales de la visita. | Secciones 2.1.4 y 2.1.5. |
| Panel administrativo | SQLAdmin. | Gestión de contenido, roles, publicación e indicadores. | Sección 2.1.7. |
| Seguridad | argon2-cffi (Argon2id), tokens de sesión aleatorios y Caddy con TLS. | Hash de contraseñas del panel; credencial de la sesión anónima; HTTPS. | RNF08 y controles OWASP (sección 5.2). |
| IDE y herramientas | Visual Studio Code, ESLint, Prettier, Ruff y mypy. | Edición, formato y análisis estático. | Código uniforme y verificación de tipos en la integración continua. |
| Pruebas | Jest con jest-expo y React Native Testing Library; pytest; Locust; npm audit y pip-audit. | Pruebas unitarias, de integración, de carga y de dependencias. | Plan de pruebas de la sección 5.1. |
| Hosting | Docker Engine y Docker Compose: notebook para la demostración y servidor del centro para el piloto. | Contenedores de Caddy, API y panel, PostgreSQL y respaldo. | Sección 2.1.8; mismo despliegue en ambos escenarios. |
| API y servicios | REST con JSON y contrato OpenAPI; Expo Go; EAS Build opcional. | Integración aplicación-servidor; pruebas en dispositivos; compilación en la nube si se requiere. | No hay servicios externos en tiempo de ejecución. |
| Hardware | Tres computadores Windows 11 con 8 GB de RAM o más; teléfono Android 7 o superior; iPad con iPadOS 16.4 o superior; enrutador o punto de acceso wifi para la demostración. | Desarrollo, pruebas y demostración en red local. | 8 GB permiten ejecutar Docker con WSL 2 y el servidor de desarrollo de Expo a la vez. |
| Control de versiones | Git y GitHub, con la rama main protegida, ramas por funcionalidad y pull requests. | Código, configuración, migraciones y documentación. | Revisión de código antes de integrar (Definición de Terminado). |
| Gestión del proyecto | Microsoft Planner; Jira solo en la Unidad 1. | Backlog, tareas por código EDT, incidencias. | Exigido por la Guía 2.1. |
| Integración continua | GitHub Actions. | Lint, verificación de tipos y pruebas en cada pull request. | Detecta fallas antes de integrar el trabajo de otro integrante. |

## Detalle de la Arquitectura a implementar

Los diagramas de esta sección siguen BPMN 2.0 para los procesos y UML 2.5.1 para los casos de uso y los componentes (sección 5.2). Cada espacio reservado indica qué figura incorporar y el texto que lo acompaña describe sus elementos.

### 3.1 Diagrama BPMN

Se modelan tres procesos principales del negocio, cada uno con sus subprocesos (Tabla 17). Las tareas del visitante y del personal son manuales; las de la aplicación y del servicio central son tareas de servicio.

**Tabla 17. Procesos de negocio modelados**

| Proceso | Objetivo | Actores | Subprocesos principales |
|---|---|---|---|
| P1. Recorrido del visitante con Pasaporte Digital | Recorrer las estaciones, descubrir su contenido y registrar el avance sin depender de la conexión. | Visitante, guía del centro, aplicación móvil. | SP1.1 Iniciar recorrido; SP1.2 Habilitar estación; SP1.3 Descubrir contenido; SP1.4 Actualizar pasaporte. |
| P2. Gestión y publicación de contenidos | Publicar solo contenido aprobado y distribuirlo a los dispositivos. | Editor de contenidos, publicador del centro, servicio central, aplicación móvil. | SP2.1 Elaborar contenido; SP2.2 Revisar contenido; SP2.3 Publicar versión; SP2.4 Distribuir versión. |
| P3. Sincronización y análisis de datos de visita | Enviar los datos anónimos sin pérdidas ni duplicados y convertirlos en indicadores. | Aplicación móvil, servicio central, encargado del centro. | SP3.1 Preparar lote; SP3.2 Registrar eventos; SP3.3 Confirmar envío; SP3.4 Analizar indicadores. |

#### 3.1.1 P1. Recorrido del visitante con Pasaporte Digital

|  |
|---|

**Figura 1. BPMN del proceso P1, Recorrido del visitante con Pasaporte Digital.**
Nota. Elaboración propia con notación BPMN 2.0.

El diagrama usa un solo pool con tres carriles. Las tareas manuales corresponden a acciones físicas del guía o del visitante; las tareas de usuario, a acciones del visitante en la aplicación; y las tareas de servicio, a acciones automáticas de la aplicación. Los cuatro subprocesos se muestran expandidos en el carril de la aplicación porque esta los ejecuta, con la participación del visitante en sus tareas de usuario.

El proceso comienza con el evento de inicio Visitante llega al centro. El guía da la bienvenida y orienta sobre el recorrido, mencionando la aplicación como alternativa voluntaria (RN08). Una compuerta exclusiva pregunta ¿Usa la aplicación?: si la respuesta es no, el visitante realiza el recorrido tradicional con paneles y el proceso termina en Recorrido presencial finalizado.

Si la respuesta es sí, se ejecuta SP1.1 Iniciar recorrido: la aplicación crea una sesión anónima con un UUID, muestra el aviso de datos y registra la decisión del visitante sobre el envío. Luego, el visitante se desplaza a una estación y se ejecuta SP1.2 Habilitar estación: el visitante escanea el código QR y la aplicación lo valida contra la versión vigente; una compuerta exclusiva ¿Código válido? deriva a Mostrar error y ofrecer ingreso manual o a Registrar visita y sello (RN02). Si la cámara no está disponible, el visitante ingresa el código manualmente.

A continuación, SP1.3 Descubrir contenido muestra el contenido de la estación y agrega sus especies a la colección (RN06). Una compuerta ¿La estación tiene desafío? lleva a Responder desafío y Mostrar retroalimentación; el primer intento se marca para los indicadores (RN05) y acertar no es requisito para avanzar (RN03). SP1.4 Actualizar pasaporte recalcula el porcentaje de avance y evalúa las reglas de insignias (RN07); si se obtiene una insignia nueva, se notifica. Cada registro se guarda en una transacción local junto con su evento de sincronización. Una compuerta ¿Quedan estaciones por visitar? devuelve el flujo al desplazamiento o, si no quedan, muestra el resumen del pasaporte y termina en Recorrido completado.

Aporte de la solución. El proceso actual no deja registro de la visita y depende de la lectura de paneles. La aplicación agrega orientación (estaciones visitadas y pendientes), profundización del contenido y un registro personal, sin requerir conexión y sin reemplazar al guía.

#### 3.1.2 P2. Gestión y publicación de contenidos

|  |
|---|

**Figura 2. BPMN del proceso P2, Gestión y publicación de contenidos.**
Nota. Elaboración propia con notación BPMN 2.0.

El evento de inicio es Se requiere contenido nuevo o una corrección. SP2.1 Elaborar contenido comprende investigar fuentes, como la guía de aves del embalse y las publicaciones de Colbún y SERNATUR, redactar textos y desafíos, preparar imágenes propias o con licencia y cargarlos en el panel como borrador; el panel registra cada cambio en la auditoría. SP2.2 Revisar contenido corresponde al publicador del centro; una compuerta exclusiva ¿Contenido aprobado? devuelve las observaciones al editor o continúa el flujo.

SP2.3 Publicar versión es ejecutado por el servicio central: valida que la versión esté completa (cada desafío con una sola opción correcta y cada imagen con licencia), crea una versión inmutable, calcula su huella SHA-256 y registra la publicación en la auditoría (RN10). SP2.4 Distribuir versión ocurre en la aplicación cuando hay conexión: consulta la versión vigente y, si existe una más reciente, descarga el paquete y verifica su huella. Una compuerta ¿Huella válida? descarta el paquete y conserva la versión instalada, o activa la nueva para las sesiones que se inicien desde ese momento (RN01). El proceso termina en Versión disponible en el dispositivo.

Aporte de la solución. Separa la elaboración de la aprobación, impide que contenido no aprobado llegue a los visitantes y deja trazabilidad de autor, aprobador y fecha de cada versión.

#### 3.1.3 P3. Sincronización y análisis de datos de visita

|  |
|---|

**Figura 3. BPMN del proceso P3, Sincronización y análisis de datos de visita.**
Nota. Elaboración propia con notación BPMN 2.0.

En la aplicación, el proceso comienza con un evento de inicio condicional: Conexión disponible, aplicación abierta o solicitud del visitante. Una compuerta exclusiva ¿El visitante aceptó el envío? termina el proceso sin enviar datos si la respuesta es no (RN09). Si es sí, SP3.1 Preparar lote selecciona hasta 200 eventos pendientes y la aplicación los envía al servicio central con un flujo de mensaje.

En el servicio central, SP3.2 Registrar eventos valida la credencial de la sesión, el esquema y la versión de cada evento, inserta los eventos con la cláusula ON CONFLICT DO NOTHING y recalcula las visitas, respuestas e insignias a partir de ellos. Luego responde con los UUID aceptados y rechazados. En la aplicación, SP3.3 Confirmar envío marca los eventos confirmados; una compuerta ¿Error temporal? conserva los eventos pendientes y activa un evento de temporizador que reintenta con espera creciente, y una compuerta ¿Quedan eventos pendientes? repite el envío. Los rechazos permanentes se informan al visitante.

En el carril del encargado, con su propio evento de inicio Se requiere revisar el uso del recorrido, SP3.4 Analizar indicadores consiste en consultar en el panel los indicadores agregados por estación y periodo, que no muestran grupos menores de cinco sesiones, y exportarlos a CSV si es necesario.

Aporte de la solución. Hoy el centro no tiene información sobre el uso de cada estación. El proceso entrega datos confiables, sin duplicados aunque el envío se repita, y solo de los visitantes que lo autorizan.

### 3.2 Diagramas de caso de uso

|  |
|---|

**Figura 4. Diagrama de casos de uso del sistema Pasaporte Digital Visitante Angostura.**
Nota. Elaboración propia con notación UML 2.5.1.

Los casos de uso surgen de las historias de usuario del Informe 1. El actor abstracto Usuario del panel agrupa a los cuatro perfiles administrativos, que heredan su asociación con CU-13. Las relaciones son: CU-01 «include» CU-02, porque el aviso de datos se presenta siempre al iniciar; CU-04 «include» CU-06, porque habilitar una estación siempre muestra su contenido; CU-05 «extend» CU-04 en el punto de extensión lectura fallida, con la condición {permiso de cámara denegado o lectura QR fallida}; y CU-07 «extend» CU-06 en el punto de extensión desafío disponible, con la condición {la estación tiene un desafío}. HU19 (accesibilidad) no es un caso de uso, sino un requisito de calidad de todas las pantallas (RNF06). CU-06 no tiene una asociación directa con el Visitante porque siempre se ejecuta incluido en CU-04; el Visitante lo inicia a través de ese caso. Los casos se agrupan en dos subsistemas, Aplicación móvil y Panel administrativo, dentro del mismo límite del sistema.

**Tabla 18. Casos de uso del sistema**

| ID | Caso de uso | Actor principal | Descripción breve | Resultado esperado | HU |
|---|---|---|---|---|---|
| CU-01 | Iniciar recorrido | Visitante | Crea la sesión anónima y carga la versión de contenido instalada. | Sesión activa sin datos personales. | HU01, HU02 |
| CU-02 | Gestionar consentimiento de datos | Visitante | Muestra el aviso y registra o cambia la decisión de envío. | Decisión registrada y revocable. | HU12 |
| CU-03 | Consultar mapa de estaciones | Visitante | Muestra el plano con estaciones visitadas y pendientes. | Estado de cada estación visible. | HU03 |
| CU-04 | Habilitar estación | Visitante | Escanea y valida el código QR de una estación. | Visita y sello registrados. | HU04 |
| CU-05 | Ingresar código manualmente | Visitante | Permite escribir el código cuando la cámara no está disponible. | Mismo resultado que CU-04. | HU04 |
| CU-06 | Consultar contenido de estación | Visitante (mediante CU-04) | Muestra textos, imágenes y especies de la estación. | Especies agregadas a la colección. | HU05, HU06 |
| CU-07 | Responder desafío | Visitante | Registra la respuesta y muestra la explicación. | Primer intento registrado. | HU08 |
| CU-08 | Consultar colección de especies | Visitante | Lista las especies descubiertas y su ficha. | Ficha consultada. | HU06, HU07 |
| CU-09 | Consultar pasaporte | Visitante | Muestra sellos, porcentaje de avance e insignias. | Avance visible y conservado. | HU09, HU10, HU11 |
| CU-10 | Sincronizar datos de visita | Visitante | Envía los eventos pendientes al servicio central. | Eventos confirmados sin duplicados. | HU13 |
| CU-11 | Eliminar datos de la visita | Visitante | Borra los datos locales y solicita el borrado central. | Datos eliminados. | HU14 |
| CU-12 | Reiniciar dispositivo compartido | Guía del centro | Elimina la sesión y el avance local tras validar el PIN del centro. | Dispositivo listo para otro grupo. | HU20 |
| CU-13 | Iniciar sesión en el panel | Usuario del panel | Autentica al usuario y aplica su rol. | Acceso según el rol. | HU15 |
| CU-14 | Gestionar contenido del recorrido | Editor de contenidos | Crea y modifica estaciones, especies, desafíos e insignias en borrador. | Borrador actualizado y auditado. | HU16 |
| CU-15 | Publicar versión del recorrido | Publicador | Revisa el borrador y lo publica como versión inmutable. | Versión vigente publicada. | HU17 |
| CU-16 | Consultar y exportar indicadores | Encargado del centro | Consulta indicadores agregados y los exporta a CSV. | Indicadores consultados o exportados. | HU18 |
| CU-17 | Gestionar usuarios y roles | Administrador | Crea, desactiva y asigna roles a usuarios del panel. | Usuarios con el rol correcto. | HU15 |

Las Tablas 19 a 24 especifican los casos de uso de mayor riesgo o complejidad.

**Tabla 19. Especificación de CU-04 Habilitar estación**

| Elemento | Descripción |
|---|---|
| Actor principal | Visitante. |
| Precondiciones | Existe una sesión activa (CU-01). La versión de contenido está instalada en el dispositivo. |
| Flujo principal | 1. El visitante abre el lector desde el mapa o el inicio. / 2. El sistema solicita permiso de cámara, si no fue concedido. / 3. El visitante enfoca el código QR de la estación. / 4. El sistema valida que el código corresponda a una estación de la versión de la sesión (RN02). / 5. El sistema registra la visita, el sello y su evento de sincronización en una transacción local. / 6. El sistema muestra el contenido de la estación (incluye CU-06). |
| Flujos alternativos | 3a. Permiso de cámara denegado o lectura fallida: se ejecuta CU-05 y continúa en el paso 4. / 4a. Código inválido o de otra versión: el sistema informa el error sin registrar la visita y vuelve al paso 3. / 5a. Estación ya visitada: el sistema muestra el contenido sin crear un nuevo sello. |
| Postcondiciones | Visita registrada una sola vez por sesión y estación; evento pendiente de sincronización. |
| Reglas y requisitos | RN02, RN04; RNF01, RNF02 (2 s o menos, percentil 95). |

**Tabla 20. Especificación de CU-07 Responder desafío**

| Elemento | Descripción |
|---|---|
| Actor principal | Visitante. |
| Precondiciones | La estación está habilitada y tiene un desafío (punto de extensión desafío disponible de CU-06). |
| Flujo principal | 1. El sistema muestra el enunciado y las opciones. / 2. El visitante selecciona una opción. / 3. El sistema registra la respuesta; si es la primera del visitante en ese desafío, la marca como primer intento. / 4. El sistema muestra si la respuesta es correcta y la explicación. / 5. El sistema marca la estación como completada (RN03) y actualiza el pasaporte. |
| Flujos alternativos | 3a. Reintento: la respuesta se registra como práctica y no modifica los indicadores (RN05). / 5a. Se cumple la regla de una insignia: el sistema la otorga una sola vez y notifica. |
| Postcondiciones | Respuesta y evento guardados en una transacción local. |
| Reglas y requisitos | RN03, RN05, RN07; HU08, HU10. |

**Tabla 21. Especificación de CU-10 Sincronizar datos de visita**

| Elemento | Descripción |
|---|---|
| Actor principal | Visitante. El caso también se inicia automáticamente al recuperar la conexión o abrir la aplicación. |
| Precondiciones | El visitante aceptó el envío (CU-02). Existen eventos pendientes. Hay conexión con el servicio central. |
| Flujo principal | 1. El sistema registra la sesión en el servicio central, si aún no existe, y obtiene su credencial. / 2. El sistema arma un lote de hasta 200 eventos pendientes. / 3. El sistema envía el lote por HTTPS. / 4. El servicio central valida la credencial, el esquema y la versión, e inserta los eventos sin duplicar. / 5. El servicio central responde con los UUID aceptados y rechazados. / 6. El sistema marca los eventos aceptados como confirmados. / 7. Si quedan eventos pendientes, vuelve al paso 2. |
| Flujos alternativos | 3a. Error de red o del servidor: los eventos quedan pendientes y se reintenta con espera creciente. / 5a. Evento ya recibido: se informa como aceptado sin crear un duplicado. / 5b. Evento inválido: se marca como rechazado y se informa al visitante. |
| Postcondiciones | Cero duplicados lógicos en el servicio central (RNF04). |
| Reglas y requisitos | RN09; RNF04; nivel de servicio de confirmación de lotes (Tabla 34). |

**Tabla 22. Especificación de CU-15 Publicar versión del recorrido**

| Elemento | Descripción |
|---|---|
| Actor principal | Publicador. |
| Precondiciones | El usuario inició sesión con el rol publicador (CU-13). Existe un borrador. |
| Flujo principal | 1. El publicador abre el borrador y revisa su contenido. / 2. El publicador solicita la publicación. / 3. El sistema valida que la versión esté completa: estaciones con código único, cada desafío con una sola opción correcta y cada imagen con licencia. / 4. El sistema crea la versión inmutable, calcula su huella SHA-256 y la marca como vigente. / 5. El sistema registra la publicación en la auditoría. |
| Flujos alternativos | 3a. Versión incompleta: el sistema lista los errores y no publica. / 2a. Usuario con rol editor: el sistema rechaza la acción y la registra. |
| Postcondiciones | Una única versión vigente; la anterior queda retirada para sesiones nuevas. |
| Reglas y requisitos | RN01, RN10; HU17. |

**Tabla 23. Especificación de CU-16 Consultar y exportar indicadores**

| Elemento | Descripción |
|---|---|
| Actor principal | Encargado del centro. |
| Precondiciones | El usuario inició sesión con el rol encargado (CU-13). |
| Flujo principal | 1. El encargado selecciona un periodo y, opcionalmente, una estación. / 2. El sistema calcula los indicadores agregados (sección 4.1). / 3. El sistema muestra los resultados y la cobertura de sesiones con consentimiento. / 4. El encargado exporta los resultados a CSV. / 5. El sistema registra la exportación en la auditoría. |
| Flujos alternativos | 2a. Grupo menor de cinco sesiones: el sistema oculta el valor. / 2b. Denominador cero: el indicador se informa como no calculable. |
| Postcondiciones | Exportación registrada. |
| Reglas y requisitos | HU18; RNF09. |

**Tabla 24. Especificación de CU-12 Reiniciar dispositivo compartido**

| Elemento | Descripción |
|---|---|
| Actor principal | Guía del centro. |
| Precondiciones | Dispositivo del centro con la aplicación instalada. El centro definió un PIN de reinicio en el panel, que llegó al dispositivo junto con la consulta de la versión vigente (solo su hash con sal). |
| Flujo principal | 1. El guía abre Ajustes y selecciona «Reiniciar dispositivo». / 2. El sistema solicita el PIN del centro. / 3. El guía ingresa el PIN. / 4. El sistema lo verifica localmente contra el hash con sal. / 5. El sistema advierte si existen eventos sin enviar y pide confirmación. / 6. El guía confirma. / 7. El sistema elimina la sesión, el avance y la cola de eventos, conserva el contenido instalado y vuelve a la pantalla de inicio. |
| Flujos alternativos | 4a. PIN incorrecto: el sistema informa el error; tras cinco intentos fallidos bloquea el reinicio por 5 minutos. / 5a. Hay eventos pendientes, conexión y consentimiento: el sistema ofrece sincronizar antes (CU-10). |
| Postcondiciones | Dispositivo sin datos de la visita anterior y con el contenido intacto. |
| Reglas y requisitos | RN11; HU20; RNF09. |
| Limitación declarada | El PIN es una barrera operativa y no un control criptográfico fuerte: un PIN corto podría obtenerse por fuerza bruta si se extrae el hash del dispositivo. Se acepta porque los datos locales son anónimos y de bajo valor, en un enfoque proporcional al riesgo (OWASP MASVS). |

CU-12 solo aplica a los equipos que el centro facilite a los visitantes (sección 3.6). En el teléfono propio del visitante no existe reinicio: el visitante borra sus datos con CU-11.

### 3.3 Diagrama de componentes

|  |
|---|

**Figura 5. Diagrama de componentes de la solución.**
Nota. Elaboración propia con notación UML 2.5.1.

La Tabla 25 detalla los componentes lógicos y físicos, sus responsabilidades, las interfaces que proveen y las dependencias que requieren. No se incluyen componentes sin función en el alcance.

**Tabla 25. Componentes, interfaces y dependencias**

| Componente | Tipo | Responsabilidad | Provee | Requiere |
|---|---|---|---|---|
| Interfaz del visitante | Lógico (aplicación) | Pantallas de inicio, mapa, estación, colección, pasaporte y ajustes; navegación con Expo Router. | — | IRecorrido, IProgreso, IConsentimiento |
| Lector de códigos | Lógico (aplicación) | Lectura QR con expo-camera e ingreso manual. | ILectorCodigo | Cámara del dispositivo |
| Servicio de recorrido | Lógico (dominio) | Estaciones, validación de códigos (RN02) y contenido de la versión. | IRecorrido | IContenido, IPersistenciaLocal |
| Motor de progreso e insignias | Lógico (dominio) | Sellos, porcentaje de avance, primer intento e insignias (RN03, RN05 a RN07). | IProgreso | IPersistenciaLocal |
| Gestor de contenido | Lógico (aplicación) | Paquete instalado, consulta de nuevas versiones y verificación de huella. | IContenido | IContenidoAPI |
| Gestor de consentimiento | Lógico (aplicación) | Aviso de datos, decisión y revocación (RN09). | IConsentimiento | IPersistenciaLocal |
| Cliente de sincronización | Lógico (aplicación) | Lotes, reintentos y confirmación de eventos. | ISincronizacion | IEventosAPI, ISesionesAPI, IPersistenciaLocal |
| Repositorio local | Lógico (persistencia) | Tablas SQLite y transacciones. | IPersistenciaLocal | expo-sqlite |
| Aplicación Pasaporte Digital | Físico (artefacto) | Paquete de la aplicación Expo con el contenido empaquetado. | — | Expo Go o compilación nativa |
| Proxy inverso | Físico (contenedor Caddy) | Terminación TLS y enrutamiento de /api y /admin. | HTTPS 443 | API REST |
| API REST | Físico (contenedor FastAPI) | Módulos de contenidos, sesiones, sincronización e indicadores. | IContenidoAPI, ISesionesAPI, IEventosAPI, IIndicadoresAPI | IAutenticacion, IRepositorio |
| Autenticación y autorización | Lógico (servidor) | Credenciales de sesión anónima; usuarios del panel con Argon2id, roles y bloqueo por intentos. | IAutenticacion | IRepositorio |
| Panel administrativo | Lógico (SQLAdmin en el contenedor de la API) | Gestión de contenido, publicación, usuarios y auditoría. | Interfaz web /admin | IAutenticacion, IRepositorio, IIndicadoresAPI |
| Acceso a datos | Lógico (SQLAlchemy y Alembic) | Modelos, consultas parametrizadas y migraciones. | IRepositorio | PostgreSQL |
| Base de datos central | Físico (contenedor PostgreSQL 18) | Contenido versionado, sesiones, eventos y auditoría. | SQL 5432 (red interna) | Volumen persistente |
| Servicio de respaldo | Físico (contenedor programado) | Copia diaria con pg_dump y retención. | Archivos de respaldo | PostgreSQL, almacenamiento externo |
| Página informativa | Físico (archivos estáticos servidos por Caddy) | Explica el Pasaporte y cómo obtenerlo cuando un QR se escanea sin la aplicación. | HTTPS /e/{código} | Proxy inverso |

En tiempo de ejecución no existen servicios externos. Expo Go, EAS Build y GitHub Actions son herramientas de desarrollo y no forman parte del producto en operación.

### 3.4 Modelo de datos

|  |
|---|

**Figura 6. Modelo lógico de datos de la base de datos central.**
Nota. Elaboración propia. El diccionario de datos completo se encuentra en el Anexo A.

El modelo lógico refina el modelo conceptual del Informe 1 (Figura 4) en una base de datos relacional en PostgreSQL 18. Distingue tres grupos: el contenido versionado, que se administra en el panel y se distribuye a la aplicación; los datos de la visita, anónimos y generados en el dispositivo; y la administración. Respecto del modelo conceptual se realizan dos refinamientos: la entidad Especie y la entidad Insignia quedan asociadas a una versión, para que el contenido publicado sea inmutable; y la relación muchos a muchos entre estación y especie se resuelve con la tabla asociativa estacion_especie. Además, se agrega la tabla registro_auditoria, exigida por RN10, y la tabla configuracion_centro, que guarda el hash con sal del PIN de reinicio de los equipos del centro (CU-12).

**Tabla 26. Tablas del modelo lógico y cardinalidades**

| Tabla | Grupo | Clave primaria | Relaciones principales |
|---|---|---|---|
| version_recorrido | Contenido | id_version | 1:N con estacion, especie e insignia; 1:N con sesion_visita; N:1 con usuario_admin (creador y publicador). |
| estacion | Contenido | id_estacion | N:1 con version_recorrido; N:M con especie mediante estacion_especie; 1:N con desafio y con visita_estacion. |
| especie | Contenido | id_especie | N:1 con version_recorrido; N:M con estacion. |
| estacion_especie | Contenido | (id_estacion, id_especie) | Tabla asociativa. |
| desafio | Contenido | id_desafio | N:1 con estacion; 1:N con opcion y con respuesta_desafio. |
| opcion | Contenido | id_opcion | N:1 con desafio; 1:N con respuesta_desafio. |
| insignia | Contenido | id_insignia | N:1 con version_recorrido; 1:N con insignia_obtenida. |
| sesion_visita | Visita | uuid_sesion | N:1 con version_recorrido; 1:N con evento_sincronizacion, visita_estacion, respuesta_desafio e insignia_obtenida. |
| evento_sincronizacion | Visita | uuid_evento | N:1 con sesion_visita; 1:0..1 con el registro derivado. |
| visita_estacion | Visita | uuid_evento | N:1 con sesion_visita y con estacion; única por sesión y estación. |
| respuesta_desafio | Visita | uuid_evento | N:1 con sesion_visita, desafio y opcion; índice único parcial del primer intento. |
| insignia_obtenida | Visita | uuid_evento | N:1 con sesion_visita e insignia; única por sesión e insignia. |
| usuario_admin | Administración | id_usuario | 1:N con registro_auditoria y con version_recorrido. |
| registro_auditoria | Administración | id_registro | N:1 con usuario_admin. |
| configuracion_centro | Administración | id_config | N:1 con usuario_admin (quien actualizó el PIN). |

Las reglas de negocio se implementan en el esquema y no solo en el código: la visita es única por sesión y estación; el índice único parcial sobre sesión y desafío, restringido a es_primer_intento = true, garantiza RN05; el UUID del evento como clave primaria y la cláusula ON CONFLICT garantizan la idempotencia; y el borrado de una sesión elimina en cascada sus eventos y registros derivados (HU14). En el dispositivo, la aplicación usa un esquema SQLite equivalente para la sesión, el avance y la cola de eventos (Anexo B).

### 3.5 Topología de comunicaciones

|  |
|---|

**Figura 7. Topología de comunicaciones de la solución.**
Nota. Elaboración propia.

La topología es de tipo estrella, con el servidor del centro, o el notebook en la demostración, como nodo central. Durante el recorrido no existe ningún enlace activo: la aplicación opera con el contenido y la base de datos locales, y el código QR se lee de forma óptica, sin red. Los enlaces solo se usan para actualizar el contenido, sincronizar y administrar.

**Tabla 27. Enlaces, protocolos y características de transmisión**

| Enlace | Medio | Protocolo y puerto | Datos y volumen | Seguridad |
|---|---|---|---|---|
| Dispositivo del visitante – proxy inverso | Wifi IEEE 802.11 o red móvil; internet en el piloto o red local en la demostración. | HTTPS (HTTP/1.1 o HTTP/2 sobre TLS 1.2 o 1.3), puerto 443. | Consulta de versión (menos de 1 KB); paquete de contenido (hasta 80 MB, una vez por versión, RNF12); lotes de hasta 200 eventos JSON. | TLS; credencial de sesión en la cabecera Authorization. |
| Navegador del personal – proxy inverso | Red interna del centro. | HTTPS, puerto 443, ruta /admin. | Formularios del panel y archivos CSV. | TLS; sesión del panel con cookie segura; acceso solo desde la red interna. |
| Proxy inverso – API | Red interna de Docker. | HTTP, puerto 8000, no expuesto fuera del servidor. | Solicitudes reenviadas. | Aislamiento de la red de contenedores. |
| API – PostgreSQL | Red interna de Docker. | Protocolo de PostgreSQL, puerto 5432, no expuesto. | Consultas parametrizadas. | Usuario de base de datos con privilegios mínimos. |
| Servicio de respaldo – almacenamiento externo | Red interna del centro o medio externo. | Copia de archivos según la política de TI. | Un respaldo diario comprimido. | Acceso restringido a TI. |
| Cámara del sistema – página informativa | Red móvil o wifi del visitante. | HTTPS, puerto 443, ruta /e/{código}. | Página estática de menos de 1 MB. | TLS; la URL no contiene datos secretos (RN04). |
| Computador de desarrollo – Expo Go | Wifi local (o túnel de Expo). | HTTP del servidor de desarrollo de Expo, puerto 8081. | Código de la aplicación en desarrollo. | Solo en desarrollo; no existe en operación. |

Los datos se intercambian en JSON con codificación UTF-8 y las fechas en formato ISO 8601 con zona horaria. En el piloto, la publicación de la API hacia internet o la habilitación de una red de invitados aislada depende de la autorización de TI (Anexo D). En la demostración, el notebook, el teléfono Android y el iPad se conectan a un mismo punto de acceso wifi, sin necesidad de internet.

Contenido de los códigos QR. Cada código QR contiene una URL HTTPS con el código de la estación, con la forma https://pasaporte.<dominio>/e/EST-03, donde el dominio lo define TI de Colbún. Si el visitante usa el lector de la aplicación, esta extrae el código de la URL sin abrirla, por lo que la habilitación funciona sin conexión (RN02). Si escanea con la cámara del sistema sin tener la aplicación, el teléfono abre la página informativa, que explica el Pasaporte y cómo obtenerlo o invita a pedir un equipo al guía; esto sí requiere conexión. Un QR no puede instalar una aplicación por sí mismo: solo contiene texto, y la instalación siempre requiere la confirmación del usuario. Que la cámara del sistema abra directamente la aplicación (universal links en iOS y app links en Android) exige publicar archivos de verificación en el dominio y, en iOS, la membresía Apple Developer Program, por lo que queda como trabajo futuro.

### 3.6 Diagrama de Infraestructura (en la siguiente página)

|  |
|---|

**Figura 8. Diagrama de infraestructura de la solución.**
Nota. Elaboración propia.

La infraestructura es proporcional a la escala real del proyecto: un solo centro, ocho estaciones y una carga de prueba de 50 usuarios virtuales (RNF03). La Tabla 28 corresponde al inventario de hardware y servicios de la Guía 2.4.

**Tabla 28. Inventario de infraestructura**

| Elemento | Cantidad o servicio | Características mínimas | Función |
|---|---|---|---|
| Equipo cliente del visitante | Dispositivos de los visitantes o del centro. | Android 7 o superior o iOS 16.4 o superior; cámara; 200 MB libres. | Ejecutar la aplicación sin conexión. |
| Equipos de prueba | Un teléfono Android y un iPad. | Android 7 o superior; iPadOS 16.4 o superior; Expo Go. | Pruebas y demostración. |
| Servidor | Piloto: servidor local del centro. Demostración: notebook del equipo. | Linux de 64 bits (o Windows 11 con WSL 2 en la demostración); 2 núcleos; 4 GB de RAM; 40 GB de disco. | Ejecutar los contenedores de Caddy, API y panel, PostgreSQL y respaldo. |
| Base de datos | Contenedor de PostgreSQL 18. | Volumen persistente; acceso solo desde la red interna de Docker. | Datos centrales. |
| Red y conectividad | Wifi del centro o punto de acceso para la demostración. | Para el piloto: API publicada por HTTPS o red de invitados aislada, según TI. | Sincronización y administración. |
| Dispositivo especial | Ocho códigos QR impresos. | Impresión resistente; código de respaldo legible para ingreso manual. | Identificar cada estación (ISO/IEC 18004). |
| Respaldo | Contenedor programado y medio externo. | Copia diaria; retención de 7 diarias y 4 semanales. | Recuperación ante fallos (RPO 24 h, RTO 4 h). |

Los requisitos del servidor son una estimación para la carga de un centro: 4 GB de RAM permiten ejecutar PostgreSQL, la API y el proxy con holgura, y 40 GB alojan el sistema, las imágenes de contenedores, varias versiones del paquete de contenido y los respaldos. Se validarán con la prueba de carga.

El escenario principal es que cada visitante use su propio teléfono. Los equipos del centro son un escenario complementario que responde a tres restricciones: sin publicación en la App Store la aplicación no puede instalarse en un iPhone de un visitante; la señal del recinto no permite descargar la aplicación en el lugar; y algunos visitantes no tienen un teléfono compatible. La Tabla 29 resume los escenarios.

**Tabla 29. Escenarios de uso e instalación**

| Escenario | Cómo se instala | Casos de uso | Condición o limitación |
|---|---|---|---|
| Teléfono propio con Android (principal) | En un piloto, APK descargado antes de la visita desde la página informativa; Google Play si se publica. | CU-01 a CU-11 | Debe instalarse antes de llegar. Sin tienda, Android pide autorizar la instalación desde fuentes externas, lo que no es apto para el público general. |
| Teléfono propio con iPhone | Solo por App Store o TestFlight; ambos requieren Apple Developer Program, fuera del alcance. | CU-01 a CU-11, si se publica | En un piloto sin publicación, el visitante usa un equipo del centro. |
| Equipo del centro (complementario) | Aplicación instalada por el equipo o TI antes de la temporada. | CU-01 a CU-12 | El guía reinicia el equipo con el PIN entre grupos (CU-12). Depende de que el centro facilite equipos (Anexo D). |
| Demostración académica | Expo Go en el teléfono Android y el iPad del equipo. | CU-01 a CU-17 | Solo para la evaluación; no es un canal de distribución. |

La estrategia de instalación tiene tres niveles: antes de la visita, mediante el sitio de Colbún y la coordinación con los colegios que agendan visitas, que son el público principal; en el acceso del parque o donde exista señal, mediante un cartel con un QR hacia la página informativa; y en el centro, mediante equipos con la aplicación ya instalada y, si TI lo autoriza, una red wifi para invitados aislada.

**Tabla 30. Ambientes de la solución**

| Ambiente | Infraestructura | Datos | Uso |
|---|---|---|---|
| Desarrollo | Computador de cada integrante con Docker Desktop y servidor de Expo; Expo Go en los dispositivos. | Contenido sintético rotulado. | Construcción diaria. |
| Pruebas | Notebook con Docker Compose y base de datos separada. | Conjuntos de prueba controlados, como el lote de 1.000 eventos de RNF04. | Pruebas de integración, carga y seguridad. |
| Demostración | Notebook con Docker Compose, punto de acceso wifi y los dos dispositivos. | Contenido de las ocho estaciones elaborado por el equipo. | Evaluaciones de la asignatura. |
| Producción (piloto propuesto) | Servidor del centro con los mismos contenedores. | Contenido aprobado por la contraparte; datos reales anónimos. | Uso con visitantes, sujeto a autorización de TI. |

Procedimiento preliminar de despliegue. El responsable de despliegue es Daniel Beltran, con Juan Jara como respaldo. Los pasos son: (1) instalar Docker Engine y Docker Compose en el servidor; (2) clonar el repositorio en la etiqueta de la versión por desplegar; (3) crear el archivo de variables de entorno a partir de la plantilla, con secretos generados para el ambiente; (4) levantar los contenedores con docker compose up -d; (5) aplicar las migraciones con Alembic; (6) crear el usuario administrador inicial; (7) cargar y publicar la versión de contenido; (8) verificar el endpoint de salud y una sincronización de prueba; (9) programar el respaldo y registrar el despliegue en el registro de cambios. La reversión consiste en volver a la etiqueta anterior y restaurar el respaldo previo al despliegue.

### 3.7 Diagrama de Arquitectura (en la siguiente página)

|  |
|---|

**Figura 9. Diagrama de arquitectura de la solución.**
Nota. Elaboración propia.

La solución adopta una arquitectura cliente-servidor con un cliente local-first y un servidor monolítico modular de tres capas lógicas (sección 2.1.6). La Tabla 31 relaciona cada elemento exigido por la Guía 2.3 con el componente de software y el hardware que lo soporta.

**Tabla 31. Elementos de la arquitectura**

| Elemento | Software | Hardware o servicio | Responsabilidad |
|---|---|---|---|
| Cliente | Aplicación React Native con Expo SDK 58. | Teléfono Android o iPad. | Experiencia completa del visitante sin conexión. |
| Backend o API | FastAPI en un contenedor detrás de Caddy. | Servidor del centro o notebook. | Contenidos, sesiones, sincronización e indicadores. |
| Base de datos | PostgreSQL 18 (central) y SQLite (dispositivo). | Volumen persistente del servidor; almacenamiento del dispositivo. | Persistencia central y local. |
| Servicios externos | Ninguno en operación. | — | Se evita la dependencia de internet durante la visita. |
| Autenticación | Credencial de sesión anónima; usuarios del panel con Argon2id y roles. | Servidor. | Control de acceso (RNF08, RN10). |
| Almacenamiento | Paquete de contenido JSON e imágenes optimizadas. | Dispositivo y servidor. | Contenido disponible sin conexión. |
| Servidor | Docker Engine y Docker Compose. | Servidor Linux del centro (piloto) o notebook (demostración). | Despliegue reproducible. |
| Hardware especial | — | Códigos QR impresos en cada estación. | Identificación de estaciones. |

Los cuatro flujos principales son: (1) recorrido, que ocurre íntegramente en el dispositivo entre la interfaz, el dominio y SQLite; (2) actualización de contenido, en la que la aplicación consulta la versión vigente y descarga el paquete verificando su huella; (3) sincronización, en la que el cliente de sincronización envía lotes que la API registra de forma idempotente; y (4) administración, en la que el personal usa el panel desde la red interna. Si el servidor falla, solo se interrumpen los flujos 2, 3 y 4: el recorrido continúa en los dispositivos y los eventos esperan su envío.

## Implementación de los KPI y SLA

### 4.1 Descripción de KPI

Los indicadores provienen del cuadro de mando del Informe 1 (Tabla 13) y se completan con los indicadores técnicos que sugiere la Guía 2.5: tiempo de respuesta, tasa de errores y disponibilidad. Cada indicador detalla sus cinco características SMART: específico (S), medible (M), alcanzable (A), relevante (R) y con plazo (T). Las metas de los indicadores de visitante se miden en las pruebas de usabilidad con ocho participantes, por lo que son metas iniciales que el piloto deberá recalibrar.

**Tabla 32. Indicadores clave de desempeño con formulación SMART**

| KPI | S: qué mide | M: fórmula y fuente | A: por qué es alcanzable | R: relevancia | T: meta y plazo |
|---|---|---|---|---|---|
| KPI-01 Recorrido completo | Proporción de sesiones que visitan todas las estaciones habilitadas. | Sesiones con todas las estaciones visitadas / sesiones iniciadas × 100. Eventos sincronizados. | El recorrido dura cerca de 20 minutos y ocho estaciones. | Mide si el pasaporte incentiva recorrer el centro (OE3). | ≥ 70 % en las pruebas de usabilidad, semana 15. |
| KPI-02 Satisfacción de uso | Usabilidad percibida. | Promedio del puntaje SUS de 0 a 100 (Brooke, 1996). Cuestionario. | 70 es una meta moderada para una aplicación con cuatro tareas acotadas. | Valida la experiencia del visitante (RNF05). | ≥ 70 en las pruebas, semana 15. |
| KPI-03 Tareas sin ayuda | Tareas críticas completadas sin asistencia. | Tareas completadas sin ayuda / 32 tareas × 100. Registro de observación. | Flujos de pocos pasos con ingreso manual alternativo. | Indica si la aplicación es autoexplicativa (RNF05). | ≥ 80 %, semana 15. |
| KPI-04 Uso por estación | Cobertura de cada estación. | Sesiones que visitaron la estación / sesiones iniciadas × 100, por estación. Panel. | Coherente con la meta de KPI-01. | Permite al centro priorizar mejoras de contenido. | ≥ 70 % en cada estación en las pruebas, semana 15; línea base para el piloto. |
| KPI-05 Comprensión inmediata | Aciertos en el primer intento de los desafíos. | Respuestas correctas en primer intento / desafíos respondidos en primer intento × 100. Panel. | Los desafíos se refieren a contenido recién leído. | Aproxima el aprendizaje inmediato (exploratorio). | ≥ 60 %, semana 15; meta revisable. |
| KPI-06 Sincronización íntegra | Eventos registrados sin pérdidas ni duplicados. | Eventos únicos aceptados / eventos generados × 100. Conciliación dispositivo-servidor. | Garantizado por UUID y ON CONFLICT. | Asegura datos confiables para el centro (RNF04). | 100 % en la prueba de 1.000 eventos, semana 13. |
| KPI-07 Tiempo de apertura de estación | Rapidez de habilitar una estación. | Percentil 95 del tiempo entre la lectura del código y la estación abierta. 30 mediciones por dispositivo. | Operación local, sin red. | La visita es breve y en movimiento (RNF02). | ≤ 2 s, semana 13. |
| KPI-08 Tasa de errores de la API | Solicitudes fallidas por causas técnicas. | Respuestas 5xx y tiempos de espera agotados / solicitudes totales × 100. Locust y registros. | 50 usuarios virtuales superan la carga esperada de un centro. | Estabilidad del servicio central (RNF03). | < 1 % durante la prueba de 10 minutos, semana 15. |
| KPI-09 Tiempo de respuesta de la API | Latencia de las lecturas. | Percentil 95 del tiempo de respuesta de lecturas. Locust. | Consultas simples sobre datos pequeños. | Experiencia al actualizar y sincronizar (RNF03). | ≤ 2 s con 50 usuarios virtuales, semana 15. |
| KPI-10 Disponibilidad de la API | Tiempo en que la API responde. | Minutos con respuesta correcta del endpoint de salud / minutos del horario de atención × 100. Monitoreo cada 5 minutos. | Despliegue con reinicio automático de contenedores. | Habilita la sincronización y la administración. | ≥ 99 % mensual en el piloto; ≥ 99 % durante la semana de pruebas 15. |
| KPI-11 Cumplimiento del backlog | Avance del producto. | Historias M terminadas según la Definición de Terminado / historias M planificadas × 100. Planner. | El núcleo M se protege retirando primero S y C. | Mide la entrega del alcance comprometido (OE3, OE4). | 100 % al cierre, semana 16. |
| KPI-12 Ejecución del presupuesto | Control del gasto de caja. | Gasto ejecutado / CLP 165.600 × 100. Registro de gastos. | Gastos acotados y con contingencia del 15 %. | Sostenibilidad económica del proyecto. | ≤ 100 %, revisión quincenal. |

Si un denominador es cero, el indicador se informa como no calculable. Las sesiones sin consentimiento de envío no se incluyen en los indicadores remotos, y el panel informa esa cobertura. Los indicadores no permiten estimar por sí solos el número de visitantes reales, porque un dispositivo compartido representa una sesión (RN11).

### 4.2 Descripción de SLA

Los niveles de servicio se formulan para el piloto propuesto en el centro y se verifican en la demostración académica bajo condiciones equivalentes. Se definen tres servicios. Los compromisos son coherentes con la escala real del proyecto: no se ofrece una operación permanente 24/7, que el Informe 1 dejó fuera del alcance.

Información de autorización. Lugar y fecha: Los Ángeles, 29 de octubre de 2026. Gestor del nivel de servicio: equipo de proyecto, con Daniel Beltran como responsable técnico durante el proyecto; en un piloto, el área de TI de Colbún. Cliente: encargado del Centro de Visitantes Angostura, contraparte por designar. Estado: propuesta pendiente de validación y firma de la contraparte.

**Tabla 33. SLA-01 Servicio de experiencia del visitante**

| Elemento | Definición |
|---|---|
| Nombre del servicio | Experiencia del visitante en la aplicación móvil. |
| Descripción y resultado deseado | Recorrer las estaciones, ver su contenido, responder desafíos y conservar el avance. Apoya el proceso P1, recorrido educativo del centro. |
| Criticidad | Alta para la experiencia de visita; baja para la operación de Colbún, porque la visita presencial continúa sin la aplicación (RN08). Activos esenciales: aplicación instalada, paquete de contenido y códigos QR. |
| Tiempo del servicio | Durante todo el horario de atención del centro, por confirmar con la contraparte. No requiere ventana de mantenimiento, porque opera en el dispositivo. |
| Meta de disponibilidad | 100 % de las funciones HU01 a HU11 sin conexión. Se considera no disponible si una de esas funciones requiere red o si un código QR válido no se puede leer ni ingresar. |
| Meta de capacidad y desempeño | Apertura de una estación en 2 s o menos (percentil 95); sesión de 60 minutos sin pérdida de avance. |
| Compromiso de continuidad | Si un código QR se daña, se repone en 1 día hábil; mientras tanto, se usa el código manual impreso en la estación. |

**Tabla 34. SLA-02 Servicio central de contenidos y sincronización**

| Elemento | Definición |
|---|---|
| Nombre del servicio | API de contenidos, sesiones y sincronización. |
| Descripción y resultado deseado | Distribuir el contenido aprobado y recibir los datos anónimos sin pérdidas ni duplicados. Apoya los procesos P2 y P3. |
| Criticidad | Media: su falla no detiene la visita, pero retrasa los indicadores y la actualización de contenido. Activos esenciales: servidor, contenedores, base de datos y respaldos. |
| Tiempo del servicio | Horario de atención del centro. Mantenimiento planificado fuera de ese horario, avisado con 48 horas de anticipación. |
| Meta de disponibilidad | 99 % mensual dentro del horario de atención. Se considera no disponible si el endpoint de salud no responde correctamente en dos verificaciones consecutivas de 5 minutos. Con 200 horas mensuales de atención, el 99 % admite hasta 2 horas de indisponibilidad. |
| Meta de capacidad y desempeño | Percentil 95 de lecturas en 2 s o menos y errores bajo 1 % con 50 usuarios virtuales; lote de hasta 200 eventos confirmado en 30 s o menos con conexión estable. |
| Compromiso de continuidad | RTO de 4 horas y RPO de 24 horas: el servicio se restablece en 4 horas como máximo, con una pérdida máxima de los datos de un día. |

**Tabla 35. SLA-03 Servicio de administración e indicadores**

| Elemento | Definición |
|---|---|
| Nombre del servicio | Panel administrativo. |
| Descripción y resultado deseado | Gestionar y publicar contenido aprobado y consultar indicadores agregados. Apoya los procesos P2 y P3. |
| Criticidad | Baja a media: su falla impide publicar o consultar, pero no afecta la visita. Activos esenciales: panel, usuarios y auditoría. |
| Tiempo del servicio | Horario de oficina del centro, desde la red interna. Mismo mantenimiento que SLA-02. |
| Meta de disponibilidad | 99 % mensual en horario de oficina; comparte la infraestructura de SLA-02. |
| Meta de capacidad y desempeño | Pantallas del panel en 3 s o menos; exportación CSV de un mes en 10 s o menos. |
| Compromiso de continuidad | Mismo RTO y RPO que SLA-02; las versiones publicadas no se pierden porque se respaldan con la base de datos. |

**Tabla 36. Compromisos, medición y acción ante incumplimiento**

| Dimensión | Nivel comprometido | Cómo se medirá | Acción ante incumplimiento |
|---|---|---|---|
| Disponibilidad | 99 % mensual en horario de atención (SLA-02 y SLA-03). | Verificación del endpoint de salud cada 5 minutos. | Análisis de causa, informe a la contraparte y medidas correctivas en el plan de mantención. |
| Tiempo de respuesta | Percentil 95 ≤ 2 s; errores < 1 %. | Prueba de carga con Locust antes de cada versión. | No se libera la versión hasta corregir; se revisan consultas e índices. |
| Atención de incidentes | Acuse en 30 minutos o menos en horario de atención; falla bloqueante resuelta o uso digital suspendido en 1 día hábil. | Registro de incidentes con hora de apertura, acuse y cierre. | Escalamiento al responsable técnico y, si corresponde, a TI. |
| Respaldo y recuperación | Respaldo diario; RPO 24 h; RTO 4 h. | Prueba de restauración mensual en un ambiente aislado. | Se repite la prueba tras corregir el procedimiento y se registra el resultado. |

## Plan de Pruebas y Aseguramiento de Calidad

### 5.1 Plan de Pruebas

#### 5.1.1 Alcance, objetivos y responsables

El plan sigue la estructura de documentación de pruebas de la norma ISO/IEC/IEEE 29119-3. Su objetivo es verificar que la solución cumple las historias de usuario M y S, los requisitos no funcionales RNF01 a RNF12 y los niveles de servicio. Comprende la aplicación móvil, la API, el panel y la base de datos. Quedan fuera las pruebas de publicación en tiendas y la operación en el piloto, que dependen de Colbún. Gerald Salazar es el responsable de aseguramiento de calidad y cada integrante ejecuta las pruebas de sus componentes.

#### 5.1.2 Tipos de prueba

**Tabla 37. Tipos de prueba**

| Tipo | Objetivo | Técnica y herramienta | Ambiente y momento | Responsable | Criterio de aprobación |
|---|---|---|---|---|---|
| Unitarias | Verificar la lógica de dominio de forma aislada: progreso, insignias, primer intento y validación de códigos. | Jest con jest-expo; pytest. | Desarrollo; en cada pull request. | Autor del código. | 100 % aprobadas; cobertura ≥ 60 % en la lógica de dominio (RNF11). |
| Integración | Verificar la API con PostgreSQL y el contrato con la aplicación. | pytest con cliente HTTP y base de datos de prueba. | Pruebas; sprints 2 y 3. | Daniel. | 100 % aprobadas; contrato OpenAPI sin cambios incompatibles. |
| Humo | Verificar que una versión arranca y sus flujos básicos funcionan antes de probarla a fondo. | Lista de 5 comprobaciones: abrir, iniciar recorrido, habilitar una estación, endpoint de salud y panel. | Cada versión candidata. | Juan. | Las 5 comprobaciones aprobadas. |
| Funcionales y de sistema | Verificar los criterios de aceptación Dado–Cuando–Entonces. | Casos de prueba de la Tabla 39, manuales en dispositivos físicos. | Pruebas; al cerrar cada sprint. | Equipo. | Todos los casos de historias M aprobados. |
| Validación de datos | Verificar que la API rechaza datos inválidos y que la base no acepta duplicados. | Casos con entradas fuera de rango, versión incorrecta y UUID repetido. | Pruebas; sprint 2. | Daniel. | Cero datos inválidos aceptados; cero duplicados (RNF04). |
| Regresión | Verificar que un cambio no rompe funciones existentes. | Pruebas automatizadas en GitHub Actions y casos de humo. | En cada pull request y versión. | Autor del cambio. | Sin fallas nuevas. |
| Rendimiento y carga | Verificar los tiempos y la tasa de errores con carga esperada. | Locust: 50 usuarios virtuales, una petición cada 5 s, 10 minutos. | Pruebas; sprint 3. | Daniel. | Percentil 95 ≤ 2 s y errores < 1 % (RNF03). |
| Estrés | Encontrar el límite del servicio y verificar que se recupera. | Locust con aumento progresivo de usuarios hasta superar 1 % de errores. | Pruebas; sprint 3. | Daniel. | Límite documentado; el servicio se recupera sin pérdida de datos. |
| Seguridad básica | Detectar vulnerabilidades conocidas y verificar controles. | npm audit, pip-audit; controles OWASP MASVS y ASVS seleccionados; pruebas de acceso por rol. | Pruebas; sprint 3. | Gerald. | Cero hallazgos críticos o altos abiertos (RNF08). |
| Usabilidad | Medir la facilidad de uso con usuarios reales. | Ocho adultos, cuatro tareas cada uno; cuestionario SUS. | Demostración; semanas 14 y 15. | Gerald. | ≥ 80 % de tareas sin ayuda y SUS ≥ 70 (RNF05). |
| Accesibilidad | Verificar los criterios WCAG 2.2 aplicables. | Revisión manual con TalkBack, VoiceOver y texto al 200 %. | Pruebas; sprint 3. | Gerald. | Criterios de RNF06 cumplidos en los flujos críticos. |
| Compatibilidad | Verificar el flujo completo en ambas plataformas. | Recorrido completo en el teléfono Android y el iPad. | Al cerrar cada sprint. | Juan. | Flujo completo en ambos dispositivos (RNF07). |
| Alfa | Validar la solución completa en un ambiente controlado. | Uso por el equipo y el académico guía en la demostración. | Demostración; semanas 12 y 16. | Equipo. | Sin defectos bloqueantes. |
| Beta | Validar con visitantes reales en el centro. | Uso en el piloto con equipos del centro. | Producción; solo si Colbún autoriza el piloto. | Equipo y contraparte. | Metas de KPI-01 a KPI-05. |
| Aceptación | Confirmar que la solución satisface al cliente. | Revisión de los criterios de aceptación con la contraparte o, en su defecto, con el académico guía. | Semana 16. | Product Owner. | Historias M aceptadas formalmente. |

#### 5.1.3 Criterios, datos y registro

**Tabla 38. Criterios de entrada y salida, datos y registro**

| Elemento | Definición |
|---|---|
| Criterios de entrada | Historia con criterios de aceptación y Definición de Listo; código integrado en main tras revisión; pruebas unitarias aprobadas; ambiente de pruebas desplegado con la versión etiquetada. |
| Criterios de salida | Todos los casos de historias M ejecutados; cero defectos críticos o altos abiertos; metas de RNF y KPI de la versión verificadas; resultados registrados. |
| Criterios de suspensión | Una falla de humo o un defecto bloqueante detiene las pruebas de la versión hasta su corrección. |
| Datos de prueba | Contenido sintético rotulado para desarrollo; contenido de las ocho estaciones para la demostración; lote generado de 1.000 eventos con UUID repetidos y cortes de conexión; usuarios del panel de prueba por cada rol. No se usan datos personales reales. |
| Registro de resultados | Cada caso se registra con fecha, versión, ejecutor, resultado obtenido, estado y evidencia (captura o registro) en Planner, en la columna Pruebas. |
| Gestión de incidencias | Cada defecto se registra como tarea en Planner con referencia al caso que lo detectó, evidencia, severidad, responsable y estado (abierta, en corrección, verificada, cerrada). Severidad: crítica (bloquea un flujo M o pierde datos), alta (afecta un flujo M con alternativa), media (afecta un flujo S o C) y baja (estética). |

#### 5.1.4 Casos de prueba

La Tabla 39 presenta los casos de prueba principales. El resultado obtenido y el estado se registran durante la ejecución; al momento de este informe los casos están diseñados y pendientes de ejecución, porque la construcción comienza en el sprint 1.

**Tabla 39. Casos de prueba**

| ID | Función | Precondición | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|---|
| CP-01 | Iniciar recorrido sin conexión (HU01, HU02) | Aplicación instalada; modo avión. | 1. Abrir la aplicación. 2. Pulsar «Comenzar recorrido». | Sesión creada sin pedir datos personales; ocho estaciones disponibles. | Pendiente |
| CP-02 | Habilitar estación con QR válido (HU04) | Sesión activa; modo avión. | 1. Abrir el lector. 2. Escanear el QR de la estación 1. | Estación abierta en ≤ 2 s; sello registrado. | Pendiente |
| CP-03 | Código inválido (HU04) | Sesión activa. | 1. Ingresar un código inexistente. | Mensaje de error; sin visita registrada. | Pendiente |
| CP-04 | Ingreso manual sin cámara (HU04) | Permiso de cámara denegado. | 1. Abrir el lector. 2. Ingresar el código de la estación 2. | Estación habilitada igual que con QR. | Pendiente |
| CP-05 | Mapa de estaciones (HU03) | Dos estaciones visitadas. | 1. Abrir el mapa. | Dos visitadas y seis pendientes, distinguibles por texto o ícono. | Pendiente |
| CP-06 | Colección de especies (HU06, HU07) | Estación con dos especies visitada. | 1. Abrir la colección. 2. Abrir una ficha. | Dos especies agregadas una sola vez; ficha completa. | Pendiente |
| CP-07 | Primer intento del desafío (HU08, RN05) | Estación con desafío habilitada. | 1. Responder mal. 2. Reintentar y responder bien. | Retroalimentación en ambos; solo el primer intento cuenta para indicadores. | Pendiente |
| CP-08 | Insignia sin conexión (HU10) | Regla: tres estaciones visitadas; modo avión. | 1. Visitar la tercera estación. | Insignia otorgada una vez con notificación. | Pendiente |
| CP-09 | Avance tras cierre forzado (HU11) | Avance en cuatro estaciones. | 1. Forzar el cierre. 2. Reabrir. | 100 % del avance recuperado. | Pendiente |
| CP-10 | Rechazo del envío de datos (HU12) | Primer inicio; con conexión. | 1. Rechazar el envío. 2. Visitar estaciones. | Ningún evento enviado al servidor. | Pendiente |
| CP-11 | Sincronización sin duplicados (HU13) | Envío aceptado; 50 eventos pendientes. | 1. Enviar. 2. Cortar la red antes de la respuesta. 3. Reconectar. | 50 eventos únicos en el servidor; todos confirmados. | Pendiente |
| CP-12 | Borrado de datos (HU14) | Sesión sincronizada. | 1. Solicitar el borrado. | Datos locales eliminados; sesión eliminada en el servidor. | Pendiente |
| CP-13 | Bloqueo por intentos fallidos (HU15) | Usuario del panel existente. | 1. Ingresar cinco contraseñas incorrectas. | Acceso bloqueado temporalmente; intentos auditados. | Pendiente |
| CP-14 | Publicación con rol editor (HU17) | Usuario con rol editor; borrador completo. | 1. Intentar publicar. | Acción rechazada y registrada. | Pendiente |
| CP-15 | Publicación válida (HU17) | Usuario con rol publicador. | 1. Publicar el borrador. | Versión inmutable con huella; auditoría registrada. | Pendiente |
| CP-16 | Exportación de indicadores (HU18) | Datos de 10 sesiones. | 1. Consultar el periodo. 2. Exportar CSV. | Agregados sin grupos menores de cinco; exportación auditada. | Pendiente |
| CP-17 | Carga de la API (RNF03) | Ambiente de pruebas. | 1. Ejecutar Locust con 50 usuarios durante 10 minutos. | Percentil 95 ≤ 2 s; errores < 1 %. | Pendiente |
| CP-18 | Lote con reintentos (RNF04) | Lote de 1.000 eventos con UUID repetidos. | 1. Enviar con cortes y reintentos. 2. Conciliar conteos. | Cero duplicados lógicos. | Pendiente |
| CP-19 | PIN de reinicio incorrecto (CU-12) | Equipo del centro con PIN configurado. | 1. Abrir «Reiniciar dispositivo». 2. Ingresar cinco PIN incorrectos. | Reinicio rechazado y bloqueado por 5 minutos; avance intacto. | Pendiente |
| CP-20 | Reinicio con PIN válido (CU-12, HU20) | Equipo del centro con avance en tres estaciones. | 1. Ingresar el PIN correcto. 2. Confirmar. | Sesión, avance y cola eliminados; contenido instalado intacto. | Pendiente |
| CP-21 | QR leído en la aplicación sin conexión | Modo avión; QR con URL de la estación 4. | 1. Escanear el QR desde el lector de la aplicación. | La aplicación extrae el código de la URL y habilita la estación sin abrir la dirección. | Pendiente |
| CP-22 | QR escaneado sin la aplicación | Teléfono sin la aplicación, con conexión. | 1. Escanear el QR con la cámara del sistema. | Se abre la página informativa por HTTPS. | Pendiente |

### 5.2 Normas y Estándares

Se seleccionaron solo las normas y estándares con una aplicación concreta en el proyecto (Tabla 40). No se busca certificar la solución, sino usar referencias reconocidas para definir y verificar su calidad.

**Tabla 40. Normas y estándares incorporados**

| Norma o estándar | Ámbito | Aplicación en el proyecto | Justificación |
|---|---|---|---|
| ISO/IEC 25010:2023 (International Organization for Standardization [ISO], 2023) | Calidad del producto de software. | Los RNF01 a RNF12 se clasifican según sus características: adecuación funcional, eficiencia de desempeño, compatibilidad, usabilidad (interacción), fiabilidad, seguridad y mantenibilidad. | Da un vocabulario común para que cada requisito de calidad sea medible y verificable. |
| ISO/IEC/IEEE 29119-3 (ISO et al., 2021) | Documentación de pruebas. | Estructura del plan de pruebas, casos y registro de incidencias (sección 5.1). | Ordena las pruebas y su evidencia de forma reconocible para el evaluador y para Colbún. |
| OWASP MASVS | Seguridad de aplicaciones móviles. | Controles de almacenamiento, red, privacidad y código de la aplicación (OWASP Foundation, s. f.-a). | La aplicación almacena datos locales y se comunica con un servidor de una empresa de servicio esencial. |
| OWASP ASVS 5.0 | Seguridad de aplicaciones web y API. | Controles de autenticación, sesiones, control de acceso y validación de entradas en la API y el panel (OWASP Foundation, s. f.-b). | El panel y la API exponen funciones administrativas que deben protegerse. |
| WCAG 2.2 (World Wide Web Consortium [W3C], 2024) | Accesibilidad. | Contraste 4,5:1, texto al 200 %, objetivos táctiles y etiquetas para lectores de pantalla (RNF06). | Público diverso, incluidos adultos mayores y personas con baja visión (HU19). |
| ISO/IEC 18004:2024 (ISO e IEC, 2024) | Simbología del código QR. | Generación e impresión de los códigos de cada estación, que contienen una URL HTTPS con el código de la estación. | Asegura que cualquier cámara pueda leer los códigos, con o sin la aplicación. |
| BPMN 2.0 (Object Management Group [OMG], 2011) | Modelado de procesos. | Diagramas de los procesos P1 a P3 (sección 3.1). | Notación estándar exigida por la asignatura. |
| UML 2.5.1 (OMG, 2017) | Modelado de software. | Diagramas de casos de uso y de componentes (secciones 3.2 y 3.3). | Notación estándar exigida por la asignatura. |
| OpenAPI 3.1 (OpenAPI Initiative, 2021) | Contrato de la API. | Documentación generada por FastAPI para todos los endpoints. | Define un contrato verificable entre la aplicación y el servidor. |
| RFC 9562, UUID (Davis et al., 2024) | Identificadores únicos. | UUID versión 4 para sesiones y eventos generados en el dispositivo. | Permite crear identificadores sin conexión y sin colisiones prácticas, base de la idempotencia. |
| RFC 8446, TLS 1.3 (Rescorla, 2018); RFC 9110, HTTP (Fielding et al., 2022) | Comunicaciones. | HTTPS con TLS 1.2 o superior; uso correcto de métodos y códigos de estado HTTP. | Protege los datos en tránsito (RNF08) y da semántica estándar a los reintentos. |
| RFC 8259, JSON (Bray, 2017); ISO 8601-1 (ISO, 2019) | Formato de datos. | Cargas JSON en UTF-8 y fechas con zona horaria. | Interoperabilidad entre la aplicación, la API y la exportación. |
| Ley 19.628 y Ley 21.719 (Biblioteca del Congreso Nacional [BCN], 1999, 2024) | Protección de datos personales en Chile. | Minimización de datos, consentimiento informado y revocable, y borrado a solicitud (RN09, HU12, HU14). | La Ley 21.719 rige desde el 1 de diciembre de 2026, con un proyecto de aplazamiento en trámite (Guerrero Olivos, 2026); el diseño cumple ambos escenarios. |
| Ley 21.663 (Ley N.º 21.663, 2024) | Ciberseguridad. | Aislamiento de las redes de operación, control de acceso, auditoría y respaldos. | Colbún presta un servicio esencial, por lo que cualquier sistema en sus instalaciones debe considerar seguridad desde el diseño. |
| Guía Scrum (Schwaber y Sutherland, 2020) | Gestión del desarrollo. | Roles, eventos y artefactos (Informe 1, sección 6.1). | Metodología seleccionada en la sección 2.1.9. |
| Semantic Versioning 2.0.0 (Preston-Werner, s. f.) | Versionado. | Números de versión de la aplicación, la API y el contenido (sección 6.3). | Indica si un cambio es compatible o rompe el contrato. |
| APA 7.ª edición | Documentación académica. | Citas y referencias del informe. | Exigida por INACAP. |

## Plan de Implementación

### 6.1 Gestión de Disponibilidad

El objetivo de disponibilidad es que el visitante pueda completar el recorrido siempre que tenga la aplicación instalada (SLA-01) y que el servicio central esté disponible el 99 % del horario de atención (SLA-02). La estrategia principal es arquitectónica: como la experiencia del visitante no depende del servidor, una falla del servidor solo retrasa la sincronización y la actualización de contenido.

**Tabla 41. Medidas de disponibilidad**

| Ámbito | Medida | Objetivo que apoya |
|---|---|---|
| Infraestructura | Contenedores con política de reinicio automático y verificación de salud de Docker; volumen persistente para PostgreSQL. | Recuperación automática ante caídas de procesos. |
| Procesos | Mantenimiento fuera del horario de atención, avisado con 48 horas; despliegue con procedimiento documentado y reversión (sección 3.6). | Evitar indisponibilidad planificada en horario de atención. |
| Herramientas | Endpoint de salud que verifica la conexión con la base de datos, consultado cada 5 minutos; registros de la API con rotación de 7 días. | Detectar fallas y medir KPI-10. |
| Capacidad | Prueba de carga y de estrés antes de cada versión (CP-17); límite de peticiones por sesión. | Mantener los tiempos de respuesta con la carga esperada. |
| Funciones de TI | Responsable técnico del equipo durante el proyecto; TI de Colbún en un piloto, con acceso al panel y a los respaldos. | Atención de incidentes en los plazos de la Tabla 36. |
| Cliente | Contenido empaquetado en la aplicación; código manual impreso en cada estación. | Disponibilidad del recorrido sin red ni cámara. |

La disponibilidad se calcula como (minutos del horario de atención − minutos de indisponibilidad) / minutos del horario de atención × 100. Se informa mensualmente en el piloto y durante la semana de pruebas en el proyecto.

### 6.2 Gestión de Continuidad

La gestión de continuidad combina procedimientos proactivos, que evitan o reducen el impacto de una interrupción grave, y procedimientos reactivos, que restablecen el servicio lo antes posible.

**Tabla 42. Procedimientos proactivos**

| Procedimiento | Descripción | Frecuencia |
|---|---|---|
| Respaldo de la base de datos | Copia completa con pg_dump, comprimida, con retención de 7 copias diarias y 4 semanales; copia semanal en un medio externo al servidor. | Diaria. |
| Prueba de restauración | Restaurar el último respaldo en un ambiente aislado y verificar conteos de tablas. | Mensual. |
| Configuración reproducible | Archivo de Docker Compose, migraciones y plantilla de variables versionados en Git; secretos fuera del repositorio. | En cada cambio. |
| Versiones etiquetadas | Cada versión desplegada tiene una etiqueta en Git y un registro de cambios. | En cada versión. |
| Contingencia en el recorrido | Código manual impreso en cada estación; códigos QR de repuesto; visita presencial con el guía. | Permanente. |
| Actualización de dependencias | Auditoría de dependencias y corrección de vulnerabilidades críticas o altas. | Quincenal. |

**Tabla 43. Procedimientos reactivos**

| Escenario | Respuesta | Tiempo objetivo |
|---|---|---|
| Caída de la API o del proxy | Verificar el reinicio automático; si persiste, revisar registros, reiniciar los contenedores y, si la causa es una versión nueva, revertir a la anterior. | ≤ 4 h (RTO). |
| Corrupción o pérdida de la base de datos | Detener la API, restaurar el último respaldo válido, aplicar migraciones y verificar; los dispositivos reenvían los eventos pendientes, que no se duplican por su UUID. | ≤ 4 h; pérdida ≤ 24 h (RPO). |
| Falla del servidor físico | Desplegar los mismos contenedores en otro equipo (notebook o nube) con el último respaldo. | ≤ 1 día hábil. |
| Contenido publicado con un error | Publicar una versión corregida; las sesiones nuevas la usan y las activas conservan la suya (RN01). | ≤ 1 día hábil. |
| Falla de la aplicación en dispositivos | Suspender el uso digital y continuar con la visita presencial; corregir y distribuir una nueva versión. | Suspensión inmediata; corrección según severidad. |
| Incompatibilidad de Expo Go con el SDK 58 | Usar un development build compilado con EAS Build en el teléfono Android y, si es necesario, la contingencia PWA. | ≤ 2 días hábiles. |
| Falla del notebook en la demostración | Levantar el servicio en el computador de otro integrante con el mismo repositorio y un respaldo; la aplicación funciona sin servidor. | ≤ 30 min. |

### 6.3 Plan de Mantención

#### 6.3.1 Gestión de configuración

Se controlan como elementos de configuración todos los componentes necesarios para reconstruir la solución. Cada elemento tiene un responsable y una forma de identificar su versión.

**Tabla 44. Elementos de configuración**

| Elemento | Identificación y versión | Ubicación | Responsable |
|---|---|---|---|
| Código de la aplicación móvil | Versión semántica (p. ej., 1.2.0) y etiqueta de Git. | Repositorio GitHub, carpeta de la aplicación. | Juan. |
| Código de la API y el panel | Versión semántica y etiqueta de Git. | Repositorio GitHub, carpeta del servidor. | Daniel. |
| Esquema de base de datos | Migraciones de Alembic numeradas. | Repositorio GitHub. | Daniel. |
| Contrato OpenAPI | Versión mayor en la ruta (/api/v1). | Generado por la API y guardado en el repositorio. | Daniel. |
| Paquete de contenido | Número de versión del recorrido y huella SHA-256. | Base de datos y aplicación. | Gerald. |
| Configuración de despliegue | Archivo de Docker Compose y plantilla de variables, versionados. | Repositorio GitHub; secretos solo en el servidor. | Daniel. |
| Dependencias | Archivos de bloqueo de npm y de Python. | Repositorio GitHub. | Autor del cambio. |
| Documentación | Versión y fecha. | Repositorio y entregas en AAI. | Gerald. |

#### 6.3.2 Gestión de cambios

Todo cambio a un entregable se solicita como una tarea en Planner, con el motivo, el elemento afectado y la prioridad. El Product Owner evalúa su impacto en alcance, plazo, riesgos y contrato de la API. La aprobación depende del tipo de cambio:

- Cambio de código o de esquema: aprobado por el Product Owner e integrado mediante pull request revisado por otro integrante, con las pruebas automatizadas aprobadas.
- Cambio de contenido: elaborado por un editor y aprobado por el publicador del centro (proceso P2).
- Cambio de infraestructura o de seguridad en el centro: aprobado por TI de Colbún.
- Cambio de alcance o de cronograma: acordado con el académico guía antes de comprometerse.
- Cambio de emergencia: puede aplicarse primero para restablecer el servicio, pero se registra y se revisa dentro de un día hábil.
Cada cambio aprobado actualiza el número de versión según Semantic Versioning: el número mayor cambia si rompe el contrato, el menor si agrega funciones compatibles y el de parche si solo corrige errores.

#### 6.3.3 Gestión de incidentes

Un incidente es cualquier interrupción o degradación de los servicios definidos en la sección 4.2. Su gestión sigue cinco pasos: (1) registro en Planner con hora, servicio, descripción y evidencia; (2) clasificación por severidad; (3) diagnóstico, con revisión de registros y del endpoint de salud; (4) resolución o solución temporal, como revertir una versión o suspender el uso digital; y (5) cierre, con la causa, la solución y las medidas preventivas. Los incidentes críticos generan un análisis posterior en la siguiente retrospectiva.

**Tabla 45. Severidad y tiempos de atención de incidentes**

| Severidad | Criterio | Acuse | Resolución o solución temporal |
|---|---|---|---|
| Crítica | Pérdida de datos o un flujo M del visitante no funciona. | ≤ 30 min en horario de atención. | ≤ 1 día hábil o suspensión del uso digital. |
| Alta | Servicio central no disponible o flujo M afectado con alternativa. | ≤ 30 min en horario de atención. | ≤ 4 h (RTO). |
| Media | Falla en una función S o C, o en el panel. | ≤ 1 día hábil. | Siguiente versión planificada. |
| Baja | Defecto estético o de texto. | ≤ 2 días hábiles. | Según prioridad en el backlog. |

Además del correctivo, se prevén tres tipos de mantenimiento: adaptativo, por las nuevas versiones del SDK de Expo y de los sistemas operativos móviles; preventivo, con la auditoría de dependencias y la prueba de restauración; y perfectivo, con mejoras de contenido a partir de los indicadores de uso por estación.

## Ajustes del Cronograma

### 7.1 Revisión de Carta Gantt o desarrollo de fases

Esta sección revisa el cronograma del Informe 1 de acuerdo con la Guía 2.1: estructura de desglose del trabajo (EDT), diccionario de la EDT, cronograma, hitos, planificación en Microsoft Planner, matriz RACI y registro de riesgos.

#### 7.1.1 Ajustes respecto del Informe 1

**Tabla 46. Ajustes al cronograma**

| Elemento | Plan del Informe 1 | Ajuste | Motivo |
|---|---|---|---|
| Entorno de desarrollo y prototipo de navegación | Semanas 6 a 9. | Primeros días del sprint 1 (semana 10), como tarea bloqueante de todo el sprint. | El diseño técnico de la Unidad 2 ocupó las semanas 6 a 9. |
| Alcance del sprint 1 | HU01 a HU05, HU09 y HU11. | Se mantiene; el mapa (HU03) puede implementarse primero como lista de estaciones con estado y luego como plano ilustrado. | Asegurar el recorrido sin conexión para la demostración de la semana 12. |
| Herramienta de seguimiento | Jira. | Microsoft Planner desde la Unidad 2. | Exigido por la Guía 2.1. |
| Pruebas de carga y seguridad | Sprint 3. | Se mantienen, y las pruebas unitarias e integración continua comienzan en el sprint 1. | Detectar fallas temprano (prácticas técnicas de la sección 2.1.9). |
| Producción de contenido | En paralelo, sin fecha. | Contenido de las ocho estaciones listo al final del sprint 1, con contenido sintético rotulado mientras tanto. | La demostración requiere contenido real elaborado por el equipo. |

#### 7.1.2 Estructura de desglose del trabajo

La EDT tiene tres niveles y un código único por elemento. Los elementos del tercer nivel son paquetes de trabajo que se pueden asignar, estimar y comprobar.

**Tabla 47. Estructura de desglose del trabajo**

| Nivel 1 | Nivel 2 | Nivel 3 (paquetes de trabajo) |
|---|---|---|
| 1. Pasaporte Digital Visitante Angostura | 1.1 Gestión del proyecto | 1.1.1 Planificación, EDT y Planner · 1.1.2 Eventos Scrum · 1.1.3 Seguimiento de riesgos · 1.1.4 Entregas académicas |
|  | 1.2 Análisis y diseño | 1.2.1 Levantamiento y validación · 1.2.2 Procesos BPMN · 1.2.3 Casos de uso y componentes · 1.2.4 Modelo de datos · 1.2.5 Topología, infraestructura y arquitectura · 1.2.6 Diseño de interfaz |
|  | 1.3 Desarrollo | 1.3.1 Entorno y prototipo técnico · 1.3.2 Recorrido y estaciones · 1.3.3 Colección y desafíos · 1.3.4 Pasaporte e insignias · 1.3.5 Persistencia local y cola · 1.3.6 API y base de datos · 1.3.7 Sincronización · 1.3.8 Panel e indicadores · 1.3.9 Contenido de las estaciones |
|  | 1.4 Pruebas | 1.4.1 Unitarias e integración continua · 1.4.2 Integración · 1.4.3 Funcionales y compatibilidad · 1.4.4 Carga, estrés y seguridad · 1.4.5 Usabilidad y accesibilidad · 1.4.6 Aceptación |
|  | 1.5 Implementación | 1.5.1 Despliegue de demostración · 1.5.2 Manuales de instalación y respaldo · 1.5.3 Plan de implementación en el centro · 1.5.4 Presentación final |

**Tabla 48. Diccionario de los paquetes de trabajo principales**

| Código | Paquete | Descripción | Responsable | Resultado esperado |
|---|---|---|---|---|
| 1.3.1 | Entorno y prototipo técnico | Proyecto Expo con TypeScript, API mínima en Docker y un evento enviado de punta a punta. | Juan | Aplicación abierta en Android y iPad con Expo Go y un evento recibido por la API. |
| 1.3.2 | Recorrido y estaciones | Inicio, mapa, lector QR, ingreso manual y contenido de estación. | Juan | HU01 a HU05 aprobadas sin conexión. |
| 1.3.4 | Pasaporte e insignias | Sellos, porcentaje de avance y reglas de insignias. | Juan | HU09 y HU10 aprobadas; pruebas unitarias del motor. |
| 1.3.5 | Persistencia local y cola | Esquema SQLite, transacciones y cola de eventos. | Juan | HU11 aprobada; CP-09 sin pérdida. |
| 1.3.6 | API y base de datos | Esquema PostgreSQL con migraciones y endpoints de contenido y sesiones. | Daniel | Contrato OpenAPI publicado; pruebas de integración aprobadas. |
| 1.3.7 | Sincronización | Envío por lotes, reintentos e inserción idempotente. | Daniel | HU13 aprobada; CP-11 y CP-18 sin duplicados. |
| 1.3.8 | Panel e indicadores | SQLAdmin con roles, publicación, auditoría y exportación CSV. | Gerald | HU15 a HU18 aprobadas. |
| 1.3.9 | Contenido de las estaciones | Textos, fichas de especies, desafíos e imágenes con licencia. | Gerald | Ocho estaciones completas con fuentes citadas. |
| 1.4.5 | Usabilidad y accesibilidad | Pruebas con ocho adultos y revisión WCAG. | Gerald | SUS ≥ 70 y ≥ 80 % de tareas sin ayuda. |

#### 7.1.3 Cronograma

**Figura 10. Carta Gantt del proyecto.**
Nota. Elaboración propia a partir de la Tabla 49 y de Microsoft Planner.

**Tabla 49. Cronograma de actividades**

| Código | Actividad | Inicio | Término | Duración | Dependencia | Responsable |
|---|---|---|---|---|---|---|
| 1.1.1 | Planificación, EDT y Planner | S6 | S7 | 2 sem. | Informe 1 | Daniel |
| 1.2.2–1.2.5 | Diseño técnico (BPMN, UML, datos, infraestructura) | S6 | S9 | 4 sem. | 1.1.1 | Equipo |
| 1.3.1 | Entorno y prototipo técnico | S10 | S10 | 3 días | 1.2.5 | Juan |
| 1.3.2, 1.3.4, 1.3.5 | Sprint 1: recorrer el centro sin conexión | S10 | S11 | 2 sem. | 1.3.1 | Juan |
| 1.3.9 | Contenido de las ocho estaciones | S10 | S11 | 2 sem. | 1.2.1 | Gerald |
| 1.5.1 | Demostración formativa (EF2) | S12 | S12 | 1 día | Sprint 1 | Equipo |
| 1.3.3, 1.3.6, 1.3.7 | Sprint 2: descubrir y sincronizar | S12 | S13 | 2 sem. | Sprint 1 | Daniel |
| 1.3.8 | Sprint 3: administrar y medir | S14 | S15 | 2 sem. | Sprint 2 | Gerald |
| 1.4.4 | Pruebas de carga, estrés y seguridad | S14 | S15 | 2 sem. | 1.3.7 | Daniel |
| 1.4.5 | Pruebas de usabilidad y accesibilidad | S14 | S15 | 2 sem. | Sprint 2 | Gerald |
| 1.1.4 | Informe de la Unidad 2 (ES2) | S6 | S14 | 9 sem. | 1.2.2–1.2.5 | Equipo |
| 1.5.2–1.5.4 | Cierre: manuales, plan de implementación y presentación | S16 | S16 | 1 sem. | Sprint 3 | Equipo |

**Tabla 50. Hitos del proyecto**

| Hito | Descripción | Semana objetivo | Evidencia |
|---|---|---|---|
| H1 | Planificación aprobada | S7 | EDT y tablero de Planner. |
| H2 | Diseño técnico terminado | S9 | Diagramas de la sección III y este informe. |
| H3 | Primer prototipo funcional | S12 | Demostración formativa del recorrido sin conexión en Android e iPad. |
| H4 | Inicio de pruebas de sistema | S14 | Plan de pruebas y casos en ejecución. |
| H5 | Versión final candidata | S15 | Versión etiquetada y desplegada en el notebook; casos M aprobados. |

#### 7.1.4 Planificación en Microsoft Planner

El plan de Planner usa los buckets Planificación, Diseño, Desarrollo, Pruebas e Implementación, coherentes con las ramas de la EDT. Cada tarea se nombra con el formato [Código EDT] Nombre de la tarea, por ejemplo [1.3.7] Inserción idempotente de eventos, y registra responsable, fechas de inicio y término, prioridad, descripción con criterio de término, lista de comprobación cuando tiene subtareas y enlace a la evidencia (pull request, captura o documento). Las incidencias de prueba se registran como tareas del bucket Pruebas con la etiqueta Incidencia y la referencia al caso de prueba. El estado se actualiza al menos una vez por semana, en la coordinación del equipo.

#### 7.1.5 Matriz RACI

**Tabla 51. Matriz RACI**

| Actividad | Juan | Daniel | Gerald | Centro | TI | Docente |
|---|---|---|---|---|---|---|
| Planificación y Planner | R | A/R | R | I | I | C |
| Diseño técnico | R | A/R | R | C | C | C |
| Aplicación móvil | A/R | C | R | I | I | I |
| API, base de datos y sincronización | R | A/R | C | I | C | I |
| Panel e indicadores | C | R | A/R | C | I | I |
| Contenido de las estaciones | R | I | R | A | I | C |
| Pruebas y evidencias | R | R | A/R | C | I | I |
| Despliegue de demostración | R | A/R | C | I | I | I |
| Autorización del entorno en el centro | I | R | C | C | A | I |
| Entregas académicas | R | R | R | I | I | A |

R: ejecuta; A: aprueba o responde por el resultado; C: consultado; I: informado. Cada actividad tiene una única A.

#### 7.1.6 Registro de riesgos actualizado

**Tabla 52. Registro de riesgos**

| Riesgo | Prob. | Impacto | Respuesta | Responsable |
|---|---|---|---|---|
| Atraso del sprint 1 por inexperiencia con el stack | Alta | Alta | Prototipo técnico en los primeros días; programación en pareja; mapa primero como lista. | Juan |
| Sobrecarga del equipo o alcance excesivo | Alta | Alta | Revisión de capacidad en cada planificación; retirar historias S y C antes que las M. | Product Owner |
| Pérdida o duplicación de eventos | Media | Alta | Transacciones locales, UUID por evento, ON CONFLICT y CP-11 y CP-18. | Daniel |
| Contenido no disponible a tiempo para la demostración | Media | Alta | Plantilla por estación y contenido sintético rotulado mientras tanto. | Gerald |
| Cambio de SDK o retiro de Expo Go en la App Store | Baja | Alta | Proyecto fijado en el SDK 58; development build y contingencia PWA. | Juan |
| Sin autorización para usar el servidor del centro | Media | Media | Demostración en notebook; escenario en la nube documentado. | Daniel |
| Uso de imágenes o textos sin autorización | Media | Media | Solo material propio o con licencia abierta y atribución. | Gerald |
| Falla del notebook en una evaluación | Baja | Alta | Repositorio y respaldo listos para levantar el servicio en otro equipo (Tabla 43). | Daniel |

## Conclusiones

El análisis comparativo de la sección II permitió justificar cada decisión tecnológica con criterios ponderados, una escala anclada a evidencia y un análisis de sensibilidad. La decisión determinante fue la plataforma móvil: React Native con Expo es la única alternativa que permite desarrollar y probar en Android e iOS desde Windows sin hardware ni pagos adicionales. Las demás decisiones (FastAPI, PostgreSQL, expo-sqlite, SQLAdmin y Scrum) responden a las reglas de negocio y a las restricciones reales del equipo. El análisis de sensibilidad mostró que la elección del panel depende de priorizar el tiempo de implementación, lo que se declara de forma explícita para una eventual reevaluación.

El diseño de la arquitectura mantiene una idea central: la experiencia del visitante ocurre completa en el dispositivo, y el servidor solo distribuye contenido aprobado y recibe datos anónimos cuando hay conexión. Esta decisión simplifica los niveles de servicio y la continuidad, porque una falla del servidor no interrumpe la visita. Las reglas de negocio de unicidad e idempotencia se implementan en el esquema de la base de datos, y no solo en el código, lo que las hace verificables con casos de prueba concretos.

El principal desafío sigue siendo de ejecución. La construcción comienza en el sprint 1 y la demostración formativa exige el recorrido sin conexión funcionando en dos plataformas. Por eso, el cronograma ajustado sitúa el entorno de desarrollo como primera tarea bloqueante y protege el núcleo de historias M. Quedan pendientes con la contraparte la validación de contenidos, el horario de atención, las características del servidor local y la autorización de TI (Anexo D). Como profundización futura se propone reevaluar el panel con más tiempo disponible, incorporar soporte multilenguaje, publicar la aplicación en las tiendas con enlaces universales (universal links y app links) para que el QR abra la aplicación directamente, y realizar el piloto con visitantes reales, que permitiría recalibrar las metas de los indicadores con datos del centro.

## Referencias bibliográficas

Anderson, D. J. (2010). Kanban: Successful evolutionary change for your technology business. Blue Hole Press.

Apple Inc. (s. f.). Membership details. Apple Developer. Recuperado el 28 de octubre de 2026, de https://developer.apple.com/programs/whats-included/

Beck, K. y Andres, C. (2004). Extreme programming explained: Embrace change (2.ª ed.). Addison-Wesley.

Biblioteca del Congreso Nacional de Chile. (1999). Ley 19.628 sobre protección de la vida privada. https://www.bcn.cl/leychile/navegar?idNorma=141599

Biblioteca del Congreso Nacional de Chile. (2024). Ley 21.719 que regula la protección y el tratamiento de los datos personales y crea la Agencia de Protección de Datos Personales. https://www.bcn.cl/leychile/navegar?idNorma=1209272

Bray, T. (Ed.). (2017). The JavaScript Object Notation (JSON) data interchange format (RFC 8259). Internet Engineering Task Force. https://www.rfc-editor.org/rfc/rfc8259

Brooke, J. (1996). SUS: A “quick and dirty” usability scale. En P. W. Jordan, B. Thomas, B. A. Weerdmeester e I. L. McClelland (Eds.), Usability evaluation in industry (pp. 189–194). Taylor & Francis.

Davis, K., Peabody, B. y Leach, P. (2024). Universally unique identifiers (UUIDs) (RFC 9562). Internet Engineering Task Force. https://www.rfc-editor.org/rfc/rfc9562

Docker Inc. (s. f.). Docker Desktop license agreement. Docker Documentation. Recuperado el 29 de octubre de 2026, de https://docs.docker.com/subscription/desktop-license/

Emol. (2026, 25 de octubre). [Nota sobre el dólar observado vigente el 26 de octubre de 2026]. https://www.emol.com/noticias/Economia/2026/10/24/1215091/dolar-1000-peso-tipo-cambio.html

Expo. (2026, 15 de octubre). Expo SDK 58. https://expo.dev/changelog/sdk-58

Expo. (s. f.-a). Camera. Expo Documentation. Recuperado el 28 de octubre de 2026, de https://docs.expo.dev/versions/latest/sdk/camera/

Expo. (s. f.-b). SQLite. Expo Documentation. Recuperado el 28 de octubre de 2026, de https://docs.expo.dev/versions/latest/sdk/sqlite/

Expo. (s. f.-c). Pricing. Recuperado el 29 de octubre de 2026, de https://expo.dev/pricing

FastAPI. (s. f.). Features. Recuperado el 25 de septiembre de 2026, de https://fastapi.tiangolo.com/features/

Fielding, R., Nottingham, M. y Reschke, J. (Eds.). (2022). HTTP semantics (RFC 9110). Internet Engineering Task Force. https://www.rfc-editor.org/rfc/rfc9110

Flutter. (s. f.). Set up iOS development. Recuperado el 28 de octubre de 2026, de https://docs.flutter.dev/platform-integration/ios/setup

Guerrero Olivos. (2026, septiembre). [Documento informativo sobre el proyecto de ley que busca aplazar la entrada en vigencia de la Ley 21.719]. https://guerrero.cl/wp-content/uploads/2026/09/DOC_-PL-busca-aplazar-LPD.pdf

International Organization for Standardization. (2019). Date and time — Representations for information interchange — Part 1: Basic rules (ISO 8601-1:2019).

International Organization for Standardization. (2023). Systems and software engineering — Systems and software Quality Requirements and Evaluation (SQuaRE) — Product quality model (ISO/IEC 25010:2023). https://www.iso.org/standard/78176.html

International Organization for Standardization e International Electrotechnical Commission. (2024). Information technology — Automatic identification and data capture techniques — QR code bar code symbology specification (ISO/IEC 18004:2024). https://www.iso.org/standard/83389.html

International Organization for Standardization, International Electrotechnical Commission e Institute of Electrical and Electronics Engineers. (2021). Software and systems engineering — Software testing — Part 3: Test documentation (ISO/IEC/IEEE 29119-3:2021).

Kleppmann, M., Wiggins, A., van Hardenberg, P. y McGranaghan, M. (2019). Local-first software: You own your data, in spite of the cloud. En Proceedings of the 2019 ACM SIGPLAN International Symposium on New Ideas, New Paradigms, and Reflections on Programming and Software (Onward! ’19). ACM. https://doi.org/10.1145/3359591.3359737

Ley N.º 21.663. (2024, 8 de abril). Ley marco de ciberseguridad. Diario Oficial de la República de Chile. https://www.diariooficial.interior.gob.cl/publicaciones/2024/04/08/43820/01/2475674.pdf

Object Management Group. (2011). Business Process Model and Notation (BPMN), version 2.0. https://www.omg.org/spec/BPMN/2.0/

Object Management Group. (2017). OMG Unified Modeling Language (OMG UML), version 2.5.1. https://www.omg.org/spec/UML/2.5.1/

OpenAPI Initiative. (2021). OpenAPI Specification v3.1.0. https://spec.openapis.org/oas/v3.1.0

Oracle. (s. f.). MySQL 8.4 reference manual: INSERT statement. Recuperado el 28 de octubre de 2026, de https://dev.mysql.com/doc/refman/8.4/en/insert.html

OWASP Foundation. (s. f.-a). OWASP Mobile Application Security Verification Standard (MASVS). Recuperado el 25 de septiembre de 2026, de https://mas.owasp.org/MASVS/

OWASP Foundation. (s. f.-b). OWASP Application Security Verification Standard (ASVS). Recuperado el 29 de octubre de 2026, de https://owasp.org/www-project-application-security-verification-standard/

PostgreSQL Global Development Group. (2026, 15 de octubre). PostgreSQL 19 RC 1 released. https://www.postgresql.org/about/news/postgresql-19-rc-1-released-3409/

PostgreSQL Global Development Group. (s. f.-a). Partial indexes. PostgreSQL Documentation. Recuperado el 28 de octubre de 2026, de https://www.postgresql.org/docs/current/indexes-partial.html

PostgreSQL Global Development Group. (s. f.-b). INSERT. PostgreSQL Documentation. Recuperado el 28 de octubre de 2026, de https://www.postgresql.org/docs/current/sql-insert.html

PostgreSQL Global Development Group. (s. f.-c). UUID type. PostgreSQL Documentation. Recuperado el 28 de octubre de 2026, de https://www.postgresql.org/docs/current/datatype-uuid.html

Preston-Werner, T. (s. f.). Semantic Versioning 2.0.0. Recuperado el 29 de octubre de 2026, de https://semver.org/

Rescorla, E. (2018). The Transport Layer Security (TLS) protocol version 1.3 (RFC 8446). Internet Engineering Task Force. https://www.rfc-editor.org/rfc/rfc8446

Schwaber, K. y Sutherland, J. (2020). The Scrum Guide: The definitive guide to Scrum: The rules of the game. https://scrumguides.org/scrum-guide.html

SQLAdmin. (s. f.). SQLAdmin: SQLAlchemy admin for FastAPI and Starlette. PyPI. Recuperado el 28 de octubre de 2026, de https://pypi.org/project/sqladmin/

Stack Overflow. (2025). 2025 Developer Survey: Technology. https://survey.stackoverflow.co/2025/technology/

Triantaphyllou, E. (2000). Multi-criteria decision making methods: A comparative study. Springer. https://doi.org/10.1007/978-1-4757-3157-6

Wilander, J. (2020, 24 de marzo). Full third-party cookie blocking and more. WebKit. https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/

World Wide Web Consortium. (2024, 12 de diciembre). Web Content Accessibility Guidelines (WCAG) 2.2. https://www.w3.org/TR/WCAG22/

## Anexos

### Anexo A. Diccionario de datos de la base de datos central

Tipos de PostgreSQL 18. PK: clave primaria; FK: clave foránea; UQ: restricción única; NN: no nulo. Todas las fechas usan timestamptz.

**Tabla A1. Diccionario de datos**

| Tabla | Campo | Tipo | Clave o restricción | Descripción o regla |
|---|---|---|---|---|
| version_recorrido | id_version | integer (identity) | PK | Identificador de la versión. |
| version_recorrido | numero | integer | UQ, NN | Número correlativo visible de la versión. |
| version_recorrido | estado | varchar(10) | NN, CHECK | borrador, publicada o retirada; solo una publicada a la vez (índice único parcial). |
| version_recorrido | huella_sha256 | char(64) |  | Huella del paquete; se calcula al publicar. |
| version_recorrido | id_creador | integer | FK, NN | Usuario que creó el borrador (usuario_admin). |
| version_recorrido | id_publicador | integer | FK | Usuario que publicó; nulo en borrador. |
| version_recorrido | publicada_en | timestamptz |  | Fecha de publicación. |
| estacion | id_estacion | integer (identity) | PK | Identificador de la estación. |
| estacion | id_version | integer | FK, NN | Versión a la que pertenece. |
| estacion | codigo | varchar(12) | NN; UQ (id_version, codigo) | Código del QR y del ingreso manual (RN02); el QR contiene la URL https://pasaporte.<dominio>/e/{codigo}. |
| estacion | nombre | varchar(80) | NN | Nombre de la estación. |
| estacion | tema | varchar(80) | NN | Tema (agua, flora y fauna, energía, historia, destino). |
| estacion | orden | smallint | NN; UQ (id_version, orden) | Posición en el recorrido (1 a 8). |
| estacion | pos_x, pos_y | numeric(5,2) | NN | Posición en el mapa ilustrado, en porcentaje del ancho y alto. |
| estacion | texto | text | NN | Contenido de la estación. |
| estacion | fuente | varchar(300) | NN | Fuente citada del contenido. |
| especie | id_especie | integer (identity) | PK | Identificador de la especie. |
| especie | id_version | integer | FK, NN | Versión a la que pertenece. |
| especie | nombre_comun | varchar(80) | NN | Nombre común. |
| especie | nombre_cientifico | varchar(120) | NN | Nombre científico. |
| especie | estado_conservacion | varchar(40) |  | Estado de conservación según la fuente. |
| especie | descripcion | text | NN | Descripción breve. |
| especie | lugar_observacion | varchar(200) |  | Dónde observarla en el embalse. |
| especie | imagen_ruta, licencia_imagen | varchar(200) |  | Imagen optimizada (≤ 300 KB) y su licencia. |
| estacion_especie | id_estacion, id_especie | integer | PK compuesta; FK | Asociación N:M entre estación y especie. |
| desafio | id_desafio | integer (identity) | PK | Identificador del desafío. |
| desafio | id_estacion | integer | FK, NN | Estación a la que pertenece. |
| desafio | enunciado | varchar(300) | NN | Pregunta del desafío. |
| desafio | retroalimentacion | text | NN | Explicación mostrada tras responder. |
| opcion | id_opcion | integer (identity) | PK | Identificador de la opción. |
| opcion | id_desafio | integer | FK, NN | Desafío al que pertenece. |
| opcion | texto | varchar(200) | NN | Texto de la opción. |
| opcion | es_correcta | boolean | NN | Una sola opción correcta por desafío (validado al publicar). |
| insignia | id_insignia | integer (identity) | PK | Identificador de la insignia. |
| insignia | id_version | integer | FK, NN | Versión a la que pertenece. |
| insignia | nombre, descripcion | varchar(80), varchar(200) | NN | Nombre y descripción visibles. |
| insignia | tipo_regla | varchar(30) | NN, CHECK | estaciones_visitadas, recorrido_completo, especies_descubiertas o desafios_respondidos (RN07). |
| insignia | umbral | smallint | NN, CHECK > 0 | Cantidad necesaria para obtenerla. |
| sesion_visita | uuid_sesion | uuid | PK | UUID versión 4 generado en el dispositivo; sin datos personales. |
| sesion_visita | id_version | integer | FK, NN | Versión usada por la sesión (RN01). |
| sesion_visita | token_hash | char(64) | UQ, NN | Hash SHA-256 de la credencial de sesión; el token no se almacena. |
| sesion_visita | plataforma | varchar(10) | NN, CHECK | android o ios. |
| sesion_visita | version_aviso | varchar(10) | NN | Versión del aviso de datos aceptado (RN09). |
| sesion_visita | creada_en | timestamptz | NN | Fecha de registro en el servidor. |
| evento_sincronizacion | uuid_evento | uuid | PK | UUID generado en el dispositivo; base de la idempotencia. |
| evento_sincronizacion | uuid_sesion | uuid | FK, NN, ON DELETE CASCADE | Sesión que generó el evento. |
| evento_sincronizacion | tipo | varchar(30) | NN, CHECK | visita_estacion, respuesta_desafio, insignia_obtenida o cierre_sesion. |
| evento_sincronizacion | carga | jsonb | NN | Datos del evento validados con el esquema. |
| evento_sincronizacion | ocurrido_en | timestamptz | NN | Hora del dispositivo. |
| evento_sincronizacion | recibido_en | timestamptz | NN, DEFAULT now() | Hora de recepción. |
| evento_sincronizacion | estado, motivo_rechazo | varchar(10), varchar(200) | NN, CHECK | aceptado o rechazado, con el motivo. |
| visita_estacion | uuid_evento | uuid | PK, FK | Evento que la originó. |
| visita_estacion | uuid_sesion, id_estacion | uuid, integer | FK, NN; UQ (uuid_sesion, id_estacion) | Una visita por estación y sesión. |
| visita_estacion | metodo | varchar(6) | NN, CHECK | qr o manual. |
| respuesta_desafio | uuid_evento | uuid | PK, FK | Evento que la originó. |
| respuesta_desafio | uuid_sesion, id_desafio, id_opcion | uuid, integer, integer | FK, NN | Sesión, desafío y opción elegida. |
| respuesta_desafio | es_correcta | boolean | NN | Recalculado por el servidor a partir de la opción. |
| respuesta_desafio | es_primer_intento | boolean | NN; UQ parcial (uuid_sesion, id_desafio) WHERE es_primer_intento | Solo un primer intento por desafío y sesión (RN05). |
| insignia_obtenida | uuid_evento | uuid | PK, FK | Evento que la originó. |
| insignia_obtenida | uuid_sesion, id_insignia | uuid, integer | FK, NN; UQ (uuid_sesion, id_insignia) | Una vez por sesión. |
| usuario_admin | id_usuario | integer (identity) | PK | Identificador del usuario del panel. |
| usuario_admin | correo | varchar(120) | UQ, NN | Correo institucional de acceso. |
| usuario_admin | hash_contrasena | varchar(200) | NN | Hash Argon2id; la contraseña no se almacena. |
| usuario_admin | rol | varchar(15) | NN, CHECK | administrador, editor, publicador o encargado. |
| usuario_admin | activo | boolean | NN | Permite desactivar sin borrar la auditoría. |
| usuario_admin | intentos_fallidos, bloqueado_hasta | smallint, timestamptz |  | Bloqueo temporal tras cinco intentos fallidos. |
| registro_auditoria | id_registro | bigint (identity) | PK | Identificador del registro. |
| registro_auditoria | id_usuario | integer | FK | Usuario que realizó la acción. |
| registro_auditoria | accion, entidad, id_entidad | varchar | NN | Acción (crear, editar, publicar, exportar, acceder) y objeto afectado. |
| registro_auditoria | ocurrido_en | timestamptz | NN | Fecha y hora; conservación de 90 días. |
| configuracion_centro | id_config | integer (identity) | PK | Identificador de la configuración (un registro por centro). |
| configuracion_centro | pin_reinicio_hash | char(64) | NN | Hash SHA-256 del PIN de reinicio con sal; el PIN no se almacena (CU-12). |
| configuracion_centro | pin_sal | char(32) | NN | Sal aleatoria del hash, renovada en cada cambio de PIN. |
| configuracion_centro | actualizado_por, actualizado_en | integer, timestamptz | FK, NN | Usuario administrador que cambió el PIN y fecha; el cambio se registra en la auditoría. |

### Anexo B. Esquema local en el dispositivo

**Tabla B1. Tablas SQLite de la aplicación**

| Tabla | Campos principales | Propósito |
|---|---|---|
| sesion_local | uuid_sesion (PK), id_version, iniciada_en, consentimiento, version_aviso, token, estado | Sesión anónima activa; el token se guarda solo si hubo consentimiento. |
| visita_local | uuid_evento (PK), id_estacion (UQ por sesión), metodo, ocurrido_en | Sellos del pasaporte. |
| especie_descubierta | id_especie (PK por sesión), descubierta_en | Colección del visitante. |
| respuesta_local | uuid_evento (PK), id_desafio, id_opcion, es_correcta, es_primer_intento | Respuestas y primer intento. |
| insignia_local | uuid_evento (PK), id_insignia (UQ por sesión), obtenida_en | Insignias obtenidas. |
| cola_eventos | uuid_evento (PK), tipo, carga (JSON), estado (pendiente, confirmado, rechazado), intentos, creado_en | Eventos pendientes de sincronización. |
| configuracion_local | pin_reinicio_hash, pin_sal, intentos_fallidos, bloqueado_hasta | Verificación local del PIN de reinicio en los equipos del centro (CU-12). |

Nota. El contenido de la versión se lee del paquete JSON incluido en la aplicación. Cada registro de avance y su evento se guardan en la misma transacción.

### Anexo C. Cambios respecto del Informe 1

**Tabla C1. Cambios de diseño introducidos en la Unidad 2**

| Elemento | Informe 1 | Unidad 2 | Motivo |
|---|---|---|---|
| Análisis comparativo | Cualitativo (Tabla 24 del Informe 1). | Cuantitativo, con escala anclada, pesos verificados por pares y sensibilidad. | Guía 2.2 y criterio 2.1.1.1. |
| Especie e insignia | Sin vínculo con la versión. | Asociadas a una versión. | Mantener inmutable el contenido publicado. |
| Auditoría | Mencionada en RN10. | Tabla registro_auditoria. | Implementar RN10 en el modelo. |
| Reinicio de equipos compartidos (HU20) | Reinicio con confirmación. | Reinicio protegido con PIN del centro (CU-12, configuracion_centro). | Cumplir «de forma segura» sin cuentas de usuario. |
| Contenido del código QR | No especificado. | URL HTTPS con el código de la estación y página informativa. | Servir con o sin la aplicación instalada. |
| Escenarios de uso | Implícitos en las restricciones. | Tabla de escenarios de uso e instalación. | Explicitar teléfono propio y equipos del centro. |
| Proxy inverso | No especificado. | Caddy con TLS. | Cumplir HTTPS (RNF08) también en la demostración. |
| Migraciones | No especificadas. | Alembic. | Reproducir el esquema en cada ambiente. |
| Casos de uso | Historias de usuario. | 17 casos de uso con especificación de los principales. | Guía 2.3. |
| Indicadores | Siete indicadores sin formulación SMART completa. | Doce KPI con formulación SMART. | Guía 2.5 y criterio 2.1.3. |
| Cronograma | Entorno en las semanas 6 a 9. | Entorno al inicio del sprint 1. | Ajuste real del avance. |

### Anexo D. Supuestos y pendientes con la contraparte

- Supuesto: el equipo domina Python, JavaScript y SQL; esta condición sustenta las notas de curva de aprendizaje.
- Supuesto: tarifa interna de CLP 8.000 por hora y valores de uso de equipos, solo para valorizar el esfuerzo.
- Pendiente: horario de atención del centro y periodos de mantenimiento, necesarios para medir la disponibilidad.
- Pendiente: características del servidor local y autorización de TI para alojar contenedores y publicar la API.
- Pendiente: designación de la contraparte que aprobará contenidos, aceptará las pruebas y firmará los SLA.
- Pendiente: tema exacto de cada estación y función de la octava estación.
- Pendiente: fechas calendario de las semanas académicas, para completar el cronograma en Planner.
- Pendiente: si el centro facilitará equipos a los visitantes y quién custodiará el PIN de reinicio.
- Pendiente: dominio en el que TI publicará la página informativa y la API.
