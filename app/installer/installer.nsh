; The part that thinks and talks runs as node.exe and speech.exe out of our own folder: both end before files are replaced or removed.
!macro stopKaiwa
  System::Call 'Kernel32::SetEnvironmentVariable(t, t)i ("KAIWA_DIR", "$INSTDIR\").r0'
  nsExec::Exec `powershell.exe -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $$p = $$_.ExecutablePath; $$p -and ($$env:KAIWA_DIR, ($$env:LOCALAPPDATA + '\Kaiwa\') | Where-Object { $$p.StartsWith($$_, 'CurrentCultureIgnoreCase') }) -and $$_.Name -ne 'Uninstall Kaiwa.exe' -and $$_.ProcessId -ne $$PID } | ForEach-Object { Stop-Process -Id $$_.ProcessId -Force -ErrorAction SilentlyContinue }"`
  Pop $0
  Sleep 400
!macroend
!macro customCheckAppRunning
  !insertmacro stopKaiwa
!macroend
; What a person has (memories, settings, downloads) stays unless they say otherwise. rd does not follow links out of the folder.
!macro customUnInstall
  SetShellVarContext current ; the memories are this person's, also when the program is there for everyone
  ${ifNot} ${isUpdated}
    Delete "$SMSTARTUP\Kaiwa phone *.vbs"
    ${if} ${FileExists} "$LOCALAPPDATA\Kaiwa\data\*.*"
      MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also delete the memories, settings and downloaded voices? This cannot be undone.$\n$\n思い出、設定、ダウンロードした声も消しますか？元に戻せません。" /SD IDNO IDNO kaiwaKeep
      nsExec::Exec `cmd.exe /c rd /s /q "$LOCALAPPDATA\Kaiwa"`
      Pop $0
      kaiwaKeep:
    ${endIf}
  ${endIf}
  ${if} $installMode == "all"
    SetShellVarContext all
  ${endIf}
!macroend
