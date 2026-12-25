import { useMemo, useState } from "react";
import seedJson from "../../../data/seed.json";
import { auditPrices, brl, consolidate, morningReport, type Seed } from "./domain";

const seed = seedJson as unknown as Seed;
type Tab = "geral" | "canais" | "auditoria" | "relatorio" | "pipeline";

const pct = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  return (
    <div className="bar-track">
      <div className="bar-fill" style={{ width: `${max && value > 0 ? Math.max(2, (value / max) * 100) : 0}%`, background: color }} />
    </div>
  );
}

function DailyChart({ daily }: { daily: { date: string; revenue: number; previousRevenue: number }[] }) {
  const max = Math.max(...daily.map((d) => Math.max(d.revenue, d.previousRevenue)), 1);
  const w = 720, h = 180, pad = 8;
  const points = (key: "revenue" | "previousRevenue") =>
    daily.map((d, i) => `${pad + (i / (daily.length - 1)) * (w - pad * 2)},${h - pad - (d[key] / max) * (h - pad * 2)}`).join(" ");
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="chart" role="img" aria-label="Receita diária do período e do período anterior">
        <polyline points={points("previousRevenue")} fill="none" stroke="#8a8f98" strokeWidth="2" strokeDasharray="5 4" />
        <polyline points={points("revenue")} fill="none" stroke="#ff4fa3" strokeWidth="2.5" />
      </svg>
      <p className="legend"><span className="dot pink" /> Período atual <span className="dot gray" /> Período anterior</p>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>(() => {
    const hash = window.location.hash.replace("#", "") as Tab;
    return ["geral", "canais", "auditoria", "relatorio", "pipeline"].includes(hash) ? hash : "geral";
  });
  const [days, setDays] = useState<7 | 30>(30);
  const [extraOrders, setExtraOrders] = useState(0);
  const [pipelineLog, setPipelineLog] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const liveSeed = useMemo<Seed>(() => {
    if (!extraOrders) return seed;
    const simulated = Array.from({ length: extraOrders }, (_, i) => ({
      id: `SIM-${i + 1}`, date: seed.endDate, channelId: "whatsapp-telefone",
      productId: "organizador-modular", seller: "Marina Costa", qty: 1,
      revenue: 189.9, cost: 102.55,
    }));
    return { ...seed, orders: [...seed.orders, ...simulated] };
  }, [extraOrders]);

  const kpis = useMemo(() => consolidate(liveSeed, days), [liveSeed, days]);
  const audit = useMemo(() => auditPrices(seed.listings), []);
  const report = useMemo(() => morningReport(kpis, audit), [kpis, audit]);
  const maxChannel = Math.max(...kpis.byChannel.map((c) => c.revenue));
  const maxProduct = Math.max(...kpis.byProduct.map((p) => p.revenue));
  const maxSeller = Math.max(...kpis.sellers.map((s) => s.revenue), 1);
  const maxInfractions = Math.max(...audit.byReseller.map((r) => r.infractions), 1);

  const runPipeline = () => {
    setPipelineLog([
      `coletar: ${liveSeed.orders.length} pedidos e ${seed.ads.length} registros de ads dos adapters simulados (API mock e webhook)`,
      "normalizar: canais, produtos e vendedores padronizados",
      `consolidar: KPIs de ${days} dias com comparativo calculados`,
      `auditar-preco: ${audit.checked} anúncios verificados, ${audit.infractionCount} infrações, avisos simulados enfileirados`,
      "relatar: relatório da manhã gerado por template determinístico",
    ]);
  };

  const simulateWebhook = () => {
    setExtraOrders((n) => n + 1);
    setPipelineLog((log) => [`webhook simulado recebido em Telefone / WhatsApp: pedido de ${brl(189.9)} enfileirado e consolidado`, ...log]);
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "geral", label: "Visão geral" },
    { id: "canais", label: "Canais e ranking" },
    { id: "auditoria", label: "Auditoria de preço" },
    { id: "relatorio", label: "Relatório da manhã" },
    { id: "pipeline", label: "Pipeline do agente" },
  ];

  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <p className="brand">{seed.brand} · dados fictícios</p>
          <h1>Agente Auditor de Vendas</h1>
        </div>
        <div className="period" role="group" aria-label="Período">
          <button className={days === 7 ? "active" : ""} onClick={() => setDays(7)}>7 dias</button>
          <button className={days === 30 ? "active" : ""} onClick={() => setDays(30)}>30 dias</button>
        </div>
      </header>

      <nav className="tabs">
        {tabs.map((t) => (
          <button key={t.id} className={tab === t.id ? "active" : ""} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </nav>

      <main>
        {tab === "geral" && (
          <>
            <section className="kpis">
              <article className="card highlight">
                <p>Vendido no período</p>
                <strong>{brl(kpis.revenue)}</strong>
                <span className={kpis.revenueDeltaPct >= 0 ? "up" : "down"}>{pct(kpis.revenueDeltaPct)} vs período anterior</span>
              </article>
              <article className="card">
                <p>Meta proporcional</p>
                <strong>{kpis.goalPct.toFixed(1)}%</strong>
                <span>de {brl(kpis.goal)}</span>
                <Bar value={kpis.goalPct} max={100} color="#ff4fa3" />
              </article>
              <article className="card">
                <p>Margem bruta</p>
                <strong>{brl(kpis.margin)}</strong>
                <span>{kpis.marginPct.toFixed(1)}% da receita</span>
              </article>
              <article className="card">
                <p>Investimento em ads</p>
                <strong>{brl(kpis.adsInvestment)}</strong>
                <span className={kpis.adsDeltaPct >= 0 ? "down" : "up"}>{pct(kpis.adsDeltaPct)} vs período anterior</span>
              </article>
              <article className="card">
                <p>ROAS</p>
                <strong>{kpis.roas.toFixed(2)}x</strong>
                <span>receita sobre ads</span>
              </article>
              <article className="card">
                <p>ROI de marketing</p>
                <strong>{kpis.roi.toFixed(2)}x</strong>
                <span>(margem − ads) sobre ads</span>
              </article>
              <article className="card">
                <p>Pedidos</p>
                <strong>{kpis.orderCount.toLocaleString("pt-BR")}</strong>
                <span>ticket médio {brl(kpis.ticket)}</span>
              </article>
              <article className="card alert-card">
                <p>Infrações de preço</p>
                <strong>{audit.infractionCount}</strong>
                <span>{audit.compliantPct.toFixed(1)}% dos anúncios em conformidade</span>
              </article>
            </section>
            <section className="panel">
              <h2>Receita diária</h2>
              <DailyChart daily={kpis.daily} />
            </section>
          </>
        )}

        {tab === "canais" && (
          <div className="grid-2">
            <section className="panel">
              <h2>Vendido por canal</h2>
              {kpis.byChannel.map((c) => (
                <div className="row" key={c.channelId}>
                  <div className="row-head"><span>{c.name}</span><strong>{brl(c.revenue)}</strong></div>
                  <Bar value={c.revenue} max={maxChannel} color="#2f6fed" />
                  <p className="muted">{c.sharePct.toFixed(1)}% do total{c.roas ? ` · ads ${brl(c.adsInvestment)} · ROAS ${c.roas.toFixed(2)}x` : " · sem ads"}</p>
                </div>
              ))}
            </section>
            <section className="panel">
              <h2>Vendido por produto</h2>
              {kpis.byProduct.map((p) => (
                <div className="row" key={p.productId}>
                  <div className="row-head"><span>{p.name}</span><strong>{brl(p.revenue)}</strong></div>
                  <Bar value={p.revenue} max={maxProduct} color="#14b8a6" />
                  <p className="muted">{p.qty.toLocaleString("pt-BR")} unidades</p>
                </div>
              ))}
            </section>
            <section className="panel">
              <h2>Vendedores que mais venderam</h2>
              <p className="muted">Telefone/WhatsApp e presencial, canais com vendedor identificado.</p>
              {kpis.sellers.map((s, i) => (
                <div className="row" key={s.name}>
                  <div className="row-head"><span>{i + 1}. {s.name}</span><strong>{brl(s.revenue)}</strong></div>
                  <Bar value={s.revenue} max={maxSeller} color="#f59e0b" />
                  <p className="muted">{s.orders} pedidos</p>
                </div>
              ))}
            </section>
          </div>
        )}

        {tab === "auditoria" && (
          <>
            <section className="panel">
              <h2>Regra auditada</h2>
              <p>Revenda deve anunciar nos marketplaces pelo mesmo preço do site, com tolerância de 0,5%.
                Diferença acima disso gera infração e aviso simulado ao vendedor responsável pela revenda.
                Nenhum scraping real: anúncios fictícios do seed.</p>
              <p className="muted">{audit.checked} anúncios verificados · {audit.infractionCount} infrações · {audit.compliantPct.toFixed(1)}% em conformidade</p>
            </section>
            <section className="panel">
              <h2>Revendas com mais infrações</h2>
              {audit.byReseller.map((r) => (
                <div className="row" key={r.resellerId}>
                  <div className="row-head"><span>{r.resellerName}</span><strong>{r.infractions} de {r.listings} anúncios</strong></div>
                  <Bar value={r.infractions} max={maxInfractions} color="#ef4444" />
                  <p className="muted">Responsável: {r.responsibleSeller}</p>
                </div>
              ))}
            </section>
            <section className="panel">
              <h2>Alertas gerados</h2>
              <div className="table-wrap">
                <table className="alert-table">
                  <thead><tr><th>Revenda</th><th>Produto</th><th>Site</th><th>Anúncio</th><th>Diferença</th><th>Severidade</th><th>Aviso para</th></tr></thead>
                  <tbody>
                    {audit.infractions.map((i, idx) => (
                      <tr key={idx}>
                        <td data-label="Revenda">{i.resellerName}<span className="muted block">{i.marketplace}</span></td>
                        <td data-label="Produto">{i.productName}</td>
                        <td data-label="Preço no site">{brl(i.sitePrice)}</td>
                        <td data-label="Preço do anúncio">{brl(i.listedPrice)}</td>
                        <td data-label="Diferença" className={i.diffPct < 0 ? "down" : "up"}>{pct(i.diffPct)}</td>
                        <td data-label="Severidade"><span className={`badge ${i.severity}`}>{i.severity}</span></td>
                        <td data-label="Aviso para"><span>{i.alertTo}<span className="muted block">{i.alertStatus}</span></span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {tab === "relatorio" && (
          <section className="panel">
            <h2>Relatório geral da manhã para a diretoria</h2>
            <p className="muted">Gerado por template determinístico a partir dos KPIs e da auditoria. Sem modelo de linguagem, sem chave de API.</p>
            <pre className="report">{report}</pre>
            <button className="primary" onClick={() => { navigator.clipboard?.writeText(report); setCopied(true); }}>
              {copied ? "Relatório copiado" : "Copiar relatório"}
            </button>
          </section>
        )}

        {tab === "pipeline" && (
          <section className="panel">
            <h2>Pipeline do agente</h2>
            <p>Coleta simulada por adapters de API e webhook, normalização, consolidação, auditoria e relatório.
              No sistema real os nós eram orquestrados com LangGraph, Redis/Celery e cron; aqui são funções
              determinísticas com os mesmos nós, para rodar sem infraestrutura.</p>
            <div className="actions">
              <button className="primary" onClick={runPipeline}>Executar agente agora</button>
              <button onClick={simulateWebhook}>Simular webhook de pedido</button>
            </div>
            {extraOrders > 0 && <p className="muted">{extraOrders} pedido(s) simulado(s) já refletido(s) nos KPIs.</p>}
            <ol className="log">
              {pipelineLog.map((line, i) => <li key={i}>{line}</li>)}
            </ol>
            {!pipelineLog.length && <p className="muted">Nenhuma execução nesta sessão ainda.</p>}
          </section>
        )}
      </main>

      <footer>
        <p>Projeto de portfólio com marca, produtos, vendedores, revendas e valores 100% fictícios.
          Inspirado apenas no fluxo genérico de um agente auditor de vendas e marketplaces.</p>
      </footer>

      <nav className="bottom-nav">
        {tabs.map((t) => (
          <button key={t.id} className={tab === t.id ? "active" : ""} onClick={() => setTab(t.id)}>
            {t.label.replace("Visão geral", "Geral").replace("Canais e ranking", "Canais").replace("Auditoria de preço", "Auditoria").replace("Relatório da manhã", "Relatório").replace("Pipeline do agente", "Pipeline")}
          </button>
        ))}
      </nav>
    </div>
  );
}
