# Fase 5, paso 5.1 · Plan de generación del APK v1.0.0

Plan técnico para generar el APK instalable de **Pasaporte Digital Visitante Angostura** (`v1.0.0`) sobre Expo SDK 58 y React Native 0.88.1, sin modificar aún el código ni ejecutar compilaciones. Recoge la decisión del equipo del 12/12/2026 (`docs/ROADMAP_cierre.md`, Fase 5): servidor Docker en el notebook conectado al teléfono mediante la zona con cobertura inalámbrica móvil de Windows (`192.168.137.1`) y HTTPS con Caddy, con plan B por HTTP en el puerto `8000` solo para la demostración y funcionamiento íntegro sin conexión (RNF01).

---

## 1. Arquitectura de red para la demostración

### 1.1 Zona con cobertura inalámbrica móvil de Windows (`192.168.137.1`)

La zona con cobertura inalámbrica móvil (*Mobile Hotspot*) de Windows 11 crea una red Wi-Fi propia directamente desde el notebook y asigna de forma estable la dirección **`192.168.137.1`** a la interfaz del punto de acceso del equipo. Esto elimina la dependencia del Wi-Fi institucional (que suele aislar clientes o cambiar direcciones por DHCP) y no requiere conexión a internet para que el teléfono se comunique con el notebook.

Configuración en el notebook antes de la demostración (PowerShell, desde la raíz del repositorio):

1. Activar **Configuración → Red e internet → Zona con cobertura inalámbrica móvil** en Windows 11 y conectar el teléfono Android de demostración a esa red.
2. Confirmar que el adaptador del punto de acceso tenga la IP `192.168.137.1` y que su perfil de red sea **Privado** (consola como administrador si hay que cambiarlo):

   ```powershell
   Get-NetIPAddress -IPAddress 192.168.137.1 | Select-Object InterfaceAlias, IPAddress
   Get-NetConnectionProfile | Select-Object InterfaceAlias, Name, NetworkCategory
   # Si el perfil del punto de acceso aparece como Public:
   # Set-NetConnectionProfile -InterfaceAlias '<InterfaceAlias>' -NetworkCategory Private
   ```

3. Fijar `DIRECCION_SITIO=192.168.137.1` en `infra/.env` (archivo local no versionado) y recrear Caddy para que emita el certificado del sitio para esa IP:

   ```powershell
   docker compose -f infra/docker-compose.yml up -d --build --wait
   docker compose -f infra/docker-compose.yml up -d --force-recreate caddy
   ```

4. Abrir los puertos TCP `80` y `443` en el firewall de Windows **solo** para el perfil Privado y la subred local (y cerrarlos al terminar la demostración, según `infra/README.md`, sección 5):

   ```powershell
   New-NetFirewallRule -DisplayName 'Pasaporte Caddy (demostracion)' -Direction Inbound -Protocol TCP -LocalPort 80,443 -Profile Private -RemoteAddress LocalSubnet -Action Allow
   # Al terminar la demostración:
   # Remove-NetFirewallRule -DisplayName 'Pasaporte Caddy (demostracion)'
   ```

   También revisar `Get-NetFirewallRule -DisplayName '*docker*'` y desactivar cualquier regla que exponga el puerto `443` en el perfil Público.

5. Verificar el stack contra la IP del punto de acceso:

   ```powershell
   powershell -ExecutionPolicy Bypass -File infra\pruebas\verificar_stack.ps1 -Direccion 192.168.137.1
   ```

### 1.2 Comportamiento de Caddy con `tls internal`

En `infra/Caddyfile` (modo demostración activo):

- `{$DIRECCION_SITIO}` con `tls internal` hace que Caddy utilice su autoridad certificadora local (**Caddy Local Authority - ECC Root**, válida por 10 años, almacenada en el volumen Docker `pasaporte_datos_caddy`) para firmar automáticamente el certificado hoja de `192.168.137.1` (válido 12 horas, con renovación automática).
- `default_sni {$DIRECCION_SITIO}` garantiza que Caddy entregue el certificado correcto incluso cuando el cliente conecta a una dirección IP literal (donde TLS no envía extensión SNI).
- El puerto `80` solo responde redirecciones `308` hacia `https://`. El puerto `443` sirve `/api/*`, `/e/*` y `/admin/*` sobre TLS 1.2/1.3 (HTTP/1.1 y HTTP/2), sin registro de accesos ni IP de clientes (RNF09) y con tope de `1 MB` en `/api/*`.
- **Persistencia de la CA:** la raíz de Caddy **no cambia** con `docker compose down`, `up`, `--force-recreate` ni al cambiar `DIRECCION_SITIO`. **Solo** `docker compose down -v` (o borrar el volumen `pasaporte_datos_caddy`) genera una nueva autoridad y exigiría volver a exportar la raíz y recompilar el APK.
- **Resiliencia sin conexión (RNF01):** si el punto de acceso o el servidor no están disponibles durante la presentación, la app sigue operando íntegra sin red (HU01–HU11, colección con fotos locales, desafíos, insignias, quiz de práctica, diploma y compartir) y conserva los eventos en la cola SQLite hasta recuperar la conexión.

---

## 2. Confianza en la CA de Caddy mediante `network_security_config` (config plugin)

### 2.1 Por qué se requiere en Android 7+

Durante la etapa 5 (`docs/especificacion/06_flujo_trabajo.md`, 22/11/2026) se comprobó que **Expo Go en Android no sincroniza por HTTPS** contra Caddy usando la CA local instalada como credencial de usuario: desde Android 7 (API 24, piso de RNF07), las aplicaciones solo confían por defecto en las CA del sistema operativo, salvo que declaren explícitamente otra política en su `network_security_config.xml`. Expo Go es una app precompilada y no permite inyectar esa configuración; el APK propio sí lo permite.

### 2.2 Diseño del config plugin de Expo

Para mantener la carpeta nativa `movil/android/` fuera de Git (ya está en `movil/.gitignore`) y **nunca subir certificados `.crt`/`.pem` al repositorio** (regla de `infra/README.md` y `.gitignore`), la configuración se aplicará mediante un config plugin local de Expo (por ejemplo, `movil/plugins/withSeguridadRed.js`) referenciado en `movil/app.json`.

El plugin opera exclusivamente durante `expo prebuild` (local o en EAS) y **no afecta a Expo Go**:

1. **Exportación local de la raíz de Caddy** (fuera del repositorio, solo parte pública):

   ```powershell
   docker compose -f infra/docker-compose.yml cp caddy:/data/caddy/pki/authorities/local/root.crt "$env:USERPROFILE\Desktop\raiz_caddy_pasaporte.crt"
   ```

2. **Inyección del recurso `@raw/ca_caddy`:** el plugin lee una variable de entorno de compilación —por ejemplo `PASAPORTE_RUTA_CA_CADDY`— que apunta al archivo local `raiz_caddy_pasaporte.crt`. Si la variable está definida, copia el archivo (en formato PEM) a `android/app/src/main/res/raw/ca_caddy.pem` (Android lo referencia como `@raw/ca_caddy`, sin extensión). Si la variable no está definida (por ejemplo, en una futura compilación de piloto con dominio real y certificado público/ACME o emitido por TI), el plugin no incrusta ninguna CA adicional.
3. **Generación de `android/app/src/main/res/xml/network_security_config.xml`:**

   ```xml
   <?xml version="1.0" encoding="utf-8"?>
   <network-security-config>
     <base-config cleartextTrafficPermitted="false">
       <trust-anchors>
         <certificates src="system" />
         <certificates src="@raw/ca_caddy" />
       </trust-anchors>
     </base-config>
   </network-security-config>
   ```

   **Decisiones de diseño de este XML:**
   - Se utiliza **`<base-config>`** en lugar de `<domain-config>` porque la documentación oficial de Android define `<domain>` para nombres de host DNS y el emparejamiento de direcciones IP literales (`192.168.137.1`) en `<domain-config>` presenta inconsistencias entre versiones de Android 7–8 (RNF07 exige Android 7+).
   - Se fija **`cleartextTrafficPermitted="false"`** para bloquear todo tráfico HTTP en claro en el APK principal (RNF08).
   - Se ancla **`@raw/ca_caddy`** en lugar de `<certificates src="user" />`: así la app confía únicamente en las CA del sistema y en la raíz exacta de Caddy de este servidor, sin abrir la app a otras CA de usuario ni requerir pasos manuales en Ajustes de Android para que la app sincronice.
   - **Nota sobre el navegador (Chrome):** el botón «Acceso del personal» (P4) y el escaneo externo de `/e/{código}` se abren en el navegador del teléfono, que no usa el `network_security_config` del APK. Para abrir `https://192.168.137.1/admin/` y `/e/EST-03` sin advertencia en Chrome, sí se debe instalar `raiz_caddy_pasaporte.crt` como certificado de CA de usuario en Android (`infra/README.md`, sección 4).

4. **Registro en `AndroidManifest.xml`:** el plugin utiliza `withAndroidManifest` de `@expo/config-plugins` para establecer `android:networkSecurityConfig="@xml/network_security_config"` en `<application>`.

---

## 3. Plan B: HTTP por el puerto 8000 (solo contingencia de demostración)

Si durante las pruebas en el teléfono físico o antes de la presentación surgiera un bloqueo irrecuperable con TLS/Caddy (por ejemplo, regeneración accidental del volumen `pasaporte_datos_caddy` sin tiempo para recompilar, desfase de reloj del dispositivo o incompatibilidad TLS del terminal), se contempla un **Plan B acotado exclusivamente a la demostración académica** (nunca para piloto ni producción, donde rige RNF08).

### 3.1 Qué cambia en el APK (perfil separado `demo-http`)

- Variable de entorno: `EXPO_PUBLIC_URL_API=http://192.168.137.1:8000` (o `http://127.0.0.1:8000` si el teléfono se mantiene conectado por cable USB con `adb reverse tcp:8000 tcp:8000`).
- El mismo config plugin admite una bandera explícita de compilación (por ejemplo `PASAPORTE_PERMITIR_HTTP_DEMO=1`, ausente por defecto y **nunca** activa en el perfil HTTPS) que genera `network_security_config.xml` con `<base-config cleartextTrafficPermitted="true">` (necesario porque Android 9+ bloquea `http://` por defecto en compilaciones release).
- En la app no se requiere ningún cambio de código TypeScript: `normalizarUrlBase` (`movil/src/sincronizacion/configuracion.ts`) ya acepta `http://` y `https://` con puerto explícito.

### 3.2 Qué cambia en `infra/` (solo si es inalámbrico por hotspot)

- **Con cable USB (`adb reverse tcp:8000 tcp:8000`):** no se toca `infra/docker-compose.yml` ni el firewall; la API sigue escuchando únicamente en `127.0.0.1:8000`.
- **Inalámbrico por hotspot (`192.168.137.1:8000`):** requiere publicar temporalmente `192.168.137.1:8000:8000` en el servicio `api` de `infra/docker-compose.yml` (hoy está en `127.0.0.1:8000:8000`) y abrir TCP `8000` en el firewall de Windows únicamente para `-Profile Private -RemoteAddress LocalSubnet` durante la demostración, revirtiendo ambos cambios al terminar.

### 3.3 Limitaciones aceptadas del Plan B

- Sin cifrado TLS en tránsito para `/api/v1/*` (no cumple RNF08; uso estrictamente contingente en la demo local).
- Sin el tope de `1 MB` ni las cabeceras de seguridad agregadas por Caddy.
- El panel web `/admin/` exige HTTPS por diseño (cookie `__Host-` con atributo `Secure` y verificación de `Origin` contra `https://<DIRECCION_SITIO>`). Por tanto, en Plan B el botón «Acceso del personal» de la app abriría `http://192.168.137.1:8000/admin/` y el ingreso al panel seguiría realizándose por HTTPS (`https://192.168.137.1/admin/`) desde el navegador del notebook o del teléfono con la CA en Chrome.

---

## 4. Variables de entorno `EXPO_PUBLIC_*` para v1.0.0

Expo sustituye las referencias literales `process.env.EXPO_PUBLIC_*` al empaquetar el bundle de JavaScript; por eso deben quedar definidas **antes** de ejecutar `prebuild`/Gradle o declaradas en `eas.json` para el perfil correspondiente.

| Variable | Valor en APK principal (HTTPS) | Valor en Plan B (HTTP) | Valor en APK solo sin conexión | Efecto en la app |
|---|---|---|---|---|
| `EXPO_PUBLIC_URL_API` | `https://192.168.137.1` | `http://192.168.137.1:8000` | *(omitida)* | Base para sincronización (`POST /api/v1/sesiones`, `/eventos`, `DELETE /sesiones/{uuid}`), actualización de contenido (`/version-vigente`, `/paquete`, `/imagenes/{sha256}`), configuración del centro (`/configuracion-centro`) y enlace al panel (`${URL}/admin/`). Sin ella, la app funciona 100 % sin red. |
| `EXPO_PUBLIC_MODO_EQUIPO_CENTRO` | `1` | `1` | `1` o *(omitida)* | Solo el valor exacto `'1'` (`esModoEquipoCentro` en `movil/src/dominio/pin.ts`) habilita en Ajustes la sección «Equipo del centro» («Reiniciar dispositivo» de HU20 y «Acceso del personal» de P4) y la descarga de `/api/v1/configuracion-centro`. Sin `'1'` (teléfono propio del visitante), esa sección no aparece y nunca se descarga el hash ni la sal del PIN. |
| `EXPO_PUBLIC_MEDIR_RNF02` | *(omitida)* | *(omitida)* | *(omitida)* | Solo se activa (`1`) en una compilación temporal si se repite la medición automatizada de RNF02 en el teléfono físico en el paso 5.3; queda desactivada en el APK de entrega. |
| `EXPO_PUBLIC_SERIE_RNF02` | *(omitida)* | *(omitida)* | *(omitida)* | Etiqueta de serie de diagnóstico para RNF02; omitida en entrega. |

**Importante sobre `EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1`:** si se entrega además una variante del APK pensada para teléfonos personales de visitantes (fuera de los equipos facilitados por el centro), dicha variante debe compilarse **sin** `EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1` (o con `0`), cumpliendo el Informe 2 (línea 491 y Tabla 29). Para el teléfono de demostración del equipo, que muestra tanto el recorrido visitante como HU20 y «Acceso del personal», se compila con `EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1`.

---

## 5. Configuración propuesta en `movil/app.json`, marca y `eas.json`

### 5.1 Cambios planificados en `movil/app.json` (y `movil/package.json`)

| Campo | Valor actual | Valor propuesto para v1.0.0 | Observación |
|---|---|---|---|
| `expo.version` y `package.json` `version` | `"0.6.0"` | `"1.0.0"` | Se envía al servidor como `version_app` en `POST /api/v1/sesiones`. |
| `expo.android.package` | *(no definido)* | `"cl.angostura.pasaportedigital"` *(a confirmar por Gerald)* | Identificador único del APK en Android; no cambiar tras instalar sin desinstalar la versión previa. |
| `expo.android.versionCode` | *(no definido)* | `1` | Entero incremental obligatorio para compilaciones Android release. |
| `expo.android.permissions` | *(implícitos)* | Mínimos: `["android.permission.CAMERA", "android.permission.INTERNET"]` | Sin ubicación, micrófono ni acceso a galería/almacenamiento externo (RNF09). Confirmar que `expo-camera` mantiene `microphonePermission: false` y `recordAudioAndroid: false` (ya presentes en `app.json`). |
| `expo.plugins` (cámara) | Ya en español | Conservar: `"La cámara se usa solo para leer los códigos QR de las estaciones."` | Cumple paso 5.1 sin cambios. |
| `expo.plugins` (red) | *(no definido)* | Agregar `./plugins/withSeguridadRed` | Inyecta `network_security_config.xml` y `@raw/ca_caddy` en el prebuild Android. |
| `expo.icon` y `android.adaptiveIcon` | Plantillas azules por defecto de Expo (`movil/assets/images/icon.png` y `android-icon-*.png`) | Reemplazar por ícono de marca autorizada (hexágono naranja `#E09B2D` o fondo azul `#3C6CB1` con isotipo/logo autorizado dentro de la zona segura del 66 % del ícono adaptativo, 1024 × 1024 px) | **Pendiente obligatorio antes de compilar:** hoy los archivos de `movil/assets/images/` siguen siendo el ícono «A» genérico de Expo. |
| `expo-splash-screen` (`image`, `backgroundColor`) | `splash-icon.png` genérico de Expo sobre `#FFFFFF` (`imageWidth: 76`) | Logo autorizado de Angostura del Biobío o Colbún sobre fondo blanco `#FFFFFF` (`imageWidth: 200`, PNG optimizado ≤ 300 KB) | Cumple `04_marca.md` y `docs/fuentes/marca/autorizacion.md` (secciones 3 y 4). |

### 5.2 Perfil de `movil/eas.json` (si se usa EAS o como respaldo)

```json
{
  "cli": { "version": ">= 16.0.0" },
  "build": {
    "demo-https": {
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "env": {
        "EXPO_PUBLIC_URL_API": "https://192.168.137.1",
        "EXPO_PUBLIC_MODO_EQUIPO_CENTRO": "1"
      }
    },
    "demo-http": {
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "env": {
        "EXPO_PUBLIC_URL_API": "http://192.168.137.1:8000",
        "EXPO_PUBLIC_MODO_EQUIPO_CENTRO": "1",
        "PASAPORTE_PERMITIR_HTTP_DEMO": "1"
      }
    },
    "sin-conexion": {
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "env": {
        "EXPO_PUBLIC_MODO_EQUIPO_CENTRO": "1"
      }
    }
  }
}
```

### 5.3 Verificación de compatibilidad de módulos (`movil/package.json`)

Se revisaron todas las dependencias de producción de `movil/package.json` (Expo SDK `~58.0.22`, React Native `0.88.1`):

- **Compatibles con Expo Go y con APK release:** `@expo-google-fonts/oswald`, `@expo/vector-icons`, `expo-camera`, `expo-constants`, `expo-crypto`, `expo-file-system`, `expo-font`, `expo-haptics`, `expo-image`, `expo-linking`, `expo-router`, `expo-secure-store`, `expo-sharing`, `expo-splash-screen`, `expo-sqlite`, `expo-status-bar`, `expo-system-ui`, `react-native-gesture-handler`, `react-native-safe-area-context`, `react-native-screens`, `react-native-svg`, `react-native-view-shot`. Ningún módulo usado en `movil/src/` requiere código nativo fuera de Expo Go.
- **Nota sobre `react-native-reanimated` (`4.7.1`) y `react-native-worklets` (`0.13.0`):** aunque `src/ui/` no los importa (`07_diseno_ui.md`, §6; todas las animaciones usan `Animated` nativo), están listados en `dependencies` de `movil/package.json` y el *autolinking* de React Native los compilará en C++ al generar el APK (exige NDK y CMake en compilación local). No deben eliminarse sin verificar primero si `expo-router` o alguna dependencia los requiere en Expo Go.
- **Contenido empaquetado:** antes de compilar el APK se ejecuta `npm run contenido:copiar` (actualmente v103 con 8 fotos de estaciones y 14 de especies, todas ≤ 300 KB y total muy inferior a 80 MB, RNF12) y `npm run banco:cargar` (120 preguntas del quiz) para garantizar que el paquete integrado en el APK está al día.

---

## 6. Compilación local en Windows frente a EAS Build en la nube

### 6.1 Estado real verificado del equipo Windows 11

- **Java:** `OpenJDK 21.0.11 LTS (Temurin)` ya instalado y en `PATH`.
- **Android SDK:** ya instalado en `C:\Users\geral\AppData\Local\Android\Sdk` (contiene `platform-tools`, `emulator`, `build-tools\36.0.0`, `platforms\android-37.0` y `licenses`).
- **Pendientes en el equipo para compilar localmente:** definir la variable de entorno `ANDROID_HOME` apuntando a `%LOCALAPPDATA%\Android\Sdk` (actualmente vacía en la sesión) y permitir que Gradle o `sdkmanager` instale el NDK y la plataforma API que pida Expo SDK 58 en la primera compilación.
- **EAS CLI:** no está instalado globalmente (`where.exe eas` no encontró el ejecutable); requeriría instalarlo (`npm install -g eas-cli` o `npx eas-cli`), iniciar sesión en una cuenta Expo y configurar el proyecto EAS.

### 6.2 Comparativa

| Criterio | Compilación local (Windows + `prebuild` + Gradle) | EAS Build en la nube (plan gratuito) |
|---|---|---|
| **Dependencia de internet y colas** | Solo necesita internet la primera vez (descarga de dependencias Gradle/NDK); las compilaciones siguientes son locales e inmediatas. | Requiere internet en cada compilación; el plan gratuito tiene cola de espera y cuota mensual limitada de builds Android. |
| **Manejo de la CA local de Caddy (`raiz_caddy_pasaporte.crt`)** | El config plugin lee el `.crt` directamente desde el disco del notebook; el certificado nunca sale del PC ni se sube a terceros. | Obliga a cargar el `.crt` como variable de archivo en EAS (o delegar en `<certificates src="user" />`). |
| **Control del repositorio** | `movil/android/` ya está en `movil/.gitignore` (no se versiona); el APK generado y el keystore `*.jks` se guardan fuera del repositorio. | No genera carpeta `android/` local; agrega `eas.json` y un `projectId` en `app.json`. |
| **Preparación inicial** | Configurar `ANDROID_HOME`, keystore release local y ~4–6 GB de caché de Gradle/NDK en el primer build. | Menor configuración local; gestiona el keystore en los servidores de Expo, pero exige cuenta Expo y conexión estable. |
| **Velocidad de iteración cerca del 20/12** | Alta (cambios de `EXPO_PUBLIC_*` o de la CA se recompilan en pocos minutos sin cola). | Baja si hay cola en el plan gratuito o si se agota la cuota mensual. |

### 6.3 Recomendación

Se recomienda la **compilación local en Windows** como vía principal para generar `v1.0.0`, dado que el notebook ya cuenta con JDK 21 y el Android SDK, permite incrustar la raíz pública de Caddy sin subirla a servicios externos y evita depender de colas de EAS cerca del congelamiento (20/12) y la presentación (21/12).

Se propone igualmente dejar preparado `movil/eas.json` (sección 5.2) como respaldo inmediato en caso de que la primera compilación C++/NDK de React Native 0.88 presentara algún error específico de Windows (p. ej., rutas largas de `cmake`/Ninja, mitigables compilando en una ruta corta o usando EAS Build).

### 6.4 Secuencia resumida de compilación local (referencia para el paso 5.2)

*(Solo referencia de planificación; no ejecutar todavía.)*

1. Generar (una sola vez, fuera del repositorio, p. ej. en `%USERPROFILE%\pasaporte-release\`) un keystore de firma release con `keytool` (`*.jks` está en `.gitignore`, nunca se versiona).
2. Exportar `raiz_caddy_pasaporte.crt` desde el contenedor `caddy` y verificar su huella SHA-256 (`infra/README.md`, sección 4).
3. En PowerShell dentro de `movil/`:
   - Fijar `$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"`.
   - Fijar `$env:EXPO_PUBLIC_URL_API = "https://192.168.137.1"`, `$env:EXPO_PUBLIC_MODO_EQUIPO_CENTRO = "1"` y `$env:PASAPORTE_RUTA_CA_CADDY = "$env:USERPROFILE\Desktop\raiz_caddy_pasaporte.crt"`.
   - Ejecutar `npm run contenido:copiar` y `npm run banco:cargar`.
   - Ejecutar `npx expo prebuild --platform android --clean` (genera `movil/android/` con `network_security_config.xml` y `@raw/ca_caddy` sin versionarlo).
   - Ejecutar `.\android\gradlew.bat -p android assembleRelease`.
4. Copiar `movil\android\app\build\outputs\apk\release\app-release.apk` a una carpeta fuera del repositorio (p. ej. `%USERPROFILE%\Desktop\pasaporte-v1.0.0-https.apk`) y registrar su SHA-256. Nunca hacer commit del `.apk` ni de `movil/android/`.

---

## 7. Decisiones pendientes del guía antes de pasar al paso 5.2

1. **Identificador `android.package`:** confirmar `"cl.angostura.pasaportedigital"` (o indicar otro nombre de paquete).
2. **Gráfica del ícono adaptativo y splash:** confirmar si el ícono de la app usará el logo de Angostura del Biobío, el isotipo/hexágono naranja de la app o el logo de Colbún (siempre sobre fondo autorizado por `04_marca.md`).
3. **Vía de compilación:** aprobar compilación local en Windows como opción principal (con `eas.json` de respaldo).
4. **Variantes a generar:** confirmar si basta con el APK principal (`https://192.168.137.1` + `EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1`) más un APK Plan B (`http://192.168.137.1:8000`) guardado aparte como respaldo de emergencia.
5. **Verificación en teléfono real (paso 5.3):** una vez generado el APK, instalarlo en el teléfono Android físico y comprobar CP-01 a CP-09 en modo avión (incluyendo QR impreso en CP-02 y cámara denegada en CP-04), sincronización real por HTTPS contra `192.168.137.1`, descarga del PIN y reinicio (CP-19/CP-20), «Acceso del personal» hacia `https://192.168.137.1/admin/`, diploma y compartir, y medición de RNF02 en dispositivo físico si el calendario lo permite.
