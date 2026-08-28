@echo off
chcp 65001 >nul
title HomeCare Manager - Encerrar

echo Encerrando Backend (:8000) e Frontend (:5173)...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 8000,5173 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { try { Stop-Process -Id $_ -Force -ErrorAction Stop; Write-Host ('  encerrado PID ' + $_) } catch {} }"

echo.
echo Concluido. (As janelas dos servicos podem ser fechadas manualmente.)
timeout /t 3 /nobreak >nul
