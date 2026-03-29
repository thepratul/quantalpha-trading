@echo off
echo ========================================
echo QuantAlpha Trading Bot - Web App
echo ========================================
echo.

REM Navigate to script directory
cd /d "%~dp0"

REM Check if virtual environment exists
if not exist "venv" (
    echo Creating virtual environment...
    python -m venv venv
    if errorlevel 1 (
        echo Failed to create virtual environment. Make sure Python 3.11+ is installed.
        pause
        exit /b 1
    )
)

REM Activate virtual environment
call venv\Scripts\activate

REM Install dependencies if needed
echo Checking dependencies...
pip install -q -r requirements.txt 2>nul
if errorlevel 1 (
    echo Installing dependencies (this may take a few minutes)...
    pip install -r requirements.txt
)

echo.
echo Starting QuantAlpha Web App...
echo.
echo The web interface will be available at:
echo   http://localhost:8000/app
echo.
echo Press Ctrl+C to stop the server.
echo ========================================
echo.

REM Run the application
python backend\main.py

pause
