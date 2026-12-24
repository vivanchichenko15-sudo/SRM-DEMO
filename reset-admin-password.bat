@echo off
chcp 65001 >nul
title Robotics ERP - Сброс пароля администратора
color 0E

echo.
echo ╔════════════════════════════════════════╗
echo ║   Сброс пароля администратора         ║
echo ╚════════════════════════════════════════╝
echo.
echo [INFO] Сброс пароля для: admin@robotics-erp.com
echo [INFO] Новый пароль: Admin@2026Secure!
echo.
echo [INFO] Выполнение скрипта...
echo.

cd /d "%~dp0backend"
npx ts-node scripts/reset-password.ts

echo.
echo ╔════════════════════════════════════════╗
echo ║   Готово!                             ║
echo ╠════════════════════════════════════════╣
echo ║   Email: admin@robotics-erp.com       ║
echo ║   Пароль: Admin@2026Secure!           ║
echo ╚════════════════════════════════════════╝
echo.
pause
