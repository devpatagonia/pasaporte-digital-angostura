<#
.SYNOPSIS
  Respalda la base de desarrollo (POSTGRES_DB del contenedor bd) con pg_dump en formato custom (-Fc).

.DESCRIPTION
  Se corre ANTES de cualquier trabajo de un agente o de una persona que use la base de desarrollo (CLAUDE.md;
  incidente del 23-11-2026 en docs/especificacion/06_flujo_trabajo.md). pg_dump solo lee: no cambia la base.

  1. pg_dump -Fc dentro del contenedor bd (docker compose exec -T), con el usuario y la base del entorno del
     contenedor: ninguna contrasena pasa por la linea de comandos ni por el registro.
  2. pg_restore --list sobre el archivo (que lo pueda leer) y su SHA-256, dentro del contenedor.
  3. docker compose cp a infra\respaldos\<base>_AAAAMMDD_HHmmss.dump (la carpeta se crea si no existe y
     esta en .gitignore) y comparacion de tamano y SHA-256 con el del contenedor.
  4. Borra el archivo temporal que creo en /tmp del contenedor (solo ese, por su nombre exacto).

  El respaldo contiene los datos de la base (hashes de contrasena, correos del panel, sesiones anonimas):
  no se sube al repositorio ni se comparte. Restauracion: infra\README.md, seccion 8.

  Los ejecutables (docker) se llaman con Invoke-Nativo: en Windows PowerShell 5.1, con
  $ErrorActionPreference = 'Stop', una linea que un ejecutable escribe en stderr (docker compose cp informa su
  avance por stderr) puede convertirse en un error que detiene el guion aunque el comando haya salido bien.
  Invoke-Nativo baja la preferencia a 'Continue' solo dentro de la llamada y decide por $LASTEXITCODE.

  Codigos de salida:
    0  respaldo creado y verificado
    1  Docker o el servicio bd no estan disponibles
    2  pg_dump fallo
    3  pg_restore --list no pudo leer el respaldo
    4  la copia local no existe, esta vacia o no coincide con la del contenedor
    5  error inesperado (excepcion de PowerShell); el mensaje dice su tipo

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File infra\respaldar_bd.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$compose = Join-Path $PSScriptRoot 'docker-compose.yml'
$carpeta = Join-Path $PSScriptRoot 'respaldos'
$argumentosCompose = @('compose', '-f', $compose)
$script:codigoNativo = 0

function Exit-Respaldo {
    param([int]$Codigo, [string]$Mensaje)
    if ($Codigo -eq 0) {
        Write-Host "OK     $Mensaje" -ForegroundColor Green
    } else {
        Write-Host "FALLA  $Mensaje" -ForegroundColor Red
    }
    exit $Codigo
}

# docker con los argumentos dados; deja el codigo de salida en $script:codigoNativo y devuelve stdout como arreglo.
# stderr no se captura: se ve en la consola, pero no detiene el guion (ver .DESCRIPTION).
function Invoke-Nativo {
    param([string[]]$Argumentos)
    $ErrorActionPreference = 'Continue'
    $salida = & docker @Argumentos
    $script:codigoNativo = $LASTEXITCODE
    return , @($salida)
}

# "docker compose exec -T bd sh -c <guion>". El guion va entre comillas simples de PowerShell (sin expandir):
# $POSTGRES_USER y $POSTGRES_DB los expande el sh del contenedor. Sin comillas dobles internas: PowerShell 5.1
# no las escapa bien al pasar argumentos a un ejecutable.
function Invoke-EnBd {
    param([string]$Guion)
    return , (Invoke-Nativo ($argumentosCompose + @('exec', '-T', 'bd', 'sh', '-c', $Guion)))
}

function New-Respaldo {
    param([string]$Temporal, [string]$Destino)
    try {
        # --- pg_dump dentro del contenedor (solo lectura de la base) ---------------------------------------
        Invoke-EnBd ('pg_dump -Fc -U $POSTGRES_USER -d $POSTGRES_DB -f ' + $Temporal) | Out-Null
        if ($script:codigoNativo -ne 0) {
            return @(2, "pg_dump termino con codigo $($script:codigoNativo)")
        }

        # --- pg_restore --list y SHA-256 en el contenedor ----------------------------------------------------
        $lista = Invoke-EnBd ('pg_restore --list ' + $Temporal)
        $codigoLista = $script:codigoNativo
        $entradas = @($lista | Where-Object { $_ -and ($_ -notmatch '^\s*;') }).Count
        if (($codigoLista -ne 0) -or ($entradas -eq 0)) {
            return @(3, 'pg_restore --list no pudo leer el respaldo')
        }
        $hashContenedor = ((Invoke-EnBd ('sha256sum ' + $Temporal)) -join '').Trim().Split(' ')[0].ToLowerInvariant()
        if (($script:codigoNativo -ne 0) -or ($hashContenedor -notmatch '^[0-9a-f]{64}$')) {
            return @(4, 'no se pudo calcular el SHA-256 del respaldo en el contenedor')
        }

        # --- Copia al PC y comparacion ------------------------------------------------------------------------
        Invoke-Nativo ($argumentosCompose + @('cp', "bd:$Temporal", $Destino)) | Out-Null
        if (($script:codigoNativo -ne 0) -or (-not (Test-Path $Destino))) {
            return @(4, 'no se pudo copiar el respaldo desde el contenedor')
        }
        $archivo = Get-Item $Destino
        if ($archivo.Length -le 0) {
            return @(4, "el respaldo $Destino esta vacio")
        }
        $hashLocal = (Get-FileHash -Algorithm SHA256 -Path $Destino).Hash.ToLowerInvariant()
        if ($hashLocal -ne $hashContenedor) {
            return @(4, 'la copia local no coincide con el respaldo del contenedor (SHA-256 distinto)')
        }
        return @(0, "respaldo en $Destino ($($archivo.Length) bytes, $entradas entradas, SHA-256 $hashLocal)")
    } finally {
        # Solo el archivo temporal que creo este script, por su nombre exacto.
        Invoke-EnBd ('rm -f ' + $Temporal) | Out-Null
    }
}

# Todo el respaldo; devuelve @(codigo, mensaje). No escribe nada hasta comprobar que Docker y bd responden.
function Invoke-Respaldo {
    # --- Docker y el servicio bd -----------------------------------------------------------------------------
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        return @(1, 'no se encontro docker en el PATH')
    }
    $idBd = Invoke-Nativo ($argumentosCompose + @('ps', '--status', 'running', '-q', 'bd'))
    if (($script:codigoNativo -ne 0) -or (-not ("$idBd".Trim()))) {
        return @(1, 'el servicio bd no esta corriendo (docker compose -f infra/docker-compose.yml up -d --wait)')
    }

    $base = ((Invoke-EnBd 'printf %s $POSTGRES_DB') -join '').Trim()
    # El nombre va en la ruta del archivo: solo letras, digitos y guion bajo.
    if (($script:codigoNativo -ne 0) -or ($base -notmatch '^[A-Za-z0-9_]+$')) {
        return @(1, 'no se pudo leer POSTGRES_DB del contenedor bd')
    }

    $nombre = "${base}_$(Get-Date -Format 'yyyyMMdd_HHmmss').dump"
    $temporal = "/tmp/respaldo_$nombre"
    $destino = Join-Path $carpeta $nombre

    if (-not (Test-Path $carpeta)) {
        New-Item -ItemType Directory -Path $carpeta | Out-Null
    }
    if (Test-Path $destino) {
        return @(4, "ya existe $destino (no se sobrescribe)")
    }

    Write-Host "Respaldando la base '$base' (pg_dump -Fc, solo lectura) ..."
    $resultado = New-Respaldo -Temporal $temporal -Destino $destino
    if ($resultado[0] -eq 0) {
        Write-Host 'El respaldo tiene datos de la base (hashes de contrasena, correos): no se sube al repositorio ni se comparte.' -ForegroundColor Yellow
    }
    return $resultado
}

try {
    $resultado = Invoke-Respaldo
} catch {
    # Cualquier excepcion no prevista (un cmdlet que falla, un permiso de archivo): codigo propio, nunca 0.
    $resultado = @(5, "error inesperado ($($_.Exception.GetType().Name)): $($_.Exception.Message)")
}
Exit-Respaldo $resultado[0] $resultado[1]
