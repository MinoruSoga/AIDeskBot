# Prints what the Windows text recognition returns for made-up Japanese pictures.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]

$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Wait-For($operation, $type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
  $task.Wait()
  $task.Result
}

function Read-Picture($engine, $path) {
  $file = Wait-For ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
  $stream = Wait-For ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $decoder = Wait-For ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap = Wait-For ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $result = Wait-For ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  foreach ($line in $result.Lines) {
    "LINE $($line.Text)"
    $words = foreach ($word in $line.Words) {
      $r = $word.BoundingRect
      '{0}@{1:0},{2:0},{3:0},{4:0}' -f $word.Text, $r.X, $r.Y, $r.Width, $r.Height
    }
    "  $($words -join ' | ')"
  }
}

'LANGUAGES ' + (([Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | ForEach-Object { $_.LanguageTag }) -join ', ')
'PROFILE ' + [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages().RecognizerLanguage.LanguageTag
$fonts = (New-Object System.Drawing.Text.InstalledFontCollection).Families | ForEach-Object { $_.Name }
'FONTS ' + (($fonts | Where-Object { $_ -match 'Gothic|Meiryo|Mincho|UD |Segoe UI$' }) -join ', ')

$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage((New-Object Windows.Globalization.Language 'ja-JP'))
if (-not $engine) { throw 'no Japanese recognizer' }

$tests = Join-Path $PSScriptRoot '..\..\crates\screenpipe-screen\tests' | Resolve-Path
foreach ($name in 'testing_OCR_japanese_form.png', 'testing_OCR_japanese_list.png') {
  "== $name"
  Read-Picture $engine (Join-Path $tests $name)
}

# The same kind of text as Windows draws it, at the sizes of ordinary screens.
$rows = @(
  @('請求書番号', 'INV-2026-0042', '株式会社見本商事', '128,000円'),
  @('担当', '試験 太郎', '電話 03-1234-5678', '支払済み'),
  @('カード番号', '4111 1111 1111 1111', '12月24日', '2027年1月31日'),
  @('請求一覧.xlsx', 'Excelで開く', 'PDFを保存', 'メールを送信する'),
  @('毎月末に請求書を作成して、取引先へ送ります。', '', '', '')
)
foreach ($font in 'Yu Gothic UI', 'Meiryo UI', 'MS UI Gothic') {
  if ($fonts -notcontains $font) { "no font $font"; continue }
  foreach ($size in 12, 18, 24) {
    "== $font ${size}px"
    $picture = New-Object System.Drawing.Bitmap (72 * $size), (22 * $size)
    $canvas = [System.Drawing.Graphics]::FromImage($picture)
    $canvas.Clear([System.Drawing.Color]::White)
    $canvas.TextRenderingHint = 'ClearTypeGridFit'
    $face = New-Object System.Drawing.Font $font, $size, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
    for ($y = 0; $y -lt $rows.Count; $y++) {
      for ($x = 0; $x -lt 4; $x++) {
        $canvas.DrawString($rows[$y][$x], $face, [System.Drawing.Brushes]::Black, (1 + 17 * $x) * $size, (1 + 4 * $y) * $size)
      }
    }
    $path = Join-Path $env:RUNNER_TEMP "probe-$size.png"
    $picture.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $canvas.Dispose(); $picture.Dispose()
    Read-Picture $engine $path
  }
}
