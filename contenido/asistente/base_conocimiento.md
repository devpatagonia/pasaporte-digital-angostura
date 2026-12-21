# Base de conocimiento del asistente del Centro de Visitantes Angostura

Generado automáticamente (npm run asistente:base). No editar a mano: se corrige en el contenido de la app y se vuelve a generar.

## Sobre el Centro y el Pasaporte Digital

- El Centro de Visitantes Angostura es de Colbún S.A. y está en el destino Angostura del Biobío, entre las comunas de Santa Bárbara y Quilaco (región del Biobío).
- El Pasaporte Digital Visitante Angostura es una aplicación móvil que acompaña la visita. En cada estación se escanea un código QR (o se escribe el código, por ejemplo EST-03 o 3), se lee el contenido, se descubren especies, se responde un desafío y se gana un sello.
- El recorrido tiene 8 estaciones: las 7 primeras son autoguiadas y la octava, el Tour de la Energía, es guiada por el personal del Centro. El recorrido orientativo dura unos 20 minutos.
- La app funciona sin conexión a internet. Los datos de la visita son anónimos; solo se envían al servicio central si el visitante lo acepta. El uso de la app es voluntario.
- Avatar opcional: para no perder el avance al cambiar de teléfono o reinstalar la app, el visitante puede crear un avatar del pasaporte. No pide nombre, correo ni teléfono: el apodo lo genera la app (por ejemplo «Huala del Biobío 4821») y la llave es un código de recuperación. Solo se guarda en la nube una copia del avance del juego. Es voluntario y sin avatar la app funciona igual.
- La app está en español y en inglés: el idioma se elige en la Bienvenida o en Ajustes (Español / English).
- Acertar un desafío no es requisito para avanzar. Solo el primer intento de cada desafío cuenta para las estadísticas.
- Contacto del Centro de Visitantes: teléfono 43 2524767, correo cdv@parqueangostura.cl, sitio www.angosturadelbiobio.cl.
- Aviso del contenido: Contenido basado en fuentes públicas, pendiente de validación del Centro de Visitantes.

## Cómo usar la aplicación (guía de pantallas y funciones)

Usa esta guía cuando pregunten cómo se usa la app, qué es o para qué sirve una sección, botón o función. Explica en pasos cortos y nombra los botones tal como aparecen.

### Primeros pasos
- Bienvenida: el botón «Comenzar recorrido» crea una visita anónima (sin nombre, correo ni datos personales).
- Si el visitante ya tenía un pasaporte con avatar (en otro teléfono o antes de reinstalar), en la Bienvenida toca «Ya tengo un pasaporte» para recuperarlo con su código (ver «Tu avatar: guardar y recuperar el pasaporte»).
- Aviso de datos: se elige «Acepto enviar datos anónimos» o «Prefiero no enviar». Con cualquiera de las dos la app funciona igual, y la decisión se puede cambiar en Ajustes.
- La barra inferior tiene cinco pestañas: Mapa, Colección, Escanear (el botón hexagonal del centro), Pasaporte y Ajustes.

### Mapa
- Muestra el avance («N de 8 sellos») y un selector con dos vistas: Mapa y Estaciones.
- Vista Mapa: el plano oficial del destino Angostura del Biobío con los atractivos numerados de Santa Bárbara y Quilaco (se tocan para ver su detalle), la leyenda de servicios y las principales festividades. El botón «Guía de servicios» abre alojamiento, comida, guías y otros servicios con teléfonos y buscador; el botón «Filtros» despliega un menú para filtrar por comuna y categoría (muestra cuántos filtros hay activos y trae «Quitar filtros»).
- Vista Estaciones: la lista de las 8 estaciones con su estado (Siguiente, Pendiente, Sello obtenido, Completada). Tocar una estación con sello la abre; una pendiente explica cómo obtener su sello.

### Escanear e Ingresar código
- Escanear abre la cámara: se apunta al código QR del panel de la estación y la estación se abre sola, sin internet.
- Si la cámara no funciona o no se dio permiso, el botón «Ingresar código» permite escribir el código del panel, por ejemplo EST-04 o solo 4.
- Al abrir una estación por primera vez se gana su sello y sus especies se agregan a la Colección.

### Estación
- Muestra el contenido de la estación, sus especies (se tocan para abrir la ficha) y su estado.
- Las estaciones 1 a 7 tienen un desafío: botón «Responder desafío». La estación 8, el Tour de la Energía, es guiada por el personal del Centro y no tiene desafío.
- Una estación con desafío queda completada (★) al superar una ronda del desafío. Acertar todo no es obligatorio.

### Desafío: la ronda «Travesía del Biobío»
- Se elige un modo y cuántas preguntas responder (5, 10, 15 o 20). La primera pregunta es siempre el desafío oficial de la estación; las demás son de la misma estación.
- Modos: Explorador (5 gotas, 2 comodines, empieza con preguntas fáciles), Guardaparques (3 gotas, 1 comodín, nivel medio) y Experto (2 gotas, sin comodines, preguntas difíciles).
- Gotas: son las vidas de la ronda. Cada respuesta incorrecta resta una gota. Si se acaban, la ronda no se supera: se puede «Intentar de nuevo» o «Seguir como práctica».
- Corriente: 3 aciertos seguidos devuelven una gota (el teléfono vibra con una ola).
- Dificultad adaptable: 2 aciertos seguidos suben el nivel y un error lo baja.
- Repaso: una pregunta fallada vuelve más adelante; acertarla devuelve media gota.
- Plumas de la Travesía: al superar una ronda se gana 1 pluma, otra si se termina con la mitad o más de las gotas y otra si no hubo errores (máximo 3 por estación). El Pasaporte guarda la mejor marca de cada estación y el total, por ejemplo «7 de 21 plumas».
- Comodines del parque: «Binoculares» descarta una opción incorrecta y «Pista» muestra una pista del guía. Hay 2 por ronda en Explorador, 1 en Guardaparques y ninguno en Experto. No restan plumas.
- Solo el primer intento del desafío oficial cuenta para las estadísticas; los demás intentos son práctica.

### Pasaporte
- Muestra el porcentaje del recorrido, los sellos de las 8 estaciones (Obtenido, Completada, Siguiente o Pendiente), las insignias ganadas y por ganar con su progreso, y las Plumas de la Travesía.
- Tocar un sello obtenido abre su estación.
- Gran Travesía: se desbloquea al superar la ronda de las 7 estaciones con desafío. Son 20 preguntas de todo el recorrido, y primero vuelven las que se fallaron antes. Superarla da la insignia «Guardián del Biobío» y el diploma con honores.
- Diploma: con todas las estaciones completadas aparece «Ver mi diploma» en el Pasaporte. Si además se supera la Gran Travesía, el diploma queda «Con honores».
- Insignias: se ganan solas al cumplir su condición (por ejemplo visitar estaciones, descubrir especies, superar rondas o juntar plumas). Son digitales, sin valor y sin rankings.

### Colección y Guía de aves
- Colección: las especies de flora y fauna descubiertas al visitar las estaciones, con filtro Flora o Fauna. Las no descubiertas aparecen como «Por descubrir» e indican qué estación visitar. Tocar una descubierta abre su ficha.
- El botón «Guía de aves del embalse», en la estación 3 «Fauna local», abre las 100 aves del embalse Angostura con buscador, filtro por grupo y ficha con foto.

### Tu avatar: guardar y recuperar el pasaporte
- Para qué sirve: guardar el avance (sellos, especies, insignias, rondas, plumas y Gran Travesía) en la nube y recuperarlo si se pierde, se cambia o se reinstala el teléfono. Es opcional y no usa datos personales. Crearlo, respaldarlo y recuperarlo necesita internet.
- Crear: en el Pasaporte, tarjeta «Tu avatar» → «Crear mi avatar». Se elige un ícono (huala, garza, martín pescador, perdiz, turca o yeco) y un apodo generado («Otro nombre» propone otro), se acepta el aviso de qué se guarda y se toca «Crear mi avatar».
- Código de recuperación: al crearlo la app muestra una vez un código de 16 letras y números (por ejemplo ABCD-EFGH-JKMN-PQRS) y su código QR. Es la única llave del pasaporte: hay que guardarlo fuera del teléfono, con una captura o con «Guardar o enviar la imagen» (Fotos, WhatsApp o correo), y marcar «Ya guardé mi código». Si se pierde el código, no se puede recuperar el pasaporte. Después se puede volver a ver en Ajustes con «Ver mi código».
- Autoguardado: no hay que respaldar a mano. La app respalda sola al crear el avatar, al abrir la app y después de cada visita, ronda o Gran Travesía; sin internet lo reintenta cada minuto. La tarjeta muestra «Último respaldo» y el botón «Respaldar ahora» por si se quiere forzar.
- Recuperar en otro teléfono o tras reinstalar: Bienvenida → «Ya tengo un pasaporte» → escribir el código, «Escanear mi código» (con la cámara, por ejemplo apuntando a la imagen del código en otro teléfono) o «Leer desde una foto» (una captura guardada en la galería) → «Buscar mi pasaporte» → confirmar con «Sí, es mi pasaporte». El avance vuelve completo.
- Dos teléfonos con el mismo pasaporte: manda el último que lo recuperó. El teléfono anterior deja de respaldar y avisa; para seguir en él hay que recuperar el pasaporte otra vez.
- Borrar: en Ajustes, «Borrar mi avatar de la nube» elimina el avatar y su copia del avance del servidor.
- Sin avatar, el avance queda solo en el teléfono: si se borra la app o se pierde el teléfono, ese avance no se puede recuperar.

### Ajustes
- Muestra si se decidió enviar datos anónimos, cuántos datos quedan por enviar y el botón «Enviar ahora»; «Cambiar mi decisión» permite cambiarla.
- «Borrar mis datos de este teléfono» borra la visita actual (avance, respuestas e insignias).
- Idioma: Español o English.
- «Tu avatar» (si se creó uno): «Ver mi código» y «Borrar mi avatar de la nube».
- También muestra la versión de la app y del contenido.

### Este asistente
- Es la burbuja de la esquina inferior derecha. Necesita internet; el resto de la app funciona sin conexión.
- Responde sobre el Centro, el recorrido, la app y el destino. «Buscar en la web» busca una vez en internet, y se puede adjuntar una foto con el botón de imagen. No escribas datos personales.
- Modo voz: el botón «Conversar por voz», dentro del asistente, permite conversar hablando, como una audioguía y sin tocar la pantalla. El asistente escucha, responde en voz alta con una voz natural (si esa voz no está disponible en ese momento, con la voz del teléfono) y vuelve a escuchar. En «Voz de la respuesta» eliges la voz: «Cálida», «Amigable», «Animada» o «Del teléfono»; la app la recuerda y, si la voz elegida no está disponible, responde con la del teléfono y lo avisa. Se puede silenciar el micrófono, interrumpir la respuesta o terminar. Necesita internet y permiso de micrófono. La voz se envía para entender la pregunta y no se guarda; las preguntas y respuestas quedan también en el chat.

## Estaciones del recorrido

### EST-01 · Ciclo de la vida (autoguiada)
Tema: El agua y el ciclo de la vida
El agua que ves en el embalse llegó hasta aquí como lluvia y nieve en la cordillera. El Biobío nace en la laguna Galletué y recibe las aguas del lago Icalma, cerca del límite con Argentina; con 380 kilómetros es el segundo río más largo de Chile y su cuenca es la tercera más grande del país. Al derretirse la nieve, el agua baja por esteros y ríos, pasa junto a Quilaco y Santa Bárbara y llega al embalse. Una parte se evapora con el sol, forma nubes y vuelve a caer: es el ciclo del agua. En su camino, el agua sostiene bosques, humedales, aves y peces, y también a las personas que viven junto al río. Cuidar el agua es cuidar todo lo que vive gracias a ella.
Especies de esta estación: Pitra, Huala.
Fuente: Wikipedia, Río Biobío (CC BY-SA 4.0); USGS, Escuela de Ciencias del Agua, «El ciclo del agua» (dominio público).

### EST-02 · Flora local (autoguiada)
Tema: Árboles nativos del Arboretum
En la ribera sur del Biobío, en Quilaco, está el Arboretum del Parque Angostura: 4,2 hectáreas donde se plantaron cerca de 2.000 árboles nativos. Allí crecen roble, raulí, coihue, ciprés de la cordillera, guindo santo, pitra y corcolén. Un sendero interpretativo de 350 metros permite recorrerlo y aprender a reconocerlos. El Arboretum nació como un compromiso ambiental de la Central Angostura para conservar la flora local, y se inauguró el 26 de octubre de 2017.
Especies de esta estación: Roble, Raulí, Guindo santo, Corcolén, Ciprés de la cordillera, Coihue.
Fuente: Diario Concepción, 26/10/2017.

### EST-03 · Fauna local (autoguiada)
Tema: Aves y animales silvestres del entorno
El embalse y sus alrededores son refugio para muchas aves: los monitoreos de 2017 a 2020 registraron 93 especies en el parque, y la primera Guía de Aves del embalse Angostura ya suma más de 100. Tres solo viven en Chile: la perdiz chilena, la turca y el churrín del norte. Cámaras en un sector protegido del embalse permiten verlas desde este centro sin molestarlas. En la precordillera también viven mamíferos como el puma, el zorro, el chingue, el pudú y el coipo, entre los reptiles están la lagartija tenue y la culebra de cola larga, y en los ríos hay peces nativos como el bagre grande y el puye; Colbún monitorea periódicamente los peces del embalse. Observa en silencio, a distancia y sin alimentar a los animales.
Especies de esta estación: Perdiz chilena, Turca, Churrín del norte, Cormorán yeco, Garza grande.
Fuente: Angostura del Biobío, Parque Angostura; Colbún, 10 años de Central Angostura (2024); 1ª Guía de Aves del embalse Angostura; Wikipedia, Santa Bárbara (Chile), «Flora y fauna» (fuente secundaria).

### EST-04 · Proyecto hidroeléctrico (autoguiada)
Tema: Cómo se construyó y cómo genera energía la Central Angostura
La Central Angostura usa la fuerza del agua de los ríos Biobío y Huequecura. Su estudio ambiental se aprobó en 2009 y las obras partieron en febrero de 2010: los dos primeros años se repusieron caminos y se excavaron túneles, y luego se levantaron la presa y la caverna de máquinas, de 59 metros de alto y 177 de largo, la más grande del país al inaugurarse. Trabajaron más de 4.000 personas; en promedio, el 34 % era de Santa Bárbara y Quilaco. Opera desde 2014, con tres turbinas Francis, y hoy tiene 323,8 MW; su generación media anual alcanza para unos 180.000 hogares. Su embalse, de 641 hectáreas, es de mínima regulación: su nivel varía muy poco, lo que reduce los efectos sobre el río.
Fuente: El Dínamo, «Colbún inaugura Central Angostura» (08/07/2014); Colbún, 10 años de Central Angostura (2024); MCH, «Colbún pone a operar Angostura» (2014).

### EST-05 · Comuna de Quilaco (autoguiada)
Tema: Historia, identidad y tradiciones de Quilaco
Quilaco está en la ribera sur del Biobío. Antes de la misión vivieron aquí alfareros del complejo Pitrén, a quienes los pueblos mapuche y pehuenche consideran sus ancestros. Su nombre tendría origen mapuche: una teoría lo asocia a la confluencia de ríos y otra a quila y ko, «agua de quila». El pueblo creció en torno a la misión Purísima Concepción de Quilaco, fundada en 1760 por el franciscano Juan Matud en tierras del lonco Mallacán. La comuna no tiene una gran fiesta común: sus tradiciones viven en cada localidad, con ferias costumbristas como la Fiesta de la Cereza en Loncopangue y la Fiesta del Chivo en Piñiquihue, la Cruz de Mayo, la artesanía en lana y madera, la miel y tradiciones ganaderas como la doma de caballos.
Fuente: Hispanopedia y Wikipedia, Quilaco (fuentes secundarias); Municipalidad de Quilaco, Plan Municipal de Cultura 2026-2030 (Red Cultura).

### EST-06 · Comuna de Santa Bárbara (autoguiada)
Tema: Historia, patrimonio e identidad de Santa Bárbara
Los pehuenches llamaban a este lugar valle de Nelkewe. Santa Bárbara nació como un fuerte en 1756, en la ribera norte del Biobío, y el pueblo se fundó en 1758. Fue un punto clave de la antigua frontera: la guerra de la Independencia la dejó despoblada en 1819 y quemada en 1821, y se repobló desde 1833. Cada 4 de diciembre, peregrinos de todo el país llegan a su santuario, el único de Chile dedicado a Santa Bárbara. Es conocida como Capital Nacional de la Miel, tiene una Oficina Municipal de la Miel desde 2016 y en febrero celebra el Festival de la Miel. En 2024, estudiantes de la comuna presentaron Ül, un repertorio de cantos pewenche que transmite saberes ancestrales.
Fuente: Wikipedia, Santa Bárbara (Chile) (fuente secundaria); Ministerio de las Culturas, lanzamiento de Ül, repertorio de cantos pewenche (09/12/2024).

### EST-07 · Destino turístico (autoguiada)
Tema: Qué visitar en el Parque Angostura
El Parque Angostura recibe más de 130.000 visitas al año. Empieza en el Centro de Visitantes, desde donde hay acceso directo al Mirador Central Angostura. Ofrece dos playas de libre acceso a orillas del embalse, una en Quilaco y otra en Santa Bárbara, que abren entre el 15 de diciembre y el 15 de marzo. También tiene el mirador Huequecura, con vista al embalse y al muro, el sendero Huequecura de 400 metros para observar flora y fauna, el Arboretum y la zona de avistamiento de aves. Antes de salir, revisa los horarios de cada lugar.
Especies de esta estación: Martín pescador.
Fuente: Angostura del Biobío, Parque Angostura, Centro de Visitantes y Playas de libre acceso; Colbún, 10 años de Central Angostura (2024).

### EST-08 · Tour de la Energía (guiada por el personal)
Tema: Cierre guiado y visita a la represa
Aquí termina el recorrido autoguiado. Desde esta estación, un guía del parque acompaña al grupo a conocer las instalaciones de la central y su represa, y responde sus preguntas. Revisa tu pasaporte: verás los sellos y las insignias que obtuviste.
Fuente: Chile es TUYO, Centro de Visitantes.

## Especies

- Pitra (Myrceugenia exsucca), flora. Árbol pequeño siempreverde, a veces con forma de arbusto. Le gusta el agua: crece en pantanos, humedales y terrenos anegados de Chile y Argentina. Su fruto es una baya pequeña, de color entre amarillo y anaranjado, comestible y de sabor dulce. También se le llama petra o pitrilla. Dónde se observa: Arboretum del Parque Angostura.
- Huala (Podiceps major), fauna. Ave buceadora de pico largo y puntiagudo, ojos rojos, cabeza gris con copete negro y cuello castaño rojizo. Vive en lagos, lagunas, embalses y esteros. Su nombre viene del mapudungun «wala». Dónde se observa: Embalse.
- Roble (Nothofagus obliqua), flora. Árbol que pierde sus hojas en otoño y puede alcanzar 50 metros. Sus hojas tienen ondulaciones y borde aserrado. De joven se le llama hualle y de adulto pellín, de madera rojiza. En sus ramas crece el digüeñe, un hongo comestible muy conocido. Dónde se observa: Arboretum del Parque Angostura.
- Raulí (Nothofagus alpina), flora. Árbol caducifolio de tronco recto y corteza grisácea agrietada, que puede llegar a 45 metros. Sus hojas muestran venas muy marcadas y un borde ondulado. Su madera es de tono rosado. Crece en bosques de Chile y Argentina, y puede formar híbridos con el roble. Dónde se observa: Arboretum del Parque Angostura.
- Perdiz chilena (Nothoprocta perdicaria), fauna. Ave endémica de Chile, de unos 30 centímetros y sin cola visible. Es marrón con manchas negras, garganta blanca y patas amarillas. Vive en pastizales, matorrales y campos de cultivo, donde su color la ayuda a pasar inadvertida. La hembra es algo más grande que el macho. Dónde se observa: Zona de avistamiento de aves.
- Turca (Pteroptochos megapodius), fauna. Ave endémica de Chile, de unos 23 centímetros, con ceja y mejilla blanquecinas y patas negras de uñas largas. Corre con la cola levantada por laderas rocosas con matorral. Su canto, una serie de notas que bajan, suena como una botella de agua al vaciarse. Dónde se observa: Zona de avistamiento de aves.
- Cormorán yeco (Nannopterum brasilianum), fauna. Ave acuática casi negra, de cola larga, con un parche amarillo castaño en la garganta; suele curvar el cuello en forma de S. Vive en costas y aguas continentales de América y come sobre todo peces pequeños. Dónde se observa: Embalse.
- Garza grande (Ardea alba), fauna. Garza blanca, alta y esbelta, de 80 a 105 centímetros, con pico amarillo y patas negras. Vuela con el cuello recogido y lo estira al caminar. Vive en humedales de gran parte del mundo. Dónde se observa: Orillas del embalse.
- Guindo santo (Eucryphia glutinosa), flora. Arbusto o árbol pequeño endémico de Chile, de hasta unos 10 metros. Sus hojas verde oscuro y brillantes se vuelven rojas en otoño. A fines del verano da flores blancas y perfumadas, de cuatro pétalos. Es la especie de su género que mejor resiste el frío. Dónde se observa: Arboretum del Parque Angostura.
- Corcolén (Azara sp.), flora. Nombre de arbustos o árboles pequeños del género Azara, propio de Sudamérica. Estas plantas tienen hojas simples y flores pequeñas, amarillas o verdosas, muy perfumadas, y por eso varias se cultivan como ornamentales. La especie presente en el Arboretum está por confirmar. Dónde se observa: Arboretum del Parque Angostura.
- Ciprés de la cordillera (Austrocedrus chilensis), flora. Conífera nativa de copa cónica que puede alcanzar 20 a 25 metros. Sus hojas son pequeñas escamas en ramitas aplanadas. Crece en la cordillera de los Andes. Su madera flota bien y se usó en canoas antes de la llegada de los europeos. Estado de conservación: Casi amenazada al sur del Maule. Dónde se observa: Arboretum del Parque Angostura.
- Coihue (Nothofagus dombeyi), flora. Árbol frondoso que conserva sus hojas todo el año. Suele medir hasta 35 metros y puede vivir cerca de 600 años. Sus ramas se extienden en pisos horizontales y sus hojas son duras, con borde aserrado. Crece en el centro y sur de Chile y en Argentina. Dónde se observa: Arboretum del Parque Angostura.
- Churrín del norte (Scytalopus fuscus), fauna. Ave pequeña, de unos 12 centímetros, de color negruzco, endémica de Chile. Se mueve entre la vegetación densa de cerros y quebradas. Hace su nido en un túnel horizontal de medio metro, cavado en la pared de un corte de terreno y difícil de encontrar. Dónde se observa: Zona de avistamiento de aves.
- Martín pescador (Megaceryle torquata), fauna. Ave de copete marcado, pico largo y robusto, dorso gris celeste, collar blanco y vientre rojizo. Vive a orillas de ríos, lagos y esteros, y se lanza desde una rama para pescar zambulléndose. Dónde se observa: Río y embalse.

## Insignias del pasaporte

- Primeros pasos: Visita 3 estaciones.
- Naturalista: Descubre 6 especies.
- Mente curiosa: Responde 4 desafíos.
- Pasaporte completo: Visita las 8 estaciones.
- Primera huella: Visita tu primera estación.
- Caminante del Biobío: Visita 5 estaciones.
- Ojo atento: Descubre 3 especies.
- Guardián del bosque nativo: Descubre las 14 especies.
- Primera respuesta: Responde tu primer desafío.
- Sabio del Biobío: Responde los 7 desafíos.
- Primer vuelo: Supera tu primera ronda.
- Bandada: Supera las rondas de 4 estaciones.
- Travesía completa: Supera las rondas de las 7 estaciones con desafío.
- Plumaje: Reúne 10 plumas.
- Plumaje dorado: Reúne las 21 plumas.
- Vuelo perfecto: Consigue 3 plumas en una ronda en modo Experto.
- Corriente imparable: Logra 10 aciertos seguidos en una ronda.
- Guardián del Biobío: Supera la Gran Travesía.

## Atractivos del destino (plano oficial)

### Santa Bárbara
- Atractivo 1: Santuario Santa Bárbara. Está frente a la Plaza de Armas Isabel Riquelme y guarda la milagrosa imagen de la virgen de Santa Bárbara. Según el sitio oficial, es el único santuario reconocido en Chile que venera a esta virgen, cada 4 de diciembre. Dónde: Arturo Prat 614, Santa Bárbara. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 2: Plaza de Armas Isabel Riquelme. Lugar histórico levantado sobre el terreno del antiguo fuerte de Santa Bárbara; recuerda la segunda fundación de la ciudad. Es un sitio de encuentro con espectáculos artísticos a lo largo del año. Dónde: calle Arturo Prat, entre Rosas, San Martín y Manuel Rodríguez, Santa Bárbara. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 3: Parque Apícola. Parque urbano temático sobre la identidad apícola (de las abejas y la miel) de Santa Bárbara y sus alrededores. Tiene floración nativa y melífera, feria de productos locales, estacionamientos, servicios higiénicos y circuito de calistenia. Desde el parque se ve el volcán Callaqui. Dónde: sector norte de la ciudad, avenida Federico Puga con Diego Portales. Acceso liberado. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 4: Laguna Danubio Azul. Espacio del Complejo Deportivo Alcalde René Correa Hermosilla, junto a la ribera del río Biobío. Su nombre viene de obras de teatro de la década de 1960. Hay centro de eventos, estadio municipal, cancha de tenis, skatepark, polideportivo y piscina. Tiene un anfiteatro rodeado de castaños. Dónde: entrada sur-poniente, ruta Q-61R, calle Arturo Prat. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 5: Costanera Mirador Biobío. Mirador desde donde se ven la cordillera de Los Andes, el cordón Tricauco y el Puente Quilaco. Es un buen lugar para sacar fotos. Dónde: salida este de Santa Bárbara. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 6: Centro Histórico Cultural. Construcción que une las culturas pehuenche y chilena. Muestra la historia del valle, del río Biobío y de los asentamientos Pitrén, y cómo se desarrolló Santa Bárbara hasta hoy. Se visita con guías turísticos. Dónde: Q-61, entrada oeste de la ciudad, viniendo desde Los Ángeles. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 7: Cerro El Calvario de Los Notros. Lugar señalado en el plano oficial del destino Angostura del Biobío. El sitio oficial todavía no publica más información de este lugar. (Fuente: Plano oficial del destino Angostura del Biobío)
- Atractivo 8: Mirador Parque Angostura. Mirador del Parque Angostura. El sitio oficial describe dos miradores en el parque: el Mirador Central Angostura y el Mirador Huequecura. Mirador Central Angostura: se llega desde el Centro de Visitantes y ofrece la primera vista del embalse. Abre durante la temporada de verano. Mirador Huequecura: vista del embalse, del muro de la presa y de la casa de máquinas, en un sendero de 400 m (unos 30 minutos). Entrada liberada. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 9: Playa Pública Santa Bárbara. Es uno de los dos balnearios públicos y gratuitos a orillas del Embalse Angostura (uno en Quilaco y otro en Santa Bárbara). Servicios: baños públicos, embarcadero, salvavidas y contenedores de basura. Hay emprendedores locales que arriendan kayak y ofrecen paseos por el embalse. Abierto entre el 15 de diciembre y el 15 de marzo: lunes a viernes de 13:00 a 21:00; sábados y domingos de 11:00 a 21:00. Entrada liberada para todo público. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 10: Cordillera Siete Picos, Trikauco. Cordillera rocosa y afilada de 1.830 metros de altura, que forma una especie de búnker natural. Fue un lugar estratégico de acogida para los pehuenches. Su nombre en chedungün se relaciona con Trentren Vilu, la «Serpiente Terrestre». Para recorrerla, el sitio oficial recomienda consultar a los operadores turísticos de la zona. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 11: Santuario Santa Teresa Aguas Blancas. Centro de oración y reflexión dedicado a la primera santa chilena, Santa Teresa de Jesús de Los Andes. Es de propiedad privada, con acceso liberado al público en ciertos horarios. Visitas: martes de 14:00 a 19:00; de miércoles a domingo de 09:00 a 12:00 y de 14:00 a 19:00. Fiesta patronal: 13 de julio. Dónde: ruta Q-61. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 12: Cordillera Pepa. El cerro La Pepa mide 1.853 metros, está rodeado de bosque nativo y tiene paredes rocosas verticales hacia el este. Forma parte de la cordillera Tricauco y es uno de los mejores miradores del volcán Callaqui. Para recorrerlo, el sitio oficial recomienda consultar a los operadores turísticos de la zona. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))

### Quilaco
- Atractivo 1: La Higuera. Balneario a orillas del río Lirquén, uno de los más visitados de Quilaco durante todo el año. Parece una laguna natural, con áreas verdes y agua cristalina. Hay senderos marcados de unos 400 m río arriba hasta El Remolino, otro paraje de la comuna. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 2: Balneario Los Llanos. Lugar señalado en el plano oficial del destino Angostura del Biobío. El sitio oficial todavía no publica más información de este lugar. (Fuente: Plano oficial del destino Angostura del Biobío)
- Atractivo 3: Parque Recreativo. Lugar señalado en el plano oficial del destino Angostura del Biobío. El sitio oficial todavía no publica más información de este lugar. (Fuente: Plano oficial del destino Angostura del Biobío)
- Atractivo 4: Centro de Visitantes. Espacio dentro del Parque Angostura sobre el rol del agua en el ciclo de la vida, la fauna y la flora locales, la historia del proyecto Angostura, los hitos de Quilaco y Santa Bárbara y los atractivos del destino. Abre de martes a domingo. Temporada baja (1 de marzo al 31 de diciembre): 09:00 a 17:00. Temporada alta (2 de enero al 28 de febrero): 11:00 a 19:00. Visitas coordinadas: teléfono 43 2524767. Entrada liberada para todo público. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 5: Playa Pública Quilaco. Es uno de los dos balnearios públicos y gratuitos a orillas del Embalse Angostura (uno en Quilaco y otro en Santa Bárbara). Servicios: baños públicos, embarcadero, salvavidas y contenedores de basura. Hay emprendedores locales que arriendan kayak y ofrecen paseos por el embalse. Abierto entre el 15 de diciembre y el 15 de marzo: lunes a viernes de 13:00 a 21:00; sábados y domingos de 11:00 a 21:00. Entrada liberada para todo público. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 6: Reserva Pemehue. Reserva Nacional Altos de Pemehue: 18.555 hectáreas de bosque nativo cordillerano, con senderos y lagunas. Protege especies como el cóndor, los caiquenes, los zorros y los pumas. Según el sitio oficial, al revisarlo estaba temporalmente cerrada al acceso público, hasta nuevo aviso. Conviene confirmar antes de ir. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 7: Balsadero Callaqui. Servicio gratuito del Ministerio de Obras Públicas para cruzar el río, pensado para quienes viven o trabajan en el sector y para los turistas que visitan la Reserva Nacional Altos de Pemehue. Los operadores trasladan la balsa a pulso. Pueden cruzar hasta 2 vehículos. Horario habitual: de lunes a jueves hasta las 17:30 y los viernes hasta las 16:30. Es gratuito. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 8: Oficina de Turismo. Lugar señalado en el plano oficial del destino Angostura del Biobío. El sitio oficial todavía no publica más información de este lugar. (Fuente: Plano oficial del destino Angostura del Biobío)
- Atractivo 9: Arboretum. Espacio Arboretum: 4,2 hectáreas en la ribera sur del Biobío, en Quilaco, con un sendero interpretativo de 350 m entre especies nativas como coihue, guindo santo, pitra, roble, raulí, ciprés de cordillera y corcolén. La visita es autoguiada. Temporada baja (1 de marzo al 31 de diciembre): martes a domingo de 09:00 a 17:00. Temporada alta (enero y febrero): lunes a viernes de 13:00 a 20:00; sábados, domingos y festivos de 11:00 a 20:00. Está dentro del Parque Angostura. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))
- Atractivo 10: Mirador Quilaco. Lugar señalado en el plano oficial del destino Angostura del Biobío. El sitio oficial todavía no publica más información de este lugar. (Fuente: Plano oficial del destino Angostura del Biobío)
- Atractivo 11: Mirador Presa. Lugar señalado en el plano oficial del destino Angostura del Biobío. El sitio oficial todavía no publica más información de este lugar. (Fuente: Plano oficial del destino Angostura del Biobío)
- Atractivo 12: Puente Quilaco. Puente de la década de 1950 que une Santa Bárbara con Quilaco; su nombre en mapudungún es «Tres Aguas». Es un punto de observación tranquilo y una alternativa de conexión con el sur del país. Mide 214 m de largo y 8 m de ancho. Dónde: ruta Q-71, a 2 km de la Plaza de Armas. (Fuente: Sitio oficial Angostura del Biobío (angosturadelbiobio.cl))

## Tipos de servicio del plano

- Cabaña: En el destino hay alojamiento en cabañas, además de campings, domos y hoteles, con una gran variedad de alternativas. Lista completa de alojamientos en angosturadelbiobio.cl.
- Camping: Hay campings en la zona, como Los Notros, La Patagua de Lo Nieve y Trompelhueno. El Parque Angostura también cuenta con campings. Lista completa de alojamientos en angosturadelbiobio.cl.
- Balneario: Lugares para bañarse y descansar junto al agua, como el Balneario Higuera, a orillas del río Lirquén, en Quilaco. Mira «La Higuera» en el plano para más información.
- Aventura: Opciones para quienes disfrutan de las caminatas, la aventura y la adrenalina, como kayak y rafting en el río Biobío. Los emprendedores del destino se listan en angosturadelbiobio.cl.
- Playa: Dos playas públicas y gratuitas a orillas del Embalse Angostura, una en Quilaco y otra en Santa Bárbara. Abiertas entre el 15 de diciembre y el 15 de marzo. Mira «Playa Pública» en el plano para ver horarios y servicios.
- Restaurante y Cafetería: Hay desde restaurantes de comida típica chilena hasta locales de comida rápida, además de cafés y pastelerías. Lista completa de lugares para comer en angosturadelbiobio.cl.
- Spa: Espacios de relajo y salud para descansar durante la visita, como el Spa y Restorán Küme Mongüe y KA Esencial Spa. Lista completa en la categoría «Relajo y Salud» de angosturadelbiobio.cl.

## Principales festividades

Solo se conoce el nombre y el mes que trae el plano oficial; no hay más datos.
- Santa Bárbara: Festival de la Miel (Febrero).
- Santa Bárbara: Feria Costumbrista de Santa Bárbara (Febrero).
- Santa Bárbara: Feria de Invierno (Agosto).
- Santa Bárbara: Feria de la Chilenidad (Septiembre).
- Santa Bárbara: Juegos Artificiales (Diciembre).
- Quilaco: Feria Costumbrista de la Cereza (Enero).
- Quilaco: Fiesta del Chivo (Enero).
- Quilaco: Fiesta Los Llanos (Febrero).
- Quilaco: Fiesta de la Cruz de Mayo (Mayo).
- Quilaco: Festival de la voz «Quilaco canta entre ríos» (Enero).

## Oficinas de información turística

- Información turística en la Municipalidad de Santa Bárbara: teléfono 43 2 2409 900, correo Jaime.Sanhueza@santabarbara.cl, sitio www.santabarbara.cl, Facebook «Turismo comunal Santa Bárbara».
- Información turística en la Municipalidad de Quilaco: teléfono +569 56294857, correo deporteycultura@municipalidadquilaco.cl, sitio www.municipalidadquilaco.cl, Facebook «Municipalidad de Quilaco».
- Información turística en el Centro de Visitantes: teléfono 43 2524767, correo cdv@parqueangostura.cl, sitio www.angosturadelbiobio.cl, Facebook «Angostura del Biobío».

## Guía de servicios (folleto oficial del destino)

Negocios y servicios con su teléfono, tal como los trae el folleto oficial. Los datos pueden estar desactualizados: se recomienda confirmar por teléfono. RG = Registrado en SERNATUR; Q = Sello de calidad turística.

### Santa Bárbara · Mañil
- Guillermo Purrán — Artesanía Pehuenche (Artesanía y productos) — tel. 9 75702045
- Brotes Nativos — Agroturismo (Otros servicios) — tel. 9 65681892
- La Barcaza — Hospedaje (Alojamiento) — tel. 952180736 [RG]
- Refugio Las Taguas — Hospedaje (Alojamiento) — tel. 9 92630310

### Santa Bárbara · Urbano
- Sra. Tina — Hospedaje y Restaurante (Alojamiento) — tel. 432 581 205 [RG]
- Las Totoras — Hospedaje y Restaurante (Alojamiento) — tel. 432 581 509 [RG]
- El Rancho — Hospedaje y Restaurante (Alojamiento) — tel. 432 589 265
- Hostal Baquedano — Hospedaje (Alojamiento) — tel. 957818585 [RG]
- Papa Rica — Restaurante (Comida) — tel. 957818585 [RG]
- Retro Pizza — Restaurante y reparto (Comida) — tel. 9 42803805
- Mieles Entretenidas — Miel con sabores (Artesanía y productos) — tel. 9 66495277
- La Terraza — Comida rápida (Comida) — tel. 432 541 380
- La Posada — Hostal (Alojamiento) — tel. 9 72117247
- Monte Bajo — Centro de eventos (Otros servicios) — tel. 9 66165619
- La Posada — Hotel (Alojamiento) — tel. 432 589521
- El Rincón Campesino — Comidas típicas (Comida) — tel. 9 82841921
- Gregorio Arriagada — Mieles gourmet (Artesanía y productos) — tel. 9 81390709
- Tutti Cuanti — Artesanía (Artesanía y productos) — tel. 9 92163632
- Cuchara de palo — Restaurante (Comida) — tel. 9 73156031
- El Rinconcito — Restaurante (Comida) — tel. 9 75104037
- Delicias de Leonor — Cafetería (Comida) — tel. 9 77009577
- Sabor Natural — Comida casera (Comida) — tel. 9 62654352
- El Medio Pollo — Comida rápida (Comida) — tel. 9 442 883 890
- Los Venegas — Restaurante (Comida) — tel. 432 581 715
- Juanita — Fábrica de empanadas (Comida) — tel. 432 5819 916
- Don Enrique — Pensión (Alojamiento) — tel. 9 73156031
- Ribera del Biobío — Cabañas (Alojamiento) — tel. 9 72117244
- Emilio Rent a Car — Transporte turístico (Transporte) — tel. 9 65895190
- Felipe Gangas — Transporte turístico (Transporte) — tel. 9 85839830
- José Rocha — Transporte turístico (Transporte) — tel. 9 87343304
- Aránguiz — Transporte turístico (Transporte) — tel. 9 65895190

### Santa Bárbara · Guías de turismo
- Ignacio Valdés — Guía de montaña (Aventura y guías) — tel. 9 77950104
- Biobío Rafting — Guía de descenso de río (Aventura y guías) — tel. 9 78659689 [RG]
- Survival Trekk — Actividades deportivas (Aventura y guías) — tel. 9 95139408 [RG]

### Santa Bárbara · Bajo Mininco
- Kechu Huitral — Lanas y tejidos (Artesanía y productos) — tel. 9 66458507
- El Nativo — Camping y cabañas (Alojamiento) — tel. 9 76889657
- Callaqui — Cerveza artesanal (Artesanía y productos) — tel. 9 96893187
- Santa Sofía — Cabañas, piscina (Alojamiento) — tel. 43 2 197 4198 [RG]
- Domo Nelkewe — Hospedaje (Alojamiento) — tel. 9 94730634

### Santa Bárbara · Los Notros
- Los Notros — Cafetería (Comida) — tel. 9 86164643
- Los Notros — Muebles rústicos (Artesanía y productos) — tel. 9 50351105
- Los Notros — Kiosco (Otros servicios) — tel. 9 74001389
- Rincón del Lago — Restaurante (Comida) — tel. 9 99274696 [RG]
- Los Notros — Camping (Alojamiento) — tel. 9 67354165 [RG, Q]
- El Correntino — Embarcación (Aventura y guías) — tel. 9 91597716

### Santa Bárbara · Aguas Blancas
- Aldea Antukelen — Cabañas, laguna (Alojamiento) — tel. 9 78558785 [RG]
- Mirador Biobío — Cabañas (Alojamiento) — tel. 9 54265518
- Kume Monguen — Spa (Otros servicios) — tel. 9 77816794
- Piedra Amarilla — Cabañas (Alojamiento) — tel. 9 77897343
- Bernarda Poblete — Cabañas (Alojamiento) — tel. 9 50834383

### Santa Bárbara · Lo Nieve
- Fuente de Agua — Camping (Alojamiento) — tel. 9 93592631
- La Patagua de lo Nieve — Camping (Alojamiento) — tel. 9 75535174 [RG, Q]
- Martín Pescador — Camping y cabañas (Alojamiento) — tel. 9 77902435 [RG]
- Parque Familiar — Camping y cabañas (Alojamiento) — tel. 9 77598355 [RG]
- Huequecura — Camping, outdoor (Alojamiento) — tel. 9 98843914 [RG]
- Peumayen — Cabañas (Alojamiento) — tel. 9 87627297

### Santa Bárbara · Quillaileo
- Quillaileo — Camping, picnic (Alojamiento) — tel. 9 95958003
- La Isla — Camping, picnic (Alojamiento) — tel. 9 76524613
- La Compuerta — Camping, picnic (Alojamiento) — tel. 9 87432274
- La Colmena — Camping, picnic (Alojamiento) — tel. 9 82544432

### Quilaco · Urbano
- Gredas Quilaco — Artesanía (Artesanía y productos) — tel. 946304781
- La Terraza — Restaurante (Comida) — tel. 995083970
- Conservas Quilaco — Fábrica de mermeladas (Artesanía y productos) — tel. 432 581 204
- El Esfuerzo — Comida al paso (Comida) — tel. 972704247
- Santa Sofía — Hierbas medicinales (Artesanía y productos) — tel. 945079953
- El encanto de Quilaco — Restaurante (Comida) — tel. 982611114
- Cabañas Quilaco — Hospedaje (Alojamiento) — tel. 954393998
- Hostería Quilaco — Hospedaje (Alojamiento) — tel. 971868911
- Emilio Matamala — Renta car (Transporte) — tel. 965895190
- Transportes Rocha — Servicio de transfer (Transporte) — tel. 987343304
- Las Delicias de Mamá — Restaurante (Comida) — tel. 990925713

### Quilaco · Rucalhue
- Magdalena — Cabañas (Alojamiento) — tel. 956390715

### Quilaco · San Ramón
- Ilwen sabores del Campo — Restaurante (Comida) — tel. 954541367 [RG]
- Campo Lindo — Camping (Alojamiento) — tel. 432 633 631
- Trompelhueno — Camping (Alojamiento) — tel. 9 67354165 [RG, Q]

### Quilaco · Cerro El Padre
- Huentruco — Camping (Alojamiento) — tel. 942359416

### Quilaco · Loncopangue
- El Desierto — Restaurante (Comida) — tel. 978768211
- Feley — Cafetería (Comida) — tel. 990616106
- El Rosal — Cabañas (Alojamiento) — tel. 972157789
- La Esperanza — Restaurante y pensión (Comida) — tel. 997901610
- Doña Donatila — Hostal familiar (Alojamiento) — tel. 991707230
- Loncopangue Aventura — Aventura (Aventura y guías) — tel. 967469437 [RG]
- Quilme — Camping (Alojamiento) — tel. 991425423
- Ruka Ayin — Restaurante (Comida) — tel. 987386538

## Guías de consulta de las estaciones

Cada estación tiene, bajo su texto, uno o más botones que abren una guía de consulta propia de esa estación: la lista de sus entradas con foto, y una ficha por entrada con su texto, sus datos, la foto con su autor y licencia, y las fuentes tocables. Son de consulta: no dan sellos ni cuentan para el pasaporte y funcionan sin conexión. Estas son las guías de cada estación (además de la Guía de aves del embalse en la estación 3 y la Guía de servicios en la estación 7).

### Guía del ciclo del agua (estación 1)
Sigue el agua por la cuenca del Biobío: de la nieve de la cordillera al embalse Angostura, al mar y de vuelta a las nubes. Después conoce a los peces, anfibios, mamíferos y árboles que viven gracias a ella.
#### El viaje del agua
Son 8 etapas; toca una para ver su ficha.
- Etapa 1: Precipitación — Lluvia y nieve en la cordillera
  - Qué ocurre: Cuando el agua de las nubes vuelve a la superficie como lluvia, nieve o granizo, hablamos de precipitación. La gravedad es la que la hace caer.
  - En el Biobío: El Biobío nace en la cordillera de los Andes, en el extremo nororiental de La Araucanía. En la parte alta de su cuenca, las lluvias de invierno provocan grandes crecidas en julio.
- Etapa 2: Deshielo — La nieve se derrite
  - Qué ocurre: En las montañas, el agua se guarda como nieve. Cuando sube la temperatura, la nieve se derrite y esa agua baja por las laderas hacia lagunas, esteros y ríos.
  - En el Biobío: El Biobío nace en la laguna Galletué y recibe las aguas del lago Icalma, cerca del límite con Argentina. Su parte alta es de régimen pluvio-nival: además de las crecidas por lluvia, tiene grandes crecidas en noviembre por el deshielo.
- Etapa 3: Escorrentía — El agua corre hacia el río
  - Qué ocurre: La lluvia y el deshielo que no entran al suelo corren por la superficie: es la escorrentía. Los esteros se juntan en ríos cada vez más grandes, que llevan el agua desde la cordillera hacia el mar.
  - En el Biobío: El Biobío recibe ríos como el Lonquimay, el Rahue y el Ránquil, y pasa junto a Quilaco y Santa Bárbara. Con 380 kilómetros es el segundo río más largo de Chile, y su cuenca es la tercera más grande del país.
- Etapa 4: Infiltración — El agua que entra al suelo
  - Qué ocurre: Parte del agua se infiltra en el suelo. Una porción queda como humedad del suelo y otra baja más profundo y recarga los acuíferos, donde el agua subterránea ocupa grietas y poros de las rocas. Con el tiempo vuelve a salir por vertientes o llega a los ríos.
  - En el Biobío: Entre enero y marzo llueve poco en la cuenca del Biobío y se usa más agua para riego: es el período de estiaje, con los caudales más bajos del año.
- Etapa 5: Embalse — Un lago hecho por personas
  - Qué ocurre: Las personas también cambiamos el ciclo del agua: construimos presas para almacenar agua y la usamos en las casas, en el riego y en la industria. Un embalse guarda agua dulce, igual que los lagos, los ríos y los humedales.
  - En el Biobío: La Central Angostura usa el agua de los ríos Biobío y Huequecura. Su embalse, de 641 hectáreas, es de mínima regulación: su nivel varía muy poco. La fuerza del agua mueve tres turbinas que generan electricidad (estación 4).
- Etapa 6: Desembocadura — El río llega al mar
  - Qué ocurre: Los ríos terminan su viaje en el océano, que guarda el 96 % de toda el agua de la Tierra. Esa agua es salada.
  - En el Biobío: El Biobío desemboca en el océano Pacífico entre San Pedro de la Paz y Hualpén, en el Gran Concepción. Allí llega a medir dos kilómetros de ancho y lleva, en promedio, casi 1.000 metros cúbicos de agua por segundo.
- Etapa 7: Evapotranspiración — El sol eleva el agua
  - Qué ocurre: La energía del sol evapora el agua de océanos, lagos, ríos y embalses y la convierte en vapor. Las plantas también liberan vapor por sus hojas. Juntas, la evaporación y la transpiración son la principal forma en que el agua sube a la atmósfera.
  - En el Biobío: Los bosques de la cuenca, como los robles y raulíes del Arboretum del Parque Angostura, devuelven agua al aire por sus hojas. Ese vapor no se ve, pero sigue siendo parte del mismo ciclo.
- Etapa 8: Condensación — Se forman las nubes
  - Qué ocurre: Al subir, el vapor de agua se enfría y se condensa: así se forman las nubes. El viento las mueve y, cuando el agua vuelve a caer, el ciclo empieza otra vez.
  - En el Biobío: Las nubes que llegan a la cordillera dejan otra vez lluvia y nieve donde nace el Biobío. Cuidar el agua en cualquier parte del ciclo es cuidar todo lo que vive gracias a ella.
Después de la condensación, el agua vuelve a caer en la cordillera y el ciclo empieza otra vez.
#### Peces del río y del embalse
Nativos del Biobío y una especie introducida.
- Puye — Pez pequeño y alargado
  - Cómo es: Pez de agua dulce de cuerpo alargado y sin escamas. De adulto mide hasta unos 17 centímetros.
  - En la zona: Vive en ríos, estuarios y mar, y migra cada año para reproducirse. La comuna de Santa Bárbara lo cita entre los peces de su territorio.
  - Datos: Familia: Galaxiidae; Estado de conservación (UICN): Preocupación menor (LC); Nombre científico: Galaxias maculatus
  - Etiquetas: Nativa
- Carmelita de Concepción — Endémico del Biobío, en peligro
  - Cómo es: Pez pequeño, de no más de 85 milímetros, con grandes escamas. Es endémico de la Región del Biobío y está en peligro.
  - En la zona: Entre las centrales Ralco y Angostura vive sobre todo en los afluentes del río; en el cauce principal quedan poblaciones muy pequeñas. Un plan de manejo de peces de la Central Angostura, hecho con la Universidad de Concepción, ha retirado salmónidos introducidos de algunos sectores de la cuenca, y la carmelita es la especie que más ha aumentado.
  - Datos: Familia: Percichthyidae; Estado de conservación (UICN): En peligro (EN); Nombre científico: Percilia irwini
  - Etiquetas: Nativa
- Bagrecito — Pez nativo de los ríos de la zona
  - Cómo es: Pez pequeño y alargado; los machos llegan a unos 11,6 centímetros. Se encuentra en la vertiente occidental de Chile central.
  - En la zona: La comuna de Santa Bárbara lo cita entre su fauna endémica.
  - Datos: Familia: Trichomycteridae; Estado de conservación (UICN): Datos insuficientes (DD); Nombre científico: Trichomycterus areolatus
  - Etiquetas: Nativa
- Trucha arcoíris — Pez introducido
  - Cómo es: Pez de agua dulce y de mar, nativo del norte del océano Pacífico. Lo normal es que mida unos 60 centímetros.
  - En la zona: No es nativa de Chile. Santa Bárbara la cita entre sus peces, y la UICN la incluye entre las 100 especies exóticas invasoras más dañinas del mundo. El plan de manejo de peces de la Central Angostura retira salmónidos de algunos sectores de la cuenca porque son grandes depredadores de los peces nativos.
  - Datos: Familia: Salmonidae; Nombre científico: Oncorhynchus mykiss
  - Etiquetas: Introducida
#### Anfibios, mamíferos y plantas de la orilla
- Rana chilena — El anfibio más grande de Chile
  - Cómo es: Es el anfibio más grande de Chile: mide de 15 a 25 centímetros y suele pesar de uno a dos kilos. Es endémica de la zona centro-sur del país.
  - En la zona: Pone sus huevos en aguas con mucha vegetación, y su vida larvaria dura unos 2 años. La comuna de Santa Bárbara la cita entre sus anfibios.
  - Datos: Familia: Calyptocephalellidae; Estado de conservación (UICN): Vulnerable (VU); Nombre científico: Calyptocephalella gayi
  - Etiquetas: Nativa
- Ranita de Darwin — Rana diminuta del bosque nativo
  - Cómo es: Rana diminuta: los machos miden de 22 a 28 milímetros y las hembras de 25 a 31. Vive en los bosques templados de Chile y Argentina.
  - En la zona: En Chile se distribuye desde Concepción hasta Aysén, y es más abundante en bosques nativos maduros. La comuna de Santa Bárbara la cita entre sus anfibios.
  - Datos: Familia: Rhinodermatidae; Estado de conservación (UICN): En peligro (EN); Nombre científico: Rhinoderma darwinii
  - Etiquetas: Nativa
- Coipo — Roedor de los humedales
  - Cómo es: Roedor grande parecido a un castor, que vive en humedales. Su nombre viene del mapudungun «koypu».
  - En la zona: En Chile se le llama coipo o coipú. La comuna de Santa Bárbara lo cita entre sus mamíferos.
  - Datos: Familia: Echimyidae; Estado de conservación (UICN): Preocupación menor (LC); Nombre científico: Myocastor coypus
  - Etiquetas: Nativa
- Pitra — Árbol que vive con los pies en el agua
  - Cómo es: Árbol pequeño y siempreverde, que puede llegar a 20 metros. Crece en lugares pantanosos y húmedos, incluso dentro del agua. Su fruto es una baya comestible de sabor dulce.
  - En la zona: Crece en el Arboretum del Parque Angostura, junto al Biobío, y es una de las especies de la estación 2.
  - Datos: Familia: Myrtaceae; Nombre científico: Myrceugenia exsucca
  - Etiquetas: Nativa
Fuentes: USGS, Escuela de Ciencias del Agua: «El ciclo del agua» (dominio público); Wikipedia: «Río Biobío» (CC BY-SA 4.0); Wikipedia: «Central hidroeléctrica Angostura» (CC BY-SA 4.0); El Dínamo: «Colbún inaugura Central Angostura» (08/07/2014); MCH: «Colbún pone a operar Angostura» (2014); Wikipedia: «Santa Bárbara (Chile)», flora y fauna (CC BY-SA 4.0); Universidad de Concepción: «Carmelita de Concepción: pez nativo del Biobío continúa en retroceso» (2026); Diario Concepción: «Colbún suma un centro botánico al Parque Angostura» (2017); Wikipedia: «Galaxias maculatus» (CC BY-SA 4.0); Wikipedia: «Percilia irwini» (CC BY-SA 4.0); Wikipedia: «Trichomycterus areolatus» (CC BY-SA 4.0); Wikipedia: «Oncorhynchus mykiss» (CC BY-SA 4.0); Wikipedia: «Calyptocephalella gayi» (CC BY-SA 4.0); Wikipedia: «Rhinoderma darwinii» (CC BY-SA 4.0); Wikipedia: «Myocastor coypus» (CC BY-SA 4.0); Wikipedia: «Myrceugenia exsucca» (CC BY-SA 4.0).

### Guía de árboles nativos (estación 2)
El Arboretum del Parque Angostura tiene 4,2 hectáreas y cerca de 2.000 árboles nativos plantados. Aquí están las siete especies que menciona su inauguración: toca una para ver cómo es y de dónde viene.
#### Árboles del sendero interpretativo
Siete especies nativas que puedes reconocer en el sendero de 350 metros.
- Roble — Árbol de hoja caduca de los bosques templados
  - Cómo es: Árbol caducifolio que puede llegar a 50 metros de altura y 2 metros de diámetro. Su fruto es una cúpula que se abre en cuatro partes y guarda tres nueces con alas. También se le llama hualle o pellín.
  - En el Arboretum: En Chile crece desde la Región de Valparaíso hasta la de Los Lagos. Es una de las especies nativas plantadas en el Arboretum del Parque Angostura, en la ribera sur del Biobío.
  - Datos: Familia: Nothofagaceae; Estado de conservación (UICN): Preocupación menor (LC); Nombre científico: Nothofagus obliqua
  - Etiquetas: Nativo
- Raulí — El árbol del tronco recto
  - Cómo es: Árbol caducifolio de hasta 45 metros, con el tronco recto y cilíndrico y la corteza grisácea y agrietada. Vive en los bosques subantárticos de Chile y Argentina. En el pasado se explotó mucho por la calidad de su madera, y eso dejó en situación crítica a varias de sus poblaciones.
  - En el Arboretum: El Arboretum está dedicado a conservar la flora local, y el raulí es una de sus especies. Lo puedes buscar en el sendero interpretativo de 350 metros.
  - Datos: Familia: Nothofagaceae; Estado de conservación (UICN): Preocupación menor (LC); Nombre científico: Nothofagus alpina
  - Etiquetas: Nativo
- Coihue — Ramas planas y hojas que no se caen
  - Cómo es: Árbol frondoso de hojas perennes: no las pierde en invierno. Sus ramas crecen planas y horizontales, lo que le da un aspecto característico. Su nombre viene del mapudungun «koywe».
  - En el Arboretum: En Chile se le encuentra entre las regiones de O'Higgins y Aysén, desde el nivel del mar hasta los 1.600 metros de altura en los Andes. Es otra de las especies nativas plantadas en el Arboretum.
  - Datos: Familia: Nothofagaceae; Estado de conservación (UICN): Preocupación menor (LC); Nombre científico: Nothofagus dombeyi
  - Etiquetas: Nativo
- Ciprés de la cordillera — La conífera de los Andes
  - Cómo es: Conífera de la familia de las cupresáceas, también llamada len. En Chile crece en la cordillera de los Andes, desde el río Aconcagua hasta el sur de Palena, en Aysén.
  - En el Arboretum: En Chile su estado de conservación es peor que en Argentina, y se hacen esfuerzos para preservarla. El Arboretum está dedicado a conservar la flora local.
  - Datos: Familia: Cupressaceae; Estado de conservación (UICN): Casi amenazada (NT); Nombre científico: Austrocedrus chilensis
  - Etiquetas: Nativo
- Guindo santo — Flores blancas al final del verano
  - Cómo es: Arbusto grande o árbol pequeño de hasta 10 metros, con hojas verde oscuro y brillantes que se ponen rojas en otoño. A fines del verano da flores blancas, perfumadas y de cuatro pétalos.
  - En el Arboretum: Es endémico de Chile: solo vive aquí, en bosques húmedos de las regiones del Maule, Ñuble, Biobío y La Araucanía. Está entre las especies plantadas en el Arboretum.
  - Datos: Familia: Cunoniaceae; Estado de conservación (UICN): En peligro (EN); Nombre científico: Eucryphia glutinosa
  - Etiquetas: Endémico de Chile
- Pitra — El árbol que crece con los pies en el agua
  - Cómo es: Árbol pequeño y siempreverde, de hasta 20 metros, que se adapta muy bien a los lugares húmedos: crece en pantanos, humedales y terrenos anegados, e incluso dentro del agua. Su fruto es una baya comestible de sabor dulce.
  - En el Arboretum: En Chile se le encuentra desde la cuenca del Aconcagua hasta Chiloé continental. Crece junto al Biobío, en el Arboretum del Parque Angostura.
  - Datos: Familia: Myrtaceae; Nombre científico: Myrceugenia exsucca
  - Etiquetas: Nativo
- Corcolén — Pequeñas flores amarillas y bayas blancoazuladas
  - Cómo es: Árbol siempreverde que puede llegar a los 10 metros. Sus flores son amarillas y miden solo 5 o 6 milímetros, y su fruto es una baya redonda de color blanco azulado. También se le llama lilén o maquicillo.
  - En el Arboretum: Es endémico de Chile y vive desde la Región de Coquimbo hasta la del Biobío. El Arboretum del Parque Angostura es uno de los lugares donde lo puedes conocer.
  - Datos: Familia: Salicaceae; Estado de conservación (UICN): Preocupación menor (LC); Nombre científico: Azara petiolaris
  - Etiquetas: Endémico de Chile
Fuentes: Diario Concepción: «Colbún suma un centro botánico al Parque Angostura» (2017); Wikipedia: «Nothofagus obliqua» (CC BY-SA 4.0); Wikipedia: «Nothofagus alpina» (CC BY-SA 4.0); Wikipedia: «Nothofagus dombeyi» (CC BY-SA 4.0); Wikipedia: «Austrocedrus chilensis» (CC BY-SA 4.0); Wikipedia (en inglés): «Eucryphia glutinosa» (CC BY-SA 4.0); Wikipedia: «Myrceugenia exsucca» (CC BY-SA 4.0); Wikipedia: «Azara petiolaris» (CC BY-SA 4.0).

### Guía de animales del entorno (estación 3)
Además de las aves, en la comuna de Santa Bárbara y sus ríos viven mamíferos, reptiles y crustáceos. Aquí están los que cita su descripción de fauna: toca uno para ver cómo es. Las aves tienen su propia guía, arriba, en esta misma estación.
#### Mamíferos
Del bosque y la precordillera.
- Puma — El gran felino de los Andes
  - Cómo es: Felino carnívoro que vive en más lugares que cualquier otro mamífero silvestre terrestre de América: desde el Yukón, en Canadá, hasta el sur de los Andes y la Patagonia. Es territorial y hay pocos ejemplares por territorio.
  - En la zona: La comuna de Santa Bárbara lo cita entre sus mamíferos y dice que suele verse ocasionalmente en invierno. Si lo ves, mantén la distancia.
  - Datos: Familia: Felidae; Estado de conservación (UICN): Preocupación menor (LC); Nombre científico: Puma concolor
  - Etiquetas: Nativo
- Chingue — Negro con una franja blanca
  - Cómo es: Mofeta de cuerpo delgado, cola larga y frondosa y pelaje negro con una gran franja blanca en el lomo. Para defenderse lanza un líquido de olor muy fuerte. Come sobre todo invertebrados, y también pequeños vertebrados, huevos y algunos vegetales.
  - En la zona: En Chile frecuenta bosques y matorrales, desde la Región de Coquimbo hasta Osorno. La comuna de Santa Bárbara lo cita entre sus mamíferos.
  - Datos: Familia: Mephitidae; Estado de conservación (UICN): Preocupación menor (LC); Nombre científico: Conepatus chinga
  - Etiquetas: Nativo
- Pudú — El ciervo más pequeño de la zona
  - Cómo es: Es el segundo cérvido más pequeño del mundo: mide entre 36 y 41 centímetros de alto y pesa de 7 a 10 kilos. Tiene el pelaje áspero y espeso, de color pardo oscuro, y el macho lleva cuernos cortos. Su nombre viene del mapudungun «püdü».
  - En la zona: Es endémico de los bosques de Chile y Argentina. La comuna de Santa Bárbara lo cita entre sus mamíferos.
  - Datos: Familia: Cervidae; Estado de conservación (UICN): Casi amenazada (NT); Nombre científico: Pudu puda
  - Etiquetas: Nativo
#### Reptiles y crustáceos
De los pastizales, los bosques y los ríos.
- Lagartija tenue — Un pequeño lagarto de colores
  - Cómo es: Pequeño lagarto de unos 14 centímetros, con una cola larga. El macho es muy territorial y tiene el lomo verde oscuro con manchas amarillo verdosas y azules. La hembra es más apagada, grisácea.
  - En la zona: Se distribuye ampliamente en Chile. La comuna de Santa Bárbara la cita entre sus reptiles.
  - Datos: Familia: Liolaemidae; Estado de conservación (UICN): Preocupación menor (LC); Nombre científico: Liolaemus tenuis
  - Etiquetas: Nativa
- Culebra de cola larga — La serpiente más grande de Chile
  - Cómo es: Es la serpiente más grande de Chile: mide unos 140 centímetros y puede llegar a 220. Su cola, muy larga, es cerca de un tercio de su largo total. Vive en el suelo, pero también trepa árboles y nada en aguas lentas. Es venenosa, pero no se conocen casos fatales en personas.
  - En la zona: La comuna de Santa Bárbara la cita entre su fauna endémica. No la toques ni la molestes: si la ves, déjala seguir su camino.
  - Datos: Familia: Colubridae; Estado de conservación (UICN): Preocupación menor (LC); Nombre científico: Philodryas chamissonis
  - Etiquetas: Endémica de Chile
- Culebra de cola corta — Cazadora de anfibios
  - Cómo es: Mide hasta 70 centímetros y tiene el cuerpo pardo grisáceo, el vientre amarillento y la cola corta. Caza de día y se alimenta sobre todo de anfibios. Su mordedura es venenosa, pero no es mortal para las personas.
  - En la zona: Vive en zonas boscosas altas y en pastizales de Chile y Argentina. La comuna de Santa Bárbara la cita entre su fauna endémica.
  - Datos: Familia: Colubridae; Estado de conservación (UICN): Casi amenazada (NT); Antes llamada: Tachymenis chilensis; Nombre científico: Galvarinus chilensis
  - Etiquetas: Endémica de Chile
- Pancora de río — Un cangrejo de agua dulce
  - Cómo es: Crustáceo de agua dulce parecido a un langostino, con el abdomen parcialmente escondido bajo el tórax. Vive en arroyos, ríos, lagos y lagunas del centro y sur de Sudamérica. También se le llama cangrejo pancora.
  - En la zona: La comuna de Santa Bárbara cita la pancora de río entre los crustáceos de sus aguas.
  - Datos: Familia: Aeglidae; Nombre científico: Aegla
  - Etiquetas: Nativa
Fuentes: Wikipedia: «Santa Bárbara (Chile)», flora y fauna (CC BY-SA 4.0); Wikipedia: «Puma concolor» (CC BY-SA 4.0); Wikipedia: «Conepatus chinga» (CC BY-SA 4.0); Wikipedia: «Pudu puda» (CC BY-SA 4.0); Wikipedia: «Liolaemus tenuis» (CC BY-SA 4.0); Wikipedia: «Philodryas chamissonis» (CC BY-SA 4.0); Wikipedia: «Galvarinus chilensis» (CC BY-SA 4.0); Wikipedia: «Aegla» (CC BY-SA 4.0).

### Guía de la Central Angostura (estación 4)
Sigue el camino del agua dentro de la central, desde el embalse hasta las líneas que llevan la electricidad, y conoce cómo se construyó la Central Angostura entre 2008 y 2014.
#### Del agua a la electricidad
Cinco pasos; toca uno para ver su ficha.
- Etapa 1: El embalse — El agua se guarda detrás de la presa
  - Qué ocurre: Angostura aprovecha el agua de los ríos Biobío y Huequecura, que se acumula detrás de la presa en un embalse de 641 hectáreas, con unos 100 millones de metros cúbicos de agua.
  - En Angostura: Es un embalse de regulación mínima: el nivel del agua no varía más de un metro, y el agua que llega al embalse es la misma que sigue después por el río. Por eso tiene poco impacto en el cauce y permite el turismo en su orilla.
- Etapa 2: La turbina — El agua la hace girar
  - Qué ocurre: Al fluir el agua por la central, la presión del agua que cae hace girar una turbina grande, parecida a la hélice de un barco.
  - En Angostura: La central tiene tres turbinas Francis.
- Etapa 3: El generador — Del giro a la electricidad
  - Qué ocurre: La turbina en rotación hace girar un eje que mueve una serie de imanes frente a bobinas de cobre, dentro de un generador. Ese movimiento produce la electricidad.
  - En Angostura: Angostura tiene tres unidades de generación, y la central suma una potencia de 323,8 megawatts.
- Etapa 4: Las líneas de transmisión — La electricidad viaja hasta las ciudades
  - Qué ocurre: Desde la central, líneas de transmisión llevan la electricidad hasta las comunidades, donde las empresas locales la distribuyen a los consumidores.
  - En Angostura: La central inyecta su energía al Sistema Interconectado Central, que va de Taltal a Chiloé. En junio de 2014 cubrió cerca del 3,3 % de la demanda de ese sistema, y su generación media anual alcanza para unos 180.000 hogares.
- Etapa 5: El agua sigue su camino — No se gasta: vuelve al río
  - Qué ocurre: A diferencia de las plantas que queman combustibles, la central no consume el agua: solo mueve la turbina y sigue su curso río abajo, sin modificarse. Es una fuente renovable porque el ciclo del agua la recarga.
  - En Angostura: Como el embalse es de regulación mínima, el flujo que llega es el mismo que sale hacia el cauce del Biobío.
#### Cómo se construyó
Cinco hitos del proyecto, del estudio ambiental a la inauguración.
- Etapa 1: El estudio ambiental — 2008 y 2009
  - Qué ocurrió: Colbún presentó el Estudio de Impacto Ambiental en septiembre de 2008, después de un proceso de participación anticipada en la zona. Obtuvo la Resolución de Calificación Ambiental en noviembre de 2009.
  - Por qué importa: El Arboretum del Parque Angostura nació como uno de los compromisos ambientales de esa resolución.
- Etapa 2: Las primeras obras — Caminos, túneles y minería
  - Qué ocurrió: Las faenas de construcción empezaron en febrero de 2010. Los dos primeros años se dedicaron a reponer caminos y a trabajos de túneles y minería.
  - Por qué importa: Antes de levantar la presa hubo que abrir túneles en la roca junto al río Biobío.
- Etapa 3: La presa y la caverna de máquinas — El tercer año de obras
  - Qué ocurrió: El tercer año se construyeron la presa, el pretil y la caverna de máquinas.
  - Por qué importa: La caverna de máquinas mide 59 metros de alto y 177 de largo, y fue la más grande del país cuando se inauguró.
- Etapa 4: El montaje y el llenado — Compuertas, turbinas y pruebas
  - Qué ocurrió: Luego se montaron las compuertas y las turbinas, y las pruebas de puesta en servicio empezaron en septiembre de 2013 con el llenado del embalse.
  - Por qué importa: El embalse cubre 641 hectáreas y almacena unos 100 millones de metros cúbicos de agua.
- Etapa 5: La inauguración — 2014
  - Qué ocurrió: La central comenzó su operación comercial en 2014 y fue inaugurada el 8 de julio de ese año, con la presencia de la Presidenta de la República. Fue el mayor proyecto hidroeléctrico construido en Chile desde 2004, con una inversión de 700 millones de dólares.
  - Por qué importa: Era la mayor central de embalse en entrar al sistema eléctrico desde Ralco, en 2004.
#### La obra y su entorno
- La gente de la zona — Más de 4.000 trabajadores
  - Qué ocurrió: Durante la construcción trabajaron más de 4.000 personas. En promedio, cerca del 65 % era de la Región del Biobío y el 34 % de Santa Bárbara y Quilaco.
  - Capacitación: Se capacitó a 900 trabajadores, y 750 de ellos eran de la zona.
- Un destino turístico — Angostura del Biobío
  - Qué ocurrió: Junto con la central, Colbún trabajó con la comunidad, a través de la Mesa de Turismo, para crear un destino turístico en torno al embalse: Angostura del Biobío.
  - Qué incluye: Tres campings concesionados a emprendedores locales, dos playas de libre acceso, un mirador, un sendero autoguiado con información de la flora local y un arboretum con especies nativas.
Fuentes: Bonneville Power Administration: «Generación de energía eléctrica: De agua a vatios» (EE. UU., dominio público); El Dínamo: «Colbún inaugura Central Angostura» (08/07/2014); MCH: «Colbún pone a operar Angostura» (2014); Wikipedia: «Central hidroeléctrica Angostura» (CC BY-SA 4.0); Colbún: «10 años de Central Angostura» (2024).

### Guía de Quilaco (estación 5)
Recorre la historia de Quilaco, desde los primeros alfareros hasta la misión de 1760, y conoce sus localidades, sus oficios y sus fiestas rurales.
#### Historia de Quilaco
Cuatro hitos, de los primeros pueblos a la formación del poblado.
- Etapa 1: Los primeros alfareros — Pitrén y El Vergel
  - Qué ocurrió: Antes de la llegada de los españoles vivieron en la zona grupos de alfareros que los arqueólogos llaman complejo Pitrén y, más tarde, complejo El Vergel. La cerámica Pitrén se encuentra desde los ríos Huequecura, Biobío y Duqueco hasta el lago Llanquihue.
  - Por qué importa: El pueblo mapuche y el pehuenche consideran a estos primeros ceramistas como sus ancestros. En 2013 la Universidad de Concepción ratificó asentamientos prehispánicos de este tipo en el valle de Santa Bárbara.
- Etapa 2: El nombre Quilaco — Un lugar de aguas
  - Qué significa: Hay dos teorías. Una dice que viene del mapudungun y describe la unión de tres ríos (quila, «tres»; ko, «agua»): Quilaco está rodeada por los ríos Biobío, Quilmes y Lirquén. La otra lo explica como küla (la quila, una caña nativa) y ko: «agua de quila».
  - Un lugar sagrado: Quilaco se identificaba con muchas fuentes de agua que servían para sanar el kutran (la enfermedad) de los mapuche, y era un lugar sacralizado.
- Etapa 3: La misión de 1760 — El 13 de diciembre
  - Qué ocurrió: El 13 de diciembre de 1760 el misionero franciscano Fray Juan Matud creó una casa misional que llamó «Purísima Concepción de Quilaco». Las tierras eran dirigidas entonces por el lonco Mallacán.
  - Antecedentes: Los misioneros del Colegio de San Ildefonso de Chillán entraron al territorio pehuenche después de que, en 1756, los loncos acordaran su ingreso con el gobernador en el Parlamento General del Salto de la Laja. Alrededor de la misión empezó a formarse el pueblo.
- Etapa 4: El canal y el poblamiento — Cómo creció la comuna
  - Qué ocurrió: El poblamiento de Quilaco y de sus localidades se completó con el tiempo por varios caminos: los «enganches» que buscaban trabajadores agrícolas, la construcción del Canal Biobío Sur, los proyectos de la Caja de Colonización, la Reforma Agraria y la parcelación de algunos fundos.
  - El Canal Biobío Sur: Según el Plan Municipal de Cultura, se construyó sin maquinaria, solo con fuerza humana y animal, y lleva agua desde las comunas cordilleranas del Biobío hasta La Araucanía.
#### La comuna y su gente
- Las localidades — Cada sector tiene su identidad
  - Cuáles son: Quilaco, Campamento, Loncopangue y Rucalhue son las localidades más representativas de la comuna por su infraestructura, conectividad y población. También hay sectores como Piñiquihue, Vaitea y Bellavista.
  - Una identidad por sector: Su poblamiento diverso refleja un arraigo local más que una identidad común de la comuna: no hay tradiciones ni celebraciones compartidas por todos los sectores, aunque se mantienen costumbres típicas del centro sur y sur de Chile.
- Artesanía y miel — Oficios de la comuna
  - Qué se hace: En Quilaco se desarrolla sobre todo la artesanía y la producción de miel y de otros productos naturales. En el sector de Bellavista hay telar, mantas y crochet, además de miel y cordero.
  - Para el visitante: El plan de cultura propone que estos productos formen parte de una experiencia turística más amplia, en que los visitantes conozcan la elaboración de la miel, de la madera, de la lana y de los productos de la ganadería.
- Campamento y la ganadería — Un sector nacido del canal
  - Qué ocurrió: El sector Campamento nació por la migración durante la construcción del Canal Biobío Sur. Junto al estero Pile y al río Biobío se desarrollan el fútbol, las fiestas costumbristas y tradiciones ganaderas como la crianza de bovinos y la domadura de equinos.
  - Un detalle: El sector queda en dirección a Mulchén, donde grandes portones recibían antes al viajero.
#### Fiestas y tradiciones
- Fiesta de la Cereza — Loncopangue
  - Qué es: La Feria Costumbrista de la Cereza se celebra en Loncopangue, una de las localidades principales de la comuna. En las reuniones del Plan Municipal de Cultura se destacó la organización y la producción de la Fiesta de la Cereza por parte de la comunidad.
  - El lugar: Loncopangue está junto al río Biobío, rodeado de cerros y bosque.
- Fiesta del Chivo — Piñiquihue
  - Qué es: Piñiquihue, el Rincón, es un sector rural de naturaleza, árboles nativos y tradiciones campesinas. De su ganadería nace la Fiesta del Chivo, que cada año crece en participantes y reúne gastronomía y artesanos del sector.
  - Por qué importa: Los vecinos la reconocen como el mayor hito cultural de la localidad.
- Otras celebraciones — Un calendario rural
  - Cuáles son: El Plan Municipal de Cultura destaca la Feria Costumbrista de Rucalhue, la Feria Sabor Campesino de Campamento, el Festival Quilaco Canta Entre Ríos, la Fiesta Tradicional San Francisco, San Ramón, la Feria Costumbrista de Quilaco y la Cruz de Mayo.
  - Tradiciones por rescatar: En las reuniones con vecinos se pidió retomar tradiciones como la Cruz de Mayo y el Mes de María, y rescatar a cultores campesinos como yerbateros, carboneros, herreros y curadores de semillas.
Fuentes: Wikipedia: «Quilaco» (CC BY-SA 4.0); Plan Municipal de Cultura de Quilaco 2026-2030 (Ministerio de las Culturas).

### Guía de Santa Bárbara (estación 6)
Conoce cómo nació Santa Bárbara, qué la hace distinta y cómo celebra a lo largo del año: de los primeros pueblos del valle al fuerte de 1756, la miel, el río y sus fiestas.
#### Historia de Santa Bárbara
Cuatro hitos, del valle de Nelkewe a la comuna.
- Etapa 1: El valle de Nelkewe — Antes del fuerte
  - Qué ocurrió: Los pehuenches llamaban valle de Nelkewe al lugar donde hoy está Santa Bárbara. En 2013 la Universidad de Concepción ratificó la presencia de asentamientos prehispánicos del complejo Pitrén y El Vergel, que por ahora es el más antiguo conocido del valle.
  - Rastros del camino del inca: Según estudios en curso, el camino del inca habría pasado por sectores de la comuna, como Quillaileo y Lo Nieve, donde quedan restos arqueológicos llamados pircas.
- Etapa 2: Los pehuenches — Gente del piñón
  - Quiénes eran: Los pehuenches son un grupo montañés del pueblo mapuche que vive a ambos lados de la cordillera de los Andes, en el centro sur de Chile y el sudoeste de Argentina.
  - Cómo vivían: Con el piñón hacían harina y una bebida fermentada, y lo guardaban en bodegas bajo tierra. Cazaban ñandúes, guanacos y venados con arco y flecha y con boleadoras.
- Etapa 3: El fuerte y el pueblo — 1756 y 1758
  - Qué ocurrió: Manuel de Amat y Junyent fundó primero el Fuerte de Santa Bárbara, en 1756, con una gran empalizada para proteger la frontera. El pueblo se erigió el 4 de julio de 1758.
  - Por qué importa: Fue la última ciudad fundada por los españoles en la precordillera. Bajo el gobierno de Ambrosio O’Higgins, el fuerte y la ciudad se mejoraron y se convirtieron en una plaza importante de la frontera.
- Etapa 4: Despoblada y repoblada — De 1819 a 1891
  - Qué ocurrió: En enero de 1819 Santa Bárbara quedó despoblada y en 1821 fue incendiada por los realistas. Permaneció en ruinas hasta 1833, cuando comenzó a repoblarse bajo la dirección del comandante Domingo Salvo.
  - Cómo se reconoció: Volvió a ser villa el 2 de enero de 1871 y en 1891 fue decretada comuna.
#### La comuna hoy
- El territorio — Del valle a la cordillera
  - Dónde está: La ciudad está en la ribera norte del río Biobío, a 225 metros sobre el nivel del mar y a 42 kilómetros al sureste de Los Ángeles. La comuna abarca 1.255 km² y limita al sur con Quilaco.
  - Ríos y montañas: Está en la cuenca del Biobío, con ríos como el Duqueco, el Huequecura y el Quillaileo, y lagunas como Agua Blanca, Canicura y Huequecura. Su cumbre más alta, la Sierra Velluda, llega a 3.585 metros y es la más alta de la región.
- Capital Nacional de la Miel — Abejas y flora nativa
  - Qué es: Santa Bárbara es conocida como la Capital Nacional de la Miel. Desde 2016 la comuna tiene una Oficina Municipal de la Miel, que promueve una apicultura sostenible, que cuida a las abejas y sus hábitats.
  - Por qué se distingue: Su miel destaca por sus características únicas, que vienen de la flora nativa y endémica de la zona.
- El río y la aventura — Turismo de naturaleza
  - Qué se hace: La comuna es conocida por actividades al aire libre como rafting, kayak, trekking, ciclismo y pesca. Entre los campings del valle está el Camping Huequecura, que data de 1965.
  - El río, en primer plano: El rafting tuvo su auge antes de la construcción de las centrales Pangue y Ralco. El Festival Bio-Bío Vive es una celebración anual que busca proteger los ríos, con kayak, rafting y actividades culturales y medioambientales.
- Campo y bosque — La economía rural
  - Qué hay: La economía se basa sobre todo en la agricultura, la apicultura y el turismo, que son sus tres pilares. Hay cereales, forrajes y fruticultura, y en los sectores rurales se crían ovinos, bovinos y equinos.
  - El bosque: Más del 50 % del territorio de la comuna se destina a uso forestal, un desarrollo que viene desde la parcelación de tierras tras la Reforma Agraria.
#### Fiestas, música y tradiciones
- Fiesta de Santa Bárbara — Cada 4 de diciembre
  - Qué es: Es la fiesta patronal en honor a Santa Bárbara Bendita, que se celebra desde 1756. Tiene lugar cada 4 de diciembre en el único santuario nacional dedicado a la santa.
  - Quiénes llegan: Atrae a peregrinos de todo el país.
- Festival de la Miel — Cada febrero
  - Qué es: Es un evento con más de 45 años de tradición, que se celebra en febrero y reúne a artistas nacionales e internacionales.
  - Qué se ve: Hay música en vivo, competencias musicales y muestras de danza tradicional, como las del Ballet Folclórico Municipal.
- Otras fiestas del año — Un calendario completo
  - Verano: En enero se celebran el Festival de la Bandurria, en el sector rural de Quillaileo, con música y canto tradicional, y el Festival de Rock Open Air, de dos días. El Rodeo Oficial se realiza en la Media Luna Sergio Rikli Schulz.
  - Septiembre a noviembre: El 18 de septiembre hay Fiesta de la Chilenidad, con campeonato comunal de cueca, desfiles y esquinazos. El 9 de octubre es el aniversario de la comuna, con un desfile oficial, y en noviembre la Fiesta de la Primavera trae desfiles de carros alegóricos hechos por los barrios.
- Ül, cantos pewenche — Estudiantes que cantan su herencia
  - Qué es: Ül es un repertorio de ocho cantos pewenche que transmiten saberes ancestrales, interpretados por estudiantes de Santa Bárbara. Se presentó en diciembre de 2024.
  - Cómo nació: Lo lideró la Red de Educadores Tradicionales con la Seremi de las Culturas del Biobío y el municipio, y fue el primer repertorio indígena del Plan de la Lectura Regional.
Fuentes: Wikipedia: «Santa Bárbara (Chile)» (CC BY-SA 4.0); Ministerio de las Culturas: «Fomento lector en Santa Bárbara culminó con el lanzamiento de Ül, repertorio de cantos pewenche» (09/12/2024).

### Guía del Parque Angostura (estación 7)
Conoce los lugares del Parque Angostura y algunos atractivos cercanos. Los horarios y la apertura de cada lugar pueden cambiar según la temporada: revísalos antes de ir.
#### En el parque
Seis lugares del Parque Angostura.
- Centro de Visitantes — Donde empieza la visita
  - Qué ofrece: Es un espacio para conocer el rol del agua en el ciclo de la vida, la fauna y la flora local, la historia del proyecto Angostura, los hitos de Quilaco y Santa Bárbara y los atractivos turísticos de Angostura del Biobío.
  - Antes de ir: Abre de martes a domingo, con horarios distintos en temporada alta (enero y febrero) y baja, y se visita de forma coordinada. La entrada es liberada. Confirma los horarios con el Centro antes de ir.
- Mirador Central Angostura — La primera vista del embalse
  - Qué es: Desde el Centro de Visitantes hay acceso directo a este mirador, un punto estratégico para ver el embalse en todo su esplendor. Es la primera de las vistas del parque.
  - Cuándo: Está abierto durante la temporada de verano.
- Sendero y Mirador Huequecura — 400 metros con señalética
  - Qué es: Un sendero interpretativo de 400 metros, con señalética para reconocer la flora y la fauna del lugar, que termina en un mirador con vista panorámica al embalse, el muro y la caverna de máquinas de la central.
  - Qué saber: El circuito tiene dificultad media y la visita completa toma cerca de 30 minutos. A la salida hay artesanía, alimentación y souvenirs de emprendedores locales. La entrada es liberada.
- Playas de libre acceso — Quilaco y Santa Bárbara
  - Qué hay: Son dos balnearios públicos gratuitos a orillas del embalse, uno en Quilaco y otro en Santa Bárbara, con baños, embarcadero, salvavidas y contenedores de basura. Emprendedores locales ofrecen arriendo de kayak, paseos por el embalse y productos locales.
  - Cuándo: Abren entre el 15 de diciembre y el 15 de marzo: de lunes a viernes de 13:00 a 21:00 y sábados y domingos de 11:00 a 21:00. Confirma el horario antes de ir.
- Arboretum — Un centro botánico de árboles nativos
  - Qué es: Un centro botánico de 4,2 hectáreas, en la ribera sur del Biobío, en Quilaco, dedicado a conservar la flora local. Se inauguró en octubre de 2017 y tiene un sendero interpretativo de 350 metros.
  - Qué se ve: Hay coihue, guindo santo, pitra, roble, raulí, ciprés de la cordillera y corcolén, entre otras especies nativas, con cerca de 2.000 ejemplares plantados en 2017. Era uno de los compromisos ambientales de la central.
- Observación de aves — Más de 100 especies registradas
  - Qué hay: El embalse y su entorno tienen una zona de avistamiento de aves. Colbún informó en 2024 que se han identificado 101 especies de aves en el entorno de la central.
  - Para identificarlas: En la estación 3 de la app encuentras la Guía de aves del embalse, con fichas de las especies.
#### Cerca del parque
Tres atractivos de Quilaco y Santa Bárbara.
- Puente Quilaco — Tres Aguas
  - Qué es: Un puente de la década de 1950 que une Santa Bárbara con Quilaco. Su nombre en mapudungun es «Tres Aguas».
  - Para qué sirve: Es un punto de observación tranquilo del río y una alternativa de conexión con el sur del país.
- Cordillera Siete Picos — Trikauco
  - Qué es: Una cordillera rocosa y afilada de 1.830 metros de altura, que forma una especie de búnker natural. Fue un lugar estratégico de acogida para los pehuenches.
  - Su nombre: En chedungün se relaciona con Trentren Vilu, la «Serpiente Terrestre». Para recorrerla, el sitio oficial recomienda consultar a los operadores turísticos de la zona.
- Parque Apícola — La miel de Santa Bárbara
  - Qué es: Un parque urbano temático sobre la identidad apícola, de las abejas y la miel, de Santa Bárbara. Tiene floración nativa y melífera, feria de productos locales, estacionamientos, servicios higiénicos y un circuito de calistenia.
  - Dónde: Está en el sector norte de la ciudad, en avenida Federico Puga con Diego Portales. El acceso es liberado y desde allí se ve el volcán Callaqui.
Fuentes: Angostura del Biobío: Centro de Visitantes; Angostura del Biobío: Mirador Central Angostura; Angostura del Biobío: Mirador Huequecura; Angostura del Biobío: Playas de libre acceso; Diario Concepción: «Colbún suma un centro botánico al Parque Angostura» (2017); Colbún: «10 años de Central Angostura» (2024); Angostura del Biobío: Cordillera Siete Picos, Trikauco; Angostura del Biobío: Parque Apícola; Wikipedia: «Quilaco» (CC BY-SA 4.0).

## Aves del embalse Angostura

Según Colbún (5/12/2024), el sector de avistamiento de aves del embalse alberga 101 especies identificadas, que pueden verse por cámaras conectadas en vivo con el Centro de Visitantes. En diciembre de 2023 el Complejo Biobío de Colbún publicó la 1ª Guía de Aves del embalse Angostura (casi cien páginas). Este es el listado de 100 especies de esa guía (confirmado por el equipo), por grupo, con su familia y su categoría UICN cuando se conoce. Las fichas con foto de 7 de ellas están en la Colección del pasaporte.

### Patos, cisnes y caiquenes
- Cisne de cuello negro (Cygnus melancoryphus) — Anatidae, Preocupación menor (LC)
- Cisne coscoroba (Coscoroba coscoroba) — Anatidae, Preocupación menor (LC)
- Pato jergón grande (Anas georgica) — Anatidae, Preocupación menor (LC)
- Pato jergón chico (Anas flavirostris) — Anatidae, Preocupación menor (LC)
- Pato cuchara (Spatula platalea) — Anatidae, Preocupación menor (LC)
- Pato anteojillo (Speculanas specularis) — Anatidae, Casi amenazada (NT)
- Pato real (Mareca sibilatrix) — Anatidae, Preocupación menor (LC)
- Pato colorado (Spatula cyanoptera) — Anatidae, Preocupación menor (LC)
- Pato rana de pico delgado (Oxyura vittata) — Anatidae, Preocupación menor (LC)
- Pato rana de pico ancho (Oxyura ferruginea) — Anatidae, Preocupación menor (LC)
- Pato cortacorrientes (Merganetta armata) — Anatidae, Preocupación menor (LC)
- Pato negro (Netta peposaca) — Anatidae, Preocupación menor (LC)
- Pato capuchino (Spatula versicolor) — Anatidae, Preocupación menor (LC)
- Piuquén (Chloephaga melanoptera) — Anatidae, Preocupación menor (LC)
- Caiquén (Chloephaga picta) — Anatidae, Preocupación menor (LC)

### Taguas, pidenes y zambullidores
- Tagua común (Fulica armillata) — Rallidae, Preocupación menor (LC)
- Tagua de frente roja (Fulica rufifrons) — Rallidae, Preocupación menor (LC)
- Tagua chica (Fulica leucoptera) — Rallidae, Preocupación menor (LC)
- Pidén (Pardirallus sanguinolentus) — Rallidae, Preocupación menor (LC)
- Tagüita (Porphyriops melanops) — Rallidae, Preocupación menor (LC)
- Huala (Podiceps major) — Podicipedidae, Preocupación menor (LC)
- Blanquillo (Podiceps occipitalis) — Podicipedidae, Preocupación menor (LC)
- Picurio (Podilymbus podiceps) — Podicipedidae, Preocupación menor (LC)
- Pimpollo (Rollandia rolland) — Podicipedidae, Preocupación menor (LC)

### Garzas, ibis y otras acuáticas
- Garza grande (Ardea alba) — Ardeidae, Preocupación menor (LC)
- Garza chica (Egretta thula) — Ardeidae, Preocupación menor (LC)
- Garza cuca (Ardea cocoi) — Ardeidae, Preocupación menor (LC)
- Garza boyera (Bubulcus ibis) — Ardeidae, Preocupación menor (LC)
- Huairavo (Nycticorax nycticorax) — Ardeidae, Preocupación menor (LC)
- Huairavillo (Botaurus involucris) — Ardeidae, Preocupación menor (LC)
- Bandurria (Theristicus melanopis) — Threskiornithidae, Preocupación menor (LC)
- Cuervo de pantano (Plegadis chihi) — Threskiornithidae, Preocupación menor (LC)
- Yeco (Nannopterum brasilianum) — Phalacrocoracidae, Preocupación menor (LC)
- Martín pescador (Megaceryle torquata) — Alcedinidae, Preocupación menor (LC)

### Gaviotas, playeros y ribereñas
- Gaviota dominicana (Larus dominicanus) — Laridae, Preocupación menor (LC)
- Gaviota cáhuil (Chroicocephalus maculipennis) — Laridae
- Gaviota andina (Chroicocephalus serranus) — Laridae
- Queltehue (Vanellus chilensis) — Charadriidae, Preocupación menor (LC)
- Becacina (Gallinago magellanica) — Scolopacidae, Preocupación menor (LC)
- Pitotoy grande (Tringa melanoleuca) — Scolopacidae, Casi amenazada (NT)
- Pitotoy chico (Tringa flavipes) — Scolopacidae, Vulnerable (VU)
- Playero de Baird (Calidris bairdii) — Scolopacidae, Preocupación menor (LC)
- Chorlo de collar (Charadrius collaris) — Charadriidae, Preocupación menor (LC)
- Perrito (Himantopus mexicanus) — Recurvirostridae

### Rapaces diurnas y carroñeras
- Cóndor andino (Vultur gryphus) — Cathartidae, Vulnerable (VU)
- Jote de cabeza negra (Coragyps atratus) — Cathartidae, Preocupación menor (LC)
- Jote de cabeza colorada (Cathartes aura) — Cathartidae, Preocupación menor (LC)
- Águila mora (Geranoaetus melanoleucus) — Accipitridae, Preocupación menor (LC)
- Aguilucho común (Geranoaetus polyosoma) — Accipitridae, Preocupación menor (LC)
- Aguilucho de cola rojiza (Buteo ventralis) — Accipitridae
- Vari (Circus cinereus) — Accipitridae, Preocupación menor (LC)
- Peuquito (Astur chilensis) — Accipitridae
- Peuco (Parabuteo unicinctus) — Accipitridae, Preocupación menor (LC)
- Traro o carancho (Caracara plancus) — Falconidae, Preocupación menor (LC)
- Tiuque (Milvago chimango) — Falconidae, Preocupación menor (LC)
- Cernícalo (Falco sparverius) — Falconidae, Preocupación menor (LC)
- Halcón peregrino (Falco peregrinus) — Falconidae, Preocupación menor (LC)
- Halcón perdiguero (Falco femoralis) — Falconidae, Preocupación menor (LC)

### Aves nocturnas
- Lechuza blanca (Tyto furcata) — Tytonidae
- Tucúquere (Bubo magellanicus) — Strigidae, Preocupación menor (LC)
- Chuncho (Glaucidium nana) — Strigidae, Preocupación menor (LC)
- Concón (Strix rufipes) — Strigidae, Preocupación menor (LC)
- Nuco (Asio flammeus) — Strigidae, Preocupación menor (LC)
- Gallina ciega (Systellura longirostris) — Caprimulgidae, Preocupación menor (LC)

### Loros, carpinteros y picaflores
- Choroy (Enicognathus leptorhynchus) — Psittacidae, Preocupación menor (LC)
- Cachaña (Enicognathus ferrugineus) — Psittacidae, Preocupación menor (LC)
- Tricahue (Cyanoliseus patagonus) — Psittacidae, Preocupación menor (LC)
- Carpintero negro (Campephilus magellanicus) — Picidae, Preocupación menor (LC)
- Pitío (Colaptes pitius) — Picidae, Preocupación menor (LC)
- Carpinterito (Dryobates lignarius) — Picidae, Preocupación menor (LC)
- Picaflor chico (Sephanoides sephaniodes) — Trochilidae, Preocupación menor (LC)
- Picaflor gigante (Patagona gigas) — Trochilidae, Preocupación menor (LC)

### Bosque nativo y sotobosque
- Hued-hued del sur (Pteroptochos tarnii) — Rhinocryptidae, Preocupación menor (LC)
- Turca (Pteroptochos megapodius) — Rhinocryptidae, Preocupación menor (LC)
- Chucao (Scelorchilus rubecula) — Rhinocryptidae, Preocupación menor (LC)
- Churrín del sur (Scytalopus magellanicus) — Rhinocryptidae, Preocupación menor (LC)
- Churrín del norte (Scytalopus fuscus) — Rhinocryptidae, Preocupación menor (LC)
- Colilarga (Sylviorthorhynchus desmursii) — Furnariidae, Preocupación menor (LC)
- Rayadito (Aphrastura spinicauda) — Furnariidae, Preocupación menor (LC)
- Comesebo grande (Pygarrhichas albogularis) — Furnariidae, Preocupación menor (LC)
- Cachudito (Anairetes parulus) — Tyrannidae, Preocupación menor (LC)
- Fío-fío (Elaenia albiceps) — Tyrannidae, Preocupación menor (LC)
- Diucón (Pyrope pyrope) — Tyrannidae
- Torcaza (Patagioenas araucana) — Columbidae, Preocupación menor (LC)

### Praderas, matorrales y espacios abiertos
- Tórtola (Zenaida auriculata) — Columbidae, Preocupación menor (LC)
- Perdiz chilena (Nothoprocta perdicaria) — Tinamidae, Preocupación menor (LC)
- Codorniz (Callipepla californica) — Odontophoridae, Preocupación menor (LC)
- Chincol (Zonotrichia capensis) — Passerellidae, Preocupación menor (LC)
- Jilguero (Spinus barbatus) — Fringillidae, Preocupación menor (LC)
- Diuca (Diuca diuca) — Emberizidae, Preocupación menor (LC)
- Loica (Leistes loyca) — Icteridae, Preocupación menor (LC)
- Tordo (Curaeus curaeus) — Icteridae, Preocupación menor (LC)
- Trile (Agelasticus thilius) — Icteridae, Preocupación menor (LC)
- Tenca (Mimus thenca) — Mimidae, Preocupación menor (LC)
- Zorzal (Turdus falcklandii) — Turdidae, Preocupación menor (LC)
- Chercán (Troglodytes aedon) — Troglodytidae, Preocupación menor (LC)
- Colegial (Lessonia rufa) — Tyrannidae, Preocupación menor (LC)
- Golondrina chilena (Tachycineta leucopyga) — Hirundinidae
- Churrete común (Cinclodes patagonicus) — Furnariidae, Preocupación menor (LC)
- Churrete acanelado (Cinclodes fuscus) — Furnariidae, Preocupación menor (LC)
