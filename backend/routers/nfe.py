"""Importação de NF-e por upload de XML."""

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user, require_perfil
from core.database import get_db
from models.enums import Perfil
from models.usuario import Usuario
from schemas.nfe import ResumoImportacaoOut
from services import nfe_import_service
from services.nfe_import_service import NFeImportError
from utils.nfe_parser import NFeParseError

router = APIRouter(prefix="/nfe", tags=["NF-e"])

_pode_importar = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)


@router.post("/importar", response_model=ResumoImportacaoOut,
             dependencies=[Depends(_pode_importar)])
async def importar(
    arquivo: UploadFile = File(..., description="Arquivo XML da NF-e"),
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(get_current_user),
):
    """Importa o XML da NF-e: cadastra produtos/lotes e lança entradas na Central."""
    conteudo = await arquivo.read()
    try:
        resumo = nfe_import_service.importar_nfe(db, conteudo, usuario.usuId)
        db.commit()
    except (NFeParseError, NFeImportError) as e:
        db.rollback()
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e))
    except Exception:
        db.rollback()
        raise
    return resumo
