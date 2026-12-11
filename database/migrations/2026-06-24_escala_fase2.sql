-- Fase 2 do cadastro de paciente: tabela Escala (turnos do enfermeiro por dia).
-- Idempotente: só cria se a tabela ainda não existir.
IF OBJECT_ID('dbo.Escala', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Escala (
        escId          INT IDENTITY(1,1) NOT NULL,
        escPacienteId  INT               NOT NULL,
        escUsuarioId   INT               NOT NULL,
        escData        DATE              NOT NULL,
        escHoraEntrada VARCHAR(5)        NULL,
        escHoraSaida   VARCHAR(5)        NULL,
        escCriadoEm    DATETIME2         NOT NULL CONSTRAINT DF_Escala_Criado DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_Escala PRIMARY KEY (escId),
        CONSTRAINT FK_Escala_Paciente FOREIGN KEY (escPacienteId) REFERENCES dbo.Paciente(pacId),
        CONSTRAINT FK_Escala_Usuario  FOREIGN KEY (escUsuarioId)  REFERENCES dbo.Usuario(usuId),
        CONSTRAINT UQ_Escala UNIQUE (escPacienteId, escUsuarioId, escData)
    );
END
GO
