@echo off
chcp 65001 >nul
title HomeCare Manager - Inicializacao

rem ===================================================================
rem  HomeCare Manager - inicia Backend (FastAPI) + Frontend (Vite)
rem  Coloque este .bat dentro de uma subpasta do projeto (ex.: \Iniciar).
rem ===================================================================

rem --- Raiz do projeto = pasta pai deste .bat ---
pushd "%~dp0.."
set "RAIZ=%CD%"
popd

rem --- Descobre o IP desta maquina na rede local ---
for /f "delims=" %%i in ('powershell -NoProfile -Command "(Get-NetIPConfiguration).Where({$_.IPv4DefaultGateway -ne $null})[0].IPv4Address.IPAddress"') do set "IPLAN=%%i"
if not defined IPLAN set "IPLAN=SEU-IP"

echo ===================================================
echo   HomeCare Manager - ambiente de desenvolvimento
echo   Projeto: %RAIZ%
echo   IP nesta rede: %IPLAN%
echo ===================================================
echo.

if not exist "%RAIZ%\backend\main.py" (
  echo [ERRO] Nao encontrei "%RAIZ%\backend\main.py".
  echo Verifique se este .bat esta numa subpasta do projeto.
  echo.
  pause
  exit /b 1
)

rem --- Primeira execucao: instala dependencias do frontend ---
if not exist "%RAIZ%\frontend\node_modules" (
  echo [setup] Instalando dependencias do frontend ^(npm install^)...
  pushd "%RAIZ%\frontend"
  call npm install
  popd
  echo.
)

rem --- Backend (FastAPI / uvicorn) ouvindo em toda a rede (0.0.0.0:8000) ---
echo [1/2] Iniciando BACKEND   -^> http://localhost:8000/docs
start "HomeCare Backend" /D "%RAIZ%\backend" cmd /k python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload

rem --- Frontend (Vite) exposto na rede (host:true no vite.config.js) ---
echo [2/2] Iniciando FRONTEND  -^> http://localhost:5173
start "HomeCare Frontend" /D "%RAIZ%\frontend" cmd /k npm run dev

rem --- Abre o navegador apos alguns segundos ---
timeout /t 6 /nobreak >nul
start "" http://localhost:5173

echo.
echo Tudo iniciado!
echo.
echo   NESTE COMPUTADOR:
echo     Frontend: http://localhost:5173
echo     Backend : http://localhost:8000  (docs em /docs)
echo.
echo   EM OUTROS DISPOSITIVOS DA REDE (celular/tablet/PC):
echo     Acesse:   http://%IPLAN%:5173
echo.
echo   Se nao abrir em outro dispositivo, rode UMA VEZ (como Administrador)
echo   o arquivo  Iniciar\liberar-rede.bat  para liberar no firewall.
echo.
echo Cada servico abriu em sua propria janela. Para encerrar, feche
echo as janelas "HomeCare Backend" e "HomeCare Frontend".
echo.
pause
