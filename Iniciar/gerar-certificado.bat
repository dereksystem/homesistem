@echo off
chcp 65001 >nul
title HomeCare Manager - Gerar certificado HTTPS (mkcert)

rem ===================================================================
rem  Gera/atualiza o certificado HTTPS confiavel (mkcert) para o IP
rem  atual da maquina na rede. Rode quando o IP mudar (DHCP) ou na
rem  primeira configuracao. Instala a CA local no Windows.
rem ===================================================================

pushd "%~dp0.."
set "RAIZ=%CD%"
popd

set "MKCERT=%~dp0tools\mkcert.exe"
set "CERTS=%RAIZ%\frontend\certs"
set "PUBLIC=%RAIZ%\frontend\public"

rem --- Baixa o mkcert se ainda nao existir ---
if not exist "%MKCERT%" (
  echo [setup] Baixando mkcert...
  if not exist "%~dp0tools" mkdir "%~dp0tools"
  powershell -NoProfile -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri 'https://github.com/FiloSottile/mkcert/releases/download/v1.4.4/mkcert-v1.4.4-windows-amd64.exe' -OutFile '%MKCERT%' -UseBasicParsing"
)

rem --- Descobre o IP da rede ---
for /f "delims=" %%i in ('powershell -NoProfile -Command "(Get-NetIPConfiguration).Where({$_.IPv4DefaultGateway -ne $null})[0].IPv4Address.IPAddress"') do set "IPLAN=%%i"
if not defined IPLAN (
  echo [ERRO] Nao consegui descobrir o IP da rede.
  pause
  exit /b 1
)

echo ===================================================
echo   Gerando certificado para: %IPLAN%
echo ===================================================
echo.

rem --- Instala a CA local (idempotente) ---
"%MKCERT%" -install

rem --- Gera o certificado para o IP + localhost ---
if not exist "%CERTS%" mkdir "%CERTS%"
pushd "%CERTS%"
"%MKCERT%" -cert-file cert.pem -key-file key.pem %IPLAN% localhost 127.0.0.1
popd

rem --- Publica a CA publica para o celular baixar pelo navegador ---
for /f "delims=" %%c in ('"%MKCERT%" -CAROOT') do set "CAROOT=%%c"
copy /Y "%CAROOT%\rootCA.pem" "%PUBLIC%\rootCA.pem" >nul

echo.
echo Pronto! Certificado gerado em frontend\certs (cert.pem / key.pem).
echo A CA publica foi copiada para frontend\public\rootCA.pem
echo.
echo Agora suba com  Iniciar\iniciar-https.bat  e, no celular, instale a CA:
echo   acesse  https://%IPLAN%:5173/rootCA.pem  e instale o certificado.
echo.
pause
