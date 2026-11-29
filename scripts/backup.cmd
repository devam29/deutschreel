@echo off
rem Weekly backup for Windows Task Scheduler. Result is appended to backup.log.
cd /d "%~dp0.."
if not exist "..\deutschreel-backups" mkdir "..\deutschreel-backups"
echo ---- %date% %time% >> "..\deutschreel-backups\backup.log"
call npm run backup >> "..\deutschreel-backups\backup.log" 2>&1
exit /b %errorlevel%
