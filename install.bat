@echo off
echo ========================================
echo QuantAlpha Trading Bot - Installation
echo ========================================
echo.

cd /d "%~dp0"

REM Check Python version
python --version | findstr "Python 3." >nul
if errorlevel 1 (
    echo ERROR: Python 3.11+ is required.
    echo Download from: https://www.python.org/downloads/
    pause
    exit /b 1
)

echo Python found!
echo.

REM Create virtual environment if it doesn't exist
if not exist "venv" (
    echo Creating virtual environment...
    python -m venv venv
    if errorlevel 1 (
        echo Failed to create virtual environment.
        pause
        exit /b 1
    )
    echo Virtual environment created.
) else (
    echo Virtual environment already exists.
)

REM Activate and upgrade pip
call venv\Scripts\activate
python -m pip install --upgrade pip

REM Install dependencies
echo Installing dependencies...
pip install -r requirements.txt

if errorlevel 1 (
    echo.
    echo ===== INSTALLATION FAILED =====
    echo Some packages may have failed to install.
    echo Try running again or check Python version.
    echo Common issues:
    echo   - Need Visual C++ Build Tools for some packages
    echo   - Node.js not installed (only needed for development)
    pause
    exit /b 1
)

echo.
echo ===== INSTALLATION SUCCESSFUL =====
echo.
echo You can now run the web app using:
echo   start.bat
echo.
echo Or manually:
echo   venv\Scripts\activate
echo   python backend\main.py
echo.
pause
