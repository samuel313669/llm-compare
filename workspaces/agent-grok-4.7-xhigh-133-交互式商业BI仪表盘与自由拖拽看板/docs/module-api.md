# DataDeck 模块接口（阶段 1 冻结）

全局命名空间均挂到 `window` 的普通函数/对象，构建时按文件顺序拼接，禁止 ES module。

## 00-util.js

- `DD.mulberry32(seed)` → `() => [0,1)`
- `DD.hashSeed(str)` → uint32
- `DD.clamp`, `DD.lerp`, `DD.sum`, `DD.avg`, `DD.uniq`, `DD.groupBy`
- `DD.fmtNum`, `DD.fmtInt`, `DD.fmtCur`, `DD.fmtPct`, `DD.fmtDelta`
- `DD.parseDate`, `DD.isoDate`, `DD.addDays`, `DD.weekKey`, `DD.monthKey`
- `DD.downloadText(filename, text, mime)`
- `DD.qs`, `DD.qsa`, `DD.el`

## 10-data.js

`DD.Data.presets()` → `{ ecommerce, saas, ev }`，每套：

```
{
  id, name, seed, timeField, timeGrain, currency,
  dimensions: [{ key, label }],
  measures: [{ key, label, format }],
  searchFields: [key],
  kpiDefs: [{ id, label, measure, agg, format, invert }],
  defaults: { trendMetric, barDim, barGroup, donutDim, bubbleX, bubbleY, bubbleSize, heatMetric, heatRow },
  funnel: [{ id, label, field }],
  records: [ {...} ]
}
```

记录数 ≥ 600。同一种子两次生成结果 JSON 全等。

`DD.Data.parseCSV(text)` → `{ headers, rows, delimiter }`
`DD.Data.inferSchema(headers, rows)` → `{ fields: [{ key, label, role: time|dimension|measure, type }] }`
`DD.Data.fromCSV(text, name)` → 与 preset 同结构的 dataset（id=`csv`）
`DD.Data.toCSV(records, fields)` → 含 BOM 的 CSV 文本

### 字段

电商：`date, region, country, channel, category, aov, orders, revenue, margin, returned, sessions, carts, checkouts`
SaaS：`month, tier, source, plan, mrr, newCustomers, churned, activeSeats, nps, leads, trials, paid`
车企：`quarter, market, model, powertrain, deliveries, avgPrice, unitMargin, deliveryDays, inquiries, testdrives, bookings`

## 20-query.js

- `DD.Query.filter(records, dataset, filters, { ignoreCrossId })`
- `DD.Query.kpis(records, dataset, prevRecords, yoyRecords)`
- `DD.Query.series(records, dataset, metric, grain)`
- `DD.Query.rank(records, dataset, dim, metric, groupDim)`
- `DD.Query.funnel(records, dataset)`
- `DD.Query.insight(records, dataset, chart)`
