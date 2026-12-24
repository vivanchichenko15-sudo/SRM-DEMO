@echo off
chcp 65001 >nul
title Robotics ERP - Остановка системы
color 0C

echo.
echo ╔════════════════════════════════════════╗
echo ║   Robotics ERP - Остановка системы    ║
echo ╚════════════════════════════════════════╝
echo.

echo [INFO] Остановка Backend сервера...
taskkill /FI "WINDOWTITLE eq Robotics ERP - Backend*" /T /F >nul 2>&1
echo [OK] Backend остановлен

echo.
echo [INFO] Остановка Frontend сервера...
taskkill /FI "WINDOWTITLE eq Robotics ERP - Frontend*" /T /F >nul 2>&1
echo [OK] Frontend остановлен

echo.
echo ╔════════════════════════════════════════╗
echo ║   Система остановлена                 ║
echo ╚════════════════════════════════════════╝
echo.
pause
