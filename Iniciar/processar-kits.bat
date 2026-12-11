@echo off
chcp 65001 >nul
title HomeCare Manager - Processar kits agendados

rem ===================================================================
rem  Gera as requisições dos kits periódicos vencidos.
rem  Agende este .bat no Agendador de Tarefas do Windows para rodar
rem  1x por dia (ex.: todo dia às 07:00).
rem ===================================================================

pushd "%~dp0..\backend"
python processar_kits.py
set "CODIGO=%errorlevel%"
popd

rem Sem 'pause' para funcionar bem como tarefa agendada (não interativa).
exit /b %CODIGO%
