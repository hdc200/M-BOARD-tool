Unicode true
!include "MUI2.nsh"
Name "엠보드 업무도구"
OutFile "dist\MboardTool_V1-4_Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\MboardTool"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define MUI_ICON "build\icon.ico"
!define MUI_UNICON "build\icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\MboardTool.exe"
!define MUI_FINISHPAGE_RUN_TEXT "엠보드 업무도구 실행"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"
VIProductVersion "1.4.0.0"
VIAddVersionKey /LANG=${LANG_KOREAN} "ProductName" "엠보드 업무도구"
VIAddVersionKey /LANG=${LANG_KOREAN} "FileDescription" "엠보드 업무도구 설치"
VIAddVersionKey /LANG=${LANG_KOREAN} "FileVersion" "V.1-4"
VIAddVersionKey /LANG=${LANG_KOREAN} "ProductVersion" "V.1-4"

Section "Install"
  nsExec::Exec 'taskkill /IM MboardTool.exe /F'
  Sleep 500
  RMDir /r "$INSTDIR"
  SetOutPath "$INSTDIR"
  File /r "dist\win-unpacked\*.*"
  File "build\icon.ico"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\엠보드 업무도구.lnk" "$INSTDIR\MboardTool.exe" "" "$INSTDIR\icon.ico" 0
  CreateShortCut "$SMPROGRAMS\엠보드 업무도구.lnk" "$INSTDIR\MboardTool.exe" "" "$INSTDIR\icon.ico" 0
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MboardTool" "DisplayName" "엠보드 업무도구"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MboardTool" "DisplayVersion" "V.1-4"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MboardTool" "Publisher" "엠보드"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MboardTool" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MboardTool" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MboardTool" "NoModify" 1
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM MboardTool.exe /F'
  Delete "$DESKTOP\엠보드 업무도구.lnk"
  Delete "$SMPROGRAMS\엠보드 업무도구.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MboardTool"
SectionEnd
