# Compare the local package with the component and module under test.
[CmdletBinding()]
param(
    [string]$Package = "$PSScriptRoot/../../bin/Exp014Packages/Sivas.Personalization.PopupGuard.1.0.0.nupkg"
)

$ErrorActionPreference = 'Stop'
$name = 'Sivas.Personalization.PopupGuard'
$source = "$PSScriptRoot/../../src/$name"
$archive = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Package).Path)

function Assert-GuardPackageFile([string]$Entry, [string]$File) {
    $item = $archive.GetEntry($Entry)
    if (!$item) { throw "Missing $Entry" }
    $stream = $item.Open()
    try {
        $actual = (Get-FileHash -InputStream $stream).Hash
        $expected = (Get-FileHash -LiteralPath "$source/$File").Hash
        if ($actual -ne $expected) { throw "Package mismatch for $Entry" }
    } finally { $stream.Dispose() }
}

try {
    $reader = [IO.StreamReader]::new($archive.GetEntry("$name.nuspec").Open())
    try { [xml]$spec = $reader.ReadToEnd() } finally { $reader.Dispose() }
    $dependencies = @($spec.SelectNodes("//*[local-name()='dependency']"))
    if ($spec.package.metadata.id -ne $name -or $dependencies.Count -ne 1 -or
        $dependencies[0].id -ne 'Sivas.Personalization.Blazor') {
        throw 'Expected a separate guard package with only a Blazor dependency'
    }
    $files = $archive.Entries.FullName
    if (($files -match 'Radzen|Configurator|EXP-\d+') -or
        @($files -match '\.dll$').Count -ne 1 -or @($files -match '\.js$').Count -ne 1) {
        throw 'Unexpected assemblies or static web assets'
    }
    Assert-GuardPackageFile "lib/net10.0/$name.dll" "bin/Release/net10.0/$name.dll"
    Assert-GuardPackageFile 'staticwebassets/SivasPopupGuard.razor.js' 'SivasPopupGuard.razor.js'
    Assert-GuardPackageFile 'README.md' 'README.md'
    Write-Output 'Passed independent PopupGuard package, dependency, DLL, module and usage guide'
} finally { $archive.Dispose() }
