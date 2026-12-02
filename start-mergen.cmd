@echo off
rem Klasorden bagimsiz: betigin bulundugu klasorde calisir (tasinabilir kurulum).
cd /d "%~dp0"
set "NODE_EXE=node"
if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
rem Kurucunun (install.ps1) indirdigi tasinabilir Node once gelir
if exist "%~dp0runtime\node\node.exe" set "NODE_EXE=%~dp0runtime\node\node.exe"
if not exist logs mkdir logs
"%NODE_EXE%" app.js >> logs\mergen.log 2>&1
