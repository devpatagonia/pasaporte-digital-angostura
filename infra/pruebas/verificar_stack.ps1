<#
.SYNOPSIS
  Levanta el servicio central (PostgreSQL + API + Caddy) y lo verifica por HTTPS de verdad.

.DESCRIPTION
  Exporta la raiz de la autoridad local de Caddy y usa curl.exe --cacert (nunca -k) para comprobar rutas,
  redireccion 80 -> 443, cabeceras de seguridad, que la pagina /e/ no refleja lo recibido, el panel /admin
  (activo: FALLA si falta SECRETO_PANEL; CSP propia, Referrer-Policy same-origin, no-store, lang="es", sin
  codigo en linea, recursos locales, POST sin Origin valido -> 403, URLs https detras de Caddy),
  el tope de 1 MB del cuerpo en /api/* (413 de Caddy), que la API sigue en 127.0.0.1:8000 y no se alcanza por
  la IP de la LAN, que el log de Caddy no tiene IP de clientes y que el de PostgreSQL no guarda la sentencia ni
  los valores de un error (RNF09). Imprime PASA/FALLA por comprobacion y termina con codigo 1 si algo falla.

  Si infra/sitio/e/index.html todavia no existe, usa un marcador temporal FUERA del repositorio.

  La comprobacion del registro de PostgreSQL crea UNA sesion de prueba en la base de desarrollo (UUID y token
  aleatorios, version_app 0.0.0-verificacion) y la borra al terminar solo si este script la creo.

.PARAMETER Direccion
  DIRECCION_SITIO con que se verifica (y, si hace falta, se levanta) Caddy. Por omision, el valor de
  DIRECCION_SITIO en infra/.env; si no existe o esta vacio, localhost. Por ejemplo la IP del PC en la LAN.
.PARAMETER ForzarRecreacion
  Si Caddy ya corre con otra DIRECCION_SITIO, el script se detiene sin tocar nada. Con este parametro, en
  cambio, lo recrea con la nueva (cambia el certificado del sitio; la raiz no cambia).
.PARAMETER IpLan
  IP del PC en la LAN para comprobar que el puerto 8000 no es accesible por ella (se detecta si se omite).
.PARAMETER ProbarPersistencia
  Ademas hace "down" (sin -v) y "up", y comprueba que la raiz de Caddy no cambia.
.PARAMETER ProbarCaidaApi
  Ademas detiene la API, comprueba 502 en salud y DELETE /api/v1/sesiones/<uuid> sin dejar IP, UUID ni "uri" en el log, y la vuelve a levantar.
.PARAMETER SinLevantar
  No ejecuta "up": verifica el stack que ya esta corriendo.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File infra\pruebas\verificar_stack.ps1
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File infra\pruebas\verificar_stack.ps1 -Direccion 192.168.1.50 -ProbarPersistencia
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File infra\pruebas\verificar_stack.ps1 -Direccion localhost -ForzarRecreacion
#>
[CmdletBinding()]
param(
    [string]$Direccion = '',
    [string]$IpLan = '',
    [switch]$ProbarPersistencia,
    [switch]$ProbarCaidaApi,
    [switch]$SinLevantar,
    [switch]$ForzarRecreacion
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

$argumentosCompose = @('compose', '-f', $archivoCompose)

# --- DIRECCION_SITIO -----------------------------------------------------------------------------------------
# Solo se lee la linea DIRECCION_SITIO de infra/.env (el resto, con la contrasena, ni se guarda ni se muestra).
# Como Compose: la ultima asignacion manda, y vacia equivale a localhost (${DIRECCION_SITIO:-localhost}).
function Get-DireccionEnv {
    $archivoEnv = Join-Path $raizRepo 'infra\.env'
    if (-not (Test-Path $archivoEnv)) { return '' }
    $valor = ''
    foreach ($l in [IO.File]::ReadAllLines($archivoEnv)) {
        if ($l -match '^\s*DIRECCION_SITIO\s*=(.*)$') {
            $v = $Matches[1].Trim()
            if ($v -match '^"(.*)"$' -or $v -match "^'(.*)'$") { $v = $Matches[1] } else { $v = ($v -replace '\s+#.*$', '').Trim() }
            $valor = $v
        }
    }
    return $valor
}

# Valor con que corre el contenedor de Caddy ($null si no esta en marcha).
function Get-DireccionCaddy {
    $id = (& docker @($argumentosCompose + @('ps', '-q', 'caddy')) 2>$null) | Select-Object -First 1
    if (-not $id) { return $null }
    foreach ($e in (& docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' $id)) {
        if ($e -like 'DIRECCION_SITIO=*') { return $e.Substring('DIRECCION_SITIO='.Length) }
    }
    return ''
}

$direccionEnv = Get-DireccionEnv
$origenDireccion = 'parametro -Direccion'
if (-not $Direccion) {
    if ($direccionEnv) { $Direccion = $direccionEnv; $origenDireccion = 'infra/.env' }
    else { $Direccion = 'localhost'; $origenDireccion = 'valor por omision (infra/.env no la define)' }
}
$direccionHabitual = 'localhost'
if ($direccionEnv) { $direccionHabitual = $direccionEnv }

$direccionEnMarcha = Get-DireccionCaddy
if (($null -ne $direccionEnMarcha) -and ($direccionEnMarcha -ne $Direccion)) {
    $explicacion = "Caddy esta corriendo con DIRECCION_SITIO=$direccionEnMarcha y la verificacion usaria $Direccion ($origenDireccion)."
    if ($SinLevantar) {
        Write-Host "FALLA  $explicacion Con -SinLevantar no se recrea nada: use -Direccion $direccionEnMarcha." -ForegroundColor Red
        exit 1
    }
    if (-not $ForzarRecreacion) {
        Write-Host "FALLA  $explicacion" -ForegroundColor Red
        Write-Host "       No se toco nada. Recrear Caddy cambiaria el certificado del sitio y los dispositivos que usan"
        Write-Host "       https://$direccionEnMarcha dejarian de conectar. Opciones:"
        Write-Host "         -Direccion $direccionEnMarcha      verifica sin recrear Caddy"
        Write-Host "         -ForzarRecreacion           lo recrea con DIRECCION_SITIO=$Direccion (la raiz no cambia)"
        exit 1
    }
    Write-Host "AVISO  -ForzarRecreacion: Caddy se recrea y pasa de DIRECCION_SITIO=$direccionEnMarcha a $Direccion" -ForegroundColor Yellow
}
# Solo para los comandos de Compose de este proceso (no cambia la consola desde la que se llamo).
$env:DIRECCION_SITIO = $Direccion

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
# Con -Enviar, hace POST (o -Metodo) con el contenido de ese archivo como application/json (-Fragmentado: sin
# Content-Length, Transfer-Encoding: chunked). -Cabecera agrega cabeceras "Nombre: valor".
function Invoke-Peticion {
    param([string]$Url, [switch]$SinRaiz, [switch]$RutaLiteral, [int]$Espera = 15,
        [string]$Enviar = '', [switch]$Fragmentado, [string[]]$Cabecera = @(), [string]$Metodo = '')
    $archivoCuerpo = Join-Path $temporal 'cuerpo.bin'
    $archivoCabeceras = Join-Path $temporal 'cabeceras.txt'
    Remove-Item $archivoCuerpo, $archivoCabeceras -ErrorAction SilentlyContinue
    $argumentos = @('-s', '-g', '--max-time', "$Espera", '-o', $archivoCuerpo, '-D', $archivoCabeceras,
        '-w', '%{http_code} %{http_version}')
    if ($Enviar) {
        $metodoEfectivo = if ($Metodo) { $Metodo } else { 'POST' }
        $argumentos += @('-X', $metodoEfectivo, '--data-binary', "@$Enviar", '-H', 'Content-Type: application/json')
        if ($Fragmentado) { $argumentos += @('-H', 'Transfer-Encoding: chunked') }
    } elseif ($Metodo) {
        $argumentos += @('-X', $Metodo)
    }
    foreach ($c in $Cabecera) { $argumentos += @('-H', $c) }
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
Write-Host "Verificando el stack con DIRECCION_SITIO=$Direccion ($origenDireccion)"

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
foreach ($ruta in @('/', '/otra', '/api', '/e', '/e/EST-03.html', '/e/no-existe.css', '/administrador', '/admin.php')) {
    $resp = Invoke-Peticion "$base$ruta"
    Write-Resultado ($resp.Codigo -eq 404) "$ruta -> 404" "HTTP $($resp.Codigo)"
}
$recorrido = Invoke-Peticion "$base/e/../../etc/passwd" -RutaLiteral
Write-Resultado (($recorrido.Codigo -eq 404) -and (-not $recorrido.Texto.Contains('root:'))) '/e/../../etc/passwd (recorrido de rutas) -> 404' "HTTP $($recorrido.Codigo)"

# --- Cabeceras ------------------------------------------------------------------------------------------------
$cspPagina = "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
$cspApi = "default-src 'none'; frame-ancestors 'none'"
$cspPanel = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
$generico = Invoke-Peticion "$base/otra"
$adminLogin = Invoke-Peticion "$base/admin/login"
$casosCabeceras = @(@{ Nombre = '/e/EST-03'; R = $pagina; Csp = $cspPagina; Referrer = 'no-referrer' },
    @{ Nombre = '/api/v1/salud'; R = $salud; Csp = $cspApi; Referrer = 'no-referrer' },
    @{ Nombre = '/otra (404)'; R = $generico; Csp = $cspApi; Referrer = 'no-referrer' })
if ($adminLogin.Codigo -eq 200) {
    $casosCabeceras += @{ Nombre = '/admin/login'; R = $adminLogin; Csp = $cspPanel; Referrer = 'same-origin' }
}
foreach ($caso in $casosCabeceras) {
    $r = $caso.R
    $hsts = Get-Cabecera $r 'strict-transport-security'
    Write-Resultado (($hsts -match '^max-age=\d+') -and ($hsts -notmatch 'preload')) "$($caso.Nombre): Strict-Transport-Security sin preload" "$hsts"
    Write-Resultado ((Get-Cabecera $r 'x-content-type-options') -eq 'nosniff') "$($caso.Nombre): X-Content-Type-Options nosniff"
    Write-Resultado ((Get-Cabecera $r 'referrer-policy') -eq $caso.Referrer) "$($caso.Nombre): Referrer-Policy $($caso.Referrer)" "$(Get-Cabecera $r 'referrer-policy')"
    Write-Resultado ((Get-Cabecera $r 'content-security-policy') -eq $caso.Csp) "$($caso.Nombre): Content-Security-Policy" "$(Get-Cabecera $r 'content-security-policy')"
    Write-Resultado ((Get-Cabecera $r 'x-frame-options') -eq 'DENY') "$($caso.Nombre): X-Frame-Options DENY"
    Write-Resultado ($null -eq (Get-Cabecera $r 'server')) "$($caso.Nombre): sin cabecera Server" "$(Get-Cabecera $r 'server')"
    Write-Resultado ($null -eq (Get-Cabecera $r 'alt-svc')) "$($caso.Nombre): sin Alt-Svc (no se anuncia HTTP/3)"
}
Write-Resultado ($null -ne (Get-Cabecera $pagina 'permissions-policy')) '/e/EST-03: Permissions-Policy' "$(Get-Cabecera $pagina 'permissions-policy')"

# --- Panel /admin (etapa 6) ----------------------------------------------------------------------------------
# Debe estar ACTIVO: sin SECRETO_PANEL (32 caracteres o mas) la API no monta el panel y /admin da 404.
$panelActivo = ($adminLogin.Codigo -eq 200) -and ($adminLogin.Texto -match 'Ingresar al panel')
$detalle = "HTTP $($adminLogin.Codigo)"
if (-not $panelActivo) { $detalle += ': falta SECRETO_PANEL (32+ caracteres) en infra/.env; ver infra/README.md' }
Write-Resultado $panelActivo 'el panel /admin esta activo (GET /admin/login -> 200)' $detalle
if ($panelActivo) {
    $html = $adminLogin.Texto
    Write-Resultado ((Get-Cabecera $adminLogin 'content-type') -like 'text/html*') '/admin/login: text/html' "$(Get-Cabecera $adminLogin 'content-type')"
    Write-Resultado ((Get-Cabecera $adminLogin 'cache-control') -eq 'no-store') '/admin/login: Cache-Control no-store' "$(Get-Cabecera $adminLogin 'cache-control')"
    Write-Resultado ((Get-Cabecera $adminLogin 'permissions-policy') -eq 'camera=(), microphone=(), geolocation=(), payment=(), usb=()') '/admin/login: Permissions-Policy como /e'
    Write-Resultado ($html -match '<html lang="es">') '/admin/login: lang="es"'
    Write-Resultado (-not ($html -match '<script(?![^>]*\bsrc=)')) '/admin/login: sin scripts en linea'
    Write-Resultado (-not ($html -match '(?i)\sstyle\s*=|<style|\son[a-z]+\s*=')) '/admin/login: sin estilos ni manejadores en linea'
    $externos = @([regex]::Matches($html, '(?:src|href)="(https?://[^"]+)"') | ForEach-Object { $_.Groups[1].Value } |
            Where-Object { -not $_.StartsWith("https://$Direccion/") })
    Write-Resultado ($externos.Count -eq 0) '/admin/login: solo recursos locales y por https' ($externos -join ', ')
    $css = Invoke-Peticion "$base/admin/statics/panel.css"
    Write-Resultado (($css.Codigo -eq 200) -and ((Get-Cabecera $css 'content-type') -like 'text/css*')) '/admin/statics/panel.css -> 200 text/css (local)' "HTTP $($css.Codigo)"
    # Sin sesion redirige al ingreso con https:// (la API acepta X-Forwarded-Proto solo desde Caddy).
    $inicio = Invoke-Peticion "$base/admin/"
    Write-Resultado (($inicio.Codigo -eq 302) -and ((Get-Cabecera $inicio 'location') -eq "https://$Direccion/admin/login")) `
        '/admin/ sin sesion -> 302 a https://.../admin/login' "HTTP $($inicio.Codigo) -> $(Get-Cabecera $inicio 'location')"
    $noExiste = Invoke-Peticion "$base/admin/no-existe"
    Write-Resultado (($noExiste.Codigo -eq 404) -and ($noExiste.Texto -match 'lang="es"')) '/admin/no-existe -> 404 del panel en espanol' "HTTP $($noExiste.Codigo)"
    # POST sin Origin valido: 403 antes de leer el formulario (no escribe nada en la base).
    $vacio = Join-Path $temporal 'vacio.json'
    [IO.File]::WriteAllText($vacio, '{}')
    foreach ($origen in @($null, 'null', 'https://otro.ejemplo', "http://$Direccion")) {
        $cab = @()
        $nombre = 'sin Origin'
        if ($origen) { $cab = @("Origin: $origen"); $nombre = "Origin $origen" }
        $r = Invoke-Peticion "$base/admin/login" -Enviar $vacio -Cabecera $cab
        Write-Resultado (($r.Codigo -eq 403) -and ($r.Texto -match 'Solicitud rechazada')) "POST /admin/login $nombre -> 403" "HTTP $($r.Codigo)"
    }
    $r = Invoke-Peticion "$base/admin/login" -Enviar $vacio -Cabecera @("Origin: https://$Direccion", 'Sec-Fetch-Site: cross-site')
    Write-Resultado ($r.Codigo -eq 403) 'POST /admin/login con Sec-Fetch-Site cross-site -> 403' "HTTP $($r.Codigo)"
    Write-Host '       OMITE  atributos de la cookie __Host-panel: se emite solo al ingresar con una cuenta (lo cubre pytest)' -ForegroundColor Yellow
    Write-Host '       OMITE  /admin desde una IP no privada -> 404: con Docker Desktop toda conexion llega desde la red de Docker' -ForegroundColor Yellow
}

# --- Tope del cuerpo en /api/* (1 MB = 1 000 000 bytes) -------------------------------------------------------
function New-Relleno {
    param([string]$Nombre, [int]$Bytes)
    # JSON valido de exactamente $Bytes bytes ASCII: {"relleno":"aaa..."}
    $ruta = Join-Path $temporal $Nombre
    $prefijo = '{"relleno":"'; $sufijo = '"}'
    [IO.File]::WriteAllText($ruta, $prefijo + ('a' * ($Bytes - $prefijo.Length - $sufijo.Length)) + $sufijo)
    return $ruta
}
function New-TokenPrueba {
    $b = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
    return [Convert]::ToBase64String($b).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}
# Token con formato valido que no pertenece a ninguna sesion: la API responde 401 sin escribir nada.
$autorizacionFalsa = "Authorization: Bearer $(New-TokenPrueba)"
$eventosUrl = "$base/api/v1/eventos"

foreach ($caso in @(@{ Bytes = 2000000; Fragmentado = $false; Nombre = '2 MB con Content-Length' },
        @{ Bytes = 2000000; Fragmentado = $true; Nombre = '2 MB fragmentado (chunked)' },
        @{ Bytes = 1000001; Fragmentado = $false; Nombre = '1 000 001 bytes' })) {
    $archivo = New-Relleno 'cuerpo_grande.json' $caso.Bytes
    $r = Invoke-Peticion $eventosUrl -Enviar $archivo -Fragmentado:($caso.Fragmentado) -Cabecera $autorizacionFalsa
    $deCaddy = ($r.Codigo -eq 413) -and ($r.Texto -match 'supera el m.ximo de 1 MB') -and
        ((Get-Cabecera $r 'content-type') -like 'application/json*')
    Write-Resultado $deCaddy "POST /api/v1/eventos $($caso.Nombre) -> 413 JSON de Caddy" "HTTP $($r.Codigo), curl $($r.Salida)"
}
$r413 = $r
Write-Resultado (((Get-Cabecera $r413 'strict-transport-security') -match '^max-age=') -and
    ($null -eq (Get-Cabecera $r413 'server'))) '413 de Caddy con cabeceras comunes y sin Server'

# Un cuerpo bajo el tope llega a la API (401 JSON por el token falso), no lo corta Caddy.
$archivo = New-Relleno 'cuerpo_bajo_tope.json' 999000
$r = Invoke-Peticion $eventosUrl -Enviar $archivo -Cabecera $autorizacionFalsa
Write-Resultado (($r.Codigo -eq 401) -and ($r.Texto -notmatch 'supera el m.ximo')) 'POST de 999 000 bytes pasa Caddy y lo responde la API' "HTTP $($r.Codigo)"

# El lote maximo legitimo: 200 eventos del tipo mas largo (respuesta_desafio) con campos al maximo.
$eventos = for ($i = 0; $i -lt 200; $i++) {
    '{"uuid_evento":"' + [guid]::NewGuid() + '","uuid_sesion":"' + [guid]::NewGuid() +
    '","tipo":"respuesta_desafio","carga":{"tipo":"respuesta_desafio","codigo_estacion":"EST-01-XXXXX",' +
    '"orden_opcion":32767,"es_primer_intento":false},"ocurrido_en":"2026-11-17T12:00:00.000+00:00"}'
}
$archivoLote = Join-Path $temporal 'lote_200.json'
[IO.File]::WriteAllText($archivoLote, '{"eventos":[' + ($eventos -join ',') + ']}')
$bytesLote = (Get-Item $archivoLote).Length
$r = Invoke-Peticion $eventosUrl -Enviar $archivoLote -Cabecera $autorizacionFalsa
Write-Resultado (($r.Codigo -eq 401) -and ($bytesLote -lt 250000)) 'lote de 200 eventos pasa Caddy (holgado bajo 1 MB)' "$bytesLote bytes, HTTP $($r.Codigo)"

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
    $desdeCaida = (Get-Date).ToUniversalTime().AddSeconds(-1).ToString('yyyy-MM-ddTHH:mm:ssZ')
    $uuidCaida = [guid]::NewGuid().ToString()
    $cabeceraCaida = "Authorization: Bearer $(New-TokenPrueba)"
    try {
        Invoke-Compose @('stop', 'api') | Out-Null
        $caida = Invoke-Peticion "$base/api/v1/salud"
        Write-Resultado ($caida.Codigo -eq 502) 'con la API detenida Caddy responde 502' "HTTP $($caida.Codigo)"
        $caidaDelete = Invoke-Peticion "$base/api/v1/sesiones/$uuidCaida" -Metodo 'DELETE' -Cabecera @($cabeceraCaida)
        Write-Resultado ($caidaDelete.Codigo -eq 502) 'DELETE /api/v1/sesiones/<uuid> con la API detenida -> 502' "HTTP $($caidaDelete.Codigo)"
        Start-Sleep -Seconds 1
        $registroCaida = [string]((& docker @($argumentosCompose + @('logs', '--no-log-prefix', '--since', $desdeCaida, 'caddy'))) -join "`n")
        $sinUuid = -not $registroCaida.Contains($uuidCaida)
        $sinUri = -not $registroCaida.Contains('"uri"')
        Write-Resultado ($sinUuid -and $sinUri) 'el log de Caddy ante 502 no registra el UUID ni "uri"' "sinUuid=$sinUuid, sinUri=$sinUri"
    } finally {
        Invoke-Compose @('up', '-d', '--wait') | Out-Null
        Write-Resultado ((Wait-Saludable 'api') -eq 'healthy') 'la API vuelve a quedar saludable'
    }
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

# --- Registro de PostgreSQL sin sentencia ni valores (RNF09) -------------------------------------------------
# Las variables van sin comillas dentro de sh -c (PowerShell 5.1 no escapa bien comillas internas).
function Invoke-Psql {
    param([string]$Sql)
    return ($Sql | & docker @($argumentosCompose + @('exec', '-T', 'bd', 'sh', '-c',
                'psql -tA -q -v ON_ERROR_STOP=1 -U $POSTGRES_USER -d $POSTGRES_DB')))
}
$ajustes = @(Invoke-Psql 'SHOW log_error_verbosity; SHOW log_min_error_statement;')
Write-Resultado (($ajustes -join ',') -eq 'terse,panic') 'PostgreSQL: log_error_verbosity=terse y log_min_error_statement=panic' ($ajustes -join ', ')

# 409 por violacion unica (mismo token en otra sesion): PostgreSQL registra el ERROR. Se comprueba que sin
# DETAIL ni STATEMENT no aparecen el token_hash ni los uuid_sesion. Solo se borra lo que este script creo.
$vigente = Invoke-Peticion "$base/api/v1/version-vigente"
if ($vigente.Codigo -ne 200) {
    Write-Host "OMITE  registro de PostgreSQL: no hay version publicada (HTTP $($vigente.Codigo))" -ForegroundColor Yellow
} else {
    $numero = ($vigente.Texto | ConvertFrom-Json).numero
    $tokenPrueba = New-TokenPrueba
    $hashPrueba = (([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::ASCII.GetBytes($tokenPrueba))) |
            ForEach-Object { $_.ToString('x2') }) -join ''
    $creadas = @()
    try {
        $codigos = @()
        $uuids = @([guid]::NewGuid().ToString(), [guid]::NewGuid().ToString())
        foreach ($u in $uuids) {
            $archivoSesion = Join-Path $temporal 'sesion.json'
            [IO.File]::WriteAllText($archivoSesion, '{"uuid_sesion":"' + $u + '","numero_version":' + $numero +
                ',"plataforma":"android","version_app":"0.0.0-verificacion","version_aviso":"v1","token":"' + $tokenPrueba + '"}')
            $r = Invoke-Peticion "$base/api/v1/sesiones" -Enviar $archivoSesion
            $codigos += $r.Codigo
            if (($r.Codigo -eq 201) -and ($r.Texto -match '"nueva"\s*:\s*true')) { $creadas += $u }
        }
        Write-Resultado (($codigos -join ',') -eq '201,409') 'mismo token en otra sesion -> 201 y luego 409' ($codigos -join ', ')
        Start-Sleep -Seconds 1
        $registroBd = ((& docker @($argumentosCompose + @('logs', '--no-log-prefix', 'bd'))) -join "`n")
        Write-Resultado ($registroBd.Contains('uq_sesion_visita_token_hash')) 'PostgreSQL registro el error (nombre de la restriccion)'
        Write-Resultado ((-not $registroBd.Contains($hashPrueba)) -and (-not $registroBd.Contains($uuids[0])) -and
            (-not $registroBd.Contains($uuids[1]))) 'el log de PostgreSQL no tiene el token_hash ni los uuid_sesion'
        Write-Resultado ($registroBd -notmatch '(STATEMENT|DETAIL):') 'el log de PostgreSQL no tiene STATEMENT ni DETAIL'
    } finally {
        foreach ($u in $creadas) {
            # version_app de la verificacion: nunca borra una sesion real aunque coincidiera el UUID.
            $n = Invoke-Psql ("WITH b AS (DELETE FROM sesion_visita WHERE uuid_sesion = '$u' AND " +
                "version_app = '0.0.0-verificacion' RETURNING 1) SELECT count(*) FROM b;")
            Write-Resultado ("$n".Trim() -eq '1') 'sesion de prueba borrada (solo la que creo el script)' $u
        }
    }
}

# --- Resumen --------------------------------------------------------------------------------------------------
Write-Host ''
Write-Host "Resumen: $($script:pasan) pasan, $($script:fallas) fallan. Raiz exportada en $archivoRaiz"
if ((-not $SinLevantar) -and ($Direccion -ne $direccionHabitual)) {
    Write-Host "Caddy quedo con DIRECCION_SITIO=$Direccion; infra/.env dice $direccionHabitual. Para volver:" -ForegroundColor Yellow
    Write-Host "  docker compose -f infra/docker-compose.yml up -d --force-recreate caddy"
}
if ($script:fallas -gt 0) { exit 1 }
exit 0
