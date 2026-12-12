# Mide y recopila muestras [RNF02] desde adb logcat hacia docs/pruebas/6h/rnf02/ (parte 6h, D7).
# Modos:
#   - Captura (recomendado y fiable): escucha adb logcat en tiempo real mientras se abren estaciones.
#   - Auto: automatiza las tres series con adb shell uiautomator + input: ingresa el codigo, reinicia la
#     visita cada 8 estaciones (aceptacion y arranque_frio) y fuerza el cierre de Expo Go antes de cada
#     muestra de arranque_frio. Si falla un control UI, se detiene sin perder lo medido (-Continuar).
#   - Resumen: recalcula el resumen estadistico (p95 rango mas proximo = valor 29 de 30) desde un CSV.
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('aceptacion', 'arranque_frio', 'reapertura')]
    [string]$Serie,

    [ValidateSet('Captura', 'Auto', 'Resumen')]
    [string]$Modo = 'Captura',

    [int]$Objetivo = 30,

    [string]$DirectorioSalida = 'docs/pruebas/6h/rnf02',

    [string]$Adb = 'adb',

    [string]$Dispositivo = '',

    [int]$TiempoEsperaMuestraSegundos = 25,

    [switch]$Continuar,

    # URL de Metro que se reabre en arranque_frio (modo Auto).
    [string]$Url = 'exp://127.0.0.1:8081'
)

$ErrorActionPreference = 'Stop'
$utf8 = [System.Text.UTF8Encoding]::new($false)
# Sin esto, PowerShell 5.1 lee mal los acentos que entrega adb y no encuentra los botones.
[Console]::OutputEncoding = $utf8
$patronRnf02 = '\[RNF02\]\s+(EST-\d{2}):\s+(\d+)\s+ms(?:\s+serie=([A-Za-z0-9_-]{1,32}))?'
$estaciones = @('EST-01', 'EST-02', 'EST-03', 'EST-04', 'EST-05', 'EST-06', 'EST-07', 'EST-08')

function Argumentos-Adb {
    param([string[]]$ArgsComando)
    if ($Dispositivo) {
        return @('-s', $Dispositivo) + $ArgsComando
    }
    return $ArgsComando
}

function Ejecutar-Adb {
    param([string[]]$ArgsComando)
    [string[]]$argsCompletos = @(Argumentos-Adb $ArgsComando)
    $salida = & $Adb @argsCompletos 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "Error de adb ($($ArgsComando -join ' ')): $salida"
    }
    return ($salida -join "`n")
}

function Verificar-DispositivoAdb {
    $salida = Ejecutar-Adb @('get-state')
    if ($salida.Trim() -ne 'device') {
        throw "No hay un emulador o dispositivo Android listo en adb (estado: '$salida')."
    }
}

function Calcular-ResumenDesdeCsv {
    param(
        [string]$RutaCsv,
        [string]$NombreSerie
    )
    if (!(Test-Path $RutaCsv)) {
        throw "No existe el archivo CSV: $RutaCsv"
    }
    $filas = @(Import-Csv -Path $RutaCsv)
    $cantidad = $filas.Count
    if ($cantidad -eq 0) {
        throw "El archivo CSV no contiene muestras: $RutaCsv"
    }
    $valores = @($filas | ForEach-Object { [int]$_.ms } | Sort-Object)
    # D7: p95 por rango mas proximo (para 30 muestras, valor 29 de 30 en orden ascendente).
    $indiceP95 = [int][Math]::Ceiling(0.95 * $cantidad) - 1
    if ($indiceP95 -lt 0) { $indiceP95 = 0 }
    if ($indiceP95 -ge $cantidad) { $indiceP95 = $cantidad - 1 }
    $p95 = $valores[$indiceP95]

    if (($cantidad % 2) -eq 1) {
        $mediana = [double]$valores[[int][Math]::Floor($cantidad / 2)]
    }
    else {
        $mitad = [int]($cantidad / 2)
        $mediana = ([double]$valores[$mitad - 1] + [double]$valores[$mitad]) / 2.0
    }

    $sobre2000 = @($valores | Where-Object { $_ -gt 2000 }).Count
    $resumen = [ordered]@{
        caso = 'RNF02'
        decision = 'D7'
        serie = $NombreSerie
        fecha_calculo_utc = (Get-Date).ToUniversalTime().ToString('o')
        cantidad = $cantidad
        rango_p95_uno_based = $indiceP95 + 1
        minimo_ms = $valores[0]
        mediana_ms = [Math]::Round($mediana, 2)
        p95_ms = $p95
        maximo_ms = $valores[$cantidad - 1]
        sobre_2000_ms = $sobre2000
        umbral_rnf02_ms = 2000
        cumple_rnf02 = ($p95 -le 2000)
        muestras_descartadas = 0
    }
    return $resumen
}

function Guardar-Resumen {
    param(
        [string]$RutaCsv,
        [string]$RutaResumen,
        [string]$NombreSerie
    )
    $resumen = Calcular-ResumenDesdeCsv -RutaCsv $RutaCsv -NombreSerie $NombreSerie
    $json = ($resumen | ConvertTo-Json -Depth 4) -replace "`r`n", "`n"
    [System.IO.File]::WriteAllText($RutaResumen, "$json`n", $utf8)
    Write-Host ''
    Write-Host "Resumen de la serie '$NombreSerie' ($($resumen.cantidad) muestras, 0 descartadas):"
    Write-Host "  Minimo:      $($resumen.minimo_ms) ms"
    Write-Host "  Mediana:     $($resumen.mediana_ms) ms"
    Write-Host "  p95 (#$($resumen.rango_p95_uno_based)/$($resumen.cantidad)): $($resumen.p95_ms) ms"
    Write-Host "  Maximo:      $($resumen.maximo_ms) ms"
    Write-Host "  > 2000 ms:   $($resumen.sobre_2000_ms)"
    Write-Host "  Cumple <=2s: $($resumen.cumple_rnf02)"
    Write-Host "  CSV:         $RutaCsv"
    Write-Host "  JSON:        $RutaResumen"
}

function Inicializar-Csv {
    param([string]$RutaCsv)
    $carpeta = Split-Path -Path $RutaCsv -Parent
    if ($carpeta -and !(Test-Path $carpeta)) {
        New-Item -ItemType Directory -Path $carpeta -Force | Out-Null
    }
    if ($Continuar -and (Test-Path $RutaCsv)) {
        $existentes = @(Import-Csv -Path $RutaCsv)
        return $existentes.Count
    }
    [System.IO.File]::WriteAllText($RutaCsv, "serie,estacion,ms,hora`n", $utf8)
    return 0
}

function Agregar-FilaCsv {
    param(
        [string]$RutaCsv,
        [string]$NombreSerie,
        [string]$Estacion,
        [int]$Ms,
        [string]$HoraIso
    )
    $linea = "$NombreSerie,$Estacion,$Ms,$HoraIso`n"
    [System.IO.File]::AppendAllText($RutaCsv, $linea, $utf8)
}

function Iniciar-ProcesoLogcat {
    Ejecutar-Adb @('logcat', '-c') | Out-Null
    $psi = [System.Diagnostics.ProcessStartInfo]::new()
    $psi.FileName = $Adb
    [string[]]$argsLogcat = @(Argumentos-Adb @('logcat', '-v', 'time', 'ReactNativeJS:I', '*:S'))
    $psi.Arguments = ($argsLogcat -join ' ')
    $psi.UseShellExecute = $false
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $false
    $psi.StandardOutputEncoding = [System.Text.Encoding]::UTF8
    $psi.CreateNoWindow = $true
    $proc = [System.Diagnostics.Process]::new()
    $proc.StartInfo = $psi
    [void]$proc.Start()
    return $proc
}

function Buscar-CentroControl {
    param(
        [string[]]$ResourceIds,
        [string[]]$Textos = @()
    )
    Ejecutar-Adb @('shell', 'uiautomator', 'dump', '/sdcard/rnf02_dump.xml') | Out-Null
    $xmlTexto = Ejecutar-Adb @('exec-out', 'cat', '/sdcard/rnf02_dump.xml')
    if (!$xmlTexto -or !$xmlTexto.Trim().StartsWith('<')) {
        return $null
    }
    [xml]$doc = $xmlTexto
    $nodos = $doc.SelectNodes('//node')
    foreach ($nodo in $nodos) {
        $rid = [string]$nodo.GetAttribute('resource-id')
        $txt = [string]$nodo.GetAttribute('text')
        $desc = [string]$nodo.GetAttribute('content-desc')
        $coincide = $false
        foreach ($buscado in $ResourceIds) {
            if ($rid -eq $buscado -or $rid.EndsWith(":id/$buscado")) {
                $coincide = $true
                break
            }
        }
        if (!$coincide) {
            foreach ($texto in $Textos) {
                if ($txt -eq $texto -or $desc -eq $texto) {
                    $coincide = $true
                    break
                }
            }
        }
        if ($coincide) {
            $bounds = [string]$nodo.GetAttribute('bounds')
            if ($bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') {
                $x = [int](([int]$Matches[1] + [int]$Matches[3]) / 2)
                $y = [int](([int]$Matches[2] + [int]$Matches[4]) / 2)
                return @{ X = $x; Y = $y }
            }
        }
    }
    return $null
}

function Esperar-Control {
    param(
        [string[]]$ResourceIds = @(),
        [string[]]$Textos = @(),
        [int]$TimeoutSegundos = 60,
        [string]$Descripcion = 'control'
    )
    $limite = (Get-Date).AddSeconds($TimeoutSegundos)
    do {
        try {
            $centro = Buscar-CentroControl -ResourceIds $ResourceIds -Textos $Textos
        }
        catch {
            $centro = $null
            $ultimoError = $_.Exception.Message
        }
        if ($null -ne $centro) {
            return $centro
        }
        Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $limite)
    throw "No se encontro: $Descripcion. $ultimoError Retoma con -Continuar."
}

function Tocar-Control {
    param(
        [string[]]$ResourceIds = @(),
        [string[]]$Textos = @(),
        [string]$Descripcion = 'control'
    )
    $centro = Esperar-Control -ResourceIds $ResourceIds -Textos $Textos -Descripcion $Descripcion
    Ejecutar-Adb @('shell', 'input', 'tap', "$($centro.X)", "$($centro.Y)") | Out-Null
    Start-Sleep -Milliseconds 700
}

# Borra la visita desde Ajustes, como el visitante, y comienza otra sin enviar datos.
function Reiniciar-Visita {
    if ($null -eq (Buscar-CentroControl -ResourceIds @('pantalla-bienvenida'))) {
        Tocar-Control -Textos @('Ajustes') -Descripcion 'pestana Ajustes'
        Tocar-Control -Textos @("Borrar mis datos de este tel$([char]0x00E9)fono") -Descripcion 'Borrar mis datos'
        Tocar-Control -ResourceIds @('android:id/button1') -Descripcion 'confirmacion de borrado'
    }
    Tocar-Control -Textos @('Comenzar recorrido') -Descripcion 'Comenzar recorrido'
    Esperar-Control -ResourceIds @('pantalla-aviso-datos') -Descripcion 'aviso de datos' | Out-Null
    Ejecutar-Adb @('shell', 'input', 'swipe', '540', '1900', '540', '200', '250') | Out-Null
    Ejecutar-Adb @('shell', 'input', 'swipe', '540', '1900', '540', '200', '250') | Out-Null
    Start-Sleep -Milliseconds 800
    Tocar-Control -Textos @('Prefiero no enviar') -Descripcion 'Prefiero no enviar'
    Esperar-Control -Textos @('Escanear') -Descripcion 'barra de pestanas' | Out-Null
}

function Reabrir-App {
    Ejecutar-Adb @('shell', 'am', 'force-stop', 'host.exp.exponent') | Out-Null
    # Si se relanza de inmediato, Android a veces descarta el arranque y queda en el inicio.
    Start-Sleep -Seconds 3
    Ejecutar-Adb @('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', $Url) | Out-Null
    Esperar-Control -Textos @('Escanear') -TimeoutSegundos 90 -Descripcion 'app reabierta' | Out-Null
    Start-Sleep -Seconds 2
}

function Esperar-SiguienteMuestra {
    param(
        [System.Diagnostics.Process]$ProcesoLogcat,
        [int]$TimeoutSegundos
    )
    $limite = (Get-Date).AddSeconds($TimeoutSegundos)
    while ((Get-Date) -lt $limite) {
        $tarea = $ProcesoLogcat.StandardOutput.ReadLineAsync()
        while (!$tarea.IsCompleted) {
            if ((Get-Date) -ge $limite) {
                return $null
            }
            Start-Sleep -Milliseconds 100
        }
        $linea = $tarea.Result
        if ($null -eq $linea) {
            return $null
        }
        if ($linea -match $patronRnf02) {
            return @{
                Estacion = $Matches[1]
                Ms = [int]$Matches[2]
                SerieLog = if ($Matches[3]) { $Matches[3] } else { '' }
                HoraIso = (Get-Date).ToString('o')
            }
        }
    }
    return $null
}

$rutaCsv = Join-Path $DirectorioSalida "$Serie.csv"
$rutaResumen = Join-Path $DirectorioSalida "resumen_$Serie.json"

if ($Modo -eq 'Resumen') {
    Guardar-Resumen -RutaCsv $rutaCsv -RutaResumen $rutaResumen -NombreSerie $Serie
    exit 0
}

Verificar-DispositivoAdb
$actual = Inicializar-Csv -RutaCsv $rutaCsv
if ($actual -ge $Objetivo) {
    Write-Host "La serie '$Serie' ya tiene $actual muestras (>= $Objetivo). Recalculando resumen."
    Guardar-Resumen -RutaCsv $rutaCsv -RutaResumen $rutaResumen -NombreSerie $Serie
    exit 0
}

$proc = Iniciar-ProcesoLogcat
try {
    if ($Modo -eq 'Captura') {
        Write-Host "Escuchando [RNF02] en adb logcat para la serie '$Serie' ($actual/$Objetivo)..."
        Write-Host 'Abre cada estacion en el emulador (QR o Ingresar codigo). Ctrl+C detiene sin perder filas.'
        $ultimoAnunciado = -1
        while ($actual -lt $Objetivo) {
            if ($actual -ne $ultimoAnunciado) {
                $sugerida = $estaciones[$actual % $estaciones.Count]
                Write-Host "  Esperando muestra $($actual + 1)/$Objetivo (sugerida: $sugerida)..."
                $ultimoAnunciado = $actual
            }
            $linea = $proc.StandardOutput.ReadLine()
            if ($null -eq $linea) {
                throw 'adb logcat finalizo inesperadamente.'
            }
            if ($linea -match $patronRnf02) {
                $estacion = $Matches[1]
                $ms = [int]$Matches[2]
                $hora = (Get-Date).ToString('o')
                Agregar-FilaCsv -RutaCsv $rutaCsv -NombreSerie $Serie -Estacion $estacion -Ms $ms -HoraIso $hora
                $actual += 1
                Write-Host "  [$actual/$Objetivo] $estacion -> $ms ms ($hora)"
            }
        }
    }
    else {
        Write-Host "Ejecutando automatizacion adb para '$Serie' ($actual/$Objetivo)..."
        while ($actual -lt $Objetivo) {
            $codigo = $estaciones[$actual % $estaciones.Count]
            if ($Serie -eq 'arranque_frio') {
                Reabrir-App
            }
            # Visita nueva al comenzar cada tanda de 8 estaciones no visitadas.
            if ($Serie -ne 'reapertura' -and ($actual % $estaciones.Count) -eq 0) {
                Reiniciar-Visita
                if ($Serie -eq 'arranque_frio') {
                    Reabrir-App
                }
            }
            if ($null -eq (Buscar-CentroControl -ResourceIds @('escaner-ingresar'))) {
                Tocar-Control -Textos @('Escanear') -Descripcion 'pestana Escanear'
            }
            Tocar-Control -ResourceIds @('escaner-ingresar') -Descripcion 'Ingresar codigo'
            Tocar-Control -ResourceIds @('ingresar-campo') -Descripcion 'campo de codigo'
            Ejecutar-Adb @('shell', 'input', 'text', $codigo) | Out-Null
            Start-Sleep -Milliseconds 250
            # KEYCODE_ENTER (66) dispara onSubmitEditing en VistaIngresarCodigo.
            Ejecutar-Adb @('shell', 'input', 'keyevent', '66') | Out-Null

            # No se lee la pantalla hasta tener la muestra, para no cargar el equipo mientras se mide.
            $muestra = Esperar-SiguienteMuestra -ProcesoLogcat $proc -TimeoutSegundos $TiempoEsperaMuestraSegundos
            if ($null -eq $muestra) {
                throw "Tiempo agotado esperando [RNF02] para $codigo (muestra $($actual + 1)). Retoma con -Continuar."
            }
            Agregar-FilaCsv `
                -RutaCsv $rutaCsv `
                -NombreSerie $Serie `
                -Estacion $muestra.Estacion `
                -Ms $muestra.Ms `
                -HoraIso $muestra.HoraIso
            $actual += 1
            Write-Host "  [$actual/$Objetivo] $($muestra.Estacion) -> $($muestra.Ms) ms"
            if ($muestra.Estacion -ne $codigo) {
                throw "Se esperaba $codigo y se midio $($muestra.Estacion). Revisa la serie."
            }

            Start-Sleep -Milliseconds 1500
            # KEYCODE_BACK (4) vuelve a Escanear porque IngresarCodigo uso router.replace.
            Ejecutar-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
            Start-Sleep -Milliseconds 800
        }
    }
}
finally {
    if ($proc -and !$proc.HasExited) {
        try { $proc.Kill() } catch {}
    }
    if ($proc) { $proc.Dispose() }
}

Guardar-Resumen -RutaCsv $rutaCsv -RutaResumen $rutaResumen -NombreSerie $Serie
