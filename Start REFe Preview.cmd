@echo off
setlocal
cd /d "%~dp0"
echo PREVIEW uses reduced resolution and BF16. Its predictions can change.
call "Start REFe.cmd" --approximate-preview
