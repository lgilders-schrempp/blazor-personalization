# Verify the native package directly, without installing it or its peers.
[CmdletBinding()]
param([string]$Directory = "$PSScriptRoot/../../bin/Exp016Packages")

$ErrorActionPreference = 'Stop'
$name = 'Sivas.Personalization.Native'
$package = Resolve-Path -LiteralPath "$Directory/$name.1.0.0.nupkg"
$source = "$PSScriptRoot/../../src/$name"
$archive = [IO.Compression.ZipFile]::OpenRead($package.Path)
try {
    $reader = [IO.StreamReader]::new($archive.GetEntry("$name.nuspec").Open())
    try { [xml]$spec = $reader.ReadToEnd() } finally { $reader.Dispose() }
    $dependencies = @($spec.SelectNodes("//*[local-name()='dependency']"))
    if ($spec.package.metadata.id -ne $name -or $dependencies.Count -ne 1 -or
        $dependencies[0].id -ne 'Sivas.Personalization.Blazor') {
        throw 'Expected an independent native library with only the Blazor package dependency'
    }
    $files = $archive.Entries.FullName
    if (($files -match 'Radzen|PopupGuard|Configurator|EXP-\d+|\.(m?js|ts)$') -or
        @($files -match '\.dll$').Count -ne 1) {
        throw 'Unexpected assemblies or scripts'
    }

    $entries = @{
        "lib/net10.0/$name.dll" = "bin/Release/net10.0/$name.dll"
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
    Write-Output 'Passed independent native package, dependency, module absence, DLL and usage guide'
} finally { $archive.Dispose() }
