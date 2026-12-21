# Check the independently built packages without installing either one.
[CmdletBinding()]
param([string]$Directory = "$PSScriptRoot/../../bin/Exp015Packages")

$ErrorActionPreference = 'Stop'
& "$PSScriptRoot/../EXP-014/package.ps1" -Package "$Directory/Sivas.Personalization.PopupGuard.1.0.0.nupkg"

$name = 'Sivas.Personalization.Radzen'
$package = Resolve-Path -LiteralPath "$Directory/$name.1.0.0.nupkg"
$source = "$PSScriptRoot/../../src/$name"
$archive = [IO.Compression.ZipFile]::OpenRead($package.Path)
try {
    $reader = [IO.StreamReader]::new($archive.GetEntry("$name.nuspec").Open())
    try { [xml]$spec = $reader.ReadToEnd() } finally { $reader.Dispose() }
    $dependencies = @($spec.SelectNodes("//*[local-name()='dependency']") | ForEach-Object { $_.id })
    if ($spec.package.metadata.id -ne $name -or $dependencies.Count -ne 2 -or
        $dependencies -notcontains 'Sivas.Personalization.Blazor' -or
        $dependencies -notcontains 'Radzen.Blazor') {
        throw 'Unexpected adapter package dependencies'
    }
    $files = $archive.Entries.FullName
    if (($files -match 'PopupGuard|Configurator|EXP-\d+') -or
        @($files -match '\.dll$').Count -ne 1 -or @($files -match '\.js$').Count -ne 1) {
        throw 'Unexpected adapter assemblies or static web assets'
    }
    $entries = @{
        "lib/net10.0/$name.dll" = "bin/Release/net10.0/$name.dll"
        'staticwebassets/DateInput.razor.js' = 'DateInput.razor.js'
        'README.md' = 'README.md'
    }
    foreach ($entry in $entries.Keys) {
        $stream = $archive.GetEntry($entry).Open()
        try {
            $actual = (Get-FileHash -InputStream $stream).Hash
            $expected = (Get-FileHash -LiteralPath "$source/$($entries[$entry])").Hash
            if ($actual -ne $expected) { throw "Package mismatch for $entry" }
        } finally { $stream.Dispose() }
    }
    Write-Output 'Passed independent Radzen package, dependencies, DLL, fallback module and usage guide'
} finally { $archive.Dispose() }
