# Paso 4.3 · Verificación de la auditoría visual de la etapa 6

Capturas tomadas en el emulador Android (Expo Go) después de corregir los hallazgos importantes de
`docs/revisiones/auditoria_visual_etapa6.md`.

| Archivo | Qué muestra | Hallazgo |
|---|---|---|
| `01-estaciones.png`, `02-estaciones-final-guiada.png` | Lista de estaciones con las capturas al día; EST-08 marcada «Estación guiada» | I2 |
| `03-ajustes-arriba.png`, `04-ajustes-decision-acerca.png` | Ajustes: decisión de envío vigente con «Cambiar mi decisión» y «Acerca de» con logo, versión de la app y del contenido | I1 |
| `05-quiz-pregunta-1-0.3s.png`, `06-quiz-pregunta-2-0.3s.png` | Quiz a 0,3 s de cambiar de pregunta: el encabezado ya no se mete bajo la barra de estado | I3 |
| `07`, `08`, `08b-estaciones-letra-2.0*.png` | Estaciones con letra al 200 % | I4 |
| `09-pasaporte-letra-2.0-lista.png` | Lista del Pasaporte con letra al 200 %: la cifra cabe en el hexágono y la marca queda en la esquina | I4 |
| `10-quiz-estacion-no-disponible.png` | Quiz con una estación aún no visitada: aviso «no disponible» | I5 |
| `11` a `14-quiz-*-letra-2.0.png` | Configuración, pregunta y respuesta del quiz con letra al 200 % | I5 |
| `15-ajustes-confirmar-borrado.png` | Confirmación de «Borrar mis datos de este teléfono» | I5 |
| `16-bienvenida-aviso-borrado.png` | Bienvenida tras borrar una visita enviada: «1 borrado confirmado por el servidor» | I5 |
| `17`, `18-bienvenida-letra-2.0*.png` | Bienvenida con letra al 200 %: la mascota se oculta, el contenido se desplaza y el botón queda fijo al pie | I5 |
| `19`, `20-bienvenida-aviso-letra-2.0*.png` | El mismo aviso de borrado con letra al 200 % | I5 |

Para 15 a 20 se hicieron dos visitas de prueba con envío aceptado (estación 1), enviadas a la API local y borradas
desde Ajustes; antes se respaldó la base de desarrollo con `infra/respaldar_bd.ps1`. El estado «menos de 5
preguntas» del quiz no se alcanza con el banco real (mínimo 5 por estación y dificultad).
