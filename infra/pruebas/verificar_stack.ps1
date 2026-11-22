<#
.SYNOPSIS
  Levanta el servicio central (PostgreSQL + API + Caddy) y lo verifica por HTTPS de verdad.

.DESCRIPTION
  Exporta la raiz de la autoridad local de Caddy y usa curl.exe --cacert (nunca -k) para comprobar rutas,
  redireccion 80 -> 443, cabeceras de seguridad, que la pagina /e/ no refleja lo recibido, que /admin da 404,
  que la API sigue en 127.0.0.1:8000 y no se alcanza por la IP de la LAN, y que el log de Caddy no tiene IP
  de clientes (RNF09). Imprime PASA/FALLA por comprobacion y termina con codigo 1 si algo falla.

  Si infra/sitio/e/index.html todavia no existe, usa un marcador temporal FUERA del repositorio.

.PARAMETER Direccion
  DIRECCION_SITIO con que se levanta Caddy (por defecto localhost). Por ejemplo la IP del PC en la LAN.
.PARAMETER IpLan
  IP del PC en la LAN para comprobar que el puerto 8000 no es accesible por ella (se detecta si se omite).
.PARAMETER ProbarPersistencia
  Ademas hace "down" (sin -v) y "up", y comprueba que la raiz de Caddy no cambia.
.PARAMETER ProbarCaidaApi
  Ademas detiene la API, comprueba que Caddy responde 502 sin dejar IP en el log, y la vuelve a levantar.
.PARAMETER SinLevantar
  No ejecuta "up": verifica el stack que ya esta corriendo.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File infra\pruebas\verificar_stack.ps1
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File infra\pruebas\verificar_stack.ps1 -Direccion 192.168.1.50 -ProbarPersistencia
#>
[CmdletBinding()]
param(
    [string]$Direccion = 'localhost',
    [string]$IpLan = '',
    [switch]$ProbarPersistencia,
    [switch]$ProbarCaidaApi,
    [switch]$SinLevantar
)

$ErrorActionPreference = 'Continue'
Set-StrictMode -Version 2

# --- Entorno -------------------------------------------------------------------------------------------------
$raizRepo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$archivoCompose = Join-Path $raizRepo 'infra\docker-compose.yml'
$paginaRepo = Join-Path $raizRepo 'infra\sitio\e\index.html'
$temporal = Join-Path ([IO.Path]::GetTempPath()) 'pasaporte_verificar_stack'
New-Item -ItemType Directory -Force -Path $temporal | Out-Null
$archivoRaiz = Join-Path $temporal 'raiz_caddy.crt'

# Docker Desktop: agrega su carpeta bin si docker o su ayudante de credenciales no estan en el PATH.
foreach ($carpeta in @("$env:LOCALAPPDATA\Programs\DockerDesktop\resources\bin",
        'C:\Program Files\Docker\Docker\resources\bin')) {
    if ((Test-Path $carpeta) -and ($env:PATH -notlike "*$carpeta*")) { $env:PATH = "$carpeta;$env:PATH" }
}
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Write-Host 'FALLA  docker no esta en el PATH'; exit 1 }
if (-not (Get-Command curl.exe -ErrorAction SilentlyContinue)) { Write-Host 'FALLA  curl.exe no esta disponible'; exit 1 }

$script:curlHttp2 = ((& curl.exe --version) -join ' ') -match 'HTTP2'

$env:DIRECCION_SITIO = $Direccion
$argumentosCompose = @('compose', '-f', $archivoCompose)

# Pagina: la del repositorio o un marcador temporal fuera del repo (nunca se escribe en infra/sitio).
$paginaReferencia = $paginaRepo
if (-not (Test-Path $paginaRepo)) {
    $sitioMarcador = Join-Path $temporal 'sitio'
    New-Item -ItemType Directory -Force -Path (Join-Path $sitioMarcador 'e') | Out-Null
    $html = "<!doctype html><html lang=`"es`"><head><meta charset=`"utf-8`"><title>Marcador</title>" +
        "<link rel=`"stylesheet`" href=`"/e/estilos.css`"></head><body><p>[PRUEBA] marcador temporal</p>" +
        "<script src=`"/e/codigo.js`"></script></body></html>"
    [IO.File]::WriteAllText((Join-Path $sitioMarcador 'e\index.html'), $html)
    [IO.File]::WriteAllText((Join-Path $sitioMarcador 'e\estilos.css'), 'body{margin:0}')
    [IO.File]::WriteAllText((Join-Path $sitioMarcador 'e\codigo.js'), '/* marcador */')
    $fuente = $sitioMarcador.Replace('\', '/')
    $override = Join-Path $temporal 'compose.marcador.yml'
    $yaml = "services:`n  caddy:`n    volumes:`n      - type: bind`n        source: $fuente`n" +
        "        target: /srv/sitio`n        read_only: true`n"
    [IO.File]::WriteAllText($override, $yaml)
    $argumentosCompose += @('-f', $override)
    $paginaReferencia = Join-Path $sitioMarcador 'e\index.html'
    Write-Host "AVISO  infra/sitio/e/index.html no existe: se usa un marcador temporal en $sitioMarcador"
}

function Invoke-Compose {
    param([string[]]$Resto)
    & docker @($argumentosCompose + $Resto) | Out-Host
    return $LASTEXITCODE
}

# --- Resultados ----------------------------------------------------------------------------------------------
$script:fallas = 0
$script:pasan = 0
function Write-Resultado {
    param([bool]$Ok, [string]$Nombre, [string]$Detalle = '')
    if ($Ok) { $script:pasan++; $etiqueta = 'PASA ' } else { $script:fallas++; $etiqueta = 'FALLA' }
    $linea = "$etiqueta  $Nombre"
    if ($Detalle) { $linea += "  ($Detalle)" }
    if ($Ok) { Write-Host $linea -ForegroundColor Green } else { Write-Host $linea -ForegroundColor Red }
}

# Peticion con curl.exe. Devuelve codigo HTTP, codigo de salida de curl, cuerpo (bytes) y cabeceras.
function Invoke-Peticion {
    param([string]$Url, [switch]$SinRaiz, [switch]$RutaLiteral, [int]$Espera = 15)
    $archivoCuerpo = Join-Path $temporal 'cuerpo.bin'
    $archivoCabeceras = Join-Path $temporal 'cabeceras.txt'
    Remove-Item $archivoCuerpo, $archivoCabeceras -ErrorAction SilentlyContinue
    $argumentos = @('-s', '-g', '--max-time', "$Espera", '-o', $archivoCuerpo, '-D', $archivoCabeceras,
        '-w', '%{http_code} %{http_version}')
    # Con Schannel (curl.exe de Windows) se omite solo la consulta de revocacion: la autoridad local de Caddy
    # no publica CRL ni OCSP. La cadena, la raiz y el nombre del certificado SI se verifican (nunca -k).
    $argumentos += '--ssl-no-revoke'
    if (-not $SinRaiz) { $argumentos += @('--cacert', $archivoRaiz) }
    if ($script:curlHttp2) { $argumentos += '--http2' }
    if ($RutaLiteral) { $argumentos += '--path-as-is' }
    $argumentos += $Url
    $salida = & curl.exe @argumentos
    $codigoSalida = $LASTEXITCODE
    $partes = "$salida".Split(' ')
    $cabeceras = @{}
    if (Test-Path $archivoCabeceras) {
        foreach ($l in [IO.File]::ReadAllLines($archivoCabeceras)) {
            $i = $l.IndexOf(':')
            if ($i -gt 0 -and $l -notmatch '^HTTP/') {
                $nombre = $l.Substring(0, $i).Trim().ToLowerInvariant()
                $valor = $l.Substring($i + 1).Trim()
                if ($cabeceras.ContainsKey($nombre)) { $cabeceras[$nombre] += ", $valor" } else { $cabeceras[$nombre] = $valor }
            }
        }
    }
    $cuerpo = [byte[]]@()
    if (Test-Path $archivoCuerpo) { $cuerpo = [IO.File]::ReadAllBytes($archivoCuerpo) }
    $codigo = 0
    [void][int]::TryParse($partes[0], [ref]$codigo)
    $version = ''
    if ($partes.Length -gt 1) { $version = $partes[1] }
    return [pscustomobject]@{ Codigo = $codigo; Salida = $codigoSalida; Version = $version
        Cuerpo = $cuerpo; Texto = [Text.Encoding]::UTF8.GetString($cuerpo); Cabeceras = $cabeceras }
}

function Get-Cabecera {
    param($Respuesta, [string]$Nombre)
    $n = $Nombre.ToLowerInvariant()
    if ($Respuesta.Cabeceras.ContainsKey($n)) { return $Respuesta.Cabeceras[$n] }
    return $null
}

function Test-BytesIguales {
    param([byte[]]$A, [byte[]]$B)
    if ($A.Length -ne $B.Length) { return $false }
    for ($i = 0; $i -lt $A.Length; $i++) { if ($A[$i] -ne $B[$i]) { return $false } }
    return $true
}

function Export-Raiz {
    param([string]$Destino)
    Remove-Item $Destino -ErrorAction SilentlyContinue
    for ($intento = 0; $intento -lt 15; $intento++) {
        & docker @($argumentosCompose + @('cp', 'caddy:/data/caddy/pki/authorities/local/root.crt', $Destino)) 2>$null | Out-Null
        if (Test-Path $Destino) { return $true }
        Start-Sleep -Seconds 1
    }
    return $false
}

function Get-HuellaRaiz {
    param([string]$Ruta)
    $cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2 -ArgumentList $Ruta
    $sha = [Security.Cryptography.SHA256]::Create().ComputeHash($cert.RawData)
    return [pscustomobject]@{ Sujeto = $cert.Subject; Vence = $cert.NotAfter
        Sha256 = (($sha | ForEach-Object { $_.ToString('X2') }) -join ':') }
}

function Wait-Saludable {
    param([string]$Servicio, [int]$Segundos = 120)
    $id = (& docker @($argumentosCompose + @('ps', '-q', $Servicio))) | Select-Object -First 1
    if (-not $id) { return 'sin contenedor' }
    $estado = ''
    for ($t = 0; $t -lt $Segundos; $t += 2) {
        $estado = (& docker inspect -f '{{.State.Health.Status}}' $id)
        if ($estado -eq 'healthy') { return $estado }
        Start-Sleep -Seconds 2
    }
    return $estado
}

$base = "https://$Direccion"
Write-Host "Verificando el stack con DIRECCION_SITIO=$Direccion"

# --- Levantar ------------------------------------------------------------------------------------------------
if (-not $SinLevantar) {
    $r = Invoke-Compose @('up', '-d', '--build', '--wait')
    Write-Resultado ($r -eq 0) 'docker compose up --wait' "codigo $r"
    if ($r -ne 0) { Write-Host 'No se pudo levantar el stack; se detiene la verificacion.'; exit 1 }
}
foreach ($servicio in @('bd', 'api', 'caddy')) {
    $estado = Wait-Saludable $servicio
    Write-Resultado ($estado -eq 'healthy') "servicio $servicio saludable" $estado
}

# --- Raiz de la autoridad local ------------------------------------------------------------------------------
$exportada = Export-Raiz $archivoRaiz
Write-Resultado $exportada 'raiz de Caddy exportada' $archivoRaiz
if (-not $exportada) { Write-Host 'Sin la raiz no se puede verificar TLS; se detiene.'; exit 1 }
$huella = Get-HuellaRaiz $archivoRaiz
Write-Host "       raiz: $($huella.Sujeto); vence $($huella.Vence.ToString('yyyy-MM-dd')); SHA-256 $($huella.Sha256)"

if ($ProbarPersistencia) {
    $r1 = Invoke-Compose @('down')
    $r2 = Invoke-Compose @('up', '-d', '--wait')
    $archivoRaiz2 = Join-Path $temporal 'raiz_caddy_2.crt'
    $ok = ($r1 -eq 0) -and ($r2 -eq 0) -and (Export-Raiz $archivoRaiz2)
    $huella2 = $null
    if ($ok) { $huella2 = Get-HuellaRaiz $archivoRaiz2; $ok = ($huella2.Sha256 -eq $huella.Sha256) }
    $detalle = 'misma huella tras down/up'
    if ($huella2 -and -not $ok) { $detalle = "antes $($huella.Sha256) despues $($huella2.Sha256)" }
    Write-Resultado $ok 'la raiz se conserva con down (sin -v) y up' $detalle
}

# --- TLS verificado de verdad --------------------------------------------------------------------------------
$sinRaiz = Invoke-Peticion "$base/api/v1/salud" -SinRaiz
if ($sinRaiz.Salida -eq 0) {
    Write-Host "INFO   sin --cacert curl tambien confia (la raiz ya esta instalada en Windows)" -ForegroundColor Yellow
} else {
    Write-Resultado $true 'sin la raiz, curl rechaza el certificado (no hay -k escondido)' "curl salio con $($sinRaiz.Salida)"
}

$salud = Invoke-Peticion "$base/api/v1/salud"
Write-Resultado (($salud.Salida -eq 0) -and ($salud.Codigo -eq 200) -and ($salud.Texto -match '"estado"\s*:\s*"ok"')) `
    'GET https://.../api/v1/salud -> 200 estado ok' "HTTP $($salud.Codigo), curl $($salud.Salida), HTTP/$($salud.Version)"
if ($script:curlHttp2) {
    Write-Resultado ($salud.Version -eq '2') 'se negocia HTTP/2 sobre TLS' "HTTP/$($salud.Version)"
} else {
    Write-Host "OMITE  HTTP/2: este curl.exe no lo soporta (respondio HTTP/$($salud.Version))" -ForegroundColor Yellow
}

$http = Invoke-Peticion "http://$Direccion/api/v1/salud"
$destino = Get-Cabecera $http 'location'
Write-Resultado ((@(301, 308) -contains $http.Codigo) -and ($destino -eq "https://$Direccion/api/v1/salud")) `
    'http:// redirige a https://' "HTTP $($http.Codigo) -> $destino"

$noApi = Invoke-Peticion "$base/api/v1/no-existe"
Write-Resultado (($noApi.Codigo -eq 404) -and ((Get-Cabecera $noApi 'content-type') -like 'application/json*')) `
    'ruta inexistente de la API -> 404 JSON de la API' "HTTP $($noApi.Codigo)"

# --- Pagina informativa --------------------------------------------------------------------------------------
$bytesPagina = [IO.File]::ReadAllBytes($paginaReferencia)
$pagina = Invoke-Peticion "$base/e/EST-03"
$tipo = Get-Cabecera $pagina 'content-type'
Write-Resultado (($pagina.Codigo -eq 200) -and ($tipo -like 'text/html*')) 'GET /e/EST-03 -> 200 text/html' "HTTP $($pagina.Codigo), $tipo"
Write-Resultado (Test-BytesIguales $pagina.Cuerpo $bytesPagina) '/e/EST-03 entrega exactamente index.html' "$($pagina.Cuerpo.Length) bytes"

$conBarra = Invoke-Peticion "$base/e/EST-03/"
Write-Resultado (($conBarra.Codigo -eq 200) -and (Test-BytesIguales $conBarra.Cuerpo $bytesPagina)) '/e/EST-03/ (barra final) -> mismo index.html' "HTTP $($conBarra.Codigo)"

$vacia = Invoke-Peticion "$base/e/"
Write-Resultado (($vacia.Codigo -eq 200) -and (Test-BytesIguales $vacia.Cuerpo $bytesPagina)) '/e/ (sin codigo) -> index.html generico' "HTTP $($vacia.Codigo)"

# Codigos mal formados: el cuerpo es el mismo archivo estatico y no contiene lo recibido.
$malos = @(
    @{ Ruta = '/e/%3Cscript%3Exss7391%3C'; Marca = 'xss7391' },
    @{ Ruta = '/e/%22%3E%3Cimg%20src%3Dx%20onerror%3Dalert(7392)%3E'; Marca = 'alert(7392)' },
    @{ Ruta = '/e/EST-3'; Marca = $null },
    @{ Ruta = '/e/XYZ'; Marca = $null },
    @{ Ruta = '/e/est-03'; Marca = $null }
)
foreach ($m in $malos) {
    $resp = Invoke-Peticion "$base$($m.Ruta)"
    $igual = Test-BytesIguales $resp.Cuerpo $bytesPagina
    $sinReflejo = $true
    if ($m.Marca) { $sinReflejo = -not $resp.Texto.Contains($m.Marca) }
    Write-Resultado (($resp.Codigo -eq 200) -and $igual -and $sinReflejo) "$($m.Ruta) no se refleja (mismo archivo estatico)" "HTTP $($resp.Codigo)"
}

$css = Invoke-Peticion "$base/e/estilos.css"
Write-Resultado (($css.Codigo -eq 200) -and ((Get-Cabecera $css 'content-type') -like 'text/css*')) '/e/estilos.css -> 200 text/css' "HTTP $($css.Codigo), $(Get-Cabecera $css 'content-type')"
$js = Invoke-Peticion "$base/e/codigo.js"
Write-Resultado (($js.Codigo -eq 200) -and ((Get-Cabecera $js 'content-type') -like '*javascript*')) '/e/codigo.js -> 200 javascript' "HTTP $($js.Codigo), $(Get-Cabecera $js 'content-type')"

# --- 404 ------------------------------------------------------------------------------------------------------
foreach ($ruta in @('/admin', '/admin/', '/admin/usuarios', '/', '/otra', '/api', '/e', '/e/EST-03.html', '/e/no-existe.css')) {
    $resp = Invoke-Peticion "$base$ruta"
    Write-Resultado ($resp.Codigo -eq 404) "$ruta -> 404" "HTTP $($resp.Codigo)"
}
$recorrido = Invoke-Peticion "$base/e/../../etc/passwd" -RutaLiteral
Write-Resultado (($recorrido.Codigo -eq 404) -and (-not $recorrido.Texto.Contains('root:'))) '/e/../../etc/passwd (recorrido de rutas) -> 404' "HTTP $($recorrido.Codigo)"

# --- Cabeceras ------------------------------------------------------------------------------------------------
$cspPagina = "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
$cspApi = "default-src 'none'; frame-ancestors 'none'"
$admin = Invoke-Peticion "$base/admin"
foreach ($caso in @(@{ Nombre = '/e/EST-03'; R = $pagina; Csp = $cspPagina },
        @{ Nombre = '/api/v1/salud'; R = $salud; Csp = $cspApi },
        @{ Nombre = '/admin (404)'; R = $admin; Csp = $cspApi })) {
    $r = $caso.R
    $hsts = Get-Cabecera $r 'strict-transport-security'
    Write-Resultado (($hsts -match '^max-age=\d+') -and ($hsts -notmatch 'preload')) "$($caso.Nombre): Strict-Transport-Security sin preload" "$hsts"
    Write-Resultado ((Get-Cabecera $r 'x-content-type-options') -eq 'nosniff') "$($caso.Nombre): X-Content-Type-Options nosniff"
    Write-Resultado ((Get-Cabecera $r 'referrer-policy') -eq 'no-referrer') "$($caso.Nombre): Referrer-Policy no-referrer"
    Write-Resultado ((Get-Cabecera $r 'content-security-policy') -eq $caso.Csp) "$($caso.Nombre): Content-Security-Policy" "$(Get-Cabecera $r 'content-security-policy')"
    Write-Resultado ((Get-Cabecera $r 'x-frame-options') -eq 'DENY') "$($caso.Nombre): X-Frame-Options DENY"
    Write-Resultado ($null -eq (Get-Cabecera $r 'server')) "$($caso.Nombre): sin cabecera Server" "$(Get-Cabecera $r 'server')"
    Write-Resultado ($null -eq (Get-Cabecera $r 'alt-svc')) "$($caso.Nombre): sin Alt-Svc (no se anuncia HTTP/3)"
}
Write-Resultado ($null -ne (Get-Cabecera $pagina 'permissions-policy')) '/e/EST-03: Permissions-Policy' "$(Get-Cabecera $pagina 'permissions-policy')"

# --- Puertos --------------------------------------------------------------------------------------------------
$local = Invoke-Peticion 'http://127.0.0.1:8000/api/v1/salud'
Write-Resultado ($local.Codigo -eq 200) 'la API sigue en http://127.0.0.1:8000 (tunel USB)' "HTTP $($local.Codigo)"
$puertoApi = (& docker @($argumentosCompose + @('port', 'api', '8000'))) -join ' '
Write-Resultado ($puertoApi -eq '127.0.0.1:8000') 'el 8000 de la API esta publicado solo en 127.0.0.1' "$puertoApi"

if (-not $IpLan) {
    $config = Get-NetIPConfiguration -ErrorAction SilentlyContinue |
        Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } | Select-Object -First 1
    if ($config) { $IpLan = @($config.IPv4Address)[0].IPAddress }
}
if ($IpLan) {
    $lan = Invoke-Peticion "http://${IpLan}:8000/api/v1/salud" -Espera 5
    Write-Resultado (($lan.Codigo -eq 0) -and ($lan.Salida -ne 0)) "el 8000 no responde por la IP de la LAN ($IpLan)" "curl salio con $($lan.Salida)"
    Write-Host '       (probado desde el mismo PC; desde otro equipo lo bloquea ademas el firewall)'
} else {
    Write-Host 'OMITE  no se encontro una IP de LAN para probar el puerto 8000' -ForegroundColor Yellow
}

# --- Caida de la API (opcional) ------------------------------------------------------------------------------
if ($ProbarCaidaApi) {
    Invoke-Compose @('stop', 'api') | Out-Null
    $caida = Invoke-Peticion "$base/api/v1/salud"
    Write-Resultado ($caida.Codigo -eq 502) 'con la API detenida Caddy responde 502' "HTTP $($caida.Codigo)"
    Invoke-Compose @('up', '-d', '--wait') | Out-Null
    Write-Resultado ((Wait-Saludable 'api') -eq 'healthy') 'la API vuelve a quedar saludable'
}

# --- Registro de Caddy sin IP de clientes (RNF09) -------------------------------------------------------------
$registro = ((& docker @($argumentosCompose + @('logs', '--no-log-prefix', 'caddy'))) -join "`n")
Write-Resultado ($registro -notmatch 'remote_ip|client_ip|remote_addr|remote_port') 'el log de Caddy no tiene campos de IP del cliente'
Write-Resultado ($registro -notmatch 'handshake error from') 'el log de Caddy no tiene errores TLS con la IP del cliente'
Write-Resultado ($registro -notmatch '"logger":"http\.log\.access') 'Caddy no tiene registro de accesos'
$permitidas = @('127.0.0.1', '0.0.0.0', $Direccion)
foreach ($id in (& docker @($argumentosCompose + @('ps', '-q')))) {
    $permitidas += ((& docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' $id) -split ' ' | Where-Object { $_ })
}
$ips = @([regex]::Matches($registro, '(?<![\d.])(\d{1,3}(\.\d{1,3}){3})(?![\d.])') | ForEach-Object { $_.Groups[1].Value } |
        Sort-Object -Unique | Where-Object { $permitidas -notcontains $_ })
Write-Resultado ($ips.Count -eq 0) 'el log de Caddy no contiene IP de clientes' ("IP ajenas: " + ($ips -join ', '))

# --- Resumen --------------------------------------------------------------------------------------------------
Write-Host ''
Write-Host "Resumen: $($script:pasan) pasan, $($script:fallas) fallan. Raiz exportada en $archivoRaiz"
if ($Direccion -ne 'localhost') {
    Write-Host "Caddy quedo con DIRECCION_SITIO=$Direccion. Para volver a la de infra/.env: docker compose -f infra/docker-compose.yml up -d"
}
if ($script:fallas -gt 0) { exit 1 }
exit 0
