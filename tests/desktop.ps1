param([string]$Run='run1',[string]$Mode='primary')
$ErrorActionPreference='Stop'
$base=Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $base
$env:DAYISLE_QA_RUN=$Run
$env:DAYISLE_QA_MODE=$Mode
$log=Join-Path $base "build\qa-profile\$Run\diagnostics.log"
$exe=Join-Path $base "build\DayIsle.Test.exe"
$proc=Start-Process -FilePath $exe -WindowStyle Hidden -PassThru
Write-Output "QA PID $($proc.Id)"
if(-not $proc.WaitForExit(35000)) {
    if(Test-Path -LiteralPath $log){Get-Content -LiteralPath $log -Encoding UTF8 -Tail 18}
    $proc.CloseMainWindow() | Out-Null
    throw 'Test window timed out.'
}
Get-Content -LiteralPath $log -Encoding UTF8 -Tail 34
if($proc.ExitCode -ne 0){throw "Test failed with $($proc.ExitCode)"}

