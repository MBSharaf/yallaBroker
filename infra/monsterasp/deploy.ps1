# Uploads the trial copy to a free MonsterASP.NET site (see docs/21-trial-hosting.md).
# You type the passwords here; they are never written to the project.
#   powershell -ExecutionPolicy Bypass -File infra\monsterasp\deploy.ps1
param(
    [string]$Domain = 'yallabroker.doasp.net',
    # The FTP server and login stay out of the public project: asked once, then kept in site.local.json.
    [string]$FtpHost,
    [string]$FtpUser,
    [switch]$SkipBuild,
    # Ask for the sending mailbox again, to change it or its password.
    [switch]$Email,
    # Ask for the webhook links of the AI team, to add or change them.
    [switch]$Ai,
    # Upload the website's files only, for example after a change to the pages.
    [switch]$WebOnly
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..").Path
$out = Join-Path $env:TEMP 'yallabroker-publish'
$curlConfig = Join-Path $env:TEMP "yb-curl-$PID.cfg"
$local = "$PSScriptRoot\site.local.json"
if (Test-Path $local) {
    $saved = Get-Content $local -Raw | ConvertFrom-Json
    if (-not $FtpHost) { $FtpHost = $saved.FtpHost }
    if (-not $FtpUser) { $FtpUser = $saved.FtpUser }
}
if (-not $FtpHost) { $FtpHost = (Read-Host 'FTP server (MonsterASP > website > FTP access)').Trim() }
if (-not $FtpUser) { $FtpUser = (Read-Host 'FTP login').Trim() }
@{ FtpHost = $FtpHost; FtpUser = $FtpUser } | ConvertTo-Json | Set-Content $local -Encoding Ascii
$remote = "ftp://$FtpHost/wwwroot"

function Assert-Ok($step) { if ($LASTEXITCODE -ne 0) { throw "$step failed." } }

function Read-Secret($prompt) {
    $secure = Read-Host $prompt -AsSecureString
    [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)).Trim()
}

function New-Key {
    $bytes = New-Object byte[] 48
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    [Convert]::ToBase64String($bytes)
}

# The password goes through a short-lived file, not the command line, where other programs could read it.
function Send-File($local, $path) {
    & curl.exe -K $curlConfig --ftp-create-dirs -T $local "$remote/$path"
    Assert-Ok "Upload of $path"
}

if (-not $SkipBuild) {
    Write-Host '1/4 Building the website and the server (a few minutes)...'
    if (Test-Path $out) { Remove-Item $out -Recurse -Force }
    Push-Location "$root\clients"
    try {
        # Reinstalling every library takes many minutes, so only do it on a fresh copy.
        if (-not (Test-Path node_modules)) { npm ci --no-audit --no-fund; Assert-Ok 'npm ci' }
        npm run build -w '@yallabroker/web'; Assert-Ok 'Website build'
    } finally { Pop-Location }
    dotnet publish "$root\backend\src\Platform.Api\Platform.Api.csproj" -c Release -o $out /p:UseAppHost=false /p:ServerGarbageCollection=false
    Assert-Ok 'Server publish'
    # The host runs Windows: leaving the other systems' files out shortens the upload.
    'linux-x64', 'unix', 'osx-x64', 'osx-arm64', 'win-arm64' | ForEach-Object { Remove-Item "$out\runtimes\$_" -Recurse -Force -ErrorAction SilentlyContinue }
}
if (-not (Test-Path "$out\web.config")) { throw "Nothing to upload in $out. Run without -SkipBuild." }
# The folder must exist before the copy, or the website's "assets" folder is flattened into it.
if (Test-Path "$out\wwwroot") { Remove-Item "$out\wwwroot" -Recurse -Force }
New-Item -ItemType Directory "$out\wwwroot" | Out-Null
Copy-Item "$root\clients\apps\web\dist\*" "$out\wwwroot" -Recurse -Force

Write-Host '2/4 Your settings (hidden while you type or paste).'
try {
    # Keys made on the first upload are reused, or saved sign-ins and chat-bot keys would stop working.
    $old = @{}
    $previous = Join-Path $env:TEMP "yb-old-$PID.config"
    do {
        $ftpPassword = Read-Secret "FTP password of $FtpUser (short; MonsterASP > website > FTP access > Show)"
        $quoted = "$($FtpUser):$ftpPassword".Replace('\', '\\').Replace('"', '\"')
        Set-Content $curlConfig "user = `"$quoted`"`nssl-reqd`nsilent`nshow-error`nretry = 6`nretry-delay = 5`nretry-all-errors" -Encoding Ascii
        # A missing file (code 78) is normal on the first upload; Windows PowerShell would stop on curl's message.
        $ErrorActionPreference = 'Continue'
        & curl.exe -K $curlConfig -o $previous "$remote/web.config" 2>$null
        $signIn = $LASTEXITCODE
        $ErrorActionPreference = 'Stop'
        if ($signIn -ne 0 -and $signIn -ne 78) { Write-Host 'FTP sign-in failed. Copy the FTP password again (not the connection string).' -ForegroundColor Yellow }
    } until ($signIn -eq 0 -or $signIn -eq 78)
    if ($signIn -eq 0) {
        ([xml](Get-Content $previous -Raw)).SelectNodes('//environmentVariable') | ForEach-Object { $old[$_.name] = $_.value }
        Remove-Item $previous -Force
    }

    $connection = $old['SQL_SERVER_CONNECTION_STRING']
    if (-not $connection) { $connection = Read-Secret 'Database connection string (MonsterASP > database > Manage > Connection string)' }
    $adminEmail = $old['PLATFORM_ADMIN_EMAIL']
    if (-not $adminEmail) { $adminEmail = (Read-Host 'Email of the platform admin').Trim() }
    $adminPassword = $old['PLATFORM_ADMIN_PASSWORD']
    if (-not $adminPassword) { $adminPassword = Read-Secret 'Choose a password for the platform admin (12+ characters, letters, numbers, symbol)' }
    $jwt = $old['JWT_SIGNING_KEY']; if (-not $jwt) { $jwt = New-Key }
    $aiKey = $old['AI_WEBHOOK_MASTER_ENCRYPTION_KEY']; if (-not $aiKey) { $aiKey = New-Key }

    # The AI team reads the drawings of a project and unknown columns of a sheet (docs/n8n-drawings/README.md).
    $drawingsUrl = $old['AI_DRAWINGS_WEBHOOK_URL']
    $drawingsKey = $old['AI_DRAWINGS_HMAC_SECRET']
    $columnsUrl = $old['AI_PARSING_WEBHOOK_URL']
    if ($Ai) {
        $answer = "$(Read-Host 'Webhook link for the drawings (https, Enter = keep as it is)')".Trim()
        if ($answer) { $drawingsUrl = $answer }
        $answer = "$(Read-Host 'Webhook link for the columns of the Excel sheet (https, Enter = keep as it is)')".Trim()
        if ($answer) { $columnsUrl = $answer }
        foreach ($link in @($drawingsUrl, $columnsUrl) | Where-Object { $_ }) { if ($link -notlike 'https://*') { throw "This link must start with https: $link" } }
        if ($drawingsUrl -or $columnsUrl) {
            if (-not $drawingsKey) { $drawingsKey = New-Key }
            Set-Clipboard $drawingsKey
            Write-Host 'The secret for the AI team is in your clipboard. Send it to the AI team in a private message, never in a group or in the project.' -ForegroundColor Yellow
        }
    }

    # The mailbox the platform sends from. Gmail needs an "app password"; Hostinger is smtp.hostinger.com.
    $smtpHost = $old['SMTP_HOST']
    $smtpUser = $old['SMTP_USER']
    $smtpPassword = $old['SMTP_PASSWORD']
    if ($Email -or -not $smtpHost) {
        $smtpUser = "$(Read-Host 'Email address that sends the invitations (Enter = do not send emails yet)')".Trim()
        $smtpHost = $null
        if ($smtpUser) {
            $smtpHost = "$(Read-Host 'SMTP server (Enter = smtp.gmail.com)')".Trim()
            if (-not $smtpHost) { $smtpHost = 'smtp.gmail.com' }
            $smtpPassword = Read-Secret 'Password of that mailbox (Gmail: the 16-letter app password)'
            # Google shows the app password in groups; the spaces are not part of it.
            if ($smtpHost -eq 'smtp.gmail.com') { $smtpPassword = $smtpPassword -replace '\s', '' }
        }
    }

    $settings = [ordered]@{
        # "Staging" keeps every production protection, and allows disk storage and simulated payments for a trial.
        ASPNETCORE_ENVIRONMENT           = 'Staging'
        PAYMOB_USE_SANDBOX               = 'true'
        AllowedHosts                     = $Domain
        Cors__AllowedOrigins__0          = "https://$Domain"
        WEB_APP_BASE_URL                 = "https://$Domain"
        DATA_PROTECTION_KEYS_PATH        = 'App_Data\keys'
        JWT_ISSUER                       = 'YallaBroker'
        JWT_AUDIENCE                     = 'YallaBroker'
        JWT_SIGNING_KEY                  = $jwt
        AI_WEBHOOK_MASTER_ENCRYPTION_KEY = $aiKey
        STORAGE_PROVIDER                 = 'Local'
        EMAIL_PROVIDER                   = 'File'
        CONTACT_EMAIL                    = $adminEmail
        SQL_SERVER_CONNECTION_STRING     = $connection
        Database__MigrateOnStartup       = 'true'
        # The host has no CDN to name the visitor's country, so prices are chosen by asking api.country.is about the address.
        GeoIp__EnableExternalLookup      = 'true'
        # Phone notifications go out through Expo's free push service.
        Push__ExpoEnabled                = 'true'
        PLATFORM_ADMIN_EMAIL             = $adminEmail
        PLATFORM_ADMIN_PASSWORD          = $adminPassword
    }

    if ($drawingsUrl) { $settings['AI_DRAWINGS_WEBHOOK_URL'] = $drawingsUrl }
    if ($drawingsKey) { $settings['AI_DRAWINGS_HMAC_SECRET'] = $drawingsKey }
    if ($columnsUrl) { $settings['AI_PARSING_WEBHOOK_URL'] = $columnsUrl }

    if ($smtpHost) {
        $settings['SMTP_HOST'] = $smtpHost
        $settings['SMTP_PORT'] = '587'
        $settings['SMTP_USER'] = $smtpUser
        $settings['SMTP_PASSWORD'] = $smtpPassword
        $settings['EMAIL_FROM'] = $smtpUser
    }

    [xml]$web = Get-Content "$out\web.config" -Raw
    $server = $web.SelectSingleNode('//aspNetCore')
    # The first start creates the database, which takes longer than the usual two minutes.
    $server.SetAttribute('startupTimeLimit', '600')
    $list = $server.SelectSingleNode('environmentVariables')
    if ($list) { [void]$server.RemoveChild($list) }
    $list = $server.AppendChild($web.CreateElement('environmentVariables'))
    foreach ($name in $settings.Keys) {
        $item = $list.AppendChild($web.CreateElement('environmentVariable'))
        $item.SetAttribute('name', $name)
        $item.SetAttribute('value', $settings[$name])
    }
    $config = Join-Path $env:TEMP "yb-web-$PID.config"
    $web.Save($config)

    Write-Host '3/4 Uploading...'
    $offline = Join-Path $env:TEMP 'app_offline.htm'
    Set-Content $offline '<h1>Updating, try again in a few minutes.</h1>' -Encoding Ascii
    Send-File $offline 'app_offline.htm'
    Start-Sleep -Seconds 5
    # Settings go first: if the upload breaks, the next run reads them back instead of asking again.
    Send-File $config 'web.config'
    $files = @(Get-ChildItem $out -Recurse -File | Where-Object { $_.Name -ne 'web.config' -and (-not $WebOnly -or $_.FullName.StartsWith("$out\wwwroot\")) })
    $done = 0
    foreach ($file in $files) {
        Send-File $file.FullName $file.FullName.Substring($out.Length + 1).Replace('\', '/').Replace(' ', '%20')
        $done++
        Write-Progress -Activity 'Uploading' -Status "$done of $($files.Count)" -PercentComplete (100 * $done / $files.Count)
    }
    Remove-Item $config -Force
    & curl.exe -K $curlConfig "ftp://$FtpHost/" -Q 'DELE /wwwroot/app_offline.htm' -o NUL
    Assert-Ok 'Removing app_offline.htm'
}
finally {
    Remove-Item $curlConfig -Force -ErrorAction SilentlyContinue
}

Write-Host '4/4 Waiting for the site to start (first start builds the database)...'
& curl.exe --silent --show-error --max-time 600 --retry 5 --retry-delay 20 --fail "https://$Domain/health/ready"
if ($LASTEXITCODE -eq 0) { Write-Host "`nDone: https://$Domain" -ForegroundColor Green }
else { Write-Host "`nThe files are uploaded but the site did not answer. Tell Claude." -ForegroundColor Yellow }
