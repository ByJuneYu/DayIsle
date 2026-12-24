param([switch]$QA)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not (Test-Path -LiteralPath '.\vendor\WebView2\lib\net462\Microsoft.Web.WebView2.Core.dll')) {
    New-Item -ItemType Directory -Path .\vendor -Force | Out-Null
    $zip=Join-Path $PSScriptRoot 'vendor\webview2.zip'
    Invoke-WebRequest -Uri 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3537.50/microsoft.web.webview2.1.0.3537.50.nupkg' -OutFile $zip
    if ((Get-FileHash -LiteralPath $zip).Hash -ne '5EA526BBD728ADDA0DA4D31219267E96460494A427E4894C4E09D9F320F4B9AA') {throw 'Unexpected WebView2 SDK package checksum.'}
    Expand-Archive -LiteralPath $zip -DestinationPath '.\vendor\WebView2' -Force
}
& node build.cjs
if ($LASTEXITCODE -ne 0) {throw 'UI build failed'}
$lib='vendor\WebView2\lib\net462'
$core="$lib\Microsoft.Web.WebView2.Core.dll"
$win="$lib\Microsoft.Web.WebView2.WinForms.dll"
$loader='vendor\WebView2\runtimes\win-x64\native\WebView2Loader.dll'
foreach ($dll in @($core,$win,$loader)) {
    if((Get-AuthenticodeSignature -LiteralPath $dll).Status -ne 'Valid') {throw "Could not verify signature for $dll."}
}
$compiler=Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$options=@('/nologo','/target:winexe','/platform:x64','/codepage:65001','/utf8output','/optimize+','/warn:4','/win32icon:build\app.ico','/win32manifest:src\DayIsle.manifest',
    '/reference:System.dll','/reference:System.Core.dll','/reference:System.Drawing.dll','/reference:System.Windows.Forms.dll','/reference:System.Web.Extensions.dll',
    "/reference:$core","/reference:$win",
    "/resource:$core,Microsoft.Web.WebView2.Core.dll","/resource:$win,Microsoft.Web.WebView2.WinForms.dll","/resource:$loader,WebView2Loader.dll",'/resource:build\index.html,ui.html')
if($QA) {
    $options+=@('/define:QA','/out:build\DayIsle.Test.exe','tests\DesktopTests.cs')
} else {
    $options+='/out:build\DayIsle.exe'
}
$options+=@('src\Program.cs','src\Desktop.cs','src\Reminders.cs')
& $compiler @options
if ($LASTEXITCODE -ne 0) {throw 'Compilation failed'}
