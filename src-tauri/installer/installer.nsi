Unicode true
ManifestDPIAware true
; Add in `dpiAwareness` `PerMonitorV2` to manifest for Windows 10 1607+ (note this should not affect lower versions since they should be able to ignore this and pick up `dpiAware` `true` set by `ManifestDPIAware true`)
; Currently undocumented on NSIS's website but is in the Docs folder of source tree, see
; https://github.com/kichik/nsis/blob/5fc0b87b819a9eec006df4967d08e522ddd651c9/Docs/src/attributes.but#L286-L300
; https://github.com/tauri-apps/tauri/pull/10106
ManifestDPIAwareness PerMonitorV2

!if "{{compression}}" == "none"
  SetCompress off
!else
  ; Set the compression algorithm. We default to LZMA.
  SetCompressor /SOLID "{{compression}}"
!endif

!include MUI2.nsh
!include FileFunc.nsh
!include x64.nsh
!include WordFunc.nsh
!include "utils.nsh"

!include "FileAssociation.nsh"
!include "Win\COM.nsh"
!include "Win\Propkey.nsh"
!include "StrFunc.nsh"
${StrCase}
${StrLoc}

{{#if installer_hooks}}
!include "{{installer_hooks}}"
{{/if}}

!define WEBVIEW2APPGUID "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"

!define MANUFACTURER "{{manufacturer}}"
!define PRODUCTNAME "{{product_name}}"
!define VERSION "{{version}}"
!define VERSIONWITHBUILD "{{version_with_build}}"
!define HOMEPAGE "{{homepage}}"
!define INSTALLMODE "{{install_mode}}"
!define LICENSE "{{license}}"
!define INSTALLERICON "{{installer_icon}}"
!define SIDEBARIMAGE "{{sidebar_image}}"
!define HEADERIMAGE "{{header_image}}"
!define MAINBINARYNAME "{{main_binary_name}}"
!define MAINBINARYSRCPATH "{{main_binary_path}}"
!define BUNDLEID "{{bundle_id}}"
!define COPYRIGHT "{{copyright}}"
!define OUTFILE "{{out_file}}"
!define ARCH "{{arch}}"
!define ADDITIONALPLUGINSPATH "{{additional_plugins_path}}"
!define ALLOWDOWNGRADES "{{allow_downgrades}}"
!define DISPLAYLANGUAGESELECTOR "{{display_language_selector}}"
!define INSTALLWEBVIEW2MODE "{{install_webview2_mode}}"
!define WEBVIEW2INSTALLERARGS "{{webview2_installer_args}}"
!define WEBVIEW2BOOTSTRAPPERPATH "{{webview2_bootstrapper_path}}"
!define WEBVIEW2INSTALLERPATH "{{webview2_installer_path}}"
!define MINIMUMWEBVIEW2VERSION "{{minimum_webview2_version}}"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}"
!define MANUKEY "Software\${MANUFACTURER}"
!define MANUPRODUCTKEY "${MANUKEY}\${PRODUCTNAME}"
!define UNINSTALLERSIGNCOMMAND "{{uninstaller_sign_cmd}}"
!define ESTIMATEDSIZE "{{estimated_size}}"
!define STARTMENUFOLDER "{{start_menu_folder}}"

; The window, its drawn controls and the logo. installer-hooks.nsh says where
; this folder is: the bundler renders this file into its own output folder.
!include /CHARSET=UTF8 "${INSTALLERDIR}\ui.nsh"

Var PassiveMode
Var UpdateMode
Var NoShortcutMode
Var WixMode
Var OldMainBinaryName

Name "${PRODUCTNAME}"
Caption "$(uiInstallCaption)"
UninstallCaption "$(uiUninstallCaption)"
BrandingText " "
; The classic wizard's own buttons, which ui.nsh keeps out of sight
MiscButtonText "<" ">" "$(uiCancel)" "$(uiClose)"
FileErrorText "$(uiFileError)" "$(uiFileError)"
OutFile "${OUTFILE}"

; We don't actually use this value as default install path,
; it's just for nsis to append the product name folder in the directory selector
; https://nsis.sourceforge.io/Reference/InstallDir
!define PLACEHOLDER_INSTALL_DIR "placeholder\${PRODUCTNAME}"
InstallDir "${PLACEHOLDER_INSTALL_DIR}"

VIProductVersion "${VERSIONWITHBUILD}"
VIAddVersionKey "ProductName" "${PRODUCTNAME}"
VIAddVersionKey "FileDescription" "${PRODUCTNAME}"
VIAddVersionKey "LegalCopyright" "${COPYRIGHT}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

# additional plugins
!addplugindir "${ADDITIONALPLUGINSPATH}"

; Uninstaller signing command
!if "${UNINSTALLERSIGNCOMMAND}" != ""
  !uninstfinalize '${UNINSTALLERSIGNCOMMAND}'
!endif

; Handle install mode, `perUser`, `perMachine` or `both`
!if "${INSTALLMODE}" == "perMachine"
  RequestExecutionLevel admin
!endif

!if "${INSTALLMODE}" == "currentUser"
  RequestExecutionLevel user
!endif

!if "${INSTALLMODE}" == "both"
  !define MULTIUSER_MUI
  !define MULTIUSER_INSTALLMODE_INSTDIR "${PRODUCTNAME}"
  !define MULTIUSER_INSTALLMODE_COMMANDLINE
  !if "${ARCH}" == "x64"
    !define MULTIUSER_USE_PROGRAMFILES64
  !else if "${ARCH}" == "arm64"
    !define MULTIUSER_USE_PROGRAMFILES64
  !endif
  !define MULTIUSER_INSTALLMODE_DEFAULT_REGISTRY_KEY "${UNINSTKEY}"
  !define MULTIUSER_INSTALLMODE_DEFAULT_REGISTRY_VALUENAME "CurrentUser"
  !define MULTIUSER_INSTALLMODEPAGE_SHOWUSERNAME
  !define MULTIUSER_INSTALLMODE_FUNCTION RestorePreviousInstallLocation
  !define MULTIUSER_EXECUTIONLEVEL Highest
  !include MultiUser.nsh
!endif

; Installer icon
!if "${INSTALLERICON}" != ""
  !define MUI_ICON "${INSTALLERICON}"
  !define MUI_UNICON "${INSTALLERICON}"
!endif

; The outer window and the colours are taken over by ui.nsh
!define MUI_BGCOLOR ${UI_BLACK}
!define MUI_TEXTCOLOR ${UI_INK}
!define MUI_CUSTOMFUNCTION_GUIINIT UiInit
!define MUI_CUSTOMFUNCTION_UNGUIINIT un.UiInit
!define MUI_CUSTOMFUNCTION_ABORT WindowClosed
!define MUI_CUSTOMFUNCTION_UNABORT un.WindowClosed

; Define registry key to store installer language
!define MUI_LANGDLL_REGISTRY_ROOT "HKCU"
!define MUI_LANGDLL_REGISTRY_KEY "${MANUPRODUCTKEY}"
!define MUI_LANGDLL_REGISTRY_VALUENAME "Installer Language"

; ---------------------------------------------------------------------------
; Installer pages, must be ordered as they appear
; ---------------------------------------------------------------------------
Var Installed          ; 1 when Harbor is already on this computer
Var InstalledCompare   ; our version against it: 0 same, 1 newer, -1 older
Var InstalledWixKey    ; registry key of an install made by the .msi
Var RemoveFirst        ; option: uninstall the old copy before installing
Var DesktopShortcut    ; option: shortcut on the desktop
Var Asking             ; 1 while the page asks to close a running Harbor
Var Finished           ; 1 on the last page: closing the window is not a cancel
Var Proceed            ; 1 once a page is done with its questions
Var FolderRefused      ; 1 while the page says what is wrong with the folder

Var InstallButton
Var OptionsButton
Var OptionsCard
Var FolderLabel
Var FolderField
Var FolderEdit
Var FolderButton
Var DesktopSwitch
Var RemoveSwitch
Var TermsLabel
Var TermsLink

; Text under the title of the progress page, from inside a section.
!macro UI_STATUS TEXT
  ${If} $UiSub <> 0
    !insertmacro UI_SETTEXT $UiSub "${TEXT}"
  ${EndIf}
!macroend

; Is Harbor open? Leaves 1 or 0 in OUT.
!macro IS_APP_RUNNING OUT
  !if "${INSTALLMODE}" == "currentUser"
    nsis_tauri_utils::FindProcessCurrentUser "${MAINBINARYNAME}.exe"
  !else
    nsis_tauri_utils::FindProcess "${MAINBINARYNAME}.exe"
  !endif
  Pop ${OUT}
  ${If} ${OUT} = 0
    StrCpy ${OUT} 1
  ${Else}
    StrCpy ${OUT} 0
  ${EndIf}
!macroend

!macro CLOSE_APP
  !if "${INSTALLMODE}" == "currentUser"
    nsis_tauri_utils::KillProcessCurrentUser "${MAINBINARYNAME}.exe"
  !else
    nsis_tauri_utils::KillProcess "${MAINBINARYNAME}.exe"
  !endif
  Pop $0
  Sleep 500
!macroend

; Leave a page from inside one of its callbacks: the window does it once the
; callback is over.
!macro UI_GO_NEXT
  StrCpy $Proceed 1
  System::Call 'user32::PostMessageW(p $HWNDPARENT, i ${UI_NEXT_PAGE}, p 1, p 0)'
!macroend

; First thing in the leave function of a page. Enter also reaches the hidden
; Next button of the window, which knows nothing of what the page asks: it then
; stands for the button that has the keyboard, or else for the main one.
!macro UI_ONLY_WHEN_ASKED
  ${If} $Proceed <> 1
    System::Call 'user32::GetFocus() p .r0'
    System::Call 'user32::SendMessageW(p r0, i ${WM_GETDLGCODE}, p 0, p 0) i .r1'
    IntOp $1 $1 & 0x2030 ; DLGC_BUTTON|DLGC_DEFPUSHBUTTON|DLGC_UNDEFPUSHBUTTON
    ${IfThen} $1 = 0 ${|} StrCpy $0 $InstallButton ${|}
    System::Call 'user32::PostMessageW(p r0, i ${BM_CLICK}, p 0, p 0)'
    Abort
  ${EndIf}
  StrCpy $Proceed 0
!macroend

; 1. Install mode (if it is set to `both`)
!if "${INSTALLMODE}" == "both"
  !define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
  !insertmacro MULTIUSER_PAGE_INSTALLMODE
!endif

; 2. The one page before installing: install button, options, terms
Page custom PageHome PageLeaveHome " "

; Looks for an existing installation: fills $Installed, $InstalledCompare and,
; for one made by the .msi, $WixMode and $InstalledWixKey.
Function FindInstalled
  ; Uninstall previous WiX installation if exists.
  ;
  ; A WiX installer stores the installation info in registry
  ; using a UUID and so we have to loop through all keys under
  ; `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall`
  ; and check if `DisplayName` and `Publisher` keys match ${PRODUCTNAME} and ${MANUFACTURER}
  ;
  ; This has a potential issue that there maybe another installation that matches
  ; our ${PRODUCTNAME} and ${MANUFACTURER} but wasn't installed by our WiX installer,
  ; however, this should be fine since the user will have to confirm the uninstallation
  ; and they can chose to abort it if doesn't make sense.
  StrCpy $Installed 0
  StrCpy $0 0
  wix_loop:
    EnumRegKey $1 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall" $0
    StrCmp $1 "" wix_loop_done ; Exit loop if there is no more keys to loop on
    IntOp $0 $0 + 1
    ReadRegStr $R0 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1" "DisplayName"
    ReadRegStr $R1 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1" "Publisher"
    StrCmp "$R0$R1" "${PRODUCTNAME}${MANUFACTURER}" 0 wix_loop
    ReadRegStr $R0 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1" "UninstallString"
    ${StrCase} $R1 $R0 "L"
    ${StrLoc} $R0 $R1 "msiexec" ">"
    StrCmp $R0 0 0 wix_loop_done
    StrCpy $WixMode 1
    StrCpy $InstalledWixKey "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1"
    Goto compare_version
  wix_loop_done:

  ReadRegStr $R0 SHCTX "${UNINSTKEY}" ""
  ReadRegStr $R1 SHCTX "${UNINSTKEY}" "UninstallString"
  ${IfThen} "$R0$R1" == "" ${|} Return ${|}

  compare_version:
  ${If} $WixMode = 1
    ReadRegStr $R0 HKLM "$InstalledWixKey" "DisplayVersion"
  ${Else}
    ReadRegStr $R0 SHCTX "${UNINSTKEY}" "DisplayVersion"
  ${EndIf}
  nsis_tauri_utils::SemverCompare "${VERSION}" $R0
  Pop $InstalledCompare
  StrCpy $Installed 1
FunctionEnd

; Uninstalls the existing copy first when that was chosen, or is needed.
Function RemoveInstalled
  ${IfThen} $Installed <> 1 ${|} Return ${|}

  ; If migrating from Wix, always uninstall
  ${If} $WixMode <> 1
    ; In update mode, always proceeds without uninstalling
    ${IfThen} $UpdateMode = 1 ${|} Return ${|}

    ; Passive mode replaces a copy of the same version and installs over any
    ; other one; with the window open it is the user's choice.
    ${If} $PassiveMode = 1
    ${AndIf} $InstalledCompare = 0
      StrCpy $RemoveFirst 1
    ${EndIf}
    ${IfThen} $RemoveFirst <> 1 ${|} Return ${|}
  ${EndIf}

  HideWindow
  ${If} $PassiveMode <> 1
    ; for when the removal is cancelled and the page comes back
    Call HomeText
    Call HomeVisible
  ${EndIf}
  ClearErrors

  ${If} $WixMode = 1
    ReadRegStr $R1 HKLM "$InstalledWixKey" "UninstallString"
    ExecWait '$R1' $0
  ${Else}
    ReadRegStr $4 SHCTX "${MANUPRODUCTKEY}" ""
    ReadRegStr $R1 SHCTX "${UNINSTKEY}" "UninstallString"
    ${IfThen} $UpdateMode = 1 ${|} StrCpy $R1 "$R1 /UPDATE" ${|} ; append /UPDATE
    ${IfThen} $PassiveMode = 1 ${|} StrCpy $R1 "$R1 /P" ${|} ; append /P
    StrCpy $R1 "$R1 _?=$4" ; append uninstall directory
    ExecWait '$R1' $0
  ${EndIf}

  BringToFront

  ${IfThen} ${Errors} ${|} StrCpy $0 2 ${|} ; ExecWait failed, set fake exit code

  ${If} $0 <> 0
  ${OrIf} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
    ; User cancelled wix uninstaller? return to the page
    ${If} $WixMode = 1
    ${AndIf} $0 = 1602
      Abort
    ${EndIf}

    ; User cancelled NSIS uninstaller? return to the page
    ${If} $0 = 1
      Abort
    ${EndIf}

    ; Other erros? show generic error message and return to the page
    MessageBox MB_ICONEXCLAMATION "$(unableToUninstall)"
    Abort
  ${EndIf}
FunctionEnd

Function PageHome
  Call FindInstalled
  ${If} $PassiveMode = 1
    Call RemoveInstalled
    Return
  ${EndIf}

  ; Without this, installing an older version has to remove the newer one first
  !if "${ALLOWDOWNGRADES}" == "false"
    ${If} $Installed = 1
    ${AndIf} $InstalledCompare = -1
      StrCpy $RemoveFirst 1
    ${EndIf}
  !endif

  Call UiHideNative
  !insertmacro UI_PAGE
  !insertmacro UI_LABEL $UiTitle ${SS_CENTER} "" ${UI_INK} ${UI_BLACK}
  !insertmacro UI_LABEL $UiSub ${SS_CENTER} "" ${UI_MUTED} ${UI_BLACK}

  !insertmacro UI_BUTTON "" $InstallButton "primary" "" ${WS_TABSTOP} HomeInstall
  !insertmacro UI_BUTTON "" $OptionsButton "options" "" ${WS_TABSTOP} HomeOptions

  ; Controls made first are in front of later ones: the card comes last.
  nsDialogs::CreateControl EDIT ${UI_CHILD}|${WS_TABSTOP}|${ES_AUTOHSCROLL} 0 0 0 0 0 "$INSTDIR"
  Pop $FolderEdit
  SetCtlColors $FolderEdit ${UI_INK} ${UI_FIELD}
  ${NSD_OnChange} $FolderEdit HomeFolderEdited
  !insertmacro UI_BUTTON "" $FolderButton "small" "$(uiChange)" ${WS_TABSTOP} HomeChooseFolder
  !insertmacro UI_BUTTON "" $DesktopSwitch "switch" "$(createDesktop)" ${WS_TABSTOP}|${BS_AUTOCHECKBOX} HomeDesktop
  !insertmacro UI_BUTTON "" $RemoveSwitch "switch" "$(uninstallBeforeInstalling)" ${WS_TABSTOP}|${BS_AUTOCHECKBOX} HomeRemove
  !insertmacro UI_LABEL $FolderLabel ${SS_RIGHT} "$(uiFolder)" ${UI_MUTED} ${UI_CARD}
  !insertmacro UI_BUTTON "" $FolderField "field" "" ${WS_DISABLED} ""
  !insertmacro UI_BUTTON "" $OptionsCard "card" "" ${WS_DISABLED} ""
  SendMessage $DesktopSwitch ${BM_SETCHECK} $DesktopShortcut 0
  SendMessage $RemoveSwitch ${BM_SETCHECK} $RemoveFirst 0
  !if "${ALLOWDOWNGRADES}" == "false"
    ${If} $InstalledCompare = -1
      EnableWindow $RemoveSwitch 0
    ${EndIf}
  !endif

  !insertmacro UI_LABEL $TermsLabel ${SS_CENTER} "$(uiTermsLead)" 6E6E76 ${UI_BLACK}
  nsDialogs::CreateControl LINK ${UI_CHILD}|${WS_TABSTOP}|${BS_OWNERDRAW} 0 0 0 0 0 "$(uiTerms)"
  Pop $TermsLink
  SetCtlColors $TermsLink ${UI_MUTED} ${UI_BLACK}
  ${NSD_OnClick} $TermsLink HomeTerms

  Call HomeText
  Call UiCheckDpi
  Pop $0
  Call HomeHeight
  StrCpy $UiClientH $0
  Call HomeLayout
  Call HomeVisible
  ${NSD_CreateTimer} HomeTick 250
  ${NSD_SetFocus} $InstallButton
  nsDialogs::Show
  ${NSD_KillTimer} HomeTick
  StrCpy $UiPage 0
  StrCpy $UiTitle 0
  StrCpy $UiSub 0
FunctionEnd

; What the page says right now.
Function HomeText
  ${If} $Asking = 1
    !insertmacro UI_SETTEXT $UiTitle "$(uiRunningTitle)"
    !insertmacro UI_SETTEXT $UiSub "$(uiRunningLine)"
    !insertmacro UI_SETTEXT $InstallButton "$(uiCloseAndContinue)"
    !insertmacro UI_SETTEXT $OptionsButton "$(uiBack)"
    nsDialogs::SetUserData $OptionsButton "quiet"
  ${Else}
    ${If} $Installed = 1
      !insertmacro UI_SETTEXT $UiTitle "$(uiUpdateTitle)"
      !insertmacro UI_SETTEXT $UiSub "$(uiUpdateLine)"
      !insertmacro UI_SETTEXT $InstallButton "$(uiUpdate)"
    ${Else}
      !insertmacro UI_SETTEXT $UiTitle "$(uiInstallTitle)"
      !insertmacro UI_SETTEXT $UiSub "$(uiInstallLine)"
      !insertmacro UI_SETTEXT $InstallButton "$(uiInstall)"
    ${EndIf}
    !insertmacro UI_SETTEXT $OptionsButton "$(uiOptions)"
    nsDialogs::SetUserData $OptionsButton "options"
  ${EndIf}
  SetCtlColors $UiSub ${UI_MUTED} ${UI_BLACK}
  System::Call 'user32::InvalidateRect(p $UiPage, p 0, i 1)'
FunctionEnd

; Height of the options card -> $1, of the window for the present state -> $0.
Function HomeHeight
  StrCpy $1 134
  ${If} $Installed = 1
    IntOp $1 $1 + 42
  ${EndIf}
  StrCpy $0 392
  ${If} $UiExpanded = 1
    IntOp $0 $0 + $1
    IntOp $0 $0 + 8
  ${EndIf}
FunctionEnd

Function HomeLayout
  System::Store S
  Call UiSizeWindow
  Call UiPlaceTitle
  !insertmacro UI_SETFONT $FolderLabel $UiFontSmall
  !insertmacro UI_SETFONT $FolderEdit $UiFontBody
  !insertmacro UI_SETFONT $TermsLabel $UiFontSmall
  !insertmacro UI_SETFONT $TermsLink $UiFontSmall
  !insertmacro UI_PLACE $InstallButton 137 76 286 54
  !insertmacro UI_PLACE $OptionsButton 215 134 130 34

  Call HomeHeight
  StrCpy $9 $1
  !insertmacro UI_PLACE $OptionsCard 40 176 480 $9
  !insertmacro UI_PLACE $FolderLabel 60 188 440 18
  !insertmacro UI_PLACE $FolderField 142 210 360 38
  !insertmacro UI_PLACE $FolderEdit 154 219 336 20
  !insertmacro UI_PLACE $FolderButton 55 207 84 44
  !insertmacro UI_PLACE $DesktopSwitch 55 262 450 38
  !insertmacro UI_PLACE $RemoveSwitch 55 304 450 38
  Call HomeFooter
  System::Store L
FunctionEnd

; The terms sit at the bottom: "by installing you accept the [terms]", centred
; as one sentence that reads from the right.
Function HomeFooter
  System::Store S
  Push "$(uiTermsLead)"
  Push $UiFontSmall
  Call UiTextWidth
  Pop $1
  Push "$(uiTerms)"
  Push $UiFontSmall
  Call UiTextWidth
  Pop $2
  !insertmacro UI_PX $3 4
  IntOp $1 $1 + $3
  IntOp $2 $2 + $3
  !insertmacro UI_PX $4 ${UI_W}
  IntOp $4 $4 - $1
  IntOp $4 $4 - $2
  IntOp $4 $4 / 2      ; left edge of the link
  IntOp $5 $4 + $2     ; left edge of the text
  IntOp $6 $UiClientH - ${UI_TOP}
  IntOp $6 $6 - 36
  !insertmacro UI_PX $6 $6
  !insertmacro UI_PX $7 18
  System::Call 'user32::SetWindowPos(p $TermsLink, p 0, i r4, i r6, i r2, i r7, i 0x14)'
  System::Call 'user32::SetWindowPos(p $TermsLabel, p 0, i r5, i r6, i r1, i r7, i 0x14)'
  System::Store L
FunctionEnd

Function HomeVisible
  Push $0
  StrCpy $0 ${SW_HIDE}
  ${IfThen} $UiExpanded = 1 ${|} StrCpy $0 ${SW_SHOWNA} ${|}
  ShowWindow $FolderLabel $0
  ShowWindow $FolderEdit $0
  ShowWindow $FolderButton $0
  ShowWindow $FolderField $0
  ShowWindow $DesktopSwitch $0
  ShowWindow $OptionsCard $0
  ${IfThen} $Installed <> 1 ${|} StrCpy $0 ${SW_HIDE} ${|}
  ShowWindow $RemoveSwitch $0
  StrCpy $0 ${SW_SHOWNA}
  !if "${LICENSE}" == ""
    StrCpy $0 ${SW_HIDE}
  !endif
  ${IfThen} $Asking = 1 ${|} StrCpy $0 ${SW_HIDE} ${|}
  ShowWindow $TermsLabel $0
  ShowWindow $TermsLink $0
  Pop $0
FunctionEnd

; Moved to a screen with another DPI?
Function HomeTick
  Push $0
  Call UiCheckDpi
  Pop $0
  ${If} $0 = 1
    Call HomeLayout
  ${EndIf}
  Pop $0
FunctionEnd

; Slide the window open or shut.
Function HomeResize
  System::Store S
  StrCpy $2 $UiClientH
  Call HomeHeight
  StrCpy $3 $0          ; where to
  IntOp $4 $3 - $2      ; how far
  ${If} $UiExpanded <> 1
    Call HomeVisible
  ${EndIf}
  StrCpy $5 7
  ${Do}
    ; what is left shrinks with the square of the steps left
    IntOp $6 $5 * $5
    IntOp $6 $6 * $4
    IntOp $6 $6 / 64
    IntOp $UiClientH $3 - $6
    Call UiSizeWindow
    Call HomeFooter
    ${If} $5 = 7
    ${AndIf} $UiExpanded = 1
      Call HomeVisible
    ${EndIf}
    System::Call 'user32::RedrawWindow(p $HWNDPARENT, p 0, p 0, i 0x180)'
    ${If} $5 = 0
      ${ExitDo}
    ${EndIf}
    IntOp $5 $5 - 1
    Sleep 12
  ${Loop}
  System::Store L
FunctionEnd

Function HomeOptions
  Pop $0
  ${If} $Asking = 1 ; the button says "back"
    StrCpy $Asking 0
    Call HomeText
    Call HomeVisible
    Return
  ${EndIf}
  ${If} $UiExpanded = 1
    StrCpy $UiExpanded 0
  ${Else}
    StrCpy $UiExpanded 1
  ${EndIf}
  System::Call 'user32::InvalidateRect(p $OptionsButton, p 0, i 0)'
  Call HomeResize
FunctionEnd

Function HomeDesktop
  Pop $0
  SendMessage $DesktopSwitch ${BM_GETCHECK} 0 0 $DesktopShortcut
FunctionEnd

Function HomeRemove
  Pop $0
  SendMessage $RemoveSwitch ${BM_GETCHECK} 0 0 $RemoveFirst
FunctionEnd

Function HomeFolderEdited
  Pop $0
  ${If} $FolderRefused = 1
    StrCpy $FolderRefused 0
    Call HomeText
  ${EndIf}
FunctionEnd

; Windows' own folder window. The product's folder is added to what is picked,
; so that the uninstaller never owns a folder with other things in it.
Function HomeChooseFolder
  System::Store S
  Pop $0
  ${NSD_GetText} $FolderEdit $1
  StrCpy $2 "" ; result
  System::Call 'ole32::CoCreateInstance(g "{DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7}", p 0, i 1, g "{D57C7288-D4AD-4768-BE02-9D969532D960}", *p .r3) i .r0'
  ${If} $0 = 0
    System::Call '$3->10(*i .r4)'           ; GetOptions
    IntOp $4 $4 | 0x60                      ; FOS_PICKFOLDERS|FOS_FORCEFILESYSTEM
    System::Call '$3->9(i r4)'              ; SetOptions
    System::Call '$3->17(w "$(uiFolder)")'  ; SetTitle
    ${GetParent} $1 $5
    ${If} ${FileExists} "$5\*.*"
      System::Call 'shell32::SHCreateItemFromParsingName(w r5, p 0, g "{43826D1E-E718-42EE-BC55-A1E261C37BFE}", *p .r6) i .r0'
      ${If} $0 = 0
        System::Call '$3->12(p r6)'         ; SetFolder
        System::Call '$6->2()'
      ${EndIf}
    ${EndIf}
    System::Call '$3->3(p $HWNDPARENT) i .r0' ; Show
    ${If} $0 = 0
      System::Call '$3->20(*p .r6) i .r0'   ; GetResult
      ${If} $0 = 0
        System::Call '$6->5(i 0x80058000, *p .r7) i .r0' ; GetDisplayName, a path
        ${If} $0 = 0
          System::Call 'kernel32::lstrcpynW(w .r2, p r7, i ${NSIS_MAX_STRLEN}) p'
          System::Call 'ole32::CoTaskMemFree(p r7)'
        ${EndIf}
        System::Call '$6->2()'
      ${EndIf}
    ${EndIf}
    System::Call '$3->2()'
  ${Else}
    nsDialogs::SelectFolderDialog "$(uiFolder)" "$1"
    Pop $2
    ${IfThen} $2 == "error" ${|} StrCpy $2 "" ${|}
  ${EndIf}

  ${If} $2 != ""
    StrCpy $4 $2 1 -1
    ${IfThen} $4 == "\" ${|} StrCpy $2 $2 -1 ${|}
    ${GetFileName} $2 $4
    ${If} $4 != "${PRODUCTNAME}"
      StrCpy $2 "$2\${PRODUCTNAME}"
    ${EndIf}
    ${NSD_SetText} $FolderEdit $2
  ${EndIf}
  System::Store L
FunctionEnd

; Take the folder from the options. Pushes "" when Harbor can go there, or
; what is wrong with it.
Function CheckFolder
  System::Store S
  ${NSD_GetText} $FolderEdit $1
  StrCpy $2 $1 1 -1
  ${IfThen} $2 == "\" ${|} StrCpy $1 $1 -1 ${|}
  ; A folder that was typed gets one of Harbor's own inside it as well, when it
  ; is a whole drive or has other things in it: Harbor closes and removes what
  ; is in its folder.
  StrLen $2 $1
  ${DirState} "$1" $3
  ${If} $2 = 2
  ${OrIf} $3 = 1
    ${GetFileName} $1 $4
    ${If} $4 != "${PRODUCTNAME}"
    ${AndIfNot} ${FileExists} "$1\${MAINBINARYNAME}.exe"
      StrCpy $1 "$1\${PRODUCTNAME}"
      ${NSD_SetText} $FolderEdit $1
    ${EndIf}
  ${EndIf}
  StrCpy $4 0
  StrCpy $9 "$(uiBadFolder)"
  StrCpy $2 $1 2 1
  StrCpy $3 $1 2
  ${If} $2 == ":\"
  ${OrIf} $3 == "\\"
    ${If} $1 == $INSTDIR
    ${AndIf} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
      StrCpy $9 "" ; it is there already
    ${Else}
      ${IfNot} ${FileExists} "$1\*.*"
        StrCpy $4 1 ; ours to take away again
      ${EndIf}
      ClearErrors
      CreateDirectory "$1"
      GetTempFileName $5 "$1"
      ${IfNot} ${Errors}
      ${AndIf} ${FileExists} "$5"
        Delete "$5"
        StrCpy $9 ""
      ${EndIf}
      System::Call 'kernel32::GetDiskFreeSpaceExW(w r1, *l .r6, p 0, p 0) i .r0'
      ${If} $4 = 1
        RMDir "$1"
      ${EndIf}
      ${If} $9 == ""
      ${AndIf} $0 <> 0
        System::Int64Op $6 / 1048576
        Pop $6
        IntOp $7 ${ESTIMATEDSIZE} / 1024
        IntOp $7 $7 + 1
        System::Int64Op $6 < $7
        Pop $8
        ${If} $8 = 1
          StrCpy $9 "$(uiNoSpace)"
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ${If} $9 == ""
    StrCpy $INSTDIR $1
  ${EndIf}
  Push $9
  System::Store L
FunctionEnd

Function HomeInstall
  Pop $0
  ${If} $Asking = 1
    !insertmacro CLOSE_APP
  ${Else}
    Call CheckFolder
    Pop $0
    ${If} $0 != ""
      StrCpy $FolderRefused 1
      SetCtlColors $UiSub ${UI_WARN} ${UI_BLACK}
      !insertmacro UI_SETTEXT $UiSub $0
      System::Call 'user32::InvalidateRect(p $UiSub, p 0, i 1)'
      ${If} $UiExpanded <> 1
        StrCpy $UiExpanded 1
        System::Call 'user32::InvalidateRect(p $OptionsButton, p 0, i 0)'
        Call HomeResize
      ${EndIf}
      ${NSD_SetFocus} $FolderEdit
      Return
    ${EndIf}
    !insertmacro IS_APP_RUNNING $0
    ${If} $0 = 1
      StrCpy $Asking 1
      ${If} $UiExpanded = 1
        StrCpy $UiExpanded 0
        Call HomeResize
      ${EndIf}
      Call HomeText
      Call HomeVisible
      Return
    ${EndIf}
  ${EndIf}
  !insertmacro UI_GO_NEXT
FunctionEnd

Function PageLeaveHome
  !insertmacro UI_ONLY_WHEN_ASKED
  StrCpy $Asking 0
  Call RemoveInstalled
FunctionEnd

; The terms open in the browser, from the licence file that came along.
Function HomeTerms
  Pop $0
  !if "${LICENSE}" != ""
    System::Store S
    File "/oname=$PLUGINSDIR\terms.txt" "${LICENSE}"
    File "/oname=$PLUGINSDIR\terms.html" "${INSTALLERDIR}\terms.html"
    FileOpen $0 "$PLUGINSDIR\terms.txt" r
    FileOpen $1 "$PLUGINSDIR\terms.html" a
    FileSeek $1 0 END
    FileSeek $0 3 ; the byte order mark
    ClearErrors
    ${Do}
      FileReadByte $0 $2
      ${If} ${Errors}
        ${ExitDo}
      ${EndIf}
      FileWriteByte $1 $2
    ${Loop}
    FileClose $0
    FileClose $1
    ExecShell "open" "$PLUGINSDIR\terms.html"
    System::Store L
  !endif
FunctionEnd

; 3. Start menu shortcut page
Var AppStartMenuFolder
!if "${STARTMENUFOLDER}" != ""
  !define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
  !define MUI_STARTMENUPAGE_DEFAULTFOLDER "${STARTMENUFOLDER}"
!else
  !define MUI_PAGE_CUSTOMFUNCTION_PRE Skip
!endif
!insertmacro MUI_PAGE_STARTMENU Application $AppStartMenuFolder

; 4. Installation page
!define MUI_PAGE_CUSTOMFUNCTION_SHOW ProgressShow
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE ProgressLeave
!insertmacro MUI_PAGE_INSTFILES

Function ProgressShow
  StrCpy $UiClientH 392
  Push "$(uiInstallingTitle)"
  Push "$(uiInstallingLine)"
  Call UiProgress
FunctionEnd

Function ProgressLeave
  ${If} ${Abort}
    Push "$(uiFailedTitle)"
    Push "$(uiFailedLine)"
    Call UiFailed
  ${Else}
    StrCpy $UiPage 0
    StrCpy $UiTitle 0
    StrCpy $UiSub 0
  ${EndIf}
FunctionEnd

; 5. Finish page
Page custom PageDone PageLeaveDone " "

Function PageLeaveDone
  !insertmacro UI_ONLY_WHEN_ASKED
FunctionEnd

Function PageDone
  ${IfThen} $PassiveMode = 1 ${|} Return ${|}
  StrCpy $Finished 1
  Call UiHideNative
  !insertmacro UI_PAGE
  !insertmacro UI_LABEL $UiTitle ${SS_CENTER} "$(uiDoneTitle)" ${UI_INK} ${UI_BLACK}
  !insertmacro UI_LABEL $UiSub ${SS_CENTER} "$(uiDoneLine)" ${UI_MUTED} ${UI_BLACK}
  !insertmacro UI_BUTTON "" $InstallButton "primary" "$(uiRun)" ${WS_TABSTOP} DoneRun
  !insertmacro UI_BUTTON "" $OptionsButton "quiet" "$(uiClose)" ${WS_TABSTOP} DoneClose
  Call UiCheckDpi
  Pop $0
  Call DoneLayout
  Call AllowClose
  ${NSD_CreateTimer} DoneTick 250
  ${NSD_SetFocus} $InstallButton
  nsDialogs::Show
  ${NSD_KillTimer} DoneTick
FunctionEnd

Function DoneLayout
  System::Store S
  StrCpy $UiClientH 392
  Call UiSizeWindow
  Call UiPlaceTitle
  !insertmacro UI_PLACE $InstallButton 137 76 286 54
  !insertmacro UI_PLACE $OptionsButton 215 134 130 34
  System::Store L
FunctionEnd

Function DoneTick
  Push $0
  Call UiCheckDpi
  Pop $0
  ${If} $0 = 1
    Call DoneLayout
  ${EndIf}
  Pop $0
FunctionEnd

Function DoneRun
  Pop $0
  Call RunMainBinary
  !insertmacro UI_GO_NEXT
FunctionEnd

Function DoneClose
  Pop $0
  !insertmacro UI_GO_NEXT
FunctionEnd

Function RunMainBinary
  nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" ""
FunctionEnd

!macro CLOSE_FUNCTIONS UN
; NSIS switches the X off once the work is done; on the last page it means
; "close", and must not report a cancelled run.
Function ${UN}AllowClose
  Push $0
  GetDlgItem $0 $HWNDPARENT 2
  EnableWindow $0 1
  System::Call 'user32::GetSystemMenu(p $HWNDPARENT, i 0) p .r0'
  System::Call 'user32::EnableMenuItem(p r0, i 0xF060, i 0)'
  Pop $0
FunctionEnd

Function ${UN}WindowClosed
  ${If} $Finished = 1
    !insertmacro UI_GO_NEXT
    Abort
  ${EndIf}
FunctionEnd
!macroend
!insertmacro CLOSE_FUNCTIONS ""
!insertmacro CLOSE_FUNCTIONS "un."

; ---------------------------------------------------------------------------
; Uninstaller Pages
; ---------------------------------------------------------------------------
Var DeleteAppDataCheckbox
Var DeleteAppDataCheckboxState

; 1. Confirm uninstall page
UninstPage custom un.PageConfirm un.PageLeaveConfirm " "

Function un.PageLeaveConfirm
  !insertmacro UI_ONLY_WHEN_ASKED
FunctionEnd

Function un.PageConfirm
  ${IfThen} $PassiveMode = 1 ${|} Return ${|}
  Call un.UiHideNative
  !insertmacro UI_PAGE
  !insertmacro UI_LABEL $UiTitle ${SS_CENTER} "" ${UI_INK} ${UI_BLACK}
  !insertmacro UI_LABEL $UiSub ${SS_CENTER} "" ${UI_MUTED} ${UI_BLACK}
  !insertmacro UI_BUTTON "un." $DeleteAppDataCheckbox "switch" "$(deleteAppData)" ${WS_TABSTOP}|${BS_AUTOCHECKBOX} un.ConfirmData
  !insertmacro UI_BUTTON "un." $OptionsCard "card" "" ${WS_DISABLED} ""
  !insertmacro UI_BUTTON "un." $InstallButton "danger" "" ${WS_TABSTOP} un.ConfirmRemove
  !insertmacro UI_BUTTON "un." $OptionsButton "quiet" "" ${WS_TABSTOP} un.ConfirmCancel
  Call un.ConfirmText
  Call un.UiCheckDpi
  Pop $0
  Call un.ConfirmLayout
  ${NSD_CreateTimer} un.ConfirmTick 250
  ${NSD_SetFocus} $OptionsButton
  nsDialogs::Show
  ${NSD_KillTimer} un.ConfirmTick
FunctionEnd

Function un.ConfirmText
  ${If} $Asking = 1
    !insertmacro UI_SETTEXT $UiTitle "$(uiRunningTitle)"
    !insertmacro UI_SETTEXT $UiSub "$(uiRunningLine)"
    !insertmacro UI_SETTEXT $InstallButton "$(uiCloseAndContinue)"
    !insertmacro UI_SETTEXT $OptionsButton "$(uiBack)"
  ${Else}
    !insertmacro UI_SETTEXT $UiTitle "$(uiRemoveTitle)"
    !insertmacro UI_SETTEXT $UiSub "$(uiRemoveLine)"
    !insertmacro UI_SETTEXT $InstallButton "$(uiRemove)"
    !insertmacro UI_SETTEXT $OptionsButton "$(uiCancel)"
  ${EndIf}
  System::Call 'user32::InvalidateRect(p $UiPage, p 0, i 1)'
FunctionEnd

Function un.ConfirmLayout
  System::Store S
  StrCpy $UiClientH 430
  Call un.UiSizeWindow
  Call un.UiPlaceTitle
  !insertmacro UI_PLACE $OptionsCard 100 78 360 54
  !insertmacro UI_PLACE $DeleteAppDataCheckbox 112 86 336 38
  !insertmacro UI_PLACE $InstallButton 137 146 286 54
  !insertmacro UI_PLACE $OptionsButton 215 204 130 34
  System::Store L
FunctionEnd

Function un.ConfirmTick
  Push $0
  Call un.UiCheckDpi
  Pop $0
  ${If} $0 = 1
    Call un.ConfirmLayout
  ${EndIf}
  Pop $0
FunctionEnd

Function un.ConfirmData
  Pop $0
  SendMessage $DeleteAppDataCheckbox ${BM_GETCHECK} 0 0 $DeleteAppDataCheckboxState
FunctionEnd

Function un.ConfirmRemove
  Pop $0
  ${If} $Asking = 1
    !insertmacro CLOSE_APP
  ${Else}
    !insertmacro IS_APP_RUNNING $0
    ${If} $0 = 1
      StrCpy $Asking 1
      Call un.ConfirmText
      Return
    ${EndIf}
  ${EndIf}
  !insertmacro UI_GO_NEXT
FunctionEnd

Function un.ConfirmCancel
  Pop $0
  ${If} $Asking = 1
    StrCpy $Asking 0
    Call un.ConfirmText
    Return
  ${EndIf}
  System::Call 'user32::PostMessageW(p $HWNDPARENT, i ${WM_CLOSE}, p 0, p 0)'
FunctionEnd

; 2. Uninstalling Page
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.ProgressShow
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE un.ProgressLeave
!insertmacro MUI_UNPAGE_INSTFILES

Function un.ProgressShow
  StrCpy $UiClientH 392
  Push "$(uiRemovingTitle)"
  Push "$(uiRemovingLine)"
  Call un.UiProgress
FunctionEnd

Function un.ProgressLeave
  ${If} ${Abort}
    Push "$(uiRemoveFailedTitle)"
    Push "$(uiFailedLine)"
    Call un.UiFailed
  ${EndIf}
FunctionEnd

; 3. Uninstalled page
UninstPage custom un.PageDone un.PageLeaveDone " "

Function un.PageLeaveDone
  !insertmacro UI_ONLY_WHEN_ASKED
FunctionEnd

Function un.PageDone
  ${If} $PassiveMode = 1
  ${OrIf} $UpdateMode = 1
    Return
  ${EndIf}
  StrCpy $Finished 1
  Call un.UiHideNative
  !insertmacro UI_PAGE
  !insertmacro UI_LABEL $UiTitle ${SS_CENTER} "$(uiRemovedTitle)" ${UI_INK} ${UI_BLACK}
  !insertmacro UI_LABEL $UiSub ${SS_CENTER} "$(uiRemovedLine)" ${UI_MUTED} ${UI_BLACK}
  !insertmacro UI_BUTTON "un." $InstallButton "neutral" "$(uiClose)" ${WS_TABSTOP} un.DoneClose
  Call un.UiCheckDpi
  Pop $0
  Call un.DoneLayout
  Call un.AllowClose
  ${NSD_CreateTimer} un.DoneTick 250
  ${NSD_SetFocus} $InstallButton
  nsDialogs::Show
  ${NSD_KillTimer} un.DoneTick
FunctionEnd

Function un.DoneLayout
  System::Store S
  StrCpy $UiClientH 392
  Call un.UiSizeWindow
  Call un.UiPlaceTitle
  !insertmacro UI_PLACE $InstallButton 187 84 186 50
  System::Store L
FunctionEnd

Function un.DoneTick
  Push $0
  Call un.UiCheckDpi
  Pop $0
  ${If} $0 = 1
    Call un.DoneLayout
  ${EndIf}
  Pop $0
FunctionEnd

Function un.DoneClose
  Pop $0
  !insertmacro UI_GO_NEXT
FunctionEnd

;Languages
{{#each languages}}
!insertmacro MUI_LANGUAGE "{{this}}"
{{/each}}
!insertmacro MUI_RESERVEFILE_LANGDLL
{{#each language_files}}
  !include "{{this}}"
{{/each}}

Function .onInit
  ${GetOptions} $CMDLINE "/P" $PassiveMode
  ${IfNot} ${Errors}
    StrCpy $PassiveMode 1
  ${EndIf}

  ${GetOptions} $CMDLINE "/NS" $NoShortcutMode
  ${IfNot} ${Errors}
    StrCpy $NoShortcutMode 1
  ${EndIf}

  ${GetOptions} $CMDLINE "/UPDATE" $UpdateMode
  ${IfNot} ${Errors}
    StrCpy $UpdateMode 1
  ${EndIf}

  ; The desktop shortcut is on unless it is switched off in the options
  StrCpy $DesktopShortcut 1
  ${If} $NoShortcutMode = 1
    StrCpy $DesktopShortcut 0
  ${EndIf}

  !if "${DISPLAYLANGUAGESELECTOR}" == "true"
    !insertmacro MUI_LANGDLL_DISPLAY
  !endif

  !insertmacro SetContext

  ${If} $INSTDIR == "${PLACEHOLDER_INSTALL_DIR}"
    ; Set default install location
    !if "${INSTALLMODE}" == "perMachine"
      ${If} ${RunningX64}
        !if "${ARCH}" == "x64"
          StrCpy $INSTDIR "$PROGRAMFILES64\${PRODUCTNAME}"
        !else if "${ARCH}" == "arm64"
          StrCpy $INSTDIR "$PROGRAMFILES64\${PRODUCTNAME}"
        !else
          StrCpy $INSTDIR "$PROGRAMFILES\${PRODUCTNAME}"
        !endif
      ${Else}
        StrCpy $INSTDIR "$PROGRAMFILES\${PRODUCTNAME}"
      ${EndIf}
    !else if "${INSTALLMODE}" == "currentUser"
      StrCpy $INSTDIR "$LOCALAPPDATA\${PRODUCTNAME}"
    !endif

    Call RestorePreviousInstallLocation
  ${EndIf}


  !if "${INSTALLMODE}" == "both"
    !insertmacro MULTIUSER_INIT
  !endif

  ; A desktop shortcut that was thrown away does not come back with an update
  ReadRegStr $0 SHCTX "${UNINSTKEY}" "UninstallString"
  ${If} $0 != ""
  ${AndIfNot} ${FileExists} "$DESKTOP\${PRODUCTNAME}.lnk"
    StrCpy $DesktopShortcut 0
  ${EndIf}
FunctionEnd


Section EarlyChecks
  ; Abort silent installer if downgrades is disabled
  !if "${ALLOWDOWNGRADES}" == "false"
  ${If} ${Silent}
    ; If downgrading
    ${If} $R0 = -1
      System::Call 'kernel32::AttachConsole(i -1)i.r0'
      ${If} $0 <> 0
        System::Call 'kernel32::GetStdHandle(i -11)i.r0'
        System::call 'kernel32::SetConsoleTextAttribute(i r0, i 0x0004)' ; set red color
        FileWrite $0 "$(silentDowngrades)"
      ${EndIf}
      Abort
    ${EndIf}
  ${EndIf}
  !endif

SectionEnd

Section WebView2
  ; Check if Webview2 is already installed and skip this section
  ${If} ${RunningX64}
    ReadRegStr $4 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\${WEBVIEW2APPGUID}" "pv"
  ${Else}
    ReadRegStr $4 HKLM "SOFTWARE\Microsoft\EdgeUpdate\Clients\${WEBVIEW2APPGUID}" "pv"
  ${EndIf}
  ${If} $4 == ""
    ReadRegStr $4 HKCU "SOFTWARE\Microsoft\EdgeUpdate\Clients\${WEBVIEW2APPGUID}" "pv"
  ${EndIf}

  ${If} $4 == ""
    ; Webview2 installation
    ;
    ; Skip if updating
    ${If} $UpdateMode <> 1
      !if "${INSTALLWEBVIEW2MODE}" == "downloadBootstrapper"
        Delete "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        DetailPrint "$(webview2Downloading)"
        !insertmacro UI_STATUS "$(webview2Downloading)"
        NSISdl::download_quiet "https://go.microsoft.com/fwlink/p/?LinkId=2124703" "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        Pop $0
        ${If} $0 == "success"
          DetailPrint "$(webview2DownloadSuccess)"
        ${Else}
          DetailPrint "$(webview2DownloadError)"
          Abort "$(webview2AbortError)"
        ${EndIf}
        StrCpy $6 "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        Goto install_webview2
      !endif

      !if "${INSTALLWEBVIEW2MODE}" == "embedBootstrapper"
        Delete "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        File "/oname=$TEMP\MicrosoftEdgeWebview2Setup.exe" "${WEBVIEW2BOOTSTRAPPERPATH}"
        DetailPrint "$(installingWebview2)"
        StrCpy $6 "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        Goto install_webview2
      !endif

      !if "${INSTALLWEBVIEW2MODE}" == "offlineInstaller"
        Delete "$TEMP\MicrosoftEdgeWebView2RuntimeInstaller.exe"
        File "/oname=$TEMP\MicrosoftEdgeWebView2RuntimeInstaller.exe" "${WEBVIEW2INSTALLERPATH}"
        DetailPrint "$(installingWebview2)"
        StrCpy $6 "$TEMP\MicrosoftEdgeWebView2RuntimeInstaller.exe"
        Goto install_webview2
      !endif

      Goto webview2_done

      install_webview2:
        DetailPrint "$(installingWebview2)"
        !insertmacro UI_STATUS "$(installingWebview2)"
        ; $6 holds the path to the webview2 installer
        ExecWait "$6 ${WEBVIEW2INSTALLERARGS} /install" $1
        ${If} $1 = 0
          DetailPrint "$(webview2InstallSuccess)"
        ${Else}
          DetailPrint "$(webview2InstallError)"
          Abort "$(webview2AbortError)"
        ${EndIf}
      webview2_done:
    ${EndIf}
  ${Else}
    !if "${MINIMUMWEBVIEW2VERSION}" != ""
      ${VersionCompare} "${MINIMUMWEBVIEW2VERSION}" "$4" $R0
      ${If} $R0 = 1
        update_webview:
          DetailPrint "$(installingWebview2)"
          !insertmacro UI_STATUS "$(installingWebview2)"
          ${If} ${RunningX64}
            ReadRegStr $R1 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate" "path"
          ${Else}
            ReadRegStr $R1 HKLM "SOFTWARE\Microsoft\EdgeUpdate" "path"
          ${EndIf}
          ${If} $R1 == ""
            ReadRegStr $R1 HKCU "SOFTWARE\Microsoft\EdgeUpdate" "path"
          ${EndIf}
          ${If} $R1 != ""
            ; Chromium updater docs: https://source.chromium.org/chromium/chromium/src/+/main:docs/updater/user_manual.md
            ; Modified from "HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\Microsoft EdgeWebView\ModifyPath"
            ExecWait `"$R1" /install appguid=${WEBVIEW2APPGUID}&needsadmin=true` $1
            ${If} $1 = 0
              DetailPrint "$(webview2InstallSuccess)"
            ${Else}
              MessageBox MB_ICONEXCLAMATION|MB_ABORTRETRYIGNORE "$(webview2InstallError)" IDIGNORE ignore IDRETRY update_webview
              Quit
              ignore:
            ${EndIf}
          ${EndIf}
      ${EndIf}
    !endif
  ${EndIf}
SectionEnd

Section Install
  !insertmacro UI_STATUS "$(uiInstallingLine)"
  SetOutPath $INSTDIR

  !ifmacrodef NSIS_HOOK_PREINSTALL
    !insertmacro NSIS_HOOK_PREINSTALL
  !endif

  !insertmacro CheckIfAppIsRunning "${MAINBINARYNAME}.exe" "${PRODUCTNAME}"

  ; Copy main executable
  File "${MAINBINARYSRCPATH}"

  ; Copy resources
  {{#each resources_dirs}}
    CreateDirectory "$INSTDIR\\{{this}}"
  {{/each}}
  {{#each resources}}
    File /a "/oname={{this.[1]}}" "{{no-escape @key}}"
  {{/each}}

  ; Copy external binaries
  {{#each binaries}}
    File /a "/oname={{this}}" "{{no-escape @key}}"
  {{/each}}

  ; Create file associations. An update finds Harbor's own class there and must
  ; not remember that one as the program to give the files back to.
  {{#each file_associations as |association| ~}}
    {{#each association.ext as |ext| ~}}
       ReadRegStr $R1 SHCTX "Software\Classes\.{{ext}}" ""
       ReadRegStr $R2 SHCTX "Software\Classes\.{{ext}}" "{{or association.name ext}}_backup"
       !insertmacro APP_ASSOCIATE "{{ext}}" "{{or association.name ext}}" "{{association-description association.description ext}}" "$INSTDIR\${MAINBINARYNAME}.exe,0" "Open with ${PRODUCTNAME}" "$INSTDIR\${MAINBINARYNAME}.exe $\"%1$\""
       ${If} $R1 == "{{or association.name ext}}"
         ${IfThen} $R2 == $R1 ${|} StrCpy $R2 "" ${|}
         WriteRegStr SHCTX "Software\Classes\.{{ext}}" "{{or association.name ext}}_backup" $R2
       ${EndIf}
    {{/each}}
  {{/each}}

  ; Register deep links
  {{#each deep_link_protocols as |protocol| ~}}
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}" "URL Protocol" ""
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}" "" "URL:${BUNDLEID} protocol"
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}\DefaultIcon" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0"
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}\shell\open\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
  {{/each}}

  ; Create uninstaller
  WriteUninstaller "$INSTDIR\uninstall.exe"

  ; Save $INSTDIR in registry for future installations
  WriteRegStr SHCTX "${MANUPRODUCTKEY}" "" $INSTDIR

  !if "${INSTALLMODE}" == "both"
    ; Save install mode to be selected by default for the next installation such as updating
    ; or when uninstalling
    WriteRegStr SHCTX "${UNINSTKEY}" $MultiUser.InstallMode 1
  !endif

  ; Remove old main binary if it doesn't match new main binary name
  ReadRegStr $OldMainBinaryName SHCTX "${UNINSTKEY}" "MainBinaryName"
  ${If} $OldMainBinaryName != ""
  ${AndIf} $OldMainBinaryName != "${MAINBINARYNAME}.exe"
    Delete "$INSTDIR\$OldMainBinaryName"
  ${EndIf}

  ; Save current MAINBINARYNAME for future updates
  WriteRegStr SHCTX "${UNINSTKEY}" "MainBinaryName" "${MAINBINARYNAME}.exe"

  ; Registry information for add/remove programs
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayName" "${PRODUCTNAME}"
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayIcon" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr SHCTX "${UNINSTKEY}" "Publisher" "${MANUFACTURER}"
  WriteRegStr SHCTX "${UNINSTKEY}" "InstallLocation" "$\"$INSTDIR$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "UninstallString" "$\"$INSTDIR\uninstall.exe$\""
  WriteRegDWORD SHCTX "${UNINSTKEY}" "NoModify" "1"
  WriteRegDWORD SHCTX "${UNINSTKEY}" "NoRepair" "1"

  ${GetSize} "$INSTDIR" "/M=uninstall.exe /S=0K /G=0" $0 $1 $2
  IntOp $0 $0 + ${ESTIMATEDSIZE}
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD SHCTX "${UNINSTKEY}" "EstimatedSize" "$0"

  !if "${HOMEPAGE}" != ""
    WriteRegStr SHCTX "${UNINSTKEY}" "URLInfoAbout" "${HOMEPAGE}"
    WriteRegStr SHCTX "${UNINSTKEY}" "URLUpdateInfo" "${HOMEPAGE}"
    WriteRegStr SHCTX "${UNINSTKEY}" "HelpLink" "${HOMEPAGE}"
  !endif

  ; Create start menu shortcut
  !insertmacro MUI_STARTMENU_WRITE_BEGIN Application
    Call CreateOrUpdateStartMenuShortcut
  !insertmacro MUI_STARTMENU_WRITE_END

  ; Create desktop shortcut, unless it is switched off in the options or was
  ; taken away since the last install
  ${If} $DesktopShortcut = 1
  ${OrIf} $NoShortcutMode = 1 ; only looks after a shortcut that is there
  ${OrIf} $WixMode = 1
    Call CreateOrUpdateDesktopShortcut
  ${EndIf}

  !ifmacrodef NSIS_HOOK_POSTINSTALL
    !insertmacro NSIS_HOOK_POSTINSTALL
  !endif

  ; Go on to the last page, or close in passive mode. A failed install never
  ; gets here and keeps its page, with the reason on it.
  SetAutoClose true
SectionEnd

Function .onInstSuccess
  ; Check for `/R` flag only in silent and passive installers because
  ; GUI installer has a toggle for the user to (re)start the app
  ${If} $PassiveMode = 1
  ${OrIf} ${Silent}
    ${GetOptions} $CMDLINE "/R" $R0
    ${IfNot} ${Errors}
      ${GetOptions} $CMDLINE "/ARGS" $R0
      nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" "$R0"
    ${EndIf}
  ${EndIf}
FunctionEnd

Function un.onInit
  !insertmacro SetContext

  !if "${INSTALLMODE}" == "both"
    !insertmacro MULTIUSER_UNINIT
  !endif

  !insertmacro MUI_UNGETLANGUAGE

  ${GetOptions} $CMDLINE "/P" $PassiveMode
  ${IfNot} ${Errors}
    StrCpy $PassiveMode 1
  ${EndIf}

  ${GetOptions} $CMDLINE "/UPDATE" $UpdateMode
  ${IfNot} ${Errors}
    StrCpy $UpdateMode 1
  ${EndIf}
FunctionEnd

Section Uninstall

  !ifmacrodef NSIS_HOOK_PREUNINSTALL
    !insertmacro NSIS_HOOK_PREUNINSTALL
  !endif

  !insertmacro CheckIfAppIsRunning "${MAINBINARYNAME}.exe" "${PRODUCTNAME}"

  ; Delete the app directory and its content from disk
  ; Copy main executable
  Delete "$INSTDIR\${MAINBINARYNAME}.exe"

  ; Delete resources
  {{#each resources}}
    Delete "$INSTDIR\\{{this.[1]}}"
  {{/each}}

  ; Delete external binaries
  {{#each binaries}}
    Delete "$INSTDIR\\{{this}}"
  {{/each}}

  ; Delete app associations
  {{#each file_associations as |association| ~}}
    {{#each association.ext as |ext| ~}}
      !insertmacro APP_UNASSOCIATE "{{ext}}" "{{or association.name ext}}"
    {{/each}}
  {{/each}}

  ; Delete deep links
  {{#each deep_link_protocols as |protocol| ~}}
    ReadRegStr $R7 SHCTX "Software\Classes\\{{protocol}}\shell\open\command" ""
    ${If} $R7 == "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
      DeleteRegKey SHCTX "Software\Classes\\{{protocol}}"
    ${EndIf}
  {{/each}}


  ; Delete uninstaller
  Delete "$INSTDIR\uninstall.exe"

  {{#each resources_ancestors}}
  RMDir /REBOOTOK "$INSTDIR\\{{this}}"
  {{/each}}
  RMDir "$INSTDIR"

  ; Remove shortcuts if not updating
  ${If} $UpdateMode <> 1
    !insertmacro DeleteAppUserModelId

    ; Remove start menu shortcut
    !insertmacro MUI_STARTMENU_GETFOLDER Application $AppStartMenuFolder
    !insertmacro IsShortcutTarget "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $0
    ${If} $0 = 1
      !insertmacro UnpinShortcut "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
      Delete "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
      RMDir "$SMPROGRAMS\$AppStartMenuFolder"
    ${EndIf}
    !insertmacro IsShortcutTarget "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $0
    ${If} $0 = 1
      !insertmacro UnpinShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk"
      Delete "$SMPROGRAMS\${PRODUCTNAME}.lnk"
    ${EndIf}

    ; Remove desktop shortcuts
    !insertmacro IsShortcutTarget "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $0
    ${If} $0 = 1
      !insertmacro UnpinShortcut "$DESKTOP\${PRODUCTNAME}.lnk"
      Delete "$DESKTOP\${PRODUCTNAME}.lnk"
    ${EndIf}
  ${EndIf}

  ; Remove registry information for add/remove programs
  !if "${INSTALLMODE}" == "both"
    DeleteRegKey SHCTX "${UNINSTKEY}"
  !else if "${INSTALLMODE}" == "perMachine"
    DeleteRegKey HKLM "${UNINSTKEY}"
  !else
    DeleteRegKey HKCU "${UNINSTKEY}"
  !endif

  ; Removes the Autostart entry for ${PRODUCTNAME} from the HKCU Run key if it exists.
  ; This ensures the program does not launch automatically after uninstallation if it exists.
  ; If it doesn't exist, it does nothing.
  ; We do this when not updating (to preserve the registry value on updates)
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}"
  ${EndIf}

  ; Delete app data if the checkbox is selected
  ; and if not updating
  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    ; Clear the install location $INSTDIR from registry
    DeleteRegKey SHCTX "${MANUPRODUCTKEY}"
    DeleteRegKey /ifempty SHCTX "${MANUKEY}"

    ; Clear the install language from registry
    DeleteRegValue HKCU "${MANUPRODUCTKEY}" "Installer Language"
    DeleteRegKey /ifempty HKCU "${MANUPRODUCTKEY}"
    DeleteRegKey /ifempty HKCU "${MANUKEY}"

    SetShellVarContext current
    RmDir /r "$APPDATA\${BUNDLEID}"
    RmDir /r "$LOCALAPPDATA\${BUNDLEID}"
  ${EndIf}

  !ifmacrodef NSIS_HOOK_POSTUNINSTALL
    !insertmacro NSIS_HOOK_POSTUNINSTALL
  !endif

  ; Go on to the last page, or close if passive mode or updating
  SetAutoClose true
SectionEnd

Function RestorePreviousInstallLocation
  ReadRegStr $4 SHCTX "${MANUPRODUCTKEY}" ""
  StrCmp $4 "" +2 0
    StrCpy $INSTDIR $4
FunctionEnd

!if "${STARTMENUFOLDER}" == ""
  Function Skip
    Abort
  FunctionEnd
!endif

!if "${INSTALLMODE}${STARTMENUFOLDER}" != "currentUser"
!if "${INSTALLMODE}${STARTMENUFOLDER}" != "perMachine"
  Function SkipIfPassive
    ${IfThen} $PassiveMode = 1  ${|} Abort ${|}
  FunctionEnd
!endif
!endif

Function CreateOrUpdateStartMenuShortcut
  ; We used to use product name as MAINBINARYNAME
  ; migrate old shortcuts to target the new MAINBINARYNAME
  StrCpy $R0 0

  !insertmacro IsShortcutTarget "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\$OldMainBinaryName"
  Pop $0
  ${If} $0 = 1
    !insertmacro SetShortcutTarget "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    StrCpy $R0 1
  ${EndIf}

  !insertmacro IsShortcutTarget "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\$OldMainBinaryName"
  Pop $0
  ${If} $0 = 1
    !insertmacro SetShortcutTarget "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    StrCpy $R0 1
  ${EndIf}

  ${If} $R0 = 1
    Return
  ${EndIf}

  ; Skip creating shortcut if in update mode or no shortcut mode
  ; but always create if migrating from wix
  ${If} $WixMode = 0
    ${If} $UpdateMode = 1
    ${OrIf} $NoShortcutMode = 1
      Return
    ${EndIf}
  ${EndIf}

  !if "${STARTMENUFOLDER}" != ""
    CreateDirectory "$SMPROGRAMS\$AppStartMenuFolder"
    CreateShortcut "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
  !else
    CreateShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "$SMPROGRAMS\${PRODUCTNAME}.lnk"
  !endif
FunctionEnd

Function CreateOrUpdateDesktopShortcut
  ; We used to use product name as MAINBINARYNAME
  ; migrate old shortcuts to target the new MAINBINARYNAME
  !insertmacro IsShortcutTarget "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\$OldMainBinaryName"
  Pop $0
  ${If} $0 = 1
    !insertmacro SetShortcutTarget "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Return
  ${EndIf}

  ; Skip creating shortcut if in update mode or no shortcut mode
  ; but always create if migrating from wix
  ${If} $WixMode = 0
    ${If} $UpdateMode = 1
    ${OrIf} $NoShortcutMode = 1
      Return
    ${EndIf}
  ${EndIf}

  CreateShortcut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  !insertmacro SetLnkAppUserModelId "$DESKTOP\${PRODUCTNAME}.lnk"
FunctionEnd
