# Step 2 of putting a password on MongoDB. Run this in PowerShell AS ADMINISTRATOR, after "npm run mongo:users".
# It makes a copy of mongod.cfg, turns on "authorization" and restarts the MongoDB service.
# From then on nobody (including Compass) can read or change the data without one of the two accounts from step 1.
# To undo it: restore mongod.cfg.before-auth over mongod.cfg and restart the MongoDB service.

$ErrorActionPreference = "Stop"
$service = Get-CimInstance Win32_Service -Filter "Name='MongoDB'"
if (-not $service) { throw "The MongoDB service was not found." }
if ($service.PathName -notmatch '--config\s+"?([^"]+?\.cfg)"?') { throw "Could not find mongod.cfg from the service settings." }
$cfg = $Matches[1]
Write-Host "Using $cfg"

$text = Get-Content $cfg -Raw
if ($text -match '(?m)^\s*authorization:\s*enabled') {
    Write-Host "Authorization is already on."
} else {
    Copy-Item $cfg "$cfg.before-auth" -Force
    if ($text -match '(?m)^#security:') {
        $text = $text -replace '(?m)^#security:', "security:`r`n  authorization: enabled"
    } elseif ($text -match '(?m)^security:') {
        $text = $text -replace '(?m)^security:', "security:`r`n  authorization: enabled"
    } else {
        $text = $text.TrimEnd() + "`r`n`r`nsecurity:`r`n  authorization: enabled`r`n"
    }
    Set-Content -Path $cfg -Value $text -Encoding ASCII
    Write-Host "Turned authorization on (the old file is saved as mongod.cfg.before-auth)."
}
Restart-Service MongoDB
Start-Sleep -Seconds 3
Write-Host ("MongoDB service: " + (Get-Service MongoDB).Status)
Write-Host "Done. Restart the dashboard (npm start) so it signs in with its new account."
