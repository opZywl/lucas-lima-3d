@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
title lucas-lima-3d
cd /d "%~dp0"

if not defined PORTA set "PORTA=5199"
set "ENDERECO=http://localhost:%PORTA%/"
for /f %%e in ('echo prompt $E^| cmd') do set "ESC=%%e"
set "VERDE=%ESC%[32m"
set "VERMELHO=%ESC%[31m"
set "CINZA=%ESC%[90m"
set "FIM=%ESC%[0m"

echo.
echo   LUCAS LIMA 3D
echo   %CINZA%portfólio em mundo aberto%FIM%
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   %VERMELHO%[x]%FIM% Node.js não encontrado. Instale a versão 22.12 ou mais nova: https://nodejs.org
  goto falhou
)
for /f "tokens=1,2 delims=." %%v in ('node -p "process.versions.node"') do (
  set "NODE=%%v.%%w"
  set /a "VERSAO=%%v*100+%%w"
)
if !VERSAO! LSS 2212 (
  echo   %VERMELHO%[x]%FIM% Node.js !NODE! é antigo demais. Instale a versão 22.12 ou mais nova: https://nodejs.org
  goto falhou
)
echo   %VERDE%[ok]%FIM% Node.js !NODE!

call :responde
if "!CODIGO!"=="200" (
  echo   %VERDE%[ok]%FIM% o mundo já está no ar
  goto abrir
)

if not exist "node_modules\three\package.json" (
  echo   %CINZA%[..]%FIM% baixando as dependências, só na primeira vez
  call npm ci --no-audit --no-fund
  if errorlevel 1 (
    echo   %VERMELHO%[x]%FIM% o npm não conseguiu baixar as dependências. Veja a mensagem acima.
    goto falhou
  )
)
echo   %VERDE%[ok]%FIM% dependências

netstat -ano | findstr /r /c:":%PORTA% .*LISTENING" >nul
if not errorlevel 1 (
  echo   %VERMELHO%[x]%FIM% a porta %PORTA% está ocupada por outro programa. Feche-o e tente de novo.
  goto falhou
)

echo   %CINZA%[..]%FIM% ligando o servidor
start "lucas-lima-3d servidor" /min cmd /c "npx vite --port %PORTA% --strictPort"
set /a TENTATIVA=0
:espera
call :responde
if "!CODIGO!"=="200" goto no_ar
set /a TENTATIVA+=1
if !TENTATIVA! GEQ 60 (
  echo   %VERMELHO%[x]%FIM% o servidor não respondeu em um minuto. Olhe a janela "lucas-lima-3d servidor".
  goto falhou
)
timeout /t 1 /nobreak >nul
goto espera

:no_ar
echo   %VERDE%[ok]%FIM% página respondendo 200

:abrir
if defined SEM_NAVEGADOR goto resumo
set "CHROME="
for %%p in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe") do if exist %%p set "CHROME=%%~p"
if defined CHROME (
  start "" "%CHROME%" "%ENDERECO%"
) else (
  echo   %VERMELHO%[x]%FIM% o Chrome não foi encontrado. Abra este endereço nele: %ENDERECO%
)

:resumo
echo.
echo   No ar: %ENDERECO%
echo   Para parar, feche a janela "lucas-lima-3d servidor".
echo.
if not defined SEM_NAVEGADOR pause
exit /b 0

:falhou
echo.
if not defined SEM_NAVEGADOR pause
exit /b 1

:responde
set "CODIGO=000"
for /f %%c in ('powershell -NoProfile -Command "try { [int](Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 '%ENDERECO%').StatusCode } catch { 0 }"') do set "CODIGO=%%c"
exit /b 0
