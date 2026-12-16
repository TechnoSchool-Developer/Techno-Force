@echo off
title Techno Sales Development Launcher
echo ========================================================
echo Starting Techno Sales V1.0 (Backend + Web Command Center)
echo ========================================================

start "Techno Sales Backend API" cmd /k "cd /d E:\Techno School\Techno School Attendance\backend && node dist/main.js"
start "Techno Sales Web Radar" cmd /k "cd /d E:\Techno School\Techno School Attendance\frontend && npm run start"

echo.
echo Backend running on: http://localhost:4000
echo Web Command Center running on: http://localhost:3000
echo.
pause
