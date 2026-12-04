@echo off
title Bharatiya Flora & Cryptogam Atlas — Direct Web Deployment Launcher
cd /d "%~dp0"
where python >nul 2>nul
if %errorlevel% equ 0 (
    python "%~dp0web_deploy_launcher.py" %*
) else (
    where py >nul 2>nul
    if %errorlevel% equ 0 (
        py "%~dp0web_deploy_launcher.py" %*
    ) else (
        echo Python 3 was not found in PATH. Please install Python 3.8+ from https://www.python.org/
        pause
    )
)
