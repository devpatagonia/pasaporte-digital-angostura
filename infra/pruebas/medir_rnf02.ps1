# Mide y recopila muestras [RNF02] desde adb logcat hacia docs/pruebas/6h/rnf02/ (parte 6h, D7).
# Modos:
#   - Captura (recomendado y fiable): escucha adb logcat en tiempo real mientras se abren estaciones.
#   - Auto: intenta automatizar el ingreso manual con adb shell uiautomator + input (en reapertura o
#     tramos de hasta 8 estaciones nuevas; si falla un control UI, se detiene sin perder lo medido).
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

    [switch]$Continuar
)

$ErrorActionPreference = 'Stop'
$utf8 = [System.Text.UTF8Encoding]::new($false)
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

if ($Modo -eq 'Auto' -and $Serie -ne 'reapertura') {
    Write-Warning (
        "En '$Serie' cada ciclo requiere reiniciar la visita o forzar cierre de Expo Go, donde " +
        "adb shell input no es fiable ante pantallas intermedias. Usa -Modo Captura para '$Serie', " +
        "o -Modo Auto en 'reapertura' desde la pesta$([char]0x00F1)a Escanear."
    )
    exit 2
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
        # Modo Auto para 'reapertura' (desde la pestana Escanear con las 8 estaciones ya visitadas).
        Write-Host "Ejecutando automatizacion adb para '$Serie' ($actual/$Objetivo) desde Escanear..."
        while ($actual -lt $Objetivo) {
            $codigo = $estaciones[$actual % $estaciones.Count]
            $btnIngresar = Buscar-CentroControl -ResourceIds @('escaner-ingresar') -Textos @("Ingresar c$([char]0x00F3)digo")
            if ($null -eq $btnIngresar) {
                throw (
                    "No se encontro el boton 'Ingresar codigo' en Escanear (muestra $($actual + 1)). " +
                    "Retoma con -Modo Captura -Continuar."
                )
            }
            Ejecutar-Adb @('shell', 'input', 'tap', "$($btnIngresar.X)", "$($btnIngresar.Y)") | Out-Null
            Start-Sleep -Milliseconds 600

            $campo = Buscar-CentroControl -ResourceIds @('ingresar-campo') -Textos @("C$([char]0x00F3)digo de la estaci$([char]0x00F3)n")
            if ($null -eq $campo) {
                throw (
                    "No se encontro el campo de codigo (muestra $($actual + 1)). " +
                    "Retoma con -Modo Captura -Continuar."
                )
            }
            Ejecutar-Adb @('shell', 'input', 'tap', "$($campo.X)", "$($campo.Y)") | Out-Null
            Start-Sleep -Milliseconds 250
            Ejecutar-Adb @('shell', 'input', 'text', $codigo) | Out-Null
            Start-Sleep -Milliseconds 250
            # KEYCODE_ENTER (66) dispara onSubmitEditing en VistaIngresarCodigo.
            Ejecutar-Adb @('shell', 'input', 'keyevent', '66') | Out-Null

            $muestra = Esperar-SiguienteMuestra -ProcesoLogcat $proc -TimeoutSegundos $TiempoEsperaMuestraSegundos
            if ($null -eq $muestra) {
                throw (
                    "Tiempo agotado esperando [RNF02] para $codigo (muestra $($actual + 1)). " +
                    "Retoma con -Modo Captura -Continuar."
                )
            }
            Agregar-FilaCsv `
                -RutaCsv $rutaCsv `
                -NombreSerie $Serie `
                -Estacion $muestra.Estacion `
                -Ms $muestra.Ms `
                -HoraIso $muestra.HoraIso
            $actual += 1
            Write-Host "  [$actual/$Objetivo] $($muestra.Estacion) -> $($muestra.Ms) ms"

            Start-Sleep -Milliseconds 400
            # KEYCODE_BACK (4) vuelve a Escanear porque IngresarCodigo uso router.replace.
            Ejecutar-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
            Start-Sleep -Milliseconds 600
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
