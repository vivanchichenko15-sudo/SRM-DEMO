@echo off
chcp 65001 >nul
title Robotics ERP - Frontend Server
color 0B

echo.
echo ========================================
echo   Robotics ERP - Frontend Server
echo ========================================
echo.

REM Переход в папку frontend
cd /d "%~dp0frontend"

echo [INFO] Запуск frontend сервера...
echo [INFO] Порт: 3000
echo [INFO] Приложение: http://localhost:3000
echo.
echo ========================================
echo.

REM Запуск frontend
npm run dev

pause
