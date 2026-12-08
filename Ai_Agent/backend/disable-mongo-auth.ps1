# Turns the MongoDB password requirement OFF again. Run in PowerShell AS ADMINISTRATOR.
# Anyone (or any program) on this computer can then read and change the data without a login. MongoDB still listens on this computer only.
# It puts the saved copy of mongod.cfg back (or switches "authorization" off if there is no copy) and restarts the MongoDB service.

$ErrorActionPreference = "Stop"
$service = Get-CimInstance Win32_Service -Filter "Name='MongoDB'"
if (-not $service) { throw "The MongoDB service was not found." }
if ($service.PathName -notmatch '--config\s+"?([^"]+?\.cfg)"?') { throw "Could not find mongod.cfg from the service settings." }
$cfg = $Matches[1]
Write-Host "Using $cfg"

$text = Get-Content $cfg -Raw
if ($text -notmatch '(?m)^\s*authorization:\s*enabled') {
    Write-Host "Authorization is already off."
} else {
    Copy-Item $cfg "$cfg.with-auth" -Force
    $text = $text -replace '(?m)^security:\s*\r?\n\s*authorization:\s*enabled\s*\r?\n?', "#security:`r`n"
    Set-Content -Path $cfg -Value $text -Encoding ASCII
    Write-Host "Turned authorization off (the file with it on is saved as mongod.cfg.with-auth)."
}
Restart-Service MongoDB
Start-Sleep -Seconds 3
Write-Host ("MongoDB service: " + (Get-Service MongoDB).Status)
