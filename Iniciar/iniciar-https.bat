@echo off
chcp 65001 >nul
title HomeCare Manager - Inicializacao (HTTPS p/ camera no celular)

rem ===================================================================
rem  Igual ao iniciar.bat, porem o FRONTEND sobe em HTTPS (dev:https).
rem  Necessario para o LEITOR DE CODIGO DE BARRAS funcionar no celular,
rem  pois a camera so e liberada pelo navegador em contexto seguro.
rem  O certificado e autoassinado: aceite o aviso de seguranca no
rem  navegador do aparelho na primeira vez.
rem ===================================================================

pushd "%~dp0.."
set "RAIZ=%CD%"
popd

for /f "delims=" %%i in ('powershell -NoProfile -Command "(Get-NetIPConfiguration).Where({$_.IPv4DefaultGateway -ne $null})[0].IPv4Address.IPAddress"') do set "IPLAN=%%i"
if not defined IPLAN set "IPLAN=SEU-IP"

echo ===================================================
echo   HomeCare Manager - HTTPS (camera no celular)
echo   Projeto: %RAIZ%
echo   IP nesta rede: %IPLAN%
echo ===================================================
echo.

if not exist "%RAIZ%\backend\main.py" (
  echo [ERRO] Nao encontrei "%RAIZ%\backend\main.py".
  pause
  exit /b 1
)

if not exist "%RAIZ%\frontend\node_modules" (
  echo [setup] Instalando dependencias do frontend ^(npm install^)...
  pushd "%RAIZ%\frontend"
  call npm install
  popd
  echo.
)

echo [1/2] Iniciando BACKEND   -^> http://localhost:8000/docs
start "HomeCare Backend" /D "%RAIZ%\backend" cmd /k python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload

echo [2/2] Iniciando FRONTEND  -^> https://localhost:5173  (HTTPS)
start "HomeCare Frontend (HTTPS)" /D "%RAIZ%\frontend" cmd /k npm run dev:https

timeout /t 6 /nobreak >nul
start "" https://localhost:5173

echo.
echo Tudo iniciado em HTTPS!
echo.
echo   NESTE COMPUTADOR:  https://localhost:5173
echo.
echo   NO CELULAR (mesma rede):  https://%IPLAN%:5173
echo     -^> O navegador vai avisar que o certificado nao e confiavel.
echo        Toque em "Avancado" e "Continuar/Prosseguir" para aceitar.
echo        Depois, permita o acesso a camera quando solicitado.
echo.
echo   Se nao abrir em outro dispositivo, rode UMA VEZ (como Administrador)
echo   o arquivo  Iniciar\liberar-rede.bat  para liberar no firewall.
echo.
pause
