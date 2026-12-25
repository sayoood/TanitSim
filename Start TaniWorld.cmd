@echo off
cd /d "%~dp0"
echo TaniWorld browser server. Keep this window open while driving.
node server.mjs 4173 --open
if errorlevel 1 pause
