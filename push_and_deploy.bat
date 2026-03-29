@echo off
echo ============================================
echo QuantAlpha - Push to GitHub & Deploy to Render
echo ============================================
echo.

REM Check if git is installed
git --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Git is not installed.
    echo Download from: https://git-scm.com/downloads
    pause
    exit /b 1
)

cd /d "%~dp0"

REM Get GitHub username
set /p GITHUB_USER="Enter your GitHub username: "
if "%GITHUB_USER%"=="" (
    echo Please provide a GitHub username.
    pause
    exit /b 1
)

set REPO_NAME=quantalpha-trading
set REPO_URL=https://github.com/%GITHUB_USER%/%REPO_NAME%.git

echo.
echo ============================================
echo Step 1: Initialize Git Repository
echo ============================================
echo.

git init
if errorlevel 1 (
    echo Failed to initialize git repository.
    pause
    exit /b 1
)

git add .
git commit -m "Deploy QuantAlpha Trading Bot Web App"

echo.
echo ============================================
echo Step 2: Create GitHub Repository
echo ============================================
echo.
echo You need to create a new repository on GitHub:
echo.
echo 1. Go to: https://github.com/new
echo 2. Repository name: %REPO_NAME%
echo 3. Keep it PUBLIC (or PRIVATE if you prefer)
echo 4. DO NOT check "Add a README file"
echo 5. DO NOT add .gitignore or license
echo 6. Click "Create repository"
echo.
echo After creating, COPY the repository URL (like the one above).
echo.
set /p CONFIRM="Have you created the repository? (yes/no): "

if /i not "%CONFIRM%"=="yes" (
    echo Please create the repository first.
    pause
    exit /b 1
)

echo.
echo Adding remote and pushing...
git remote add origin %REPO_URL%
git branch -M main

echo.
echo ============================================
echo Step 3: Push to GitHub
echo ============================================
echo.

git push -u origin main

if errorlevel 1 (
    echo.
    echo ERROR: Failed to push to GitHub.
    echo Possible reasons:
    echo   - Authentication failed (need to set up SSH or PAT)
    echo   - Repository doesn't exist
    echo.
    echo You may need to:
    echo   1. Set up GitHub authentication:
    echo      https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/creating-a-personal-access-token
    echo   2. Or use SSH keys
    echo.
    echo After fixing, run this script again.
    pause
    exit /b 1
)

echo.
echo ============================================
echo Step 4: Deploy to Render.com
echo ============================================
echo.
echo SUCCESS! Code pushed to GitHub.
echo.
echo Now deploy to Render.com:
echo.
echo 1. Go to https://render.com/dashboard
echo 2. Click "New +" ^> "Web Service"
echo 3. Connect your GitHub account
echo 4. Select repository: %REPO_NAME%
echo 5. Configure:
echo    • Name: %REPO_NAME%
echo    • Environment: Python 3
echo    • Build Command:
echo        python -m pip install --upgrade pip ^&^& pip install -r requirements.txt
echo    • Start Command: python unified_server.py
echo    • Plan: Free
echo 6. Click "Create Web Service"
echo.
echo Wait 5-10 minutes for deployment.
echo.
echo Your app will be at:
echo   https://%REPO_NAME%.onrender.com
echo.
echo ============================================
echo All done! Check DEPLOY.md for more details.
echo ============================================
echo.
pause
