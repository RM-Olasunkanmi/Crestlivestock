[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [Parameter(Mandatory = $true)]
    [string]$TargetPath,

    [switch]$AllowExisting
)

$ErrorActionPreference = 'Stop'
$templateRoot = Split-Path -Parent $PSScriptRoot
$targetFullPath = [System.IO.Path]::GetFullPath($TargetPath)

if (-not (Test-Path -LiteralPath $targetFullPath -PathType Container)) {
    throw "Target directory does not exist: $targetFullPath"
}

if ($targetFullPath -eq [System.IO.Path]::GetFullPath($templateRoot)) {
    throw 'Target must be a product repository, not the template itself.'
}

$sourceFiles = @(
    Get-ChildItem -LiteralPath (Join-Path $templateRoot '.ai-team') -Recurse -File
    Get-ChildItem -LiteralPath (Join-Path $templateRoot 'scripts') -Recurse -File
    Get-Item -LiteralPath (Join-Path $templateRoot 'AGENTS.md')
    Get-Item -LiteralPath (Join-Path $templateRoot 'WORKFLOW.md')
)
$conflicts = [System.Collections.Generic.List[string]]::new()

foreach ($sourceFile in $sourceFiles) {
    $relativePath = $sourceFile.FullName.Substring($templateRoot.Length).TrimStart([char[]]'\/')
    $destination = Join-Path $targetFullPath $relativePath
    if (Test-Path -LiteralPath $destination) {
        $conflicts.Add($destination)
    }
}

if ($conflicts.Count -gt 0 -and -not $AllowExisting) {
    throw "Existing studio paths found. No files were copied. Review: $($conflicts -join ', ')"
}

foreach ($sourceFile in $sourceFiles) {
    $relativePath = $sourceFile.FullName.Substring($templateRoot.Length).TrimStart([char[]]'\/')
    $destination = Join-Path $targetFullPath $relativePath

    if (Test-Path -LiteralPath $destination) {
        Write-Warning "Preserved existing path: $destination"
        continue
    }

    $destinationParent = Split-Path -Parent $destination
    if (-not (Test-Path -LiteralPath $destinationParent -PathType Container)) {
        if ($PSCmdlet.ShouldProcess($destinationParent, 'Create studio directory')) {
            New-Item -ItemType Directory -Path $destinationParent | Out-Null
        }
    }

    if ($PSCmdlet.ShouldProcess($destination, "Copy studio file from $($sourceFile.FullName)")) {
        Copy-Item -LiteralPath $sourceFile.FullName -Destination $destination
    }
}

Write-Output "Studio setup completed without overwriting existing files: $targetFullPath"
