# Use the same Release outputs for the packages and the application. No package is installed.
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath "$PSScriptRoot/../..").Path
$work = Join-Path $root ("obj/ReleaseChecks/" + [guid]::NewGuid().ToString('N'))
$published = Join-Path $work 'published'
$packages = Join-Path $work 'packages'
$prefix = 'Sivas.Personalization.'
$contracts = @{
    Core = @{ Dependencies = @() }
    Blazor = @{
        Dependencies = @("${prefix}Core")
        Modules = @('SivasBusinessRegion.razor.js', 'SivasPersonalization.razor.js', 'SivasScreen.razor.js')
    }
    Configurator = @{ Dependencies = @("${prefix}Blazor"); Modules = @('SelectionLayer.razor.js') }
    PopupGuard = @{ Dependencies = @("${prefix}Blazor"); Modules = @('SivasPopupGuard.razor.js'); Readme = $true }
    Native = @{ Dependencies = @("${prefix}Blazor"); Readme = $true }
    Radzen = @{ Dependencies = @("${prefix}Blazor", 'Radzen.Blazor'); Readme = $true }
}

function Assert-PackageContent($Archive, [string]$Entry, [string]$Source, [string]$PublishedFile) {
    $item = $Archive.GetEntry($Entry)
    if (!$item) { throw "Missing $Entry" }
    $stream = $item.Open()
    try { $actual = (Get-FileHash -InputStream $stream).Hash } finally { $stream.Dispose() }
    foreach ($file in $Source, $PublishedFile) {
        if ($file -and (Get-FileHash -LiteralPath $file).Hash -ne $actual) {
            throw "$Entry differs from $file"
        }
    }
}

# Exact membership catches bundled peers, duplicate entries and adapter scripts.
function Assert-PackageList($Actual, $Expected, [string]$Label) {
    $values = ($Actual | Sort-Object) -join ','
    if ($values -cne (($Expected | Sort-Object) -join ',')) { throw "Unexpected $Label [$values]" }
}

dotnet publish "$root/samples/${prefix}Reference" -c Release --no-build --no-restore -o $published --nologo -v:q | Out-Host
if ($LASTEXITCODE) { throw 'Reference publish failed' }
if (Get-ChildItem -LiteralPath $published -Recurse -Name | Where-Object { $_ -match 'EXP-\d+|Mvp01|MvpFixtures' }) {
    throw 'Unexpected experiment files in the published application'
}

foreach ($library in $contracts.Keys) {
    $contract = $contracts[$library]
    $name = $prefix + $library
    $source = Join-Path $root "src/$name"
    dotnet pack $source -c Release --no-build --no-restore -o $packages --nologo -v:q | Out-Host
    if ($LASTEXITCODE) { throw "Pack failed for $name" }
    $package = @(Get-ChildItem -LiteralPath $packages -Filter "$name.*.nupkg")
    if ($package.Count -ne 1) { throw "Expected a single package for $name" }
    $archive = [IO.Compression.ZipFile]::OpenRead($package[0].FullName)
    try {
        $reader = [IO.StreamReader]::new($archive.GetEntry("$name.nuspec").Open())
        try { [xml]$spec = $reader.ReadToEnd() } finally { $reader.Dispose() }
        if ($spec.package.metadata.id -cne $name) { throw "Unexpected package ID for $name" }
        $dependencies = $spec.SelectNodes("//*[local-name()='dependency']") | ForEach-Object { $_.id }
        Assert-PackageList $dependencies $contract.Dependencies "$name dependencies"

        $files = $archive.Entries.FullName
        if ($files -match 'EXP-\d+|Mvp01|MvpFixtures') { throw "Historical content in $name" }
        foreach ($peer in $contracts.Keys) {
            if ($peer -eq $library) { continue }
            $pattern = if ($peer -in 'Radzen','PopupGuard','Configurator') { $peer } else { [regex]::Escape($prefix + $peer) }
            if ($files -match $pattern) { throw "$peer content in $name" }
        }
        $dll = "lib/net10.0/$name.dll"
        Assert-PackageList ($files -match '\.dll$') $dll "$name assemblies"
        Assert-PackageContent $archive $dll "$source/bin/Release/net10.0/$name.dll" "$published/$name.dll"
        $scripts = $contract.Modules | ForEach-Object { if ($_) { "staticwebassets/$_" } }
        Assert-PackageList ($files -match '\.(m?js|ts)$') $scripts "$name scripts"
        foreach ($module in $contract.Modules) {
            Assert-PackageContent $archive "staticwebassets/$module" "$source/$module" "$published/wwwroot/_content/$name/$module"
        }
        if ($contract.Readme) { Assert-PackageContent $archive 'README.md' "$source/README.md" }
        Write-Host "Passed $name package and published files"
    } finally { $archive.Dispose() }
}

# Return the exact directory for the Production browser run.
Write-Output $published
