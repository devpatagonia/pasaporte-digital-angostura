# Prueba automatica y capturas de los avisos (notificacion, hoja de retroalimentacion y error en su lugar) en el
# emulador Android. Requisitos: emulador encendido en adb, Metro corriendo (npx expo start) y Expo Go con la app.
#
# Que hace (con letra 1,0 y 2,0 por omision; guarda y restaura la escala de letra y la rotacion):
#   - Si no hay visita, la comienza sin enviar datos (Prefiero no enviar). NO borra datos del emulador.
#   - notificacion: Ajustes > Desarrollo > Simular visita; captura el aviso, comprueba que se cierra al tocarlo.
#   - desafio: abre EST-01 y responde su desafio. Prueba opciones hasta ver una hoja incorrecta y una correcta
#     (CP-07: la hoja aparece en ambos intentos). Comprueba que tocar fuera NO cierra la hoja, que atras la cierra
#     y que «Ver la explicacion» la reabre.
#   - quiz: Pasaporte > Jugar quiz > Comenzar; responde una pregunta y captura la hoja.
#   - error: Ingresar codigo EST-99; el error sale bajo el campo y no como notificacion (CP-03).
# Cada comprobacion queda como OK o FALLO en el resumen final; el codigo de salida es 1 si algo fallo.
# La lectura con TalkBack (foco en la hoja) NO se puede automatizar: se escucha en el telefono.
#
# Uso:
#   .\infra\pruebas\capturar_avisos.ps1
#   .\infra\pruebas\capturar_avisos.ps1 -Escenas desafio,error -Letras 1.0
param(
    [ValidateSet('notificacion', 'desafio', 'quiz', 'error')]
    [string[]]$Escenas = @('notificacion', 'desafio', 'quiz', 'error'),

    [string[]]$Letras = @('1.0', '2.0'),

    [string]$DirectorioSalida = 'docs/capturas/etapa-7/avisos',

    [string]$Adb = 'adb',

    [string]$Dispositivo = '',

    [string]$Url = 'exp://127.0.0.1:8081'
)

$ErrorActionPreference = 'Stop'
$utf8 = [System.Text.UTF8Encoding]::new($false)
# Sin esto, PowerShell 5.1 lee mal los acentos que entrega adb y no encuentra los botones.
[Console]::OutputEncoding = $utf8
$resultados = [System.Collections.Generic.List[string]]::new()
$script:fallos = 0
$TEXTO_CORRECTO = "$([char]0x00A1)Correcto!"
$TEXTO_INCORRECTO = 'No es la correcta'

function Argumentos-Adb {
    param([string[]]$ArgsComando)
    if ($Dispositivo) { return @('-s', $Dispositivo) + $ArgsComando }
    return $ArgsComando
}

function Ejecutar-Adb {
    param([string[]]$ArgsComando)
    [string[]]$argsCompletos = @(Argumentos-Adb $ArgsComando)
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
    if ($Valor -eq 'null' -or $Valor -eq '') { Ejecutar-Adb @('shell', 'settings', 'delete', $Tabla, $Clave) | Out-Null }
    else { Ejecutar-Adb @('shell', 'settings', 'put', $Tabla, $Clave, $Valor) | Out-Null }
}

function Leer-Pantalla {
    Ejecutar-Adb @('shell', 'uiautomator', 'dump', '/sdcard/avisos_dump.xml') | Out-Null
    $xmlTexto = Ejecutar-Adb @('exec-out', 'cat', '/sdcard/avisos_dump.xml')
    if (!$xmlTexto -or !$xmlTexto.Trim().StartsWith('<')) { return $null }
    return [xml]$xmlTexto
}

function Centro-De {
    param($Doc, [string[]]$ResourceIds, [string[]]$Textos)
    if ($null -eq $Doc) { return $null }
    foreach ($nodo in $Doc.SelectNodes('//node')) {
        $rid = [string]$nodo.GetAttribute('resource-id')
        $txt = [string]$nodo.GetAttribute('text')
        $desc = [string]$nodo.GetAttribute('content-desc')
        $coincide = $false
        foreach ($b in $ResourceIds) { if ($rid -eq $b -or $rid.EndsWith(":id/$b")) { $coincide = $true; break } }
        if (!$coincide) { foreach ($t in $Textos) { if ($txt -eq $t -or $desc -eq $t) { $coincide = $true; break } } }
        if ($coincide -and ([string]$nodo.GetAttribute('bounds')) -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') {
            return @{ X = [int](([int]$Matches[1] + [int]$Matches[3]) / 2); Y = [int](([int]$Matches[2] + [int]$Matches[4]) / 2) }
        }
    }
    return $null
}

function Buscar-Centro {
    param([string[]]$ResourceIds = @(), [string[]]$Textos = @())
    return Centro-De -Doc (Leer-Pantalla) -ResourceIds $ResourceIds -Textos $Textos
}

function Hay-Texto {
    # Texto contenido en cualquier nodo (text o content-desc), p. ej. «No es la correcta».
    param([string]$Fragmento)
    $doc = Leer-Pantalla
    if ($null -eq $doc) { return $false }
    foreach ($nodo in $doc.SelectNodes('//node')) {
        if (([string]$nodo.GetAttribute('text')).Contains($Fragmento) -or ([string]$nodo.GetAttribute('content-desc')).Contains($Fragmento)) { return $true }
    }
    return $false
}

function Esperar-Control {
    param([string[]]$ResourceIds = @(), [string[]]$Textos = @(), [int]$TimeoutSegundos = 30, [string]$Descripcion = 'control')
    $limite = (Get-Date).AddSeconds($TimeoutSegundos)
    do {
        try { $centro = Buscar-Centro -ResourceIds $ResourceIds -Textos $Textos } catch { $centro = $null }
        if ($null -ne $centro) { return $centro }
        Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $limite)
    throw "No se encontro: $Descripcion"
}

function Deslizar-Arriba {
    Ejecutar-Adb @('shell', 'input', 'swipe', '540', '1650', '540', '650', '400') | Out-Null
    Start-Sleep -Milliseconds 1000
}

function Volver-AlInicio {
    for ($i = 0; $i -lt 6; $i++) { Ejecutar-Adb @('shell', 'input', 'swipe', '540', '600', '540', '1700', '150') | Out-Null }
    Start-Sleep -Milliseconds 700
}

function Buscar-Desplazando {
    # Desplaza hasta que el control quede en la zona tocable (sobre la barra de pestanas y el pie, Y < 1650).
    param([string[]]$ResourceIds = @(), [string[]]$Textos = @())
    $centro = $null
    for ($i = 0; $i -le 16; $i++) {
        $centro = Buscar-Centro -ResourceIds $ResourceIds -Textos $Textos
        if ($null -ne $centro -and $centro.Y -lt 1650) { return $centro }
        Deslizar-Arriba
    }
    return $centro
}

function Tocar-Control {
    # Si el control no esta a la vista, desplaza hasta 8 veces buscandolo.
    param([string[]]$ResourceIds = @(), [string[]]$Textos = @(), [string]$Descripcion = 'control', [switch]$Desplazar)
    $centro = if ($Desplazar) { Buscar-Desplazando -ResourceIds $ResourceIds -Textos $Textos } else { Buscar-Centro -ResourceIds $ResourceIds -Textos $Textos }
    if ($null -eq $centro) { $centro = Esperar-Control -ResourceIds $ResourceIds -Textos $Textos -Descripcion $Descripcion -TimeoutSegundos 10 }
    Ejecutar-Adb @('shell', 'input', 'tap', "$($centro.X)", "$($centro.Y)") | Out-Null
    Start-Sleep -Milliseconds 700
}

function Verificar {
    param([string]$Nombre, [bool]$Condicion)
    if ($Condicion) { $resultados.Add("OK    $Nombre") ; Write-Host "  ok: $Nombre" }
    else { $resultados.Add("FALLO $Nombre"); $script:fallos += 1; Write-Host "  FALLO: $Nombre" -ForegroundColor Red }
}

function Capturar {
    param([string]$Nombre)
    $ruta = Join-Path $DirectorioSalida "$Nombre.png"
    Ejecutar-Adb @('shell', 'screencap', '-p', '/sdcard/avisos_tmp.png') | Out-Null
    Ejecutar-Adb @('pull', '/sdcard/avisos_tmp.png', $ruta) | Out-Null
    $resultados.Add("OK    captura $Nombre.png")
    Write-Host "  captura: $ruta"
}

function Reabrir-App {
    Ejecutar-Adb @('shell', 'am', 'force-stop', 'host.exp.exponent') | Out-Null
    Start-Sleep -Seconds 3
    Ejecutar-Adb @('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', $Url) | Out-Null
}

function Esperar-SinPantallaCarga {
    param([string[]]$Textos = @('Comenzar recorrido', 'Escanear'), [int]$TimeoutSegundos = 150)
    $limite = (Get-Date).AddSeconds($TimeoutSegundos)
    do {
        $doc = Leer-Pantalla
        if ($null -ne $doc) {
            $textos = @($doc.SelectNodes('//node') | ForEach-Object { [string]$_.GetAttribute('text') })
            $cargando = $textos -contains 'Pasaporte Digital Angostura' -or @($textos | Where-Object { $_ -like 'Downloading*' -or $_ -like 'New update*' }).Count -gt 0
            if (!$cargando -and ($null -ne (Centro-De -Doc $doc -ResourceIds @() -Textos $Textos))) { Start-Sleep -Seconds 2; return }
        }
        Start-Sleep -Seconds 1
    } while ((Get-Date) -lt $limite)
    throw 'La pantalla de carga de Expo Go no se retiro a tiempo.'
}

function Cambiar-Letra {
    param([string]$Escala)
    $actual = Leer-Ajuste 'system' 'font_scale'
    $ci = [Globalization.CultureInfo]::InvariantCulture
    if ($actual -ne 'null' -and [double]::Parse($actual, $ci) -eq [double]::Parse($Escala, $ci)) { return }
    Escribir-Ajuste 'system' 'font_scale' $Escala
    Start-Sleep -Seconds 2
    Reabrir-App
    Esperar-SinPantallaCarga
}

function Asegurar-Visita {
    # Deja la app en las pestanas, sin borrar nada: si esta la Bienvenida, comienza una visita sin enviar datos.
    Esperar-Control -Textos @('Comenzar recorrido', 'Escanear') -TimeoutSegundos 90 -Descripcion 'Bienvenida o pestanas' | Out-Null
    if ($null -ne (Buscar-Centro -Textos @('Comenzar recorrido'))) {
        Tocar-Control -Textos @('Comenzar recorrido') -Descripcion 'Comenzar recorrido'
        Esperar-Control -ResourceIds @('pantalla-aviso-datos') -Descripcion 'aviso de datos' | Out-Null
        for ($i = 0; $i -lt 4; $i++) { Deslizar-Arriba }
        Tocar-Control -Textos @('Prefiero no enviar') -Descripcion 'Prefiero no enviar'
        Esperar-Control -Textos @('Escanear') -Descripcion 'barra de pestanas' | Out-Null
    }
}

function Ir-APestana {
    param([string]$Nombre)
    $centro = $null
    try { $centro = Esperar-Control -Textos @($Nombre) -TimeoutSegundos 8 -Descripcion "pestana $Nombre" } catch { }
    for ($i = 0; $i -lt 3 -and $null -eq $centro; $i++) {
        Ejecutar-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
        Start-Sleep -Milliseconds 800
        $centro = Buscar-Centro -Textos @($Nombre)
    }
    if ($null -eq $centro) {
        # Ultimo recurso: reabrir la app (la visita persiste y vuelve a las pestanas).
        Reabrir-App
        Esperar-SinPantallaCarga
        $centro = Esperar-Control -Textos @($Nombre) -TimeoutSegundos 30 -Descripcion "pestana $Nombre"
    }
    Ejecutar-Adb @('shell', 'input', 'tap', "$($centro.X)", "$($centro.Y)") | Out-Null
    Start-Sleep -Milliseconds 700
}

function Ingresar-Codigo {
    param([string]$Codigo)
    Ir-APestana 'Escanear'
    if ($null -eq (Buscar-Centro -ResourceIds @('escaner-ingresar'))) { Tocar-Control -Textos @('Escanear') -Descripcion 'pestana Escanear' }
    Tocar-Control -ResourceIds @('escaner-ingresar') -Descripcion 'Ingresar codigo'
    Tocar-Control -ResourceIds @('ingresar-campo') -Descripcion 'campo de codigo'
    Ejecutar-Adb @('shell', 'input', 'text', $Codigo) | Out-Null
    Start-Sleep -Milliseconds 250
    Ejecutar-Adb @('shell', 'input', 'keyevent', '66') | Out-Null
    Start-Sleep -Seconds 3
}

function Cerrar-Hoja-Con-Atras {
    param([string]$IdContinuar)
    Ejecutar-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
    Start-Sleep -Milliseconds 900
    return ($null -eq (Buscar-Centro -ResourceIds @($IdContinuar)))
}

# ----------------------------------------------------------------------------------------------------------
function Escena-Notificacion {
    param([string]$Letra)
    Write-Host 'Escena: notificacion'
    Ir-APestana 'Ajustes'
    Volver-AlInicio
    Tocar-Control -ResourceIds @('boton-simular-visita') -Descripcion 'Simular visita' -Desplazar
    $centro = Esperar-Control -ResourceIds @('notificacion') -TimeoutSegundos 8 -Descripcion 'notificacion'
    Verificar "notificacion visible (letra $Letra)" ($null -ne $centro)
    Capturar "01-notificacion-letra-$Letra"
    Ejecutar-Adb @('shell', 'input', 'tap', "$($centro.X)", "$($centro.Y)") | Out-Null
    Start-Sleep -Milliseconds 900
    Verificar "la notificacion se cierra al tocarla (letra $Letra)" ($null -eq (Buscar-Centro -ResourceIds @('notificacion')))
}

function Escena-Desafio {
    param([string]$Letra)
    Write-Host 'Escena: desafio'
    Ingresar-Codigo 'EST-01'
    Tocar-Control -ResourceIds @('estacion-desafio') -Descripcion 'Responder desafio' -Desplazar
    Esperar-Control -ResourceIds @('desafio-opciones') -Descripcion 'pantalla del desafio' | Out-Null
    $visto = @{ correcta = $false; incorrecta = $false }
    $primera = $true
    foreach ($op in @('a', 'b', 'c', 'd')) {
        if ($visto.correcta -and $visto.incorrecta) { break }
        if ($null -eq (Buscar-Centro -ResourceIds @("opcion-$op"))) { continue }
        Tocar-Control -ResourceIds @("opcion-$op") -Descripcion "opcion $op"
        Tocar-Control -ResourceIds @('desafio-confirmar') -Descripcion 'Confirmar'
        Esperar-Control -ResourceIds @('desafio-resultado-continuar') -TimeoutSegundos 15 -Descripcion 'hoja de retroalimentacion' | Out-Null
        $esCorrecta = Hay-Texto $TEXTO_CORRECTO
        $clave = if ($esCorrecta) { 'correcta' } else { 'incorrecta' }
        if (!$visto[$clave]) {
            Capturar "02-desafio-hoja-$clave-letra-$Letra"
            $visto[$clave] = $true
            Verificar "hoja $clave con banda y explicacion (letra $Letra)" ((Hay-Texto $TEXTO_CORRECTO) -or (Hay-Texto $TEXTO_INCORRECTO))
        }
        if ($primera) {
            $primera = $false
            # Tocar fuera (zona superior, sobre el velo) NO debe cerrarla.
            Ejecutar-Adb @('shell', 'input', 'tap', '540', '120') | Out-Null
            Start-Sleep -Milliseconds 800
            Verificar "tocar fuera no cierra la hoja (letra $Letra)" ($null -ne (Buscar-Centro -ResourceIds @('desafio-resultado-continuar')))
            # Atras la cierra y las opciones siguen a la vista con «Ver la explicacion».
            Verificar "atras cierra la hoja (letra $Letra)" (Cerrar-Hoja-Con-Atras 'desafio-resultado-continuar')
            Verificar "Ver la explicacion aparece (letra $Letra)" ($null -ne (Buscar-Desplazando -ResourceIds @('desafio-ver-explicacion')))
            Capturar "03-desafio-hoja-cerrada-letra-$Letra"
            Tocar-Control -ResourceIds @('desafio-ver-explicacion') -Descripcion 'Ver la explicacion' -Desplazar
            Verificar "Ver la explicacion reabre la hoja (letra $Letra)" ($null -ne (Buscar-Centro -ResourceIds @('desafio-resultado-continuar')))
        }
        # Reintento desde la propia hoja (CP-07): si acerto, el reintento sigue disponible como practica.
        if (!($visto.correcta -and $visto.incorrecta)) {
            if ($null -ne (Buscar-Centro -ResourceIds @('desafio-hoja-reintentar'))) {
                Tocar-Control -ResourceIds @('desafio-hoja-reintentar') -Descripcion 'Intentar de nuevo'
            }
            else {
                Tocar-Control -ResourceIds @('desafio-resultado-continuar') -Descripcion 'Continuar'
                Tocar-Control -ResourceIds @('desafio-reintentar') -Descripcion 'Intentar de nuevo'
            }
            Esperar-Control -ResourceIds @('desafio-confirmar') -Descripcion 'desafio listo para reintentar' | Out-Null
        }
    }
    Verificar "se vio una hoja correcta y una incorrecta, CP-07 (letra $Letra)" ($visto.correcta -and $visto.incorrecta)
}

function Escena-Quiz {
    param([string]$Letra)
    Write-Host 'Escena: quiz'
    Ir-APestana 'Pasaporte'
    Volver-AlInicio
    Tocar-Control -ResourceIds @('tarjeta-quiz-jugar') -Descripcion 'Jugar quiz' -Desplazar
    Capturar "04-quiz-configurar-letra-$Letra"
    Tocar-Control -ResourceIds @('quiz-comenzar') -Descripcion 'Comenzar quiz'
    Tocar-Control -ResourceIds @('quiz-opcion-a') -Descripcion 'primera opcion del quiz' -Desplazar
    Esperar-Control -ResourceIds @('quiz-retroalimentacion-continuar') -TimeoutSegundos 15 -Descripcion 'hoja del quiz' | Out-Null
    Capturar "05-quiz-hoja-letra-$Letra"
    Verificar "hoja del quiz con resultado (letra $Letra)" ((Hay-Texto $TEXTO_CORRECTO) -or (Hay-Texto $TEXTO_INCORRECTO))
    Tocar-Control -ResourceIds @('quiz-retroalimentacion-continuar') -Descripcion 'Continuar'
    Verificar "tras Continuar aparece Siguiente pregunta (letra $Letra)" ($null -ne (Esperar-Control -ResourceIds @('quiz-siguiente') -TimeoutSegundos 5 -Descripcion 'Siguiente pregunta'))
    Capturar "06-quiz-hoja-cerrada-letra-$Letra"
}

function Escena-Error {
    param([string]$Letra)
    Write-Host 'Escena: error en su lugar'
    Ingresar-Codigo 'EST-99'
    $error = Esperar-Control -ResourceIds @('ingresar-error') -TimeoutSegundos 10 -Descripcion 'error de codigo'
    Verificar "el error de codigo esta bajo el campo (letra $Letra)" ($null -ne $error)
    Verificar "el error no es una notificacion (letra $Letra)" ($null -eq (Buscar-Centro -ResourceIds @('notificacion')))
    Capturar "07-error-codigo-letra-$Letra"
}

# ----------------------------------------------------------------------------------------------------------
if ((Ejecutar-Adb @('get-state')).Trim() -ne 'device') { throw 'No hay un emulador Android listo en adb.' }
if (!(Test-Path $DirectorioSalida)) { New-Item -ItemType Directory -Path $DirectorioSalida -Force | Out-Null }
$DirectorioSalida = (Resolve-Path $DirectorioSalida).Path

$original = [ordered]@{
    font_scale = Leer-Ajuste 'system' 'font_scale'
    accelerometer_rotation = Leer-Ajuste 'system' 'accelerometer_rotation'
    user_rotation = Leer-Ajuste 'system' 'user_rotation'
}
Write-Host "Ajustes originales: $(($original.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join ', ')"

try {
    Escribir-Ajuste 'system' 'accelerometer_rotation' '0'
    Escribir-Ajuste 'system' 'user_rotation' '0'
    foreach ($letra in $Letras) {
        Write-Host "== Letra $letra =="
        Cambiar-Letra $letra
        Asegurar-Visita
        foreach ($escena in $Escenas) {
            try {
                switch ($escena) {
                    'notificacion' { Escena-Notificacion $letra }
                    'desafio' { Escena-Desafio $letra }
                    'quiz' { Escena-Quiz $letra }
                    'error' { Escena-Error $letra }
                }
            }
            catch {
                # Una escena que falla no corta las demas: se registra y se vuelve a un estado conocido.
                $resultados.Add("FALLO escena $escena (letra $letra): $($_.Exception.Message)")
                $script:fallos += 1
                Write-Host "Error en $escena : $($_.Exception.Message)" -ForegroundColor Red
                Reabrir-App
                Esperar-SinPantallaCarga
            }
        }
    }
}
finally {
    foreach ($par in $original.GetEnumerator()) {
        try { Escribir-Ajuste 'system' $par.Key $par.Value } catch { Write-Host "No se pudo restaurar $($par.Key)" }
    }
    Write-Host ''
    Write-Host 'Resultado:'
    $resultados | ForEach-Object { Write-Host "  $_" }
    Write-Host '  Ajustes del emulador restaurados.'
}
if ($script:fallos -gt 0) { exit 1 }
