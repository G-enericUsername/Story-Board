$ErrorActionPreference = 'Stop'
$version = '1.0.2903.40'
$expected = 'EF128016DD1E51C59178C827ED5B8AA3322C57AFA8675D930F8109505542AD74'
$cache = Join-Path $env:TEMP "StoryBoard-build\$version"
$archive = Join-Path $cache 'sdk.zip'
$base = 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$root = Split-Path $PSScriptRoot -Parent
New-Item -ItemType Directory -Force -Path $cache | Out-Null
if (!(Test-Path -LiteralPath $archive) -or (Get-FileHash -LiteralPath $archive).Hash -ne $expected) {
    Invoke-WebRequest -Uri "$base/$version/microsoft.web.webview2.$version.nupkg" -OutFile $archive -UseBasicParsing
}
if ((Get-FileHash -LiteralPath $archive).Hash -ne $expected) { throw 'Unexpected WebView2 SDK package.' }
Expand-Archive -LiteralPath $archive -DestinationPath $cache -Force
Push-Location -LiteralPath $root
try {
    $options = @(
        '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/out:StoryBoard.exe',
        '/win32icon:desktop\StoryBoard.ico', '/win32manifest:desktop\desktop.manifest',
        '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll',
        "/resource:$cache\build\native\x64\WebView2Loader.dll,WebView2Loader.dll",
        "/resource:$cache\LICENSE.txt,WebView2-LICENSE.txt",
        "/resource:$cache\NOTICE.txt,WebView2-NOTICE.txt",
        '/resource:assets\Inter-LICENSE.txt,Inter-LICENSE.txt'
    )
    foreach ($name in 'Core','WinForms') {
        $file = "Microsoft.Web.WebView2.$name.dll"
        $options += "/reference:$cache\lib\net462\$file"
        $options += "/resource:$cache\lib\net462\$file,$file"
    }
    foreach ($file in 'index.html','styles.css','app.js','canvas.js','model.js','colors.js','icons.js','assets/mark.svg','assets/inter.woff2') {
        $options += "/resource:$file,site.$file"
    }
    & $compiler @options 'desktop\Program.cs'
    if ($LASTEXITCODE -ne 0) { throw 'Could not build StoryBoard.' }
    Get-Item -LiteralPath '.\StoryBoard.exe' | Select-Object FullName,Length
} finally {
    Pop-Location
}
