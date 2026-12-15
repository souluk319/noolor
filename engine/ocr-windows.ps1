# Windows PowerShell 5.1 / Windows.Media.Ocr. Output UTF-8 JSON only.
param([Parameter(Mandatory = $true)][string]$ImagePath)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType=WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation' + [char]96 + '1'
} | Select-Object -First 1

function Wait-OcrOperation($Operation, [Type]$ResultType) {
    $task = $asTask.MakeGenericMethod($ResultType).Invoke($null, @($Operation))
    return $task.GetAwaiter().GetResult()
}

$stream = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream([IO.File]::OpenRead($ImagePath))
try {
    $decoder = Wait-OcrOperation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Wait-OcrOperation ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    try {
        $languages = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages
        $results = foreach ($prefix in 'ko', 'en') {
            $lang = $languages | Where-Object { $_.LanguageTag -like "$prefix*" } | Select-Object -First 1
            if (!$lang) { continue }
            $reader = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
            $result = Wait-OcrOperation ($reader.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
            @{ language = $prefix; lines = @($result.Lines | ForEach-Object { $_.Text }) }
        }
        ConvertTo-Json -InputObject @($results) -Depth 4 -Compress
    } finally { $bitmap.Dispose() }
} finally { $stream.Dispose() }
