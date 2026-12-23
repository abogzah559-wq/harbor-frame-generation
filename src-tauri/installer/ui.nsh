; The look of the installer: one black window with the logo on top, and controls
; that are drawn here instead of by Windows.
;
; How it works
;   - The window is NSIS' own outer dialog, resized, with its header, line,
;     branding text and Back/Next/Cancel buttons hidden. Every page fills the
;     area under the logo, so moving to the next page changes only that part.
;   - Buttons are real Windows buttons (keyboard, focus and screen readers work)
;     whose painting is taken over through NM_CUSTOMDRAW and done with GDI+.
;   - Sizes are written in pixels of a 100 % screen and go through UI_PX. When
;     the window moves to a screen with another DPI the page is laid out again.
;
; Only plug-ins that come with NSIS are used (nsDialogs, System).

!include nsDialogs.nsh
!include WinMessages.nsh

; --- measures, in pixels of a 100 % screen -----------------------------------
!define UI_W 560            ; window width
!define UI_HERO_W 160       ; the picture's size, see generate-art.mjs
!define UI_HERO_H 128
!define UI_HERO_Y 34
!define UI_TOP 178          ; where the pages start
!define UI_RING 3           ; room around a button for the focus ring

; --- colours -----------------------------------------------------------------
; RRGGBB for SetCtlColors; the drawing code spells GDI+ colours as 0xAARRGGBB
; and GDI text colours as 0x00BBGGRR.
!define UI_BLACK 000000
!define UI_CARD 121214
!define UI_FIELD 08080A
!define UI_INK F5F5F7
!define UI_MUTED A1A1A8
!define UI_WARN FF8A7A
!define UI_ACCENT F4A25C

!define UI_CHILD ${WS_CHILD}|${WS_VISIBLE}|${WS_CLIPSIBLINGS}
!define UI_RTL 0x00002000   ; WS_EX_RTLREADING
!define UI_NEXT_PAGE 0x408  ; WM_NOTIFY_OUTER_NEXT

Var UiDpi
Var UiPlaced
Var UiClientH               ; height of the page and the logo above it
Var UiShift                 ; how far the page moved up over the logo
Var UiPage
Var UiHero
Var UiTitle
Var UiSub
Var UiFontTitle
Var UiFontBody
Var UiFontSmall
Var UiFontButton
Var UiExpanded              ; the arrow on the "options" button points up

; Pixels of a 100 % screen to pixels of this one.
!macro UI_PX OUT VALUE
  IntOp ${OUT} ${VALUE} * $UiDpi
  IntOp ${OUT} ${OUT} + 48
  IntOp ${OUT} ${OUT} / 96
!macroend

; Move a control. Clobbers $R1-$R4.
!macro UI_PLACE HWND X Y W H
  !insertmacro UI_PX $R1 ${X}
  !insertmacro UI_PX $R2 ${Y}
  !insertmacro UI_PX $R3 ${W}
  !insertmacro UI_PX $R4 ${H}
  System::Call 'user32::SetWindowPos(p ${HWND}, p 0, i R1, i R2, i R3, i R4, i 0x14)'
!macroend

!macro UI_SETFONT HWND FONT
  SendMessage ${HWND} ${WM_SETFONT} ${FONT} 1
!macroend

!macro UI_SETTEXT HWND TEXT
  SendMessage ${HWND} ${WM_SETTEXT} 0 `STR:${TEXT}`
!macroend

; A line of text on the current nsDialogs page. ALIGN is SS_CENTER or SS_RIGHT.
!macro UI_LABEL VAR ALIGN TEXT INK PAPER
  nsDialogs::CreateControl STATIC ${UI_CHILD}|${SS_NOPREFIX}|${ALIGN} ${UI_RTL} 0 0 0 0 `${TEXT}`
  Pop ${VAR}
  SetCtlColors ${VAR} ${INK} ${PAPER}
!macroend

; A drawn control on the current nsDialogs page. KIND picks the drawing in
; UiDraw; STYLE adds window styles.
!macro UI_BUTTON UN VAR KIND TEXT STYLE CLICK
  nsDialogs::CreateControl BUTTON ${UI_CHILD}|${STYLE} 0 0 0 0 0 `${TEXT}`
  Pop ${VAR}
  nsDialogs::SetUserData ${VAR} "${KIND}"
  ${NSD_OnNotify} ${VAR} ${UN}UiDraw
  !if "${CLICK}" != ""
    ${NSD_OnClick} ${VAR} ${CLICK}
  !endif
!macroend

; Start a page under the logo.
!macro UI_PAGE
  nsDialogs::Create 1018
  Pop $UiPage
  SetCtlColors $UiPage "" ${UI_BLACK}
!macroend

; Fill a rounded rectangle, in real pixels. COLOUR is 0xAARRGGBB.
!macro UI_FILL_ROUND UN G X Y W H R COLOUR
  Push ${G}
  Push ${X}
  Push ${Y}
  Push ${W}
  Push ${H}
  Push ${R}
  Push ${COLOUR}
  Call ${UN}UiFillRound
!macroend

!macro UI_FONT VAR SIZE WEIGHT FACE
  ${If} ${VAR} <> 0
    System::Call 'gdi32::DeleteObject(p ${VAR})'
  ${EndIf}
  !insertmacro UI_PX $0 ${SIZE}
  IntOp $0 0 - $0
  System::Call 'gdi32::CreateFontW(i r0, i 0, i 0, i 0, i ${WEIGHT}, i 0, i 0, i 0, i 1, i 0, i 0, i 5, i 0, w "${FACE}") p .s'
  Pop ${VAR}
!macroend

!macro UI_FUNCTIONS UN

; --- the window --------------------------------------------------------------

; Called once, from .onGUIInit.
Function ${UN}UiInit
  System::Store S
  ; Black title bar, dark menus and dialogs. Attributes unknown to an older
  ; Windows are refused by it and change nothing.
  System::Call 'uxtheme::#135(i 2)'
  System::Call 'uxtheme::#133(p $HWNDPARENT, i 1)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4) i .r0'
  ${If} $0 <> 0
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 19, *i 1, i 4)'
  ${EndIf}
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 34, *i 0x002E2C2C, i 4)' ; border
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 35, *i 0x00000000, i 4)' ; caption
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 36, *i 0x00A8A1A1, i 4)' ; title

  ; The page says what this is: no second title and icon in the title bar. The
  ; taskbar keeps them.
  System::Call 'uxtheme::SetWindowThemeAttribute(p $HWNDPARENT, i 1, *l 0x0000000300000003, i 8)'

  ; The layout below follows the DPI by itself.
  System::Call 'user32::SetDialogDpiChangeBehavior(p $HWNDPARENT, i 1, i 1)'

  ; Hide everything of the classic wizard except 1018, the frame NSIS puts
  ; the pages in.
  SetCtlColors $HWNDPARENT "" ${UI_BLACK}
  StrCpy $0 0
  ${Do}
    FindWindow $0 "" "" $HWNDPARENT $0
    ${If} $0 = 0
      ${ExitDo}
    ${EndIf}
    System::Call 'user32::GetDlgCtrlID(p r0) i .r1'
    ${If} $1 <> 1018
      ShowWindow $0 ${SW_HIDE}
      ; NSIS shows some of them again from page to page
      System::Call 'user32::SetWindowPos(p r0, p 0, i 0, i 0, i 0, i 0, i 0x14)'
    ${EndIf}
  ${Loop}

  System::Call '*(i 1, p 0, i 0, i 0) p .r0'
  System::Call 'gdiplus::GdiplusStartup(*p, p r0, p 0)'
  System::Free $0
  InitPluginsDir
  File "/oname=$PLUGINSDIR\hero.bmp" "${SIDEBARIMAGE}"
  System::Call 'user32::CreateWindowExW(i 0, w "STATIC", p 0, i 0x5400000E, i 0, i 0, i 0, i 0, p $HWNDPARENT, p 0, p 0, p 0) p .r0'
  StrCpy $UiHero $0

  StrCpy $UiPage 0
  Call ${UN}UiCheckDpi
  Pop $0
  System::Store L
FunctionEnd

; The back button comes back with every page; Enter must not reach it.
Function ${UN}UiHideNative
  Push $0
  GetDlgItem $0 $HWNDPARENT 3
  ShowWindow $0 ${SW_HIDE}
  Pop $0
FunctionEnd

; Pushes 1 when the DPI is not the one the window was laid out for, after
; preparing fonts and logo for the new one. The page then places its controls.
Function ${UN}UiCheckDpi
  System::Store S
  !ifdef UI_TEST_DPI
    StrCpy $0 ${UI_TEST_DPI}
  !else
    System::Call 'user32::GetDpiForWindow(p $HWNDPARENT) i .r0'
    ${If} $0 == "error"
    ${OrIf} $0 = 0
      System::Call 'user32::GetDC(p 0) p .r1'
      System::Call 'gdi32::GetDeviceCaps(p r1, i 88) i .r0'
      System::Call 'user32::ReleaseDC(p 0, p r1)'
    ${EndIf}
  !endif
  ${If} $0 = $UiDpi
    System::Store L
    Push 0
    Return
  ${EndIf}
  StrCpy $UiDpi $0
  !insertmacro UI_FONT $UiFontTitle 23 600 "Segoe UI Semibold"
  !insertmacro UI_FONT $UiFontBody 14 400 "Segoe UI"
  !insertmacro UI_FONT $UiFontSmall 12 400 "Segoe UI"
  !insertmacro UI_FONT $UiFontButton 15 600 "Segoe UI Semibold"
  Call ${UN}UiDrawHero
  System::Store L
  Push 1
FunctionEnd

; Scale the logo for this DPI.
Function ${UN}UiDrawHero
  System::Store S
  !insertmacro UI_PX $1 ${UI_HERO_W}
  !insertmacro UI_PX $2 ${UI_HERO_H}
  System::Call 'gdiplus::GdipCreateBitmapFromFile(w "$PLUGINSDIR\hero.bmp", *p .r3)'
  System::Call 'gdiplus::GdipCreateBitmapFromScan0(i r1, i r2, i 0, i 0x26200A, p 0, *p .r4)'
  System::Call 'gdiplus::GdipGetImageGraphicsContext(p r4, *p .r5)'
  System::Call 'gdiplus::GdipGraphicsClear(p r5, i 0xFF000000)'
  System::Call 'gdiplus::GdipSetInterpolationMode(p r5, i 7)'
  System::Call 'gdiplus::GdipSetPixelOffsetMode(p r5, i 2)'
  System::Call 'gdiplus::GdipDrawImageRectI(p r5, p r3, i 0, i 0, i r1, i r2)'
  System::Call 'gdiplus::GdipCreateHBITMAPFromBitmap(p r4, *p .r6, i 0xFF000000)'
  System::Call 'gdiplus::GdipDeleteGraphics(p r5)'
  System::Call 'gdiplus::GdipDisposeImage(p r4)'
  System::Call 'gdiplus::GdipDisposeImage(p r3)'
  SendMessage $UiHero 0x172 0 $6 $7 ; STM_SETIMAGE
  System::Call 'gdi32::DeleteObject(p r7)'
  IntOp $8 ${UI_W} - ${UI_HERO_W}
  IntOp $8 $8 / 2
  !insertmacro UI_PLACE $UiHero $8 ${UI_HERO_Y} ${UI_HERO_W} ${UI_HERO_H}
  System::Store L
FunctionEnd

; Give the window a client area of UI_W x $UiClientH. The first time it is
; centred; later its top stays where it is, as long as the bottom fits. On a
; screen that is too low for it the logo makes room.
Function ${UN}UiSizeWindow
  System::Store S
  !insertmacro UI_PX $0 ${UI_W}
  !insertmacro UI_PX $1 $UiClientH
  System::Call 'user32::GetWindowRect(p $HWNDPARENT, @ r9)'
  System::Call '*$9(i .r2, i .r3, i .r4, i .r5)'
  System::Call 'user32::GetClientRect(p $HWNDPARENT, @ r9)'
  System::Call '*$9(i, i, i .r6, i .r7)'
  IntOp $4 $4 - $2 ; outer size
  IntOp $5 $5 - $3
  IntOp $6 $4 - $6 ; frame
  IntOp $7 $5 - $7
  IntOp $6 $6 + $0 ; new outer size
  IntOp $7 $7 + $1

  System::Call 'user32::MonitorFromWindow(p $HWNDPARENT, i 2) p .r8'
  System::Call '*(i 40, i, i, i, i, i, i, i, i, i) p .r9'
  System::Call 'user32::GetMonitorInfoW(p r8, p r9)'
  System::Call '*$9(i, i, i, i, i, i .R1, i .R2, i .R3, i .R4, i)' ; work area
  System::Free $9
  StrCpy $UiShift 0
  IntOp $R5 $R4 - $R2
  ${If} $7 > $R5
    IntOp $UiShift ${UI_TOP} - 14
    !insertmacro UI_PX $R6 $UiShift
    IntOp $7 $7 - $R6
    IntOp $1 $1 - $R6
    ShowWindow $UiHero ${SW_HIDE}
  ${Else}
    ShowWindow $UiHero ${SW_SHOWNA}
  ${EndIf}
  ${If} $UiPlaced = 1
    IntOp $4 $4 - $6
    IntOp $4 $4 / 2
    IntOp $2 $2 + $4
    IntOp $R5 $R4 - $7
    ${If} $3 > $R5
      StrCpy $3 $R5
    ${EndIf}
  ${Else}
    IntOp $2 $R1 + $R3
    IntOp $2 $2 - $6
    IntOp $2 $2 / 2
    IntOp $3 $R2 + $R4
    IntOp $3 $3 - $7
    IntOp $3 $3 / 2
    StrCpy $UiPlaced 1
  ${EndIf}
  ${If} $3 < $R2
    StrCpy $3 $R2
  ${EndIf}
  System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i r2, i r3, i r6, i r7, i 0x14)'

  IntOp $2 ${UI_TOP} - $UiShift
  !insertmacro UI_PX $2 $2
  IntOp $1 $1 - $2
  GetDlgItem $3 $HWNDPARENT 1018
  System::Call 'user32::SetWindowPos(p r3, p 0, i 0, i r2, i r0, i r1, i 0x14)'
  ${If} $UiPage <> 0
    System::Call 'user32::SetWindowPos(p $UiPage, p 0, i 0, i r2, i r0, i r1, i 0x14)'
  ${EndIf}
  System::Store L
FunctionEnd

; Stack: font, text -> width in real pixels.
Function ${UN}UiTextWidth
  System::Store S
  Pop $1
  Pop $2
  StrLen $3 $2
  System::Call 'user32::GetDC(p 0) p .r4'
  System::Call 'gdi32::SelectObject(p r4, p r1) p .r5'
  System::Call 'gdi32::GetTextExtentPoint32W(p r4, w r2, i r3, @ r6)'
  System::Call '*$6(i .r7)'
  System::Call 'gdi32::SelectObject(p r4, p r5)'
  System::Call 'user32::ReleaseDC(p 0, p r4)'
  Push $7
  System::Store L
FunctionEnd

; The title and the line under it are at the same place on every page.
Function ${UN}UiPlaceTitle
  System::Store S
  !insertmacro UI_SETFONT $UiTitle $UiFontTitle
  !insertmacro UI_SETFONT $UiSub $UiFontBody
  IntOp $0 ${UI_W} - 48
  !insertmacro UI_PLACE $UiTitle 24 0 $0 36
  !insertmacro UI_PLACE $UiSub 24 38 $0 22
  System::Store L
FunctionEnd

; --- drawing -----------------------------------------------------------------

; Stack: graphics, x, y, width, height, radius, colour. All real pixels.
Function ${UN}UiFillRound
  System::Store S
  Pop $7
  Pop $6
  Pop $5
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  IntOp $8 $6 * 2
  IntOp $4 $4 + $2
  IntOp $4 $4 - $8 ; left of the right corners
  IntOp $5 $5 + $3
  IntOp $5 $5 - $8 ; top of the bottom corners
  System::Call 'gdiplus::GdipCreatePath(i 0, *p .r9)'
  ; angles are floats: 0, 90, 180, 270
  System::Call 'gdiplus::GdipAddPathArcI(p r9, i r2, i r3, i r8, i r8, i 0x43340000, i 0x42B40000)'
  System::Call 'gdiplus::GdipAddPathArcI(p r9, i r4, i r3, i r8, i r8, i 0x43870000, i 0x42B40000)'
  System::Call 'gdiplus::GdipAddPathArcI(p r9, i r4, i r5, i r8, i r8, i 0, i 0x42B40000)'
  System::Call 'gdiplus::GdipAddPathArcI(p r9, i r2, i r5, i r8, i r8, i 0x42B40000, i 0x42B40000)'
  System::Call 'gdiplus::GdipClosePathFigure(p r9)'
  System::Call 'gdiplus::GdipCreateSolidFill(i r7, *p .R0)'
  System::Call 'gdiplus::GdipFillPath(p r1, p R0, p r9)'
  System::Call 'gdiplus::GdipDeleteBrush(p R0)'
  System::Call 'gdiplus::GdipDeletePath(p r9)'
  System::Store L
FunctionEnd

; WM_NOTIFY of every drawn control. Stack: control, code, NMHDR*.
Function ${UN}UiDraw
  System::Store S
  Pop $1
  Pop $2
  Pop $3
  ${If} $2 <> -12 ; NM_CUSTOMDRAW
    System::Store L
    Return
  ${EndIf}
  System::Call '*$3(i, i, i, i, p .r5, i, i, i, i, i, i .r6)'
  System::Call 'user32::GetClientRect(p r1, @ r7)'
  System::Call '*$7(i, i, i .r8, i .r9)'
  nsDialogs::GetUserData $1
  Pop $0
  System::Call 'user32::GetWindowTextW(p r1, w .R0, i 1024)'

  ; $2 = 0 normal, 1 under the mouse, 2 pressed
  StrCpy $2 0
  IntOp $4 $6 & 0x40
  ${If} $4 <> 0
    StrCpy $2 1
  ${EndIf}
  IntOp $4 $6 & 1
  ${If} $4 <> 0
    StrCpy $2 2
  ${EndIf}

  ; $R5 fill, $R6 text, $R7 what is behind the control, $R8 corner radius
  StrCpy $R7 0xFF${UI_BLACK}
  StrCpy $R8 12
  ${Select} $0
    ${Case} "primary"
      StrCpy $R6 0x0008121E
      StrCpy $R5 0xFF${UI_ACCENT}
      ${IfThen} $2 = 1 ${|} StrCpy $R5 0xFFFFB676 ${|}
      ${IfThen} $2 = 2 ${|} StrCpy $R5 0xFFDC8E4B ${|}
    ${Case} "danger"
      StrCpy $R6 0x00FFFFFF
      StrCpy $R5 0xFFD5453B
      ${IfThen} $2 = 1 ${|} StrCpy $R5 0xFFE65A50 ${|}
      ${IfThen} $2 = 2 ${|} StrCpy $R5 0xFFB9372E ${|}
    ${Case} "neutral"
      StrCpy $R6 0x00F7F5F5
      StrCpy $R5 0xFF222225
      ${IfThen} $2 = 1 ${|} StrCpy $R5 0xFF2F2F33 ${|}
      ${IfThen} $2 = 2 ${|} StrCpy $R5 0xFF1A1A1C ${|}
    ${Case} "small"
      StrCpy $R6 0x00F7F5F5
      StrCpy $R7 0xFF${UI_CARD}
      StrCpy $R8 8
      StrCpy $R5 0xFF2A2A2E
      ${IfThen} $2 = 1 ${|} StrCpy $R5 0xFF38383D ${|}
      ${IfThen} $2 = 2 ${|} StrCpy $R5 0xFF202023 ${|}
    ${Case2} "quiet" "options"
      StrCpy $R6 0x00A8A1A1
      StrCpy $R8 9
      StrCpy $R5 0xFF${UI_BLACK}
      ${If} $2 <> 0
        StrCpy $R6 0x00F7F5F5
        StrCpy $R5 0xFF19191B
      ${EndIf}
    ${Case} "card"
      StrCpy $R5 0xFF${UI_CARD}
    ${Case} "field"
      StrCpy $R7 0xFF${UI_CARD}
      StrCpy $R8 8
      StrCpy $R5 0xFF${UI_FIELD}
    ${Case} "switch"
      StrCpy $R6 0x00F7F5F5
      StrCpy $R7 0xFF${UI_CARD}
  ${EndSelect}

  System::Call 'gdi32::CreateCompatibleDC(p r5) p .R1'
  System::Call 'gdi32::CreateCompatibleBitmap(p r5, i r8, i r9) p .R2'
  System::Call 'gdi32::SelectObject(p R1, p R2) p .R3'
  System::Call 'gdiplus::GdipCreateFromHDC(p R1, *p .R4)'
  System::Call 'gdiplus::GdipGraphicsClear(p R4, i R7)'
  System::Call 'gdiplus::GdipSetSmoothingMode(p R4, i 4)'
  System::Call 'gdiplus::GdipSetPixelOffsetMode(p R4, i 4)'
  !insertmacro UI_PX $R8 $R8

  ; $R9 = 1 when the keyboard is on this control and focus should show
  StrCpy $R9 0
  System::Call 'user32::GetFocus() p .r3'
  ${If} $3 = $1
    SendMessage $1 0x129 0 0 $3 ; WM_QUERYUISTATE
    IntOp $3 $3 & 1 ; UISF_HIDEFOCUS
    ${If} $3 = 0
      StrCpy $R9 1
    ${EndIf}
  ${EndIf}

  !insertmacro UI_PX $7 ${UI_RING}
  ${Select} $0
    ${Case2} "card" "field"
      ; one pixel of outline, then the fill
      !insertmacro UI_FILL_ROUND "${UN}" $R4 0 0 $8 $9 $R8 0xFF2A2A2E
      IntOp $3 $8 - 2
      IntOp $4 $9 - 2
      IntOp $R8 $R8 - 1
      !insertmacro UI_FILL_ROUND "${UN}" $R4 1 1 $3 $4 $R8 $R5
    ${Case} "switch"
      Push $1
      Push $R4
      Push $9
      Push $R9
      Call ${UN}UiDrawSwitch
    ${CaseElse}
      ${If} $R9 = 1
        IntOp $3 $R8 + $7
        !insertmacro UI_FILL_ROUND "${UN}" $R4 0 0 $8 $9 $3 0xFF${UI_INK}
        !insertmacro UI_PX $6 2 ; its thickness; the rest of UI_RING is a gap
        IntOp $3 $3 - $6
        IntOp $4 $6 * 2
        IntOp $R2 $8 - $4
        IntOp $4 $9 - $4
        !insertmacro UI_FILL_ROUND "${UN}" $R4 $6 $6 $R2 $4 $3 $R7
      ${EndIf}
      IntOp $3 $7 * 2
      IntOp $4 $9 - $3
      IntOp $3 $8 - $3
      !insertmacro UI_FILL_ROUND "${UN}" $R4 $7 $7 $3 $4 $R8 $R5
  ${EndSelect}

  ; The text, by GDI, so it looks like the text of the labels.
  StrCpy $4 $UiFontButton
  ${If} $0 == "quiet"
  ${OrIf} $0 == "options"
  ${OrIf} $0 == "switch"
    StrCpy $4 $UiFontBody
  ${ElseIf} $0 == "small"
    StrCpy $4 $UiFontSmall
  ${EndIf}
  StrCpy $6 0x20825 ; DT_CENTER|DT_VCENTER|DT_SINGLELINE|DT_NOPREFIX|DT_RTLREADING
  StrCpy $2 0
  StrCpy $3 $8
  ${If} $0 == "options"
    ; text and arrow are centred together
    Push $R0
    Push $4
    Call ${UN}UiTextWidth
    Pop $R8
    !insertmacro UI_PX $R9 17
    IntOp $2 $8 - $R8
    IntOp $2 $2 - $R9
    IntOp $2 $2 / 2 ; left edge of the arrow
    Push $R4
    Push $2
    Push $9
    Push $R6
    Call ${UN}UiDrawArrow
    IntOp $2 $2 + $R9
    IntOp $3 $2 + $R8
  ${ElseIf} $0 == "switch"
    StrCpy $6 0x20826 ; right
    !insertmacro UI_PX $R9 6
    IntOp $3 $8 - $R9
  ${EndIf}
  System::Call 'gdiplus::GdipDeleteGraphics(p R4)'

  ${If} $R0 != ""
    System::Call 'gdi32::SetBkMode(p R1, i 1)'
    System::Call 'gdi32::SetTextColor(p R1, i R6)'
    System::Call 'gdi32::SelectObject(p R1, p r4) p .R5'
    System::Call '*(i r2, i 0, i r3, i r9) p .r7'
    System::Call 'user32::DrawTextW(p R1, w R0, i -1, p r7, i r6)'
    System::Free $7
    System::Call 'gdi32::SelectObject(p R1, p R5)'
  ${EndIf}

  System::Call 'gdi32::BitBlt(p r5, i 0, i 0, i r8, i r9, p R1, i 0, i 0, i 0x00CC0020)'
  System::Call 'gdi32::SelectObject(p R1, p R3) p .R2'
  System::Call 'gdi32::DeleteObject(p R2)'
  System::Call 'gdi32::DeleteDC(p R1)'
  System::Store L
  ${NSD_Return} 4 ; CDRF_SKIPDEFAULT
FunctionEnd

; Stack: graphics, left edge, height of the control, colour as 0x00BBGGRR.
Function ${UN}UiDrawArrow
  System::Store S
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  ; 0x00BBGGRR -> 0xFFRRGGBB (the greys used here only differ in blue)
  IntOp $5 $4 & 0xFF
  IntOp $5 $5 << 16
  IntOp $6 $4 & 0xFF00
  IntOp $5 $5 | $6
  IntOp $6 $4 >> 16
  IntOp $6 $6 & 0xFF
  IntOp $5 $5 | $6
  IntOp $5 $5 | 0xFF000000
  !insertmacro UI_PX $6 5 ; half its width
  !insertmacro UI_PX $7 5 ; its height
  IntOp $8 $3 - $7
  IntOp $8 $8 / 2 ; top
  !insertmacro UI_PX $9 1
  IntOp $8 $8 + $9
  IntOp $7 $7 + $8 ; bottom
  ${If} $UiExpanded = 1
    StrCpy $9 $7
    StrCpy $7 $8
    StrCpy $8 $9
  ${EndIf}
  IntOp $2 $2 + 1
  IntOp $R0 $2 + $6
  IntOp $R1 $R0 + $6
  System::Call '*(i r2, i r8, i R0, i r7, i R1, i r8) p .R2'
  ; the pen's width is a float; 1.75 pixels at 100 %
  IntOp $R3 $UiDpi * 7
  IntOp $R3 $R3 + 192
  IntOp $R3 $R3 / 384
  System::Call 'oleaut32::VarR4FromI4(i R3, *i .R4)'
  System::Call 'gdiplus::GdipCreatePen1(i r5, i R4, i 2, *p .R5)'
  System::Call 'gdiplus::GdipSetPenLineCap197819(p R5, i 2, i 2, i 0)'
  System::Call 'gdiplus::GdipSetPenLineJoin(p R5, i 2)'
  System::Call 'gdiplus::GdipDrawLinesI(p r1, p R5, p R2, i 3)'
  System::Call 'gdiplus::GdipDeletePen(p R5)'
  System::Free $R2
  System::Store L
FunctionEnd

; Stack: control, graphics, height of the control, focus shown.
Function ${UN}UiDrawSwitch
  System::Store S
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  SendMessage $1 ${BM_GETCHECK} 0 0 $5
  !insertmacro UI_PX $6 40 ; size of the pill
  !insertmacro UI_PX $7 22
  !insertmacro UI_PX $8 5  ; left edge
  IntOp $9 $3 - $7
  IntOp $9 $9 / 2
  IntOp $R0 $7 / 2
  ${If} $4 = 1
    !insertmacro UI_PX $R1 2
    IntOp $R2 $R1 * 2
    IntOp $R3 $8 - $R2
    IntOp $R4 $9 - $R2
    IntOp $R5 $R2 * 2
    IntOp $R6 $6 + $R5
    IntOp $R7 $7 + $R5
    IntOp $R8 $R0 + $R2
    !insertmacro UI_FILL_ROUND "${UN}" $2 $R3 $R4 $R6 $R7 $R8 0xFF${UI_INK}
    IntOp $R3 $R3 + $R1
    IntOp $R4 $R4 + $R1
    IntOp $R6 $R6 - $R2
    IntOp $R7 $R7 - $R2
    IntOp $R8 $R8 - $R1
    !insertmacro UI_FILL_ROUND "${UN}" $2 $R3 $R4 $R6 $R7 $R8 0xFF${UI_CARD}
  ${EndIf}
  !insertmacro UI_PX $R1 3 ; between the knob and the edge
  IntOp $R2 $R1 * 2
  IntOp $R2 $7 - $R2 ; knob
  IntOp $R3 $R2 / 2
  IntOp $R4 $9 + $R1
  ${If} $5 = 1
    !insertmacro UI_FILL_ROUND "${UN}" $2 $8 $9 $6 $7 $R0 0xFF${UI_ACCENT}
    ; right to left: on is on the left
    IntOp $R5 $8 + $R1
  ${Else}
    !insertmacro UI_FILL_ROUND "${UN}" $2 $8 $9 $6 $7 $R0 0xFF3E3E44
    IntOp $R5 $8 + $6
    IntOp $R5 $R5 - $R1
    IntOp $R5 $R5 - $R2
  ${EndIf}
  !insertmacro UI_FILL_ROUND "${UN}" $2 $R5 $R4 $R2 $R2 $R3 0xFFFFFFFF
  System::Store L
FunctionEnd

; --- the progress page -------------------------------------------------------

; Turns NSIS' own page (text, bar, list of details) into a title, a line of
; text and a thin bar. Stack: title, line.
Function ${UN}UiProgress
  System::Store S
  Pop $1
  Pop $0
  Call ${UN}UiHideNative
  FindWindow $UiPage "#32770" "" $HWNDPARENT
  SetCtlColors $UiPage "" ${UI_BLACK}
  System::Call 'user32::SetDialogDpiChangeBehavior(p $UiPage, i 1, i 1)'
  GetDlgItem $2 $UiPage 1006 ; text
  ShowWindow $2 ${SW_HIDE}
  GetDlgItem $2 $UiPage 1016 ; list
  ShowWindow $2 ${SW_HIDE}
  GetDlgItem $2 $UiPage 1027 ; "show details"
  ShowWindow $2 ${SW_HIDE}

  System::Call 'user32::CreateWindowExW(i ${UI_RTL}, w "STATIC", w r0, i 0x54000081, i 0, i 0, i 0, i 0, p $UiPage, p 0, p 0, p 0) p .r3'
  System::Call 'user32::CreateWindowExW(i ${UI_RTL}, w "STATIC", w r1, i 0x54000081, i 0, i 0, i 0, i 0, p $UiPage, p 0, p 0, p 0) p .r4'
  StrCpy $UiTitle $3
  StrCpy $UiSub $4
  SetCtlColors $UiTitle ${UI_INK} ${UI_BLACK}
  SetCtlColors $UiSub ${UI_MUTED} ${UI_BLACK}

  Call ${UN}UiCheckDpi
  Pop $2
  Call ${UN}UiSizeWindow
  Call ${UN}UiPlaceTitle

  ; Without a theme the bar takes our colours. Its frame falls outside the
  ; region that is left of it.
  GetDlgItem $2 $UiPage 1004
  System::Call 'uxtheme::SetWindowTheme(p r2, w " ", w " ")'
  System::Call 'user32::GetWindowLongW(p r2, i -16) i .r3'
  IntOp $3 $3 & 0xFF7FFFFF ; WS_BORDER
  System::Call 'user32::SetWindowLongW(p r2, i -16, i r3)'
  System::Call 'user32::SetWindowLongW(p r2, i -20, i 0)'
  SendMessage $2 0x409 0 0x005CA2F4 ; PBM_SETBARCOLOR
  SendMessage $2 0x2001 0 0x002A2626 ; PBM_SETBKCOLOR
  !insertmacro UI_PX $3 4   ; thickness
  !insertmacro UI_PX $4 320 ; length
  !insertmacro UI_PX $5 ${UI_W}
  IntOp $5 $5 - $4
  IntOp $5 $5 / 2
  !insertmacro UI_PX $6 92
  IntOp $5 $5 - 3
  IntOp $6 $6 - 3
  IntOp $7 $4 + 6
  IntOp $8 $3 + 6
  System::Call 'user32::SetWindowPos(p r2, p 0, i r5, i r6, i r7, i r8, i 0x34)'
  IntOp $7 $4 + 4
  IntOp $8 $3 + 4
  System::Call 'gdi32::CreateRoundRectRgn(i 3, i 3, i r7, i r8, i r3, i r3) p .r9'
  System::Call 'user32::SetWindowRgn(p r2, p r9, i 1)'
  System::Store L
FunctionEnd

; When the work was cut short: say why, show the details, and offer to close.
; Stack: title, line for when the reason is about a
; file: a path is hard to read inside an Arabic sentence, and is in the details.
Function ${UN}UiFailed
  System::Store S
  Pop $4
  Pop $0
  !insertmacro UI_SETTEXT $UiTitle $0
  GetDlgItem $1 $UiPage 1006
  System::Call 'user32::GetWindowTextW(p r1, w .r2, i 1024)'
  StrCpy $5 0
  ${Do}
    StrCpy $6 $2 2 $5
    ${If} $6 == ":\"
    ${OrIf} $2 == ""
      StrCpy $2 $4
      ${ExitDo}
    ${EndIf}
    IntOp $5 $5 + 1
  ${LoopUntil} $6 == ""
  !insertmacro UI_SETTEXT $UiSub $2
  SetCtlColors $UiSub ${UI_WARN} ${UI_BLACK}
  System::Call 'user32::InvalidateRect(p $UiSub, p 0, i 1)'
  GetDlgItem $1 $UiPage 1004
  ShowWindow $1 ${SW_HIDE}

  StrCpy $UiClientH 520
  Call ${UN}UiSizeWindow
  !insertmacro UI_PLACE $UiSub 40 38 480 44 ; room for two lines
  ; Leave a strip under the page for the button
  IntOp $3 ${UI_TOP} - $UiShift
  !insertmacro UI_PX $3 $3
  !insertmacro UI_PX $4 ${UI_W}
  !insertmacro UI_PX $5 270
  System::Call 'user32::SetWindowPos(p $UiPage, p 0, i 0, i r3, i r4, i r5, i 0x14)'
  GetDlgItem $1 $UiPage 1016
  System::Call 'uxtheme::#133(p r1, i 1)'
  System::Call 'uxtheme::SetWindowTheme(p r1, w "DarkMode_Explorer", p 0)'
  System::Call 'user32::GetWindowLongW(p r1, i -20) i .r2'
  IntOp $2 $2 & 0xFFFFFDFF ; WS_EX_CLIENTEDGE
  System::Call 'user32::SetWindowLongW(p r1, i -20, i r2)'
  SendMessage $1 0x1001 0 0x00141212 ; background, behind text, text
  SendMessage $1 0x1026 0 0x00141212
  SendMessage $1 0x1024 0 0x00A8A1A1
  !insertmacro UI_SETFONT $1 $UiFontSmall
  !insertmacro UI_PLACE $1 40 94 480 166
  SendMessage $1 0x101E 0 -2 ; its column is as wide as the list
  System::Call 'user32::SetWindowPos(p r1, p 0, i 0, i 0, i 0, i 0, i 0x37)'
  ; Round corners, and without the line that ends the column on the left
  !insertmacro UI_PX $6 480
  !insertmacro UI_PX $7 166
  !insertmacro UI_PX $8 16
  System::Call 'gdi32::CreateRoundRectRgn(i 2, i 0, i r6, i r7, i r8, i r8) p .r9'
  System::Call 'user32::SetWindowRgn(p r1, p r9, i 1)'
  ShowWindow $1 ${SW_SHOW}

  ; One of our own buttons, on a page of its own under the details. It stands
  ; for the window's Cancel button, which ends a failed run.
  nsDialogs::Create 1018
  Pop $2
  SetCtlColors $2 "" ${UI_BLACK}
  !insertmacro UI_BUTTON "${UN}" $1 "neutral" "$(uiClose)" ${WS_TABSTOP} ${UN}UiFailedClose
  !insertmacro UI_PLACE $1 187 4 186 50
  IntOp $3 $3 + $5
  !insertmacro UI_PX $5 72
  System::Call 'user32::SetWindowPos(p r2, p 0, i 0, i r3, i r4, i r5, i 0x54)'
  System::Store L
FunctionEnd

Function ${UN}UiFailedClose
  Pop $0
  System::Call 'user32::PostMessageW(p $HWNDPARENT, i ${WM_COMMAND}, p 2, p 0)'
FunctionEnd

!macroend

!insertmacro UI_FUNCTIONS ""
!insertmacro UI_FUNCTIONS "un."
