$ErrorActionPreference = 'Stop'
$shell = New-Object -ComObject WScript.Shell
$folders = @(
    [Environment]::GetFolderPath('Desktop'),
    [Environment]::GetFolderPath('CommonDesktopDirectory'),
    [Environment]::GetFolderPath('Programs'),
    [Environment]::GetFolderPath('CommonPrograms'),
    (Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar')
) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique

foreach ($folder in $folders) {
    foreach ($file in (Get-ChildItem -LiteralPath $folder -Filter '*.lnk' -Recurse -ErrorAction SilentlyContinue)) {
        try {
            $shortcut = $shell.CreateShortcut($file.FullName)
            if ($shortcut.TargetPath -ieq $env:LAUNCHED_EXE_PATH) {
                $location = $env:LAUNCHED_ICON_PATH + ',0'
                if ($shortcut.IconLocation -ne $location) {
                    $shortcut.IconLocation = $location
                    $shortcut.Save()
                }
            }
        } catch {
            # A shared shortcut may require elevation; never prompt or change permissions.
            Write-Warning "Could not refresh a Launched shortcut icon."
        }
    }
}
