-- =====================================================================
-- Atualização de banco EXISTENTE — confiabilidade de estoque e alertas
-- Data: 2026-08-28
-- =====================================================================
--
-- Para que serve
-- --------------
-- O `database/schema.sql` é a fonte da verdade do modelo, mas ele começa com
-- DROP TABLE ... CASCADE: aplicá-lo a um banco em uso APAGA TODOS OS DADOS.
-- Este script traz um banco já existente para o schema novo sem perder nada.
--
-- Use `schema.sql` para criar banco do zero. Use ESTE arquivo para atualizar
-- um banco que já tem dados (desenvolvimento, homologação, produção).
--
-- Como rodar
-- ----------
--   psql -U postgres -d homecare -f database/atualizacoes/2026-08-28-confiabilidade-estoque.sql
--
-- É idempotente: rodar duas vezes não causa erro nem duplica nada.
--
-- O que muda
-- ----------
--   1. Coluna "Requisicao"."reqCoberturaDias" — dias que o envio precisa cobrir.
--      Sem ela, o ORM seleciona uma coluna inexistente e TODA consulta de
--      requisição falha com erro 500.
--   2. CHECK constraints de "Local" e "Movimentacao" passam a aceitar 'BLOQUEIO'.
--   3. Local global 'Quarentena' — destino dos lotes vencidos bloqueados.
--      Sem ele, `estoque_service.local_quarentena` levanta EstoqueError.
--
-- Nada é apagado e nenhuma linha existente é alterada.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. Cobertura de validade na requisição
-- ---------------------------------------------------------------------
ALTER TABLE "Requisicao"
    ADD COLUMN IF NOT EXISTS "reqCoberturaDias" INT NULL;

COMMENT ON COLUMN "Requisicao"."reqCoberturaDias" IS
    'Dias que o envio precisa cobrir (kit ou prescrição). NULL = sem exigência.';

-- ---------------------------------------------------------------------
-- 2. Tipo 'BLOQUEIO' nas CHECK constraints
-- ---------------------------------------------------------------------
-- Local: o almoxarifado de quarentena é do tipo BLOQUEIO e, como o CENTRAL,
-- não pertence a paciente nenhum.
ALTER TABLE "Local" DROP CONSTRAINT IF EXISTS "CK_Local_Tipo";
ALTER TABLE "Local" ADD CONSTRAINT "CK_Local_Tipo"
    CHECK ("locTipo" IN ('CENTRAL', 'SATELITE', 'BLOQUEIO'));

-- Atenção: antes desta entrega a constraint se chamava "CK_Local_PacienteCoerente".
-- Um banco existente ainda carrega o nome antigo; sem derrubá-lo aqui, a regra
-- velha sobrevive, o INSERT da Quarentena a viola e a transação inteira aborta
-- (o COMMIT vira ROLLBACK e "reqCoberturaDias" também se perde).
ALTER TABLE "Local" DROP CONSTRAINT IF EXISTS "CK_Local_PacienteCoerente";
ALTER TABLE "Local" DROP CONSTRAINT IF EXISTS "CK_Local_PacienteId";
ALTER TABLE "Local" ADD CONSTRAINT "CK_Local_PacienteId" CHECK (
    ("locTipo" = 'SATELITE' AND "locPacienteId" IS NOT NULL) OR
    ("locTipo" IN ('CENTRAL', 'BLOQUEIO') AND "locPacienteId" IS NULL)
);

-- Movimentação: o envio para quarentena é registrado com movTipo = 'BLOQUEIO',
-- para se distinguir de uma transferência comum no extrato do produto.
ALTER TABLE "Movimentacao" DROP CONSTRAINT IF EXISTS "CK_Movimentacao_Tipo";
ALTER TABLE "Movimentacao" ADD CONSTRAINT "CK_Movimentacao_Tipo"
    CHECK ("movTipo" IN ('ENTRADA', 'SAIDA', 'TRANSFERENCIA', 'BAIXA', 'AJUSTE', 'PERDA', 'BLOQUEIO'));

-- ---------------------------------------------------------------------
-- 3. Local global de quarentena
-- ---------------------------------------------------------------------
INSERT INTO "Local" ("locNome", "locTipo", "locPacienteId")
SELECT 'Quarentena', 'BLOQUEIO', NULL
WHERE NOT EXISTS (
    SELECT 1 FROM "Local" WHERE "locTipo" = 'BLOQUEIO'
);

COMMIT;

-- ---------------------------------------------------------------------
-- Conferência — deve devolver três linhas com "ok"
-- ---------------------------------------------------------------------
SELECT 'coluna reqCoberturaDias' AS item,
       CASE WHEN EXISTS (
           SELECT 1 FROM information_schema.columns
           WHERE table_name = 'Requisicao' AND column_name = 'reqCoberturaDias'
       ) THEN 'ok' ELSE 'FALTANDO' END AS situacao
UNION ALL
SELECT 'CHECK aceita BLOQUEIO',
       CASE WHEN (
           SELECT pg_get_constraintdef(oid) FROM pg_constraint
           WHERE conname = 'CK_Movimentacao_Tipo'
       ) LIKE '%BLOQUEIO%' THEN 'ok' ELSE 'FALTANDO' END
UNION ALL
SELECT 'Local Quarentena',
       CASE WHEN EXISTS (
           SELECT 1 FROM "Local" WHERE "locTipo" = 'BLOQUEIO'
       ) THEN 'ok' ELSE 'FALTANDO' END;
