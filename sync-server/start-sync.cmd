@echo off
setlocal
set "TEMP=D:\nikayar\temp"
set "TMP=D:\nikayar\temp"
cd /d "%~dp0"
if exist "D:\nikayar\tools\node\node.exe" (
  "D:\nikayar\tools\node\node.exe" server.mjs
) else (
  node server.mjs
)
pause
