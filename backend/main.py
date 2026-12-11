"""Entrypoint da API HomeCare Manager (FastAPI).

Rodar em desenvolvimento:
    uvicorn main:app --reload
Documentação interativa: http://localhost:8000/docs
"""

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import APIRouter, Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user
from auth.router import router as auth_router
from core.config import settings
from core.database import SessionLocal, get_db
from core.security import decodificar_token, hash_senha, verificar_senha
from models.acesso import LogAtividade
from models.usuario import Usuario
from schemas.usuario import MeUpdate, TrocaSenhaIn
from routers import (
    alertas,
    apoio,
    compras,
    dashboard,
    estoque,
    fornecedores,
    grupos_acesso,
    kits,
    locais,
    logs,
    lotes,
    nfe,
    pacientes,
    produtos,
    relatorios,
    requisicoes,
    usuarios,
    ws,
)
from schemas.auth import UsuarioAutenticado

logger = logging.getLogger("homecare.kits")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Sobe o agendador interno de kits junto com o app (substitui cron/.bat)."""
    tarefa = None
    if settings.kit_scheduler_enabled and not settings.db_name.lower().endswith("_test"):
        tarefa = asyncio.create_task(_agendador_kits())
        logger.info("Agendador de kits iniciado (intervalo %ss).", settings.kit_scheduler_intervalo_seg)
    try:
        yield
    finally:
        if tarefa is not None:
            tarefa.cancel()


app = FastAPI(
    title="HomeCare Manager API",
    description="Gestão de medicamentos e estoque para serviços de Home Care.",
    version="0.1.0",
    lifespan=lifespan,
)

# CORS liberado para desenvolvimento do frontend (ajustar origens em produção).
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_METODOS_AUDITAVEIS = {"POST", "PUT", "DELETE", "PATCH"}


@app.middleware("http")
async def auditoria(request, call_next):
    """Registra toda ação de escrita (quem, o quê, quando) na LogAtividade."""
    response = await call_next(request)
    try:
        caminho = request.url.path
        if (
            request.method in _METODOS_AUDITAVEIS
            and caminho.startswith("/api/v1")
            and "/auth/" not in caminho  # login é registrado no router (com o usuário)
        ):
            usuario_id = None
            cabecalho = request.headers.get("authorization", "")
            if cabecalho.lower().startswith("bearer "):
                try:
                    usuario_id = int(decodificar_token(cabecalho[7:]).get("sub"))
                except Exception:
                    usuario_id = None
            db = SessionLocal()
            try:
                db.add(LogAtividade(
                    logUsuarioId=usuario_id, logMetodo=request.method,
                    logCaminho=caminho[:300], logStatus=response.status_code,
                ))
                db.commit()
            finally:
                db.close()
    except Exception:
        pass  # auditoria nunca pode quebrar a requisição
    return response

# Todas as rotas de negócio sob /api/v1.
api = APIRouter(prefix="/api/v1")
api.include_router(auth_router)
api.include_router(usuarios.router)
api.include_router(fornecedores.router)
api.include_router(pacientes.router)
api.include_router(kits.router)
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
api.include_router(relatorios.router)
api.include_router(logs.router)
api.include_router(grupos_acesso.router)
api.include_router(ws.router)


_TODOS_MODULOS = ["painel", "cadastro", "estoque", "movimentacao", "relatorios", "configuracoes"]


def _modulos_do_usuario(db: Session, usuario: Usuario) -> list[str]:
    """Módulos do painel liberados: Administrador vê tudo; grupo define o resto."""
    if usuario.usuPerfil == "ADMINISTRADOR":
        return _TODOS_MODULOS
    if usuario.usuGrupoId:
        from models.acesso import GrupoAcesso

        grupo = db.get(GrupoAcesso, usuario.usuGrupoId)
        if grupo and grupo.graModulos:
            return [m for m in grupo.graModulos.split(",") if m]
    return _TODOS_MODULOS  # sem grupo: tudo visível (RBAC do backend ainda protege)


def _autenticado(db: Session, usuario: Usuario) -> UsuarioAutenticado:
    return UsuarioAutenticado(
        usuId=usuario.usuId, usuNome=usuario.usuNome, usuEmail=usuario.usuEmail,
        perfil=usuario.usuPerfil, modulos=_modulos_do_usuario(db, usuario),
    )


@api.get("/me", response_model=UsuarioAutenticado, tags=["Autenticação"])
def quem_sou_eu(db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    """Retorna os dados do usuário autenticado (valida o token)."""
    return _autenticado(db, usuario)


@api.put("/me", response_model=UsuarioAutenticado, tags=["Autenticação"])
def atualizar_perfil(dados: MeUpdate, db: Session = Depends(get_db),
                     usuario: Usuario = Depends(get_current_user)):
    """Autoatendimento: o próprio usuário edita seu nome (não o e-mail/perfil)."""
    usuario.usuNome = dados.usuNome
    db.commit()
    db.refresh(usuario)
    return _autenticado(db, usuario)


@api.post("/me/senha", status_code=status.HTTP_204_NO_CONTENT, tags=["Autenticação"])
def trocar_senha(dados: TrocaSenhaIn, db: Session = Depends(get_db),
                 usuario: Usuario = Depends(get_current_user)):
    """Autoatendimento: troca a própria senha (exige a senha atual)."""
    if not verificar_senha(dados.senha_atual, usuario.usuSenhaHash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Senha atual incorreta.")
    usuario.usuSenhaHash = hash_senha(dados.senha_nova)
    db.commit()


app.include_router(api)


@app.get("/health", tags=["Infra"])
def health():
    """Healthcheck simples (não toca no banco)."""
    return {"status": "ok"}


# --------------------------------------------------------------------------- #
# Agendador interno de Kits (substitui o cron/.bat — roda dentro do backend)
# --------------------------------------------------------------------------- #
def _processar_kits_uma_vez() -> int:
    """Gera as requisições dos kits vencidos e varre os lotes vencidos.

    Roda em thread (DB síncrono). As duas tarefas dividem o mesmo ciclo do
    agendador, mas **não** a mesma transação: o design pede que a varredura pegue
    carona no agendador, não que ela possa desfazer o trabalho dos kits.

    Numa transação só, qualquer falha da varredura descartaria as requisições de
    kit já geradas no ciclo — e o agendador engoliria tudo numa linha de log. Os
    estados que causam essa falha não são passageiros (quarentena ausente no seed,
    quarentena desativada, banco ainda sem a atualização): como o vencido nunca
    sai do estoque, a condição não se resolve sozinha e a geração de kits pararia
    para sempre, em silêncio.
    """
    from services import kit_service, vencidos_service

    db = SessionLocal()
    try:
        admin = (
            db.query(Usuario)
            .filter(Usuario.usuPerfil == "ADMINISTRADOR")
            .order_by(Usuario.usuId)
            .first()
        )
        if admin is None:
            return 0
        admin_id = admin.usuId

        resultados = kit_service.processar_kits_vencidos(db, admin_id)
        db.commit()  # kits a salvo antes de a varredura sequer começar
        gerados = sum(1 for r in resultados if r.get("ok"))

        try:
            resumo = vencidos_service.varrer_vencidos(db, usuario_id=admin_id)
            db.commit()
            if resumo["bloqueados"]:
                logger.info("Varredura: %d lote(s) vencido(s) bloqueado(s).", resumo["bloqueados"])
        except Exception:  # noqa: BLE001 — a varredura não pode derrubar os kits
            db.rollback()
            logger.exception("Falha na varredura de lotes vencidos (kits do ciclo preservados).")

        return gerados
    finally:
        db.close()


async def _agendador_kits() -> None:
    """Loop leve: verifica e processa os kits vencidos a cada intervalo configurado.

    É seguro rodar várias vezes ao dia: ao gerar, o kit já é reagendado para o
    futuro, então execuções seguintes no mesmo dia não duplicam.
    """
    await asyncio.sleep(15)  # dá tempo do app/DB subirem
    while True:
        try:
            gerados = await asyncio.to_thread(_processar_kits_uma_vez)
            if gerados:
                logger.info("Agendador de kits: %d requisição(ões) gerada(s).", gerados)
        except Exception:  # noqa: BLE001 — o agendador nunca pode derrubar o app
            logger.exception("Falha no agendador de kits.")
        await asyncio.sleep(max(60, settings.kit_scheduler_intervalo_seg))
