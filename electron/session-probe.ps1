# Read public session indicators from the selected application. Never request a
# field's value or document text. Only the top-level web document URL is used.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$element = [System.Windows.Automation.AutomationElement]
$scope = [System.Windows.Automation.TreeScope]
$expected = $env:CIKHARMES_SESSION_TARGET
$web = $env:CIKHARMES_SESSION_KIND -eq 'web'
$operation = $env:CIKHARMES_SESSION_OP

function Has-Indicator($root, $property, $names) {
  foreach ($name in $names) {
    $condition = [System.Windows.Automation.PropertyCondition]::new($property, $name)
    if ($null -ne $root.FindFirst($scope::Descendants, $condition)) { return $true }
  }
  return $false
}

function Get-WebDocument($window) {
  $condition = [System.Windows.Automation.PropertyCondition]::new($element::ControlTypeProperty, [System.Windows.Automation.ControlType]::Document)
  $document = $window.FindFirst($scope::Descendants, $condition)
  if (!$document) { return }
  $pattern = $null
  if (!$document.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$pattern)) { return }
  $uri = $null
  if ([uri]::TryCreate($pattern.Current.Value, [UriKind]::Absolute, [ref]$uri)) {
    return @{ Root = $document; Uri = $uri }
  }
}

function Initialize-SessionWindow {
  if (!('CikHarmes.SessionWindow' -as [type])) {
    Add-Type -Namespace CikHarmes -Name SessionWindow -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr hwnd);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool IsIconic(System.IntPtr hwnd);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool ShowWindowAsync(System.IntPtr hwnd, int command);
'@
  }
}

function Test-TimelineTarget($window,$document) {
  if (!$document -or $document.Uri.AbsoluteUri -notmatch '^https://lms\.unikom\.ac\.id/my/([?#]|$)') { return $false }
  $hwnd = [IntPtr]$window.Current.NativeWindowHandle
  return $hwnd.ToInt64().ToString() -eq $env:CIKHARMES_WINDOW -and
    [CikHarmes.SessionWindow]::GetForegroundWindow() -eq $hwnd -and
    ($document.Root.GetRuntimeId() -join '.') -eq $env:CIKHARMES_DOCUMENT
}

function Focus-Window($window) {
  $handle = [IntPtr]($window.Current.NativeWindowHandle)
  Initialize-SessionWindow
  if ($handle -eq [IntPtr]::Zero) { return $false }
  if ([CikHarmes.SessionWindow]::IsIconic($handle)) { [void][CikHarmes.SessionWindow]::ShowWindowAsync($handle, 9) }
  if ([CikHarmes.SessionWindow]::GetForegroundWindow() -eq $handle) { return $true }
  if ([CikHarmes.SessionWindow]::SetForegroundWindow($handle)) {
    Start-Sleep -Milliseconds 90
    if ([CikHarmes.SessionWindow]::GetForegroundWindow() -eq $handle) { return $true }
  }
  try { $window.SetFocus() } catch { return $false }
  return [CikHarmes.SessionWindow]::GetForegroundWindow() -eq $handle
}

function Select-SiteTab($windows, [uri]$site) {
  $tabType = [System.Windows.Automation.ControlType]::TabItem
  $tabCondition = [System.Windows.Automation.PropertyCondition]::new($element::ControlTypeProperty, $tabType)
  $selectionPattern = [System.Windows.Automation.SelectionItemPattern]::Pattern
  $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
  $tokens = @($site.Host) + @($site.Host.Split('.') | Where-Object { $_.Length -ge 4 -and $_ -notin @('mail','login','auth','www','account','accounts','cloud','portal','com','test','localhost') })
  $candidates = @()
  foreach ($window in $windows) {
    $process = Get-Process -Id $window.Current.ProcessId -ErrorAction SilentlyContinue
    if ($process.ProcessName -ne 'chrome' -or $window.Current.ClassName -ne 'Chrome_WidgetWin_1') { continue }
    $previous = $null
    $matching = @()
    foreach ($tab in $window.FindAll($scope::Descendants, $tabCondition)) {
      $selection = $null
      if (!$tab.TryGetCurrentPattern($selectionPattern, [ref]$selection)) { continue }
      # Ignore ARIA tabs supplied by a web page.
      $ancestor = $walker.GetParent($tab)
      while ($ancestor -and $ancestor.Current.ControlType -ne [System.Windows.Automation.ControlType]::Document -and !$ancestor.Equals($window)) {
        $ancestor = $walker.GetParent($ancestor)
      }
      if (!$ancestor -or !$ancestor.Equals($window)) { continue }
      if ($selection.Current.IsSelected) { $previous = $selection; continue }
      foreach ($token in $tokens) {
        if ($tab.Current.Name -match ('(?i)(?<![a-z0-9])' + [regex]::Escape($token) + '(?![a-z0-9])')) {
          $matching += $selection
          break
        }
      }
    }
    if ($previous) {
      foreach ($selection in $matching) { $candidates += @{ Window = $window; Tab = $selection; Previous = $previous } }
    }
  }
  if ($candidates.Count -gt 1) { return 'ambiguous' }
  if (!$candidates.Count) { return 'missing' }
  $candidate = $candidates[0]
  $matched = $false
  try {
    if (!$candidate.Previous.Current.IsSelected) { return 'changed' }
    $candidate.Tab.Select()
    for ($attempt = 0; $attempt -lt 8; $attempt++) {
      Start-Sleep -Milliseconds 100
      if (!$candidate.Tab.Current.IsSelected) { return 'changed' }
      $document = Get-WebDocument $candidate.Window
      if ($document -and $document.Uri.GetLeftPart([UriPartial]::Authority) -eq $site.GetLeftPart([UriPartial]::Authority)) {
        if (!(Focus-Window $candidate.Window)) { return 'manual' }
        $verified = Get-WebDocument $candidate.Window
        if (!$candidate.Tab.Current.IsSelected -or !$verified -or $verified.Uri.GetLeftPart([UriPartial]::Authority) -ne $site.GetLeftPart([UriPartial]::Authority)) { return 'changed' }
        $matched = $true
        return 'focused'
      }
    }
    return 'missing'
  } finally { if (!$matched -and $candidate.Tab.Current.IsSelected) { $candidate.Previous.Select() } }
}

try {
  if ($operation -eq 'activity') {
    # One on-demand snapshot. No titles, input values, screenshots or browsing history.
    Add-Type -Namespace CikHarmes -Name Snapshot -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr window, out uint processId);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool IsIconic(System.IntPtr window);
'@
    $handle = [CikHarmes.Snapshot]::GetForegroundWindow()
    [uint32]$frontId = 0
    [void][CikHarmes.Snapshot]::GetWindowThreadProcessId($handle,[ref]$frontId)
    $front = Get-Process -Id $frontId -ErrorAction Stop
    $domain = ''
    if ($front.ProcessName -in @('chrome','msedge','firefox')) {
      try {
        $document = Get-WebDocument ($element::FromHandle($handle))
        if ($document -and $document.Uri.Scheme -in @('http','https')) { $domain = $document.Uri.DnsSafeHost }
      } catch { $domain = '' }
    }
    $others = @(Get-Process | Where-Object {
      $_.SessionId -eq $front.SessionId -and $_.MainWindowHandle -ne 0 -and $_.Id -ne $front.Id -and
      ![CikHarmes.Snapshot]::IsIconic($_.MainWindowHandle) -and $_.ProcessName -notin @('ShellExperienceHost','TextInputHost','SearchHost','StartMenuExperienceHost')
    } | Select-Object -ExpandProperty ProcessName -Unique | Select-Object -First 6)
    [pscustomobject]@{active=$front.ProcessName;host=$domain;others=$others} | ConvertTo-Json -Compress
    return
  }
  if ($operation -eq 'list') {
    $sessionId = (Get-Process -Id $PID).SessionId
    $apps = @(Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.SessionId -eq $sessionId } | ForEach-Object {
      try { [pscustomobject]@{ label = $_.ProcessName; key = ('{0}-{1}' -f $_.Id,$_.StartTime.ToFileTimeUtc()) } } catch { }
    })
    ConvertTo-Json -InputObject $apps -Compress
    return
  }
  if ($operation -eq 'timeline') {
    Initialize-SessionWindow
    $handle = [CikHarmes.SessionWindow]::GetForegroundWindow()
    if ($handle -eq [IntPtr]::Zero -or $handle.ToInt64().ToString() -ne $env:CIKHARMES_WINDOW) { Write-Output 'changed'; return }
    $windows = @($element::FromHandle($handle))
  } else {
    $windows = $element::RootElement.FindAll($scope::Children, [System.Windows.Automation.Condition]::TrueCondition)
  }
  if ($web -and $operation -eq 'select-tab') { Write-Output (Select-SiteTab $windows ([uri]$expected)); return }
  $observations = @()
  $matchesFound = @()
  $matchWindows = @()
  foreach ($window in $windows) {
    $proc = Get-Process -Id $window.Current.ProcessId -ErrorAction SilentlyContinue
    if (!$proc) { continue }
    $root = $window
    $path = ''
    if ($web) {
      if ($proc.ProcessName -ne 'chrome' -or $window.Current.ClassName -ne 'Chrome_WidgetWin_1') { continue }
      $document = Get-WebDocument $window
      if ($operation -eq 'timeline' -and !(Test-TimelineTarget $window $document)) { Write-Output 'changed'; return }
      if (!$document -or $document.Uri.GetLeftPart([UriPartial]::Authority) -ne $expected) { continue }
      $root = $document.Root
      $path = $document.Uri.AbsolutePath
    } elseif ($env:CIKHARMES_SESSION_KIND -eq 'running') {
      if (('{0}-{1}' -f $proc.Id,$proc.StartTime.ToFileTimeUtc()) -ne $expected) { continue }
    } elseif ($proc.Path -ne $expected) { continue }
    $matchesFound += $root
    $matchWindows += $window
    if ($operation -in @('buttons','focus-site')) { continue }
    $state = 'unknown'
    if ($web -and $expected -eq 'https://lms.unikom.ac.id') {
      if ($path -eq '/my/' -and (Has-Indicator $root $element::AutomationIdProperty @('page-my-index'))) {
        # Chrome sometimes omits the offscreen account menu from the accessibility tree.
        # Reading requires a pinned document AND the Moodle timeline block below. This
        # separate state never authenticates an account or authorises any session action.
        if ($operation -eq 'timeline') {
          $protected = [System.Windows.Automation.PropertyCondition]::new($element::IsPasswordProperty, $true)
          if ($root.FindFirst($scope::Descendants,$protected) -or (Has-Indicator $root $element::AutomationIdProperty @('loginbtn'))) { Write-Output 'out'; return }
          $state = 'dashboard'
        } elseif (Has-Indicator $root $element::AutomationIdProperty @('action-menu-toggle-1')) { $state = 'in' }
      }
      elseif ($path -eq '/login/index.php' -and (Has-Indicator $root $element::AutomationIdProperty @('loginbtn','password','username'))) { $state = 'out' }
    } else {
      # Generic indicators are hints. Apps without an adapter require user confirmation.
      if (Has-Indicator $root $element::NameProperty @('Sign out','Log out','Logout','Keluar dari akun')) { $state = 'hint-in' }
      elseif (Has-Indicator $root $element::NameProperty @('Sign in','Log in','Login','Masuk dengan Google')) { $state = 'hint-out' }
    }
    $observations += $state
  }
  if ($web -and $operation -eq 'focus-site') {
    if ($matchWindows.Count -gt 1) { Write-Output 'ambiguous'; return }
    if (!$matchWindows.Count) { Write-Output (Select-SiteTab $windows ([uri]$expected)); return }
    if (!(Focus-Window $matchWindows[0])) { Write-Output 'manual'; return }
    $verified = Get-WebDocument $matchWindows[0]
    if (!$verified -or $verified.Uri.GetLeftPart([UriPartial]::Authority) -ne $expected) { Write-Output 'changed'; return }
    Write-Output 'focused'
    return
  }
  if ($operation -eq 'buttons') {
    if ($matchesFound.Count -ne 1) { return }
    $root = $matchesFound[0]
    $protected = [System.Windows.Automation.PropertyCondition]::new($element::IsPasswordProperty, $true)
    if ($root.FindFirst($scope::Descendants, $protected)) { return }
    $button = [System.Windows.Automation.PropertyCondition]::new($element::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)
    $items = @($root.FindAll($scope::Descendants, $button) | Where-Object {
      $_.Current.IsEnabled -and !$_.Current.IsOffscreen -and $_.Current.Name -match '^[\p{L}0-9 ._()-]{1,60}$'
    } | ForEach-Object { $_.Current.Name } | Select-Object -First 24 -Unique)
    ConvertTo-Json -InputObject $items -Compress
    return
  }
  if ($operation -eq 'timeline' -and $web -and $expected -eq 'https://lms.unikom.ac.id' -and $observations.Count -eq 1 -and $observations[0] -eq 'dashboard') {
    $root = $matchesFound[0]
    $block = $null
    foreach ($label in @('Timeline','Linimasa','Garis waktu')) {
      $byName = [System.Windows.Automation.PropertyCondition]::new($element::NameProperty, $label)
      foreach ($item in $root.FindAll($scope::Descendants, $byName)) {
        if ($item.Current.ClassName -match '\bblock_timeline\b') { $block = $item; break }
      }
      if ($block) { break }
    }
    if (!$block) { Write-Output 'no-block'; return }
    $entries = @()
    $empty = $false
    foreach ($item in $block.FindAll($scope::Descendants, [System.Windows.Automation.Condition]::TrueCondition)) {
      $control = $item.Current
      if ($control.ControlType -eq [System.Windows.Automation.ControlType]::Hyperlink -and $control.ClassName -match '\bevent-name-url\b') {
        $name = [System.Net.WebUtility]::HtmlDecode($control.Name).Trim()
        if ($name) { $entries += $name.Substring(0,[Math]::Min(500,$name.Length)) }
        if ($entries.Count -ge 25) { break }
      } elseif ($control.ControlType -eq [System.Windows.Automation.ControlType]::Text -and $control.Name -match '^(No (activities|events|courses)|Tidak ada (aktivitas|kegiatan|kursus|acara))\b') {
        $empty = $true
      }
    }
    if (!(Test-TimelineTarget $matchWindows[0] (Get-WebDocument $matchWindows[0]))) { Write-Output 'changed'; return }
    if ($entries.Count) { ConvertTo-Json -Depth 3 -Compress -InputObject @{state='events';entries=$entries} }
    elseif ($empty) { Write-Output 'empty' }
    else { Write-Output 'pending' }
    return
  }
  if ($operation -in @('focus','refresh') -and $matchesFound.Count -eq 1) {
    if (!(Focus-Window $matchWindows[0])) { Write-Output 'manual'; return }
    if ($operation -eq 'refresh') {
      $reloadId = [System.Windows.Automation.PropertyCondition]::new($element::AutomationIdProperty, 'view_1003')
      $reload = $matchWindows[0].FindFirst($scope::Descendants, $reloadId)
      $invoke = $null
      if (!$reload -or !$reload.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$invoke)) { Write-Output 'manual'; return }
      $invoke.Invoke()
    }
    Write-Output 'focused'
  }
  elseif ($operation -in @('login','logout','google') -and $matchesFound.Count -eq 1) {
    $names = switch ($operation) {
      'logout' { @('Log out','Sign out','Logout','Keluar dari akun') }
      'google' { @('Masuk dengan Google','Lanjutkan dengan Google','Sign in with Google','Continue with Google','Log in Dosen Menggunakan Email UNIKOM') }
      default { @('Log in','Login','Sign in','Masuk') }
    }
    $controls = @()
    foreach ($name in $names) {
      $byName = [System.Windows.Automation.PropertyCondition]::new($element::NameProperty, $name)
      foreach ($item in $matchesFound[0].FindAll($scope::Descendants, $byName)) {
        if (!$item.Current.IsEnabled -or $item.Current.IsOffscreen) { continue }
        if ($item.Current.ControlType.ProgrammaticName -notin @('ControlType.Button','ControlType.Hyperlink','ControlType.MenuItem')) { continue }
        $invoke = $null
        if ($item.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$invoke)) { $controls += $invoke }
      }
    }
    if ($controls.Count -eq 1) { $controls[0].Invoke(); Write-Output 'invoked' }
    else { Write-Output 'manual' }
  }
  elseif ($observations.Count -eq 1) { Write-Output $observations[0] }
  elseif ($observations.Count -gt 1) { Write-Output 'ambiguous' }
  else { Write-Output 'missing' }
} catch { Write-Output 'unavailable' }
