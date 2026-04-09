# Atvila Amazon Fee Audit Dashboard

A comprehensive Amazon EU performance analytics and operations dashboard for Atvila client.

## Modules

### Analytics
- **Overview** — KPI cards, monthly revenue vs fees, marketplace status table
- **Marketplaces** — Per-market fee rate trends, profitability comparison (DE, FR, IT, UK, ES)
- **Products** — FBA vs FBM analysis, fee rate by product, ASIN-level breakdown
- **Fee Audit** — Root cause analysis, cost composition, prioritized action plan
- **Upload CSV** — Upload Amazon transaction CSVs for instant fee analysis

### Tools
- **Order Planner** — Demand forecasting & order quantity calculator (pessimistic/base/optimistic)
- **FBM Orders** — Amazon FBM order analysis with Amazon↔Internal SKU mapping, PDF export
- **XML Feed** — Product catalog XML generator scraped from atvila.lt (954 products)
- **Shipping Labels** — Parse Amazon unshipped orders .txt → generate Alsendo XLSX import file

## Stack
- React 19 + TypeScript
- Tailwind CSS 4 + shadcn/ui
- Recharts for data visualization
- xlsx for XLSX generation
- Vite

## Setup
```bash
pnpm install
pnpm dev
```

## Data
Real Amazon Seller Central transaction data (Jan–Mar 2026) for 5 EU marketplaces: DE, FR, IT, UK, ES.
