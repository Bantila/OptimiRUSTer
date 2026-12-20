@echo off
setlocal
cd /d "%~dp0.."
if not exist ".local\tmp" mkdir ".local\tmp"
set "TEMP=%CD%\.local\tmp"
set "TMP=%TEMP%"
if exist ".local\env.cmd" call ".local\env.cmd"
cd src-tauri
cargo %*
