@echo off
chcp 65001 >nul
title Robotics ERP - Backend Server
color 0A

echo.
echo ========================================
echo   Robotics ERP - Backend Server
echo ========================================
echo.

REM Переход в папку backend
cd /d "%~dp0backend"

echo [INFO] Запуск backend сервера...
echo [INFO] Порт: 4000
echo [INFO] Swagger: http://localhost:4000/api/docs
echo.
echo ========================================
echo.

REM Запуск backend
npm run start:dev

pause
