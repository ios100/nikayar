Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
Name "Nikayar"
OutFile "D:\nikayar\releases\Nikayar-1.0.0-Setup.exe"
InstallDir "D:\nikayar\installed"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
BrandingText "Nikayar · Mehdi Karami · mehdi-karami.ir"
VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "Nikayar"
VIAddVersionKey "CompanyName" "Mehdi Karami"
VIAddVersionKey "FileDescription" "Nikayar bilingual task manager installer"
VIAddVersionKey "FileVersion" "1.0.0"
VIAddVersionKey "LegalCopyright" "© 2026 Mehdi Karami"
!define MUI_ICON "..\src-tauri\icons\icon.ico"
!define MUI_UNICON "..\src-tauri\icons\icon.ico"
!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Nikayar.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Farsi"

Function .onVerifyInstDir
 StrCpy $0 $INSTDIR 3
 ${If} $0 != "D:\"
   Abort
 ${EndIf}
FunctionEnd

Section "Nikayar" SEC_MAIN
 StrCpy $0 $INSTDIR 3
 ${If} $0 != "D:\"
   MessageBox MB_OK "Please choose a directory on drive D. / مسیر نصب را روی درایو D انتخاب کنید."
   Abort
 ${EndIf}
 ; The data directory is deliberately excluded from installation and uninstallation.
 SetOutPath "$INSTDIR"
 File /oname=Nikayar.exe "D:\nikayar\build\target\release\nikayar.exe"
 File "D:\nikayar\source\README.md"
 File "D:\nikayar\source\docs\USER_GUIDE.fa.md"
 File "D:\nikayar\source\LICENSE"
 File "D:\nikayar\source\THIRD_PARTY_NOTICES.md"
 File "D:\nikayar\source\THIRD_PARTY_LICENSES.txt"
 SetOutPath "$INSTDIR\docs"
 File /r /x PHASES.md /x TESTING.md "D:\nikayar\source\docs\*.*"
 SetOutPath "$INSTDIR\runtime"
 File /r "D:\nikayar\tools\webview2\*.*"
 SetOutPath "$INSTDIR"
 WriteUninstaller "$INSTDIR\Uninstall-Nikayar.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Nikayar" "DisplayName" "Nikayar"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Nikayar" "DisplayVersion" "1.0.0"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Nikayar" "Publisher" "Mehdi Karami"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Nikayar" "URLInfoAbout" "https://mehdi-karami.ir"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Nikayar" "InstallLocation" "$INSTDIR"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Nikayar" "DisplayIcon" "$INSTDIR\Nikayar.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Nikayar" "UninstallString" '"$INSTDIR\Uninstall-Nikayar.exe"'
SectionEnd

Section "Uninstall"
 FindWindow $0 "" "نیکایار | Nikayar"
 ${If} $0 != 0
   MessageBox MB_OK "Quit Nikayar from its system-tray menu before uninstalling."
   Abort
 ${EndIf}
 ; Preserve all user-created workspaces, backups, and WebView profiles.
 Delete "$INSTDIR\Nikayar.exe"
 Delete "$INSTDIR\README.md"
 Delete "$INSTDIR\USER_GUIDE.fa.md"
 Delete "$INSTDIR\LICENSE"
 Delete "$INSTDIR\THIRD_PARTY_NOTICES.md"
 Delete "$INSTDIR\THIRD_PARTY_LICENSES.txt"
 RMDir /r "$INSTDIR\docs"
 StrCpy $1 0
 runtime_retry:
   ClearErrors
   RMDir /r "$INSTDIR\runtime"
   IfFileExists "$INSTDIR\runtime\*.*" 0 runtime_removed
   IntOp $1 $1 + 1
   IntCmp $1 40 runtime_locked runtime_wait runtime_locked
 runtime_wait:
   Sleep 500
   Goto runtime_retry
 runtime_locked:
   MessageBox MB_OK "A runtime file is still in use. Close Nikayar and run this uninstaller again. Your data is preserved."
   Abort
 runtime_removed:
 Delete "$INSTDIR\Uninstall-Nikayar.exe"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Nikayar"
 RMDir "$INSTDIR"
SectionEnd
