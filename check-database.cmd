@echo off
rem Double-click to test the Supabase password and copy the DATABASE_URL for Render.
cd /d "%~dp0server"
"%~dp0.tools\node\node.exe" scripts\check-database.mjs
echo.
pause
