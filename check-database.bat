@echo off
chcp 65001 >nul
title Robotics ERP - Диагностика базы данных
color 0B

echo.
echo ╔════════════════════════════════════════╗
echo ║   Диагностика базы данных             ║
echo ╚════════════════════════════════════════╝
echo.
echo [INFO] Проверка подключения к базе данных...
echo.

cd /d "%~dp0backend"
npx ts-node scripts/check-db.ts

echo.
pause
