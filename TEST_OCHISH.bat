@echo off
title Anatomiya Yordamchi Platformasi
chcp 65001 >nul
echo ========================================================
echo   ANATOMIYA YORDAMCHI — 2-KURS OG'ZAKI IMTIHON
echo   by Almedicus Production
echo ========================================================
echo.
echo Platforma Google Chrome yoki Microsoft Edge orqali ochilmoqda...

set "FILE_PATH=%~dp0index.html"

if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
    start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" "%FILE_PATH%"
    exit
)

if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" (
    start "" "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" "%FILE_PATH%"
    exit
)

start "" "%FILE_PATH%"
exit
