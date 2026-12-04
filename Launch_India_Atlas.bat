@echo off
title Bharatiya Flora, Algae, Lichen & Fungus Atlas Launcher
cd /d "%~dp0"
where python >nul 2>nul
if %errorlevel% equ 0 (
    start "" pythonw "%~dp0launcher.py"
    if %errorlevel% neq 0 python "%~dp0launcher.py"
) else (
    where py >nul 2>nul
    if %errorlevel% equ 0 (
        start "" pyw "%~dp0launcher.py"
    ) else (
        echo Python 3 was not found in PATH. Please install Python 3.8+ from https://www.python.org/
        pause
    )
)
