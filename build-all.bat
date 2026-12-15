@echo off
rem Rebuilds the Windows app (dist\AD-VENTURE-win32-x64) and the Android APK (dist\AD-VENTURE.apk).
cd /d "%~dp0"
call npm test || goto :fail
node tools\pack-win.js || goto :fail
bash android/build.sh || goto :fail
echo.
echo All builds done. See the dist folder.
pause
exit /b 0
:fail
echo BUILD FAILED
pause
exit /b 1
