; LostSky Client installer: black look, friendlier text, optional data wipe on uninstall.
; If the installer ever fails to compile because of this file, delete it (and the "include" line in package.json)
; and you get the plain default wizard with the same sidebar / header pictures.

!macro customHeader
  !ifdef MUI_BGCOLOR
    !undef MUI_BGCOLOR
  !endif
  !ifdef MUI_TEXTCOLOR
    !undef MUI_TEXTCOLOR
  !endif
  !define MUI_BGCOLOR 000000
  !define MUI_TEXTCOLOR FAFAFA

  !define MUI_WELCOMEPAGE_TITLE "Welcome to LostSky Client"
  !define MUI_WELCOMEPAGE_TEXT "This wizard installs LostSky Client on your computer.$\r$\n$\r$\nClose the launcher if it is running, then click Next to continue."
  !define MUI_FINISHPAGE_TITLE "LostSky Client is ready"
  !define MUI_FINISHPAGE_TEXT "Setup has finished installing LostSky Client.$\r$\n$\r$\nA shortcut was added to your desktop and Start menu."

  BrandingText "LostSky Client"
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also delete your launcher data?$\r$\n$\r$\nThis removes accounts, settings, installations, worlds and downloaded game files.$\r$\n$\r$\nChoose No to keep them (recommended if you plan to reinstall)." /SD IDNO IDNO lostsky_keep_data
      RMDir /r "$APPDATA\lostsky-client"
    lostsky_keep_data:
  ${endIf}
!macroend
