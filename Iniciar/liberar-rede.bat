@echo off
chcp 65001 >nul
title HomeCare Manager - Liberar acesso na rede local

rem ===================================================================
rem  Libera no Firewall do Windows as portas do HomeCare para a rede
rem  local (entrada TCP 5173 = frontend, 8000 = backend/docs).
rem  Rode UMA vez. Precisa de privilegios de Administrador.
rem ===================================================================

rem --- Auto-elevacao: se nao for admin, reabre o .bat como Administrador ---
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Solicitando privilegios de Administrador...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

echo ===================================================
echo   Liberando portas do HomeCare no Firewall...
echo ===================================================
echo.

rem Remove regras antigas com o mesmo nome (evita duplicar) e recria.
netsh advfirewall firewall delete rule name="HomeCare Frontend (5173)" >nul 2>&1
netsh advfirewall firewall delete rule name="HomeCare Backend (8000)"  >nul 2>&1

netsh advfirewall firewall add rule name="HomeCare Frontend (5173)" dir=in action=allow protocol=TCP localport=5173 profile=private,domain
netsh advfirewall firewall add rule name="HomeCare Backend (8000)"  dir=in action=allow protocol=TCP localport=8000 profile=private,domain

echo.
echo Pronto! Portas 5173 e 8000 liberadas para a rede local (perfis Privado/Dominio).
echo.
echo Observacao: as regras valem para redes classificadas como "Privada".
echo Se a sua rede estiver como "Publica", mude-a para "Privada" nas
echo configuracoes de rede do Windows, ou rode este script de novo apos trocar.
echo.
pause
