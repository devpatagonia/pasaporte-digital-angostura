# Ejecutar con el servicio herramientas de pasaporte-6h iniciado.
param(
    [Parameter(Mandatory = $true)][string]$DirectorioSalida,
    [string]$Docker = 'docker',
    [ValidateSet('Todas', 'Python', 'Npm')][string]$Alcance = 'Todas'
)

$ErrorActionPreference = 'Stop'
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$salida = New-Item -ItemType Directory -Path $DirectorioSalida -Force
$utf8 = [System.Text.UTF8Encoding]::new($false)
$estado = [ordered]@{}

function Guardar-Informe {
    param(
        [string]$Nombre,
        [string]$Json,
        [int]$Codigo,
        [scriptblock]$InformeValido
    )
    $informe = $null
    if ($Json) {
        try { $informe = ConvertFrom-Json -InputObject $Json -ErrorAction Stop }
        catch { $informe = $null }
    }
    $valido = ($Codigo -in 0, 1) -and $informe -and (& $InformeValido $informe)
    $script:estado[$Nombre] = @{
        codigo_salida = $Codigo
        informe_valido = [bool]$valido
    }
    if ($valido) {
        $ruta = Join-Path $salida.FullName "$Nombre.json"
        [System.IO.File]::WriteAllText($ruta, "$Json`n", $utf8)
    }
    Write-Host "${Nombre} ($Codigo)"
}

Push-Location $raiz
try {
    if ($Alcance -ne 'Npm') {
        foreach ($variante in @(
            @{ Nombre = 'pip-runtime'; Requisitos = 'requirements.txt' },
            @{ Nombre = 'pip-dev'; Requisitos = 'requirements-dev.txt' }
        )) {
            $lineas = & $Docker compose -p pasaporte-6h --env-file infra/.env.6h `
                -f infra/docker-compose.pruebas.yml `
                --profile herramientas exec -T herramientas `
                pip-audit -r $variante.Requisitos --format json
            $codigo = $LASTEXITCODE
            Guardar-Informe $variante.Nombre ($lineas -join "`n") $codigo {
                param($informe)
                $null -ne $informe.dependencies -and
                    @($informe.dependencies | Where-Object { $_.skip_reason }).Count -eq 0
            }
        }
    }

    if ($Alcance -ne 'Python') {
        foreach ($variante in @(
            @{ Nombre = 'npm-completo'; Opciones = @() },
            @{ Nombre = 'npm-runtime'; Opciones = @('--omit=dev') }
        )) {
            $opciones = $variante.Opciones
            $lineas = & npm.cmd --prefix movil audit --package-lock-only --json --audit-level=high `
                --registry https://registry.npmjs.org/ @opciones
            $codigo = $LASTEXITCODE
            Guardar-Informe $variante.Nombre ($lineas -join "`n") $codigo {
                param($informe)
                $null -ne $informe.metadata.vulnerabilities
            }
        }
    }
}
finally {
    Pop-Location
    $resumen = $estado | ConvertTo-Json -Depth 3
    $archivo = "estado-$($Alcance.ToLowerInvariant()).json"
    [System.IO.File]::WriteAllText((Join-Path $salida.FullName $archivo), "$resumen`n", $utf8)
}

if (@($estado.Values | Where-Object { !$_.informe_valido }).Count) { exit 2 }
if (@($estado.Values | Where-Object { $_.codigo_salida -ne 0 }).Count) { exit 1 }
exit 0
