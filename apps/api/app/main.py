"""API do agente auditor (FastAPI).

Endpoints de leitura executam o pipeline sobre o seed fictício.
O webhook de ingestão é simulado: recebe, valida o canal e enfileira
em memória. Nenhum scraping real, nenhum envio real de aviso.
"""
from __future__ import annotations

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from .pipeline import IngestionStore, load_seed, run_agent

app = FastAPI(title="Agente Auditor de Vendas (demo fictícia)")
store = IngestionStore()
seed = load_seed()
CHANNEL_IDS = {c["id"] for c in seed["channels"]}


class WebhookPayload(BaseModel):
    orderId: str
    revenue: float
    productId: str


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "brand": seed["brand"], "data": "fictício"}


@app.get("/kpis")
def kpis(days: int = 30) -> dict:
    if days not in (7, 30):
        raise HTTPException(400, "days deve ser 7 ou 30")
    return run_agent(seed, days)["kpis"]


@app.get("/audit")
def audit() -> dict:
    return run_agent(seed)["audit"]


@app.get("/report/morning")
def report(days: int = 30) -> dict:
    result = run_agent(seed, days)
    return {"report": result["report"], "steps": result["steps"]}


@app.post("/webhooks/{channel_id}")
def webhook(channel_id: str, payload: WebhookPayload) -> dict:
    if channel_id not in CHANNEL_IDS:
        raise HTTPException(404, "canal desconhecido")
    event = store.ingest(channel_id, payload.model_dump())
    return {"accepted": True, "event": event, "queueSize": len(store.events)}
