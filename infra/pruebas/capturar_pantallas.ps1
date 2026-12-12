# Capturas automaticas del paso 3.3 (prueba manual de la Bienvenida y la lista del Mapa) en el emulador Android.
# Requisitos: emulador encendido en adb, Metro corriendo (npx expo start) y Expo Go con la app abierta.
#
# Que hace:
#   - Guarda la escala de letra, la rotacion y las escalas de animacion del emulador y las restaura al final.
#   - Borra la visita actual desde Ajustes (como el visitante) para llegar a la Bienvenida.
#   - Bienvenida con letra 1,0 y 2,0, y con animaciones en 0 (reducir movimiento), recien abierta.
#   - Comienza una visita sin enviar datos, abre EST-01, EST-04 y EST-08 con Ingresar codigo (EST-08 no tiene
#     desafio, asi que queda completada) y captura Mapa > Estaciones y Pasaporte con letra 1,0 y 2,0.
#   - Guarda el orden de los elementos accesibles (uiautomator) de la Bienvenida y de la lista. Ese orden NO
#     reemplaza escuchar TalkBack: es solo una referencia.
# Limites: la app esta fijada en vertical (app.json "orientation": "portrait"), asi que no hay capturas
# horizontales; el iPad necesita el simulador de iOS (Mac) o un iPad real.
#
# Uso:
#   .\infra\pruebas\capturar_pantallas.ps1                       # todas las escenas
#   .\infra\pruebas\capturar_pantallas.ps1 -Escenas bienvenida   # solo una parte (bienvenida, estaciones, pasaporte)
param(
    [ValidateSet('bienvenida', 'estaciones', 'pasaporte')]
    [string[]]$Escenas = @('bienvenida', 'estaciones', 'pasaporte'),

    [string]$DirectorioSalida = 'docs/capturas/etapa-6/paso-3.3',

    [string]$Adb = 'adb',

    [string]$Dispositivo = '',

    [string]$Url = 'exp://127.0.0.1:8081'
)

$ErrorActionPreference = 'Stop'
$utf8 = [System.Text.UTF8Encoding]::new($false)
# Sin esto, PowerShell 5.1 lee mal los acentos que entrega adb y no encuentra los botones.
[Console]::OutputEncoding = $utf8
$resultados = [System.Collections.Generic.List[string]]::new()

function Argumentos-Adb {
    param([string[]]$ArgsComando)
    if ($Dispositivo) { return @('-s', $Dispositivo) + $ArgsComando }
    return $ArgsComando
}

function Ejecutar-Adb {
    param([string[]]$ArgsComando)
    [string[]]$argsCompletos = @(Argumentos-Adb $ArgsComando)
    # adb pull informa su avance por stderr; en PowerShell 5.1 eso seria un error con 'Stop'. Se decide por el
    # codigo de salida.
    $previo = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { $salida = & $Adb @argsCompletos 2>&1 | ForEach-Object { "$_" } }
    finally { $ErrorActionPreference = $previo }
    if ($LASTEXITCODE -ne 0) { throw "Error de adb ($($ArgsComando -join ' ')): $salida" }
    return ($salida -join "`n")
}

function Leer-Ajuste {
    param([string]$Tabla, [string]$Clave)
    return (Ejecutar-Adb @('shell', 'settings', 'get', $Tabla, $Clave)).Trim()
}

function Escribir-Ajuste {
    param([string]$Tabla, [string]$Clave, [string]$Valor)
    if ($Valor -eq 'null' -or $Valor -eq '') {
        Ejecutar-Adb @('shell', 'settings', 'delete', $Tabla, $Clave) | Out-Null
    }
    else {
        Ejecutar-Adb @('shell', 'settings', 'put', $Tabla, $Clave, $Valor) | Out-Null
    }
}

function Leer-Pantalla {
    Ejecutar-Adb @('shell', 'uiautomator', 'dump', '/sdcard/capturas_dump.xml') | Out-Null
    $xmlTexto = Ejecutar-Adb @('exec-out', 'cat', '/sdcard/capturas_dump.xml')
    if (!$xmlTexto -or !$xmlTexto.Trim().StartsWith('<')) { return $null }
    return [xml]$xmlTexto
}

function Buscar-CentroControl {
    param([string[]]$ResourceIds = @(), [string[]]$Textos = @())
    $doc = Leer-Pantalla
    if ($null -eq $doc) { return $null }
    foreach ($nodo in $doc.SelectNodes('//node')) {
        $rid = [string]$nodo.GetAttribute('resource-id')
        $txt = [string]$nodo.GetAttribute('text')
        $desc = [string]$nodo.GetAttribute('content-desc')
        $coincide = $false
        foreach ($buscado in $ResourceIds) {
            if ($rid -eq $buscado -or $rid.EndsWith(":id/$buscado")) { $coincide = $true; break }
        }
        if (!$coincide) {
            foreach ($texto in $Textos) {
                if ($txt -eq $texto -or $desc -eq $texto) { $coincide = $true; break }
            }
        }
        if ($coincide -and ([string]$nodo.GetAttribute('bounds')) -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') {
            return @{
                X = [int](([int]$Matches[1] + [int]$Matches[3]) / 2)
                Y = [int](([int]$Matches[2] + [int]$Matches[4]) / 2)
            }
        }
    }
    return $null
}

function Esperar-Control {
    param([string[]]$ResourceIds = @(), [string[]]$Textos = @(), [int]$TimeoutSegundos = 60, [string]$Descripcion = 'control')
    $limite = (Get-Date).AddSeconds($TimeoutSegundos)
    $ultimoError = ''
    do {
        try { $centro = Buscar-CentroControl -ResourceIds $ResourceIds -Textos $Textos }
        catch { $centro = $null; $ultimoError = $_.Exception.Message }
        if ($null -ne $centro) { return $centro }
        Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $limite)
    throw "No se encontro: $Descripcion. $ultimoError"
}

function Tocar-Control {
    param([string[]]$ResourceIds = @(), [string[]]$Textos = @(), [string]$Descripcion = 'control')
    $centro = Esperar-Control -ResourceIds $ResourceIds -Textos $Textos -Descripcion $Descripcion
    Ejecutar-Adb @('shell', 'input', 'tap', "$($centro.X)", "$($centro.Y)") | Out-Null
    Start-Sleep -Milliseconds 700
}

function Deslizar-Arriba {
    # Desplaza el contenido hacia arriba (muestra lo de mas abajo) sin llegar a la barra de pestanas.
    Ejecutar-Adb @('shell', 'input', 'swipe', '540', '1650', '540', '650', '400') | Out-Null
    Start-Sleep -Milliseconds 1200
}

function Volver-AlInicio {
    for ($i = 0; $i -lt 6; $i++) {
        Ejecutar-Adb @('shell', 'input', 'swipe', '540', '600', '540', '1700', '150') | Out-Null
    }
    Start-Sleep -Milliseconds 800
}

function Cambiar-Letra {
    param([string]$Escala)
    $actual = Leer-Ajuste 'system' 'font_scale'
    if ([double]::Parse($actual, [Globalization.CultureInfo]::InvariantCulture) -eq [double]::Parse($Escala, [Globalization.CultureInfo]::InvariantCulture)) { return }
    Escribir-Ajuste 'system' 'font_scale' $Escala
    # Expo Go recrea la actividad y recarga la app sola, y en modo desarrollo esa recarga a veces choca con
    # la anterior ("React Native Runtime is shutting down"). Se reinicia Expo Go limpio y se espera a que la
    # app vuelva (la navegacion vuelve a la ruta inicial: quien llama repite la navegacion).
    Start-Sleep -Seconds 2
    Reabrir-App
    Esperar-SinPantallaCarga -Textos @('Comenzar recorrido', 'Escanear')
}

function Capturar {
    param([string]$Nombre)
    $ruta = Join-Path $DirectorioSalida "$Nombre.png"
    Ejecutar-Adb @('shell', 'screencap', '-p', '/sdcard/capturas_tmp.png') | Out-Null
    # adb pull, no exec-out: PowerShell 5.1 corrompe los binarios que pasan por la tuberia.
    Ejecutar-Adb @('pull', '/sdcard/capturas_tmp.png', $ruta) | Out-Null
    $resultados.Add("OK    $Nombre.png")
    Write-Host "  captura: $ruta"
}

function Guardar-OrdenAccesible {
    param([string]$Nombre)
    $doc = Leer-Pantalla
    if ($null -eq $doc) { $resultados.Add("FALLO $Nombre.txt (sin volcado de pantalla)"); return }
    $lineas = [System.Collections.Generic.List[string]]::new()
    $lineas.Add('# Orden de elementos con texto o etiqueta segun uiautomator (no reemplaza escuchar TalkBack).')
    $n = 0
    foreach ($nodo in $doc.SelectNodes('//node')) {
        $txt = [string]$nodo.GetAttribute('text')
        $desc = [string]$nodo.GetAttribute('content-desc')
        # Los glifos de Ionicons son caracteres de uso privado: no son texto que lea el lector.
        # El patron usa escapes de .NET para que el archivo quede en ASCII (PowerShell 5.1 lo lee como ANSI).
        if ($txt -match ('^[' + [char]0x5C + 'uE000-' + [char]0x5C + 'uF8FF' + [char]0x5C + 's]*$')) { $txt = '' }
        if (!$txt -and !$desc) { continue }
        if ($desc -eq 'Tools') { continue } # boton flotante de Expo Go, no es de la app
        $n += 1
        $clase = ([string]$nodo.GetAttribute('class')) -replace '^.*\.', ''
        $etiqueta = if ($desc) { $desc } else { $txt }
        $lineas.Add("$n. [$clase] $etiqueta")
    }
    $ruta = Join-Path $DirectorioSalida "$Nombre.txt"
    [System.IO.File]::WriteAllText($ruta, (($lineas -join "`n") + "`n"), $utf8)
    $resultados.Add("OK    $Nombre.txt")
    Write-Host "  orden accesible: $ruta"
}

function Esperar-SinPantallaCarga {
    param([string[]]$Textos = @('Comenzar recorrido'), [int]$TimeoutSegundos = 150)
    $limite = (Get-Date).AddSeconds($TimeoutSegundos)
    do {
        $doc = Leer-Pantalla
        if ($null -ne $doc) {
            $textos = @($doc.SelectNodes('//node') | ForEach-Object { [string]$_.GetAttribute('text') })
            $cargando = $textos -contains 'Pasaporte Digital Angostura' -or @($textos | Where-Object { $_ -like 'Downloading*' -or $_ -like 'New update*' }).Count -gt 0
            if (!$cargando -and ($null -ne (Buscar-CentroControl -Textos $Textos))) {
                Start-Sleep -Seconds 2
                return
            }
        }
        Start-Sleep -Seconds 1
    } while ((Get-Date) -lt $limite)
    throw 'La pantalla de carga de Expo Go no se retiro a tiempo.'
}

function Reabrir-App {
    Ejecutar-Adb @('shell', 'am', 'force-stop', 'host.exp.exponent') | Out-Null
    # Si se relanza de inmediato, Android a veces descarta el arranque y queda en el inicio.
    Start-Sleep -Seconds 3
    Ejecutar-Adb @('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', $Url) | Out-Null
}

function Ir-ABienvenida {
    # Tras un cambio de letra la app puede estar redibujando: se espera a ver la Bienvenida o las pestanas.
    Esperar-Control -Textos @('Comenzar recorrido', 'Ajustes') -Descripcion 'Bienvenida o pestanas' | Out-Null
    if ($null -ne (Buscar-CentroControl -Textos @('Comenzar recorrido'))) { return }
    Tocar-Control -Textos @('Ajustes') -Descripcion 'pestana Ajustes'
    Tocar-Control -Textos @("Borrar mis datos de este tel$([char]0x00E9)fono") -Descripcion 'Borrar mis datos'
    Tocar-Control -ResourceIds @('android:id/button1') -Descripcion 'confirmacion de borrado'
    Esperar-Control -Textos @('Comenzar recorrido') -Descripcion 'Bienvenida' | Out-Null
    $script:visitaBorrada = $true
}

function Comenzar-Visita {
    Tocar-Control -Textos @('Comenzar recorrido') -Descripcion 'Comenzar recorrido'
    Esperar-Control -ResourceIds @('pantalla-aviso-datos') -Descripcion 'aviso de datos' | Out-Null
    for ($i = 0; $i -lt 4; $i++) { Deslizar-Arriba }
    Tocar-Control -Textos @('Prefiero no enviar') -Descripcion 'Prefiero no enviar'
    Esperar-Control -Textos @('Escanear') -Descripcion 'barra de pestanas' | Out-Null
}

function Abrir-Estacion {
    param([string]$Codigo)
    if ($null -eq (Buscar-CentroControl -ResourceIds @('escaner-ingresar'))) {
        Tocar-Control -Textos @('Escanear') -Descripcion 'pestana Escanear'
    }
    Tocar-Control -ResourceIds @('escaner-ingresar') -Descripcion 'Ingresar codigo'
    Tocar-Control -ResourceIds @('ingresar-campo') -Descripcion 'campo de codigo'
    Ejecutar-Adb @('shell', 'input', 'text', $Codigo) | Out-Null
    Start-Sleep -Milliseconds 250
    Ejecutar-Adb @('shell', 'input', 'keyevent', '66') | Out-Null # ENTER
    Start-Sleep -Seconds 4
    Ejecutar-Adb @('shell', 'input', 'keyevent', '4') | Out-Null # BACK
    Start-Sleep -Seconds 1
    Write-Host "  estacion abierta: $Codigo"
}

function Abrir-ListaEstaciones {
    Tocar-Control -Textos @('Mapa') -Descripcion 'pestana Mapa'
    Volver-AlInicio
    Tocar-Control -Textos @('Estaciones') -Descripcion 'selector Estaciones'
    Start-Sleep -Seconds 1
}

# ---------------------------------------------------------------------------------------------------------
if ((Ejecutar-Adb @('get-state')).Trim() -ne 'device') { throw 'No hay un emulador Android listo en adb.' }
if (!(Test-Path $DirectorioSalida)) { New-Item -ItemType Directory -Path $DirectorioSalida -Force | Out-Null }
# Ruta absoluta: los metodos de .NET (WriteAllText) no usan la ubicacion actual de PowerShell.
$DirectorioSalida = (Resolve-Path $DirectorioSalida).Path

$original = [ordered]@{
    font_scale = Leer-Ajuste 'system' 'font_scale'
    accelerometer_rotation = Leer-Ajuste 'system' 'accelerometer_rotation'
    user_rotation = Leer-Ajuste 'system' 'user_rotation'
    animator_duration_scale = Leer-Ajuste 'global' 'animator_duration_scale'
    transition_animation_scale = Leer-Ajuste 'global' 'transition_animation_scale'
    window_animation_scale = Leer-Ajuste 'global' 'window_animation_scale'
}
Write-Host "Ajustes originales: $(($original.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join ', ')"
$script:visitaBorrada = $false

try {
    # Vertical fija durante toda la corrida.
    Escribir-Ajuste 'system' 'accelerometer_rotation' '0'
    Escribir-Ajuste 'system' 'user_rotation' '0'
    Cambiar-Letra '1.0'

    if ($Escenas -contains 'bienvenida') {
        Write-Host 'Escena: Bienvenida'
        Ir-ABienvenida
        Start-Sleep -Seconds 2
        Capturar '01-bienvenida-letra-1.0'
        Guardar-OrdenAccesible '01-bienvenida-orden-accesible'
        Cambiar-Letra '2.0'
        Capturar '02a-bienvenida-letra-2.0'
        Deslizar-Arriba; Deslizar-Arriba
        Capturar '02b-bienvenida-letra-2.0-final'
        Cambiar-Letra '1.0'

        # Reducir movimiento: Android lo informa cuando las escalas de animacion estan en 0.
        Escribir-Ajuste 'global' 'animator_duration_scale' '0'
        Escribir-Ajuste 'global' 'transition_animation_scale' '0'
        Escribir-Ajuste 'global' 'window_animation_scale' '0'
        Reabrir-App
        Esperar-Control -Textos @('Comenzar recorrido') -TimeoutSegundos 90 -Descripcion 'Bienvenida reabierta' | Out-Null
        # uiautomator ve la Bienvenida bajo la pantalla de carga de Expo Go: se espera a que esta se retire.
        # En modo desarrollo, tras un arranque en frio Expo Go muestra su pantalla de carga (el nombre de la app
        # sobre blanco) aunque uiautomator ya vea la Bienvenida debajo: se espera a que esa pantalla se retire.
        Esperar-SinPantallaCarga
        Capturar '03-bienvenida-reducir-movimiento'
        Escribir-Ajuste 'global' 'animator_duration_scale' $original.animator_duration_scale
        Escribir-Ajuste 'global' 'transition_animation_scale' $original.transition_animation_scale
        Escribir-Ajuste 'global' 'window_animation_scale' $original.window_animation_scale
    }

    if ($Escenas -contains 'estaciones' -or $Escenas -contains 'pasaporte') {
        Write-Host 'Preparando una visita con EST-01, EST-04 y EST-08'
        Ir-ABienvenida
        Comenzar-Visita
        foreach ($codigo in @('EST-01', 'EST-04', 'EST-08')) { Abrir-Estacion $codigo }
    }

    if ($Escenas -contains 'estaciones') {
        Write-Host 'Escena: Mapa > Estaciones'
        Abrir-ListaEstaciones
        Capturar '04a-estaciones-letra-1.0'
        Guardar-OrdenAccesible '04-estaciones-orden-accesible'
        Deslizar-Arriba; Deslizar-Arriba
        Capturar '04b-estaciones-letra-1.0-final'
        Cambiar-Letra '2.0'
        Abrir-ListaEstaciones
        Capturar '05a-estaciones-letra-2.0'
        for ($i = 1; $i -le 4; $i++) {
            Deslizar-Arriba
            Capturar "05$([char](97 + $i))-estaciones-letra-2.0"
        }
        Cambiar-Letra '1.0'
    }

    if ($Escenas -contains 'pasaporte') {
        Write-Host 'Escena: Pasaporte'
        Tocar-Control -Textos @('Pasaporte') -Descripcion 'pestana Pasaporte'
        Volver-AlInicio
        Capturar '06a-pasaporte-letra-1.0'
        Cambiar-Letra '2.0'
        Tocar-Control -Textos @('Pasaporte') -Descripcion 'pestana Pasaporte'
        Volver-AlInicio
        Capturar '07a-pasaporte-letra-2.0'
        for ($i = 1; $i -le 3; $i++) {
            Deslizar-Arriba
            Capturar "07$([char](97 + $i))-pasaporte-letra-2.0"
        }
        Cambiar-Letra '1.0'
    }
}
catch {
    $resultados.Add("FALLO $($_.Exception.Message)")
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}
finally {
    foreach ($par in $original.GetEnumerator()) {
        $tabla = if ($par.Key -like '*_scale' -and $par.Key -ne 'font_scale') { 'global' } else { 'system' }
        try { Escribir-Ajuste $tabla $par.Key $par.Value } catch { Write-Host "No se pudo restaurar $($par.Key)" }
    }
    Write-Host ''
    Write-Host 'Resultado:'
    $resultados | ForEach-Object { Write-Host "  $_" }
    if ($script:visitaBorrada) { Write-Host '  Aviso: se borro la visita que habia en el emulador (desde Ajustes).' }
    Write-Host '  Ajustes del emulador restaurados.'
}
