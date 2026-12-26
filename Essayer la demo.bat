@echo off
rem Ouvre le village avec des donnees fictives. Rien ne touche aux vraies.
cd /d "%~dp0"
set "PY=pythonw"
for /d %%D in ("%LOCALAPPDATA%\Python\pythoncore-3*") do if exist "%%D\pythonw.exe" set "PY=%%D\pythonw.exe"
start "" "%PY%" run.py --demo
