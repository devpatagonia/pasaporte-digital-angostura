# Informe 1 v2 — Pasaporte Digital Visitante Angostura

> Conversión a texto del Informe de la Unidad 1 (formulación, versión corregida). Se conserva la disposición del PDF para que las tablas se lean en columnas; las figuras no se incluyen.

```text
INFORMÁTICA Y
TELECOMUNICACIONES

               FORMULACIÓN DEL PROYECTO DE
                         TÍTULO

            Pasaporte Digital Visitante Angostura

           Asignatura: Proyecto de Título – TIHI84

           Sección: 2026/P TIHI84/D-IEI-N8-P1-C2/D Los Ángeles IEI

           Académico guía: Jonathan Edward Garrido Rebolledo

           Integrantes del equipo: Juan Jara, Daniel Beltran, Gerald Salazar

                                      Versión 2.0 corregida · 28 de octubre de 2026

Contenido
I.       Introducción............................................................................................................................................................. 4
II.      Identificación del Problema......................................................................................................................................5
      2.1 Actualización y justificación del problema............................................................................................................. 5
         2.1.1 Descripción de la organización........................................................................................................................ 5
         2.1.2 Descripción del problema............................................................................................................................... 7
      2.2 Justificación del problema......................................................................................................................................8
         2.2.1 Relevancia del problema................................................................................................................................. 8
         2.2.2 Complejidad del problema.............................................................................................................................. 8
III. Levantamiento de Requerimientos..........................................................................................................................9
      3.1 Determinación de los instrumentos a utilizar........................................................................................................9
      3.2 Reglas de negocio.................................................................................................................................................. 9
      3.3 Historias de usuario............................................................................................................................................. 10
      3.4 Requisitos no funcionales.................................................................................................................................... 11
IV. Marco Teórico........................................................................................................................................................ 13
      4.1 Investigación bibliográfica.................................................................................................................................... 13
      4.2 Interpretación del patrimonio y experiencia de visita..........................................................................................13
      4.3 Gamificación y aprendizaje.................................................................................................................................. 14
      4.4 Desarrollo móvil multiplataforma........................................................................................................................14
      4.5 Arquitectura local-first......................................................................................................................................... 14
      4.6 Sincronización idempotente y persistencia central.............................................................................................. 14
      4.7 Servicios de aplicación......................................................................................................................................... 15
      4.8 Códigos QR y límites de seguridad....................................................................................................................... 15
      4.9 Metodología de desarrollo................................................................................................................................... 15
      4.10 Seguridad y marco normativo............................................................................................................................15
      4.11 Accesibilidad y usabilidad.................................................................................................................................. 15
V.       Objetivos del Proyecto........................................................................................................................................... 16
      5.1 Solución tecnológica............................................................................................................................................ 16
         5.1.1 Formulación de la solución...........................................................................................................................16
         5.1.2 Alcance y restricciones.................................................................................................................................. 16

     5.2 Impacto de la solución......................................................................................................................................... 17
        5.2.1 Proceso de negocio afectado........................................................................................................................ 17
        5.2.2 Registro de interesados.................................................................................................................................18
        5.2.3 Indicadores de gestión.................................................................................................................................. 18
        5.2.4 Niveles de servicio......................................................................................................................................... 18
     5.3 Objetivos del proyecto......................................................................................................................................... 19
        5.3.1 Objetivo general............................................................................................................................................ 19
        5.3.2 Objetivos específicos..................................................................................................................................... 19
VI. Metodología de Trabajo......................................................................................................................................... 20
     6.1 Metodología de desarrollo de la solución............................................................................................................20
     6.2 Duración y cronograma........................................................................................................................................ 20
     6.3 Equipo de trabajo................................................................................................................................................. 21
     6.4 Plan de recursos................................................................................................................................................... 22
VII. Definición de arquitectura TI.................................................................................................................................. 24
     7.1 Estilo arquitectónico y componentes................................................................................................................... 24
     7.2 Comparación de alternativas............................................................................................................................... 25
     7.3 Operación sin conexión y sincronización.............................................................................................................25
     7.4 Modelo de datos.................................................................................................................................................. 26
     7.5 Contrato de integración y seguridad.................................................................................................................... 27
     7.6 Necesidades de integración con otros sistemas...................................................................................................27
     7.7 Despliegue, continuidad y transferencia.............................................................................................................. 28
VIII. Reconocimiento de arquitectura empresarial........................................................................................................ 29
     8.1 Tipo de organización y estructura........................................................................................................................29
     8.2 Compatibilidad entre negocio, datos, aplicaciones y tecnología..........................................................................29
     8.3 Impactos y decisiones éticas................................................................................................................................30
IX. Conclusiones.......................................................................................................................................................... 31
X.      Referencias bibliográficas....................................................................................................................................... 32
XI. Anexos.................................................................................................................................................................... 36
     Anexo A. Criterios de aceptación de las historias de usuario..................................................................................... 36
     Anexo B. Matriz de trazabilidad.................................................................................................................................36
     Anexo C. Registro de cambios respecto de la versión 1.............................................................................................37
     Anexo D. Preguntas pendientes para la contraparte y TI........................................................................................... 37

I.   Introducción
 El presente informe corresponde a la versión 2.0 de la formulación del proyecto de título Pasaporte Digital
 Visitante Angostura, una aplicación móvil multiplataforma para Android e iOS dirigida al Centro de
 Visitantes del Parque Angostura, perteneciente a Colbún S.A. y ubicado en las comunas de Santa Bárbara y
 Quilaco, Región del Biobío. La solución acompaña al visitante durante el recorrido de las estaciones del
 centro: le permite escanear el código QR de cada estación, acceder a su contenido, descubrir especies y
 elementos del entorno, resolver desafíos breves y registrar su progreso e insignias en un pasaporte digital,
 aun cuando no exista conexión a internet.
 Esta versión incorpora la retroalimentación del académico guía sobre las entregas formativa y sumativa de
 la Unidad 1 y alinea el alcance funcional con el documento de contexto del centro, que solicita un mapa con
 las estaciones visitadas y pendientes, el contenido asociado a cada estación, el registro de especies y
 contenidos descubiertos, una vista de progreso y reconocimientos digitales. Además, formaliza el cambio
 de plataforma tecnológica: la propuesta inicial, basada en Flutter y limitada a Android, se reemplaza por
 React Native con Expo para Android e iOS, con servicios desarrollados en FastAPI y almacenamiento central
 en PostgreSQL. El detalle de cada cambio y su motivo se registra en el Anexo C.
 El documento presenta la organización y el diagnóstico de la situación actual, la formulación y justificación
 del problema, los requerimientos expresados como historias de usuario con criterios de aceptación, el
 marco teórico con su proceso de búsqueda de fuentes, la solución propuesta con sus objetivos, indicadores
 y niveles de servicio, la metodología Scrum con su planificación y recursos, y finalmente las arquitecturas
 tecnológica y empresarial en que se inserta la solución.

II.       Identificación del Problema
      2.1 Actualización y justificación del problema
      2.1.1 Descripción de la organización
      Tipo y rubro. Colbún S.A. es una empresa chilena de generación y comercialización de energía eléctrica con
      operaciones en Chile y Perú. Su capacidad instalada consolidada alcanza 5.034 MW, de la cual el 57 %
      corresponde a fuentes renovables (Colbún, 2026a). El proyecto se desarrolla bajo la modalidad de
      internalización a una empresa: se entrega una solución informática a una organización existente que
      busca mejorar uno de sus procesos.
      Posicionamiento de mercado. La compañía se presenta como el tercer operador del Sistema Eléctrico
      Nacional, con una participación cercana al 16 % de la energía generada (Colbún, s. f.-a).
      Propósito y orientación estratégica. Colbún declara como propósito “Transformamos la energía, en
      equilibrio con el planeta, para impulsar tus proyectos y sueños” (Colbún, s. f.-c). El proyecto se vincula con
      este propósito en su dimensión territorial: contribuye a que la comunidad y los visitantes comprendan el
      entorno natural y energético de la Central Angostura.
      Estándares y certificaciones. Colbún mantiene sistemas de gestión certificados por TÜV Rheinland bajo las
      normas ISO 14001:2015 (gestión ambiental), ISO 45001:2018 (seguridad y salud en el trabajo) e ISO
      50001:2018 (gestión de la energía) (Colbún, s. f.-b). Esta cultura de gestión basada en normas orienta el uso
      de estándares reconocidos en la solución propuesta.
      Central y Parque Angostura. La Central Angostura, de 323,8 MW, fue inaugurada en 2014 en las comunas
      de Santa Bárbara y Quilaco. El Parque Angostura, desarrollado en torno al embalse, recibe más de 130.000
      visitas al año y reúne playas de libre acceso, zonas de camping, un mirador, una zona protegida de
      avistamiento de aves con 101 especies identificadas y el Centro de Visitantes, desde el cual pueden
      observarse las aves mediante cámaras en vivo (Colbún, 2024). El Centro de Visitantes consta de ocho
      estaciones, las siete primeras autoguiadas, que abordan el rol del agua en el ciclo de la vida, la flora y fauna
      local, la historia del proyecto Angostura, los hitos de Quilaco y Santa Bárbara y los atractivos del destino,
      con una duración orientativa de 20 minutos (Servicio Nacional de Turismo [SERNATUR], s. f.).
      Cadena de valor. La Tabla 1 ubica el proyecto dentro de la cadena de valor de la compañía. La intervención
      se concentra en la relación con el territorio y no modifica los procesos de generación ni sus sistemas de
      operación.

      Tabla 1. Ubicación del proyecto en la cadena de valor de Colbún
       Tipo de actividad       Actividad                                      Relación con el proyecto
       Primaria                Desarrollo de proyectos, generación y          Sin cambios. La solución no se conecta con procesos ni
                               comercialización de energía                    sistemas de operación de las centrales.
       Primaria (territorio)   Relación con comunidades, educación y          Proceso intervenido: recorrido educativo del Centro de
                               atención de visitantes                         Visitantes Angostura.
       Apoyo                   Tecnologías de la información y                Autoriza el entorno de despliegue, los accesos y las
                               ciberseguridad                                 condiciones de seguridad.
       Apoyo                   Sostenibilidad, asuntos corporativos y legal   Aprueban contenidos, uso de imagen institucional y
                                                                              tratamiento de datos.

Cuadro de mando integral. El cuadro de mando integral de Colbún no es de acceso público. Por esta razón,
la sección 5.2.3 propone un cuadro de mando del proyecto, organizado en perspectivas, con indicadores,
fórmulas y metas verificables.
Arquitectura tecnológica y de aplicaciones conocida. Según la visita realizada al centro, el recinto dispone
de una red interna de fibra óptica y wifi destinada a oficinas y personal, a la que se accede mediante un
portal con usuario y contraseña, y que no está abierta al público. El centro cuenta además con un servidor
local cuyas características deben confirmarse con el área de TI. A nivel corporativo, las funciones de TI y
ciberseguridad dependen de la Gerencia de Finanzas y Administración (sección VIII).
Justificación de la elección de la organización. Colbún es una empresa de gran tamaño cuya actividad
principal, la generación eléctrica, es calificada como servicio esencial por el artículo 4 de la Ley 21.663
Marco de Ciberseguridad (Ley N.º 21.663, 2024). Esta condición, junto con sus sistemas de gestión
certificados, exige que cualquier solución tecnológica introducida en sus instalaciones considere seguridad
desde el diseño, continuidad operacional, integración controlada y aislamiento respecto de las redes de
operación de las centrales. A ello se suma una restricción propia del Centro de Visitantes: la conectividad
móvil es escasa y la red interna no es pública, por lo que la solución debe funcionar de manera confiable sin
conexión. Estas características convierten al centro en un caso apropiado para aplicar estándares
tecnológicos actuales: arquitectura local-first, comunicaciones cifradas, verificación de seguridad móvil
con OWASP MASVS, accesibilidad según WCAG 2.2, interfaces documentadas con OpenAPI y cumplimiento
de la normativa chilena de protección de datos personales.
Unidades de negocio afectadas. El Centro de Visitantes y su personal de atención, la Gerencia de
Comunidades como contraparte operativa, las áreas de TI y Ciberseguridad como responsables del
entorno, y los visitantes como usuarios finales.
Diagnóstico de la situación actual. A principios de septiembre de 2026, el equipo completo visitó el Centro
de Visitantes, realizó el recorrido en las mismas condiciones que un turista y entrevistó al guía de turno. La
información se complementó con revisión documental de fuentes de Colbún y SERNATUR, el documento
de contexto del proyecto y la Guía de identificación de aves del Embalse Angostura (s. f.). La Tabla 2 separa
la información confirmada de la declarada en la entrevista y de la que aún debe validarse con la
contraparte.

Tabla 2. Información confirmada, declarada y por validar
 Categoría         Información                                                                        Fuente
 Confirmada        Ocho estaciones, siete autoguiadas; duración orientativa de 20 minutos; temas      SERNATUR (s. f.)
                   de agua, flora y fauna, historia del proyecto, hitos comunales y atractivos
                   turísticos.
 Confirmada        Más de 130.000 visitas anuales al Parque Angostura (no equivalen a visitantes      Colbún (2024)
                   del centro); zona de avistamiento con 101 especies de aves y cámaras
                   conectadas al centro.
 Confirmada        Existe una guía de identificación de aves del embalse, con fichas por ambiente:    Guía de aves (s. f.)
                   nombre común y científico, orden, familia, estado de conservación, descripción y
                   lugares de observación.
 Observada         La red wifi interna exige credenciales mediante un portal y no está disponible     Visita, sept. 2026
                   para visitantes.

 Categoría            Información                                                                            Fuente
 Declarada            La señal móvil en la zona es muy débil o casi inexistente; el personal usa fibra       Entrevista al guía
                      óptica y wifi internos; el centro cuenta con un servidor local.
 Declarada            El público principal corresponde a colegios, en especial de Concepción, además         Entrevista al guía
                      de familias y turistas; la afluencia es mayor entre diciembre y febrero y ha
                      disminuido recientemente.
 Declarada            Los textos, imágenes e información para la aplicación deben ser elaborados por         Guía y académico guía
                      el equipo a partir de fuentes disponibles.
 Por validar          Tema exacto de cada estación y función de la octava; cifras de visitas del centro;     Contraparte y TI (Anexo D)
                      cobertura por compañía y punto; características del servidor local; políticas de
                      TI; responsable de aprobar contenidos.

El proceso actual de visita consiste en la llegada y orientación por parte del guía, el recorrido de las
estaciones mediante paneles y señalética, y el cierre de la visita. El diagnóstico identifica cuatro
condiciones relevantes: el visitante no dispone de un registro de las estaciones recorridas ni de lo que
descubrió; la profundidad de la experiencia depende de la lectura de los paneles y de la disponibilidad del
guía; el centro no cuenta con información sobre el uso de cada estación para mejorar sus contenidos; y la
conectividad del recinto impide depender de servicios en línea.

2.1.2 Descripción del problema
El Centro de Visitantes Angostura no cuenta con un medio que acompañe al visitante durante el recorrido
autoguiado de sus estaciones, que le permita orientarse, profundizar en los contenidos y conservar un
registro de lo descubierto, ni que entregue al centro información sobre el uso de cada estación. La escasa
conectividad del recinto impide que esta necesidad se resuelva con servicios que dependan de internet
durante la visita.

Tabla 3. Relación entre causas, problema y consecuencias
 Causas                                          Problema central                             Consecuencias
 Contenidos disponibles solo en paneles          El visitante recorre las estaciones sin un   El visitante no sabe qué estaciones le faltan
 físicos y en la explicación del guía.           medio que lo oriente, profundice los         ni conserva un registro de su visita.
 Recorrido mayoritariamente autoguiado.          contenidos y registre lo descubierto, y el   La experiencia depende del interés
 Señal móvil escasa y red interna no             centro carece de información sobre el uso    espontáneo y de la lectura de paneles.
 pública.                                        de cada estación.                            El centro no dispone de datos para
 Ausencia de un registro de participación                                                     priorizar mejoras de contenido.
 por estación.

Las siguientes hipótesis orientan el levantamiento pendiente y condicionan decisiones del proyecto:

Tabla 4. Hipótesis por contrastar
 ID       Hipótesis                                       Evidencia requerida                       Decisión que depende de ella
 H1       Los visitantes no reconocen con facilidad       Observación de recorridos y entrevista    Prioridad del mapa y del pasaporte.
          qué estaciones han recorrido y cuáles les       al encargado del centro.
          faltan.
 H2       No existe un registro equivalente de            Inventario de herramientas y reportes     Reutilizar una solución existente
          participación por estación.                     del centro.                               antes de construir.
 H3       La conectividad en las estaciones es            Medición de señal por estación y          Confirmar el enfoque local-first.
          insuficiente para un uso en línea.              compañía, con autorización.

 ID        Hipótesis                                     Evidencia requerida                       Decisión que depende de ella
 H4        Los desafíos breves aportan valor sin         Pruebas de usabilidad: duración,          Ajustar el número de preguntas por
           alargar en exceso la visita.                  finalización y satisfacción.              estación.

2.2 Justificación del problema
2.2.1 Relevancia del problema
La relevancia del problema se sustenta en antecedentes cuantitativos y en el valor educativo del centro. El
Parque Angostura recibe más de 130.000 visitas anuales y la central ha generado 61.713.000 MWh de
energía renovable en su primera década (Colbún, 2024); el Centro de Visitantes es el punto donde ese
entorno natural y energético se explica al público. El recorrido abarca ocho estaciones en
aproximadamente 20 minutos (SERNATUR, s. f.), lo que exige actividades breves que no interrumpan la
experiencia. La zona de avistamiento cuenta con 101 especies de aves identificadas (Colbún, 2024), un
contenido de alto valor educativo que hoy no se vincula con un registro personal del visitante. Finalmente,
el público principal declarado incluye delegaciones escolares, para las cuales un recorrido con objetivos
visibles y retroalimentación inmediata resulta especialmente pertinente.
Las 130.000 visitas corresponden a todo el parque y no al centro; por ello, la magnitud local del problema
se establecerá con la línea base de uso que entregue la propia solución y con el conteo de visitas que pueda
aportar el centro.

2.2.2 Complejidad del problema
La complejidad del proyecto se considera media-alta para un equipo de tres estudiantes, por las razones
que resume la Tabla 5.

Tabla 5. Factores de complejidad
 Dimensión                 Factor                                                                                     Nivel
 Técnica                   Operación sin conexión con sincronización posterior sin duplicados ni pérdidas.            Alta
 Técnica                   Aplicación multiplataforma (Android e iOS) desarrollada desde Windows, sin equipos         Media
                           Mac.
 Técnica                   Tres componentes integrados: aplicación móvil, API con base de datos y panel               Media
                           administrativo.
 Equipo                    Primer desarrollo del equipo con React Native, Expo y FastAPI.                             Alta
 Contenido                 Producción y validación de textos, fichas de especies, desafíos e imágenes con licencia.   Media
 Normativa                 Protección de datos personales y seguridad en una empresa de servicio esencial.            Media
 Organizacional            Dependencia de la contraparte para validar contenidos y del área de TI para el entorno.    Media

III.       Levantamiento de Requerimientos
       Los requerimientos se documentan con un enfoque adaptativo, mediante historias de usuario con criterios
       de aceptación, coherente con la metodología Scrum definida en la sección VI.

       3.1 Determinación de los instrumentos a utilizar
       Tabla 6. Instrumentos de levantamiento
        Instrumento                   Participantes                  Estado y evidencia
        Revisión documental           Equipo                         Realizada (sept.–oct. 2026). Fuentes de Colbún, SERNATUR,
                                                                     normativa y guía de aves.
        Observación del recorrido     Equipo completo                Realizada a principios de septiembre de 2026. Registro de
                                                                     secuencia de estaciones y condiciones de conectividad.
        Entrevista no estructurada    Guía del centro                Realizada en la misma visita. Público, conectividad,
                                                                     infraestructura y contenidos.
        Entrevista semiestructurada   Encargado del centro y         Planificada. Guion en el Anexo D; acta con acuerdos y preguntas
                                      representante de TI            resueltas.
        Medición de conectividad      Equipo, con autorización del   Planificada. Intensidad de señal por estación y compañía.
                                      centro
        Pruebas de usabilidad         Ocho adultos con distinta      Planificadas (S14–S15). Tareas, errores, tiempos y cuestionario
                                      experiencia digital            SUS.
        Revisión con el académico guía Docente y equipo              Continua, en cada entrega y revisión de sprint.

       3.2 Reglas de negocio
          RN01. Una sesión de visita se asocia a una versión publicada del recorrido y la conserva hasta su
           cierre.
          RN02. Una estación se registra como visitada al leer su código QR o ingresar manualmente un código
           válido para la versión vigente.
          RN03. Una estación se considera completada cuando se ha mostrado su contenido y, si incluye
           desafío, este se ha respondido y se ha presentado la retroalimentación. Acertar no es requisito para
           avanzar.
          RN04. El código de estación identifica un lugar del recorrido; no constituye una credencial, una
           prueba de presencia física ni un código de un solo uso.
          RN05. Solo el primer intento completo de cada desafío se utiliza en los indicadores; los reintentos son
           de práctica.
          RN06. Las especies y contenidos asociados a una estación se agregan a la colección del visitante al
           visitarla.
          RN07. Las insignias se otorgan mediante reglas configurables de exploración; son digitales, no
           canjeables y sin valor económico. No se publican rankings.
          RN08. El uso de la aplicación es voluntario; la visita presencial y la atención del guía se mantienen.
          RN09. El envío de datos al servidor requiere aceptación informada. Sin ella, la aplicación funciona
           igual y no envía información.
          RN10. Solo personas autorizadas por el centro pueden publicar contenido; los borradores, cambios y
           publicaciones quedan registrados.
          RN11. Un dispositivo compartido por un grupo representa una sesión, no una cantidad de personas.

3.3 Historias de usuario
El backlog del producto se organiza en épicas e historias de usuario con la estructura Como [rol], quiero
[acción], para [beneficio]. La prioridad sigue el criterio MoSCoW: M (must, indispensable para el MVP), S
(should, deseable y reprogramable) y C (could, opcional si existe capacidad). El sprint indica la planificación
propuesta en la sección 6.2.

Tabla 7. Backlog del producto expresado en historias de usuario
 ID       Épica               Historia de usuario                                                                           Prior.   Sprint
 HU01     Inicio              Como visitante, quiero comenzar un recorrido sin crear una cuenta ni entregar datos           M        1
                              personales, para usar la aplicación de inmediato.
 HU02     Inicio              Como visitante, quiero que todo el contenido del recorrido esté disponible en el              M        1
                              teléfono sin conexión, para recorrer el centro aunque no haya señal.
 HU03     Mapa y estaciones   Como visitante, quiero ver un mapa del centro con las estaciones visitadas y                  M        1
                              pendientes, para saber dónde estoy y qué me falta por conocer.
 HU04     Mapa y estaciones   Como visitante, quiero escanear el código QR de la estación o ingresar su código              M        1
                              manualmente, para desbloquear su contenido y desafío y registrar mi avance en el
                              recorrido.
 HU05     Mapa y estaciones   Como visitante, quiero ver el contenido de cada estación (textos, imágenes y datos            M        1
                              del entorno), para aprender sobre el agua, la flora, la fauna, la energía y la historia del
                              lugar.
 HU06     Descubrimiento      Como visitante, quiero que las especies y contenidos de cada estación visitada se             M        2
                              guarden en mi colección, para revisarlos durante y después de la visita.
 HU07     Descubrimiento      Como visitante, quiero consultar la ficha de una especie descubierta, para                    S        2
                              reconocerla en el entorno del embalse.
 HU08     Desafíos            Como visitante, quiero responder un desafío breve en la estación y recibir una                M        2
                              explicación de la respuesta, para comprobar lo que aprendí sin ser penalizado por
                              equivocarme.
 HU09     Pasaporte           Como visitante, quiero ver mi pasaporte con los sellos obtenidos y el porcentaje de           M        1
                              avance, para saber cuánto del recorrido he completado.
 HU10     Pasaporte           Como visitante, quiero obtener insignias digitales al cumplir hitos de exploración,           M        2
                              para sentirme motivado a recorrer todo el centro.
 HU11     Pasaporte           Como visitante, quiero que mi avance se conserve aunque cierre la aplicación o se             M        1
                              apague el teléfono, para no perder lo que llevo.
 HU12     Datos y             Como visitante, quiero saber qué datos anónimos se envían y decidir si los comparto,          M        2
          sincronización      para participar en la mejora del centro con confianza.
 HU13     Datos y             Como encargado del centro, quiero que los registros anónimos de las visitas se envíen         M        2
          sincronización      al servidor cuando exista conexión, sin duplicados, para contar con información
                              confiable.
 HU14     Datos y             Como visitante, quiero borrar los datos de mi visita del teléfono y solicitar su              S        3
          sincronización      eliminación del servidor, para mantener el control de mi información.
 HU15     Administración      Como administrador, quiero ingresar a un panel web con un rol asignado, para                  M        3
                              gestionar el sistema de forma segura.
 HU16     Administración      Como editor de contenidos, quiero crear y modificar estaciones, especies, desafíos e          M        3
                              insignias en borrador, para preparar el material del recorrido.
 HU17     Administración      Como publicador autorizado, quiero revisar y publicar una versión del recorrido, para         M        3
                              que solo contenido aprobado llegue a los visitantes.
 HU18     Administración      Como encargado del centro, quiero consultar indicadores agregados de uso y                    M        3
                              exportarlos a CSV, para tomar decisiones sobre el recorrido.
 HU19     Accesibilidad       Como visitante con baja visión, quiero ampliar el texto y usar el lector de pantalla del      S        3
                              teléfono, para acceder al contenido en igualdad de condiciones.

 ID        Épica                 Historia de usuario                                                                       Prior.    Sprint
 HU20      Accesibilidad         Como guía del centro, quiero reiniciar de forma segura un dispositivo compartido,         C         Cierre
                                 para entregarlo a otro grupo sin datos de la visita anterior.

Los criterios de aceptación de las historias de mayor riesgo se presentan a continuación con el formato
Dado–Cuando–Entonces; el conjunto completo se encuentra en el Anexo A y la trazabilidad con
necesidades, objetivos y requisitos de calidad, en el Anexo B.

Tabla 8. Criterios de aceptación de historias prioritarias
 HU          Criterios de aceptación
 HU04        Dado un recorrido iniciado sin conexión, cuando el visitante escanea un QR válido de la versión vigente, entonces la
             estación se abre en 2 segundos o menos (p95) y queda registrada como visitada.
             Dado un código inválido o de otra versión, cuando se ingresa, entonces se informa el error sin registrar la visita.
             Dado que no se concede acceso a la cámara, cuando el visitante abre el lector, entonces puede ingresar el código
             manualmente.
 HU09        Dado un recorrido con estaciones visitadas, cuando el visitante abre su pasaporte, entonces ve un sello por cada
             estación visitada y el porcentaje de avance calculado sobre las estaciones habilitadas.
             Dado un sello obtenido, cuando se muestra, entonces su estado se distingue por texto o ícono y no solo por color.
 HU10        Dado un visitante que cumple la regla de una insignia, cuando se registra el evento que la completa, entonces la insignia
             se otorga una sola vez y se muestra una notificación.
             Dado que no existe conexión, cuando se cumple la regla, entonces la insignia se otorga igual, porque se evalúa en el
             dispositivo.
 HU13        Dado un lote de eventos ya recibido, cuando el dispositivo lo reenvía tras un corte, entonces el servidor no crea registros
             duplicados y confirma los UUID aceptados.
             Dado un error temporal, cuando falla el envío, entonces los eventos permanecen pendientes y se reintenta al recuperar
             la conexión.
 HU17        Dado un borrador completo, cuando un usuario con rol publicador lo publica, entonces se crea una versión inmutable y
             queda registrada en la auditoría.
             Dado un usuario con rol editor, cuando intenta publicar, entonces la acción es rechazada.

3.4 Requisitos no funcionales
Tabla 9. Requisitos no funcionales medibles
 ID          Atributo               Requisito                                                     Método de verificación
 RNF01       Operación sin          HU01 a HU11 operan en modo avión durante una sesión           Recorrido completo de 8 estaciones en
             conexión               de 60 minutos; tras un cierre forzado se recupera el 100 %    modo avión en Android e iPad.
                                    del avance.
 RNF02       Rendimiento local      Apertura de una estación tras leer su código en 2 s o         30 mediciones por dispositivo de
                                    menos (percentil 95).                                         referencia.
 RNF03       Rendimiento del        Percentil 95 de lecturas de la API en 2 s o menos y errores   50 usuarios virtuales, una petición cada 5 s
             servicio               técnicos bajo 1 %.                                            durante 10 min (Locust).
 RNF04       Integridad             Cero duplicados lógicos al reenviar eventos.                  Lote de 1.000 eventos con reintentos y
                                                                                                  cortes; conciliación de conteos.
 RNF05       Usabilidad             Al menos 80 % de las tareas críticas completadas sin          Ocho participantes, cuatro tareas cada
                                    ayuda y puntaje SUS promedio de 70 o más.                     uno (32 tareas).
 RNF06       Accesibilidad          Contraste mínimo 4,5:1; texto ampliable al 200 %;             Revisión manual con criterios WCAG 2.2
                                    objetivos táctiles de al menos 44 × 44 pt; etiquetas para     aplicables.
                                    TalkBack y VoiceOver en todos los controles de los flujos
                                    críticos.
 RNF07       Compatibilidad         Android 7 o superior e iOS/iPadOS 16.4 o superior,            Flujo completo en un teléfono Android y
                                    mínimos del SDK 58 de Expo.                                   un iPad físicos y en emuladores.

ID      Atributo         Requisito                                                      Método de verificación
RNF08   Seguridad        HTTPS con TLS 1.2 o superior; contraseñas con hash             Controles OWASP MASVS seleccionados;
                         Argon2 o bcrypt; sin secretos en el código de la aplicación;   auditoría de dependencias (npm audit,
                         cero hallazgos críticos o altos abiertos.                      pip-audit).
RNF09   Privacidad       No se recolectan nombre, RUT, correo, ubicación precisa        Revisión del modelo de datos y prueba de
                         ni fotografías del visitante; el borrado central se ejecuta    borrado.
                         en 7 días o menos desde la solicitud.
RNF10   Continuidad      Respaldo diario; RPO de 24 h y RTO de 4 h para el servicio     Restauración de un respaldo en entorno
                         central.                                                       aislado.
RNF11   Mantenibilidad   TypeScript en modo estricto y tipado en Python;                Reporte de cobertura y revisión de código
                         cobertura de pruebas unitarias de 60 % o más en la lógica      por pares.
                         de dominio.
RNF12   Almacenamiento   Paquete de contenido de 80 MB o menos, con imágenes            Medición del paquete generado en cada
                         optimizadas de hasta 300 KB.                                   versión.

IV.        Marco Teórico
      4.1 Investigación bibliográfica
      La búsqueda de fuentes se realizó entre septiembre y octubre de 2026 en Google Académico y ACM Digital
      Library para literatura académica; en la documentación oficial de las tecnologías evaluadas; en la Biblioteca
      del Congreso Nacional y el Diario Oficial para normativa; en sitios de organismos de normalización (ISO,
      W3C, IETF y OWASP); y en publicaciones institucionales de Colbún y SERNATUR para los antecedentes de la
      organización.
      Se aplicaron cuatro criterios de inclusión: fuente primaria u oficial; pertinencia directa con una decisión del
      proyecto; vigencia, entendida como versión actual de la documentación técnica y normas en vigor, o bien
      obras fundacionales aún citadas en su campo; y trazabilidad mediante URL o DOI. Se excluyeron
      publicaciones sin autoría identificable, material comercial sin respaldo técnico y cifras del parque
      presentadas como si fueran del centro. La Tabla 10 vincula cada pregunta con las fuentes seleccionadas y la
      decisión que sustentan.

      Tabla 10. Registro de búsqueda y selección de fuentes
       Pregunta de búsqueda                 Términos utilizados                 Fuentes seleccionadas                         Decisión derivada
       ¿Cómo diseñar contenido para un      interpretación patrimonial;         Ham (2013)                                    Contenido breve, temático y
       centro de visitantes?                heritage interpretation                                                           relevante por estación.
       ¿La gamificación favorece el         gamification definition;            Deterding et al. (2011); Sailer y Homner      Sellos, progreso e insignias sin
       aprendizaje?                         gamification learning meta-         (2020)                                        rankings.
                                            analysis
       ¿Qué plataforma permite Android      React Native; Expo Go; Flutter      Meta Platforms (s. f.); Expo (2026a,          React Native con Expo.
       e iOS desde Windows?                 iOS setup                           2026b, s. f.-c); Flutter (s. f.)
       ¿Cómo operar sin conexión?           local-first software; expo-sqlite   Kleppmann et al. (2019); Expo (s. f.-b)       Datos locales en SQLite con
                                            transactions                                                                      sincronización posterior.
       ¿Cómo evitar duplicados al           idempotency key; INSERT ON          Jena et al. (2026); PostgreSQL Global         UUID por evento y PostgreSQL.
       sincronizar?                         CONFLICT; partial index             Development Group (s. f.-a, s. f.-b, s. f.-
                                                                                c); Oracle (s. f.)
       ¿Qué tecnología usar para la API y   FastAPI OpenAPI; SQLAlchemy         FastAPI (s. f.); SQLAdmin (s. f.)             Monolito modular FastAPI con
       el panel?                            admin                                                                             panel SQLAdmin.
       ¿Qué garantizan los códigos QR?      QR code specification; TOTP         ISO/IEC (2024); M’Raihi et al. (2011);        QR como identificador, no como
                                            RFC 6238                            Expo (s. f.-a)                                credencial.
       ¿Qué metodología usar?               Scrum Guide                         Schwaber y Sutherland (2020)                  Scrum con sprints de dos semanas.
       ¿Qué exigencias de seguridad y       OWASP MASVS; Ley 21.663;            OWASP Foundation (s. f.); Ley N.º 21.663      Controles MASVS y minimización
       datos aplican?                       Ley 21.719                          (2024); BCN (1999, 2024); Guerrero            de datos.
                                                                                Olivos (2026)
       ¿Cómo evaluar accesibilidad y        WCAG 2.2; System Usability          W3C (2024); Brooke (1996)                     Criterios WCAG y cuestionario SUS.
       usabilidad?                          Scale

      4.2 Interpretación del patrimonio y experiencia de visita
      Ham (2013) plantea que la interpretación eficaz en sitios naturales y culturales es temática, organizada,
      relevante para el visitante y agradable, y que su propósito es provocar que la persona piense y construya
      significados propios, no memorizar datos. Esta perspectiva orienta el diseño del contenido: cada estación
      presenta una idea central, textos breves y un desafío que invita a observar el entorno, sin reemplazar la
      explicación del guía ni los paneles existentes.

4.3 Gamificación y aprendizaje
Deterding et al. (2011) definen la gamificación como el uso de elementos de diseño de juegos en contextos
que no son juegos. El metaanálisis de Sailer y Homner (2020) reporta efectos positivos de la gamificación
sobre resultados de aprendizaje cognitivos, motivacionales y conductuales, cuya magnitud depende del
diseño y del contexto. En consecuencia, el proyecto incorpora sellos, progreso visible e insignias por
exploración, evita rankings y competencia entre visitantes, y trata la comprensión inmediata como un
indicador exploratorio, no como evidencia de aprendizaje duradero.

4.4 Desarrollo móvil multiplataforma
React Native permite construir aplicaciones para Android e iOS con componentes nativos a partir de una
única base de código en JavaScript o TypeScript (Meta Platforms, s. f.). Expo agrega un conjunto de
bibliotecas y servicios sobre React Native; su SDK 58, publicado el 15 de octubre de 2026, utiliza React
Native 0.88 y soporta Android 7 o superior e iOS 16.4 o superior (Expo, 2026a; Expo, s. f.-c). La aplicación
Expo Go permite ejecutar el proyecto en dispositivos físicos durante el desarrollo, aunque solo admite un
SDK a la vez y su disponibilidad en la App Store depende de la aprobación de Apple (Expo, 2026b). En
comparación, el desarrollo de Flutter para iOS requiere Xcode, que se ejecuta en macOS (Flutter, s. f.);
como el equipo trabaja en Windows y no dispone de equipos Mac, esta restricción es determinante. La
distribución a dispositivos iOS de terceros, ya sea mediante TestFlight o la App Store, requiere la
membresía Apple Developer Program (Apple Inc., s. f.).

4.5 Arquitectura local-first
Kleppmann et al. (2019) describen el software local-first como aquel que mantiene los datos principales en
el dispositivo del usuario, funciona sin conexión y sincroniza con otros nodos cuando la red está disponible.
El proyecto adopta este principio de forma acotada: el contenido del recorrido se distribuye como un
paquete de solo lectura y los registros de la visita son eventos que solo se agregan, por lo que no se
producen ediciones concurrentes que requieran resolución de conflictos. En el dispositivo, expo-sqlite
ofrece transacciones que confirman o revierten un conjunto de operaciones de forma atómica (Expo, s. f.-
b), lo que permite guardar el avance y su evento de sincronización en una misma operación.

4.6 Sincronización idempotente y persistencia central
Una operación es idempotente cuando repetirla produce el mismo efecto que ejecutarla una vez. El
borrador de estándar de la IETF sobre el encabezado Idempotency-Key formaliza el uso de un identificador
único por solicitud para reintentar operaciones de forma segura (Jena et al., 2026). En el proyecto, cada
evento lleva un UUID generado en el dispositivo. En PostgreSQL, la cláusula INSERT … ON CONFLICT DO
NOTHING ignora una fila cuya clave ya existe y RETURNING informa cuáles fueron insertadas (PostgreSQL
Global Development Group [PGDG], s. f.-b); los índices únicos parciales permiten exigir unicidad solo sobre
un subconjunto de filas, como el primer intento de cada desafío definido en RN05 (PGDG, s. f.-a), y el tipo
es nativo (PGDG, s. f.-c). En MySQL, la alternativa INSERT IGNORE convierte también otros errores, como
valores fuera de rango, en advertencias (Oracle, s. f.), lo que dificulta detectar datos inválidos. Estas
diferencias sustentan la selección de PostgreSQL.

4.7 Servicios de aplicación
FastAPI es un framework de Python para construir API que valida datos a partir de anotaciones de tipo y
genera automáticamente la documentación OpenAPI de cada operación (FastAPI, s. f.). SQLAdmin provee
una interfaz administrativa para modelos SQLAlchemy integrada con FastAPI (SQLAdmin, s. f.), lo que
permite construir el panel de contenidos sin incorporar una tecnología adicional de frontend.

4.8 Códigos QR y límites de seguridad
La norma ISO/IEC 18004:2024 especifica la simbología del código QR (International Organization for
Standardization [ISO] y International Electrotechnical Commission [IEC], 2024), y el componente expo-
camera permite detectar códigos de barras y QR desde la cámara (Expo, s. f.-a). Un código QR fijo en una
estación identifica un lugar, pero puede fotografiarse y compartirse. Los códigos temporales basados en
TOTP (M’Raihi et al., 2011) requieren un secreto compartido y relojes sincronizados; si el secreto se
incluyera en la aplicación, podría extraerse. Por ello, los códigos se usan solo para identificar estaciones
(RN04) y no como mecanismo de autenticación.

4.9 Metodología de desarrollo
Scrum es un marco de trabajo liviano para abordar problemas complejos mediante incrementos de valor
entregados en sprints de duración fija, con roles de Product Owner, Scrum Master y desarrolladores, y con
eventos de planificación, coordinación diaria, revisión y retrospectiva (Schwaber y Sutherland, 2020). El
proyecto adopta exclusivamente Scrum, adaptado a la escala académica según se describe en la sección
6.1.

4.10 Seguridad y marco normativo
OWASP MASVS establece requisitos de verificación para aplicaciones móviles agrupados en
almacenamiento, criptografía, autenticación, red, interacción con la plataforma, código, resiliencia y
privacidad (OWASP Foundation, s. f.); el proyecto selecciona los controles aplicables a su alcance, sin
pretender una certificación. La Ley 21.663 califica la generación eléctrica como servicio esencial (Ley N.º
21.663, 2024). En materia de datos personales, la Ley 19.628 continúa vigente (BCN, 1999) y las
modificaciones de la Ley 21.719 rigen desde el 1 de diciembre de 2026 (BCN, 2024). Un proyecto ingresado
al Senado el 31 de agosto de 2026 propone aplazar esa fecha al 1 de diciembre de 2027, pero se encuentra
en tramitación (Guerrero Olivos, 2026). El proyecto aplica minimización de datos desde el diseño, de modo
que cumple con ambos escenarios.

4.11 Accesibilidad y usabilidad
WCAG 2.2 organiza la accesibilidad en los principios perceptible, operable, comprensible y robusto (World
Wide Web Consortium [W3C], 2024). Del estándar se adoptan, entre otros, el contraste mínimo de 4,5:1
(criterio 1.4.3), el cambio de tamaño del texto hasta 200 % (1.4.4) y un tamaño de objetivo táctil superior al
mínimo de 24 × 24 píxeles del criterio 2.5.8. La usabilidad percibida se medirá con la System Usability Scale,
un cuestionario de diez ítems que entrega un puntaje de 0 a 100 (Brooke, 1996).

V.      Objetivos del Proyecto
 5.1 Solución tecnológica
 5.1.1 Formulación de la solución
 Pasaporte Digital Visitante Angostura se compone de tres elementos integrados:
       Aplicación móvil para Android e iOS, desarrollada con React Native y Expo en TypeScript. Incluye el
        contenido del recorrido empaquetado, por lo que funciona desde su primera apertura sin conexión.
        Ofrece las pantallas de inicio, mapa del centro con estaciones visitadas y pendientes, lector de QR con
        ingreso manual alternativo, contenido de la estación con desafío, colección de especies y pasaporte
        con sellos, progreso e insignias. Todo el avance se guarda en SQLite en el dispositivo.
       Servicio central desarrollado en FastAPI con PostgreSQL. Publica versiones aprobadas del contenido
        y recibe, cuando existe conexión y el visitante lo autoriza, los eventos anónimos de la visita mediante
        una sincronización idempotente.
       Panel administrativo web construido con SQLAdmin sobre la misma API, con roles de editor y
        publicador, registro de auditoría y consulta de indicadores agregados exportables a CSV.

 La formulación considera los atributos solicitados para la solución. En continuidad, la experiencia del
 visitante no depende del servidor: si este falla, las sesiones continúan en el dispositivo y los eventos
 esperan su envío. En disponibilidad y desempeño, se fijan metas medibles en las secciones 3.4 y 5.2.4. En
 integración, la API documentada con OpenAPI es el único punto de intercambio y no existe conexión con
 sistemas corporativos ni redes de operación. En seguridad, se aplican HTTPS, roles, auditoría, minimización
 de datos y controles OWASP MASVS.

 5.1.2 Alcance y restricciones
 Tabla 11. Límites del producto
     Dentro del alcance                                               Fuera del alcance
     Aplicación para Android e iOS desde una base de código,          Publicación en Google Play y App Store; distribución iOS a
     probada en dispositivos físicos con Expo Go.                     visitantes.
     Un recorrido configurable de ocho estaciones, en español.        Traducción a otros idiomas.
     Mapa ilustrado del centro con estado de cada estación.           Geolocalización GPS, NFC y realidad aumentada.
     QR por estación con ingreso manual alternativo, contenido,       Cuentas de usuario para visitantes y certificación de asistencia.
     colección de especies y desafíos con retroalimentación.
     Pasaporte con sellos, progreso e insignias digitales.            Premios físicos, descuentos, pagos y rankings públicos.
     API documentada, sincronización idempotente y panel con roles,   Integración con ERP, CRM, reservas, identidad corporativa o
     auditoría e indicadores exportables.                             sistemas industriales.
     Demostración funcional y propuesta documentada de                Operación permanente 24/7 y soporte posterior al semestre.
     implementación en el centro.

 Las principales restricciones son:
       Tiempo: 16 semanas académicas, con la demostración formativa en la semana 12.
       Equipo: tres estudiantes sin experiencia previa con React Native, Expo y FastAPI.

    Plataforma: desarrollo en Windows sin equipos Mac; las pruebas en iOS se realizan con Expo Go en
     un iPad y la compilación iOS, si se requiriera, debe hacerse en la nube mediante EAS Build.
    Distribución: sin membresía Apple Developer Program, la aplicación no puede instalarse en iPhone
     de visitantes; un eventual piloto con público se realizaría en Android o en equipos del centro.
    Conectividad: la instalación de la aplicación debe hacerse antes de la visita o en equipos preparados.
    Contenido: elaborado por el equipo a partir de fuentes citadas y sujeto a validación de la contraparte
     antes de publicarse como información oficial.
    Infraestructura: el uso del servidor local del centro depende de la autorización del área de TI.

5.2 Impacto de la solución
5.2.1 Proceso de negocio afectado
El proceso intervenido es el recorrido educativo del Centro de Visitantes. La Figura 1 compara el proceso de
referencia con el propuesto. La mejora agrega una sesión anónima, la habilitación de cada estación
mediante QR, el registro local de sellos, especies e insignias, y una sincronización opcional de datos
anónimos. El personal mantiene la decisión sobre las estaciones disponibles y puede suspender la actividad
digital ante contingencias; la aplicación debe usarse en puntos de detención seguros.

Figura 1. Proceso de visita actual y proceso propuesto con Pasaporte Digital.
Nota. Elaboración propia a partir de la visita al centro y de SERNATUR (s. f.). El modelado BPMN detallado se desarrolla en la Unidad 2.

5.2.2 Registro de interesados
Tabla 12. Registro de interesados
 Interesado                                     Interés / influencia      Responsabilidad y comunicación
 Encargado del Centro de Visitantes             Alta / alta               Valida alcance, contenidos y pruebas. Revisión quincenal y actas.
 (contraparte)
 Guías y personal de atención                   Alta / media              Aportan conocimiento del recorrido y revisan lenguaje y duración.
                                                                          Consulta en cada revisión de sprint.
 Visitantes (colegios, familias y turistas)     Alta / baja               Usuarios finales; participan de forma voluntaria en pruebas de
                                                                          usabilidad.
 TI y Ciberseguridad de Colbún                  Media / alta              Autorizan entorno, accesos, respaldo y exposición de servicios.
                                                                          Revisión antes de cualquier despliegue en el centro.
 Sostenibilidad, Comunidades y Legal            Media / alta              Aprueban uso de imagen, contenidos y tratamiento de datos.
 Equipo de proyecto (tres estudiantes)          Alta / alta               Construyen, prueban y documentan los incrementos. Reunión
                                                                          semanal y tablero de tareas.
 Académico guía                                 Alta / alta               Evalúa entregas y retroalimenta. Hitos de la asignatura.

5.2.3 Indicadores de gestión
La Tabla 13 propone el cuadro de mando del proyecto. Los indicadores se calculan por sesión con datos
sincronizados y no permiten estimar por sí solos el número de visitantes reales. Las metas son iniciales y se
ajustarán con la línea base obtenida en las pruebas; su formulación SMART completa se desarrolla en la
Unidad 2.

Tabla 13. Cuadro de mando propuesto para el proyecto
 Perspectiva          Indicador                  Fórmula                                          Meta inicial         Fuente y frecuencia
 Visitante            Recorrido completo         Sesiones con todas las estaciones habilitadas    ≥ 70 % en pruebas    Eventos sincronizados; por
                                                 visitadas / sesiones iniciadas × 100             con usuarios         prueba
 Visitante            Satisfacción               Promedio del puntaje SUS                         ≥ 70                 Cuestionario SUS; por
                                                                                                                       prueba
 Procesos             Uso por estación           Sesiones que visitaron la estación / sesiones    Línea base           Panel; mensual
                                                 iniciadas × 100
 Procesos             Sincronización íntegra     Eventos únicos aceptados / eventos generados     100 % en prueba      Conciliación dispositivo-
                                                 × 100                                            controlada           servidor; por versión
 Aprendizaje          Comprensión                Respuestas correctas en primer intento /         Línea base           Panel; mensual
                      inmediata                  desafíos respondidos en primer intento × 100     (exploratorio)
 Recursos             Ejecución del              Gasto ejecutado / presupuesto de caja × 100      ≤ 100 %              Registro de gastos;
                      presupuesto de caja                                                                              quincenal
 Recursos             Cumplimiento del           Historias M terminadas según DoD / historias M   100 % al cierre      Tablero del proyecto; por
                      backlog                    planificadas × 100                                                    sprint

Si un denominador es cero, el indicador se informa como no calculable. Las sesiones sin consentimiento de
envío no se incluyen en las métricas remotas y el panel debe indicar esa cobertura.

5.2.4 Niveles de servicio
Tabla 14. Niveles de servicio propuestos
 Servicio o dimensión                          Nivel propuesto                                           Forma de medición
 Operación del visitante sin conexión          100 % de las funciones HU01 a HU11 disponibles            Prueba en modo avión.
                                               sin red.

 Servicio o dimensión                      Nivel propuesto                                             Forma de medición
 Validación de código y apertura de        2 s o menos (percentil 95).                                 30 mediciones por dispositivo de
 estación                                                                                              referencia.
 Disponibilidad de la API                  99 % mensual dentro del horario de atención del             Monitoreo de salud cada 5 minutos.
                                           centro; mantenimientos fuera de ese horario.
 Tiempo de respuesta de la API             Percentil 95 de lecturas en 2 s o menos; errores            Prueba de carga con 50 usuarios
                                           bajo 1 %.                                                   virtuales.
 Confirmación de sincronización            Lote de hasta 200 eventos confirmado en 30 s o              Prueba de integración automatizada.
                                           menos con conexión estable; cero duplicados.
 Atención de incidentes (en un             Acuse en 30 minutos o menos en horario de                   Registro de incidentes.
 eventual piloto)                          atención; falla bloqueante resuelta o uso digital
                                           suspendido en 1 día hábil.
 Respaldo y recuperación                   Respaldo diario; RPO 24 h; RTO 4 h.                         Prueba de restauración mensual.

Como referencia, una disponibilidad de 99 % sobre 200 horas mensuales de atención admite hasta 2 horas
de indisponibilidad. El horario de atención del centro debe confirmarse con la contraparte.

5.3 Objetivos del proyecto
5.3.1 Objetivo general
Desarrollar, en un periodo de 16 semanas, una aplicación móvil multiplataforma de pasaporte digital para
el Centro de Visitantes Angostura de Colbún, que funcione sin conexión a internet y registre las estaciones
visitadas, los contenidos y especies descubiertos, el progreso y las insignias del visitante, complementada
con un servicio central de sincronización y un panel administrativo, para enriquecer la experiencia
educativa del recorrido y entregar al centro información agregada que apoye la mejora de sus contenidos.

5.3.2 Objetivos específicos
Tabla 15. Objetivos específicos y evidencias
 ID       Objetivo específico                                              Evidencia                                    Plazo
 OE1      Diagnosticar el proceso de visita, las necesidades de            Diagnóstico, actas de visita y entrevista,   S1–S5; validación con
          visitantes y personal, y las restricciones de conectividad del   tabla de información confirmada y por        la contraparte en S10
          centro, mediante revisión documental, observación y              validar.
          entrevistas.
 OE2      Especificar los requerimientos y diseñar la arquitectura, el     Backlog con criterios de aceptación,         S6–S9 (informe U2 en
          modelo de datos y la experiencia de usuario de la solución.      BPMN, diagramas UML, modelo de datos y       S14)
                                                                           arquitectura.
 OE3      Implementar la aplicación móvil local-first con mapa, lector     HU01 a HU11 demostradas en Android e         S10–S13
          QR, contenido de estaciones, colección de especies,              iPad sin conexión.                           (demostración en S12)
          desafíos, pasaporte e insignias.
 OE4      Implementar el servicio central de contenidos y                  HU12 a HU18 integradas; API                  S12–S15
          sincronización y el panel administrativo con control de          documentada con OpenAPI.
          acceso e indicadores agregados.
 OE5      Validar la solución mediante pruebas funcionales, de             Plan y casos de prueba ejecutados,           S14–S16
          integración, rendimiento, seguridad básica y usabilidad.         resultados de carga y SUS, registro de
                                                                           incidencias.
 OE6      Documentar la solución y su propuesta de implementación          Manual de instalación y despliegue, plan     S16
          en el centro, y demostrar su funcionamiento.                     de implementación, demostración en vivo.

VI.       Metodología de Trabajo
      6.1 Metodología de desarrollo de la solución
      El proyecto utiliza Scrum (Schwaber y Sutherland, 2020), adaptado a la dedicación académica del equipo.
      Se selecciona un enfoque adaptativo porque los contenidos y algunas restricciones del centro se validarán
      durante el desarrollo, el equipo debe aprender nuevas tecnologías de manera incremental y la evaluación
      de la asignatura exige incrementos demostrables. La Tabla 16 resume su aplicación.

      Tabla 16. Aplicación de Scrum en el proyecto
       Elemento                    Aplicación
       Product Owner               Gerald Salazar. Mantiene el backlog, representa la visión de la contraparte y del documento de
                                   contexto y acepta las historias.
       Scrum Master                Líder de turno según la rotación académica. Facilita los eventos y elimina impedimentos. Entre S11 y
                                   S16 asume Daniel Beltran, para no concentrar ambos roles en una persona.
       Desarrolladores             Juan Jara, Daniel Beltran y Gerald Salazar.
       Sprint                      Dos semanas, con un objetivo de sprint explícito.
       Eventos                     Planificación al inicio del sprint; coordinación de hasta 15 minutos los días de trabajo; revisión del
                                   incremento con el académico guía y, cuando sea posible, con la contraparte; retrospectiva breve.
       Artefactos                  Product Backlog (Tabla 7) con objetivo de producto; Sprint Backlog por sprint; incremento
                                   demostrable con Definición de Terminado.
       Definición de Listo         Historia con necesidad entendida, prioridad, criterios de aceptación verificables, dependencias
                                   identificadas y contenido disponible o sustituto sintético rotulado.
       Definición de Terminado     Código revisado por otro integrante, criterios de aceptación cumplidos, pruebas pertinentes
                                   aprobadas, documentación actualizada y sin hallazgos graves conocidos.
       Herramientas                Jira para el levantamiento de la Unidad 1 y Microsoft Planner desde la Unidad 2, según la Guía 2.1; Git
                                   y GitHub para el código; Expo Go para pruebas en dispositivos; Docker para el servicio central.

      El estudio es aplicado y descriptivo. Las pruebas de usabilidad se realizarán con ocho adultos de distinta
      experiencia digital, seleccionados por conveniencia y sin representatividad estadística, quienes ejecutarán
      cuatro tareas: iniciar el recorrido, habilitar una estación, responder un desafío y recuperar el avance tras
      cerrar la aplicación. Se registrarán éxito, ayuda requerida, errores, duración y puntaje SUS. No participarán
      menores de edad.

      6.2 Duración y cronograma
      El proyecto dura 16 semanas académicas. La formulación ocupó las semanas 1 a 5; el diseño técnico y la
      planificación de la Unidad 2, las semanas 6 a 9; y la construcción se organiza en tres sprints de dos semanas
      hasta la semana 15, seguidos de una semana de cierre (Figura 2 y Tabla 17).

Figura 2. Cronograma del proyecto e hitos académicos.
Nota. Elaboración propia. EF: evaluación formativa; ES: evaluación sumativa. *La fecha de la presentación final debe confirmarse con el
académico guía.

Tabla 17. Plan de sprints
 Semanas       Etapa y objetivo                    Historias y entregables                                  Criterio de salida
 1–5           Formulación                         Diagnóstico, requerimientos, arquitectura y ES1.         Informe aprobado.
 6–9           Planificación y diseño técnico      EDT, Planner, BPMN, casos de uso, componentes,           Diseño revisado; entorno
                                                   modelo de datos, topología, KPI, SLA y plan de           funcionando en Android e iPad.
                                                   pruebas; entorno de desarrollo y prototipo de
                                                   navegación.
 10–11         Sprint 1: recorrer el centro sin    HU01, HU02, HU03, HU04, HU05, HU09, HU11.                Demostración en modo avión en
               conexión                                                                                     Android e iPad (EF2, S12).
 12–13         Sprint 2: descubrir y sincronizar   HU06, HU07, HU08, HU10, HU12, HU13; API y                Pruebas de duplicación aprobadas.
                                                   PostgreSQL.
 14–15         Sprint 3: administrar y medir       HU14, HU15, HU16, HU17, HU18, HU19; pruebas de           Sin defectos bloqueantes; ES2 en
                                                   carga, seguridad y usabilidad.                           S14.
 16            Cierre                              HU20 si existe capacidad; correcciones, manuales, plan   Demostración y defensa.
                                                   de implementación y presentación.

Si un sprint no alcanza su objetivo, se retiran primero las historias S y C y se conserva el núcleo M. Si el
núcleo no cabe en el calendario, el equipo acordará una nueva línea base con el académico guía antes de
comprometer la entrega.

6.3 Equipo de trabajo
Todos los integrantes participan en análisis, desarrollo, pruebas y documentación. El liderazgo académico
rota según la guía de la asignatura: Juan Jara en S1–S5, Daniel Beltran en S6–S10 y Gerald Salazar en S11–
S16. La distribución de responsabilidades técnicas se presenta en la Tabla 18 y la matriz RACI en la Tabla 19.

Tabla 18. Responsabilidades principales
 Integrante                Responsabilidad principal                                             Respaldo cruzado
 Juan Jara                 Aplicación móvil: navegación, mapa, lector QR, persistencia           Gerald revisa la experiencia de usuario;
                           local en SQLite y cola de sincronización.                             Daniel revisa el contrato de datos.

 Integrante                Responsabilidad principal                                            Respaldo cruzado
 Daniel Beltran            API FastAPI, modelo en PostgreSQL, sincronización                    Juan revisa la integración; Gerald revisa
                           idempotente, contenedores Docker y respaldos.                        seguridad y evidencias.
 Gerald Salazar            Experiencia de usuario y contenidos, panel SQLAdmin e                Juan revisa los flujos; Daniel revisa accesos
                           indicadores, aseguramiento de calidad y trazabilidad                 y consultas.
                           documental.

Tabla 19. Matriz RACI
 Actividad                                         Juan          Daniel          Gerald          Centro         TI           Docente
 Diagnóstico y requerimientos                      R             R               A/R             C              C            C
 Arquitectura y modelo de datos                    C             A/R             R               I              C            C
 Aplicación móvil                                  A/R           C               R               I              I            I
 API, base de datos y sincronización               R             A/R             C               I              C            I
 Contenidos y desafíos                             R             I               R               A              I            C
 Panel e indicadores                               C             R               A/R             C              I            I
 Pruebas y evidencias                              R             R               A/R             C              I            I
 Autorización del entorno en el centro             I             R               C               C              A            I
 Entregas académicas                               R             R               R               I              I            A

R: ejecuta; A: responde por el resultado o lo aprueba; C: es consultado; I: es informado. Cada actividad
tiene una única A. La aprobación de contenidos corresponde al centro y la autorización de infraestructura,
al área de TI.

6.4 Plan de recursos
La capacidad de trabajo es de 12 horas semanales por estudiante durante 16 semanas: 3 × 12 × 16 = 576
horas. La Tabla 20 detalla los recursos y su disponibilidad, y la Tabla 21 el presupuesto.

Tabla 20. Recursos requeridos
 Recurso                          Detalle y uso                                                       Situación
 Personas                         Tres estudiantes; contraparte y especialistas de Colbún para        Equipo disponible; dedicación de la
                                  revisiones.                                                         contraparte por acordar.
 Computadores                     Tres equipos con Windows, Node.js, Python, Docker y editor          Aportados por el equipo.
                                  de código.
 Dispositivos de prueba           Un teléfono Android y un iPad con iPadOS 16.4 o superior,           Aportados por el equipo.
                                  con Expo Go.
 Software y servicios             React Native, Expo, FastAPI, PostgreSQL, SQLAdmin, Git y            Sin costo previsto; condiciones por
                                  GitHub (código abierto o planes gratuitos); EAS Build según su      verificar al usarlos.
                                  plan gratuito.
 Infraestructura de               Notebook del equipo con Docker Compose en red local.                Disponible.
 demostración
 Infraestructura del centro       Servidor local, red interna y autorización de TI.                   Por validar con TI.
 Contenido                        Fichas de especies, textos por estación, desafíos e imágenes        Elaboración del equipo; validación
                                  con licencia.                                                       pendiente.
 Logística                        Visitas al centro para levantamiento, validación y pruebas.         Una visita realizada; tres por
                                                                                                      coordinar.

Los montos son valores de planificación. La tarifa de CLP 8.000 por hora es una valorización interna del
esfuerzo y no representa una remuneración acordada.

Tabla 21. Presupuesto en pesos chilenos
 Concepto                                     Base de cálculo                                   Monto (CLP)           Naturaleza
 Trabajo del equipo                           576 h × 8.000                                     4.608.000             Aporte valorizado
 Uso de computadores propios                  3 equipos × 40.000                                120.000               Aporte valorizado
 Uso de dispositivos de prueba propios        2 dispositivos × 30.000                           60.000                Aporte valorizado
 Traslados al centro                          4 visitas × 25.000                                100.000               Caja
 Códigos QR impresos para pruebas             8 estaciones × 3.000                              24.000                Caja
 Conectividad para pruebas                    4 meses × 5.000                                   20.000                Caja
 Licencias y alojamiento                      Software libre, planes gratuitos y servidor del   0                     Por verificar
                                              centro o notebook
 Subtotal de caja                             100.000 + 24.000 + 20.000                         144.000               Caja
 Contingencia de caja                         15 % × 144.000                                    21.600                Reserva
 Necesidad total de caja                      144.000 + 21.600                                  165.600               Desembolso
 Costo económico total                        4.608.000 + 120.000 + 60.000 + 165.600            4.953.600             Total con aportes

No se incluyen la membresía Apple Developer Program (99 USD anuales), necesaria solo para distribuir la
aplicación a dispositivos iOS de terceros (Apple Inc., s. f.), ni el registro en Google Play, porque la
publicación en tiendas está fuera del alcance. Las horas del personal de Colbún tampoco se valorizan por
falta de antecedentes.
La Tabla 22 registra los riesgos iniciales. La probabilidad (P) y el impacto (I) se valoran de 1 a 5; un puntaje
de 15 o más exige seguimiento semanal.

Tabla 22. Registro de riesgos
 Riesgo                                    P×I             Respuesta                                                         Responsable
 Inexperiencia del equipo con React        4 × 4 = 16      Prototipo técnico de punta a punta en el primer sprint,           Líder de turno
 Native, Expo y FastAPI                                    documentación oficial, programación en pareja y prioridad
                                                           al núcleo M.
 Sobrecarga del equipo o alcance           4 × 4 = 16      Revisión de capacidad en cada planificación; retirar historias    Product Owner
 excesivo                                                  S y C antes de comprometer las M.
 Pérdida o duplicación de eventos          3 × 5 = 15      Transacciones locales, UUID por evento, ON CONFLICT y             Daniel
                                                           pruebas con cortes de conexión.
 Demora en la producción o validación      4 × 3 = 12      Plantilla de contenido por estación, fuentes citadas y            Gerald
 de contenidos                                             contenido sintético rotulado solo para desarrollo.
 Uso de imágenes o textos sin              3 × 4 = 12      Solo imágenes propias o con licencia abierta, con atribución;     Gerald
 autorización                                              revisión de la contraparte.
 Cambio de SDK en Expo Go o demora         2×4=8           Fijar el proyecto en el SDK 58 durante el semestre;               Juan
 de su aprobación en la App Store                          alternativa de development build.
 Sin autorización para usar el servidor    3×3=9           Demostración en notebook con Docker; escenarios de                Daniel
 del centro                                                despliegue alternativos documentados (sección 7.7).
 Barreras de accesibilidad o distracción   3×3=9           Pruebas con usuarios diversos, criterios WCAG y uso en            Gerald
 al caminar                                                puntos de detención.

VII.        Definición de arquitectura TI
       7.1 Estilo arquitectónico y componentes
       La solución adopta una arquitectura cliente-servidor con cliente local-first. El cliente móvil concentra la
       experiencia del visitante y opera de forma autónoma; el servidor es un monolito modular organizado en
       tres capas lógicas (presentación, servicios de aplicación y datos), con módulos de contenidos, sesiones,
       sincronización, indicadores y administración. Las capas lógicas no implican servidores separados: el
       servicio central se ejecuta en contenedores Docker en un único equipo. La Figura 3 muestra los
       componentes y sus comunicaciones.

       Figura 3. Arquitectura lógica de la solución.
       Nota. Elaboración propia. El servidor representado corresponde al escenario de piloto en el centro; en la demostración académica se
       ejecuta en un notebook del equipo (sección 7.7).

       Tabla 23. Componentes y responsabilidades
        Componente                      Tecnología                             Responsabilidad
        Interfaz móvil                  React Native, Expo SDK 58,             Pantallas de inicio, mapa, estación, colección y pasaporte.
                                        TypeScript
        Lógica de dominio               TypeScript                             Reglas de sellos, progreso, insignias y desafíos (RN02 a
                                                                               RN07).
        Lector de códigos               expo-camera                            Lectura de QR e ingreso manual alternativo.
        Persistencia local              expo-sqlite                            Contenido, avance y cola de eventos en transacciones.
        Paquete de contenido            JSON e imágenes en la aplicación       Primera versión disponible sin conexión; se actualiza al haber
                                                                               red.

 Componente                           Tecnología                                Responsabilidad
 API REST                             FastAPI (Python), OpenAPI                 Publicación de contenido, registro de sesiones, recepción
                                                                                idempotente de eventos e indicadores.
 Panel administrativo                 SQLAdmin                                  Gestión de contenido con roles, publicación de versiones y
                                                                                auditoría.
 Base de datos central                PostgreSQL                                Datos de contenido, eventos agregables y auditoría.
 Infraestructura                      Docker Compose                            Despliegue reproducible de API, panel y base de datos.

7.2 Comparación de alternativas
Tabla 24. Alternativas evaluadas y decisión
 Decisión               Alternativa                 Ventajas                                 Limitaciones                          Resultado
 Plataforma móvil       Nativa (Kotlin y Swift)     Acceso completo a la plataforma.         Dos bases de código; iOS requiere     Descartada
                                                                                             Xcode en macOS.
                        Flutter                     Una base de código; buen                 Ejecución y compilación iOS con       Descartada
                                                    rendimiento.                             Xcode, solo en macOS.
                        React Native con Expo       Una base de código en TypeScript;        Dependencia del SDK soportado por     Seleccionada
                                                    pruebas en Android e iPad físicos        Expo Go; distribución iOS requiere
                                                    desde Windows con Expo Go;               cuenta Apple.
                                                    compilación en la nube.
                        Aplicación web progresiva   Sin instalación desde tiendas.           Persistencia y cámara dependen del    Contingencia
                                                                                             navegador.
 Servidor               Monolito modular            Un despliegue; módulos separados;        Escala vertical.                      Seleccionada
                        (FastAPI)                   OpenAPI.
                        Microservicios              Despliegue independiente por             Operación distribuida sin necesidad   Descartada
                                                    servicio.                                demostrada.
 Base de datos          PostgreSQL                  ON CONFLICT, índices parciales, UUID     Requiere aprendizaje del equipo.      Seleccionada
                                                    nativo.
                        MySQL                       Ampliamente difundida.                   Sin índices parciales; INSERT         Descartada
                                                                                             IGNORE oculta errores.
 Panel                  SQLAdmin sobre la API       Reutiliza modelos y autenticación; sin   Personalización visual limitada.      Seleccionada
                                                    otra tecnología.
                        Aplicación web separada     Interfaz a medida.                       Mayor esfuerzo y otro componente      Descartada
                                                                                             que mantener.

La selección prioriza la factibilidad para el equipo y las restricciones del centro. El análisis comparativo
cuantitativo, con criterios ponderados de costo, compatibilidad, curva de aprendizaje, escalabilidad,
soporte y tiempo de implementación, se desarrolla en la Unidad 2 según la Guía 2.2.

7.3 Operación sin conexión y sincronización
   La aplicación incluye la versión publicada del recorrido; al detectar conexión, consulta si existe una
    versión más reciente y la descarga y verifica antes de usarla en nuevas sesiones.
   Cada acción del visitante se guarda junto con su evento de sincronización en una transacción local; el
    evento queda pendiente hasta que el servidor confirma su UUID.
   La sincronización se intenta al recuperar conexión, al abrir la aplicación o a solicitud del visitante, solo
    si este aceptó el envío. Los errores temporales conservan los eventos y los rechazos permanentes se
    informan.
   El servidor valida esquema y versión, recalcula los resultados y descarta duplicados mediante la
    restricción única del UUID.

    El estado de sincronización es independiente del estado del recorrido: una visita completa puede
     tener eventos pendientes de envío.

7.4 Modelo de datos
La Figura 4 presenta el modelo conceptual. Distingue el contenido versionado, administrado en el panel y
distribuido a la aplicación, de los datos anónimos de la visita, generados en el dispositivo. El modelo lógico
con atributos, tipos, claves y diccionario de datos se desarrolla en la Unidad 2.

Figura 4. Modelo conceptual de datos.
Nota. Elaboración propia. PK: clave primaria.

Tabla 25. Reglas de integridad y conservación
 Elemento                        Regla propuesta
 Sesión                          UUID aleatorio generado en el dispositivo, sin nombre ni correo; su credencial solo habilita
                                 operaciones sobre esa sesión.
 Contenido publicado             Inmutable; registra autor, aprobador, fecha y licencia de imágenes. Las correcciones generan una
                                 nueva versión.
 Respuesta a desafío             Índice único parcial sobre sesión y desafío para el primer intento (RN05).
 Evento                          UUID único, carga validada y estado de aceptación o rechazo.
 Datos locales                   Borrado voluntario o automático 7 días después del cierre, con aviso de que se pierden los eventos
                                 no enviados.

 Elemento                         Regla propuesta
 Datos centrales                  Eventos detallados por 30 días; luego se eliminan o se agregan sin posibilidad razonable de
                                  reidentificación.
 Registros operativos             Logs técnicos por 7 días y auditoría administrativa por 90 días, sin respuestas ni credenciales.

Los plazos de conservación son propuestas de minimización y deben ser aprobados por la contraparte.

7.5 Contrato de integración y seguridad
Tabla 26. Interfaces de la API
 Operación                                          Propósito                                         Control principal
 GET /api/v1/recorridos/vigente                     Consultar la versión publicada y su huella        Solo contenido publicado; límite de
                                                    digital.                                          peticiones.
 GET /api/v1/recorridos/{version}/paquete           Descargar el paquete de contenido.                Verificación de integridad por huella
                                                                                                      digital.
 POST /api/v1/sesiones                              Registrar una sesión anónima y emitir una         Consentimiento previo; límite de
                                                    credencial limitada.                              creación.
 POST /api/v1/eventos/lote                          Recibir eventos de una sesión.                    Credencial de sesión; idempotencia por
                                                                                                      UUID; validación de versión.
 DELETE /api/v1/sesiones/{uuid}                     Eliminar los datos de una sesión.                 Credencial de la propia sesión.
 GET /api/v1/admin/indicadores                      Consultar y exportar indicadores agregados.       Autenticación y rol; registro de
                                                                                                      exportación.
 /admin                                             Panel de gestión de contenidos.                   Autenticación, roles editor y publicador,
                                                                                                      auditoría.

Todas las comunicaciones usan HTTPS. La API valida las entradas con modelos tipados, usa consultas
parametrizadas mediante el ORM y aplica control de acceso por rol. Los secretos se mantienen fuera del
código distribuido y en variables de entorno del servidor. Los informes son agregados y no muestran
grupos menores de cinco sesiones.

7.6 Necesidades de integración con otros sistemas
Tabla 27. Verificación de integraciones
 Sistema o ámbito                           Necesidad                                Condición
 Aplicación, API, panel y base de           Integración interna indispensable.       Contrato OpenAPI, JSON en UTF-8, esquema versionado
 datos                                                                               y pruebas de integración.
 Contenido institucional                    Carga manual de material                 Sin acceso automático a repositorios corporativos.
                                            autorizado.
 Identidad corporativa                      Opcional para administradores.           No se presupone inicio de sesión único; se evaluará con
                                                                                     TI.
 Reservas, CRM o ERP                        No requerida.                            No se solicitan datos ni credenciales.
 Redes y sistemas de operación de la        Ninguna.                                 Separación total; sin conectividad hacia sistemas de
 central                                                                             control.

La verificación concluye que la solución requiere integración solo entre sus propios componentes. La
compatibilidad con sistemas corporativos queda condicionada al inventario y aprobación del área de TI.

7.7 Despliegue, continuidad y transferencia
Tabla 28. Escenarios de despliegue
 Escenario                    Infraestructura                                                          Uso
 A. Demostración académica    Notebook del equipo con Docker Compose (API, panel y PostgreSQL)         Evaluaciones de la asignatura:
                              en red local; teléfono Android e iPad con Expo Go en la misma red.       funcionamiento en línea, sin
                                                                                                       conexión y sincronización al
                                                                                                       reconectar.
 B. Piloto en el centro       Servidor local del centro con los mismos contenedores; panel en la red   Uso con visitantes, sujeto a
 (propuesto)                  interna. Para sincronizar desde fuera del recinto, TI debe publicar la   autorización de TI y de la
                              API por HTTPS o habilitar una red de invitados aislada. Distribución     contraparte.
                              Android mediante APK o equipos del centro.
 C. Alternativa en la nube    Servidor virtual contratado por Colbún con los mismos contenedores.      Si TI no autoriza exponer el
                                                                                                       servidor local.

Se mantendrán entornos separados de desarrollo, pruebas y demostración, con datos sintéticos rotulados
fuera de un eventual piloto. La entrega incluirá configuración reproducible, migraciones de base de datos,
manual de respaldo y restauración, registro de cambios y procedimiento de reversión. Ante una falla del
servidor, las sesiones continúan en los dispositivos y el personal mantiene el recorrido presencial.

VIII.        Reconocimiento de arquitectura empresarial
        8.1 Tipo de organización y estructura
        Colbún es una organización corporativa de gran tamaño, con gobierno corporativo, gerencias funcionales y
        equipos de operación en sus centrales. Para este proyecto son relevantes las funciones de comunidades,
        TI, ciberseguridad y revisión legal. La Figura 5 conserva las relaciones publicadas en el organigrama de la
        Memoria Integrada 2025 y representa con línea discontinua la coordinación propuesta para el proyecto
        (Colbún, 2026b, p. 222).

        Figura 5. Extracto organizacional y coordinación propuesta.
        Nota. Adaptado del organigrama de Colbún (2026b, p. 222). No representa todas las gerencias. Línea continua: relación publicada; línea
        discontinua: relación operativa propuesta.

        El equipo de estudiantes no forma parte de la estructura corporativa. Se relacionará con una contraparte
        operativa del centro para requerimientos y contenidos, y con responsables de TI para el entorno de
        despliegue. El patrocinio, la titularidad de los activos y la responsabilidad de mantenimiento deberán
        formalizarse antes de cualquier continuidad del servicio.

        8.2 Compatibilidad entre negocio, datos, aplicaciones y tecnología
        Tabla 29. Arquitectura empresarial actual y diseño compatible
         Dominio                Situación conocida                                     Diseño compatible
         Negocio                Centro con ocho estaciones, siete autoguiadas,         Complementa la visita autoguiada y guiada sin
                                atendido por guías; público escolar, familiar y        reemplazar la atención presencial.
                                turístico.
         Organización           Funciones corporativas de comunidades, TI y            Separa la aprobación de contenidos (centro) de la
                                ciberseguridad identificadas; contraparte operativa    autorización técnica (TI).
                                por designar.
         Datos                  Contenidos públicos y guía de aves disponibles; sin    Contenido versionado con fuentes; datos de visita
                                registro de participación por estación.                anónimos y mínimos.
         Aplicaciones           Sin inventario de software del centro.                 API y exportación CSV como únicos puntos de
                                                                                       intercambio.

 Dominio           Situación conocida                                     Diseño compatible
 Tecnología        Red interna de fibra y wifi con portal de acceso, no   Cliente local-first; servicio en contenedores
                   pública; servidor local; señal móvil débil.            desplegable en el servidor local o en la nube.
 Seguridad         Empresa de servicio esencial (Ley 21.663) con          Aislamiento de redes de operación, HTTPS, roles,
                   sistemas de gestión certificados.                      auditoría y controles OWASP MASVS.

8.3 Impactos y decisiones éticas
La aplicación busca facilitar el aprendizaje, hacer visible el avance y aportar datos agregados para mejorar
los contenidos. Para reducir riesgos de exclusión, competencia y seguimiento innecesario, su uso es
voluntario, la atención presencial se mantiene, no existen rankings ni recompensas económicas y el acceso
al centro no depende de entregar datos. El tratamiento de datos se informa en la aplicación y requiere
aceptación revocable.
Los contenidos serán elaborados por el equipo a partir de fuentes citadas, como la guía de aves del
embalse y las publicaciones de Colbún y SERNATUR. Todo texto, incluido el redactado con apoyo de
herramientas de inteligencia artificial, será verificado contra sus fuentes, y solo se publicará como
información oficial después de la revisión de la contraparte. Las imágenes serán propias o con licencia que
permita su uso, con la atribución correspondiente. Las pruebas se realizarán con adultos que acepten
participar y no registrarán rostros, conversaciones ni ubicación precisa. No se cargarán datos reales de
visitantes en cuentas personales ni en servicios externos de inteligencia artificial.

IX.       Conclusiones
      Pasaporte Digital Visitante Angostura responde a una necesidad concreta del Centro de Visitantes:
      acompañar un recorrido mayoritariamente autoguiado, en un recinto con escasa conectividad, y dejar un
      registro útil tanto para el visitante como para el centro. Esta versión de la formulación alinea el alcance con
      lo solicitado en el documento de contexto (mapa, contenido por estación, especies, progreso e insignias),
      incorpora la información obtenida en la visita al centro y expresa los requerimientos como historias de
      usuario con criterios de aceptación verificables.
      La decisión técnica central es la arquitectura local-first: la experiencia completa del visitante ocurre en el
      dispositivo y el servidor solo distribuye contenido y recibe datos anónimos cuando hay conexión. El cambio
      a React Native con Expo responde a una restricción verificable, el desarrollo de iOS desde Windows sin
      equipos Mac, y la elección de PostgreSQL responde a las reglas de negocio de unicidad e idempotencia.
      Ambas decisiones están sustentadas en documentación oficial.
      El principal riesgo del proyecto no es tecnológico sino de ejecución: el equipo trabajará por primera vez con
      este conjunto de tecnologías y con un calendario ajustado. Por ello, la planificación concentra el primer
      sprint en un flujo mínimo de punta a punta y prioriza estrictamente las historias indispensables. Quedan
      pendientes la validación de contenidos, del servidor local y de las políticas de TI con la contraparte. Como
      líneas de profundización futuras se proponen el soporte multilenguaje para turistas extranjeros, un modo
      para delegaciones escolares con actividades por curso y un estudio del efecto del pasaporte sobre el
      aprendizaje duradero, que excede el alcance de este proyecto.

X.       Referencias bibliográficas
     Apple Inc. (s. f.). Membership details. Apple Developer. Recuperado el 28 de octubre de 2026, de

             https://developer.apple.com/programs/whats-included/

     Biblioteca del Congreso Nacional de Chile. (1999). Ley 19.628 sobre protección de la vida privada.

             https://www.bcn.cl/leychile/navegar?idNorma=141599

     Biblioteca del Congreso Nacional de Chile. (2024). Ley 21.719 que regula la protección y el tratamiento

             de los datos personales y crea la Agencia de Protección de Datos Personales.

             https://www.bcn.cl/leychile/navegar?idNorma=1209272

     Brooke, J. (1996). SUS: A “quick and dirty” usability scale. En P. W. Jordan, B. Thomas, B. A.

             Weerdmeester e I. L. McClelland (Eds.), Usability evaluation in industry (pp. 189–194). Taylor &

             Francis.

     Colbún. (2024, 5 de diciembre). [Comunicado de prensa sobre los diez años de la Central Angostura].

             https://colbun.cl/docs/default-source/noticias/2024/diciembre/05/cp-10-anos-central-

             angostura.pdf

     Colbún. (2026a, marzo). [Presentación a inversionistas en Andean Conference].

             https://colbun.cl/docs/default-source/documentos-inversionistas/presentaciones/2026/andean-

             conference-lv-presentation---mar26.pdf

     Colbún. (2026b). Memoria integrada 2025. https://www.colbun.cl/docs/default-source/memorias-

             anuales/memoria-integrada-colb%C3%BAn-2025.pdf

     Colbún. (s. f.-a). Corporate profile. Recuperado el 28 de octubre de 2026, de

             https://colbun.cl/en/corporate/investors/company-profile/corporate

     Colbún. (s. f.-b). Acknowledgements. Recuperado el 28 de octubre de 2026, de

             https://colbun.cl/en/corporate/about-us/acknowledgements

Colbún. (s. f.-c). Propósito y valores. Recuperado el 25 de septiembre de 2026, de

        https://www.colbun.cl/corporativo/quienes-somos/proposito-y-valores

Deterding, S., Dixon, D., Khaled, R. y Nacke, L. (2011). From game design elements to gamefulness:

        Defining “gamification”. En Proceedings of the 15th International Academic MindTrek Conference

        (pp. 9–15). ACM. https://doi.org/10.1145/2181037.2181040

Expo. (2026a, 15 de octubre). Expo SDK 58. https://expo.dev/changelog/sdk-58

Expo. (2026b, mayo). Expo Go and the App Store in May 2026. https://expo.dev/changelog/expo-go-and-

        app-store-may-2026

Expo. (s. f.-a). Camera. Expo Documentation. Recuperado el 28 de octubre de 2026, de

        https://docs.expo.dev/versions/latest/sdk/camera/

Expo. (s. f.-b). SQLite. Expo Documentation. Recuperado el 28 de octubre de 2026, de

        https://docs.expo.dev/versions/latest/sdk/sqlite/

Expo. (s. f.-c). Reference: SDK 58. Expo Documentation. Recuperado el 28 de octubre de 2026, de

        https://docs.expo.dev/versions/v58.0.0

FastAPI. (s. f.). Features. Recuperado el 25 de septiembre de 2026, de

        https://fastapi.tiangolo.com/features/

Flutter. (s. f.). Set up iOS development. Recuperado el 28 de octubre de 2026, de

        https://docs.flutter.dev/platform-integration/ios/setup

Guía de identificación de aves del Embalse Angostura [Guía de campo]. (s. f.).

Guerrero Olivos. (2026, septiembre). [Documento informativo sobre el proyecto de ley que busca aplazar

        la entrada en vigencia de la Ley 21.719].

        https://guerrero.cl/wp-content/uploads/2026/09/DOC_-PL-busca-aplazar-LPD.pdf

Ham, S. H. (2013). Interpretation: Making a difference on purpose. Fulcrum Publishing.

International Organization for Standardization e International Electrotechnical Commission. (2024).

        Information technology — Automatic identification and data capture techniques — QR code bar

        code symbology specification (ISO/IEC 18004:2024). https://www.iso.org/standard/83389.html

Jena, J., Dalal, S. y Tishkin, D. (2026). The Idempotency-Key HTTP header field (Internet-Draft draft-ietf-

        httpapi-idempotency-key-header-08). Internet Engineering Task Force.

        https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/

Kleppmann, M., Wiggins, A., van Hardenberg, P. y McGranaghan, M. (2019). Local-first software: You

        own your data, in spite of the cloud. En Proceedings of the 2019 ACM SIGPLAN International

        Symposium on New Ideas, New Paradigms, and Reflections on Programming and Software

        (Onward! ’19). ACM. https://doi.org/10.1145/3359591.3359737

Ley N.º 21.663. (2024, 8 de abril). Ley marco de ciberseguridad. Diario Oficial de la República de Chile.

        https://www.diariooficial.interior.gob.cl/publicaciones/2024/04/08/43820/01/2475674.pdf

Meta Platforms. (s. f.). Introduction. React Native. Recuperado el 28 de octubre de 2026, de

        https://reactnative.dev/docs/getting-started

M’Raihi, D., Machani, S., Pei, M. y Rydell, J. (2011). TOTP: Time-based one-time password algorithm (RFC

        6238). Internet Engineering Task Force. https://www.rfc-editor.org/rfc/rfc6238

Oracle. (s. f.). MySQL 8.4 reference manual: INSERT statement. Recuperado el 28 de octubre de 2026, de

        https://dev.mysql.com/doc/refman/8.4/en/insert.html

OWASP Foundation. (s. f.). OWASP Mobile Application Security Verification Standard (MASVS).

        Recuperado el 25 de septiembre de 2026, de https://mas.owasp.org/MASVS/

PostgreSQL Global Development Group. (s. f.-a). Partial indexes. PostgreSQL Documentation.

        Recuperado el 28 de octubre de 2026, de https://www.postgresql.org/docs/current/indexes-

        partial.html

PostgreSQL Global Development Group. (s. f.-b). INSERT. PostgreSQL Documentation. Recuperado el 28

        de octubre de 2026, de https://www.postgresql.org/docs/current/sql-insert.html

PostgreSQL Global Development Group. (s. f.-c). UUID type. PostgreSQL Documentation. Recuperado el

        28 de octubre de 2026, de https://www.postgresql.org/docs/current/datatype-uuid.html

Sailer, M. y Homner, L. (2020). The gamification of learning: A meta-analysis. Educational Psychology

        Review, 32, 77–112. https://doi.org/10.1007/s10648-019-09498-w

Schwaber, K. y Sutherland, J. (2020). The Scrum Guide: The definitive guide to Scrum: The rules of the

        game. https://scrumguides.org/scrum-guide.html

Servicio Nacional de Turismo. (s. f.). Angostura del Biobío. Chile es TUYO. Recuperado el 28 de octubre de

        2026, de https://chileestuyo.cl/destino/angostura-biobio/

SQLAdmin. (s. f.). SQLAdmin: SQLAlchemy admin for FastAPI and Starlette. PyPI. Recuperado el 28 de

        octubre de 2026, de https://pypi.org/project/sqladmin/

World Wide Web Consortium. (2024, 12 de diciembre). Web Content Accessibility Guidelines (WCAG) 2.2.

        https://www.w3.org/TR/WCAG22/

XI.         Anexos
      Anexo A. Criterios de aceptación de las historias de usuario
      Tabla A1. Criterios de aceptación
       HU          Criterios
       HU01        Dado que la aplicación está instalada, cuando el visitante pulsa «Comenzar recorrido», entonces se crea una sesión anónima
                   con UUID sin solicitar nombre, correo ni RUT.
       HU02        Dado un teléfono en modo avión desde su instalación, cuando se abre la aplicación, entonces todas las estaciones, especies y
                   desafíos de la versión empaquetada están disponibles.
       HU03        Dado un recorrido iniciado, cuando el visitante abre el mapa, entonces cada estación aparece como visitada o pendiente,
                   distinguible por texto o ícono además del color.
       HU04        Ver Tabla 8.
       HU05        Dada una estación habilitada, cuando se abre, entonces se muestran su título, texto, imágenes con texto alternativo y fuente
                   del contenido.
       HU06        Dada una estación con especies asociadas, cuando se registra la visita, entonces esas especies se agregan una sola vez a la
                   colección.
       HU07        Dada una especie en la colección, cuando se abre su ficha, entonces se muestran nombre común y científico, estado de
                   conservación y lugares de observación en el embalse.
       HU08        Dado un desafío, cuando el visitante responde, entonces se muestra si acertó y la explicación; el primer intento queda marcado
                   y los reintentos no modifican los indicadores.
       HU09        Ver Tabla 8.
       HU10        Ver Tabla 8.
       HU11        Dado un recorrido con avance, cuando la aplicación se cierra a la fuerza y se vuelve a abrir, entonces se recupera el 100 % de
                   sellos, especies, respuestas e insignias.
       HU12        Dado el primer inicio, cuando se muestra el aviso de datos, entonces el visitante puede aceptar o rechazar el envío y cambiar su
                   decisión en ajustes; si rechaza, no se envía ningún evento.
       HU13        Ver Tabla 8.
       HU14        Dada una sesión, cuando el visitante solicita el borrado, entonces se eliminan los datos locales y, si existió envío, el servidor
                   confirma la eliminación en 7 días o menos.
       HU15        Dado un usuario sin credenciales válidas, cuando intenta entrar al panel, entonces se rechaza el acceso; tras cinco intentos
                   fallidos el acceso se bloquea temporalmente.
       HU16        Dado un editor autenticado, cuando crea o modifica una estación, especie, desafío o insignia, entonces el cambio queda en
                   borrador y se registra en la auditoría.
       HU17        Ver Tabla 8.
       HU18        Dado un usuario con permiso de lectura, cuando consulta indicadores, entonces ve agregados por estación y periodo, sin grupos
                   menores de cinco sesiones, y puede exportarlos a CSV.
       HU19        Dado el texto del sistema al 200 %, cuando se recorren los flujos críticos, entonces no se pierde contenido ni funciones, y todos
                   los controles tienen etiqueta para el lector de pantalla.
       HU20        Dado un dispositivo compartido, cuando el guía ejecuta el reinicio con confirmación, entonces se eliminan la sesión y el avance
                   local sin afectar el contenido instalado.

      Anexo B. Matriz de trazabilidad
      Tabla B1. Trazabilidad entre necesidades, historias, objetivos y requisitos de calidad
       Necesidad (contexto y diagnóstico)                        Historias                              Objetivo           RNF y verificación
       N1. Saber dónde se está y qué estaciones faltan.          HU03, HU09                             OE3                RNF05, RNF06
       N2. Acceder al contenido de cada estación sin             HU01, HU02, HU04, HU05, HU11           OE3                RNF01, RNF02, RNF07
       conexión.

 Necesidad (contexto y diagnóstico)                       Historias                                    Objetivo          RNF y verificación
 N3. Conservar un registro de especies y contenidos       HU06, HU07                                   OE3               RNF01, RNF12
 descubiertos.
 N4. Incentivar la exploración del recorrido.             HU08, HU10                                   OE3               RNF05
 N5. Entregar al centro información confiable de          HU12, HU13, HU18                             OE4               RNF03, RNF04, RNF10
 uso.
 N6. Publicar solo contenido aprobado.                    HU15, HU16, HU17                             OE4               RNF08
 N7. Proteger la privacidad y asegurar el acceso          HU12, HU14, HU19, HU20                       OE4, OE5          RNF06, RNF09
 universal.

Anexo C. Registro de cambios respecto de la versión 1
Tabla C1. Cambios de la versión 1 (25-09-2026) a la versión 2.0
 Elemento                   Versión 1                         Versión 2.0                                    Motivo
 Plataforma móvil           Flutter, solo Android             React Native con Expo, Android e iOS           Requisito de multiplataforma; desarrollo
                                                                                                             iOS desde Windows.
 Base de datos central      MySQL                             PostgreSQL                                     Índices parciales (RN05), ON CONFLICT y
                                                                                                             UUID nativo.
 Alcance funcional          Quizzes, pasaporte y un           Mapa, contenido, colección de especies,        Alineación con el documento de
                            reconocimiento final              desafíos, progreso e insignias                 contexto del centro.
 Requerimientos             Requisitos funcionales y no       Historias de usuario con criterios de          Retroalimentación formativa del
                            funcionales                       aceptación                                     académico guía.
 Justificación de la        Descripción del sector            Justificación tecnológica (Ley 21.663,         Retroalimentación formativa.
 organización                                                 certificaciones, conectividad)
 Marco teórico              Fuentes parciales                 Proceso de búsqueda documentado y              Retroalimentación formativa.
                                                              fuentes por decisión
 Metodología                Mención a Scrum y Kanban          Solo Scrum                                     Consistencia metodológica.
 Niveles de servicio        Algunos poco medibles             Todos con valor y forma de medición            Retroalimentación formativa.
 Diagnóstico                Basado en fuentes                 Incorpora la visita y la entrevista de         Evidencia de terreno.
                            documentales                      septiembre de 2026
 Contenido                  Sin fuente identificada           Guía de aves y fuentes institucionales         Material disponible no utilizado.
                                                              citadas
 Evaluación con usuarios    Piloto con 20 adultos en el       Pruebas de usabilidad con 8 adultos y          La evaluación de la asignatura es una
                            centro                            piloto como escenario propuesto                demostración; el piloto depende de
                                                                                                             Colbún.
 Seguimiento                Jira                              Jira en la Unidad 1 y Microsoft Planner        Guía 2.1.
                                                              desde la Unidad 2
 Redacción y referencias    Expresiones defensivas y          Redacción académica y referencias              Retroalimentación sumativa.
                            referencias a material            depuradas
                            “proporcionado por el usuario”

Anexo D. Preguntas pendientes para la contraparte y TI
    ¿Quién será la contraparte designada para aprobar contenidos y aceptar las pruebas?
    ¿Cuál es el tema exacto de cada estación y qué función cumple la octava, que no es autoguiada?
    ¿El centro dispone de un conteo de visitas propio, separado del parque, y de su distribución mensual?
    ¿Cuál es el horario de atención del centro y existen periodos de mantenimiento?
    ¿Qué características tiene el servidor local (sistema operativo, capacidad, respaldo) y puede alojar
     contenedores?
    ¿Es posible publicar la API por HTTPS hacia internet o habilitar una red de invitados aislada?

 ¿Exige TI un motor de base de datos, un proveedor de nube o un mecanismo de autenticación
  determinado?
 ¿Qué políticas internas aplican al uso de imagen institucional, contenidos y datos de visitantes?
 ¿Puede el centro facilitar dispositivos para visitantes sin la aplicación instalada?
 ¿Se autoriza medir la señal móvil por estación y realizar pruebas de usabilidad en el recinto?
```
