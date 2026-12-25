@echo off
setlocal
cd /d "%~dp0"
if not exist "data\store.json" (
  echo Missing local test database: data\store.json
  pause
  exit /b 1
)
set "KEEPFIT_PULSE=0"
if not defined PHP if exist ".keepfit-php-api-test\php\php.exe" set "PHP=%CD%\.keepfit-php-api-test\php\php.exe"
if not defined PHP set "PHP=php"
echo Keepfit TEST - http://127.0.0.1:8080/
if not exist "data\sessions" mkdir "data\sessions"
"%PHP%" -d session.save_path=data/sessions -d session.name=keepfit_test -S 127.0.0.1:8080 -t public router.php
if errorlevel 1 pause
