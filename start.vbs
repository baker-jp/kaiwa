' Starts Kaiwa without a terminal window. Double-click this file, or make a shortcut to it.
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Run "node src/server.cjs --open", 0, False
