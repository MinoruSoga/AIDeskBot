# Measures how the size of made-up text and an enlargement change what Windows reads.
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

# Marks that look the same do not count, nor do spaces.
function Get-Plain($text) { $text -replace '\s', '' -replace '[ー一‐−]', '-' -replace "[.,′'、]", ',' }

$sets = @{
  words   = @('請求書番号', '株式会社見本商事', '担当部署', '支払済み', 'カード番号', '振込先口座', '確認待ち', '経理課',
    '差し戻し', '得意先コード', '納品書', '消費税', '勤怠管理', '有給休暇申請', '交通費精算', '承認する',
    'メールを送信する', 'PDFを保存', '見積一覧', '仕入先名', '買掛金', '売上高', '締め日', '源泉徴収')
  amounts = @('128,000円', '904,750円', '56,320', '128,400', '8,200', '33,000', '1,045,800', '72,961', '¥15,400',
    '¥3,080', '611,050円', '249,300', '7,700円', '86,435', '1,320,000', '490')
  numbers = @('INV-2026-0042', '03-1234-5678', '4111 1111 1111 1111', '12月24日', '2027年1月31日', '20261203',
    '1234 5678 9018', '10:30', '2026/12/25', 'T1234567890123', '090-1234-5678', 'No.1121')
}
$count = 0
foreach ($font in 'Yu Gothic UI', 'Meiryo UI', 'MS UI Gothic') {
  foreach ($size in 12, 14, 16, 18, 20, 24, 30, 36) {
    foreach ($kind in 'words', 'amounts', 'numbers') {
      $all = $sets[$kind]
      $rows = for ($i = 0; $i -lt $all.Count; $i += 4) { , $all[$i..($i + 3)] }
      $marks = foreach ($scale in 1, 1.25, 1.5, 2) {
        $file = Join-Path $env:RUNNER_TEMP "probe-$((++$count)).png"
        Save-Text $rows $font $size $scale (72 * $size) ((3 * @($rows).Count + 2) * $size) $file
        $read = Get-Plain ((Read-Picture $engine $file | ForEach-Object { ($_.Trim() -split ' \| ' | ForEach-Object { $_ -replace '@[^@]*$', '' }) -join '' }) -join "`n")
        @($all | Where-Object { $read.Contains((Get-Plain $_)) }).Count
      }
      "RESULT`t$font`t$size`t$kind`t$($all.Count)`t$($marks -join "`t")"
    }
  }
}
