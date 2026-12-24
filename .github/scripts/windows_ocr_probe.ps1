# Measures how the size of made-up text and an enlargement change what Windows reads.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing
$fonts = (New-Object System.Drawing.Text.InstalledFontCollection).Families | ForEach-Object { $_.Name }
'FONTS ' + (($fonts | Where-Object { $_ -match 'Gothic|Meiryo|Mincho|UD |Segoe UI$' }) -join ', ')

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

$sets = @{
  words   = @('請求書番号', '株式会社見本商事', '担当部署', '支払済み', 'カード番号', '振込先口座', '確認待ち', '経理課',
    '差し戻し', '得意先コード', '納品書', '消費税', '勤怠管理', '有給休暇申請', '交通費精算', '承認する',
    'メールを送信する', 'PDFを保存', '見積一覧', '仕入先名', '買掛金', '売上高', '締め日', '源泉徴収')
  amounts = @('128,000円', '904,750円', '56,320', '128,400', '8,200', '33,000', '1,045,800', '72,961', '¥15,400',
    '¥3,080', '611,050円', '249,300', '7,700円', '86,435', '1,320,000', '490')
  numbers = @('INV-2026-0042', '03-1234-5678', '4111 1111 1111 1111', '12月24日', '2027年1月31日', '20261203',
    '1234 5678 9018', '10:30', '2026/12/25', 'T1234567890123', '090-1234-5678', 'No.1121')
  mixed   = @('試験 太郎', '見本 花子 様', '東京都 千代田区', 'Excelで開く', '合計 128,000円', '電話 03-1234-5678',
    '2026年12月分', '第3四半期', 'お支払期限 2027年1月31日', '請求一覧.xlsx', '10:15 開始', '消費税 10%',
    '毎月末に請求書を作成', '取引先へ送る', '担当者 様', '1 / 11 ページ')
}
$folder = Join-Path $env:RUNNER_TEMP 'pictures'
$null = New-Item -ItemType Directory $folder
foreach ($font in 'Yu Gothic UI', 'Yu Gothic', 'Meiryo UI', 'MS UI Gothic') {
  foreach ($size in 12, 14, 15, 16, 18, 20, 24, 30, 36) {
    foreach ($kind in $sets.Keys) {
      $all = $sets[$kind]
      $rows = for ($i = 0; $i -lt $all.Count; $i += 4) { , $all[$i..($i + 3)] }
      Save-Text $rows $font $size 1 (72 * $size) ((3 * @($rows).Count + 2) * $size) (Join-Path $folder "$font-$size-$kind.png")
    }
  }
}
(Get-ChildItem $folder).Count
