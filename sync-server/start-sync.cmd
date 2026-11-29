@echo off
setlocal
cd /d "%~dp0"
if defined NIKAYAR_NODE (
  "%NIKAYAR_NODE%" server.mjs
) else (
  node server.mjs
)
pause
