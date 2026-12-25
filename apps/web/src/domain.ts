// Regras determinísticas espelhadas de apps/api/app/domain.py.
// A demo estática (GitHub Pages) roda estas funções no navegador sobre o
// mesmo seed fictício; os testes dos dois lados usam os mesmos números.

export interface Order { id: string; date: string; channelId: string; productId: string; seller: string | null; qty: number; revenue: number; cost: number }
export interface Listing { resellerId: string; resellerName: string; responsibleSeller: string; productId: string; productName: string; sitePrice: number; listedPrice: number; marketplace: string; checkedAt: string }
export interface Seed {
  brand: string; endDate: string; monthlyGoal: number;
  channels: { id: string; name: string }[];
  products: { id: string; name: string; sitePrice: number }[];
  sellers: string[]; orders: Order[];
  ads: { date: string; channelId: string; investment: number }[];
  listings: Listing[];
}

export const PRICE_TOLERANCE_PCT = 0.5;
const round2 = (v: number) => Math.round(v * 100) / 100;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x; };

export function consolidate(seed: Seed, days = 30) {
  const end = new Date(seed.endDate + "T00:00:00Z");
  const start = addDays(end, -(days - 1));
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(days - 1));
  const inP = (day: string, s: Date, e: Date) => day >= iso(s) && day <= iso(e);

  const totals = (s: Date, e: Date) => {
    const orders = seed.orders.filter((o) => inP(o.date, s, e));
    const revenue = round2(orders.reduce((a, o) => a + o.revenue, 0));
    const cost = round2(orders.reduce((a, o) => a + o.cost, 0));
    const investment = round2(seed.ads.filter((a) => inP(a.date, s, e)).reduce((a, x) => a + x.investment, 0));
    const margin = round2(revenue - cost);
    return {
      orders, revenue, margin,
      marginPct: revenue ? round2((margin / revenue) * 100) : 0,
      adsInvestment: investment,
      roas: investment ? round2(revenue / investment) : 0,
      roi: investment ? round2((margin - investment) / investment) : 0,
      orderCount: orders.length,
      ticket: orders.length ? round2(revenue / orders.length) : 0,
    };
  };

  const current = totals(start, end);
  const previous = totals(prevStart, prevEnd);
  const delta = (key: "revenue" | "adsInvestment") =>
    previous[key] ? round2(((current[key] - previous[key]) / previous[key]) * 100) : 0;

  const byChannel = seed.channels.map((c) => {
    const revenue = round2(current.orders.filter((o) => o.channelId === c.id).reduce((a, o) => a + o.revenue, 0));
    const inv = round2(seed.ads.filter((a) => a.channelId === c.id && inP(a.date, start, end)).reduce((a, x) => a + x.investment, 0));
    return {
      channelId: c.id, name: c.name, revenue,
      sharePct: current.revenue ? round2((revenue / current.revenue) * 100) : 0,
      adsInvestment: inv, roas: inv ? round2(revenue / inv) : null,
    };
  }).sort((a, b) => b.revenue - a.revenue);

  const prodMap = new Map<string, { revenue: number; qty: number }>();
  for (const o of current.orders) {
    const p = prodMap.get(o.productId) ?? { revenue: 0, qty: 0 };
    p.revenue += o.revenue; p.qty += o.qty; prodMap.set(o.productId, p);
  }
  const byProduct = [...prodMap.entries()].map(([productId, v]) => ({
    productId, name: seed.products.find((p) => p.id === productId)?.name ?? productId,
    revenue: round2(v.revenue), qty: v.qty,
  })).sort((a, b) => b.revenue - a.revenue);

  const sellerMap = new Map<string, { revenue: number; orders: number }>();
  for (const o of current.orders) {
    if (!o.seller) continue;
    const s = sellerMap.get(o.seller) ?? { revenue: 0, orders: 0 };
    s.revenue += o.revenue; s.orders += 1; sellerMap.set(o.seller, s);
  }
  const sellers = [...sellerMap.entries()].map(([name, v]) => ({
    name, revenue: round2(v.revenue), orders: v.orders,
  })).sort((a, b) => b.revenue - a.revenue);

  const daily = Array.from({ length: days }, (_, i) => {
    const day = iso(addDays(start, i));
    const prevDay = iso(addDays(prevStart, i));
    return {
      date: day,
      revenue: round2(current.orders.filter((o) => o.date === day).reduce((a, o) => a + o.revenue, 0)),
      previousRevenue: round2(previous.orders.filter((o) => o.date === prevDay).reduce((a, o) => a + o.revenue, 0)),
    };
  });

  const goal = round2((seed.monthlyGoal * days) / 30);
  return {
    period: { start: iso(start), end: iso(end), days },
    goal, goalPct: goal ? round2((current.revenue / goal) * 100) : 0,
    revenue: current.revenue, revenueDeltaPct: delta("revenue"),
    margin: current.margin, marginPct: current.marginPct,
    adsInvestment: current.adsInvestment, adsDeltaPct: delta("adsInvestment"),
    roas: current.roas, roi: current.roi,
    orderCount: current.orderCount, ticket: current.ticket,
    previousRevenue: previous.revenue,
    byChannel, byProduct, sellers, daily,
  };
}

export type Kpis = ReturnType<typeof consolidate>;

export function auditPrices(listings: Listing[]) {
  const infractions = listings
    .map((item) => ({ ...item, diffPct: round2(((item.listedPrice - item.sitePrice) / item.sitePrice) * 100) }))
    .filter((i) => Math.abs(i.diffPct) > PRICE_TOLERANCE_PCT)
    .map((i) => ({
      ...i,
      severity: Math.abs(i.diffPct) >= 10 ? "alta" : Math.abs(i.diffPct) >= 5 ? "média" : "baixa",
      alertTo: i.responsibleSeller,
      alertStatus: "aviso simulado enfileirado",
    }))
    .sort((a, b) => Math.abs(b.diffPct) - Math.abs(a.diffPct));

  const byResellerMap = new Map<string, { resellerId: string; resellerName: string; responsibleSeller: string; listings: number; infractions: number }>();
  for (const item of listings) {
    const e = byResellerMap.get(item.resellerId) ?? {
      resellerId: item.resellerId, resellerName: item.resellerName,
      responsibleSeller: item.responsibleSeller, listings: 0, infractions: 0,
    };
    e.listings += 1; byResellerMap.set(item.resellerId, e);
  }
  for (const inf of infractions) byResellerMap.get(inf.resellerId)!.infractions += 1;

  return {
    checked: listings.length,
    infractionCount: infractions.length,
    compliantPct: listings.length ? round2(((listings.length - infractions.length) / listings.length) * 100) : 100,
    infractions,
    byReseller: [...byResellerMap.values()].sort((a, b) => b.infractions - a.infractions || a.resellerName.localeCompare(b.resellerName)),
  };
}

export type Audit = ReturnType<typeof auditPrices>;

export const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function morningReport(kpis: Kpis, audit: Audit): string {
  const topChannel = kpis.byChannel[0];
  const topProduct = kpis.byProduct[0];
  const topSeller = kpis.sellers[0];
  const worst = audit.byReseller[0];
  const lines = [
    `Relatório da manhã — ${kpis.period.end} (últimos ${kpis.period.days} dias)`,
    `Vendido: ${brl(kpis.revenue)} (${kpis.revenueDeltaPct >= 0 ? "+" : ""}${kpis.revenueDeltaPct.toFixed(2)}% vs período anterior), ${kpis.goalPct.toFixed(1)}% da meta proporcional de ${brl(kpis.goal)}.`,
    `Margem bruta: ${brl(kpis.margin)} (${kpis.marginPct.toFixed(1)}%). Ads: ${brl(kpis.adsInvestment)}, ROAS ${kpis.roas.toFixed(2)}x, ROI de marketing ${kpis.roi.toFixed(2)}x.`,
    `Canal líder: ${topChannel.name} com ${brl(topChannel.revenue)} (${topChannel.sharePct.toFixed(1)}% do total). Produto líder: ${topProduct.name} com ${brl(topProduct.revenue)}.`,
  ];
  if (topSeller) lines.push(`Vendedor destaque (telefone/WhatsApp e presencial): ${topSeller.name} com ${brl(topSeller.revenue)} em ${topSeller.orders} pedidos.`);
  lines.push(`Auditoria de preço: ${audit.checked} anúncios verificados, ${audit.infractionCount} infrações (${audit.compliantPct.toFixed(1)}% em conformidade).`);
  if (worst && worst.infractions) lines.push(`Revenda com mais infrações: ${worst.resellerName} (${worst.infractions}), avisos simulados para ${worst.responsibleSeller}.`);
  return lines.join("\n");
}
