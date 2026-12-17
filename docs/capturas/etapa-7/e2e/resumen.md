# CP-01 a CP-09 automatizados con Maestro (17/12/2026)

Emulador Android (Pixel 4, API 37), app en Expo Go con Metro local, modo avión, letra 1,0. Maestro 2.14.0.
Cada caso pasó en su última ejecución; no fueron todos en una sola tanda.

| Caso | Resultado | Evidencia | Qué no cubre |
|---|---|---|---|
| CP-01 | Pasa | CP-01_mapa, CP-01_lista_final | Que la sesión no guarde datos personales (no se ve en la interfaz) |
| CP-02 | Parcial | CP-02_estacion | Lectura del QR con cámara y apertura en 2 s o menos |
| CP-03 | Pasa | CP-03_error, CP-03_sin_visita | |
| CP-04 | Pasa | CP-04_camara_denegada, CP-04_estacion_2 | |
| CP-05 | Pasa | CP-05_lista | |
| CP-06 | Pasa | CP-06_coleccion, CP-06_ficha | |
| CP-07 | Pasa en interfaz | CP-07_incorrecta, CP-07_correcta, CP-07_primer_intento | Que el indicador cuente solo el primer intento (RN05) |
| CP-08 | Pasa | CP-08_notificacion, CP-08_sin_repetir | |
| CP-09 | Pasa | CP-09_recuperado | Recuperación del 100 %: se comprueban los sellos, no insignias ni respuestas |

Para repetir: con Metro en marcha, `powershell -ExecutionPolicy Bypass -File movil\scripts\e2e_maestro.ps1`.
Con poca memoria libre conviene correr los casos de a pocos (`-Casos CP-01,CP-02`). El guion reescribe este archivo.
