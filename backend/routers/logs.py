"""Consulta do log de auditoria (somente Administrador)."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from auth.dependencies import require_perfil
from core.database import get_db
from models.acesso import LogAtividade
from models.enums import Perfil
from models.usuario import Usuario

router = APIRouter(prefix="/logs", tags=["Log de atividades"])


@router.get("", dependencies=[Depends(require_perfil(Perfil.ADMINISTRADOR))])
def listar(usuario_id: int | None = None, limite: int = 200, db: Session = Depends(get_db)):
    query = (
        db.query(LogAtividade, Usuario.usuNome)
        .outerjoin(Usuario, Usuario.usuId == LogAtividade.logUsuarioId)
    )
    if usuario_id:
        query = query.filter(LogAtividade.logUsuarioId == usuario_id)
    linhas = query.order_by(LogAtividade.logId.desc()).limit(limite).all()
    return [
        {
            "logId": log.logId,
            "usuario": nome,
            "metodo": log.logMetodo,
            "caminho": log.logCaminho,
            "status": log.logStatus,
            "dataHora": str(log.logDataHora),
        }
        for log, nome in linhas
    ]
