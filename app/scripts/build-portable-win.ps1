param([Parameter(Mandatory=$true)][string]$Archive)
$ErrorActionPreference = "Stop"
$zip = (Resolve-Path -LiteralPath $Archive).Path
$out = Join-Path (Split-Path -Parent $zip) "OpenClaude Desktop Portable.exe"
$icon = Join-Path $PSScriptRoot "../build/icon.ico"
$compiler = Join-Path $env:WINDIR "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
& $compiler /nologo /target:winexe /platform:x64 /optimize+ /reference:System.IO.Compression.dll "/win32icon:$icon" "/resource:$zip,desktop.zip" "/out:$out" "$(Join-Path $PSScriptRoot 'portable-win.cs')"
if ($LASTEXITCODE -ne 0) { throw "Portable executable build failed." }
Get-Item -LiteralPath $out

