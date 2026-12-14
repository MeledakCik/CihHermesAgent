# Input is a single base64 PNG plus a query over stdin. Only rectangles leave this process.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime]
[void][Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Foundation,ContentType=WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation' + [char]96 + '1'
} | Select-Object -First 1
function Wait-OcrResult($operation,[Type] $type) {
  $pending = $asTask.MakeGenericMethod($type).Invoke($null,@($operation))
  return $pending.GetAwaiter().GetResult()
}
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if (!$engine) { throw 'OCR unavailable' }
$data = [Console]::In.ReadToEnd() | ConvertFrom-Json
$query = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($data.term)).Trim() -split '\s+'
$stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
$writer = New-Object Windows.Storage.Streams.DataWriter($stream)
$writer.WriteBytes([Convert]::FromBase64String($data.png))
[void](Wait-OcrResult ($writer.StoreAsync()) ([uint32]))
[void]$writer.DetachStream()
$stream.Seek(0)
$decoder = Wait-OcrResult ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap = Wait-OcrResult ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$result = Wait-OcrResult ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
$boxes = @()
foreach($line in $result.Lines) {
  $words = @($line.Words)
  for($i=0;$i -le $words.Count-$query.Count;$i++){
    $match = $true
    for($j=0;$j -lt $query.Count;$j++){
      if($words[$i+$j].Text.Trim('.,:;!?()[]') -ne $query[$j]){$match=$false;break}
    }
    if(!$match){continue}
    $first=$words[$i].BoundingRect
    $last=$words[$i+$query.Count-1].BoundingRect
    $boxes+=@{left=$first.X;top=$first.Y;width=($last.X+$last.Width-$first.X);height=$first.Height}
    if($boxes.Count -ge 2){break}
  }
  if($boxes.Count -ge 2){break}
}
ConvertTo-Json -InputObject $boxes -Compress
$bitmap.Dispose()
$stream.Dispose()
