# Measures how well Windows reads small made-up Japanese text, also when it is enlarged first.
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

"MAX SIZE $([Windows.Media.Ocr.OcrEngine]::MaxImageDimension)"

function Save-Text($rows, $font, $size, $scale, $width, $height, $path) {
  $picture = New-Object System.Drawing.Bitmap $width, $height
  $canvas = [System.Drawing.Graphics]::FromImage($picture)
  $canvas.Clear([System.Drawing.Color]::White)
  $canvas.TextRenderingHint = 'ClearTypeGridFit'
  $face = New-Object System.Drawing.Font $font, $size, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
  for ($y = 0; $y -lt $rows.Count; $y++) {
    for ($x = 0; $x -lt $rows[$y].Count; $x++) {
      $canvas.DrawString($rows[$y][$x], $face, [System.Drawing.Brushes]::Black, (1 + 17 * $x) * $size, (1 + 3 * $y) * $size)
    }
  }
  $canvas.Dispose()
  if ($scale -ne 1) {
    $large = New-Object System.Drawing.Bitmap ([int]($width * $scale)), ([int]($height * $scale))
    $canvas = [System.Drawing.Graphics]::FromImage($large)
    $canvas.InterpolationMode = 'HighQualityBicubic'
    $canvas.PixelOffsetMode = 'HighQuality'
    $canvas.DrawImage($picture, 0, 0, $large.Width, $large.Height)
    $canvas.Dispose(); $picture.Dispose(); $picture = $large
  }
  $picture.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $picture.Dispose()
}

# Spaces, and marks that look the same, do not count.
function Get-Plain($text) { $text -replace '\s', '' -replace '[ー一‐−]', '-' -replace "[.,′']", ',' }

$rows = @(
  @('請求書番号', 'INV-2026-0042', '株式会社見本商事', '128,000円'),
  @('担当部署', '試験 太郎', '03-1234-5678', '支払済み'),
  @('カード番号', '4111 1111 1111 1111', '12月24日', '2027年1月31日'),
  @('見積一覧.xlsx', 'Excelで開く', 'PDFを保存', 'メールを送信する'),
  @('振込先口座', '確認待ち', '経理課', '差し戻し'),
  @('得意先コード', '納品書', '消費税', '904,750円'),
  @('勤怠管理', '有給休暇申請', '交通費精算', '承認する')
)
$expected = $rows | ForEach-Object { $_ }
# A new file each time: Windows keeps the one it has read open.
function New-File { Join-Path $env:RUNNER_TEMP ('probe-' + [guid]::NewGuid() + '.png') }
foreach ($font in 'Yu Gothic UI', 'Meiryo UI', 'Meiryo', 'MS UI Gothic') {
  if ($fonts -notcontains $font) { "no font $font"; continue }
  foreach ($size in 12, 14, 16, 18, 24) {
    foreach ($scale in 1, 1.5, 2, 3) {
      $file = New-File
      Save-Text $rows $font $size $scale (72 * $size) (23 * $size) $file
      $read = Get-Plain ((Read-Picture $engine $file | ForEach-Object { ($_.Trim() -split ' \| ' | ForEach-Object { $_ -replace '@[^@]*$', '' }) -join '' }) -join "`n")
      $missed = $expected | Where-Object { -not $read.Contains((Get-Plain $_)) }
      '{0} {1}px x{2}: {3}/{4} missed: {5}' -f $font, $size, $scale, ($expected.Count - @($missed).Count), $expected.Count, ($missed -join ' / ')
    }
  }
}

'== time for a full screen'
$screen = 0..24 | ForEach-Object { , ($rows[$_ % 7] + $rows[($_ + 3) % 7]) }
foreach ($scale in 1, 1.5, 2, 3) {
  $file = New-File
  Save-Text $screen 'Yu Gothic UI' 14 $scale 1920 1080 $file
  $null = Read-Picture $engine $file
  $times = 1..3 | ForEach-Object { (Measure-Command { $script:lines = Read-Picture $engine $file }).TotalMilliseconds }
  'x{0}: {1:0} ms (opening the picture included), {2} lines' -f $scale, ($times | Measure-Object -Minimum).Minimum, $lines.Count
}

'== spaces between digits'
$digits = @(@('1234 5678 9018', '2026/12/24 10:30'), @('10:11 - 11:15', '1 2 3 4 5'), @('111,111円', 'No. 1121'), @('電話 03-1111-1171', '東京 1丁目'))
foreach ($font in 'Segoe UI', 'Meiryo UI', 'Meiryo', 'Yu Gothic UI', 'MS UI Gothic', 'MS Gothic') {
  if ($fonts -notcontains $font) { continue }
  foreach ($size in 14, 24) {
    "== $font ${size}px"
    $file = New-File
    Save-Text $digits $font $size 2 (40 * $size) (14 * $size) $file
    Read-Picture $engine $file
  }
}
