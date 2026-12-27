param([Parameter(Mandatory=$true)][string]$Archive)
$ErrorActionPreference = "Stop"
$zip = (Resolve-Path -LiteralPath $Archive).Path
$out = Join-Path (Split-Path -Parent $zip) "OpenClaude Desktop Portable.exe"
$icon = Join-Path $PSScriptRoot "../build/icon.ico"
$compiler = Join-Path $env:WINDIR "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
if (-not (Test-Path -LiteralPath $compiler)) {
  throw ".NET Framework 4.x C# compiler not found at $compiler."
}

$manifest = Join-Path ([System.IO.Path]::GetTempPath()) ("openclaude-portable-" + [System.Guid]::NewGuid().ToString("N") + ".manifest")
$manifestXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <assemblyIdentity version="0.3.1.0" processorArchitecture="amd64" name="OpenClaude.Desktop.Portable" type="win32"/>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
    <security>
      <requestedPrivileges>
        <requestedExecutionLevel level="asInvoker" uiAccess="false"/>
      </requestedPrivileges>
    </security>
  </trustInfo>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}"/>
    </application>
  </compatibility>
  <application xmlns="urn:schemas-microsoft-com:asm.v3">
    <windowsSettings>
      <longPathAware xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">true</longPathAware>
    </windowsSettings>
  </application>
</assembly>
"@

try {
  [System.IO.File]::WriteAllText($manifest, $manifestXml, [System.Text.UTF8Encoding]::new($false))
  $cscArgs = @(
    "/nologo",
    "/target:winexe",
    "/platform:x64",
    "/optimize+",
    "/reference:System.IO.Compression.dll",
    "/win32manifest:$manifest",
    "/resource:$zip,desktop.zip",
    "/out:$out"
  )
  if (Test-Path -LiteralPath $icon) {
    $cscArgs += "/win32icon:$icon"
  } else {
    Write-Warning "Icon not found at $icon; building portable executable with the default Windows icon."
  }
  $cscArgs += (Join-Path $PSScriptRoot "portable-win.cs")
  & $compiler @cscArgs
  if ($LASTEXITCODE -ne 0) { throw "Portable executable build failed." }
} finally {
  Remove-Item -LiteralPath $manifest -Force -ErrorAction SilentlyContinue
}
Get-Item -LiteralPath $out


