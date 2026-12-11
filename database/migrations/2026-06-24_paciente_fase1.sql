-- Fase 1 do cadastro de paciente: novos campos no Paciente.
-- Idempotente: só adiciona a coluna se ainda não existir.
IF COL_LENGTH('dbo.Paciente', 'pacNascimento') IS NULL
    ALTER TABLE dbo.Paciente ADD pacNascimento DATE NULL;
GO
IF COL_LENGTH('dbo.Paciente', 'pacResponsavel') IS NULL
    ALTER TABLE dbo.Paciente ADD pacResponsavel NVARCHAR(150) NULL;
GO
IF COL_LENGTH('dbo.Paciente', 'pacTelefone1') IS NULL
    ALTER TABLE dbo.Paciente ADD pacTelefone1 VARCHAR(20) NULL;
GO
IF COL_LENGTH('dbo.Paciente', 'pacTelefone2') IS NULL
    ALTER TABLE dbo.Paciente ADD pacTelefone2 VARCHAR(20) NULL;
GO
