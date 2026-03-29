@echo off
setlocal enabledelayedexpansion

echo ============================================================
echo QuantAlpha Trading Bot - COMPLETE DEPLOYMENT AUTOMATION
echo ============================================================
echo.
echo This script will:
echo   1. Verify the code is ready
echo   2. Guide you to create a GitHub repository
echo   3. Push the code
echo   4. Guide you to deploy on Render.com
echo.
echo Press any key to continue...
pause >nul

cd /d "%~dp0"

REM ============ VERIFICATION ============
echo.
echo ============================================================
echo STEP 1: Verification
echo ============================================================
echo.

REM Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python not found. Install Python 3.11+ first.
    pause
    exit /b 1
)
echo [OK] Python found

REM Check git
git --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Git not found. Install Git first: https://git-scm.com/downloads
    pause
    exit /b 1
)
echo [OK] Git found

REM Check files
if not exist "unified_server.py" (
    echo [ERROR] unified_server.py not found!
    pause
    exit /b 1
)
echo [OK] unified_server.py found

if not exist "frontend\index.html" (
    echo [ERROR] frontend\index.html not found!
    pause
    exit /b 1
)
echo [OK] Frontend files found

if not exist "requirements.txt" (
    echo [ERROR] requirements.txt not found!
    pause
    exit /b 1
)
echo [OK] requirements.txt found

echo.
echo All checks passed!
echo.

REM ============ GITHUB SETUP ============
echo ============================================================
echo STEP 2: GitHub Setup
echo ============================================================
echo.
echo You need a GitHub account and a new repository.
echo.
set /p GITHUB_USER="Enter your GitHub username: "
if "%GITHUB_USER%"=="" (
    echo Username cannot be empty.
    pause
    exit /b 1
)

set REPO_NAME=quantalpha-trading
set FULL_REPO=https://github.com/%GITHUB_USER%/%REPO_NAME%.git

echo.
echo Repository will be: %FULL_REPO%
echo.
echo ACTION REQUIRED:
echo   1. Open your browser to: https://github.com/new
echo   2. Repository name: %REPO_NAME%
echo   3. Keep it PUBLIC (recommended) or PRIVATE
echo   4. DO NOT check "Add a README file"
echo   5. Leave .gitignore, license, etc. empty
echo   6. Click "Create repository"
echo.
echo After creating, COPY the repository URL shown (like above).
echo.
set /p DONE="Have you created the repository? Type 'yes' to continue: "

if /i not "%DONE%"=="yes" (
    echo Please create the repository and run this script again.
    pause
    exit /b 1
)

echo.
echo Adding remote and pushing code...
echo.

git remote add origin %FULL_REPO% 2>nul
if errorlevel 1 (
    echo Remote already exists or error adding. Continuing...
)

git branch -M main
git push -u origin main

if errorlevel 1 (
    echo.
    echo [ERROR] Git push failed!
    echo.
    echo Common causes:
    echo   - Not authenticated with GitHub
    echo   - SSH key not set up or PAT not configured
    echo.
    echo To fix:
    echo   1. Generate a Personal Access Token (PAT) at:
    echo      https://github.com/settings/tokens
    echo   2. Use it as password when prompted or configure remote URL:
    echo      git remote set-url origin https://<TOKEN>@github.com/USER/REPO.git
    echo.
    pause
    exit /b 1
)

echo.
echo [SUCCESS] Code pushed to GitHub!
echo.

REM Get repo URL from git remote
for /f "tokens=*" %%i in ('git remote get-url origin') do set REPO_URL=%%i

echo Your repository: %REPO_URL%
echo.

REM ============ RENDER DEPLOY ============
echo ============================================================
echo STEP 3: Deploy to Render.com
echo ============================================================
echo.
echo NOW DEPLOY TO RENDER:
echo.
echo 1. Go to: https://render.com/dashboard
echo 2. Click "New +" ^> "Web Service"
echo 3. Connect your GitHub account (if not already)
echo 4. Select repository: %REPO_NAME%
echo 5. Configure these EXACT settings:
echo.
echo    • Name: %REPO_NAME% (or anything you like)
echo    • Environment: Python 3
echo    • Build Command:
echo        python -m pip install --upgrade pip ^&^& pip install -r requirements.txt
echo    • Start Command: python unified_server.py
echo    • Plan: Free
echo    • Health Check Path: /health
echo.
echo 6. (Optional) Add Environment Variables:
echo    • PYTHONUNBUFFERED=1
echo    • PORT=8000
echo.
echo 7. Click "Create Web Service"
echo.
echo ============================================================
echo.
echo Deployment will start automatically.
echo First build takes 5-10 minutes.
echo.
echo Once deployed, you'll get a URL like:
echo   https://%REPO_NAME%.onrender.com
echo.
echo Open that URL to use your app!
echo.
echo ============================================================
echo WHAT TO EXPECT
echo ============================================================
echo.
echo • Free tier: Service sleeps after 15 min of inactivity
echo • First request after sleep: 30-60 seconds to warm up
echo • Data is stored in ephemeral disk (lost on redeploy)
echo   For persistence: add PostgreSQL on Render (free tier)
echo.
echo ============================================================
echo TROUBLESHOOTING
echo ============================================================
echo.
echo If deployment fails, check Render logs for details.
echo Common issues:
echo   • Syntax error in Python code: Check render build logs
echo   • Missing dependencies: Ensure requirements.txt is present
echo   • Import errors: Verify trading_bot modules are in parent dir
echo.
echo For detailed help, see DEPLOY.md
echo.
echo ============================================================
echo ALL DONE! Next steps: Deploy on Render.com
echo ============================================================
echo.
pause
