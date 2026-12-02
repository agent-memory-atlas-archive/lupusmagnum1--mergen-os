Set WshShell = CreateObject("WScript.Shell")
Set FSO = CreateObject("Scripting.FileSystemObject")
ScriptDir = FSO.GetParentFolderName(WScript.ScriptFullName)
TrayScript = ScriptDir & "\scripts\mergen_tray.ps1"
WshShell.CurrentDirectory = ScriptDir
WshShell.Run "powershell.exe -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & TrayScript & """", 0, False
