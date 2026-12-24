@echo off
chcp 65001 >nul
title Robotics ERP - Создание администратора
color 0A

echo.
echo ╔════════════════════════════════════════╗
echo ║   Создание нового администратора      ║
echo ╚════════════════════════════════════════╝
echo.
echo [INFO] Создание администратора:
echo [INFO] Email: admin@robotics-erp.com
echo [INFO] Пароль: Admin@2026Secure!
echo [INFO] Имя: Администратор Системы
echo [INFO] Роль: admin
echo.
echo [INFO] Выполнение скрипта...
echo.

cd /d "%~dp0backend"
npx ts-node scripts/create-admin.ts

echo.
echo ╔════════════════════════════════════════╗
echo ║   Готово!                             ║
echo ╠════════════════════════════════════════╣
echo ║   Email: admin@robotics-erp.com       ║
echo ║   Пароль: Admin@2026Secure!           ║
echo ╚════════════════════════════════════════╝
echo.
pause
