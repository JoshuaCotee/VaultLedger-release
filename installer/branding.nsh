!macro NSIS_HOOK_PREINSTALL
  StrCpy $NoShortcutMode 1
!macroend

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayName" "VaultLedger"
  ReadRegStr $0 SHCTX "${WINDOWSUNINSTKEY}\VaultLedger Public" "MainBinaryName"
  ${If} $0 == "vaultledger-public.exe"
    ReadRegStr $1 SHCTX "${WINDOWSUNINSTKEY}\VaultLedger Public" "InstallLocation"
    StrCpy $2 $1 1
    ${If} $2 == '$\"'
      StrCpy $1 $1 -1 1
    ${EndIf}
    !insertmacro IsShortcutTarget "$SMPROGRAMS\VaultLedger Public.lnk" "$1\vaultledger-public.exe"
    Pop $0
    ${If} $0 = 1
      Delete "$SMPROGRAMS\VaultLedger Public.lnk"
    ${EndIf}
    !insertmacro IsShortcutTarget "$DESKTOP\VaultLedger Public.lnk" "$1\vaultledger-public.exe"
    Pop $0
    ${If} $0 = 1
      Delete "$DESKTOP\VaultLedger Public.lnk"
    ${EndIf}
    DeleteRegKey SHCTX "${WINDOWSUNINSTKEY}\VaultLedger Public"
  ${EndIf}
  CreateDirectory "$SMPROGRAMS\VaultLedger"
  CreateShortcut "$SMPROGRAMS\VaultLedger\VaultLedger.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  !insertmacro SetLnkAppUserModelId "$SMPROGRAMS\VaultLedger\VaultLedger.lnk"
  ${IfNot} ${FileExists} "$DESKTOP\VaultLedger.lnk"
    CreateShortcut "$DESKTOP\VaultLedger.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "$DESKTOP\VaultLedger.lnk"
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro IsShortcutTarget "$SMPROGRAMS\VaultLedger\VaultLedger.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  Pop $0
  ${If} $0 = 1
    Delete "$SMPROGRAMS\VaultLedger\VaultLedger.lnk"
    RMDir "$SMPROGRAMS\VaultLedger"
  ${EndIf}
  !insertmacro IsShortcutTarget "$DESKTOP\VaultLedger.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  Pop $0
  ${If} $0 = 1
    Delete "$DESKTOP\VaultLedger.lnk"
  ${EndIf}
!macroend
