# Installs a portable JDK 17 and Android SDK into C:\Claude\Yumlly\.tools (nothing system-wide).
#   powershell -ExecutionPolicy Bypass -File scripts\setup-android-tools.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$tools = Join-Path $root ".tools"
$dl = Join-Path $tools "downloads"
New-Item -ItemType Directory -Force $dl | Out-Null

function Get-Verified($url, $file, $hash, $algo) {
  $path = Join-Path $dl $file
  if (-not (Test-Path $path)) {
    Write-Host "Downloading $file ..."
    curl.exe -sSL --fail -o $path $url
    if ($LASTEXITCODE -ne 0) { throw "Download failed: $url" }
  }
  $actual = (Get-FileHash $path -Algorithm $algo).Hash.ToLower()
  if ($actual -ne $hash.ToLower()) { Remove-Item $path; throw "Checksum mismatch for $file" }
  return $path
}

# --- JDK 17 (Eclipse Temurin) ---
$jdkDir = Join-Path $tools "jdk17"
if (-not (Test-Path "$jdkDir\bin\java.exe")) {
  $zip = Get-Verified "https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.21.1%2B2/OpenJDK17U-jdk_x64_windows_hotspot_17.0.21.1_2.zip" `
    "jdk17.zip" "eafba0944f777abdc74d5aad16049c9b5a1275b6ce99e2939ba9f7f3e6f08c87" "SHA256"
  $tmp = Join-Path $tools "jdk-extract"
  tar.exe -xf $zip -C (New-Item -ItemType Directory -Force $tmp).FullName
  Move-Item (Get-ChildItem $tmp -Directory | Select-Object -First 1).FullName $jdkDir
  Remove-Item $tmp -Recurse -Force
}

# --- Android command-line tools ---
$sdk = Join-Path $tools "android-sdk"
$latest = Join-Path $sdk "cmdline-tools\latest"
if (-not (Test-Path "$latest\bin\sdkmanager.bat")) {
  $zip = Get-Verified "https://dl.google.com/android/repository/commandlinetools-win-16111833_latest.zip" `
    "cmdline-tools.zip" "57d04f2d75eb8e8fffc5000a987e5de4b5a63e9d" "SHA1"
  $tmp = Join-Path $sdk "cmdline-extract"
  tar.exe -xf $zip -C (New-Item -ItemType Directory -Force $tmp).FullName
  New-Item -ItemType Directory -Force (Split-Path $latest) | Out-Null
  Move-Item "$tmp\cmdline-tools" $latest
  Remove-Item $tmp -Recurse -Force
}
Write-Host "JDK and Android command-line tools ready in $tools"
