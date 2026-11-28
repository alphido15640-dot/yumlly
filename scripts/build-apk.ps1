# Builds a testing APK locally. Everything (JDK, SDK, Gradle cache) stays in C:\Claude\Yumlly\.tools.
#
#   powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1                 # uses this PC's Wi-Fi address
#   powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1 -ApiUrl https://api.example.com
#
# Output: dist\Yumlly-<version>.apk  (release build, signed with the debug key: for testing only)
param(
  [string]$ApiUrl = "",
  [string]$Abis = "arm64-v8a"   # add ",armeabi-v7a" for very old phones; each ABI adds build time
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
. "$root\.tools\env.ps1"
. "$root\.tools\android-env.ps1"

if (-not (Test-Path "$env:JAVA_HOME\bin\java.exe")) { throw "Run scripts\setup-android-tools.ps1 first." }

if (-not $ApiUrl) {
  $ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254*" -and $_.PrefixOrigin -ne "WellKnown" } | Select-Object -First 1).IPAddress
  $ApiUrl = "http://${ip}:4000"
}
$env:EXPO_PUBLIC_API_URL = $ApiUrl
$env:NODE_ENV = "production"
Write-Host "Default server baked into the APK: $ApiUrl (changeable inside the app)"

$mobile = Join-Path $root "apps\mobile"
Set-Location $mobile
npx expo prebuild --platform android --no-install
if ($LASTEXITCODE -ne 0) { throw "expo prebuild failed" }

# Build settings: one ABI for speed, enough memory for Gradle.
$props = Join-Path $mobile "android\gradle.properties"
$text = Get-Content $props -Raw
$text = $text -replace "(?m)^reactNativeArchitectures=.*$", "reactNativeArchitectures=$Abis"
$text = $text -replace "(?m)^org\.gradle\.jvmargs=.*$", "org.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1024m"
Set-Content -Path $props -Value $text -Encoding ascii
"sdk.dir=$($env:ANDROID_HOME -replace '\\', '\\')" | Set-Content -Path (Join-Path $mobile "android\local.properties") -Encoding ascii

Set-Location (Join-Path $mobile "android")
.\gradlew.bat assembleRelease --no-daemon --console=plain
if ($LASTEXITCODE -ne 0) { throw "Gradle build failed" }

$version = (Get-Content (Join-Path $mobile "app.json") -Raw | ConvertFrom-Json).expo.version
$dist = Join-Path $root "dist"
New-Item -ItemType Directory -Force $dist | Out-Null
$out = Join-Path $dist "Yumlly-$version.apk"
Copy-Item (Join-Path $mobile "android\app\build\outputs\apk\release\app-release.apk") $out -Force
Write-Host "APK ready: $out ($([math]::Round((Get-Item $out).Length / 1MB, 1)) MB)"
