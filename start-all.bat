@echo off
chcp 65001 >nul
title Robotics ERP - Запуск системы
color 0E

echo.
echo ╔════════════════════════════════════════╗
echo ║   Robotics ERP - Запуск системы       ║
echo ╚════════════════════════════════════════╝
echo.
echo [INFO] Проверка PostgreSQL...
echo.

REM Проверка запущен ли PostgreSQL
sc query postgresql-x64-17 | find "RUNNING" >nul
if %errorlevel% neq 0 (
    echo [WARNING] PostgreSQL не запущен!
    echo [INFO] Запуск PostgreSQL...
    net start postgresql-x64-17
    timeout /t 3 /nobreak >nul
    echo [OK] PostgreSQL запущен
) else (
    echo [OK] PostgreSQL уже запущен
)

echo.
echo [INFO] Запуск Backend сервера...
start "Robotics ERP - Backend" cmd /k "cd /d %~dp0backend && npm run start:dev"

echo.
echo [INFO] Ожидание запуска Backend (10 секунд)...
timeout /t 10 /nobreak >nul

echo.
echo [INFO] Запуск Frontend сервера...
start "Robotics ERP - Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo [INFO] Ожидание запуска Frontend (5 секунд)...
timeout /t 5 /nobreak >nul

echo.
echo [INFO] Открытие браузера...
start http://localhost:3000

echo.
echo ╔════════════════════════════════════════╗
echo ║   Система запущена успешно!           ║
echo ╠════════════════════════════════════════╣
echo ║   Frontend: http://localhost:3000      ║
echo ║   Backend:  http://localhost:4000      ║
echo ║   Swagger:  http://localhost:4000/api/docs ║
echo ╚════════════════════════════════════════╝
echo.
echo [INFO] Не закрывайте окна Backend и Frontend!
echo.
pause
