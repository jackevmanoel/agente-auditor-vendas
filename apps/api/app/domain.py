"""Regras determinísticas do agente auditor.

Sem IA mágica: coleta simulada por adapters, cálculo explícito e relatório
por template. As mesmas regras existem no front (apps/web/src/domain.ts)
para a demo estática, e os testes dos dois lados usam os mesmos números.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta

PRICE_TOLERANCE_PCT = 0.5  # diferença acima disso é infração de preço


def _in_period(day: str, start: date, end: date) -> bool:
    return start.isoformat() <= day <= end.isoformat()


def consolidate(seed: dict, days: int = 30) -> dict:
    """Consolida KPIs do período e do período anterior de mesmo tamanho."""
    end = date.fromisoformat(seed["endDate"])
    start = end - timedelta(days=days - 1)
    prev_end = start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=days - 1)

    def totals(s: date, e: date) -> dict:
        orders = [o for o in seed["orders"] if _in_period(o["date"], s, e)]
        ads = [a for a in seed["ads"] if _in_period(a["date"], s, e)]
        revenue = round(sum(o["revenue"] for o in orders), 2)
        cost = round(sum(o["cost"] for o in orders), 2)
        investment = round(sum(a["investment"] for a in ads), 2)
        margin = round(revenue - cost, 2)
        return {
            "orders": orders,
            "revenue": revenue,
            "cost": cost,
            "margin": margin,
            "marginPct": round(margin / revenue * 100, 2) if revenue else 0.0,
            "adsInvestment": investment,
            "roas": round(revenue / investment, 2) if investment else 0.0,
            # ROI de marketing: o que sobra da margem depois do ads, sobre o ads
            "roi": round((margin - investment) / investment, 2) if investment else 0.0,
            "orderCount": len(orders),
            "ticket": round(revenue / len(orders), 2) if orders else 0.0,
        }

    current = totals(start, end)
    previous = totals(prev_start, prev_end)

    def delta(key: str) -> float:
        if not previous[key]:
            return 0.0
        return round((current[key] - previous[key]) / previous[key] * 100, 2)

    channel_names = {c["id"]: c["name"] for c in seed["channels"]}
    by_channel = []
    for cid, name in channel_names.items():
        rev = round(sum(o["revenue"] for o in current["orders"] if o["channelId"] == cid), 2)
        inv = round(sum(a["investment"] for a in seed["ads"]
                        if a["channelId"] == cid and _in_period(a["date"], start, end)), 2)
        by_channel.append({
            "channelId": cid, "name": name, "revenue": rev,
            "sharePct": round(rev / current["revenue"] * 100, 2) if current["revenue"] else 0.0,
            "adsInvestment": inv,
            "roas": round(rev / inv, 2) if inv else None,
        })
    by_channel.sort(key=lambda c: -c["revenue"])

    product_names = {p["id"]: p["name"] for p in seed["products"]}
    prod: dict[str, dict] = defaultdict(lambda: {"revenue": 0.0, "qty": 0})
    for o in current["orders"]:
        prod[o["productId"]]["revenue"] += o["revenue"]
        prod[o["productId"]]["qty"] += o["qty"]
    by_product = sorted(
        ({"productId": pid, "name": product_names[pid],
          "revenue": round(v["revenue"], 2), "qty": v["qty"]} for pid, v in prod.items()),
        key=lambda p: -p["revenue"])

    seller_rev: dict[str, float] = defaultdict(float)
    seller_orders: dict[str, int] = defaultdict(int)
    for o in current["orders"]:
        if o.get("seller"):
            seller_rev[o["seller"]] += o["revenue"]
            seller_orders[o["seller"]] += 1
    sellers = sorted(
        ({"name": n, "revenue": round(v, 2), "orders": seller_orders[n]} for n, v in seller_rev.items()),
        key=lambda s: -s["revenue"])

    daily = []
    for offset in range(days):
        day = start + timedelta(days=offset)
        prev_day = prev_start + timedelta(days=offset)
        daily.append({
            "date": day.isoformat(),
            "revenue": round(sum(o["revenue"] for o in current["orders"] if o["date"] == day.isoformat()), 2),
            "previousRevenue": round(sum(o["revenue"] for o in previous["orders"]
                                         if o["date"] == prev_day.isoformat()), 2),
        })

    goal = seed["monthlyGoal"] * days / 30
    return {
        "period": {"start": start.isoformat(), "end": end.isoformat(), "days": days},
        "goal": round(goal, 2),
        "goalPct": round(current["revenue"] / goal * 100, 2) if goal else 0.0,
        "revenue": current["revenue"], "revenueDeltaPct": delta("revenue"),
        "margin": current["margin"], "marginPct": current["marginPct"],
        "adsInvestment": current["adsInvestment"], "adsDeltaPct": delta("adsInvestment"),
        "roas": current["roas"], "roi": current["roi"],
        "orderCount": current["orderCount"], "ticket": current["ticket"],
        "previousRevenue": previous["revenue"],
        "byChannel": by_channel, "byProduct": by_product,
        "sellers": sellers, "daily": daily,
    }


def audit_prices(listings: list[dict]) -> dict:
    """Revenda deve anunciar pelo mesmo preço do site.

    Diferença percentual acima da tolerância gera infração e alerta para o
    vendedor responsável pela revenda (envio simulado, fila em memória).
    """
    infractions = []
    for item in listings:
        diff_pct = (item["listedPrice"] - item["sitePrice"]) / item["sitePrice"] * 100
        if abs(diff_pct) > PRICE_TOLERANCE_PCT:
            infractions.append({
                **item,
                "diffPct": round(diff_pct, 2),
                "severity": "alta" if abs(diff_pct) >= 10 else "média" if abs(diff_pct) >= 5 else "baixa",
                "alertTo": item["responsibleSeller"],
                "alertStatus": "aviso simulado enfileirado",
            })
    infractions.sort(key=lambda i: -abs(i["diffPct"]))

    by_reseller: dict[str, dict] = {}
    for item in listings:
        entry = by_reseller.setdefault(item["resellerId"], {
            "resellerId": item["resellerId"], "resellerName": item["resellerName"],
            "responsibleSeller": item["responsibleSeller"], "listings": 0, "infractions": 0})
        entry["listings"] += 1
    for inf in infractions:
        by_reseller[inf["resellerId"]]["infractions"] += 1
    ranking = sorted(by_reseller.values(), key=lambda r: (-r["infractions"], r["resellerName"]))

    return {
        "checked": len(listings),
        "infractionCount": len(infractions),
        "compliantPct": round((len(listings) - len(infractions)) / len(listings) * 100, 2) if listings else 100.0,
        "infractions": infractions,
        "byReseller": ranking,
    }


def morning_report(kpis: dict, audit: dict) -> str:
    """Relatório da diretoria por template determinístico, sem modelo de linguagem."""
    def brl(v: float) -> str:
        return f"R$ {v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")

    top_channel = kpis["byChannel"][0]
    top_product = kpis["byProduct"][0]
    top_seller = kpis["sellers"][0] if kpis["sellers"] else None
    worst = audit["byReseller"][0] if audit["byReseller"] else None
    lines = [
        f"Relatório da manhã — {kpis['period']['end']} (últimos {kpis['period']['days']} dias)",
        f"Vendido: {brl(kpis['revenue'])} ({kpis['revenueDeltaPct']:+.2f}% vs período anterior), "
        f"{kpis['goalPct']:.1f}% da meta proporcional de {brl(kpis['goal'])}.",
        f"Margem bruta: {brl(kpis['margin'])} ({kpis['marginPct']:.1f}%). "
        f"Ads: {brl(kpis['adsInvestment'])}, ROAS {kpis['roas']:.2f}x, ROI de marketing {kpis['roi']:.2f}x.",
        f"Canal líder: {top_channel['name']} com {brl(top_channel['revenue'])} "
        f"({top_channel['sharePct']:.1f}% do total). Produto líder: {top_product['name']} "
        f"com {brl(top_product['revenue'])}.",
    ]
    if top_seller:
        lines.append(f"Vendedor destaque (telefone/WhatsApp e presencial): {top_seller['name']} "
                     f"com {brl(top_seller['revenue'])} em {top_seller['orders']} pedidos.")
    lines.append(
        f"Auditoria de preço: {audit['checked']} anúncios verificados, "
        f"{audit['infractionCount']} infrações ({audit['compliantPct']:.1f}% em conformidade).")
    if worst and worst["infractions"]:
        lines.append(f"Revenda com mais infrações: {worst['resellerName']} ({worst['infractions']}), "
                     f"avisos simulados para {worst['responsibleSeller']}.")
    return "\n".join(lines)
