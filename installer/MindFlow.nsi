; Installs MindFlow for the current user, without administrator rights.
; Build the app in Release first, then: makensis installer/MindFlow.nsi

Unicode true
SetCompressor /SOLID lzma
SetDateSave off

!include "FileFunc.nsh"
!include "LogicLib.nsh"
!include "MUI2.nsh"
!include "WinVer.nsh"

!define APP_EXE "..\src\MindFlow\bin\Release\net472\MindFlow.exe"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\MindFlow"
!define DOTNET_KEY "SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full"
!define DOTNET_472 461808

!getdllversion "${APP_EXE}" VER_
!define VERSION "${VER_1}.${VER_2}.${VER_3}"

Name "MindFlow"
OutFile "..\dist\MindFlow-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\MindFlow"
InstallDirRegKey HKCU "${UNINSTALL_KEY}" "InstallLocation"
RequestExecutionLevel user
ManifestDPIAware true
BrandingText "MindFlow ${VERSION}"

!define MUI_ICON "..\src\MindFlow\Assets\MindFlow.ico"
!define MUI_UNICON "..\src\MindFlow\Assets\MindFlow.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "Wizard.bmp"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\MindFlow.exe"
!define MUI_UNCONFIRMPAGE_TEXT_TOP "$(KeepsMaps)"

!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGEEX "lang" "Vietnamese"

LangString Shortcut ${LANG_ENGLISH} "Mind maps"
LangString Shortcut ${LANG_VIETNAMESE} "Sơ đồ tư duy"
LangString NeedsWindows10 ${LANG_ENGLISH} "MindFlow needs Windows 10 or later."
LangString NeedsWindows10 ${LANG_VIETNAMESE} "MindFlow cần Windows 10 trở lên."
LangString NeedsDotNet ${LANG_ENGLISH} "MindFlow needs .NET Framework 4.7.2, which is part of Windows 10 version 1803 and later. Please run Windows Update, then start this setup again."
LangString NeedsDotNet ${LANG_VIETNAMESE} "MindFlow cần .NET Framework 4.7.2, có sẵn từ Windows 10 phiên bản 1803. Hãy chạy Windows Update rồi mở lại bộ cài này."
LangString IsRunning ${LANG_ENGLISH} "MindFlow is running. Please close it, then click Retry."
LangString IsRunning ${LANG_VIETNAMESE} "MindFlow đang chạy. Hãy đóng ứng dụng rồi bấm Retry (Thử lại)."
LangString KeepsMaps ${LANG_ENGLISH} "MindFlow will be removed. Your mind maps stay in $APPDATA\MindFlow."
LangString KeepsMaps ${LANG_VIETNAMESE} "MindFlow sẽ được gỡ khỏi máy. Các sơ đồ của bạn vẫn được giữ trong $APPDATA\MindFlow."

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=0 "ProductName" "MindFlow"
VIAddVersionKey /LANG=0 "FileDescription" "MindFlow Setup"
VIAddVersionKey /LANG=0 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=0 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=0 "LegalCopyright" "MindFlow"

; Vietnamese also on an English Windows that is set up for Vietnam, as the app does.
!macro PickLanguage
  System::Call 'kernel32::GetUserGeoID(i 16) i .r0'
  ${If} $0 = 251
    StrCpy $LANGUAGE ${LANG_VIETNAMESE}
  ${EndIf}
!macroend

; The app holds this event as long as it runs (see SingleInstance.cs).
!macro WaitUntilClosed
  ${Do}
    System::Call 'kernel32::OpenEvent(i 0x00100000, i 0, t "Local\MindFlow.Activate") p .r0'
    ${If} $0 P= 0
      ${ExitDo}
    ${EndIf}
    System::Call 'kernel32::CloseHandle(p r0)'
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(IsRunning)" /SD IDCANCEL IDRETRY +3
    SetErrorLevel 2
    Quit
  ${Loop}
!macroend

Function .onInit
  !insertmacro PickLanguage
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "$(NeedsWindows10)" /SD IDOK
    Quit
  ${EndIf}
  ReadRegDWORD $0 HKLM "${DOTNET_KEY}" "Release"
  ${If} $0 < ${DOTNET_472}
    MessageBox MB_OK|MB_ICONSTOP "$(NeedsDotNet)" /SD IDOK
    Quit
  ${EndIf}
FunctionEnd

Function un.onInit
  !insertmacro PickLanguage
FunctionEnd

Section "MindFlow"
  !insertmacro WaitUntilClosed
  SetOutPath "$INSTDIR"
  File "${APP_EXE}"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\MindFlow.lnk" "$INSTDIR\MindFlow.exe" "" "" "" "" "" "$(Shortcut)"
  CreateShortcut "$DESKTOP\MindFlow.lnk" "$INSTDIR\MindFlow.exe" "" "" "" "" "" "$(Shortcut)"

  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "MindFlow"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\MindFlow.exe"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "MindFlow"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "EstimatedSize" $0
SectionEnd

Section "Uninstall"
  !insertmacro WaitUntilClosed
  Delete "$SMPROGRAMS\MindFlow.lnk"
  Delete "$DESKTOP\MindFlow.lnk"
  Delete "$INSTDIR\MindFlow.exe"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
SectionEnd
