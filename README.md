# Agente Auditor de Vendas e Marketplaces

Agente que consolida vendas de todos os canais, audita o preço que revendas
anunciam nos marketplaces e entrega o relatório da manhã para a diretoria.

Projeto de portfólio com **dados 100% fictícios**. A marca Prisma Lar, os
produtos, os vendedores, as revendas e os valores foram inventados para esta
demonstração. O projeto é inspirado apenas no fluxo genérico de um agente
auditor de vendas, sem dado, marca, código ou regra confidencial de nenhuma
empresa real. Nenhum scraping real de marketplace, nenhuma penalidade real,
nenhum aviso real enviado.

## Demo online

Dashboard estático publicado no GitHub Pages (após a publicação do
repositório): https://jackevmanoel.github.io/agente-auditor-vendas/

A demo roda as mesmas regras de cálculo no navegador sobre o mesmo seed
fictício da API, então os números batem com os testes.

## Problema

Quem vende em loja própria, marketplaces, telefone/WhatsApp e presencial
acorda sem saber quanto vendeu ontem, em qual canal, com qual margem, se o
investimento em ads se pagou e se alguma revenda está anunciando abaixo do
preço do site. Quando isso depende de planilha manual, o relatório chega
tarde e a infração de preço só aparece quando já virou prejuízo.

## Solução entregue

- Coleta simulada por canal via adapters de API mock e webhook
  (`POST /webhooks/{canal}`), com fila de ingestão em memória
- Consolidação diária e por período (7 ou 30 dias) com comparativo do
  período anterior de mesmo tamanho
- KPIs: meta proporcional, vendido total, por canal, por produto,
  vendedores que mais venderam, margem bruta, investimento em ads,
  ROAS e ROI de marketing
- Auditoria de preço: revenda deve anunciar pelo mesmo preço do site
  (tolerância de 0,5%); diferença acima gera infração com severidade,
  ranking de revendas com mais infrações e aviso simulado enfileirado
  para o vendedor responsável
- Relatório geral da manhã para a diretoria, gerado por template
  determinístico a partir dos KPIs e da auditoria
- Dashboard web clicável, mobile-first, com gráfico diário, barras por
  canal/produto/vendedor/revenda e execução do pipeline na tela

## Arquitetura

```
adapters simulados (API mock + webhook por canal)
        |
        v
pipeline do agente (nós determinísticos)
  coletar -> normalizar -> consolidar -> auditar-preco -> relatar
        |
        +--> API FastAPI (apps/api) ......... /kpis /audit /report/morning
        +--> Dashboard React (apps/web) ..... demo estática no GitHub Pages
        |
   data/seed.json (fictício, gerado por scripts/generate_seed.py)
```

No sistema real que inspirou este projeto, os nós eram orquestrados com
LangGraph, filas Redis/Celery, PostgreSQL/Supabase, cron de hora em hora e
dashboard React/Next.js. Aqui a orquestração é uma função explícita com os
mesmos nós (`apps/api/app/pipeline.py`), para rodar sem infraestrutura e
sem chave de modelo de linguagem. As regras existem em Python
(`apps/api/app/domain.py`) e espelhadas em TypeScript
(`apps/web/src/domain.ts`) para a demo estática; os testes dos dois lados
usam os mesmos números e precisam concordar.

## Regras de cálculo

- Meta do período: meta mensal proporcional aos dias (7 ou 30)
- Margem bruta: receita menos custo dos pedidos
- ROAS: receita dividida pelo investimento em ads
- ROI de marketing: (margem bruta menos ads) dividido pelo ads
- Comparativo: período anterior imediatamente anterior, mesmo tamanho
- Infração de preço: diferença percentual entre anúncio e site acima de
  0,5%; severidade alta a partir de 10%, média a partir de 5%
- Vendedor identificado só nos canais telefone/WhatsApp e presencial

## Como rodar

Pré-requisitos: Node 22+, Python 3.12+.

```bash
npm install
npm test            # testes Python + TypeScript das regras
npm run build       # build do dashboard
npm run dev:web     # dashboard em http://localhost:5173

pip install -r apps/api/requirements.txt
npm run dev:api     # API em http://localhost:8000 (/docs para explorar)
```

Regerar o seed fictício (determinístico, mesma saída sempre):

```bash
npm run seed
```

## Decisões técnicas

- Sem IA mágica: agente aqui é pipeline com regras explícitas, cálculo
  determinístico e relatório por template. Uma camada de resumo com
  modelo de linguagem seria adapter opcional, nunca requisito.
- Seed único compartilhado entre API e demo, para os números não divergirem.
- Testes das regras só com biblioteca padrão (unittest e node:test),
  sem dependência que exija rede ou generate para validar.
- CI no GitHub Actions: testes Python, sintaxe da API, testes TypeScript
  e build do dashboard. Pages publica a demo a cada push na main.
- Visual com cores sólidas, sem degradê, hover rosa, sem emoji na interface.

## Limites honestos

- Coleta é simulada: nenhum marketplace, ERP ou plataforma de ads real é
  acessado; os adapters mostram o contrato, não a integração.
- Avisos ao vendedor responsável são enfileirados em memória, não enviados.
- Ingestão não persiste: reiniciar a API limpa a fila de webhooks.
- PostgreSQL, Redis/Celery e LangGraph do sistema real não estão neste
  recorte; entraram como arquitetura de referência e roadmap.

## Roadmap

1. Persistência PostgreSQL com histórico diário e snapshots de auditoria
2. Fila Redis/Celery e cron de hora em hora, com retry por adapter
3. Orquestração dos nós com LangGraph e trilha de execução auditável
4. Adapters reais atrás de credencial (marketplace, ads, ERP) com testes
   de contrato a partir dos mocks atuais
5. Envio real do relatório da manhã (e-mail/WhatsApp) com opt-in
