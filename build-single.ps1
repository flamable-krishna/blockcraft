# Builds a single self-contained HTML file (offline client) for easy sharing/hosting.
$root = $PSScriptRoot
$order = @('constants','noise','textures','physics','world','chunk','player','controls','inventory','crafting','survival','animals','audio','save','network','interface','game','main')
$js = "import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';`n"
foreach ($name in $order) {
  $code = Get-Content -Raw -Encoding UTF8 (Join-Path $root "src\$name.js")
  $code = $code -replace '(?ms)^import\s+[\s\S]*?from\s+[''"]\S+[''"];?\s*\r?\n', ''
  $code = $code -replace '(?m)^export\s+(?=(class|function|const|let|var|async)\b)', ''
  $js += "`n// ===== $name.js =====`n" + $code + "`n"
}
$css = Get-Content -Raw -Encoding UTF8 (Join-Path $root 'style.css')
$html = Get-Content -Raw -Encoding UTF8 (Join-Path $root 'index.html')
$html = $html -replace '<link rel="stylesheet" href="\./style\.css"\s*/?>', "<style>`n$css`n</style>"
$html = $html -replace '<script type="importmap">[\s\S]*?</script>', ''
$html = $html -replace '<script type="module" src="\./src/main\.js"></script>', "<script type=`"module`">`n$js`n</script>"
$out = Join-Path $root 'blockcraft-standalone.html'
[System.IO.File]::WriteAllText($out, $html, [System.Text.UTF8Encoding]::new($false))
Write-Host "Built $out ($([math]::Round((Get-Item $out).Length / 1KB, 1)) KB)"
