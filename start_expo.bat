@echo off
title Techno Sales Mobile Expo Server
cd /d "E:\Techno School\Techno School Attendance\mobile-expo"
echo ========================================================
echo Starting Techno Sales Expo Mobile App...
echo ========================================================
echo.
echo Make sure your Android phone is on the SAME Wi-Fi network as this PC!
echo.
echo Your PC IP Address: 192.168.1.29 (or check ipconfig)
echo.
npx expo start --clear
pause
