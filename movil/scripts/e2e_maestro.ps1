# Corre los casos CP-01 a CP-09 con Maestro en un emulador Android, en modo avion.
# Expo Go (por defecto): requiere Metro corriendo en el puerto 8081.
# APK: powershell -File scripts\e2e_maestro.ps1 -AppId cl.angostura.pasaportedigital -AppUrl ''
# ADVERTENCIA: cada caso borra los datos de la app (clearState). Solo admite emuladores.
param(
    [string]$AppId = 'host.exp.exponent',
    [string]$AppUrl = 'exp://127.0.0.1:8081',
    [string]$Salida = '..\docs\capturas\etapa-7\e2e',
    [string[]]$Casos = @('CP-01', 'CP-02', 'CP-03', 'CP-04', 'CP-05', 'CP-06', 'CP-07', 'CP-08', 'CP-09'),
    [double]$Letra = 1.0,
    # Asistente (chat con internet): el emulador queda CON conexion (sin modo avion). Con -SinServidor ademas se
    # quita el tunel al servidor (adb reverse del puerto 8000): la app no lo alcanza y el chat debe decir que no
    # esta disponible. El resto de los casos siguen corriendo en modo avion.
    [switch]$ConInternet,
    [switch]$SinServidor
)

$movil = Split-Path -Parent $PSScriptRoot
$Casos = @($Casos | ForEach-Object { $_ -split ',' })
$serial = @(adb devices | Select-String '^(\S+)\s+device$' | ForEach-Object { $_.Matches[0].Groups[1].Value })
if ($serial.Count -ne 1 -or $serial[0] -notlike 'emulator-*') {
    Write-Error "Se necesita exactamente un emulador conectado y ningun otro dispositivo. Encontrado: $($serial -join ', ')"
    exit 2
}
$puertoMetro = if ($AppUrl -match ':(\d+)$') { [int]$Matches[1] } else { 8081 }
if ($AppUrl -and -not (Get-NetTCPConnection -LocalPort $puertoMetro -State Listen -ErrorAction SilentlyContinue)) {
    Write-Error "Metro no esta escuchando en el puerto $puertoMetro."
    exit 2
}

$env:MAESTRO_CLI_NO_ANALYTICS = 'true'
$env:MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED = 'true'
$maestro = 'C:\maestro\bin\maestro.bat'
$destino = [IO.Path]::GetFullPath((Join-Path $movil $Salida))
New-Item -ItemType Directory -Force $destino | Out-Null

$letraPrevia = (adb shell settings get system font_scale).Trim()
$avionPrevio = (adb shell settings get global airplane_mode_on).Trim()
# Sin el teclado en pantalla, «hideKeyboard» de Maestro pulsa Atras y sale de la pantalla: se fija y se restaura.
$tecladoPrevio = (adb shell settings get secure show_ime_with_hard_keyboard).Trim()
$resultados = @()
try {
    adb reverse tcp:$puertoMetro tcp:$puertoMetro | Out-Null
    if ($SinServidor) { adb reverse --remove tcp:8000 | Out-Null } else { adb reverse tcp:8000 tcp:8000 | Out-Null }
    if ($ConInternet) { adb shell cmd connectivity airplane-mode disable } else { adb shell cmd connectivity airplane-mode enable }
    adb shell settings put secure show_ime_with_hard_keyboard 1
    adb shell settings put system font_scale $Letra.ToString([Globalization.CultureInfo]::InvariantCulture)

    Push-Location $destino
    foreach ($caso in $Casos) {
        $inicio = Get-Date
        $registro = Join-Path $env:TEMP "maestro_$caso.log"
        & $maestro test -e "APP_ID=$AppId" -e "APP_URL=$AppUrl" (Join-Path $movil ".maestro\$caso.yaml") *> $registro
        $estado = if ($LASTEXITCODE -eq 0) { 'PASA' } else { 'FALLA' }
        if ($estado -eq 'FALLA') { adb exec-out screencap -p | Out-Null; adb shell screencap -p /sdcard/fallo.png; adb pull /sdcard/fallo.png (Join-Path $destino "${caso}_FALLA.png") | Out-Null }
        Get-ChildItem "$env:USERPROFILE\.maestro\tests" -Recurse -Filter "$caso*.png" | Where-Object LastWriteTime -ge $inicio |
            Copy-Item -Destination $destino -Force
        $detalle = (Select-String -Path $registro -Pattern 'FAILED' | Select-Object -First 1).Line
        $resultados += [pscustomobject]@{ Caso = $caso; Resultado = $estado; Detalle = "$detalle".Trim(); Registro = $registro }
        Write-Host "$caso $estado $detalle"
    }
    Pop-Location
}
finally {
    adb reverse tcp:8000 tcp:8000 | Out-Null
    if ($tecladoPrevio -in @('0', '1')) { adb shell settings put secure show_ime_with_hard_keyboard $tecladoPrevio }
    if ($avionPrevio -ne '1') { adb shell cmd connectivity airplane-mode disable }
    if ($letraPrevia -and $letraPrevia -ne 'null') { adb shell settings put system font_scale $letraPrevia }
}

$lineas = @("# Resultados Maestro ($(Get-Date -Format 'yyyy-MM-dd HH:mm'))", '', "App: ``$AppId``. Letra: $Letra. Emulador $(if ($ConInternet) { 'con internet' } else { 'en modo avion' })$(if ($SinServidor) { ' y sin servidor' }).", '', '| Caso | Resultado | Detalle |', '|---|---|---|')
$lineas += $resultados | ForEach-Object { "| $($_.Caso) | $($_.Resultado) | $($_.Detalle) |" }
$lineas | Out-File -Encoding utf8 (Join-Path $destino 'resumen.md')
if ($resultados.Resultado -contains 'FALLA') { exit 1 }
