@echo off
cd /d "%~dp0"
start "" /b wscript.exe //B //Nologo "%~dp0ShotFrame.vbs"
