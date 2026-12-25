"""Gera o seed fictício determinístico (mesma saída em qualquer máquina).

Marca, produtos, vendedores, revendas e valores são inventados para a
demonstração. Nenhum dado real de empresa, canal ou marketplace.
"""
import json
import random
from datetime import date, timedelta
from pathlib import Path

rng = random.Random(20261225)
END = date(2026, 12, 24)
DAYS = 60

CHANNELS = [
    {"id": "loja-propria", "name": "Loja própria", "weight": 0.34, "adsRate": 0.09},
    {"id": "marketplace", "name": "Marketplaces", "weight": 0.31, "adsRate": 0.12},
    {"id": "whatsapp-telefone", "name": "Telefone / WhatsApp", "weight": 0.20, "adsRate": 0.02},
    {"id": "presencial", "name": "Presencial", "weight": 0.15, "adsRate": 0.0},
]

PRODUCTS = [
    ("organizador-modular", "Organizador modular Prisma", 189.90, 0.46),
    ("luminaria-articulada", "Luminária articulada Prisma", 249.90, 0.42),
    ("kit-potes-hermeticos", "Kit potes herméticos Prisma", 129.90, 0.52),
    ("suporte-notebook", "Suporte de notebook Prisma", 159.90, 0.48),
    ("garrafa-termica", "Garrafa térmica Prisma 1L", 99.90, 0.55),
    ("caixa-organizadora", "Caixa organizadora Prisma 40L", 139.90, 0.44),
    ("espelho-led", "Espelho com LED Prisma", 329.90, 0.40),
    ("kit-utensilios", "Kit utensílios de cozinha Prisma", 179.90, 0.50),
]

SELLERS = ["Marina Costa", "Rafael Almeida", "Beatriz Santos", "Lucas Ferreira", "Camila Rocha", "Thiago Martins"]

RESELLERS = [
    ("casa-bela-utilidades", "Casa Bela Utilidades", "Marina Costa"),
    ("lar-e-conforto", "Lar & Conforto", "Rafael Almeida"),
    ("ponto-do-lar", "Ponto do Lar", "Beatriz Santos"),
    ("utilidades-avenida", "Utilidades Avenida", "Lucas Ferreira"),
    ("casa-pratica", "Casa Prática", "Camila Rocha"),
    ("mundolar", "MundoLar", "Thiago Martins"),
    ("bem-estar-home", "Bem Estar Home", "Marina Costa"),
    ("loja-da-esquina", "Loja da Esquina", "Rafael Almeida"),
]

orders = []
oid = 1
for offset in range(DAYS):
    day = END - timedelta(days=DAYS - 1 - offset)
    growth = 1 + offset * 0.006
    weekend = 0.72 if day.weekday() >= 5 else 1.0
    for channel in CHANNELS:
        base = 26 * channel["weight"] * growth * weekend
        count = max(1, round(rng.gauss(base, base * 0.25)))
        for _ in range(count):
            pid, _name, price, margin_rate = rng.choice(PRODUCTS)
            qty = rng.choices([1, 2, 3], weights=[0.72, 0.21, 0.07])[0]
            discount = rng.choices([0, 0.05, 0.10], weights=[0.7, 0.2, 0.1])[0]
            revenue = round(price * qty * (1 - discount), 2)
            cost = round(revenue * (1 - margin_rate), 2)
            seller = rng.choice(SELLERS) if channel["id"] in ("whatsapp-telefone", "presencial") else None
            orders.append({
                "id": f"PED-{oid:05d}",
                "date": day.isoformat(),
                "channelId": channel["id"],
                "productId": pid,
                "seller": seller,
                "qty": qty,
                "revenue": revenue,
                "cost": cost,
            })
            oid += 1

ads = []
for offset in range(DAYS):
    day = END - timedelta(days=DAYS - 1 - offset)
    for channel in CHANNELS:
        if channel["adsRate"] == 0:
            continue
        day_revenue = sum(o["revenue"] for o in orders if o["date"] == day.isoformat() and o["channelId"] == channel["id"])
        ads.append({
            "date": day.isoformat(),
            "channelId": channel["id"],
            "investment": round(day_revenue * channel["adsRate"] * rng.uniform(0.85, 1.15), 2),
        })

# Anúncios fictícios de revendas em marketplace: preço deve ser igual ao do site.
# Algumas revendas infringem de propósito no seed para a auditoria ter o que mostrar.
infraction_bias = {"casa-bela-utilidades": 0.1, "lar-e-conforto": 0.55, "ponto-do-lar": 0.2,
                   "utilidades-avenida": 0.7, "casa-pratica": 0.15, "mundolar": 0.4,
                   "bem-estar-home": 0.05, "loja-da-esquina": 0.3}
listings = []
for rid, rname, seller in RESELLERS:
    for pid, pname, price, _m in PRODUCTS:
        if rng.random() < 0.18:
            continue  # revenda não anuncia todos os produtos
        listed = price
        if rng.random() < infraction_bias[rid]:
            delta = rng.choice([-0.15, -0.10, -0.08, 0.06, 0.12])
            listed = round(price * (1 + delta), 2)
        listings.append({
            "resellerId": rid,
            "resellerName": rname,
            "responsibleSeller": seller,
            "productId": pid,
            "productName": pname,
            "sitePrice": price,
            "listedPrice": listed,
            "marketplace": rng.choice(["Marketplace A", "Marketplace B"]),
            "checkedAt": f"{END.isoformat()}T06:00:00",
        })

seed = {
    "brand": "Prisma Lar",
    "generatedNote": "Dados 100% fictícios gerados por scripts/generate_seed.py",
    "endDate": END.isoformat(),
    "monthlyGoal": 260000,
    "channels": [{k: c[k] for k in ("id", "name")} for c in CHANNELS],
    "products": [{"id": p[0], "name": p[1], "sitePrice": p[2]} for p in PRODUCTS],
    "sellers": SELLERS,
    "orders": orders,
    "ads": ads,
    "listings": listings,
}

out = Path(__file__).resolve().parent.parent / "data" / "seed.json"
out.write_text(json.dumps(seed, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"seed: {len(orders)} pedidos, {len(ads)} registros de ads, {len(listings)} anúncios -> {out}")
