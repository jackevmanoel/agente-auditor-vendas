"""Pipeline do agente: nós determinísticos em sequência.

No sistema real que inspirou este projeto, os nós eram orquestrados com
LangGraph, filas Redis/Celery e cron. Aqui a orquestração é uma função
explícita com os mesmos nós, para rodar sem infraestrutura e sem chave
de modelo de linguagem. Trocar por LangGraph/Celery é o roadmap, não
uma promessa escondida no código.
"""
from __future__ import annotations

import json
from pathlib import Path

from .domain import audit_prices, consolidate, morning_report

SEED_PATH = Path(__file__).resolve().parents[3] / "data" / "seed.json"


def load_seed() -> dict:
    return json.loads(SEED_PATH.read_text(encoding="utf-8"))


class IngestionStore:
    """Fila em memória dos eventos recebidos por webhook/API mock."""

    def __init__(self) -> None:
        self.events: list[dict] = []

    def ingest(self, channel_id: str, payload: dict) -> dict:
        event = {"channelId": channel_id, "payload": payload, "status": "recebido"}
        self.events.append(event)
        return event


def run_agent(seed: dict, days: int = 30) -> dict:
    steps = []

    # Nó 1: coletar (adapters simulados por canal: API mock e webhook)
    steps.append({"node": "coletar", "detail": f"{len(seed['orders'])} pedidos e "
                  f"{len(seed['ads'])} registros de ads recebidos dos adapters simulados"})
    # Nó 2: normalizar
    steps.append({"node": "normalizar", "detail": "canais, produtos e vendedores padronizados"})
    # Nó 3: consolidar KPIs
    kpis = consolidate(seed, days)
    steps.append({"node": "consolidar", "detail": f"KPIs de {days} dias calculados com comparativo"})
    # Nó 4: auditar preço das revendas
    audit = audit_prices(seed["listings"])
    steps.append({"node": "auditar-preco", "detail": f"{audit['checked']} anúncios verificados, "
                  f"{audit['infractionCount']} infrações, avisos simulados enfileirados"})
    # Nó 5: gerar relatório da manhã
    report = morning_report(kpis, audit)
    steps.append({"node": "relatar", "detail": "relatório da diretoria gerado por template determinístico"})

    return {"steps": steps, "kpis": kpis, "audit": audit, "report": report}
