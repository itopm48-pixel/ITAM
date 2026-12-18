$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $RepoRoot

try {
    # 1. Localizar gomarkdoc en PATH o en GOPATH/bin
    $GomarkdocCmd = Get-Command gomarkdoc -ErrorAction SilentlyContinue
    if ($GomarkdocCmd) {
        $Gomarkdoc = $GomarkdocCmd.Source
    } else {
        $GoPath = (go env GOPATH).Trim()
        $Candidate = Join-Path $GoPath "bin\gomarkdoc.exe"
        if (-not (Test-Path $Candidate)) {
            $Candidate = Join-Path $GoPath "bin\gomarkdoc"
        }
        if (-not (Test-Path $Candidate)) {
            Write-Error "No se encontró 'gomarkdoc'. Instálalo con: go install github.com/princjef/gomarkdoc/cmd/gomarkdoc@latest"
            exit 1
        }
        $Gomarkdoc = $Candidate
    }

    $ModuleName = (go list -m).Trim()
    $RefDir = Join-Path $RepoRoot "docs\src\content\docs\reference"

    # 2. Limpiar y recrear docs/src/content/docs/reference/
    if (Test-Path $RefDir) {
        Remove-Item -Recurse -Force $RefDir
    }
    New-Item -ItemType Directory -Force -Path $RefDir | Out-Null

    $Utf8NoBom = New-Object System.Text.UTF8Encoding $false
    $GeneratedPackages = @()

    # 3. Recorrer paquetes Go relevantes ignorando docs/ y vendor/
    $PkgLines = go list -f '{{.ImportPath}}|{{.Dir}}|{{.Name}}|{{.Doc}}' ./...
    foreach ($Line in $PkgLines) {
        if ([string]::IsNullOrWhiteSpace($Line)) { continue }
        $Parts = $Line -split '\|', 4
        $ImportPath = $Parts[0].Trim()
        $PkgDir = $Parts[1].Trim()
        $PkgName = $Parts[2].Trim()
        $PkgDoc = if ($Parts.Length -ge 4) { $Parts[3].Trim() } else { "" }

        if ($ImportPath -match '/(docs|vendor)(/|$)' -or $PkgDir -match '[\\/](docs|vendor)([\\/]|$)') {
            continue
        }

        $GoFiles = Get-ChildItem -Path $PkgDir -Filter "*.go" -File -ErrorAction SilentlyContinue
        if (-not $GoFiles -or $GoFiles.Count -eq 0) {
            continue
        }

        # 4. Ejecutar gomarkdoc y verificar símbolos exportados
        $OutputLines = & $Gomarkdoc $PkgDir 2>&1
        if ($LASTEXITCODE -ne 0) {
            Write-Warning "gomarkdoc falló para ${ImportPath}: $OutputLines"
            continue
        }
        $DocBody = ($OutputLines -join "`n").Trim()

        if ($DocBody -notmatch '(?m)^## (Constants|Variables|func |type )') {
            Write-Host "Omitiendo $ImportPath (sin símbolos exportados)"
            continue
        }

        $RelImport = $ImportPath
        if ($RelImport.StartsWith("$ModuleName/")) {
            $RelImport = $RelImport.Substring($ModuleName.Length + 1)
        }
        $Slug = ($RelImport -replace '[^a-zA-Z0-9]+', '-').Trim('-').ToLowerInvariant()
        if ([string]::IsNullOrWhiteSpace($Slug)) {
            $Slug = "root"
        }

        $DescText = if ($PkgDoc) {
            (($PkgDoc -split "`r?`n")[0]).Trim()
        } else {
            "Referencia automática de símbolos exportados para el paquete Go $ImportPath (package $PkgName)."
        }

        $SafeTitle = $ImportPath.Replace('"', '\"')
        $SafeDesc = $DescText.Replace('"', '\"')

        $FullMarkdown = @"
---
title: "$SafeTitle"
description: "$SafeDesc"
---

$DocBody
"@

        $OutFile = Join-Path $RefDir "$Slug.md"
        [System.IO.File]::WriteAllText($OutFile, $FullMarkdown.Replace("`r`n", "`n"), $Utf8NoBom)

        $GeneratedPackages += [PSCustomObject]@{
            ImportPath = $ImportPath
            PkgName    = $PkgName
            Slug       = $Slug
            Desc       = $DescText
        }
        Write-Host "Generado reference/$Slug.md ($ImportPath)"
    }

    # 5. Generar página índice en reference/index.mdx usando componentes de Starlight
    $CardsContent = foreach ($Pkg in $GeneratedPackages) {
        $SafeCardDesc = $Pkg.Desc.Replace('"', '\"')
        "  <LinkCard title=""$($Pkg.ImportPath)"" description=""$SafeCardDesc"" href=""/reference/$($Pkg.Slug)/"" />"
    }

    $IndexContent = @"
---
title: Referencia de Paquetes Go
description: Documentación automática de símbolos exportados generada con gomarkdoc para el módulo $ModuleName.
sidebar:
  order: 0
---

import { Aside, CardGrid, LinkCard } from '@astrojs/starlight/components';

<Aside type="note" title="Generación automática">
  Esta sección se genera automáticamente a partir de los comentarios GoDoc del módulo <code>$ModuleName</code> ejecutando <code>scripts/gen-docs.ps1</code> o <code>make docs-gen</code>. Los paquetes sin símbolos exportados (como <code>cmd/server</code>) se omiten para evitar páginas vacías.
</Aside>

## Paquetes documentados

<CardGrid>
$($CardsContent -join "`n")
</CardGrid>
"@

    $IndexFile = Join-Path $RefDir "index.mdx"
    [System.IO.File]::WriteAllText($IndexFile, $IndexContent.Replace("`r`n", "`n"), $Utf8NoBom)
    Write-Host "Generado reference/index.mdx ($($GeneratedPackages.Count) paquetes documentados)"
}
finally {
    Pop-Location
}
