-- Auditoria de exclusão de plantão (motivo). Idempotente.
IF OBJECT_ID('dbo.EscalaExclusao', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.EscalaExclusao (
        exclId          INT IDENTITY(1,1) NOT NULL,
        exclPacienteId  INT               NOT NULL,
        exclUsuarioId   INT               NOT NULL,
        exclData        DATE              NOT NULL,
        exclHoraEntrada VARCHAR(5)        NULL,
        exclHoraSaida   VARCHAR(5)        NULL,
        exclTipo        VARCHAR(10)       NULL,
        exclMotivo      NVARCHAR(300)     NULL,
        exclPorUsuarioId INT              NULL,
        exclEm          DATETIME2         NOT NULL CONSTRAINT DF_EscalaExcl_Em DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_EscalaExclusao PRIMARY KEY (exclId),
        CONSTRAINT FK_EscalaExcl_Paciente FOREIGN KEY (exclPacienteId) REFERENCES dbo.Paciente(pacId),
        CONSTRAINT FK_EscalaExcl_Usuario  FOREIGN KEY (exclUsuarioId)  REFERENCES dbo.Usuario(usuId),
        CONSTRAINT FK_EscalaExcl_Por      FOREIGN KEY (exclPorUsuarioId) REFERENCES dbo.Usuario(usuId)
    );
END
GO
