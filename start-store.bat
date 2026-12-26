@echo off
title Algofort Mobile Accessories Store
echo Starting Algofort Store Server...
echo.
echo   Storefront : http://localhost:3000/
echo   Admin Panel: http://localhost:3000/admin
echo   Default Login: admin / admin123
echo.
start "" "http://localhost:3000/"
node "%~dp0server.js"
pause
