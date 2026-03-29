@echo off
echo ============================================
echo QuantAlpha Web App - Quick Deployment Helper
echo ============================================
echo.
echo Choose deployment option:
echo.
echo [1] Deploy to Render.com (All-in-One - RECOMMENDED)
echo [2] Deploy Split: Netlify (Frontend) + Render (Backend)
echo [3] Just show deployment instructions
echo [4] Exit
echo.
set /p choice="Enter choice (1-4): "

if "%choice%"=="1" goto render
if "%choice%"=="2" goto split
if "%choice%"=="3" goto instructions
if "%choice%"=="4" exit /b 0

:render
echo.
echo ============================================
echo Deploying to Render.com (All-in-One)
echo ============================================
echo.
echo PREREQUISITES:
echo 1. GitHub account and repository created
echo 2. Render.com account (sign up at https://render.com)
echo.
echo STEPS:
echo 1. Create a new GitHub repository
echo 2. Push this code to it:
echo.
echo    cd "%~dp0"
echo    git init
echo    git add .
echo    git commit -m "Deploy QuantAlpha"
echo    git remote add origin https://github.com/YOUR_USERNAME/quantalpha.git
echo    git push -u origin main
echo.
echo 3. Go to https://render.com/dashboard
echo 4. Click "New +" ^> "Web Service"
echo 5. Connect your GitHub repository
echo 6. Configure:
echo    - Name: quantalpha-trading
echo    - Environment: Python 3
echo    - Build Command: python -m pip install --upgrade pip ^&^& pip install -r requirements.txt
echo    - Start Command: python unified_server.py
echo    - Plan: Free
echo 7. Click "Create Web Service"
echo.
echo After deployment (5-10 mins), you'll get a URL like:
echo https://quantalpha-trading.onrender.com
echo.
pause
goto end

:split
echo.
echo ============================================
echo Split Deployment: Netlify + Render
echo ============================================
echo.
echo This creates TWO separate services:
echo  1. Backend on Render.com
echo  2. Frontend on Netlify.com
echo.
echo See DEPLOY.md for detailed step-by-step instructions.
echo.
pause
start "" "DEPLOY.md"
goto end

:instructions
echo.
echo ============================================
echo Detailed Instructions
echo ============================================
echo.
echo See DEPLOY.md for complete deployment guide.
echo.
pause
start "" "DEPLOY.md"
goto end

:end
pause
