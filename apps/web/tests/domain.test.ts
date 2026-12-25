import assert from "node:assert/strict";
import { test } from "node:test";
import { auditPrices, consolidate, morningReport, type Seed } from "../src/domain.ts";

// Mesmos números do teste Python (apps/api/tests/test_domain.py):
// as duas implementações das regras precisam concordar.
const miniSeed: Seed = {
  brand: "Teste", endDate: "2026-12-24", monthlyGoal: 30000,
  channels: [
    { id: "loja-propria", name: "Loja própria" },
    { id: "marketplace", name: "Marketplaces" },
  ],
  products: [{ id: "p1", name: "Produto 1", sitePrice: 100 }],
  sellers: ["Ana"],
  orders: [
    { id: "1", date: "2026-12-24", channelId: "loja-propria", productId: "p1", seller: "Ana", qty: 2, revenue: 200, cost: 100 },
    { id: "2", date: "2026-12-20", channelId: "marketplace", productId: "p1", seller: null, qty: 1, revenue: 100, cost: 60 },
    { id: "3", date: "2026-11-20", channelId: "loja-propria", productId: "p1", seller: "Ana", qty: 1, revenue: 150, cost: 75 },
  ],
  ads: [{ date: "2026-12-24", channelId: "loja-propria", investment: 30 }],
  listings: [],
};

test("KPIs e comparativo", () => {
  const kpis = consolidate(miniSeed, 30);
  assert.equal(kpis.revenue, 300);
  assert.equal(kpis.previousRevenue, 150);
  assert.equal(kpis.revenueDeltaPct, 100);
  assert.equal(kpis.margin, 140);
  assert.equal(kpis.roas, 10);
  assert.equal(kpis.goalPct, 1);
  assert.equal(kpis.byChannel[0].channelId, "loja-propria");
  assert.deepEqual(kpis.sellers[0], { name: "Ana", revenue: 200, orders: 1 });
});

test("auditoria de preço com tolerância e severidade", () => {
  const listing = (listedPrice: number, resellerId = "r1") => ({
    resellerId, resellerName: resellerId, responsibleSeller: "Ana",
    productId: "p1", productName: "Produto 1", sitePrice: 100,
    listedPrice, marketplace: "Marketplace A", checkedAt: "2026-12-24",
  });
  const audit = auditPrices([listing(100), listing(100.4, "r2"), listing(90, "r3"), listing(112, "r3")]);
  assert.equal(audit.checked, 4);
  assert.equal(audit.infractionCount, 2);
  assert.equal(audit.compliantPct, 50);
  assert.equal(audit.byReseller[0].resellerId, "r3");
  assert.ok(audit.infractions.every((i) => i.severity === "alta" && i.alertTo === "Ana"));
});

test("relatório da manhã cita os números centrais", () => {
  const report = morningReport(consolidate(miniSeed, 30), auditPrices([]));
  assert.match(report, /R\$\s?300,00/);
  assert.match(report, /ROAS 10\.00x/);
});
