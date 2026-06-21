"""Entrypoint da API HomeCare Manager (FastAPI).

Rodar em desenvolvimento:
    uvicorn main:app --reload
Documentação interativa: http://localhost:8000/docs
"""

from fastapi import APIRouter, Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from auth.dependencies import get_current_user
from auth.router import router as auth_router
from models.usuario import Usuario
from routers import (
    alertas,
    apoio,
    compras,
    dashboard,
    estoque,
    fornecedores,
    locais,
    lotes,
    nfe,
    pacientes,
    produtos,
    requisicoes,
    usuarios,
    ws,
)
from schemas.auth import UsuarioAutenticado

app = FastAPI(
    title="HomeCare Manager API",
    description="Gestão de medicamentos e estoque para serviços de Home Care.",
    version="0.1.0",
)

# CORS liberado para desenvolvimento do frontend (ajustar origens em produção).
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Todas as rotas de negócio sob /api/v1.
api = APIRouter(prefix="/api/v1")
api.include_router(auth_router)
api.include_router(usuarios.router)
api.include_router(fornecedores.router)
api.include_router(pacientes.router)
api.include_router(produtos.router)
api.include_router(locais.router)
api.include_router(apoio.router)
api.include_router(lotes.router)
api.include_router(estoque.router)
api.include_router(nfe.router)
api.include_router(requisicoes.router)
api.include_router(alertas.router)
api.include_router(dashboard.router)
api.include_router(compras.router)
api.include_router(ws.router)


@api.get("/me", response_model=UsuarioAutenticado, tags=["Autenticação"])
def quem_sou_eu(usuario: Usuario = Depends(get_current_user)):
    """Retorna os dados do usuário autenticado (valida o token)."""
    return UsuarioAutenticado(
        usuId=usuario.usuId,
        usuNome=usuario.usuNome,
        usuEmail=usuario.usuEmail,
        perfil=usuario.usuPerfil,
    )


app.include_router(api)


@app.get("/health", tags=["Infra"])
def health():
    """Healthcheck simples (não toca no banco)."""
    return {"status": "ok"}
