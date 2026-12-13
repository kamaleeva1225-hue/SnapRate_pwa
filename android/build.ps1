param(
    [string]$Sdk = $env:ANDROID_HOME,
    [string]$Jdk = $env:JAVA_HOME,
    [string]$AndroidJar,
    [string]$BuildTools
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (!$AndroidJar) { $AndroidJar = Join-Path $Sdk 'platforms/android-35/android.jar' }
if (!$BuildTools) { $BuildTools = Join-Path $Sdk 'build-tools/35.0.0' }
if (!$Jdk) { throw 'Set JAVA_HOME to JDK 17 or pass -Jdk.' }
$env:JAVA_HOME = $Jdk
$javaBin = Join-Path $Jdk 'bin'

function Invoke-Tool($Executable, [string[]]$Arguments) {
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Executable exited with code $LASTEXITCODE" }
}

$projectBuild = Join-Path $root '.build/android'
# Android's Windows resource compiler needs paths it can open through its native encoding.
$work = Join-Path (New-Item -ItemType Directory -Force -Path $env:TEMP).FullName ("snaprate-apk-" + [guid]::NewGuid())
$output = Join-Path $root 'dist'
$assets = Join-Path $work 'assets'
$classes = Join-Path $work 'classes'
$res = Join-Path $work 'res'
$drawable = Join-Path $res 'drawable-nodpi'
New-Item -ItemType Directory -Force -Path $projectBuild,$work,$output,$assets,$classes,$drawable | Out-Null
$webFiles = 'index.html','app.js','ocr.js','digit-model.js','manifest.json',
    'apple-touch-icon.png','icon-192.png','icon-512.png'
foreach ($file in $webFiles) {
    Copy-Item -LiteralPath (Join-Path $root $file) -Destination $assets
}
Copy-Item -LiteralPath (Join-Path $root 'icon-512.png') -Destination (Join-Path $drawable 'snaprate.png')

$aapt2 = Join-Path $BuildTools 'aapt2.exe'
$compiled = 'resources.zip'
$unsigned = 'unsigned.apk'
$aligned = 'aligned.apk'
$dex = Join-Path $work 'classes.dex'
$apk = 'SnapRate-Android.apk'
$manifest = Join-Path $work 'AndroidManifest.xml'
$source = Join-Path $work 'MainActivity.java'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'AndroidManifest.xml') -Destination $manifest
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'MainActivity.java') -Destination $source
Copy-Item -LiteralPath $AndroidJar -Destination (Join-Path $work 'android.jar')
Push-Location -LiteralPath $work
try {
    Invoke-Tool $aapt2 @('compile','--dir','res','-o',$compiled)
    Invoke-Tool $aapt2 @('link','-o',$unsigned,'-I','android.jar','--manifest','AndroidManifest.xml','-A','assets',$compiled)
    Invoke-Tool (Join-Path $javaBin 'javac.exe') @('--release','8','-classpath','android.jar',
        '-d','classes','MainActivity.java')
    $classFiles = @(Get-ChildItem -LiteralPath $classes -Filter '*.class' -Recurse | Resolve-Path -Relative)
    $java = Join-Path $javaBin 'java.exe'
    $d8 = Join-Path $BuildTools 'lib/d8.jar'
    Invoke-Tool $java (@('-cp',$d8,'com.android.tools.r8.D8','--lib','android.jar','--min-api','24','--output','.') + $classFiles)
    if (!(Test-Path -LiteralPath $dex)) { throw 'D8 did not write classes.dex.' }
    Invoke-Tool (Join-Path $javaBin 'jar.exe') @('uf',$unsigned,'classes.dex')
    Invoke-Tool (Join-Path $BuildTools 'zipalign.exe') @('-f','-p','4',$unsigned,$aligned)

    $keystore = 'snaprate-test.p12'
    $savedKeystore = Join-Path $projectBuild $keystore
    if (Test-Path -LiteralPath $savedKeystore) {
        Copy-Item -LiteralPath $savedKeystore -Destination $keystore
    } else {
        Invoke-Tool (Join-Path $javaBin 'keytool.exe') @('-genkeypair','-storetype','PKCS12',
            '-keystore',$keystore,'-alias','snaprate-test','-storepass','android','-keypass','android',
            '-dname','CN=SnapRate Test','-keyalg','RSA','-keysize','2048','-validity','10000')
        Copy-Item -LiteralPath $keystore -Destination $savedKeystore
    }
    $signer = Join-Path $BuildTools 'lib/apksigner.jar'
    Invoke-Tool $java @('-jar',$signer,'sign','--ks',$keystore,'--ks-pass','pass:android','--out',$apk,$aligned)
    Invoke-Tool $java @('-jar',$signer,'verify','--verbose',$apk)
    $destination = Join-Path $output $apk
    Copy-Item -LiteralPath $apk -Destination $destination -Force
    Write-Output $destination
} finally {
    Pop-Location
}
