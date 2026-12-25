@echo off
setlocal
cd /d "%~dp0"
if not defined TANI_PYTHON set "TANI_PYTHON=%USERPROFILE%\venvs\tanitad\Scripts\python.exe"
set "TANI_REFE_MODE=reference"
if /I "%~1"=="--approximate-preview" set "TANI_REFE_MODE=preview"
echo Loading local REFe C1 in %TANI_REFE_MODE% mode on port 8787.
if /I "%TANI_REFE_MODE%"=="reference" echo Choose External - sync for native FP32 or Manual + shadow to keep driving.
echo Keep this window open while driving.
"%TANI_PYTHON%" -B tools\bridge.py --policy refe
if errorlevel 1 pause
