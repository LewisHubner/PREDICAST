import { getServerSession } from 'next-auth/next'
import { authOptions } from './api/auth/[...nextauth]'
import { signOut, useSession } from 'next-auth/react'
import { useState, useEffect, useMemo } from 'react'
import {
  ComposedChart, BarChart, Bar, Area, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, PieChart, Pie, Cell, ReferenceLine,
} from 'recharts'

// ─── Constants ───────────────────────────────────────────────────────────────

const BLUE = '#1a237e'
const BLUE_LIGHT = '#3b82f6'
const GREEN = '#43a047'
const ORANGE = '#f59e0b'
const RED = '#ef4444'
const PURPLE = '#8b5cf6'
const TEAL = '#06b6d4'
const SKU_COLORS = ['#1a237e','#3b82f6','#43a047','#f59e0b','#ef4444','#8b5cf6','#06b6d4']

const fmt = v => (typeof v === 'number' ? Math.round(v).toLocaleString('es-PE') : v)
const fmtDec = (v, d = 1) => (typeof v === 'number' ? v.toFixed(d) : v)

const MODULES = [
  {
    id: 'historico',
    label: 'Histórico de Ventas y Stock',
    description: 'Resumen ejecutivo, análisis por producto y exploración de datos históricos de ventas y stock.',
    color: '#1a237e',
    bg: '#eff6ff',
    accent: '#3b82f6',
    icon: '📊',
    roles: ['admin', 'gerente_financiero'],
    tabs: [
      { id: 'resumen',            label: 'Resumen Ejecutivo'     },
      { id: 'producto',           label: 'Por Producto'          },
      { id: 'analisis_productos',  label: 'Análisis de Productos'   },
      { id: 'canal_mercado',       label: 'Canal y Mercado'         },
      { id: 'modelo_comparativa',  label: 'Comparativa de Modelos'  },
    ],
  },
  {
    id: 'finanzas',
    label: 'Módulo Finanzas',
    description: 'Proyección de costos de planchas metálicas, inversión semanal por producto y análisis financiero de producción.',
    color: '#0e7490',
    bg: '#f0fdfe',
    accent: '#06b6d4',
    icon: '💰',
    roles: ['admin', 'gerente_financiero'],
    tabs: [
      { id: 'costo_planchas',   label: 'Inversión de Planchas' },
      { id: 'rentabilidad_sku', label: 'Rentabilidad por SKU' },
      { id: 'costos_laborales', label: 'Costos Laborales' },
    ],
  },
  {
    id: 'produccion',
    label: 'Módulo Producción',
    description: 'Planificación operativa, análisis de GAP y calendario de producción con safety stock dinámico.',
    color: '#166534',
    bg: '#f0fdf4',
    accent: '#43a047',
    icon: '🏭',
    roles: ['admin', 'gerente_produccion'],
    tabs: [
      { id: 'produccion',  label: 'Plan de Producción' },
      { id: 'asignacion',  label: 'Asignación de Operarios' },
      { id: 'ingesta',     label: 'Actualización de Datos' },
    ],
  },
  {
    id: 'admin',
    label: 'Administración',
    description: 'Gestión de usuarios, asignación de roles y control de accesos al sistema.',
    color: '#7c3aed',
    bg: '#f5f3ff',
    accent: '#8b5cf6',
    icon: '⚙️',
    roles: ['admin'],
    tabs: [
      { id: 'admin', label: 'Usuarios' },
    ],
  },
]

// ─── Plancha config ───────────────────────────────────────────────────────────

// Fallback mientras carga la config del servidor
const PLANCHA_CONFIG_DEFAULT = {
  precios: { '0.75': 129.95, '1.20': 201.63 },
  skus: {
    CER001:  { tipo: '0.75', prod_por_plancha: 141 },
    CER005:  { tipo: '0.75', prod_por_plancha: 141 },
    CEO001:  { tipo: '0.75', prod_por_plancha: 113 },
    CEO006:  { tipo: '0.75', prod_por_plancha: 113 },
    CER008:  { tipo: '1.20', prod_por_plancha: 115 },
    CER004:  { tipo: '1.20', prod_por_plancha: 141 },
    CERE002: { tipo: '1.20', prod_por_plancha: 141 },
  },
}

function visibleModules(roles) {
  return MODULES.filter(m => m.roles.some(r => roles.includes(r)))
}

// ─── Small helpers ────────────────────────────────────────────────────────────

function StatCard({ label, value, sub, color = BLUE, bg = '#f0f4ff' }) {
  return (
    <div style={{ background: bg, padding: '14px 18px', borderRadius: 8, borderLeft: `4px solid ${color}`, minWidth: 150, flex: 1 }}>
      <div style={{ fontSize: 11, color: '#666', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: '#888', marginTop: 2 }}>{sub}</div>}
    </div>
  )
}

function SectionTitle({ children, sub, right }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12, marginTop: 24 }}>
      <div>
        <h2 style={{ color: BLUE, margin: 0, fontSize: 17, fontWeight: 700 }}>{children}</h2>
        {sub && <p style={{ color: '#666', margin: '4px 0 0', fontSize: 13 }}>{sub}</p>}
      </div>
      {right && <div style={{ flexShrink: 0, marginLeft: 12, marginTop: 4 }}>{right}</div>}
    </div>
  )
}

function RangeSelector({ value, onChange, options }) {
  return (
    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
      {options.map(opt => (
        <button key={opt.label} onClick={() => onChange(opt.value)}
          style={{
            padding: '3px 10px', borderRadius: 14,
            border: `1px solid ${value === opt.value ? BLUE : '#cbd5e1'}`,
            background: value === opt.value ? BLUE : '#f8fafc',
            color: value === opt.value ? '#fff' : '#64748b',
            cursor: 'pointer', fontSize: 12, fontWeight: 600,
          }}>
          {opt.label}
        </button>
      ))}
    </div>
  )
}

function Alert({ type = 'info', children }) {
  const colors = {
    info:    { bg: '#eff6ff', border: BLUE_LIGHT, text: '#1e40af' },
    success: { bg: '#f0fdf4', border: GREEN,      text: '#166534' },
    warning: { bg: '#fffbeb', border: ORANGE,     text: '#92400e' },
    danger:  { bg: '#fef2f2', border: RED,        text: '#991b1b' },
  }
  const c = colors[type] || colors.info
  return (
    <div style={{ background: c.bg, border: `1px solid ${c.border}`, borderLeft: `4px solid ${c.border}`, borderRadius: 6, padding: '10px 14px', color: c.text, fontSize: 13, marginBottom: 10 }}>
      {children}
    </div>
  )
}

function SkuSelect({ skus, value, onChange, pareto }) {
  const descMap = useMemo(() => {
    const m = {}
    pareto.forEach(r => { m[r.codigo] = r.descripcion })
    return m
  }, [pareto])
  return (
    <select
      value={value || ''}
      onChange={e => onChange(e.target.value)}
      style={{ padding: '7px 12px', fontSize: 14, borderRadius: 6, border: '1px solid #ccc', minWidth: 220 }}
    >
      {skus.map(s => (
        <option key={s} value={s}>{s}{descMap[s] ? ` — ${descMap[s].slice(0, 30)}` : ''}</option>
      ))}
    </select>
  )
}

// ─── Tab: Resumen Ejecutivo ───────────────────────────────────────────────────

const RANGE_SEMANAL = [
  { label: '1 año',  value: 52  },
  { label: '2 años', value: 104 },
  { label: '3 años', value: 156 },
  { label: 'Todo',   value: 0   },
]

function TabResumen({ pareto, semanal, canal }) {
  const totalVentas = semanal.reduce((s, r) => s + (r.ventas || 0), 0)
  const totalProd   = semanal.reduce((s, r) => s + (r.produccion || 0), 0)
  const periodoDesde = semanal[0]?.semana || ''
  const periodoHasta = semanal[semanal.length - 1]?.semana || ''

  const skuTotals = pareto.slice(0, 7).map((p, i) => ({
    sku: p.codigo,
    total: Math.round(p.ventas),
    fill: SKU_COLORS[i % SKU_COLORS.length],
  }))

  const [semWeeks, setSemWeeks] = useState(104)
  const semanalSlice = semWeeks ? semanal.slice(-semWeeks) : semanal
  const semTick = semanalSlice.length <= 52 ? 6 : semanalSlice.length <= 104 ? 12 : semanalSlice.length <= 156 ? 18 : 26
  const semFrom = semanalSlice[0]?.semana || ''
  const semTo   = semanalSlice[semanalSlice.length - 1]?.semana || ''

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 24 }}>
        <StatCard label="SKUs monitoreados" value={pareto.length} sub="Productos activos" color={BLUE} />
        <StatCard label="Total ventas históricas" value={fmt(totalVentas)} sub={periodoDesde ? `${periodoDesde} → ${periodoHasta}` : 'acumulado'} color={GREEN} />
        <StatCard label="Total producción histórica" value={fmt(totalProd)} sub="unidades ingresadas" color={ORANGE} />
      </div>

      <SectionTitle
        sub={semFrom ? `${semFrom} → ${semTo} — ventas y producción global consolidadas` : 'Ventas y producción global consolidadas'}
        right={<RangeSelector value={semWeeks} onChange={setSemWeeks} options={RANGE_SEMANAL} />}
      >
        Serie histórica global
      </SectionTitle>
      <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: 8, padding: '12px 8px' }}>
        <ResponsiveContainer width="100%" height={280}>
          <ComposedChart data={semanalSlice} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="semana" tick={{ fontSize: 10 }} tickFormatter={(v, i) => i % semTick === 0 ? v : ''} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={fmt} />
            <Tooltip formatter={(v, n) => [fmt(v), n === 'ventas' ? 'Ventas' : n === 'produccion' ? 'Producción' : 'Stock']} />
            <Legend formatter={v => ({ ventas: 'Ventas', produccion: 'Producción', stock: 'Stock' }[v] ?? v)} />
            <Area dataKey="stock" name="stock" stroke={TEAL} fill={TEAL} fillOpacity={0.1} dot={false} />
            <Line dataKey="produccion" name="produccion" stroke={ORANGE} strokeWidth={1.5} dot={false} />
            <Line dataKey="ventas" name="ventas" stroke={GREEN} strokeWidth={2} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div style={{ display: 'flex', gap: 20, marginTop: 8, flexWrap: 'wrap' }}>
        <div style={{ flex: 2, minWidth: 300 }}>
          <SectionTitle sub="Volumen total de ventas históricas por referencia (Pareto)">
            Ventas por producto
          </SectionTitle>
          <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: 8, padding: '12px 8px' }}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart layout="vertical" data={skuTotals} margin={{ left: 10, right: 50 }}>
                <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={fmt} />
                <YAxis type="category" dataKey="sku" width={70} tick={{ fontSize: 12, fontWeight: 600 }} />
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <Tooltip formatter={(v, n) => [fmt(v), 'Ventas históricas (u)']} labelFormatter={label => {
                  const p = pareto.find(r => r.codigo === label)
                  return p ? `${label} — ${p.descripcion.slice(0, 40)}` : label
                }} />
                <Bar dataKey="total" name="Ventas históricas" radius={[0, 4, 4, 0]}
                  label={{ position: 'right', formatter: fmt, fontSize: 10, fill: '#555' }}>
                  {skuTotals.map((e, i) => <Cell key={i} fill={e.fill} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 220 }}>
          <SectionTitle sub="Distribución de ventas históricas por canal">Canal de ventas</SectionTitle>
          <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: 8, padding: '12px 8px' }}>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={canal} dataKey="ventas" nameKey="canal"
                  cx="50%" cy="50%" outerRadius={80}
                  label={({ canal: c, percent }) => `${c}: ${(percent * 100).toFixed(0)}%`}
                  labelLine={false}
                >
                  {canal.map((_, i) => <Cell key={i} fill={[BLUE, GREEN][i % 2]} />)}
                </Pie>
                <Tooltip formatter={v => fmt(v)} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Tab: Por Producto ────────────────────────────────────────────────────────

const RANGE_MENSUAL = [
  { label: '1 año',  value: 12 },
  { label: '2 años', value: 24 },
  { label: '3 años', value: 36 },
  { label: 'Todo',   value: 0  },
]

function TabProducto({ sku, setSku, historical, pareto, gap, eficiencia, predictions }) {
  const skuList = pareto.map(r => r.codigo)
  const [lagMonths, setLagMonths] = useState(36)
  const [gapWeeks, setGapWeeks] = useState(104)

  const skuEfic = eficiencia.find(r => r.codigo === sku) || null
  const gapSlice = gapWeeks ? gap.slice(-gapWeeks) : gap
  const gapTick = gapSlice.length <= 52 ? 6 : gapSlice.length <= 104 ? 8 : gapSlice.length <= 156 ? 12 : 20
  const forecastData = predictions?.[sku] || []
  const avgDemanda = forecastData.length ? forecastData.reduce((s, r) => s + r.forecast, 0) / forecastData.length : 0
  const avgProd = gapSlice.length ? gapSlice.reduce((s, r) => s + r.produccion, 0) / gapSlice.length : 0
  const gapRatio = avgProd > 0 ? (avgDemanda / avgProd) * 100 : 0

  const descMap = useMemo(() => {
    const m = {}
    pareto.forEach(r => { m[r.codigo] = r.descripcion })
    return m
  }, [pareto])

  // Annual ventas vs produccion + overproduction gap
  const annualData = useMemo(() => {
    const byYear = {}
    historical.forEach(h => {
      const year = h.semana ? h.semana.slice(0, 4) : null
      if (!year || isNaN(+year)) return
      if (!byYear[year]) byYear[year] = { year, ventas: 0, produccion: 0 }
      byYear[year].ventas += h.ventas || 0
      byYear[year].produccion += h.produccion || 0
    })
    return Object.values(byYear)
      .sort((a, b) => a.year.localeCompare(b.year))
      .map(r => ({ ...r, ventas: Math.round(r.ventas), produccion: Math.round(r.produccion), gap: Math.round(r.produccion - r.ventas) }))
  }, [historical])

  // Monthly produccion vs ventas del mes anterior (company production logic)
  const monthlyLagData = useMemo(() => {
    const byMonth = {}
    historical.forEach(h => {
      const key = h.semana ? h.semana.slice(0, 7) : null
      if (!key || key.length < 7) return
      if (!byMonth[key]) byMonth[key] = { label: key, ventas: 0, produccion: 0 }
      byMonth[key].ventas += h.ventas || 0
      byMonth[key].produccion += h.produccion || 0
    })
    const months = Object.values(byMonth).sort((a, b) => a.label.localeCompare(b.label))
    return months.map((m, i) => ({
      label: m.label,
      produccion: Math.round(m.produccion),
      ventas_anterior: i > 0 ? Math.round(months[i - 1].ventas) : null,
    }))
  }, [historical])

  // Summary stats for annual view
  const totalOverprod = annualData.reduce((s, r) => s + (r.gap > 0 ? r.gap : 0), 0)
  const avgGapPct = annualData.length
    ? annualData.reduce((s, r) => s + (r.ventas > 0 ? (r.gap / r.ventas) * 100 : 0), 0) / annualData.length
    : 0

  return (
    <div>
      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 20 }}>
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#555', marginBottom: 4 }}>PRODUCTO (SKU)</label>
          <SkuSelect skus={skuList} value={sku} onChange={setSku} pareto={pareto} />
        </div>
      </div>

      {descMap[sku] && (
        <p style={{ color: '#555', fontSize: 13, marginBottom: 16, fontStyle: 'italic' }}>{descMap[sku]}</p>
      )}

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 24 }}>
        <StatCard label="Sobreproducción acumulada" value={fmt(totalOverprod)} color={totalOverprod > 0 ? ORANGE : GREEN} sub="unidades totales sobre ventas" />
        <StatCard label="Gap promedio anual" value={`${fmtDec(avgGapPct, 1)}%`} color={avgGapPct > 10 ? ORANGE : GREEN} sub="(producción − ventas) / ventas" />
      </div>

      <SectionTitle sub="Comparativa anual de ventas totales vs producción ingresada — el gap muestra la sobreproducción de cada año">
        Ventas vs Producción por año — {sku}
      </SectionTitle>
      <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: 8, padding: '12px 8px', marginBottom: 24 }}>
        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart data={annualData} margin={{ top: 10, right: 40, left: 10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="year" tick={{ fontSize: 12 }} />
            <YAxis yAxisId="left" tick={{ fontSize: 11 }} tickFormatter={fmt} />
            <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} tickFormatter={fmt} />
            <Tooltip formatter={(v, n) => [fmt(v), { ventas: 'Ventas', produccion: 'Producción', gap: 'Gap (Prod − Ventas)' }[n] ?? n]} />
            <Legend formatter={v => ({ ventas: 'Ventas', produccion: 'Producción', gap: 'Gap sobreproducción' }[v] ?? v)} />
            <Bar yAxisId="left" dataKey="ventas" name="ventas" fill={GREEN} opacity={0.85} />
            <Bar yAxisId="left" dataKey="produccion" name="produccion" fill={BLUE_LIGHT} opacity={0.85} />
            <Line yAxisId="right" dataKey="gap" name="gap" stroke={ORANGE} strokeWidth={2.5} dot={{ r: 5, fill: ORANGE }} />
            <ReferenceLine yAxisId="right" y={0} stroke="#999" strokeDasharray="4 4" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <SectionTitle
        sub="Producción mensual (línea) vs ventas del mes anterior (barras) — si la empresa produce en base a ventas previas + % crecimiento, ambas curvas deben seguir el mismo patrón"
        right={<RangeSelector value={lagMonths} onChange={setLagMonths} options={RANGE_MENSUAL} />}
      >
        Lógica de producción mensual — {sku}
      </SectionTitle>
      <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: 8, padding: '12px 8px', marginBottom: 8 }}>
        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart data={lagMonths ? monthlyLagData.slice(-lagMonths) : monthlyLagData} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="label" tick={{ fontSize: 10 }} tickFormatter={(v, i) => i % 3 === 0 ? v : ''} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={fmt} />
            <Tooltip formatter={(v, n) => [fmt(v), { produccion: 'Producción (mes t)', ventas_anterior: 'Ventas mes anterior (t−1)' }[n] ?? n]} />
            <Legend formatter={v => ({ produccion: 'Producción (mes t)', ventas_anterior: 'Ventas mes anterior (t−1)' }[v] ?? v)} />
            <Bar dataKey="ventas_anterior" name="ventas_anterior" fill={GREEN} opacity={0.6} />
            <Line dataKey="produccion" name="produccion" stroke={BLUE} strokeWidth={2} dot={false} connectNulls />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p style={{ fontSize: 12, color: '#888', marginTop: 6, marginBottom: 24 }}>
        Si la empresa sigue la lógica de producir según ventas del mes anterior, la línea azul debería tener el mismo patrón que las barras verdes desplazadas un mes.
      </p>

      {/* ── GAP / Planificación ───────────────────────────────────────────── */}
      {skuEfic && (
        <>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
            <StatCard label="Producción total histórica" value={fmt(skuEfic.produccion_total)} sub="unidades" color={BLUE} />
            <StatCard label="Ventas totales históricas" value={fmt(skuEfic.ventas_total)} sub="unidades" color={GREEN} />
            <StatCard label="GAP acumulado (planchas)" value={fmtDec(skuEfic.planchas_gap)} sub="planchas excedente" color={ORANGE} />
            <StatCard label="Eficiencia productiva" value={`${fmtDec(skuEfic.eficiencia)}%`} sub="Ventas / Producción" color={skuEfic.eficiencia >= 98 ? GREEN : ORANGE} />
            <StatCard label="Ahorro potencial" value={`S/ ${fmt(skuEfic.ahorro)}`} sub="optimizando producción" color={PURPLE} />
          </div>
          {skuEfic.eficiencia < 95 && (
            <Alert type="warning">Eficiencia {fmtDec(skuEfic.eficiencia)}% — existe margen de mejora ajustando lotes de producción a la demanda real.</Alert>
          )}
          {skuEfic.eficiencia >= 98 && (
            <Alert type="success">Alta eficiencia operativa ({fmtDec(skuEfic.eficiencia)}%). Producción alineada con demanda real.</Alert>
          )}
        </>
      )}

      <SectionTitle
        sub={gapSlice[0]?.semana ? `${gapSlice[0].semana} → ${gapSlice[gapSlice.length - 1]?.semana} — comparación semanal ventas vs producción real` : 'Comparación semanal ventas vs producción real'}
        right={<RangeSelector value={gapWeeks} onChange={setGapWeeks} options={RANGE_SEMANAL} />}
      >
        Ventas vs Producción semanal — {sku}
      </SectionTitle>
      <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: 8, padding: '12px 8px', marginBottom: 20 }}>
        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart data={gapSlice} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="semana" tick={{ fontSize: 10 }} tickFormatter={(v, i) => i % gapTick === 0 ? v : ''} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={fmt} />
            <Tooltip formatter={(v, n) => [fmt(v), { ventas: 'Ventas', produccion: 'Producción' }[n] ?? n]} />
            <Legend formatter={v => ({ ventas: 'Ventas reales', produccion: 'Producción ingresada' }[v] ?? v)} />
            <Area dataKey="produccion" name="produccion" stroke={ORANGE} fill={ORANGE} fillOpacity={0.15} dot={false} />
            <Line dataKey="ventas" name="ventas" stroke={GREEN} strokeWidth={2} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 24 }}>
        <StatCard label="Producción media histórica/semana" value={fmt(avgProd)} color={ORANGE} />
        {gapRatio > 0 && (
          <StatCard label="Cobertura de demanda" value={`${fmtDec(gapRatio)}%`} color={gapRatio >= 100 ? GREEN : RED} sub={gapRatio >= 100 ? 'Producción suficiente' : 'Producción insuficiente'} />
        )}
      </div>
    </div>
  )
}

// ─── Tab: Comparativa de Modelos ─────────────────────────────────────────────

const ALGO_COLORS = { XGBoost: '#1d4ed8', RandomForest: '#16a34a', Ridge: '#d97706', SES: '#7c3aed', ARIMA: '#be185d', MA4: '#0f766e', Naive: '#475569', Naive_Estacional: '#475569', Croston_SBA: '#9a3412' }
const ALGO_LABELS = { XGBoost: 'XGBoost', RandomForest: 'Random Forest', Ridge: 'Ridge' }
const ALGOS = ['XGBoost', 'RandomForest', 'Ridge']

function TabModeloComparativa({ modeloComparativa }) {
  const [selectedSku, setSelectedSku] = useState(null)

  if (!modeloComparativa.length) return (
    <div style={{ padding: 60, textAlign: 'center', color: '#64748b' }}>
      <div style={{ fontSize: 32, marginBottom: 12 }}>🤖</div>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>No hay reporte de optimización disponible.</div>
      <div style={{ fontSize: 13 }}>Ejecuta el pipeline desde Actualización de Datos para generar los resultados.</div>
    </div>
  )

  const r2Min = Math.min(...modeloComparativa.flatMap(d => ALGOS.map(a => d.comparativa[a]?.r2 ?? 1)))
  const yDomain = [Math.max(0, Math.floor(r2Min * 100 - 2) / 100), 1]

  const chartData = modeloComparativa.map(d => ({
    sku: d.sku,
    XGBoost:      d.comparativa.XGBoost?.r2      ?? null,
    RandomForest: d.comparativa.RandomForest?.r2  ?? null,
    Ridge:        d.comparativa.Ridge?.r2          ?? null,
  }))

  const ganadorCount = {}
  modeloComparativa.forEach(d => { ganadorCount[d.ganador] = (ganadorCount[d.ganador] || 0) + 1 })
  const topGanador = Object.entries(ganadorCount).sort((a, b) => b[1] - a[1])[0]

  const avgR2 = v => {
    const vals = modeloComparativa.map(d => d.comparativa[v]?.r2).filter(x => x != null)
    return vals.length ? vals.reduce((s, x) => s + x, 0) / vals.length : null
  }

  const detail = selectedSku ? modeloComparativa.find(d => d.sku === selectedSku) : null

  return (
    <div>
      {/* ── Summary cards ── */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 24 }}>
        <StatCard label="Algoritmo ganador" value={topGanador?.[0] ?? '—'} color={ALGO_COLORS[topGanador?.[0]] ?? BLUE}
          sub={`${topGanador?.[1] ?? 0} de ${modeloComparativa.length} SKUs`} />
        {ALGOS.map(a => {
          const avg = avgR2(a)
          return (
            <StatCard key={a} label={`R² promedio — ${ALGO_LABELS[a]}`}
              value={avg != null ? avg.toFixed(4) : '—'}
              color={ALGO_COLORS[a]}
              sub="año de prueba (últimas 52 semanas)" />
          )
        })}
      </div>

      {/* ── Grouped bar chart ── */}
      <SectionTitle sub="R² en el año de prueba (últimas 52 semanas, pronóstico a una semana) — el ganador se elige con validación cruzada anidada en entrenamiento">
        Comparación de R² por SKU y algoritmo
      </SectionTitle>
      <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: 8, padding: '12px 8px', marginBottom: 24 }}>
        <div style={{ display: 'flex', gap: 16, justifyContent: 'flex-end', marginBottom: 8, paddingRight: 16 }}>
          {ALGOS.map(a => (
            <span key={a} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#374151' }}>
              <span style={{ width: 12, height: 12, borderRadius: 2, background: ALGO_COLORS[a], display: 'inline-block' }} />
              {ALGO_LABELS[a]}
            </span>
          ))}
        </div>
        <ResponsiveContainer width="100%" height={320}>
          <BarChart data={chartData} margin={{ top: 5, right: 20, left: 10, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="sku" tick={{ fontSize: 11 }} angle={-20} textAnchor="end" interval={0} />
            <YAxis domain={yDomain} tick={{ fontSize: 11 }} tickFormatter={v => v.toFixed(3)} />
            <Tooltip formatter={(v, n) => [v?.toFixed(4) ?? '—', ALGO_LABELS[n] ?? n]} />
            {ALGOS.map(a => (
              <Bar key={a} dataKey={a} name={a} fill={ALGO_COLORS[a]} radius={[3, 3, 0, 0]} opacity={0.88} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* ── Comparison table ── */}
      <SectionTitle sub="Haz clic en una fila para ver los hiperparámetros del modelo ganador">
        Métricas por producto — modelo ganador vs. alternativas
      </SectionTitle>
      <div style={{ overflowX: 'auto', border: '1px solid #e0e0e0', borderRadius: 8, marginBottom: 24 }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 12 }}>
          <thead>
            <tr style={{ background: BLUE }}>
              {['SKU', 'Ganador', 'R² XGBoost', 'R² Random Forest', 'R² Ridge', 'MAE (ganador)', 'RMSE (ganador)'].map(h => (
                <th key={h} style={{ padding: '8px 12px', textAlign: 'center', color: '#fff', fontWeight: 600, whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {modeloComparativa.map((d, i) => {
              const isSelected = selectedSku === d.sku
              return (
                <tr key={d.sku} onClick={() => setSelectedSku(isSelected ? null : d.sku)}
                  style={{ background: isSelected ? '#eff6ff' : i % 2 === 0 ? '#fafafa' : '#fff', cursor: 'pointer' }}>
                  <td style={{ padding: '7px 12px', borderBottom: '1px solid #eee', fontWeight: 700, color: isSelected ? BLUE : '#374151', whiteSpace: 'nowrap' }}>{d.sku}</td>
                  <td style={{ padding: '7px 12px', borderBottom: '1px solid #eee', textAlign: 'center' }}>
                    <span style={{ background: ALGO_COLORS[d.ganador] ?? '#475569', color: '#fff', borderRadius: 10, padding: '2px 10px', fontWeight: 700, fontSize: 11 }}>
                      {d.ganador}
                    </span>
                  </td>
                  {ALGOS.map(a => {
                    const r2 = d.comparativa[a]?.r2
                    const isWinner = d.ganador === a
                    return (
                      <td key={a} style={{ padding: '7px 12px', borderBottom: '1px solid #eee', textAlign: 'center',
                        fontWeight: isWinner ? 800 : 400,
                        color: isWinner ? ALGO_COLORS[a] : '#374151',
                        background: isWinner ? (a === 'XGBoost' ? '#eff6ff' : a === 'RandomForest' ? '#f0fdf4' : '#fffbeb') : 'transparent',
                      }}>
                        {r2 != null ? r2.toFixed(4) : '—'}
                        {isWinner && <span style={{ marginLeft: 4, fontSize: 10 }}>✓</span>}
                      </td>
                    )
                  })}
                  <td style={{ padding: '7px 12px', borderBottom: '1px solid #eee', textAlign: 'center' }}>
                    {d.metricas.mae != null ? d.metricas.mae.toFixed(1) : '—'}
                  </td>
                  <td style={{ padding: '7px 12px', borderBottom: '1px solid #eee', textAlign: 'center' }}>
                    {d.metricas.rmse != null ? d.metricas.rmse.toFixed(1) : '—'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* ── Hyperparameters detail ── */}
      {detail && (
        <div style={{ background: '#fff', border: `2px solid ${ALGO_COLORS[detail.ganador] ?? BLUE}`, borderRadius: 10, padding: 20, marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <h3 style={{ margin: 0, color: ALGO_COLORS[detail.ganador] ?? BLUE, fontSize: 15, fontWeight: 700 }}>
              {detail.sku} — Hiperparámetros ganadores ({detail.ganador})
            </h3>
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {Object.entries(detail.hiperparametros).map(([k, v]) => (
              <div key={k} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 14px', minWidth: 120 }}>
                <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600, textTransform: 'uppercase', marginBottom: 2 }}>{k}</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: ALGO_COLORS[detail.ganador] ?? BLUE }}>{String(v)}</div>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 16 }}>
            <StatCard label="R² validación" value={detail.metricas.r2?.toFixed(4) ?? '—'} color={ALGO_COLORS[detail.ganador] ?? BLUE} />
            <StatCard label="MAE" value={detail.metricas.mae?.toFixed(1) ?? '—'} sub="unidades" color={ALGO_COLORS[detail.ganador] ?? BLUE} />
            <StatCard label="RMSE" value={detail.metricas.rmse?.toFixed(1) ?? '—'} sub="unidades" color={ALGO_COLORS[detail.ganador] ?? BLUE} />
            {detail.metricas.mape != null && (
              <StatCard label="MAPE" value={detail.metricas.mape.toFixed(1) + '%'} sub="error porcentual" color={ALGO_COLORS[detail.ganador] ?? BLUE} />
            )}
          </div>
        </div>
      )}

      {/* ── Métricas finales del ganador por producto ── */}
      <SectionTitle sub="Métricas de test del modelo seleccionado para cada SKU">
        Métricas del modelo ganador por producto
      </SectionTitle>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 16, marginBottom: 24 }}>
        {modeloComparativa.map(d => {
          const color = ALGO_COLORS[d.ganador] ?? BLUE
          return (
            <div key={d.sku} style={{ background: '#fff', border: `1px solid ${color}30`, borderLeft: `4px solid ${color}`, borderRadius: 10, padding: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <span style={{ fontWeight: 800, fontSize: 15, color: '#1e293b' }}>{d.sku}</span>
                <span style={{ background: color, color: '#fff', borderRadius: 10, padding: '2px 10px', fontWeight: 700, fontSize: 11 }}>{d.ganador}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                {[
                  { label: 'R²',   value: d.metricas.r2   != null ? d.metricas.r2.toFixed(4)              : '—', sub: 'coef. determinación' },
                  { label: 'MAE',  value: d.metricas.mae  != null ? d.metricas.mae.toFixed(1)             : '—', sub: 'unidades'            },
                  { label: 'RMSE', value: d.metricas.rmse != null ? d.metricas.rmse.toFixed(1)            : '—', sub: 'unidades'            },
                  { label: 'MAPE', value: d.metricas.mape != null ? d.metricas.mape.toFixed(1) + '%' : '—', sub: 'error porcentual' },
                ].map(m => (
                  <div key={m.label} style={{ background: '#f8fafc', borderRadius: 8, padding: '8px 12px' }}>
                    <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600, textTransform: 'uppercase', marginBottom: 2 }}>{m.label}</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color }}>{m.value}</div>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>{m.sub}</div>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ─── Tab: Análisis de Productos ──────────────────────────────────────────────

const MESES_LABEL = ['', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const SKU_LINE_COLORS = [BLUE, GREEN, ORANGE, RED, PURPLE, TEAL, '#f97316']

function TabAnalisisProductos({ resumenProductos, pareto }) {
  const descMap = useMemo(() => {
    const m = {}
    pareto.forEach(r => { m[r.codigo.trim()] = r.descripcion })
    return m
  }, [pareto])

  const enriched = resumenProductos.map(p => ({
    ...p,
    descripcion: descMap[p.codigo.trim()] || descMap[p.codigo.replace(/\s+/g, '')] || p.codigo,
  }))

  // Estacionalidad: normalized demand index per month (100 = annual avg)
  const estacionalData = MESES_LABEL.slice(1).map((label, i) => {
    const m = i + 1
    const row = { mes: label }
    enriched.forEach(p => {
      const total12 = p.por_mes.reduce((s, d) => s + d.ventas, 0)
      const avg = total12 / 12
      const mesVal = (p.por_mes.find(d => d.mes === m) || {}).ventas || 0
      row[p.codigo] = avg > 0 ? Math.round((mesVal / avg) * 100) : 0
    })
    return row
  })

  // Annual comparison: all skus by year
  const allAnios = [...new Set(enriched.flatMap(p => p.por_anio.map(a => a.anio)))].sort()
  const anualData = allAnios.map(anio => {
    const row = { anio }
    enriched.forEach(p => {
      const d = p.por_anio.find(a => a.anio === anio)
      row[p.codigo] = d ? d.ventas : null
    })
    return row
  })

  if (!enriched.length) return (
    <div style={{ padding: 60, textAlign: 'center', color: '#64748b' }}>
      <div style={{ fontSize: 32, marginBottom: 12 }}>📦</div>
      <div style={{ fontWeight: 600 }}>Ejecuta el pipeline para generar el análisis de productos.</div>
    </div>
  )

  return (
    <div>
      {/* ── 1. Impacto e Inversión ───────────────────────────────────────────── */}
      <SectionTitle sub="Total de unidades vendidas vs producidas por producto acumulado en todo el histórico — la brecha muestra cuánto se produjo sin lograr vender">
        Impacto por producto — ventas vs producción acumulada
      </SectionTitle>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
        {enriched.map(p => (
          <StatCard key={p.codigo} label={p.codigo}
            value={`${p.eficiencia}%`}
            color={p.eficiencia >= 95 ? GREEN : p.eficiencia >= 85 ? ORANGE : RED}
            sub="eficiencia ventas/producción" />
        ))}
      </div>

      <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: 8, padding: '12px 8px', marginBottom: 16 }}>
        <ResponsiveContainer width="100%" height={Math.max(260, enriched.length * 58)}>
          <BarChart layout="vertical" data={enriched} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={fmt} />
            <YAxis type="category" dataKey="codigo" width={80} tick={{ fontSize: 11 }} />
            <Tooltip formatter={(v, n) => [fmt(v), { total_produccion: 'Total producido (u)', total_ventas: 'Total vendido (u)' }[n] ?? n]} />
            <Legend formatter={v => ({ total_produccion: 'Total producido', total_ventas: 'Total vendido' }[v] ?? v)} />
            <Bar dataKey="total_produccion" name="total_produccion" fill={BLUE_LIGHT} opacity={0.75} radius={[0, 3, 3, 0]} />
            <Bar dataKey="total_ventas"     name="total_ventas"     fill={GREEN}      opacity={0.9}  radius={[0, 3, 3, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* ── 2. Tendencia anual por SKU ──────────────────────────────────────── */}
      <SectionTitle sub="Evolución del volumen de ventas anuales por producto — permite identificar cuáles SKUs crecen, decrecen o se mantienen estables">
        Tendencia anual de ventas por producto
      </SectionTitle>
      <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: 8, padding: '12px 8px', marginBottom: 32 }}>
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={anualData} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="anio" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={fmt} />
            <Tooltip formatter={(v, n) => [fmt(v), n]} />
            <Legend />
            {enriched.map((p, i) => (
              <Line key={p.codigo} dataKey={p.codigo} name={p.codigo}
                stroke={SKU_LINE_COLORS[i % SKU_LINE_COLORS.length]}
                strokeWidth={2} dot={{ r: 5, fill: SKU_LINE_COLORS[i % SKU_LINE_COLORS.length] }} connectNulls />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

    </div>
  )
}

// ─── Tab: Canal y Mercado ─────────────────────────────────────────────────────

function TabCanalMercado({ canalClientes, bodega, pareto }) {
  const { canal_por_producto = [], top_clientes = [] } = canalClientes

  // Pareto SKU set (normalized, no spaces)
  const paretoSet = useMemo(() => new Set((pareto || []).map(p => p.codigo.replace(/\s+/g, ''))), [pareto])

  // Build per-product stacked data — filtered to Pareto SKUs only
  const skuCanalMap = useMemo(() => {
    const m = {}
    canal_por_producto.forEach(r => {
      const cod = r.codigo.replace(/\s+/g, '')
      if (paretoSet.size > 0 && !paretoSet.has(cod)) return
      if (!m[cod]) m[cod] = {}
      m[cod][r.canal] = (m[cod][r.canal] || 0) + r.ventas
    })
    return m
  }, [canal_por_producto, paretoSet])

  const canales = [...new Set(canal_por_producto.map(r => r.canal))].filter(Boolean).sort()
  const CANAL_COLORS = { Online: BLUE, Presencial: GREEN }

  const stackedData = Object.entries(skuCanalMap).map(([sku, vals]) => {
    const total = Object.values(vals).reduce((s, v) => s + v, 0)
    const row = { sku, total }
    canales.forEach(c => {
      row[c] = vals[c] || 0
      row[`${c}_pct`] = total > 0 ? Math.round((row[c] / total) * 100) : 0
    })
    return row
  }).sort((a, b) => b.total - a.total)


  if (!canal_por_producto.length) return (
    <div style={{ padding: 60, textAlign: 'center', color: '#64748b' }}>
      <div style={{ fontSize: 32, marginBottom: 12 }}>📡</div>
      <div style={{ fontWeight: 600 }}>Ejecuta el pipeline para generar el análisis de canal y clientes.</div>
    </div>
  )

  return (
    <div>
      {/* ── 1. Canal por producto ─────────────────────────────────────────── */}
      <SectionTitle sub="Volumen de ventas por canal (Online vs Presencial) desglosado por producto — identifica qué canales potenciar por SKU">
        Canal de ventas por producto
      </SectionTitle>

      <div style={{ marginBottom: 24 }}>
        <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: 8, padding: '12px 8px' }}>
          <ResponsiveContainer width="100%" height={Math.max(240, stackedData.length * 56)}>
            <BarChart layout="vertical" data={stackedData} margin={{ top: 5, right: 50, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={fmt} />
              <YAxis type="category" dataKey="sku" width={80} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v, n) => [fmt(v), n]} />
              <Legend />
              {canales.map(c => (
                <Bar key={c} dataKey={c} name={c} stackId="a"
                  fill={CANAL_COLORS[c] || ORANGE}
                  label={canales.indexOf(c) === canales.length - 1
                    ? { position: 'right', formatter: (_, __, idx) => `${stackedData[idx]?.[`${c}_pct`] ?? ''}%`, fontSize: 10, fill: '#666' }
                    : false} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── 2. Concentración de clientes ─────────────────────────────────── */}
      <SectionTitle sub="Top 15 clientes por volumen total comprado — la curva naranja muestra el % acumulado (Pareto de clientes)">
        Concentración de clientes
      </SectionTitle>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        {top_clientes[0] && (
          <StatCard label="Cliente #1" value={top_clientes[0].cliente}
            color={BLUE} sub={`${fmt(top_clientes[0].ventas)} u — ${top_clientes[0].acumulado_pct}% del total`} />
        )}
        {top_clientes[2] && (
          <StatCard label="Top 3 clientes" value={`${top_clientes[2].acumulado_pct}% del total`}
            color={ORANGE} sub="concentración en 3 clientes" />
        )}
        {top_clientes[4] && (
          <StatCard label="Top 5 clientes" value={`${top_clientes[4].acumulado_pct}% del total`}
            color={top_clientes[4].acumulado_pct >= 80 ? RED : GREEN}
            sub={top_clientes[4].acumulado_pct >= 80 ? 'alta concentración — riesgo' : 'concentración moderada'} />
        )}
      </div>

      <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: 8, padding: '12px 8px', marginBottom: 32 }}>
        <ResponsiveContainer width="100%" height={Math.max(300, top_clientes.length * 26)}>
          <BarChart layout="vertical" data={top_clientes} margin={{ top: 5, right: 60, left: 10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={fmt} />
            <YAxis type="category" dataKey="cliente" width={160} tick={{ fontSize: 10 }}
              tickFormatter={v => v.length > 22 ? v.slice(0, 22) + '…' : v} />
            <Tooltip formatter={(v, n) => [n === 'ventas' ? fmt(v) : `${v}%`, n === 'ventas' ? 'Ventas (u)' : '% acumulado']} />
            <Legend formatter={v => ({ ventas: 'Ventas (u)' }[v] ?? v)} />
            <Bar dataKey="ventas" name="ventas" radius={[0, 4, 4, 0]}
              label={{ position: 'right', formatter: (_, __, idx) => `${top_clientes[idx]?.acumulado_pct ?? ''}%`, fontSize: 10, fill: '#777' }}>
              {top_clientes.map((r, i) => (
                <Cell key={i} fill={r.acumulado_pct <= 50 ? RED : r.acumulado_pct <= 80 ? ORANGE : GREEN} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        <p style={{ fontSize: 11, color: '#aaa', marginTop: 4, textAlign: 'center' }}>
          Rojo = clientes que concentran el 50% del volumen · Naranja = hasta 80% · Verde = resto
        </p>
      </div>

      {/* ── 3. Ventas por bodega ──────────────────────────────────────────── */}
      <SectionTitle sub="Volumen total de ventas por almacén / punto de venta — útil para entender dónde se despacha más">
        Ventas por bodega / punto de venta
      </SectionTitle>
      <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: 8, padding: '12px 8px', marginBottom: 24 }}>
        <ResponsiveContainer width="100%" height={Math.max(160, bodega.length * 44)}>
          <BarChart layout="vertical" data={bodega} margin={{ left: 10, right: 40 }}>
            <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={fmt} />
            <YAxis type="category" dataKey="bodega" width={170} tick={{ fontSize: 10 }}
              tickFormatter={v => v.length > 24 ? v.slice(0, 24) + '…' : v} />
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <Tooltip formatter={v => [fmt(v), 'Ventas (u)']} />
            <Bar dataKey="ventas" name="Ventas" radius={[0, 4, 4, 0]}
              label={{ position: 'right', formatter: fmt, fontSize: 11, fill: '#555' }}>
              {bodega.map((_, i) => <Cell key={i} fill={SKU_COLORS[i % SKU_COLORS.length]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

// ─── Tab: Plan de Producción ──────────────────────────────────────────────────

function fmtWeekDate(dateStr) {
  const months = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
  const d = new Date(dateStr + 'T00:00:00')
  return `${String(d.getDate()).padStart(2,'0')} ${months[d.getMonth()]} ${d.getFullYear()}`
}

function TabProduccion({ produccion, safetyWeeks, setSafetyWeeks, pareto }) {
  const horizon = 52
  const [selectedSku, setSelectedSku] = useState(null)
  const [showGuide, setShowGuide] = useState(true)
  const [chartZoom, setChartZoom] = useState('full')

  if (!produccion) return (
    <div style={{ padding: 60, textAlign: 'center', color: '#64748b' }}>
      <div style={{ fontSize: 32, marginBottom: 12 }}>📅</div>
      <div style={{ fontWeight: 600 }}>Cargando plan de producción...</div>
    </div>
  )

  const skus = Object.keys(produccion)
  if (!skus.length) return (
    <div style={{ padding: 40, color: RED }}>No se encontraron datos de stock para generar el plan.</div>
  )

  // Per-SKU derived data
  const skuData = skus.map((sku, idx) => {
    const cal = produccion[sku]?.calendar.slice(0, horizon) || []
    const weeksWithProd = cal.filter(w => w.produccion > 0)
    const hasUrgent = cal.some(w => w.urgente)
    const totUnidades = weeksWithProd.reduce((s, w) => s + w.produccion, 0)
    const stockActual = produccion[sku]?.stock_actual || 0
    const stockSeg = produccion[sku]?.stock_seguridad || 0
    const avgDemand = produccion[sku]?.avg_demand || 0
    const semanasProd = weeksWithProd.length
    const weeksUntilFirst = cal.findIndex(w => w.produccion > 0)
    return {
      sku, cal, weeksWithProd, hasUrgent, totUnidades, stockActual,
      stockSeg, avgDemand, semanasProd, weeksUntilFirst,
      color: SKU_COLORS[idx % SKU_COLORS.length],
    }
  })

  const totalProduccion = skuData.reduce((s, d) => s + d.totUnidades, 0)
  const urgentSkus = skuData.filter(d => d.hasUrgent).length
  const skusConPlan = skuData.filter(d => d.semanasProd > 0).length

  const sel = selectedSku ? skuData.find(d => d.sku === selectedSku) : null

  // Detail chart data for selected SKU
  const detailData = sel
    ? sel.cal.map(w => ({ name: fmtWeekDate(w.fecha), stock: w.stock_inicio, produccion: w.produccion, demanda: w.demanda }))
    : []

  // Monthly groups for timeline calendar
  const timelineMonths = sel ? (() => {
    const months = {}
    const MNAMES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
    sel.cal.forEach((w, i) => {
      const d = new Date(w.fecha + 'T00:00:00')
      const key = `${d.getFullYear()}-${d.getMonth()}`
      const label = `${MNAMES[d.getMonth()]} ${d.getFullYear()}`
      if (!months[key]) months[key] = { label, weeks: [] }
      months[key].weeks.push({ ...w, idx: i })
    })
    return Object.values(months)
  })() : []

  const selWeeksOfCoverage = (sel && sel.avgDemand > 0) ? Math.floor(sel.stockActual / sel.avgDemand) : 0
  const selFirstProd = sel ? sel.weeksWithProd[0] : null
  const chartDisplayData = (chartZoom === 'zoom' && sel && sel.weeksUntilFirst >= 0)
    ? detailData.slice(Math.max(0, sel.weeksUntilFirst - 2))
    : detailData

  // Overview: monthly heatmap (rows=SKUs, cols=months)
  const overviewMonths = (() => {
    const MNAMES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
    const months = {}
    const refCal = produccion[skus[0]]?.calendar.slice(0, horizon) || []
    refCal.forEach(w => {
      const d = new Date(w.fecha + 'T00:00:00')
      const key = `${d.getFullYear()}-${d.getMonth()}`
      if (!months[key]) months[key] = { label: `${MNAMES[d.getMonth()]} ${d.getFullYear()}`, key }
    })
    return Object.values(months)
  })()

  const getMonthTotal = (sku, monthKey) => {
    const MNAMES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
    const [yr, mo] = monthKey.split('-').map(Number)
    return (produccion[sku]?.calendar.slice(0, horizon) || [])
      .filter(w => { const d = new Date(w.fecha + 'T00:00:00'); return d.getFullYear() === yr && d.getMonth() === mo })
      .reduce((s, w) => s + w.produccion, 0)
  }

  const getMonthUrgent = (sku, monthKey) => {
    const [yr, mo] = monthKey.split('-').map(Number)
    return (produccion[sku]?.calendar.slice(0, horizon) || [])
      .some(w => { const d = new Date(w.fecha + 'T00:00:00'); return d.getFullYear() === yr && d.getMonth() === mo && w.urgente })
  }

  const maxMonthTotal = Math.max(...skuData.flatMap(d =>
    overviewMonths.map(m => getMonthTotal(d.sku, m.key))
  ), 1)

  return (
    <div>

      {/* ── Guía rápida ── */}
      {showGuide ? (
        <div style={{ background: 'linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%)', border: '1px solid #bfdbfe', borderRadius: 12, padding: '16px 20px', marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#1e40af' }}>¿Cómo usar el Plan de Producción?</div>
            <button onClick={() => setShowGuide(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 16, lineHeight: 1, padding: '0 2px' }} title="Cerrar guía">✕</button>
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {[
              { n: '1', title: 'Revisa los indicadores', desc: 'Las tarjetas resumen cuántos productos necesitan producción y si alguno tiene stock crítico.' },
              { n: '2', title: 'Selecciona un producto', desc: 'Haz clic en cualquier tarjeta de producto para ver su plan semanal detallado con fechas y cantidades.' },
              { n: '3', title: 'Consulta el heatmap', desc: 'La tabla inferior muestra la producción mensual de todos los productos. Verde = programado, Rojo = stock crítico.' },
            ].map(s => (
              <div key={s.n} style={{ flex: '1 1 200px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <div style={{ width: 24, height: 24, borderRadius: '50%', background: '#1d4ed8', color: '#fff', fontSize: 12, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>{s.n}</div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#1e293b', marginBottom: 2 }}>{s.title}</div>
                  <div style={{ fontSize: 11, color: '#475569', lineHeight: 1.5 }}>{s.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
          <button onClick={() => setShowGuide(true)}
            style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 8, padding: '4px 12px', cursor: 'pointer', fontSize: 12, color: '#1d4ed8', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
            <span style={{ fontSize: 14, fontWeight: 800 }}>?</span> ¿Cómo usar esta sección?
          </button>
        </div>
      )}

      {/* ── KPI cards ── */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
        {[
          { label: 'SKUs con plan activo', value: skusConPlan, color: BLUE },
          { label: 'SKUs con stock crítico', value: urgentSkus, color: urgentSkus > 0 ? RED : GREEN },
          { label: 'Unidades totales a producir', value: fmt(totalProduccion), color: GREEN },
          { label: 'Horizonte analizado', value: `${horizon} sem`, color: ORANGE },
        ].map(c => (
          <div key={c.label} style={{ flex: '1 1 150px', background: 'white', borderRadius: 10, padding: '14px 18px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderLeft: `4px solid ${c.color}` }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: c.color }}>{c.value}</div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{c.label}</div>
          </div>
        ))}
      </div>

      {/* ── SKU selector ── */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Selecciona un producto para ver su plan detallado
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 3 }}>
            Las tarjetas con badge <span style={{ color: '#16a34a', fontWeight: 600 }}>Activo</span> tienen producción programada. Haz clic para ver el detalle semanal.
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12 }}>
          {(() => {
            const descMap = {}
            if (pareto) pareto.forEach(r => { descMap[r.codigo] = r.descripcion })
            return skuData.map(d => {
              const isSelected = selectedSku === d.sku
              const hasActivity = d.semanasProd > 0
              const desc = descMap[d.sku] || ''
              return (
                <button key={d.sku} onClick={() => setSelectedSku(isSelected ? null : d.sku)}
                  style={{
                    padding: '14px 16px', borderRadius: 12, cursor: 'pointer', textAlign: 'left',
                    border: isSelected ? `2px solid ${d.color}` : '2px solid #e2e8f0',
                    background: isSelected ? d.color + '12' : 'white',
                    boxShadow: isSelected ? `0 0 0 3px ${d.color}22` : '0 1px 3px rgba(0,0,0,0.07)',
                    transition: 'all 0.15s',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                    <span style={{ fontWeight: 800, fontSize: 16, color: isSelected ? d.color : '#1e293b' }}>{d.sku}</span>
                    <span style={{
                      fontSize: 10, fontWeight: 700, borderRadius: 8, padding: '2px 7px',
                      background: d.hasUrgent ? '#fee2e2' : hasActivity ? '#dcfce7' : '#f1f5f9',
                      color: d.hasUrgent ? RED : hasActivity ? GREEN : '#94a3b8',
                      border: `1px solid ${d.hasUrgent ? '#fca5a5' : hasActivity ? '#86efac' : '#e2e8f0'}`,
                    }}>
                      {d.hasUrgent ? '⚠ Crítico' : hasActivity ? 'Activo' : 'Sin prod.'}
                    </span>
                  </div>
                  {desc && (
                    <div style={{ fontSize: 10, color: '#94a3b8', marginBottom: 6, lineHeight: 1.3, fontWeight: 500 }}>
                      {desc.length > 32 ? desc.slice(0, 32) + '…' : desc}
                    </div>
                  )}
                  <div style={{ fontSize: 18, fontWeight: 800, color: hasActivity ? '#1e293b' : '#94a3b8', marginBottom: 4 }}>
                    {fmt(d.totUnidades)} u.
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    {d.semanasProd} sem · Stock: {fmt(d.stockActual)}
                  </div>
                  {isSelected && (
                    <div style={{ marginTop: 8, fontSize: 11, color: d.color, fontWeight: 700 }}>Ver detalle ▼</div>
                  )}
                </button>
              )
            })
          })()}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          VISTA OVERVIEW (ningún SKU seleccionado)
         ══════════════════════════════════════════════════════════════════════ */}
      {!sel && (
        <div style={{ background: 'white', borderRadius: 12, padding: 20, boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h3 style={{ margin: 0, color: BLUE, fontSize: 15, fontWeight: 700 }}>
                Vista general de producción — {horizon} semanas
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: '#64748b' }}>
                Producción mensual por SKU. Haz clic en un producto para ver el plan semanal detallado.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 14, fontSize: 11, color: '#64748b', alignItems: 'center' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 12, height: 12, borderRadius: 3, background: '#bbf7d0', display: 'inline-block', border: '1px solid #86efac' }} /> Producción
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 12, height: 12, borderRadius: 3, background: '#fee2e2', display: 'inline-block', border: '1px solid #fca5a5' }} /> Stock crítico
              </span>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 12 }}>
              <thead>
                <tr>
                  <th style={{ padding: '8px 12px', textAlign: 'left', background: '#f8fafc', borderBottom: '2px solid #e2e8f0', fontWeight: 700, color: '#374151', minWidth: 100, borderRadius: '8px 0 0 0' }}>
                    Producto
                  </th>
                  {overviewMonths.map(m => (
                    <th key={m.key} style={{ padding: '8px 10px', textAlign: 'center', background: '#f8fafc', borderBottom: '2px solid #e2e8f0', fontWeight: 600, color: '#64748b', minWidth: 90, fontSize: 11 }}>
                      {m.label}
                    </th>
                  ))}
                  <th style={{ padding: '8px 10px', textAlign: 'right', background: '#f8fafc', borderBottom: '2px solid #e2e8f0', fontWeight: 700, color: BLUE, fontSize: 11 }}>
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {skuData.map((d, ri) => (
                  <tr key={d.sku} onClick={() => setSelectedSku(d.sku)}
                    style={{ cursor: 'pointer', background: ri % 2 === 0 ? '#fafafa' : 'white' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 700, color: d.color, borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap' }}>
                      {d.sku}
                      {d.hasUrgent && <span style={{ marginLeft: 6, fontSize: 10, color: RED }}>⚠</span>}
                    </td>
                    {overviewMonths.map(m => {
                      const total = getMonthTotal(d.sku, m.key)
                      const urgent = getMonthUrgent(d.sku, m.key)
                      const intensity = total > 0 ? 0.15 + 0.7 * (total / maxMonthTotal) : 0
                      return (
                        <td key={m.key} style={{ padding: '6px 8px', textAlign: 'center', borderBottom: '1px solid #f1f5f9' }}>
                          {total > 0 ? (
                            <div style={{
                              background: urgent ? `rgba(239,68,68,${intensity})` : `rgba(34,197,94,${intensity})`,
                              border: `1px solid ${urgent ? '#fca5a5' : '#86efac'}`,
                              borderRadius: 6, padding: '5px 4px',
                              fontWeight: 700, color: urgent ? '#991b1b' : '#166534',
                              fontSize: 12,
                            }}>
                              {fmt(total)}
                            </div>
                          ) : (
                            <span style={{ color: '#e2e8f0', fontSize: 16 }}>—</span>
                          )}
                        </td>
                      )
                    })}
                    <td style={{ padding: '10px 12px', textAlign: 'right', borderBottom: '1px solid #f1f5f9', fontWeight: 800, color: d.totUnidades > 0 ? BLUE : '#94a3b8', fontSize: 13 }}>
                      {d.totUnidades > 0 ? fmt(d.totUnidades) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: '#eff6ff' }}>
                  <td style={{ padding: '9px 12px', fontWeight: 700, color: BLUE, borderTop: '2px solid #bfdbfe' }}>TOTAL</td>
                  {overviewMonths.map(m => {
                    const colTotal = skuData.reduce((s, d) => s + getMonthTotal(d.sku, m.key), 0)
                    return (
                      <td key={m.key} style={{ padding: '9px 10px', textAlign: 'center', borderTop: '2px solid #bfdbfe', fontWeight: 700, color: BLUE, fontSize: 12 }}>
                        {colTotal > 0 ? fmt(colTotal) : '—'}
                      </td>
                    )
                  })}
                  <td style={{ padding: '9px 12px', textAlign: 'right', borderTop: '2px solid #bfdbfe', fontWeight: 800, color: BLUE }}>
                    {fmt(totalProduccion)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          VISTA DETALLE SKU
         ══════════════════════════════════════════════════════════════════════ */}
      {sel && (
        <>
          {/* Narrativa */}
          <div style={{ background: `linear-gradient(135deg, ${sel.color}15 0%, white 100%)`, border: `1px solid ${sel.color}40`, borderRadius: 12, padding: '20px 24px', marginBottom: 24 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: sel.color, marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Plan de producción — {sel.sku}
            </div>
            <p style={{ margin: 0, fontSize: 15, color: '#1e293b', lineHeight: 1.8 }}>
              {sel.semanasProd > 0 ? (
                <>
                  Con un stock actual de <strong>{fmt(sel.stockActual)} unidades</strong> y una demanda promedio de{' '}
                  <strong>{fmt(sel.avgDemand)} u/semana</strong>, tienes cobertura para aproximadamente{' '}
                  <strong style={{ color: sel.color }}>{selWeeksOfCoverage} semanas</strong>.{' '}
                  Manteniendo el colchón de seguridad de <strong>{fmt(sel.stockSeg)} unidades</strong> (2 semanas de reserva),{' '}
                  {selFirstProd && (
                    <>
                      la primera producción está programada para la semana del{' '}
                      <strong style={{ color: sel.color }}>{fmtWeekDate(selFirstProd.fecha)}</strong>{' '}
                      con <strong>{fmt(selFirstProd.produccion)} unidades</strong>.{' '}
                    </>
                  )}
                  A lo largo del horizonte tienes <strong>{sel.semanasProd} eventos de producción</strong>{' '}
                  planificados, sumando un total de <strong>{fmt(sel.totUnidades)} unidades</strong>.
                  {sel.hasUrgent && (
                    <span style={{ color: RED }}>{' '}⚠ Hay semanas donde el stock caerá por debajo del mínimo — revisa el calendario para priorizar esas fechas.</span>
                  )}
                </>
              ) : (
                <>
                  Con un stock actual de <strong>{fmt(sel.stockActual)} unidades</strong> y una demanda promedio de{' '}
                  <strong>{fmt(sel.avgDemand)} u/semana</strong>, tienes cobertura para aproximadamente{' '}
                  <strong style={{ color: sel.color }}>{selWeeksOfCoverage} semanas</strong> —{' '}
                  suficiente para todo el horizonte de planificación de 52 semanas.{' '}
                  No se requiere producción adicional en este período.
                </>
              )}
            </p>
          </div>

          {/* KPIs del SKU */}
          <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
            {[
              { label: 'Stock actual', value: fmt(sel.stockActual), color: BLUE },
              { label: 'Stock de seguridad', value: fmt(sel.stockSeg), color: ORANGE },
              { label: 'Unidades a producir', value: fmt(sel.totUnidades), color: GREEN },
              { label: 'Semanas de producción', value: `${sel.semanasProd} de ${horizon}`, color: sel.color },
            ].map(c => (
              <div key={c.label} style={{ flex: '1 1 140px', background: 'white', borderRadius: 10, padding: '14px 18px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderLeft: `4px solid ${c.color}` }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: c.color }}>{c.value}</div>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{c.label}</div>
              </div>
            ))}
          </div>

          {/* Gráfico Stock + Producción + Demanda */}
          <div style={{ background: 'white', borderRadius: 12, padding: 20, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', marginBottom: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h3 style={{ margin: '0 0 4px', color: sel.color, fontSize: 15, fontWeight: 700 }}>
                  Evolución de stock y producción — {sel.sku}
                </h3>
                <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                  Stock semanal, unidades producidas y demanda proyectada. La línea naranja es el stock mínimo de seguridad.
                </p>
              </div>
              {sel.semanasProd > 0 && (
                <div style={{ display: 'flex', gap: 4, background: '#f1f5f9', borderRadius: 8, padding: 3, flexShrink: 0 }}>
                  {[{ key: 'full', label: '52 semanas' }, { key: 'zoom', label: 'Desde producción' }].map(opt => (
                    <button key={opt.key} onClick={() => setChartZoom(opt.key)}
                      style={{
                        padding: '5px 11px', fontSize: 12, fontWeight: 600, border: 'none', borderRadius: 6, cursor: 'pointer',
                        background: chartZoom === opt.key ? 'white' : 'transparent',
                        color: chartZoom === opt.key ? sel.color : '#64748b',
                        boxShadow: chartZoom === opt.key ? '0 1px 3px rgba(0,0,0,0.12)' : 'none',
                        transition: 'all 0.15s',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <ResponsiveContainer width="100%" height={280}>
              <ComposedChart data={chartDisplayData} margin={{ top: 4, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={v => fmt(v)} />
                <Tooltip formatter={(v, n) => [fmt(v), n]} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine y={sel.stockSeg} stroke={ORANGE} strokeDasharray="5 3" label={{ value: 'Stock seg.', fill: ORANGE, fontSize: 10 }} />
                <Area type="monotone" dataKey="stock" name="Stock inicio" fill="#dbeafe" stroke={BLUE_LIGHT} strokeWidth={2} dot={false} />
                <Bar dataKey="produccion" name="Producción" fill={sel.color} radius={[3, 3, 0, 0]} />
                <Line type="monotone" dataKey="demanda" name="Demanda" stroke={RED} strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Calendario mensual semanal */}
          {sel.semanasProd > 0 && (
            <div style={{ background: 'white', borderRadius: 12, padding: 20, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', marginBottom: 16 }}>
              <h3 style={{ margin: '0 0 8px', color: '#1e293b', fontSize: 15, fontWeight: 700 }}>
                Calendario de producción semanal — {sel.sku}
              </h3>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 16, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: '#bbf7d0', display: 'inline-block', border: '1px solid #86efac' }} /> Producción normal
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: '#fee2e2', display: 'inline-block', border: '1px solid #fca5a5' }} /> Stock crítico
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: '#f8fafc', display: 'inline-block', border: '1px solid #e2e8f0' }} /> Sin producción
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {timelineMonths.map(mon => (
                  <div key={mon.label}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 8, borderBottom: '1px solid #f1f5f9', paddingBottom: 4 }}>
                      {mon.label}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {mon.weeks.map(w => {
                        const hasProd = w.produccion > 0
                        return (
                          <div key={w.idx}
                            title={hasProd ? `${fmtWeekDate(w.fecha)}: ${fmt(w.produccion)} u.` : `${fmtWeekDate(w.fecha)}: Sin producción`}
                            style={{
                              width: 88, borderRadius: 8, padding: '8px 8px', textAlign: 'center',
                              background: w.urgente ? '#fee2e2' : hasProd ? '#dcfce7' : '#f8fafc',
                              border: `1px solid ${w.urgente ? '#fca5a5' : hasProd ? '#86efac' : '#e2e8f0'}`,
                            }}>
                            <div style={{ fontSize: 10, color: '#64748b', marginBottom: 3 }}>
                              {fmtWeekDate(w.fecha).slice(0, 6)}
                            </div>
                            {hasProd ? (
                              <>
                                <div style={{ fontSize: 14, fontWeight: 800, color: w.urgente ? RED : '#166534' }}>
                                  {fmt(w.produccion)}
                                </div>
                                <div style={{ fontSize: 9, color: '#64748b', marginTop: 1 }}>unidades</div>
                                {w.urgente && <div style={{ fontSize: 9, color: RED, fontWeight: 700, marginTop: 2 }}>⚠ Crítico</div>}
                              </>
                            ) : (
                              <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 4 }}>—</div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ─── Tab: Costo de Planchas ───────────────────────────────────────────────────

const TEAL_DARK = '#0e7490'
const TEAL_LIGHT = '#06b6d4'

function downloadCsv(filename, rows, headers) {
  const lines = [headers.join(';'), ...rows.map(r => headers.map(h => r[h] ?? '').join(';'))]
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}

function TabCostoPlanchas({ produccion, safetyWeeks, setSafetyWeeks, precios, setPrecios, skuPlancha }) {
  const horizon = 52
  const [editando, setEditando] = useState(false)
  const [preciosTemp, setPreciosTemp] = useState(precios)
  const [selectedSku, setSelectedSku] = useState(null)
  const [showTable, setShowTable] = useState(false)

  if (!produccion) return (
    <div style={{ padding: 60, textAlign: 'center', color: '#64748b' }}>
      <div style={{ fontSize: 32, marginBottom: 12 }}>💰</div>
      <div style={{ fontWeight: 600 }}>Cargando datos de producción...</div>
    </div>
  )

  const skus = Object.keys(produccion).filter(k => skuPlancha[k])

  const costData = skus.map((sku, idx) => {
    const cfg = skuPlancha[sku]
    const precioPlancha = precios[cfg.tipo]
    const planchasPorUnidad = 1 / cfg.prod_por_plancha
    const costoPorUnidad = precioPlancha * planchasPorUnidad
    const cal = produccion[sku]?.calendar.slice(0, horizon) || []
    const weeks = cal.map(w => ({
      semana: w.semana, fecha: w.fecha,
      unidades: w.produccion,
      planchas: w.produccion * planchasPorUnidad,
      costo: w.produccion * costoPorUnidad,
      urgente: w.urgente,
    }))
    const totUnidades = weeks.reduce((s, w) => s + w.unidades, 0)
    const totPlanchas = weeks.reduce((s, w) => s + w.planchas, 0)
    const totCosto = weeks.reduce((s, w) => s + w.costo, 0)
    const peakWeek = weeks.reduce((best, w) => w.costo > (best?.costo || 0) ? w : best, null)
    const weeksWithProd = weeks.filter(w => w.unidades > 0).length
    return { sku, cfg, precioPlancha, costoPorUnidad, weeks, totUnidades, totPlanchas, totCosto, peakWeek, weeksWithProd, color: SKU_COLORS[idx % SKU_COLORS.length] }
  })

  const totalInversion = costData.reduce((s, d) => s + d.totCosto, 0)
  const totalPlanchas = costData.reduce((s, d) => s + d.totPlanchas, 0)
  const avgSemanal = horizon > 0 ? totalInversion / horizon : 0

  const allWeeks = produccion[skus[0]]?.calendar.slice(0, horizon) || []
  const overviewChartData = allWeeks.map((w, i) => {
    const pt = { semana: fmtWeekDate(w.fecha) }
    costData.forEach(d => { pt[d.sku] = Math.round(d.weeks[i]?.costo || 0) })
    return pt
  })

  const guardarPrecios = () => { setPrecios({ ...preciosTemp }); setEditando(false) }

  const sel = selectedSku ? costData.find(d => d.sku === selectedSku) : null
  const skuChartData = sel
    ? sel.weeks.map(w => ({ semana: fmtWeekDate(w.fecha), costo: Math.round(w.costo), planchas: parseFloat(w.planchas.toFixed(3)) }))
    : []

  // Group weeks by month for the timeline
  const timelineMonths = sel ? (() => {
    const months = {}
    sel.weeks.forEach((w, i) => {
      const d = new Date(w.fecha + 'T00:00:00')
      const key = `${d.getFullYear()}-${d.getMonth()}`
      const label = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'][d.getMonth()] + ' ' + d.getFullYear()
      if (!months[key]) months[key] = { label, weeks: [] }
      months[key].weeks.push({ ...w, idx: i })
    })
    return Object.values(months)
  })() : []

  return (
    <div>

      {/* ── Orientación ── */}
      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '16px 20px', marginBottom: 20 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 12 }}>
          Qué encontrarás en esta sección
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {[
            {
              icon: '💲',
              title: 'Precios de plancha',
              desc: 'Ajusta el costo actual por tipo de plancha (F.G. 0.75 y F.G. 1.20). Afecta todos los cálculos de inversión.',
            },
            {
              icon: '📊',
              title: 'Gráfico general',
              desc: 'Inversión semanal apilada por los 52 semanas y todos los SKUs. Identifica los picos de mayor gasto.',
            },
            {
              icon: '🏷️',
              title: 'Análisis por producto',
              desc: 'Selecciona un SKU para ver su inversión individual, cronograma mensual y las semanas más críticas.',
            },
            {
              icon: '📋',
              title: 'Tabla de detalle',
              desc: 'Semana a semana: unidades a producir, planchas requeridas y costo. Exportable a CSV.',
            },
          ].map(({ icon, title, desc }) => (
            <div key={title} style={{ display: 'flex', gap: 10, flex: '1 1 200px', minWidth: 180, background: '#fff', borderRadius: 10, padding: '12px 14px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: 20, flexShrink: 0, lineHeight: 1.2 }}>{icon}</div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 12, color: '#1e293b', marginBottom: 3 }}>{title}</div>
                <div style={{ fontSize: 11, color: '#64748b', lineHeight: 1.5 }}>{desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Precio editor ── */}
      <div style={{ background: '#f0fdfe', border: '1px solid #a5f3fc', borderRadius: 10, padding: '14px 20px', marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 13, color: TEAL_DARK, marginBottom: 4 }}>Precios de planchas metálicas</div>
            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
              {Object.entries(precios).map(([tipo, precio]) => (
                <span key={tipo} style={{ fontSize: 13, color: '#0e7490' }}>
                  <strong>F.G. {tipo}:</strong> S/ {precio.toFixed(2)} por plancha
                </span>
              ))}
            </div>
          </div>
          <button onClick={() => { setPreciosTemp({ ...precios }); setEditando(!editando) }}
            style={{ padding: '7px 14px', borderRadius: 7, border: `1px solid ${TEAL_LIGHT}`, background: editando ? '#e0f2fe' : 'white', color: TEAL_DARK, cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
            {editando ? 'Cancelar' : '✏️ Editar precios'}
          </button>
        </div>
        {editando && (
          <div style={{ marginTop: 16, display: 'flex', gap: 16, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            {['0.75', '1.20'].map(tipo => (
              <div key={tipo}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>Plancha F.G. {tipo} (S/ por plancha)</label>
                <input type="number" step="0.01" min="0" value={preciosTemp[tipo]}
                  onChange={e => setPreciosTemp(p => ({ ...p, [tipo]: parseFloat(e.target.value) || 0 }))}
                  style={{ padding: '7px 10px', borderRadius: 6, border: `1px solid ${TEAL_LIGHT}`, fontSize: 14, width: 130 }} />
              </div>
            ))}
            <button onClick={guardarPrecios}
              style={{ padding: '7px 18px', borderRadius: 7, background: TEAL_DARK, color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 13 }}>
              Aplicar
            </button>
          </div>
        )}
      </div>


      {/* ── SKU selector ── */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Selecciona un producto para ver su análisis detallado
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {/* Todos button */}
          <button
            onClick={() => { setSelectedSku(null); setShowTable(false) }}
            style={{
              padding: '10px 16px', borderRadius: 10, cursor: 'pointer', fontWeight: 700, fontSize: 13,
              border: selectedSku === null ? `2px solid ${TEAL_DARK}` : '2px solid #e2e8f0',
              background: selectedSku === null ? TEAL_DARK : 'white',
              color: selectedSku === null ? 'white' : '#374151',
              transition: 'all 0.15s',
            }}
          >
            Todos los productos
            <div style={{ fontSize: 11, fontWeight: 400, marginTop: 2, opacity: 0.85 }}>S/ {fmt(totalInversion)}</div>
          </button>

          {/* Per-SKU buttons */}
          {costData.map(d => (
            <button key={d.sku}
              onClick={() => { setSelectedSku(d.sku); setShowTable(false) }}
              style={{
                padding: '10px 16px', borderRadius: 10, cursor: 'pointer', fontWeight: 700, fontSize: 13,
                border: selectedSku === d.sku ? `2px solid ${d.color}` : '2px solid #e2e8f0',
                background: selectedSku === d.sku ? d.color : 'white',
                color: selectedSku === d.sku ? 'white' : '#374151',
                transition: 'all 0.15s',
              }}
            >
              {d.sku}
              <div style={{ fontSize: 11, fontWeight: 400, marginTop: 2, opacity: 0.85 }}>
                S/ {fmt(d.totCosto)} · {fmtDec(d.totPlanchas, 1)} planch.
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          VISTA "TODOS"
         ══════════════════════════════════════════════════════════════════════ */}
      {!sel && (
        <>
          {/* KPI globales */}
          <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
            {[
              { label: 'Inversión total proyectada', value: `S/ ${fmt(totalInversion)}`, color: TEAL_DARK },
              { label: 'Promedio semanal', value: `S/ ${fmt(avgSemanal)}`, color: TEAL_LIGHT },
              { label: 'Planchas totales a comprar', value: fmtDec(totalPlanchas, 1), color: ORANGE },
              { label: 'Horizonte analizado', value: `${horizon} semanas`, color: PURPLE },
            ].map(c => (
              <div key={c.label} style={{ flex: '1 1 160px', background: 'white', borderRadius: 10, padding: '14px 18px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderLeft: `4px solid ${c.color}` }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: c.color }}>{c.value}</div>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{c.label}</div>
              </div>
            ))}
          </div>

          {/* Stacked bar chart */}
          <div style={{ background: 'white', borderRadius: 10, padding: 20, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', marginBottom: 24 }}>
            <h3 style={{ margin: '0 0 4px', color: TEAL_DARK, fontSize: 15, fontWeight: 700 }}>
              Inversión semanal en planchas por SKU — próximas {horizon} semanas
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: 12, color: '#64748b' }}>Costo total de planchas requeridas por semana de producción (S/). Selecciona un SKU arriba para el análisis detallado.</p>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={overviewChartData} margin={{ top: 4, right: 20, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="semana" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `S/${fmt(v)}`} />
                <Tooltip formatter={(v, n) => [`S/ ${fmt(v)}`, n]} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {costData.map(d => (
                  <Bar key={d.sku} dataKey={d.sku} stackId="a" fill={d.color}
                    radius={costData[costData.length - 1].sku === d.sku ? [3, 3, 0, 0] : [0, 0, 0, 0]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Mini cards comparativa */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 14 }}>
            {costData.map(d => (
              <button key={d.sku} onClick={() => { setSelectedSku(d.sku); setShowTable(false) }}
                style={{ background: 'white', borderRadius: 10, padding: '16px 18px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderTop: `4px solid ${d.color}`, border: `1px solid #e2e8f0`, borderTopWidth: 4, borderTopColor: d.color, cursor: 'pointer', textAlign: 'left' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ fontWeight: 800, fontSize: 15, color: d.color }}>{d.sku}</span>
                  <span style={{ background: d.cfg.tipo === '0.75' ? '#eff6ff' : '#fefce8', color: d.cfg.tipo === '0.75' ? BLUE : '#92400e', border: `1px solid ${d.cfg.tipo === '0.75' ? '#bfdbfe' : '#fde68a'}`, borderRadius: 10, padding: '2px 7px', fontSize: 11, fontWeight: 700 }}>
                    F.G. {d.cfg.tipo}
                  </span>
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: '#1e293b', marginBottom: 2 }}>S/ {fmt(d.totCosto)}</div>
                <div style={{ fontSize: 11, color: '#64748b' }}>{fmtDec(d.totPlanchas, 1)} planchas · {d.weeksWithProd} sem activas</div>
                <div style={{ marginTop: 10, fontSize: 12, color: TEAL_DARK, fontWeight: 600 }}>Ver detalle →</div>
              </button>
            ))}
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          VISTA SKU INDIVIDUAL
         ══════════════════════════════════════════════════════════════════════ */}
      {sel && (
        <>
          {/* Narrativa */}
          <div style={{ background: `linear-gradient(135deg, ${sel.color}18 0%, white 100%)`, border: `1px solid ${sel.color}40`, borderRadius: 12, padding: '20px 24px', marginBottom: 24 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: sel.color, marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Análisis de inversión — {sel.sku}
            </div>
            <p style={{ margin: 0, fontSize: 15, color: '#1e293b', lineHeight: 1.65 }}>
              En las próximas <strong>{horizon} semanas</strong>, {sel.sku} requiere comprar{' '}
              <strong style={{ color: sel.color }}>{fmtDec(sel.totPlanchas, 1)} planchas F.G. {sel.cfg.tipo}</strong>{' '}
              para producir <strong>{fmt(sel.totUnidades)} unidades</strong>.{' '}
              Esto representa una inversión total de{' '}
              <strong style={{ color: TEAL_DARK }}>S/ {fmt(sel.totCosto)}</strong> (S/ {fmtDec(sel.costoPorUnidad, 4)} por unidad).
              {sel.peakWeek && sel.peakWeek.costo > 0 && (
                <> El pico de compra cae en la semana del <strong>{fmtWeekDate(sel.peakWeek.fecha)}</strong> con <strong style={{ color: ORANGE }}>S/ {fmt(sel.peakWeek.costo)}</strong>.</>
              )}
            </p>
          </div>

          {/* KPIs del SKU */}
          <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
            {[
              { label: 'Inversión total', value: `S/ ${fmt(sel.totCosto)}`, color: sel.color },
              { label: 'Planchas a comprar', value: fmtDec(sel.totPlanchas, 1), color: ORANGE },
              { label: 'Promedio semanal', value: `S/ ${fmt(sel.weeksWithProd > 0 ? sel.totCosto / sel.weeksWithProd : 0)}`, color: TEAL_DARK },
              { label: 'Semanas con producción', value: `${sel.weeksWithProd} de ${horizon}`, color: PURPLE },
            ].map(c => (
              <div key={c.label} style={{ flex: '1 1 150px', background: 'white', borderRadius: 10, padding: '14px 18px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderLeft: `4px solid ${c.color}` }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: c.color }}>{c.value}</div>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{c.label}</div>
              </div>
            ))}
          </div>

          {/* Gráfico de área — evolución del costo */}
          <div style={{ background: 'white', borderRadius: 10, padding: 20, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', marginBottom: 24 }}>
            <h3 style={{ margin: '0 0 4px', color: sel.color, fontSize: 15, fontWeight: 700 }}>
              Cronograma de inversión semanal — {sel.sku}
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: 12, color: '#64748b' }}>
              Costo de planchas por semana (S/) · {sel.cfg.prod_por_plancha} unidades/plancha · S/ {sel.precioPlancha.toFixed(2)}/plancha
            </p>
            <ResponsiveContainer width="100%" height={260}>
              <ComposedChart data={skuChartData} margin={{ top: 4, right: 20, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="semana" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `S/${fmt(v)}`} />
                <Tooltip formatter={(v, n) => [n === 'costo' ? `S/ ${fmt(v)}` : fmtDec(v, 3), n === 'costo' ? 'Costo planchas' : 'Planchas']} />
                <Area type="monotone" dataKey="costo" fill={sel.color + '25'} stroke={sel.color} strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Timeline por meses */}
          <div style={{ background: 'white', borderRadius: 10, padding: 20, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', marginBottom: 24 }}>
            <h3 style={{ margin: '0 0 16px', color: '#1e293b', fontSize: 15, fontWeight: 700 }}>
              Calendario de compras de materia prima
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {timelineMonths.map(mon => (
                <div key={mon.label}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 6 }}>{mon.label}</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {mon.weeks.map(w => {
                      const hasProd = w.unidades > 0
                      return (
                        <div key={w.idx} title={`${fmtWeekDate(w.fecha)} · S/ ${fmt(w.costo)}`}
                          style={{
                            width: 80, borderRadius: 8, padding: '8px 6px', textAlign: 'center',
                            background: hasProd ? sel.color + '20' : '#f8fafc',
                            border: `1px solid ${hasProd ? sel.color + '60' : '#e2e8f0'}`,
                            cursor: 'default',
                          }}>
                          <div style={{ fontSize: 10, color: '#64748b', marginBottom: 2 }}>{fmtWeekDate(w.fecha).slice(0, 6)}</div>
                          {hasProd ? (
                            <>
                              <div style={{ fontSize: 13, fontWeight: 800, color: sel.color }}>S/ {fmt(w.costo)}</div>
                              <div style={{ fontSize: 10, color: '#64748b', marginTop: 1 }}>{fmtDec(w.planchas, 2)} pl.</div>
                            </>
                          ) : (
                            <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 4 }}>Sin prod.</div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Tabla detallada (colapsable) + descarga */}
          <div style={{ background: 'white', borderRadius: 10, padding: '16px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <button onClick={() => setShowTable(v => !v)}
                style={{ background: 'none', border: `1px solid #e2e8f0`, borderRadius: 8, padding: '7px 14px', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#374151' }}>
                {showTable ? '▲ Ocultar tabla detallada' : '▼ Ver tabla semana a semana'}
              </button>
              <button
                onClick={() => {
                  const rows = sel.weeks.filter(w => w.unidades > 0).map(w => ({
                    Semana: w.semana, Fecha: w.fecha, Unidades: Math.round(w.unidades),
                    Planchas: fmtDec(w.planchas, 3), 'Costo (S/)': fmt(w.costo), Estado: w.urgente ? 'Urgente' : 'Normal'
                  }))
                  downloadCsv(`${sel.sku}_inversion_planchas.csv`, rows, ['Semana','Fecha','Unidades','Planchas','Costo (S/)','Estado'])
                }}
                style={{ background: TEAL_DARK, color: 'white', border: 'none', borderRadius: 8, padding: '7px 14px', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
                ⬇ Descargar CSV
              </button>
            </div>

            {showTable && (
              <div style={{ overflowX: 'auto', marginTop: 16 }}>
                <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc' }}>
                      {['Semana', 'Fecha', 'Unidades a producir', 'Planchas necesarias', 'Costo planchas (S/)', 'Estado'].map(h => (
                        <th key={h} style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 700, color: '#475569', borderBottom: '2px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sel.weeks.filter(w => w.unidades > 0).map((w, i) => (
                      <tr key={i} style={{ background: w.urgente ? '#fff5f5' : i % 2 === 0 ? '#fafafa' : 'white' }}>
                        <td style={{ padding: '6px 10px', textAlign: 'right', color: '#64748b', borderBottom: '1px solid #f1f5f9' }}>{w.semana}</td>
                        <td style={{ padding: '6px 10px', textAlign: 'right', color: '#64748b', borderBottom: '1px solid #f1f5f9' }}>{w.fecha}</td>
                        <td style={{ padding: '6px 10px', textAlign: 'right', fontWeight: 600, borderBottom: '1px solid #f1f5f9' }}>{fmt(w.unidades)}</td>
                        <td style={{ padding: '6px 10px', textAlign: 'right', borderBottom: '1px solid #f1f5f9' }}>{fmtDec(w.planchas, 3)}</td>
                        <td style={{ padding: '6px 10px', textAlign: 'right', fontWeight: 700, color: TEAL_DARK, borderBottom: '1px solid #f1f5f9' }}>S/ {fmt(w.costo)}</td>
                        <td style={{ padding: '6px 10px', textAlign: 'right', borderBottom: '1px solid #f1f5f9' }}>
                          {w.urgente ? <span style={{ color: RED, fontWeight: 700 }}>⚠ Urgente</span> : <span style={{ color: GREEN, fontWeight: 600 }}>✓ Normal</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

// ─── Sin plan disponible ─────────────────────────────────────────────────────

function NoPlanMessage({ onGoToIngesta }) {
  return (
    <div style={{ textAlign: 'center', padding: '60px 20px' }}>
      <div style={{ fontSize: 48, marginBottom: 16 }}>📋</div>
      <h3 style={{ color: '#1e293b', fontSize: 18, fontWeight: 700, marginBottom: 10, margin: '0 0 10px' }}>No hay plan disponible</h3>
      <p style={{ color: '#64748b', fontSize: 14, maxWidth: 400, margin: '0 auto 24px', lineHeight: 1.6 }}>
        Este módulo requiere que el pipeline de predicciones haya sido ejecutado.
        Ve a <strong>Actualización de Datos</strong> para generarlo.
      </p>
      <button
        onClick={onGoToIngesta}
        style={{ background: '#1a237e', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 28px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}
      >
        Ir a Actualización de Datos
      </button>
    </div>
  )
}

// ─── Tab: Administración ─────────────────────────────────────────────────────

const ROLE_LABELS = {
  admin: 'Admin',
  gerente_produccion: 'Gte. Producción',
  gerente_financiero: 'Gte. Financiero',
}

function TabAdmin() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [form, setForm] = useState({ open: false, email: '', password: '', name: '' })
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState(null)
  const [editName, setEditName] = useState(null) // { userId, name, email }
  const [savingName, setSavingName] = useState(false)
  const [pwdModal, setPwdModal] = useState(null) // { userId, email, name }
  const [newPwd, setNewPwd] = useState('')
  const [pwdSaving, setPwdSaving] = useState(false)
  const [pwdMsg, setPwdMsg] = useState(null)

  // ── Config del sistema ──
  const [idleMinutes, setIdleMinutes] = useState(30)
  const [idleTemp, setIdleTemp]       = useState(30)
  const [editingIdle, setEditingIdle] = useState(false)
  const [savingIdle, setSavingIdle]   = useState(false)
  const [idleMsg, setIdleMsg]         = useState(null)
  const [simNoData, setSimNoData]     = useState(false)
  const [savingSim, setSavingSim]     = useState(false)
  const [simMsg, setSimMsg]           = useState(null)

  const load = (showSpinner = false) => {
    if (showSpinner) setLoading(true)
    fetch('/api/admin/users')
      .then(async r => {
        const ct = r.headers.get('content-type') || ''
        if (!ct.includes('application/json')) throw new Error(`El servidor devolvió una respuesta inesperada (HTTP ${r.status}). Intenta recargar la página.`)
        return r.json()
      })
      .then(d => { setData(d); setLoading(false) })
      .catch(e => { setError(e.message); setLoading(false) })
  }

  useEffect(() => { load(true) }, [])

  useEffect(() => {
    fetch('/api/admin/config')
      .then(r => r.json())
      .then(d => {
        if (d.idle_timeout_minutes) { setIdleMinutes(d.idle_timeout_minutes); setIdleTemp(d.idle_timeout_minutes) }
        setSimNoData(!!d.simulate_no_data)
      })
      .catch(() => {})
  }, [])

  const flashIdle = (text, ok = true) => {
    setIdleMsg({ text, ok })
    setTimeout(() => setIdleMsg(null), 3500)
  }

  const handleSaveIdle = async () => {
    const mins = parseInt(idleTemp, 10)
    if (isNaN(mins) || mins < 2 || mins > 480) { flashIdle('Debe ser entre 2 y 480 minutos', false); return }
    setSavingIdle(true)
    const res = await fetch('/api/admin/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idle_timeout_minutes: mins }),
    })
    setSavingIdle(false)
    if (res.ok) { setIdleMinutes(mins); setEditingIdle(false); flashIdle('Tiempo de inactividad actualizado') }
    else { const e = await res.json(); flashIdle(e.error || 'Error al guardar', false) }
  }

  const flashSim = (text, ok = true) => {
    setSimMsg({ text, ok })
    setTimeout(() => setSimMsg(null), 3500)
  }

  const handleToggleSim = async () => {
    const next = !simNoData
    setSavingSim(true)
    const res = await fetch('/api/admin/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ simulate_no_data: next }),
    })
    setSavingSim(false)
    if (res.ok) { setSimNoData(next); flashSim(next ? 'Modo prueba activado: el sistema mostrará "sin datos"' : 'Modo prueba desactivado: datos reales visibles') }
    else { const e = await res.json(); flashSim(e.error || 'Error al guardar', false) }
  }

  const flash = (text, ok = true) => {
    setMsg({ text, ok })
    setTimeout(() => setMsg(null), 3500)
  }

  const handleRoleChange = async (userId, roleId) => {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roleId }),
    })
    if (res.ok) { flash('Rol actualizado'); load() }
    else { const e = await res.json(); flash(e.error, false) }
  }

  const handleDelete = async (userId, email) => {
    if (!confirm(`¿Eliminar usuario ${email}?`)) return
    const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE' })
    if (res.ok || res.status === 204) { flash('Usuario eliminado'); load() }
    else { const e = await res.json(); flash(e.error, false) }
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    setSaving(true)
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: form.email, password: form.password, name: form.name }),
    })
    const body = await res.json()
    setSaving(false)
    if (res.ok) {
      flash(`Usuario ${form.email} creado`)
      setForm({ open: false, email: '', password: '', name: '' })
      load()
    } else {
      flash(body.error || 'Error al crear usuario', false)
    }
  }

  const flashPwd = (text, ok = true) => {
    setPwdMsg({ text, ok })
    setTimeout(() => setPwdMsg(null), 4000)
  }

  const handleSendReset = async () => {
    if (!pwdModal) return
    setPwdSaving(true)
    const res = await fetch(`/api/admin/users/${encodeURIComponent(pwdModal.userId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sendResetEmail: true }),
    })
    const body = await res.json()
    setPwdSaving(false)
    if (res.ok) {
      flashPwd(`Correo de recuperación enviado a ${pwdModal.email}`)
    } else {
      flashPwd(body.error || 'Error al enviar correo', false)
    }
  }

  const handleSetPassword = async () => {
    if (!pwdModal) return
    if (newPwd.length < 8) { flashPwd('Mínimo 8 caracteres', false); return }
    setPwdSaving(true)
    const res = await fetch(`/api/admin/users/${encodeURIComponent(pwdModal.userId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: newPwd }),
    })
    const body = await res.json()
    setPwdSaving(false)
    if (res.ok) {
      setNewPwd('')
      flashPwd('Contraseña actualizada correctamente')
    } else {
      flashPwd(body.error || 'Error al actualizar contraseña', false)
    }
  }

  const handleToggleBlock = async (userId, currentlyBlocked) => {
    const accion = currentlyBlocked ? 'activar' : 'desactivar'
    if (!confirm(`¿${accion.charAt(0).toUpperCase() + accion.slice(1)} este usuario?`)) return
    const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blocked: !currentlyBlocked }),
    })
    if (res.ok) { flash(`Usuario ${currentlyBlocked ? 'activado' : 'desactivado'}`); load() }
    else { const e = await res.json(); flash(e.error || 'Error al actualizar', false) }
  }

  const handleNameSave = async () => {
    if (!editName || savingName) return
    const { userId, name, email } = editName
    if (!name.trim()) { flash('El nombre no puede estar vacío', false); return }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      flash('Correo electrónico inválido', false); return
    }
    setSavingName(true)
    const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim(), email: email.trim() }),
    })
    setSavingName(false)
    if (res.ok) { flash('Usuario actualizado'); setEditName(null); load() }
    else { const e = await res.json(); flash(e.error || 'Error al actualizar', false) }
  }

  if (loading) return <p style={{ color: '#64748b', padding: 24 }}>Cargando usuarios...</p>
  if (error) return <p style={{ color: RED, padding: 24 }}>Error: {error}</p>

  const { users = [], allRoles = [] } = data || {}

  return (
    <div>
      {/* ── Modal contraseña ── */}
      {pwdModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={e => { if (e.target === e.currentTarget) { setPwdModal(null); setNewPwd('') } }}>
          <div style={{ background: 'white', borderRadius: 12, padding: '32px 36px', width: 440, maxWidth: '92vw', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
            <h3 style={{ margin: '0 0 4px', color: BLUE, fontSize: 16, fontWeight: 700 }}>Contraseña de usuario</h3>
            <p style={{ margin: '0 0 20px', color: '#64748b', fontSize: 13 }}>{pwdModal.name || pwdModal.email}</p>

            {pwdMsg && (
              <div style={{ padding: '9px 14px', borderRadius: 6, marginBottom: 16, fontSize: 13,
                background: pwdMsg.ok ? '#f0fdf4' : '#fef2f2',
                border: `1px solid ${pwdMsg.ok ? '#86efac' : '#fca5a5'}`,
                color: pwdMsg.ok ? '#166534' : '#dc2626' }}>
                {pwdMsg.text}
              </div>
            )}

            {/* Opción 1: correo de recuperación */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '16px 18px', marginBottom: 16 }}>
              <div style={{ fontWeight: 600, fontSize: 13, color: '#1e293b', marginBottom: 4 }}>Enviar correo de recuperación</div>
              <div style={{ fontSize: 12, color: '#64748b', marginBottom: 12 }}>
                Auth0 enviará un enlace a <strong>{pwdModal.email}</strong> para que el usuario restablezca su propia contraseña.
              </div>
              <button onClick={handleSendReset} disabled={pwdSaving}
                style={{ padding: '8px 18px', background: '#0369a1', color: 'white', border: 'none', borderRadius: 6, cursor: pwdSaving ? 'not-allowed' : 'pointer', fontWeight: 600, fontSize: 13 }}>
                {pwdSaving ? 'Enviando...' : 'Enviar correo'}
              </button>
            </div>

            {/* Opción 2: establecer nueva contraseña */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '16px 18px', marginBottom: 20 }}>
              <div style={{ fontWeight: 600, fontSize: 13, color: '#1e293b', marginBottom: 4 }}>Establecer nueva contraseña</div>
              <div style={{ fontSize: 12, color: '#64748b', marginBottom: 10 }}>
                El admin define la contraseña directamente. Deberás comunicársela al usuario.
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <div style={{ flex: 1 }}>
                  <input
                    type="password" placeholder="Nueva contraseña"
                    value={newPwd} onChange={e => setNewPwd(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleSetPassword()}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
                  />
                  <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                    Mín. 8 caracteres · mayúscula · minúscula · número · símbolo
                  </div>
                </div>
                <button onClick={handleSetPassword} disabled={pwdSaving || !newPwd}
                  style={{ padding: '8px 16px', background: GREEN, color: 'white', border: 'none', borderRadius: 6, cursor: (pwdSaving || !newPwd) ? 'not-allowed' : 'pointer', fontWeight: 600, fontSize: 13, alignSelf: 'flex-start' }}>
                  {pwdSaving ? '...' : 'Guardar'}
                </button>
              </div>
            </div>

            <button onClick={() => { setPwdModal(null); setNewPwd('') }}
              style={{ padding: '8px 20px', background: 'white', border: '1px solid #e2e8f0', borderRadius: 6, cursor: 'pointer', fontSize: 13, color: '#64748b', fontWeight: 600 }}>
              Cerrar
            </button>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h2 style={{ color: BLUE, margin: 0, fontSize: 17, fontWeight: 700 }}>Gestión de usuarios</h2>
          <p style={{ color: '#666', margin: '4px 0 0', fontSize: 13 }}>{users.length} usuario{users.length !== 1 ? 's' : ''} registrado{users.length !== 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={() => setForm(f => ({ ...f, open: !f.open }))}
          style={{ padding: '8px 16px', background: BLUE, color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: 13 }}
        >
          + Nuevo usuario
        </button>
      </div>

      {msg && (
        <div style={{ padding: '10px 14px', borderRadius: 6, marginBottom: 16, fontSize: 13,
          background: msg.ok ? '#f0fdf4' : '#fef2f2',
          border: `1px solid ${msg.ok ? '#86efac' : '#fca5a5'}`,
          color: msg.ok ? '#166534' : '#dc2626' }}>
          {msg.text}
        </div>
      )}

      {form.open && (
        <form onSubmit={handleCreate} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: 20, marginBottom: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 15, color: BLUE }}>Crear nuevo usuario</h3>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <input
              required placeholder="Nombre completo"
              value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              style={{ flex: 1, minWidth: 180, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
            />
            <input
              required type="email" placeholder="Correo electrónico"
              value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
              style={{ flex: 1, minWidth: 220, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
            />
            <div style={{ flex: 1, minWidth: 180, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <input
                required type="password" placeholder="Contraseña temporal"
                value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
              />
              <span style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.4 }}>
                Mín. 8 caracteres · mayúscula · minúscula · número · símbolo (ej: <code style={{ fontFamily: 'monospace' }}>Abc123!</code>)
              </span>
            </div>
          </div>
          <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
            <button type="submit" disabled={saving}
              style={{ padding: '8px 18px', background: GREEN, color: 'white', border: 'none', borderRadius: 6, cursor: saving ? 'not-allowed' : 'pointer', fontWeight: 600, fontSize: 13 }}>
              {saving ? 'Creando...' : 'Crear usuario'}
            </button>
            <button type="button" onClick={() => setForm(f => ({ ...f, open: false }))}
              style={{ padding: '8px 14px', background: 'white', border: '1px solid #cbd5e1', borderRadius: 6, cursor: 'pointer', fontSize: 13 }}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
              <th style={th}>Usuario</th>
              <th style={th}>Último acceso</th>
              <th style={th}>Rol</th>
              <th style={th}>Estado</th>
              <th style={th}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u, i) => (
              <tr key={u.user_id} style={{ borderBottom: i < users.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                <td style={td}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {u.picture
                      ? <img src={u.picture} alt="" style={{ width: 32, height: 32, borderRadius: '50%', flexShrink: 0 }} />
                      : <div style={{ width: 32, height: 32, borderRadius: '50%', background: BLUE, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 700, fontSize: 13, flexShrink: 0 }}>
                          {(u.name || u.email || '?')[0].toUpperCase()}
                        </div>
                    }
                    <div style={{ minWidth: 0 }}>
                      {editName?.userId === u.user_id ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          <input
                            autoFocus
                            placeholder="Nombre completo"
                            value={editName.name}
                            disabled={savingName}
                            onChange={e => setEditName(n => ({ ...n, name: e.target.value }))}
                            onKeyDown={e => { if (e.key === 'Escape') setEditName(null) }}
                            style={{ padding: '4px 8px', borderRadius: 5, border: `1px solid ${BLUE_LIGHT}`, fontSize: 13, width: 200, opacity: savingName ? 0.6 : 1 }}
                          />
                          <input
                            type="email"
                            placeholder="Correo electrónico"
                            value={editName.email}
                            disabled={savingName}
                            onChange={e => setEditName(n => ({ ...n, email: e.target.value }))}
                            onKeyDown={e => { if (e.key === 'Enter') handleNameSave(); if (e.key === 'Escape') setEditName(null) }}
                            style={{ padding: '4px 8px', borderRadius: 5, border: `1px solid ${BLUE_LIGHT}`, fontSize: 13, width: 200, opacity: savingName ? 0.6 : 1 }}
                          />
                          <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                            <button onClick={handleNameSave} disabled={savingName}
                              style={{ padding: '3px 12px', background: savingName ? '#94a3b8' : GREEN, color: 'white', border: 'none', borderRadius: 5, cursor: savingName ? 'not-allowed' : 'pointer', fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
                              {savingName && <span style={{ width: 10, height: 10, border: '2px solid rgba(255,255,255,0.4)', borderTop: '2px solid white', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.7s linear infinite' }} />}
                              {savingName ? 'Guardando...' : 'Guardar'}
                            </button>
                            <button onClick={() => setEditName(null)} disabled={savingName}
                              style={{ padding: '3px 8px', background: 'white', border: '1px solid #e2e8f0', borderRadius: 5, cursor: savingName ? 'not-allowed' : 'pointer', fontSize: 12, color: savingName ? '#cbd5e1' : '#64748b' }}>
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontWeight: 600, color: '#1e293b' }}>{u.name || '—'}</span>
                          <button
                            title="Editar nombre y correo"
                            onClick={() => setEditName({ userId: u.user_id, name: u.name || '', email: u.email || '' })}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 13, padding: '0 2px', lineHeight: 1 }}
                          >✏️</button>
                        </div>
                      )}
                      {editName?.userId !== u.user_id && (
                        <div style={{ color: '#64748b', fontSize: 12 }}>{u.email}</div>
                      )}
                    </div>
                  </div>
                </td>
                <td style={td}>
                  <span style={{ color: '#64748b' }}>
                    {u.last_login ? new Date(u.last_login).toLocaleDateString('es-PE') : 'Nunca'}
                  </span>
                </td>
                <td style={td}>
                  <select
                    value={u.roles[0]?.name || ''}
                    onChange={e => {
                      const roleId = allRoles.find(r => r.name === e.target.value)?.id || null
                      handleRoleChange(u.user_id, roleId)
                    }}
                    style={{ padding: '5px 8px', borderRadius: 5, border: '1px solid #cbd5e1', fontSize: 12, background: 'white', cursor: 'pointer' }}
                  >
                    <option value="">Sin rol</option>
                    {allRoles.map(r => (
                      <option key={r.id} value={r.name}>{ROLE_LABELS[r.name] || r.name}</option>
                    ))}
                  </select>
                </td>
                <td style={td}>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                    background: u.blocked ? '#fef2f2' : '#f0fdf4',
                    color: u.blocked ? RED : GREEN,
                    border: `1px solid ${u.blocked ? '#fca5a5' : '#86efac'}`,
                  }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: u.blocked ? RED : GREEN, display: 'inline-block' }} />
                    {u.blocked ? 'Bloqueado' : 'Activo'}
                  </span>
                </td>
                <td style={td}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      onClick={() => { setPwdModal({ userId: u.user_id, email: u.email, name: u.name }); setNewPwd(''); setPwdMsg(null) }}
                      style={{ padding: '5px 10px', background: '#f0f9ff', color: '#0369a1', border: '1px solid #bae6fd', borderRadius: 5, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
                    >
                      Contraseña
                    </button>
                    <button
                      onClick={() => handleToggleBlock(u.user_id, u.blocked)}
                      style={{
                        padding: '5px 10px', borderRadius: 5, cursor: 'pointer', fontSize: 12, fontWeight: 600, border: '1px solid',
                        background: u.blocked ? '#f0fdf4' : '#fffbeb',
                        color: u.blocked ? GREEN : ORANGE,
                        borderColor: u.blocked ? '#86efac' : '#fde68a',
                      }}
                    >
                      {u.blocked ? 'Activar' : 'Desactivar'}
                    </button>
                    <button
                      onClick={() => handleDelete(u.user_id, u.email)}
                      style={{ padding: '5px 10px', background: '#fef2f2', color: RED, border: `1px solid #fca5a5`, borderRadius: 5, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
                    >
                      Eliminar
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Configuración del sistema ── */}
      <div style={{ marginTop: 32 }}>
        <h2 style={{ color: BLUE, margin: '0 0 4px', fontSize: 17, fontWeight: 700 }}>Configuración del sistema</h2>
        <p style={{ color: '#64748b', margin: '0 0 16px', fontSize: 13 }}>Parámetros de seguridad y comportamiento global.</p>

        {idleMsg && (
          <div style={{ padding: '10px 14px', borderRadius: 6, marginBottom: 14, fontSize: 13,
            background: idleMsg.ok ? '#f0fdf4' : '#fef2f2',
            border: `1px solid ${idleMsg.ok ? '#86efac' : '#fca5a5'}`,
            color: idleMsg.ok ? '#166534' : '#dc2626' }}>
            {idleMsg.text}
          </div>
        )}

        <div style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 8, padding: '20px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontWeight: 600, color: '#1e293b', fontSize: 14, marginBottom: 3 }}>Tiempo de inactividad</div>
              <div style={{ color: '#64748b', fontSize: 12 }}>
                Cierra la sesión automáticamente tras este período sin actividad del usuario.
                El sistema avisa 2 minutos antes de cerrar.
              </div>
            </div>
            {!editingIdle ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
                <span style={{ background: '#f1f5f9', padding: '6px 16px', borderRadius: 6, fontWeight: 700, fontSize: 15, color: '#1e293b', fontVariantNumeric: 'tabular-nums' }}>
                  {idleMinutes} min
                </span>
                <button
                  onClick={() => { setIdleTemp(idleMinutes); setEditingIdle(true) }}
                  style={{ padding: '7px 16px', background: BLUE, color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: 13 }}
                >
                  Editar
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="range" min={2} max={120} step={1}
                      value={idleTemp}
                      onChange={e => setIdleTemp(Number(e.target.value))}
                      style={{ width: 140, accentColor: BLUE }}
                    />
                    <input
                      type="number" min={2} max={480}
                      value={idleTemp}
                      onChange={e => setIdleTemp(Number(e.target.value))}
                      style={{ width: 64, padding: '5px 8px', borderRadius: 5, border: '1px solid #cbd5e1', fontSize: 13, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}
                    />
                    <span style={{ fontSize: 13, color: '#64748b' }}>min</span>
                  </div>
                  <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                    {[15, 30, 60, 90].map(v => (
                      <button key={v} onClick={() => setIdleTemp(v)}
                        style={{ padding: '3px 10px', fontSize: 11, borderRadius: 4, border: '1px solid #cbd5e1',
                          background: idleTemp === v ? BLUE : 'white', color: idleTemp === v ? 'white' : '#475569',
                          cursor: 'pointer', fontWeight: 600 }}>
                        {v}m
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  onClick={handleSaveIdle} disabled={savingIdle}
                  style={{ padding: '7px 16px', background: GREEN, color: 'white', border: 'none', borderRadius: 6, cursor: savingIdle ? 'not-allowed' : 'pointer', fontWeight: 600, fontSize: 13 }}
                >
                  {savingIdle ? 'Guardando...' : 'Guardar'}
                </button>
                <button
                  onClick={() => setEditingIdle(false)}
                  style={{ padding: '7px 12px', background: 'white', border: '1px solid #e2e8f0', borderRadius: 6, cursor: 'pointer', fontSize: 13, color: '#64748b' }}
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ── Modo de prueba CP025 ── */}
        <div style={{ marginTop: 12 }}>
          {simMsg && (
            <div style={{ marginBottom: 10, padding: '8px 14px', borderRadius: 6, fontSize: 13, fontWeight: 500,
              background: simMsg.ok ? '#f0fdf4' : '#fef2f2', color: simMsg.ok ? '#166534' : '#991b1b',
              border: `1px solid ${simMsg.ok ? '#bbf7d0' : '#fecaca'}` }}>
              {simMsg.text}
            </div>
          )}
          <div style={{ background: 'white', border: `1px solid ${simNoData ? '#fca5a5' : '#e2e8f0'}`, borderRadius: 8, padding: '20px 24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ fontWeight: 600, color: '#1e293b', fontSize: 14, marginBottom: 3 }}>
                  Modo de prueba — sin datos
                </div>
                <div style={{ color: '#64748b', fontSize: 12 }}>
                  Hace que el sistema muestre la pantalla "sin pipeline ejecutado" para validar el caso de prueba CP025.
                  Afecta a todos los usuarios mientras esté activo.
                </div>
              </div>
              <button
                onClick={handleToggleSim}
                disabled={savingSim}
                style={{
                  padding: '8px 20px', borderRadius: 6, border: 'none', cursor: savingSim ? 'not-allowed' : 'pointer',
                  fontWeight: 700, fontSize: 13, flexShrink: 0,
                  background: simNoData ? RED : '#e2e8f0',
                  color: simNoData ? 'white' : '#475569',
                }}
              >
                {savingSim ? 'Guardando...' : simNoData ? 'Activo — desactivar' : 'Desactivado — activar'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

const th = { padding: '10px 16px', textAlign: 'left', fontWeight: 600, color: '#475569', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 }
const td = { padding: '12px 16px', verticalAlign: 'middle' }

// ─── Module selector ─────────────────────────────────────────────────────────

function ModuleSelector({ modules, onSelect }) {
  return (
    <div style={{ marginTop: 8 }}>
      <p style={{ color: '#64748b', fontSize: 14, marginBottom: 20 }}>
        Selecciona un módulo para comenzar:
      </p>
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        {modules.map(m => (
          <button
            key={m.id}
            onClick={() => onSelect(m)}
            style={{
              flex: '1 1 240px', maxWidth: 340,
              background: m.bg,
              border: `2px solid ${m.accent}`,
              borderRadius: 14,
              padding: '24px 28px',
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'box-shadow 0.15s',
              boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
            }}
            onMouseEnter={e => e.currentTarget.style.boxShadow = `0 4px 16px ${m.accent}33`}
            onMouseLeave={e => e.currentTarget.style.boxShadow = '0 1px 4px rgba(0,0,0,0.06)'}
          >
            <div style={{ fontSize: 32, marginBottom: 10 }}>{m.icon}</div>
            <div style={{ fontSize: 17, fontWeight: 700, color: m.color, marginBottom: 6 }}>{m.label}</div>
            <div style={{ fontSize: 13, color: '#64748b', lineHeight: 1.6, marginBottom: 14 }}>{m.description}</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {m.tabs.map(t => (
                <span key={t.id} style={{
                  fontSize: 11, background: 'white',
                  border: `1px solid ${m.accent}`,
                  color: m.color, borderRadius: 20,
                  padding: '3px 10px', fontWeight: 500,
                }}>
                  {t.label}
                </span>
              ))}
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

// ─── Tab: Rentabilidad por SKU ───────────────────────────────────────────────

function TabRentabilidadSKU({ produccion, precios, skuPlancha }) {
  const horizon = 52
  const [preciosVenta, setPreciosVenta] = useState({})
  const [overheadPct, setOverheadPct]   = useState(15)
  const [editando, setEditando]         = useState(false)
  const [preciosTemp, setPreciosTemp]   = useState({})
  const [overheadTemp, setOverheadTemp] = useState(15)
  const [guardando, setGuardando]       = useState(false)
  const [msg, setMsg]                   = useState(null)

  useEffect(() => {
    fetch('/api/finanzas')
      .then(r => r.json())
      .then(d => {
        if (d.precios_venta) setPreciosVenta(d.precios_venta)
        if (d.overhead_pct != null) setOverheadPct(d.overhead_pct)
      })
      .catch(() => {})
  }, [])

  if (!produccion) return <div style={{ padding: 60, textAlign: 'center', color: '#64748b' }}>Cargando datos...</div>

  const skus = Object.keys(produccion).filter(k => skuPlancha[k])

  const costoUnitario = {}
  skus.forEach(sku => {
    const cfg = skuPlancha[sku]
    costoUnitario[sku] = (precios[cfg.tipo] || 0) / cfg.prod_por_plancha
  })

  const DEFAULT_PV = { CEO001: 95, CEO006: 105, CER001: 65, CER004: 85, CER005: 80, CER008: 120, CERE002: 90 }
  const getPV = sku => preciosVenta[sku] ?? DEFAULT_PV[sku] ?? 80

  const skuData = skus.map((sku, idx) => {
    const cal = produccion[sku]?.calendar.slice(0, horizon) || []
    const pv = getPV(sku)
    const cu = costoUnitario[sku] || 0
    const totalUnidades = cal.reduce((s, w) => s + (w.produccion || 0), 0)
    const ingreso  = Math.round(totalUnidades * pv)
    const costoMP  = Math.round(totalUnidades * cu)
    const overhead = Math.round(ingreso * overheadPct / 100)
    const margenB  = ingreso - costoMP
    const margenN  = margenB - overhead
    const pctMargenN = ingreso > 0 ? (margenN / ingreso * 100).toFixed(1) : '0.0'
    return { sku, totalUnidades, ingreso, costoMP, overhead, margenB, margenN, pctMargenN, color: SKU_COLORS[idx % SKU_COLORS.length] }
  }).sort((a, b) => b.margenN - a.margenN)

  const totIngreso  = skuData.reduce((s, d) => s + d.ingreso, 0)
  const totCostoMP  = skuData.reduce((s, d) => s + d.costoMP, 0)
  const totOverhead = skuData.reduce((s, d) => s + d.overhead, 0)
  const totMargenN  = skuData.reduce((s, d) => s + d.margenN, 0)
  const pctMargenGlobal = totIngreso > 0 ? (totMargenN / totIngreso * 100).toFixed(1) : '0.0'

  const allWeeks = produccion[skus[0]]?.calendar.slice(0, horizon) || []
  const weeklyData = allWeeks.map((w, i) => {
    const ingSem  = skus.reduce((s, sku) => s + ((produccion[sku]?.calendar[i]?.produccion || 0) * getPV(sku)), 0)
    const costSem = skus.reduce((s, sku) => s + ((produccion[sku]?.calendar[i]?.produccion || 0) * (costoUnitario[sku] || 0)), 0)
    return { semana: fmtWeekDate(w.fecha), ingreso: Math.round(ingSem), costo: Math.round(costSem), margen: Math.round(ingSem - costSem) }
  })

  const barData = skuData.map(d => ({ sku: d.sku, Ingreso: d.ingreso, 'Costo MP': d.costoMP, Overhead: d.overhead, 'Margen neto': Math.max(0, d.margenN) }))
  const fmtV = v => v >= 1000000 ? `${(v/1000000).toFixed(2)}M` : v >= 1000 ? `${(v/1000).toFixed(1)}K` : String(v)

  const iniciarEdicion = () => {
    const t = {}; skus.forEach(sku => { t[sku] = getPV(sku) })
    setPreciosTemp(t); setOverheadTemp(overheadPct); setEditando(true)
  }
  const guardarConfig = async () => {
    setGuardando(true)
    try {
      const res = await fetch('/api/finanzas', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ precios_venta: preciosTemp, overhead_pct: parseFloat(overheadTemp) || 15 }),
      })
      if (res.ok) {
        setPreciosVenta({ ...preciosTemp }); setOverheadPct(parseFloat(overheadTemp) || 15)
        setEditando(false); setMsg({ ok: true, text: 'Configuración guardada.' })
      } else { setMsg({ ok: false, text: 'Error al guardar.' }) }
    } catch (_) { setMsg({ ok: false, text: 'Error de red.' }) }
    finally { setGuardando(false); setTimeout(() => setMsg(null), 3000) }
  }

  return (
    <div>
      {/* KPIs */}
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 24 }}>
        {[
          { label: 'Ingresos proyectados',  value: `S/ ${fmtV(totIngreso)}`,  color: '#166534', bg: '#f0fdf4', sub: `${horizon} semanas` },
          { label: 'Costo de materiales',   value: `S/ ${fmtV(totCostoMP)}`,  color: '#0e7490', bg: '#f0fdfe', sub: 'Planchas metálicas' },
          { label: 'Overhead indirecto',    value: `S/ ${fmtV(totOverhead)}`,  color: '#92400e', bg: '#fffbeb', sub: `${overheadPct}% sobre ingresos` },
          { label: 'Margen neto',           value: `S/ ${fmtV(totMargenN)}`,   color: totMargenN >= 0 ? '#166534' : '#dc2626', bg: totMargenN >= 0 ? '#f0fdf4' : '#fff1f2', sub: `${pctMargenGlobal}% margen global` },
        ].map((k, i) => (
          <div key={i} style={{ flex: 1, minWidth: 160, background: k.bg, borderLeft: `4px solid ${k.color}`, borderRadius: 8, padding: '14px 18px' }}>
            <div style={{ fontSize: 11, color: '#666', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 }}>{k.label}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: k.color }}>{k.value}</div>
            <div style={{ fontSize: 11, color: '#888', marginTop: 2 }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Price editor */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '18px 20px', marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div>
            <div style={{ fontWeight: 700, color: '#1e3a5f', fontSize: 15 }}>Precios de Venta y Costos Indirectos</div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Define el precio de venta por SKU y el % de costos operativos indirectos sobre los ingresos</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {!editando ? (
              <button onClick={iniciarEdicion} style={{ padding: '7px 16px', background: '#1e3a5f', color: '#fff', border: 'none', borderRadius: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Editar precios</button>
            ) : (
              <>
                <button onClick={() => setEditando(false)} style={{ padding: '7px 16px', background: '#f1f5f9', color: '#475569', border: 'none', borderRadius: 6, fontSize: 13, cursor: 'pointer' }}>Cancelar</button>
                <button onClick={guardarConfig} disabled={guardando} style={{ padding: '7px 16px', background: '#166534', color: '#fff', border: 'none', borderRadius: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer', opacity: guardando ? 0.7 : 1 }}>
                  {guardando ? 'Guardando...' : 'Guardar'}
                </button>
              </>
            )}
          </div>
        </div>
        {msg && <div style={{ marginBottom: 12, padding: '8px 14px', borderRadius: 6, background: msg.ok ? '#f0fdf4' : '#fff1f2', color: msg.ok ? '#166534' : '#dc2626', fontSize: 13, fontWeight: 600, border: `1px solid ${msg.ok ? '#bbf7d0' : '#fca5a5'}` }}>{msg.text}</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 }}>
          {skus.map(sku => (
            <div key={sku} style={{ background: '#f8fafc', borderRadius: 8, padding: '12px 14px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: '#1e3a5f', marginBottom: 6 }}>{sku}</div>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>Precio venta (S/ / unidad)</div>
              {editando ? (
                <input type="number" min="0" step="0.01" value={preciosTemp[sku] ?? ''} onChange={e => setPreciosTemp(p => ({ ...p, [sku]: parseFloat(e.target.value) || 0 }))}
                  style={{ width: '100%', padding: '6px 8px', border: '1.5px solid #3b82f6', borderRadius: 6, fontSize: 14, fontWeight: 700, boxSizing: 'border-box', color: '#1e3a5f' }} />
              ) : (
                <div style={{ fontSize: 18, fontWeight: 700, color: '#0e7490' }}>S/ {getPV(sku).toFixed(2)}</div>
              )}
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>Costo MP: S/ {(costoUnitario[sku] || 0).toFixed(2)}/u</div>
            </div>
          ))}
          <div style={{ background: '#f8fafc', borderRadius: 8, padding: '12px 14px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: '#92400e', marginBottom: 6 }}>Costos Indirectos</div>
            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>% sobre ingresos (admin, servicios, etc.)</div>
            {editando ? (
              <input type="number" min="0" max="100" step="0.1" value={overheadTemp} onChange={e => setOverheadTemp(e.target.value)}
                style={{ width: '100%', padding: '6px 8px', border: '1.5px solid #3b82f6', borderRadius: 6, fontSize: 14, fontWeight: 700, boxSizing: 'border-box', color: '#1e3a5f' }} />
            ) : (
              <div style={{ fontSize: 18, fontWeight: 700, color: '#92400e' }}>{overheadPct}%</div>
            )}
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>Gastos operativos indirectos</div>
          </div>
        </div>
      </div>

      {/* Bar chart: rentabilidad por SKU */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '18px 20px', marginBottom: 20 }}>
        <div style={{ fontWeight: 700, color: '#1e3a5f', fontSize: 15, marginBottom: 4 }}>Desglose Financiero por SKU</div>
        <div style={{ fontSize: 12, color: '#64748b', marginBottom: 16 }}>Ingreso proyectado vs. costos vs. margen neto por producto — S/ ({horizon} semanas)</div>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={barData} margin={{ top: 10, right: 20, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="sku" tick={{ fontSize: 12 }} />
            <YAxis tickFormatter={fmtV} tick={{ fontSize: 11 }} />
            <Tooltip formatter={(v, n) => [`S/ ${v.toLocaleString()}`, n]} />
            <Legend />
            <Bar dataKey="Ingreso" fill="#3b82f6" radius={[3,3,0,0]} />
            <Bar dataKey="Costo MP" fill="#ef4444" radius={[3,3,0,0]} />
            <Bar dataKey="Overhead" fill="#f59e0b" radius={[3,3,0,0]} />
            <Bar dataKey="Margen neto" fill="#166534" radius={[3,3,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Weekly income projection */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '18px 20px', marginBottom: 20 }}>
        <div style={{ fontWeight: 700, color: '#1e3a5f', fontSize: 15, marginBottom: 4 }}>Proyección Semanal de Ingresos</div>
        <div style={{ fontSize: 12, color: '#64748b', marginBottom: 16 }}>Ingreso y margen bruto semanales basados en predicciones ML</div>
        <ResponsiveContainer width="100%" height={250}>
          <ComposedChart data={weeklyData} margin={{ top: 10, right: 20, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="semana" tick={{ fontSize: 10 }} interval={Math.floor(horizon / 8)} />
            <YAxis tickFormatter={v => `S/ ${fmtV(v)}`} tick={{ fontSize: 11 }} />
            <Tooltip formatter={(v) => [`S/ ${v.toLocaleString()}`]} />
            <Legend />
            <Area type="monotone" dataKey="ingreso" fill="#dbeafe" stroke="#3b82f6" strokeWidth={2} name="Ingreso" />
            <Line type="monotone" dataKey="margen" stroke="#166534" strokeWidth={2} dot={false} name="Margen bruto" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Ranking table */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '18px 20px' }}>
        <div style={{ fontWeight: 700, color: '#1e3a5f', fontSize: 15, marginBottom: 16 }}>Ranking de Rentabilidad por SKU</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#f8fafc' }}>
                {['#', 'SKU', 'Unidades', 'Ingreso', 'Costo MP', 'Overhead', 'Margen Neto', '% Margen'].map(h => (
                  <th key={h} style={{ padding: '10px 12px', textAlign: h === '#' || h === 'SKU' ? (h === '#' ? 'center' : 'left') : 'right', color: '#475569', fontWeight: 600, borderBottom: '2px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {skuData.map((d, i) => (
                <tr key={d.sku} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 ? '#fafafa' : '#fff' }}>
                  <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: 700, color: i === 0 ? '#166534' : i === skuData.length - 1 ? '#dc2626' : '#64748b' }}>{i + 1}</td>
                  <td style={{ padding: '10px 12px' }}><span style={{ fontWeight: 700, color: d.color }}>{d.sku}</span></td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{d.totalUnidades.toLocaleString()}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600, color: '#1e3a5f' }}>S/ {d.ingreso.toLocaleString()}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: '#dc2626' }}>S/ {d.costoMP.toLocaleString()}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: '#92400e' }}>S/ {d.overhead.toLocaleString()}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: d.margenN >= 0 ? '#166534' : '#dc2626' }}>S/ {d.margenN.toLocaleString()}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700 }}>
                    <span style={{ background: parseFloat(d.pctMargenN) >= 20 ? '#dcfce7' : parseFloat(d.pctMargenN) >= 10 ? '#fef9c3' : '#fff1f2', color: parseFloat(d.pctMargenN) >= 20 ? '#166534' : parseFloat(d.pctMargenN) >= 10 ? '#92400e' : '#dc2626', padding: '2px 8px', borderRadius: 4, fontSize: 12 }}>{d.pctMargenN}%</span>
                  </td>
                </tr>
              ))}
              <tr style={{ background: '#f0f4ff', fontWeight: 700 }}>
                <td colSpan={2} style={{ padding: '10px 12px', color: '#1e3a5f' }}>TOTAL</td>
                <td style={{ padding: '10px 12px', textAlign: 'right' }}>—</td>
                <td style={{ padding: '10px 12px', textAlign: 'right', color: '#1e3a5f' }}>S/ {totIngreso.toLocaleString()}</td>
                <td style={{ padding: '10px 12px', textAlign: 'right', color: '#dc2626' }}>S/ {totCostoMP.toLocaleString()}</td>
                <td style={{ padding: '10px 12px', textAlign: 'right', color: '#92400e' }}>S/ {totOverhead.toLocaleString()}</td>
                <td style={{ padding: '10px 12px', textAlign: 'right', color: totMargenN >= 0 ? '#166534' : '#dc2626' }}>S/ {totMargenN.toLocaleString()}</td>
                <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                  <span style={{ background: parseFloat(pctMargenGlobal) >= 20 ? '#dcfce7' : parseFloat(pctMargenGlobal) >= 10 ? '#fef9c3' : '#fff1f2', color: parseFloat(pctMargenGlobal) >= 20 ? '#166534' : parseFloat(pctMargenGlobal) >= 10 ? '#92400e' : '#dc2626', padding: '2px 8px', borderRadius: 4, fontSize: 12 }}>{pctMargenGlobal}%</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

// ─── Tab: Costos Laborales ────────────────────────────────────────────────────

function TabCostosLaborales() {
  const [operarios, setOperarios]     = useState([])
  const [sueldos, setSueldos]         = useState({})
  const [cargasPct, setCargasPct]     = useState(14.5)
  const [editando, setEditando]       = useState(false)
  const [sueldosTemp, setSueldosTemp] = useState({})
  const [cargasTemp, setCargasTemp]   = useState(14.5)
  const [guardando, setGuardando]     = useState(false)
  const [msg, setMsg]                 = useState(null)

  useEffect(() => {
    fetch('/api/operarios').then(r => r.json()).then(ops => { if (Array.isArray(ops)) setOperarios(ops) }).catch(() => {})
    fetch('/api/finanzas').then(r => r.json()).then(d => {
      if (d.sueldos)               setSueldos(d.sueldos)
      if (d.cargas_sociales_pct != null) setCargasPct(d.cargas_sociales_pct)
    }).catch(() => {})
  }, [])

  const getSueldo = id => sueldos[id] ?? 1800

  const opData = operarios.map(op => {
    const base   = getSueldo(op.id)
    const cargas = Math.round(base * cargasPct / 100)
    const total  = base + cargas
    const semanal = Math.round(total / 4.333)
    return { ...op, base, cargas, total, semanal }
  })

  const totBase    = opData.reduce((s, o) => s + o.base, 0)
  const totCargas  = opData.reduce((s, o) => s + o.cargas, 0)
  const totMensual = opData.reduce((s, o) => s + o.total, 0)
  const totSemanal = opData.reduce((s, o) => s + o.semanal, 0)

  const barData = opData.map(o => ({ nombre: o.nombre.split(' ')[0], 'Sueldo base': o.base, 'Cargas sociales': o.cargas }))

  const iniciarEdicion = () => {
    const t = {}; operarios.forEach(o => { t[o.id] = getSueldo(o.id) })
    setSueldosTemp(t); setCargasTemp(cargasPct); setEditando(true)
  }
  const guardarConfig = async () => {
    setGuardando(true)
    try {
      const res = await fetch('/api/finanzas', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sueldos: sueldosTemp, cargas_sociales_pct: parseFloat(cargasTemp) || 14.5 }),
      })
      if (res.ok) {
        setSueldos({ ...sueldosTemp }); setCargasPct(parseFloat(cargasTemp) || 14.5)
        setEditando(false); setMsg({ ok: true, text: 'Sueldos guardados.' })
      } else { setMsg({ ok: false, text: 'Error al guardar.' }) }
    } catch (_) { setMsg({ ok: false, text: 'Error de red.' }) }
    finally { setGuardando(false); setTimeout(() => setMsg(null), 3000) }
  }

  if (operarios.length === 0) return (
    <div style={{ padding: '40px 0', textAlign: 'center', color: '#64748b' }}>
      <div style={{ fontSize: 36, marginBottom: 12 }}>👷</div>
      <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6 }}>No hay operarios registrados</div>
      <div style={{ fontSize: 13 }}>Registra operarios en <strong>Módulo Producción → Operarios</strong></div>
    </div>
  )

  return (
    <div>
      {/* KPIs */}
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 24 }}>
        {[
          { label: 'Planilla mensual total',  value: `S/ ${totMensual.toLocaleString()}`,  color: '#1e3a5f', bg: '#f0f4ff', sub: `${operarios.length} operarios` },
          { label: 'Costo semanal estimado',  value: `S/ ${totSemanal.toLocaleString()}`,  color: '#0e7490', bg: '#f0fdfe', sub: 'Planilla ÷ 4.33 semanas' },
          { label: 'Cargas sociales totales', value: `S/ ${totCargas.toLocaleString()}`,   color: '#7c3aed', bg: '#faf5ff', sub: `${cargasPct}% sobre sueldos base` },
          { label: 'Sueldo base total',       value: `S/ ${totBase.toLocaleString()}`,     color: '#92400e', bg: '#fffbeb', sub: 'Sin cargas sociales' },
        ].map((k, i) => (
          <div key={i} style={{ flex: 1, minWidth: 160, background: k.bg, borderLeft: `4px solid ${k.color}`, borderRadius: 8, padding: '14px 18px' }}>
            <div style={{ fontSize: 11, color: '#666', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 }}>{k.label}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: k.color }}>{k.value}</div>
            <div style={{ fontSize: 11, color: '#888', marginTop: 2 }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Salary editor */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '18px 20px', marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div>
            <div style={{ fontWeight: 700, color: '#1e3a5f', fontSize: 15 }}>Sueldos Mensuales por Operario</div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Ingresa el sueldo bruto mensual de cada operario y el porcentaje de cargas sociales (Essalud, CTS, vacaciones)</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {!editando ? (
              <button onClick={iniciarEdicion} style={{ padding: '7px 16px', background: '#1e3a5f', color: '#fff', border: 'none', borderRadius: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Editar sueldos</button>
            ) : (
              <>
                <button onClick={() => setEditando(false)} style={{ padding: '7px 16px', background: '#f1f5f9', color: '#475569', border: 'none', borderRadius: 6, fontSize: 13, cursor: 'pointer' }}>Cancelar</button>
                <button onClick={guardarConfig} disabled={guardando} style={{ padding: '7px 16px', background: '#166534', color: '#fff', border: 'none', borderRadius: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer', opacity: guardando ? 0.7 : 1 }}>
                  {guardando ? 'Guardando...' : 'Guardar'}
                </button>
              </>
            )}
          </div>
        </div>
        {msg && <div style={{ marginBottom: 12, padding: '8px 14px', borderRadius: 6, background: msg.ok ? '#f0fdf4' : '#fff1f2', color: msg.ok ? '#166534' : '#dc2626', fontSize: 13, fontWeight: 600, border: `1px solid ${msg.ok ? '#bbf7d0' : '#fca5a5'}` }}>{msg.text}</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
          {operarios.map(op => (
            <div key={op.id} style={{ background: '#f8fafc', borderRadius: 8, padding: '12px 14px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: '#1e3a5f', marginBottom: 2 }}>{op.nombre}</div>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>{op.email}</div>
              {editando ? (
                <>
                  <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>Sueldo mensual (S/)</div>
                  <input type="number" min="0" step="10" value={sueldosTemp[op.id] ?? getSueldo(op.id)} onChange={e => setSueldosTemp(p => ({ ...p, [op.id]: parseFloat(e.target.value) || 0 }))}
                    style={{ width: '100%', padding: '6px 8px', border: '1.5px solid #3b82f6', borderRadius: 6, fontSize: 14, fontWeight: 700, boxSizing: 'border-box', color: '#1e3a5f' }} />
                </>
              ) : (
                <>
                  <div style={{ fontSize: 18, fontWeight: 700, color: '#1e3a5f' }}>S/ {getSueldo(op.id).toLocaleString()}</div>
                  <div style={{ fontSize: 11, color: '#7c3aed', marginTop: 2 }}>+ S/ {Math.round(getSueldo(op.id) * cargasPct / 100).toLocaleString()} cargas ({cargasPct}%)</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#0e7490', marginTop: 2 }}>Total: S/ {(getSueldo(op.id) + Math.round(getSueldo(op.id) * cargasPct / 100)).toLocaleString()}/mes</div>
                </>
              )}
            </div>
          ))}
          <div style={{ background: '#f8fafc', borderRadius: 8, padding: '12px 14px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: '#7c3aed', marginBottom: 2 }}>Cargas Sociales</div>
            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>Essalud + CTS + Vacaciones (% sobre sueldo base)</div>
            {editando ? (
              <input type="number" min="0" max="100" step="0.1" value={cargasTemp} onChange={e => setCargasTemp(e.target.value)}
                style={{ width: '100%', padding: '6px 8px', border: '1.5px solid #3b82f6', borderRadius: 6, fontSize: 14, fontWeight: 700, boxSizing: 'border-box', color: '#1e3a5f' }} />
            ) : (
              <>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#7c3aed' }}>{cargasPct}%</div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>Essalud 9% + CTS + Vacaciones</div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bar chart */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '18px 20px', marginBottom: 20 }}>
        <div style={{ fontWeight: 700, color: '#1e3a5f', fontSize: 15, marginBottom: 4 }}>Composición del Costo Laboral por Operario</div>
        <div style={{ fontSize: 12, color: '#64748b', marginBottom: 16 }}>Sueldo base vs. cargas sociales mensuales (S/)</div>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={barData} margin={{ top: 10, right: 20, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="nombre" tick={{ fontSize: 12 }} />
            <YAxis tickFormatter={v => `S/ ${v.toLocaleString()}`} tick={{ fontSize: 11 }} />
            <Tooltip formatter={(v, n) => [`S/ ${v.toLocaleString()}`, n]} />
            <Legend />
            <Bar dataKey="Sueldo base" fill="#1e3a5f" stackId="a" />
            <Bar dataKey="Cargas sociales" fill="#7c3aed" stackId="a" radius={[3,3,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Detail table */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '18px 20px' }}>
        <div style={{ fontWeight: 700, color: '#1e3a5f', fontSize: 15, marginBottom: 16 }}>Detalle de Planilla Mensual</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#f8fafc' }}>
                {['Operario', 'Email', 'Sueldo Base', `Cargas (${cargasPct}%)`, 'Costo Mensual', 'Costo Semanal'].map(h => (
                  <th key={h} style={{ padding: '10px 12px', textAlign: h === 'Operario' || h === 'Email' ? 'left' : 'right', color: '#475569', fontWeight: 600, borderBottom: '2px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {opData.map((o, i) => (
                <tr key={o.id} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 ? '#fafafa' : '#fff' }}>
                  <td style={{ padding: '10px 12px', fontWeight: 700, color: '#1e3a5f' }}>{o.nombre}</td>
                  <td style={{ padding: '10px 12px', color: '#64748b', fontSize: 12 }}>{o.email}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right' }}>S/ {o.base.toLocaleString()}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: '#7c3aed' }}>S/ {o.cargas.toLocaleString()}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#1e3a5f' }}>S/ {o.total.toLocaleString()}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: '#0e7490' }}>S/ {o.semanal.toLocaleString()}</td>
                </tr>
              ))}
              <tr style={{ background: '#f0f4ff', fontWeight: 700 }}>
                <td colSpan={2} style={{ padding: '10px 12px', color: '#1e3a5f' }}>TOTAL ({operarios.length} operarios)</td>
                <td style={{ padding: '10px 12px', textAlign: 'right', color: '#92400e' }}>S/ {totBase.toLocaleString()}</td>
                <td style={{ padding: '10px 12px', textAlign: 'right', color: '#7c3aed' }}>S/ {totCargas.toLocaleString()}</td>
                <td style={{ padding: '10px 12px', textAlign: 'right', color: '#1e3a5f' }}>S/ {totMensual.toLocaleString()}</td>
                <td style={{ padding: '10px 12px', textAlign: 'right', color: '#0e7490' }}>S/ {totSemanal.toLocaleString()}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

// ─── Tab: Asignación y Seguimiento de Operarios ──────────────────────────────

const STATUS_COLOR = (p) => p >= 100 ? '#166534' : p > 0 ? '#1d4ed8' : '#64748b'
const STATUS_BG    = (p) => p >= 100 ? '#f0fdf4' : p > 0 ? '#eff6ff' : '#f8fafc'
const STATUS_LABEL = (p) => p >= 100 ? 'Completado' : p > 0 ? 'En progreso' : 'Sin iniciar'

function TabAsignacionSeguimiento({ produccion }) {
  const [view, setView]         = useState('asignar')
  const [weekIdx, setWeekIdx]   = useState(0)
  const [operarios, setOperarios] = useState([])
  const [progreso, setProgreso] = useState({})
  const [saving, setSaving]     = useState(false)
  const [msg, setMsg]           = useState(null)
  const [weekLoading, setWeekLoading] = useState(false)
  const [selOpId, setSelOpId]   = useState(null)
  const [dirtyOps, setDirtyOps] = useState(new Set())
  const [baseUrl, setBaseUrl]         = useState('')
  const [allWeeksData, setAllWeeksData]       = useState([])
  const [allWeeksLoaded, setAllWeeksLoaded]   = useState(false)
  const [resumeMode, setResumeMode]           = useState('semana')
  const [resumeSelectedWeek, setResumeSelectedWeek] = useState('')
  const [resumeSelectedOp, setResumeSelectedOp]     = useState('')

  // Operator catalog
  const { data: session } = useSession()
  const canManageOps = session?.roles?.includes('admin') || session?.roles?.includes('gerente_produccion')
  const [catalogoOps, setCatalogoOps]       = useState([])
  const [catalogoLoaded, setCatalogoLoaded] = useState(false)
  const [newOpNombre, setNewOpNombre]       = useState('')
  const [newOpEmail, setNewOpEmail]         = useState('')
  const [savingOp, setSavingOp]             = useState(false)
  const [opMsg, setOpMsg]                   = useState(null)

  useEffect(() => { setBaseUrl(window.location.origin) }, [])

  // Reset allWeeksLoaded when entering seguimiento (a view that doesn't need it)
  useEffect(() => { if (view === 'seguimiento') setAllWeeksLoaded(false) }, [view])

  // Load all historical weeks when entering asignar or resumen
  useEffect(() => {
    if (!['asignar', 'resumen'].includes(view) || allWeeksLoaded) return
    fetch('/api/asignaciones')
      .then(r => r.json())
      .then(async list => {
        if (!Array.isArray(list) || !list.length) { setAllWeeksLoaded(true); return }
        const all = await Promise.all(
          list.map(w => fetch(`/api/asignaciones?semana=${w.semana}`).then(r => r.json()).catch(() => null))
        )
        setAllWeeksData(all.filter(d => d && d.operarios))
        setAllWeeksLoaded(true)
      })
      .catch(() => setAllWeeksLoaded(true))
  }, [view, allWeeksLoaded])

  // Load operator catalog on mount
  useEffect(() => {
    fetch('/api/operarios')
      .then(r => r.json())
      .then(d => { if (Array.isArray(d)) setCatalogoOps(d) })
      .catch(() => {})
      .finally(() => setCatalogoLoaded(true))
  }, [])

  // Extract weeks that have ≥1 SKU with recommended production
  const productionWeeks = useMemo(() => {
    if (!produccion) return []
    const skus = Object.keys(produccion)
    if (!skus.length) return []
    const nWeeks = produccion[skus[0]]?.calendar?.length || 0
    const result = []
    for (let i = 0; i < nWeeks; i++) {
      const metas = {}
      for (const s of skus) metas[s] = produccion[s]?.calendar[i]?.produccion || 0
      if (Object.values(metas).some(v => v > 0)) {
        result.push({
          fecha: produccion[skus[0]].calendar[i].fecha,
          semana: produccion[skus[0]].calendar[i].semana || `Semana ${i + 1}`,
          metas,
        })
      }
    }
    return result
  }, [produccion])

  const week = productionWeeks[weekIdx]
  const activeSKUs = week ? Object.entries(week.metas).filter(([, v]) => v > 0).map(([k]) => k) : []

  // Load assignment from server when week changes
  useEffect(() => {
    if (!week?.fecha) return
    setWeekLoading(true)
    setOperarios([])
    setProgreso({})
    setSelOpId(null)
    setDirtyOps(new Set())
    fetch(`/api/asignaciones?semana=${week.fecha}`)
      .then(r => r.json())
      .then(d => {
        if (d?.operarios) { setOperarios(d.operarios); setProgreso(d.progreso || {}) }
        else { setOperarios([]); setProgreso({}) }
      })
      .catch(() => {})
      .finally(() => setWeekLoading(false))
  }, [week?.fecha])

  const addOperario = () => {
    const id    = Math.random().toString(36).slice(2, 10)
    const token = Math.random().toString(36).slice(2, 18)
    setOperarios(prev => [...prev, {
      id, token, nombre: '', email: '',
      asignaciones: Object.fromEntries(activeSKUs.map(s => [s, 0])),
    }])
  }

  const updateOp = (id, field, val) =>
    setOperarios(prev => prev.map(o => o.id === id ? { ...o, [field]: val } : o))

  const updateOpSKU = (id, sku, val) =>
    setOperarios(prev => prev.map(o =>
      o.id === id ? { ...o, asignaciones: { ...o.asignaciones, [sku]: Number(val) || 0 } } : o
    ))

  const opTieneAvance = (id) => {
    const avances = progreso[id]?.avances || {}
    return Object.values(avances).some(v => Number(v) > 0)
  }

  const removeOp = (id) => {
    if (opTieneAvance(id)) {
      setMsg({ ok: false, text: 'No se puede eliminar: este operario ya tiene avance registrado en esta semana.' })
      setTimeout(() => setMsg(null), 4000)
      return
    }
    setOperarios(prev => prev.filter(o => o.id !== id))
  }

  const createOperario = async () => {
    if (!newOpNombre.trim()) return
    setSavingOp(true)
    try {
      const res = await fetch('/api/operarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: newOpNombre.trim(), email: newOpEmail.trim() }),
      })
      const d = await res.json()
      if (res.ok) {
        setCatalogoOps(prev => [...prev, d].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')))
        setNewOpNombre(''); setNewOpEmail('')
        setOpMsg({ ok: true, text: `Operario "${d.nombre}" registrado.` })
      } else {
        setOpMsg({ ok: false, text: d.error || 'Error al registrar.' })
      }
    } catch (_) {
      setOpMsg({ ok: false, text: 'Error de red. Intenta de nuevo.' })
    } finally {
      setSavingOp(false)
      setTimeout(() => setOpMsg(null), 3500)
    }
  }

  const deactivateOp = async (catId) => {
    try {
      await fetch('/api/operarios', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: catId, activo: false }),
      })
      setCatalogoOps(prev => prev.filter(o => o.id !== catId))
    } catch (_) {}
  }

  const saveAsignacion = async () => {
    if (!week) return

    // Validate: every row must have a name
    const nameless = operarios.filter(op => !op.nombre.trim())
    if (nameless.length > 0) {
      setMsg({ ok: false, text: `Faltan ${nameless.length === 1 ? 'un operario' : `${nameless.length} operarios`} sin nombre. Selecciona o escribe el nombre de cada operario antes de guardar.` })
      return
    }

    // Validate: no duplicate operator names in same week
    const nombres = operarios.map(op => op.nombre.trim().toLowerCase())
    if (nombres.length !== new Set(nombres).size) {
      setMsg({ ok: false, text: 'Hay operarios duplicados en esta semana. Cada operario solo puede aparecer una vez por semana.' })
      return
    }

    setSaving(true); setMsg(null)
    try {
      const r = await fetch('/api/asignaciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ semana: week.fecha, fecha_inicio: week.fecha, metas_sku: week.metas, operarios }),
      })
      if (!r.ok) {
        let errMsg = `Error ${r.status}`
        try { const e = await r.json(); errMsg = e.error || errMsg } catch (_) { errMsg = await r.text().then(t => t.slice(0, 120)).catch(() => errMsg) }
        setMsg({ ok: false, text: errMsg }); return
      }
      const d = await r.json()
      setOperarios(d.semana?.operarios || operarios)
      setAllWeeksLoaded(false)
      setMsg({ ok: true, text: 'Asignación guardada. Los links de operarios ya están disponibles.' })
    } catch (err) {
      setMsg({ ok: false, text: String(err) })
    } finally { setSaving(false) }
  }

  const saveProgreso = async (opId) => {
    const op = operarios.find(o => o.id === opId)
    const p = progreso[opId] || { avances: {}, notas: '' }
    const exceeded = activeSKUs.some(s => (p.avances?.[s] || 0) > (op?.asignaciones?.[s] || 0))
    if (exceeded) {
      setMsg({ ok: false, text: 'El avance no puede superar la meta asignada.' })
      setTimeout(() => setMsg(null), 3000)
      return
    }
    setSaving(true)
    try {
      await fetch('/api/asignaciones', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ semana: week.fecha, operario_id: opId, avances: p.avances, notas: p.notas }),
      })
      setDirtyOps(prev => { const s = new Set(prev); s.delete(opId); return s })
      setMsg({ ok: true, text: 'Avance guardado correctamente.' })
      setTimeout(() => setMsg(null), 2500)
    } catch (_) {
      setMsg({ ok: false, text: 'Error al guardar. Intenta de nuevo.' })
      setTimeout(() => setMsg(null), 3000)
    } finally {
      setSaving(false)
    }
  }

  const updateAvance = (opId, sku, val, meta) => {
    const num = Number(val) || 0
    const clamped = Math.min(Math.max(num, 0), meta)
    setProgreso(prev => ({
      ...prev,
      [opId]: { ...prev[opId], avances: { ...prev[opId]?.avances, [sku]: clamped } },
    }))
    setDirtyOps(prev => new Set(prev).add(opId))
  }

  const updateNotas = (opId, val) => {
    setProgreso(prev => ({ ...prev, [opId]: { ...prev[opId], notas: val } }))
    setDirtyOps(prev => new Set(prev).add(opId))
  }

  const copyLink = (token) => {
    navigator.clipboard.writeText(`${baseUrl}/asignacion/${token}`).then(() => {
      setMsg({ ok: true, text: 'Link copiado al portapapeles.' })
      setTimeout(() => setMsg(null), 2000)
    })
  }

  const mailtoOp = (op) => {
    const link = `${baseUrl}/asignacion/${op.token}`
    const body = [
      `Hola ${op.nombre},`,
      ``,
      `Aquí está tu plan de producción para la semana del ${week?.fecha}:`,
      ...activeSKUs.map(s => `  - ${s}: ${(op.asignaciones[s] || 0).toLocaleString('es-PE')} unidades`),
      ``,
      `Consulta tu avance aquí: ${link}`,
      ``,
      `Saludos,`,
      `Gerencia de Producción — Predicast`,
    ].join('\n')
    window.location.href = `mailto:${op.email}?subject=Tu plan de producción — semana del ${week?.fecha}&body=${encodeURIComponent(body)}`
  }

  const mailtoAll = () => {
    const to = operarios.filter(o => o.email).map(o => o.email).join(';')
    const body = [
      `Equipo,`,
      ``,
      `Plan de producción para la semana del ${week?.fecha}:`,
      ...operarios.map(o =>
        [`${o.nombre}:`, ...activeSKUs.map(s => `  - ${s}: ${(o.asignaciones[s] || 0).toLocaleString('es-PE')} uds.`)].join('\n')
      ),
      ``,
      `Predicast · Módulo Producción`,
    ].join('\n')
    window.location.href = `mailto:${to}?subject=Plan de producción — semana del ${week?.fecha}&body=${encodeURIComponent(body)}`
  }

  // ── Header shared across views ──────────────────────────────────────────────
  const VIEW_DESC = {
    asignar:     'Define cuántas unidades producirá cada operario esta semana. Distribuye la meta del sistema entre tu equipo y guarda la asignación para que quede registrada.',
    seguimiento: 'Registra el avance real de cada operario conforme avanza la semana. Actualiza los valores al consultar con tu equipo y guarda por separado para cada operario.',
    resumen:     'Visualiza el desempeño global de producción con gráficos en tiempo real. Analiza tendencias por semana, comparación entre SKUs y el avance acumulado de cada operario.',
    operarios:   'Administra el catálogo de operarios disponibles. Los operarios registrados aquí aparecen como opciones al asignar metas semanales. Solo disponible para administradores y gerentes de producción.',
  }

  const ViewBtn = ({ id, label }) => (
    <button onClick={() => setView(id)} style={{
      padding: '11px 22px', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 13,
      background: 'transparent',
      color: view === id ? '#166534' : '#64748b',
      borderBottom: `2px solid ${view === id ? '#166534' : 'transparent'}`,
      marginBottom: -2,
      transition: 'all 0.15s',
    }}>{label}</button>
  )

  const WeekSelect = () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>Semana:</span>
      <select value={weekIdx}
        onChange={e => { setWeekIdx(Number(e.target.value)); setMsg(null) }}
        style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13, color: '#1a237e', fontWeight: 600 }}>
        {productionWeeks.map((w, i) => (
          <option key={w.fecha} value={i}>{w.fecha} — {Object.values(w.metas).filter(v => v > 0).length} SKUs con producción</option>
        ))}
      </select>
    </div>
  )

  if (!produccion) return <div style={{ textAlign: 'center', padding: 60, color: '#94a3b8' }}>Cargando datos de producción...</div>
  if (productionWeeks.length === 0) return <div style={{ textAlign: 'center', padding: 60, color: '#94a3b8' }}>No hay semanas con producción programada.</div>

  // ── Computed for Resumen view ────────────────────────────────────────────────
  const resWeeks = [...allWeeksData].sort((a, b) =>
    (b.fecha_inicio || b.semana || '').localeCompare(a.fecha_inicio || a.semana || '')
  )
  const resActiveWeek = resWeeks.find(w => (w.fecha_inicio || w.semana) === resumeSelectedWeek) || resWeeks[0]
  const resWeekOps    = resActiveWeek?.operarios || []
  const resWeekProg   = resActiveWeek?.progreso  || {}
  const resWeekSKUs   = resActiveWeek
    ? Object.entries(resActiveWeek.metas_sku || {}).filter(([, v]) => v > 0).map(([k]) => k)
    : []
  const resAllOpNames = [...new Set(
    resWeeks.flatMap(w => (w.operarios || []).map(o => o.nombre)).filter(Boolean)
  )].sort()
  const resOpRows = resumeSelectedOp
    ? resWeeks.map(w => {
        const op = (w.operarios || []).find(o => o.nombre === resumeSelectedOp)
        if (!op) return null
        const prog = (w.progreso || {})[op.id] || { avances: {}, notas: '' }
        const skus = Object.keys(op.asignaciones || {}).filter(k => (op.asignaciones[k] || 0) > 0)
        const totalMeta = skus.reduce((s, k) => s + (op.asignaciones[k] || 0), 0)
        const totalAv   = skus.reduce((s, k) => s + (prog.avances?.[k] || 0), 0)
        const pct = totalMeta > 0 ? Math.round(totalAv / totalMeta * 100) : 0
        return { semana: w.fecha_inicio || w.semana, op, prog, skus, totalMeta, totalAv, pct }
      }).filter(Boolean)
    : []
  const resOpAllSKUs = [...new Set(resOpRows.flatMap(r => r.skus))].sort()

  return (
    <div>
      {/* Tab bar */}
      <div style={{ borderBottom: '2px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex' }}>
          <ViewBtn id="asignar"     label="① Asignar" />
          <ViewBtn id="seguimiento" label="② Seguimiento" />
          <ViewBtn id="resumen"     label="③ Resumen" />
          {canManageOps && <ViewBtn id="operarios" label="Operarios" />}
        </div>
        {!['resumen', 'operarios'].includes(view) && <div style={{ paddingBottom: 10 }}><WeekSelect /></div>}
      </div>

      {/* Description strip */}
      <div style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', padding: '10px 16px', marginBottom: 22, fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
        {VIEW_DESC[view]}
      </div>

      {msg && (
        <div style={{ background: msg.ok ? '#f0fdf4' : '#fef2f2', border: `1px solid ${msg.ok ? '#86efac' : '#fca5a5'}`, borderRadius: 8, padding: '10px 16px', marginBottom: 16, fontSize: 13, color: msg.ok ? '#166534' : '#991b1b', fontWeight: 500 }}>
          {msg.text}
        </div>
      )}

      {/* ── VISTA ASIGNAR ──────────────────────────────────────────────────── */}
      {view === 'asignar' && (
        <div>
          {/* ── Panel de estado de asignaciones por semana ────────────────── */}
          {(() => {
            if (!allWeeksLoaded) return (
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '14px 18px', marginBottom: 24, fontSize: 13, color: '#64748b', display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 14, height: 14, border: '2px solid #e2e8f0', borderTop: '2px solid #166534', borderRadius: '50%', animation: 'spin 0.7s linear infinite', flexShrink: 0 }} />
                Verificando estado de asignaciones...
              </div>
            )
            const weekStatusList = productionWeeks.map((pw, idx) => {
              const saved = allWeeksData.find(w => (w.fecha_inicio || w.semana) === pw.fecha)
              if (!saved || !saved.operarios?.length) return { idx, pw, status: 'sin_asignar', pct: 0 }
              const skus = Object.keys(pw.metas).filter(s => pw.metas[s] > 0)
              let totalMeta = 0, totalAsg = 0
              skus.forEach(s => {
                const meta = pw.metas[s] || 0
                const asg  = saved.operarios.reduce((sum, op) => sum + (op.asignaciones?.[s] || 0), 0)
                totalMeta += meta; totalAsg += asg
              })
              const pct = totalMeta > 0 ? Math.round(totalAsg / totalMeta * 100) : 0
              const status = pct >= 100 ? 'completo' : pct > 0 ? 'parcial' : 'sin_asignar'
              return { idx, pw, status, pct, totalMeta, totalAsg }
            })
            const counts = { sin_asignar: 0, parcial: 0, completo: 0 }
            weekStatusList.forEach(w => counts[w.status]++)
            const pendientes = weekStatusList.filter(w => w.status !== 'completo')

            return (
              <div style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 12, padding: '18px 20px', marginBottom: 24, boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <div style={{ fontWeight: 700, color: '#1e293b', fontSize: 14 }}>Estado de asignaciones por semana</div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Todas las semanas deben tener 100% de su meta distribuida entre operarios.</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {[
                      { label: 'Sin asignar', val: counts.sin_asignar, color: '#991b1b', bg: '#fef2f2', border: '#fca5a5' },
                      { label: 'Parciales',   val: counts.parcial,     color: '#92400e', bg: '#fffbeb', border: '#fde68a' },
                      { label: 'Completas',   val: counts.completo,    color: '#166534', bg: '#f0fdf4', border: '#86efac' },
                    ].map(s => (
                      <div key={s.label} style={{ background: s.bg, border: `1px solid ${s.border}`, borderRadius: 8, padding: '6px 14px', textAlign: 'center', minWidth: 80 }}>
                        <div style={{ fontSize: 18, fontWeight: 800, color: s.color }}>{s.val}</div>
                        <div style={{ fontSize: 11, fontWeight: 600, color: s.color }}>{s.label}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {pendientes.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '12px 0', color: '#166534', fontWeight: 600, fontSize: 13 }}>
                    Todas las semanas tienen su meta completamente asignada.
                  </div>
                ) : (
                  <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 14 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>
                      Semanas pendientes ({pendientes.length})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {pendientes.map(({ idx, pw, status, pct }) => {
                        const isActive = weekIdx === idx
                        const skusStr = Object.entries(pw.metas).filter(([,v]) => v > 0).map(([s, v]) => `${s}: ${v.toLocaleString('es-PE')} u.`).join(' · ')
                        return (
                          <div key={pw.fecha}
                            onClick={() => setWeekIdx(idx)}
                            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 8, cursor: 'pointer', border: isActive ? '1.5px solid #166534' : '1px solid #e2e8f0', background: isActive ? '#f0fdf4' : '#fafafa', transition: 'all 0.15s' }}
                            onMouseEnter={e => { if (!isActive) { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.borderColor = '#94a3b8' } }}
                            onMouseLeave={e => { if (!isActive) { e.currentTarget.style.background = '#fafafa'; e.currentTarget.style.borderColor = '#e2e8f0' } }}
                          >
                            <div style={{ fontWeight: 700, color: '#1e293b', fontSize: 13, minWidth: 90 }}>{pw.fecha}</div>
                            <div style={{ fontSize: 12, color: '#64748b', flex: 1 }}>{skusStr}</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              {status === 'parcial' && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <div style={{ width: 60, height: 4, background: '#e2e8f0', borderRadius: 2 }}>
                                    <div style={{ height: '100%', width: `${pct}%`, background: '#f59e0b', borderRadius: 2 }} />
                                  </div>
                                  <span style={{ fontSize: 11, fontWeight: 700, color: '#92400e' }}>{pct}%</span>
                                </div>
                              )}
                              <span style={{
                                fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20,
                                background: status === 'parcial' ? '#fffbeb' : '#fef2f2',
                                color: status === 'parcial' ? '#92400e' : '#991b1b',
                                border: `1px solid ${status === 'parcial' ? '#fde68a' : '#fca5a5'}`,
                              }}>
                                {status === 'parcial' ? 'Parcial' : 'Sin asignar'}
                              </span>
                              <span style={{ fontSize: 12, color: isActive ? '#166534' : '#94a3b8', fontWeight: 700 }}>
                                {isActive ? 'Editando ↓' : 'Ir →'}
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )
          })()}

          {/* Metas de la semana */}
          <SectionTitle sub="Producción recomendada por el sistema para esta semana">Metas de la semana</SectionTitle>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 28 }}>
            {activeSKUs.map(s => {
              const metaVal   = week.metas[s] || 0
              const asigTotal = weekLoading ? 0 : operarios.reduce((sum, o) => sum + (o.asignaciones[s] || 0), 0)
              const pct  = metaVal > 0 ? Math.min(100, Math.round(asigTotal / metaVal * 100)) : 0
              const over = asigTotal > metaVal
              return (
                <div key={s} style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 12, padding: '16px 20px', minWidth: 180, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', flex: '1 1 180px', maxWidth: 260 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#166534', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{s}</div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#1e293b', lineHeight: 1.1, marginBottom: 2 }}>{metaVal.toLocaleString('es-PE')}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 10 }}>unidades · meta del sistema</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 5 }}>
                    <span style={{ color: over ? '#dc2626' : '#64748b' }}>Asignado: <strong>{asigTotal.toLocaleString('es-PE')}</strong></span>
                    <span style={{ fontWeight: 700, color: pct === 100 && !over ? '#166534' : over ? '#dc2626' : '#f59e0b' }}>{pct}%</span>
                  </div>
                  <div style={{ height: 5, background: '#e2e8f0', borderRadius: 3 }}>
                    <div style={{ height: '100%', width: `${Math.min(100, pct)}%`, background: over ? '#ef4444' : pct === 100 ? '#22c55e' : '#f59e0b', borderRadius: 3, transition: 'width 0.3s' }} />
                  </div>
                </div>
              )
            })}
          </div>

          {/* Tabla de distribución */}
          <SectionTitle sub="Distribuye las metas entre tus operarios">Distribución por operario</SectionTitle>
          <style>{'@keyframes spin { to { transform: rotate(360deg); } }'}</style>
          {weekLoading ? (
            <div style={{ textAlign: 'center', padding: '32px 0', color: '#64748b', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <div style={{ width: 18, height: 18, border: '2px solid #e2e8f0', borderTop: '2px solid #166534', borderRadius: '50%', animation: 'spin 0.7s linear infinite', flexShrink: 0 }} />
              Cargando asignaciones de la semana...
            </div>
          ) : operarios.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px 0', color: '#94a3b8', fontSize: 13 }}>
              Agrega operarios para distribuir las metas.
            </div>
          ) : (
            <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.06)', marginBottom: 16 }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                      <th style={{ padding: '12px 16px', textAlign: 'left', color: '#374151', fontWeight: 700, minWidth: 200 }}>Operario</th>
                      {activeSKUs.map(s => (
                        <th key={s} style={{ padding: '12px 16px', textAlign: 'right', color: '#166534', fontWeight: 700, minWidth: 120 }}>{s}</th>
                      ))}
                      <th style={{ padding: '12px 16px', textAlign: 'right', color: '#374151', fontWeight: 700, minWidth: 80 }}>Total</th>
                      <th style={{ width: 44 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {operarios.map((op, i) => {
                      const total = activeSKUs.reduce((s, k) => s + (op.asignaciones[k] || 0), 0)
                      const sinNombre = !op.nombre.trim()
                      const esDuplicado = operarios.filter(o => o.nombre.trim() && o.nombre === op.nombre).length > 1
                      const rowError = sinNombre || esDuplicado
                      return (
                        <tr key={op.id} style={{ background: rowError ? '#fef9f0' : i % 2 === 0 ? '#fff' : '#fafafa', borderBottom: `1px solid ${rowError ? '#fde68a' : '#f1f5f9'}`, outline: rowError ? '1.5px solid #fbbf24' : 'none', outlineOffset: -1 }}>
                          <td style={{ padding: '10px 16px', minWidth: 200 }}>
                            {sinNombre && <div style={{ fontSize: 11, color: '#92400e', fontWeight: 600, marginBottom: 5 }}>⚠ Selecciona un operario</div>}
                            {esDuplicado && <div style={{ fontSize: 11, color: '#991b1b', fontWeight: 600, marginBottom: 5 }}>✕ Operario duplicado</div>}
                            {catalogoLoaded && catalogoOps.length > 0 ? (
                              <>
                                <select
                                  value={catalogoOps.find(c => c.nombre === op.nombre)?.id || ''}
                                  onChange={e => {
                                    const found = catalogoOps.find(c => c.id === e.target.value)
                                    if (found) {
                                      const yaAsignado = operarios.some(o => o.id !== op.id && o.nombre === found.nombre)
                                      if (yaAsignado) {
                                        setMsg({ ok: false, text: `"${found.nombre}" ya está en la lista de esta semana. No puedes asignar al mismo operario dos veces.` })
                                        setTimeout(() => setMsg(null), 4000)
                                        return
                                      }
                                    }
                                    updateOp(op.id, 'nombre', found ? found.nombre : '')
                                    updateOp(op.id, 'email',  found ? found.email  : '')
                                  }}
                                  style={{ width: '100%', padding: '7px 10px', border: '1.5px solid #e2e8f0', borderRadius: 7, fontSize: 13, fontWeight: 600, color: op.nombre ? '#1e3a5f' : '#94a3b8', background: '#fff', cursor: 'pointer', boxSizing: 'border-box' }}
                                >
                                  <option value="">— Seleccionar operario —</option>
                                  {catalogoOps.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                                </select>
                                {op.email && <div style={{ fontSize: 11, color: '#64748b', marginTop: 4, padding: '0 2px' }}>{op.email}</div>}
                              </>
                            ) : (
                              <>
                                <input value={op.nombre} placeholder="Nombre del operario"
                                  onChange={e => updateOp(op.id, 'nombre', e.target.value)}
                                  style={{ width: '100%', padding: '5px 10px', border: '1px solid #e2e8f0', borderRadius: 7, fontSize: 13, fontWeight: 700, color: '#1e3a5f', boxSizing: 'border-box', background: '#fff' }} />
                                <input value={op.email} placeholder="email@empresa.com"
                                  onChange={e => updateOp(op.id, 'email', e.target.value)}
                                  style={{ width: '100%', padding: '4px 10px', border: '1px solid #e2e8f0', borderRadius: 7, fontSize: 11, color: '#64748b', marginTop: 5, boxSizing: 'border-box', background: '#fff' }} />
                              </>
                            )}
                          </td>
                          {activeSKUs.map(s => {
                            const meta = week.metas[s] || 0
                            const total_asig = operarios.reduce((sum, o) => sum + (o.asignaciones[s] || 0), 0)
                            const over = total_asig > meta
                            return (
                              <td key={s} style={{ padding: '10px 16px', textAlign: 'right', verticalAlign: 'middle' }}>
                                <input type="number" min={0} value={op.asignaciones[s] || 0}
                                  onChange={e => updateOpSKU(op.id, s, e.target.value)}
                                  style={{ width: 100, padding: '6px 10px', border: `1.5px solid ${over ? '#fca5a5' : '#e2e8f0'}`, borderRadius: 7, fontSize: 13, textAlign: 'right', background: over ? '#fef2f2' : '#fff', fontWeight: 600, color: '#1e293b' }} />
                              </td>
                            )
                          })}
                          <td style={{ padding: '10px 16px', textAlign: 'right', fontWeight: 800, color: '#1a237e', fontSize: 14 }}>{total.toLocaleString('es-PE')}</td>
                          <td style={{ padding: '10px 8px', textAlign: 'center' }}>
                            {(() => {
                              const bloqueado = opTieneAvance(op.id)
                              return (
                                <button
                                  onClick={() => removeOp(op.id)}
                                  title={bloqueado ? 'No se puede eliminar: el operario ya tiene avance registrado' : 'Quitar operario'}
                                  style={{
                                    background: bloqueado ? '#f1f5f9' : '#fef2f2',
                                    border: `1px solid ${bloqueado ? '#e2e8f0' : '#fca5a5'}`,
                                    borderRadius: 6,
                                    cursor: bloqueado ? 'not-allowed' : 'pointer',
                                    color: bloqueado ? '#cbd5e1' : '#ef4444',
                                    fontSize: 14, fontWeight: 700, width: 28, height: 28,
                                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                  }}
                                >×</button>
                              )
                            })()}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: '#f0fdf4' }}>
                      <td style={{ padding: '12px 16px', color: '#166534', fontWeight: 700, borderTop: '2px solid #86efac' }}>Total asignado</td>
                      {activeSKUs.map(s => {
                        const total = operarios.reduce((sum, o) => sum + (o.asignaciones[s] || 0), 0)
                        const meta  = week.metas[s] || 0
                        const diff  = total - meta
                        return (
                          <td key={s} style={{ padding: '12px 16px', textAlign: 'right', borderTop: '2px solid #86efac' }}>
                            <div style={{ fontSize: 15, fontWeight: 800, color: diff === 0 ? '#166534' : diff > 0 ? '#991b1b' : '#92400e' }}>{total.toLocaleString('es-PE')}</div>
                            <div style={{ fontSize: 10, fontWeight: 500, color: '#94a3b8', marginTop: 1 }}>meta: {meta.toLocaleString('es-PE')}</div>
                            {diff !== 0 && <div style={{ fontSize: 10, fontWeight: 700, color: diff > 0 ? '#991b1b' : '#92400e' }}>{diff > 0 ? `+${diff}` : diff}</div>}
                          </td>
                        )
                      })}
                      <td style={{ borderTop: '2px solid #86efac' }} /><td style={{ borderTop: '2px solid #86efac' }} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', paddingTop: 4 }}>
            <button onClick={addOperario}
              style={{ background: 'white', color: '#166534', border: '1.5px solid #86efac', borderRadius: 8, padding: '9px 20px', cursor: 'pointer', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 16, lineHeight: 1 }}>+</span> Agregar operario
            </button>
            <button onClick={saveAsignacion} disabled={saving || operarios.length === 0}
              style={{ background: operarios.length === 0 ? '#e2e8f0' : '#166534', color: operarios.length === 0 ? '#94a3b8' : '#fff', border: 'none', borderRadius: 8, padding: '9px 28px', cursor: operarios.length === 0 ? 'not-allowed' : 'pointer', fontWeight: 700, fontSize: 13, boxShadow: operarios.length > 0 ? '0 2px 6px rgba(22,101,52,0.25)' : 'none' }}>
              {saving ? 'Guardando...' : 'Guardar asignación'}
            </button>
          </div>
        </div>
      )}

      {/* ── VISTA SEGUIMIENTO ─────────────────────────────────────────────────── */}
      {view === 'seguimiento' && (
        <div>
          {weekLoading ? (
            <div style={{ textAlign: 'center', padding: '48px 0', color: '#64748b', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <div style={{ width: 18, height: 18, border: '2px solid #e2e8f0', borderTop: '2px solid #166534', borderRadius: '50%', animation: 'spin 0.7s linear infinite', flexShrink: 0 }} />
              Cargando asignaciones de la semana...
            </div>
          ) : operarios.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8', fontSize: 14 }}>
              Primero guarda una asignación en la vista <strong>① Asignar</strong>.
            </div>
          ) : selOpId === null ? (

            /* ── GRID DE CARDS ────────────────────────────────────────────── */
            <div>
              {/* Resumen rápido del equipo */}
              {(() => {
                const stats = operarios.reduce((acc, op) => {
                  const p = progreso[op.id] || {}
                  const tm = activeSKUs.reduce((s, k) => s + (op.asignaciones[k] || 0), 0)
                  const ta = activeSKUs.reduce((s, k) => s + (p.avances?.[k] || 0), 0)
                  const pct = tm > 0 ? Math.round(ta / tm * 100) : 0
                  if (pct >= 100) acc.completado++
                  else if (pct > 0) acc.progreso++
                  else acc.sinIniciar++
                  return acc
                }, { completado: 0, progreso: 0, sinIniciar: 0 })
                return (
                  <div style={{ display: 'flex', gap: 12, marginBottom: 22, flexWrap: 'wrap' }}>
                    {[
                      { label: 'Completado',  val: stats.completado, color: '#166534', bg: '#f0fdf4', border: '#86efac' },
                      { label: 'En progreso', val: stats.progreso,   color: '#1d4ed8', bg: '#eff6ff', border: '#bfdbfe' },
                      { label: 'Sin iniciar', val: stats.sinIniciar, color: '#64748b', bg: '#f8fafc', border: '#e2e8f0' },
                    ].map(s => (
                      <div key={s.label} style={{ background: s.bg, border: `1px solid ${s.border}`, borderRadius: 10, padding: '10px 18px', flex: '1 1 100px', textAlign: 'center' }}>
                        <div style={{ fontSize: 22, fontWeight: 800, color: s.color }}>{s.val}</div>
                        <div style={{ fontSize: 11, color: s.color, fontWeight: 600, marginTop: 2 }}>{s.label}</div>
                      </div>
                    ))}
                  </div>
                )
              })()}

              {/* Cards de operarios */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: 14 }}>
                {operarios.map(op => {
                  const p = progreso[op.id] || { avances: {}, notas: '' }
                  const totalMeta = activeSKUs.reduce((s, k) => s + (op.asignaciones[k] || 0), 0)
                  const totalAv   = activeSKUs.reduce((s, k) => s + (p.avances?.[k] || 0), 0)
                  const totalPct  = totalMeta > 0 ? Math.round(totalAv / totalMeta * 100) : 0
                  return (
                    <div key={op.id} onClick={() => setSelOpId(op.id)}
                      style={{ cursor: 'pointer', background: 'white', borderRadius: 14, border: '1.5px solid #e2e8f0', padding: '20px 22px', boxShadow: '0 1px 4px rgba(0,0,0,0.06)', transition: 'box-shadow 0.15s, border-color 0.15s' }}
                      onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.1)'; e.currentTarget.style.borderColor = '#94a3b8' }}
                      onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 1px 4px rgba(0,0,0,0.06)'; e.currentTarget.style.borderColor = '#e2e8f0' }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontWeight: 800, color: '#1e293b', fontSize: 16 }}>{op.nombre || '—'}</span>
                            {dirtyOps.has(op.id) && (
                              <span title="Cambios sin guardar" style={{ width: 8, height: 8, borderRadius: '50%', background: '#f59e0b', display: 'inline-block', flexShrink: 0 }} />
                            )}
                          </div>
                          {op.email && <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>{op.email}</div>}
                        </div>
                        <span style={{ background: STATUS_BG(totalPct), color: STATUS_COLOR(totalPct), padding: '3px 10px', borderRadius: 20, fontWeight: 700, fontSize: 11, flexShrink: 0, marginLeft: 8 }}>
                          {STATUS_LABEL(totalPct)}
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span style={{ fontSize: 12, color: '#64748b' }}>{totalAv.toLocaleString('es-PE')} / {totalMeta.toLocaleString('es-PE')} u.</span>
                        <span style={{ fontSize: 20, fontWeight: 800, color: STATUS_COLOR(totalPct) }}>{totalPct}%</span>
                      </div>
                      <div style={{ height: 6, background: '#e2e8f0', borderRadius: 3, overflow: 'hidden', marginBottom: 14 }}>
                        <div style={{ height: '100%', width: `${Math.min(100, totalPct)}%`, background: STATUS_COLOR(totalPct), borderRadius: 3, transition: 'width 0.4s' }} />
                      </div>

                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
                        {activeSKUs.map(s => {
                          const meta = op.asignaciones[s] || 0
                          const av   = p.avances?.[s] || 0
                          const pct  = meta > 0 ? Math.min(100, Math.round(av / meta * 100)) : 0
                          return (
                            <div key={s} style={{ background: STATUS_BG(pct), border: `1px solid ${STATUS_COLOR(pct)}50`, borderRadius: 7, padding: '4px 9px', fontSize: 11 }}>
                              <span style={{ fontWeight: 700, color: STATUS_COLOR(pct) }}>{s}</span>
                              <span style={{ color: '#64748b', marginLeft: 5 }}>{av}/{meta}</span>
                            </div>
                          )
                        })}
                      </div>

                      <div style={{ fontSize: 12, color: '#166534', fontWeight: 700, textAlign: 'right' }}>
                        Ver y editar →
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

          ) : (

            /* ── VISTA DETALLE OPERARIO ───────────────────────────────────── */
            (() => {
              const op = operarios.find(o => o.id === selOpId)
              if (!op) { setSelOpId(null); return null }
              const p = progreso[op.id] || { avances: {}, notas: '' }
              const totalMeta = activeSKUs.reduce((s, k) => s + (op.asignaciones[k] || 0), 0)
              const totalAv   = activeSKUs.reduce((s, k) => s + (p.avances?.[k] || 0), 0)
              const totalPct  = totalMeta > 0 ? Math.round(totalAv / totalMeta * 100) : 0
              return (
                <div>
                  {/* Back + header */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
                    <button onClick={() => setSelOpId(null)}
                      style={{ background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '7px 14px', cursor: 'pointer', fontSize: 13, color: '#475569', fontWeight: 600 }}>
                      ← Operarios
                    </button>
                    <div>
                      <div style={{ fontWeight: 800, color: '#1e293b', fontSize: 17 }}>{op.nombre || '—'}</div>
                      {op.email && <div style={{ fontSize: 12, color: '#64748b' }}>{op.email}</div>}
                    </div>
                    <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span style={{ background: STATUS_BG(totalPct), color: STATUS_COLOR(totalPct), padding: '5px 14px', borderRadius: 20, fontWeight: 700, fontSize: 13 }}>
                        {STATUS_LABEL(totalPct)} · {totalPct}%
                      </span>
                      <button onClick={() => saveProgreso(op.id)} disabled={saving}
                        style={{ background: saving ? '#94a3b8' : '#166534', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 22px', cursor: saving ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 700, boxShadow: saving ? 'none' : '0 2px 6px rgba(22,101,52,0.25)', transition: 'all 0.15s', display: 'flex', alignItems: 'center', gap: 7 }}>
                        {saving && <div style={{ width: 14, height: 14, border: '2px solid rgba(255,255,255,0.4)', borderTop: '2px solid white', borderRadius: '50%', animation: 'spin 0.7s linear infinite', flexShrink: 0 }} />}
                        {saving ? 'Guardando...' : 'Guardar avance'}
                      </button>
                    </div>
                  </div>

                  {/* Unsaved changes banner */}
                  {dirtyOps.has(op.id) && (
                    <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '10px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                      <span style={{ fontSize: 16 }}>⚠</span>
                      <span style={{ color: '#92400e', fontWeight: 600 }}>Tienes cambios sin guardar.</span>
                      <span style={{ color: '#92400e' }}>Pulsa <strong>Guardar avance</strong> para conservarlos, o se perderán si sales de esta vista.</span>
                    </div>
                  )}

                  {/* Progress card */}
                  <div style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 12, padding: '18px 22px', marginBottom: 18, boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#374151' }}>Progreso total de la semana</span>
                      <span style={{ fontSize: 24, fontWeight: 800, color: STATUS_COLOR(totalPct) }}>{totalPct}%</span>
                    </div>
                    <div style={{ height: 10, background: '#e2e8f0', borderRadius: 5, overflow: 'hidden', marginBottom: 8 }}>
                      <div style={{ height: '100%', width: `${Math.min(100, totalPct)}%`, background: STATUS_COLOR(totalPct), borderRadius: 5, transition: 'width 0.4s' }} />
                    </div>
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>
                      {totalAv.toLocaleString('es-PE')} de {totalMeta.toLocaleString('es-PE')} unidades completadas
                    </div>
                  </div>

                  {/* SKU detail table */}
                  <div style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.06)', marginBottom: 18 }}>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead>
                          <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                            {['Producto', 'Meta asignada', 'Avance actual', 'Completado', 'Estado'].map(h => (
                              <th key={h} style={{ padding: '12px 18px', textAlign: h === 'Producto' ? 'left' : 'right', color: '#374151', fontWeight: 700, fontSize: 12 }}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {activeSKUs.map((s, i) => {
                            const meta = op.asignaciones[s] || 0
                            const av   = p.avances?.[s] || 0
                            const pct  = meta > 0 ? Math.min(100, Math.round(av / meta * 100)) : 0
                            return (
                              <tr key={s} style={{ background: i % 2 === 0 ? '#fff' : '#fafafa', borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '14px 18px', fontWeight: 700, color: '#0e7490', fontSize: 14 }}>{s}</td>
                                <td style={{ padding: '14px 18px', textAlign: 'right', fontWeight: 600, color: '#374151' }}>{meta.toLocaleString('es-PE')}</td>
                                <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                                  <input type="number" min={0} max={meta} value={av}
                                    onChange={e => updateAvance(op.id, s, e.target.value, meta)}
                                    style={{ width: 110, padding: '7px 12px', border: '1.5px solid #e2e8f0', borderRadius: 8, textAlign: 'right', fontSize: 14, fontWeight: 700, color: '#1e293b' }} />
                                </td>
                                <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
                                    <div style={{ width: 72, height: 5, background: '#e2e8f0', borderRadius: 3 }}>
                                      <div style={{ height: '100%', width: `${pct}%`, background: STATUS_COLOR(pct), borderRadius: 3 }} />
                                    </div>
                                    <span style={{ fontWeight: 800, color: STATUS_COLOR(pct), minWidth: 38, textAlign: 'right' }}>{pct}%</span>
                                  </div>
                                </td>
                                <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                                  <span style={{ background: STATUS_BG(pct), color: STATUS_COLOR(pct), padding: '4px 12px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>
                                    {STATUS_LABEL(pct)}
                                  </span>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Notes */}
                  <div style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 12, padding: '18px 22px', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 10 }}>Notas e incidencias</div>
                    <textarea value={p.notas || ''} onChange={e => updateNotas(op.id, e.target.value)}
                      placeholder="Registra observaciones, problemas encontrados o cualquier incidencia relevante del operario..."
                      style={{ width: '100%', borderRadius: 8, border: '1.5px solid #e2e8f0', padding: '10px 14px', fontSize: 13, color: '#475569', resize: 'vertical', minHeight: 90, boxSizing: 'border-box', lineHeight: 1.6 }} />
                  </div>
                </div>
              )
            })()
          )}
        </div>
      )}

      {/* ── VISTA RESUMEN ─────────────────────────────────────────────────────── */}
      {view === 'resumen' && (() => {
        // ── Aggregate from all weeks ──────────────────────────────────────────
        const sortedWeeks = [...allWeeksData].sort((a, b) =>
          (a.fecha_inicio || a.semana || '').localeCompare(b.fecha_inicio || b.semana || '')
        )

        const opMap = new Map()
        sortedWeeks.forEach(w => {
          const skus = Object.entries(w.metas_sku || {}).filter(([, v]) => v > 0).map(([k]) => k)
          ;(w.operarios || []).forEach(op => {
            const prog = (w.progreso || {})[op.id] || { avances: {} }
            const meta = skus.reduce((s, k) => s + (op.asignaciones?.[k] || 0), 0)
            const av   = skus.reduce((s, k) => s + (prog.avances?.[k] || 0), 0)
            if (!opMap.has(op.nombre)) {
              opMap.set(op.nombre, { nombre: op.nombre, email: op.email, token: op.token, id: op.id, totalMeta: 0, totalAv: 0, weeks: 0 })
            }
            const e = opMap.get(op.nombre)
            e.totalMeta += meta
            e.totalAv   += av
            e.weeks     += 1
            if (op.email) e.email = op.email
            if (op.token) e.token = op.token
            if (op.id)    e.id    = op.id
          })
        })
        const opSummary = [...opMap.values()].sort((a, b) => {
          const pa = a.totalMeta > 0 ? a.totalAv / a.totalMeta : 0
          const pb = b.totalMeta > 0 ? b.totalAv / b.totalMeta : 0
          return pb - pa
        })

        const grandMeta = opSummary.reduce((s, o) => s + o.totalMeta, 0)
        const grandAv   = opSummary.reduce((s, o) => s + o.totalAv, 0)
        const grandPct  = grandMeta > 0 ? Math.round(grandAv / grandMeta * 100) : 0

        const skuMap = new Map()
        sortedWeeks.forEach(w => {
          const skus = Object.entries(w.metas_sku || {}).filter(([, v]) => v > 0).map(([k]) => k)
          ;(w.operarios || []).forEach(op => {
            const prog = (w.progreso || {})[op.id] || { avances: {} }
            skus.forEach(s => {
              if (!skuMap.has(s)) skuMap.set(s, { sku: s, meta: 0, av: 0 })
              const e = skuMap.get(s)
              e.meta += op.asignaciones?.[s] || 0
              e.av   += prog.avances?.[s] || 0
            })
          })
        })
        const skuData = [...skuMap.values()].sort((a, b) => b.meta - a.meta)

        const weekChartData = sortedWeeks.map(w => {
          const ops  = w.operarios || []
          const prog = w.progreso  || {}
          const skus = Object.entries(w.metas_sku || {}).filter(([, v]) => v > 0).map(([k]) => k)
          const meta = ops.reduce((s, op) => s + skus.reduce((t, k) => t + (op.asignaciones?.[k] || 0), 0), 0)
          const av   = ops.reduce((s, op) => {
            const p = prog[op.id] || { avances: {} }
            return s + skus.reduce((t, k) => t + (p.avances?.[k] || 0), 0)
          }, 0)
          const pct = meta > 0 ? Math.round(av / meta * 100) : 0
          return { semana: (w.fecha_inicio || w.semana || '').slice(5), meta, av, pct }
        })

        const donutData = [
          { name: 'Producido', value: grandAv },
          { name: 'Pendiente', value: Math.max(0, grandMeta - grandAv) },
        ]
        const DONUT_COLORS = [STATUS_COLOR(grandPct), '#e2e8f0']

        const mailtoOpReport = (op) => {
          const lines = sortedWeeks.map(w => {
            const o = (w.operarios || []).find(x => x.nombre === op.nombre)
            if (!o) return null
            const prog = (w.progreso || {})[o.id] || { avances: {} }
            const skus = Object.entries(w.metas_sku || {}).filter(([, v]) => v > 0).map(([k]) => k)
            const meta = skus.reduce((s, k) => s + (o.asignaciones?.[k] || 0), 0)
            const av   = skus.reduce((s, k) => s + (prog.avances?.[k] || 0), 0)
            const pct  = meta > 0 ? Math.round(av / meta * 100) : 0
            return `  - Semana ${w.fecha_inicio || w.semana}: ${av.toLocaleString('es-PE')} / ${meta.toLocaleString('es-PE')} uds. (${pct}%)`
          }).filter(Boolean)
          const opPct = op.totalMeta > 0 ? Math.round(op.totalAv / op.totalMeta * 100) : 0
          const body = [
            `Hola ${op.nombre},`,
            ``,
            `A continuación tu resumen de producción acumulado:`,
            ``,
            ...lines,
            ``,
            `Total producido: ${op.totalAv.toLocaleString('es-PE')} de ${op.totalMeta.toLocaleString('es-PE')} unidades (${opPct}%)`,
            `Estado general: ${STATUS_LABEL(opPct)}`,
            ``,
            `Saludos,`,
            `Gerencia de Producción — Predicast`,
          ].join('\n')
          window.location.href = `mailto:${op.email}?subject=Tu reporte de producción — Predicast&body=${encodeURIComponent(body)}`
        }

        return (
          <div>
            <style>{`@media print { .no-print { display: none !important; } }`}</style>

            {/* Loading */}
            {!allWeeksLoaded && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '48px 0', justifyContent: 'center', color: '#94a3b8', fontSize: 14 }}>
                <div style={{ width: 18, height: 18, border: '2px solid #e2e8f0', borderTop: '2px solid #166534', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
                Cargando historial de producción...
              </div>
            )}

            {allWeeksLoaded && sortedWeeks.length === 0 && (
              <div style={{ textAlign: 'center', padding: '64px 0', color: '#94a3b8', fontSize: 14 }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>📊</div>
                No hay semanas registradas aún. Comienza asignando operarios en la vista <strong>Asignar</strong>.
              </div>
            )}

            {allWeeksLoaded && sortedWeeks.length > 0 && (
              <div>
                {/* Header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22, flexWrap: 'wrap', gap: 12 }} className="no-print">
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: '#1e293b' }}>Resumen General de Producción</div>
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                      {sortedWeeks.length} semana{sortedWeeks.length !== 1 ? 's' : ''} registrada{sortedWeeks.length !== 1 ? 's' : ''} · {opSummary.length} operario{opSummary.length !== 1 ? 's' : ''}
                    </div>
                  </div>
                  <button onClick={() => window.print()}
                    style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0', borderRadius: 8, padding: '7px 16px', cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>
                    🖨️ Imprimir
                  </button>
                </div>

                {/* KPI strip */}
                <div style={{ display: 'flex', gap: 12, marginBottom: 22, flexWrap: 'wrap' }}>
                  {[
                    { label: 'Semanas registradas', value: sortedWeeks.length,                       sub: 'períodos con asignación',  color: '#1a237e' },
                    { label: 'Unidades asignadas',  value: grandMeta.toLocaleString('es-PE'),        sub: 'meta acumulada total',     color: '#1a237e' },
                    { label: 'Unidades producidas', value: grandAv.toLocaleString('es-PE'),          sub: 'avance acumulado total',   color: STATUS_COLOR(grandPct) },
                    { label: 'Completado general',  value: `${grandPct}%`,                           sub: STATUS_LABEL(grandPct),     color: STATUS_COLOR(grandPct) },
                  ].map(({ label, value, sub, color }) => (
                    <div key={label} style={{ background: '#fff', borderRadius: 12, border: '1px solid #e2e8f0', padding: '16px 20px', flex: '1 1 160px', minWidth: 140, boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>{label}</div>
                      <div style={{ fontSize: 26, fontWeight: 800, color, lineHeight: 1 }}>{value}</div>
                      <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 5 }}>{sub}</div>
                    </div>
                  ))}
                </div>

                {/* Charts row */}
                <div style={{ display: 'flex', gap: 16, marginBottom: 22, flexWrap: 'wrap' }}>
                  {/* Donut: overall */}
                  <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0', padding: '20px 24px', flex: '0 0 210px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#374151', marginBottom: 14, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Completado global</div>
                    <div style={{ position: 'relative', height: 140 }}>
                      <ResponsiveContainer width="100%" height={140}>
                        <PieChart>
                          <Pie data={donutData} cx="50%" cy="50%" innerRadius={44} outerRadius={64} startAngle={90} endAngle={-270} dataKey="value" strokeWidth={0}>
                            {donutData.map((_, i) => <Cell key={i} fill={DONUT_COLORS[i]} />)}
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                      <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center', pointerEvents: 'none' }}>
                        <div style={{ fontSize: 22, fontWeight: 900, color: STATUS_COLOR(grandPct), lineHeight: 1 }}>{grandPct}%</div>
                        <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 3 }}>del total</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 14, marginTop: 6 }}>
                      {[['Producido', DONUT_COLORS[0]], ['Pendiente', '#e2e8f0']].map(([lbl, clr]) => (
                        <div key={lbl} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11 }}>
                          <div style={{ width: 10, height: 10, borderRadius: 2, background: clr }} />
                          <span style={{ color: '#64748b' }}>{lbl}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Bar: weekly % */}
                  <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0', padding: '20px 24px', flex: '1 1 260px', minWidth: 220, boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#374151', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>% Completado por semana</div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 14 }}>Evolución del avance semana a semana</div>
                    <ResponsiveContainer width="100%" height={140}>
                      <BarChart data={weekChartData} margin={{ top: 4, right: 4, bottom: 0, left: -18 }} barSize={22}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis dataKey="semana" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}%`} />
                        <Tooltip formatter={(v) => [`${v}%`, 'Completado']} contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e2e8f0' }} />
                        <Bar dataKey="pct" radius={[4, 4, 0, 0]}>
                          {weekChartData.map((entry, i) => <Cell key={i} fill={STATUS_COLOR(entry.pct)} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Bar: SKU meta vs av */}
                  <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0', padding: '20px 24px', flex: '1 1 260px', minWidth: 220, boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#374151', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Producción por SKU</div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 14 }}>Meta acumulada vs. unidades producidas</div>
                    <ResponsiveContainer width="100%" height={140}>
                      <BarChart data={skuData} margin={{ top: 4, right: 4, bottom: 0, left: -8 }} barSize={14}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis dataKey="sku" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={v => v >= 1000 ? `${Math.round(v / 1000)}k` : v} />
                        <Tooltip formatter={(v, n) => [v.toLocaleString('es-PE'), n === 'meta' ? 'Meta' : 'Producido']} contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e2e8f0' }} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="meta" name="Meta"      fill="#c7d2fe" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="av"   name="Producido" fill="#1a237e" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Operator performance table */}
                <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
                  <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>Desempeño por operario</div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>Producción acumulada a través de todas las semanas registradas</div>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                      <thead>
                        <tr style={{ background: '#f8fafc' }}>
                          {['Operario', 'Semanas', 'Meta total', 'Producido', 'Progreso', 'Estado', 'Reporte'].map((h, i) => (
                            <th key={h} style={{ padding: '11px 18px', textAlign: i < 2 ? 'left' : 'right', color: '#374151', fontWeight: 700, fontSize: 12, borderBottom: '2px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {opSummary.map((op, i) => {
                          const pct = op.totalMeta > 0 ? Math.round(op.totalAv / op.totalMeta * 100) : 0
                          return (
                            <tr key={op.nombre} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 === 0 ? '#fff' : '#fafafa' }}>
                              <td style={{ padding: '14px 18px' }}>
                                <div style={{ fontWeight: 700, color: '#1e293b', fontSize: 14 }}>{op.nombre}</div>
                                {op.email && <div style={{ fontSize: 11, color: '#94a3b8' }}>{op.email}</div>}
                              </td>
                              <td style={{ padding: '14px 18px', color: '#64748b', fontWeight: 600 }}>{op.weeks}</td>
                              <td style={{ padding: '14px 18px', textAlign: 'right', fontWeight: 600, color: '#374151' }}>{op.totalMeta.toLocaleString('es-PE')}</td>
                              <td style={{ padding: '14px 18px', textAlign: 'right', fontWeight: 700, color: STATUS_COLOR(pct) }}>{op.totalAv.toLocaleString('es-PE')}</td>
                              <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
                                  <div style={{ width: 80, height: 6, background: '#e2e8f0', borderRadius: 3, flexShrink: 0 }}>
                                    <div style={{ height: '100%', width: `${Math.min(100, pct)}%`, background: STATUS_COLOR(pct), borderRadius: 3 }} />
                                  </div>
                                  <span style={{ fontWeight: 800, color: STATUS_COLOR(pct), minWidth: 38, textAlign: 'right' }}>{pct}%</span>
                                </div>
                              </td>
                              <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                                <span style={{ background: STATUS_BG(pct), color: STATUS_COLOR(pct), padding: '4px 12px', borderRadius: 20, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}>
                                  {STATUS_LABEL(pct)}
                                </span>
                              </td>
                              <td style={{ padding: '14px 18px', textAlign: 'right' }} className="no-print">
                                {op.email
                                  ? <button onClick={() => mailtoOpReport(op)}
                                      style={{ background: '#f0fdfe', color: '#0e7490', border: '1px solid #a5f3fc', borderRadius: 7, padding: '5px 14px', cursor: 'pointer', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>
                                      📧 Enviar reporte
                                    </button>
                                  : <span style={{ fontSize: 12, color: '#cbd5e1' }}>Sin email</span>
                                }
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )
      })()}

      {/* ── VISTA OPERARIOS ───────────────────────────────────────────────────── */}
      {view === 'operarios' && canManageOps && (
        <div>
          {/* Create form */}
          <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e2e8f0', padding: '20px 22px', marginBottom: 22, boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
            <div style={{ fontWeight: 700, color: '#1e293b', fontSize: 14, marginBottom: 4 }}>Registrar nuevo operario</div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 16 }}>
              Los operarios registrados aparecen en el menú al asignar metas. El correo es único por operario y se usa para enviar reportes.
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div style={{ flex: '1 1 180px' }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 5 }}>Nombre completo *</label>
                <input
                  value={newOpNombre}
                  onChange={e => setNewOpNombre(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && createOperario()}
                  placeholder="Ej: Juan Pérez"
                  style={{ width: '100%', padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, boxSizing: 'border-box', outline: 'none' }}
                />
              </div>
              <div style={{ flex: '1 1 200px' }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 5 }}>Correo electrónico *</label>
                <input
                  value={newOpEmail}
                  onChange={e => setNewOpEmail(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && createOperario()}
                  placeholder="juan@empresa.com"
                  type="email"
                  style={{ width: '100%', padding: '8px 12px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: 13, boxSizing: 'border-box', outline: 'none' }}
                />
              </div>
              <button
                onClick={createOperario}
                disabled={!newOpNombre.trim() || !newOpEmail.trim() || savingOp}
                style={{
                  background: newOpNombre.trim() && newOpEmail.trim() && !savingOp ? '#166534' : '#e2e8f0',
                  color: newOpNombre.trim() && newOpEmail.trim() && !savingOp ? '#fff' : '#94a3b8',
                  border: 'none', borderRadius: 8, padding: '9px 22px', cursor: newOpNombre.trim() && newOpEmail.trim() && !savingOp ? 'pointer' : 'not-allowed',
                  fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0,
                  boxShadow: newOpNombre.trim() && newOpEmail.trim() && !savingOp ? '0 2px 6px rgba(22,101,52,0.2)' : 'none',
                }}
              >
                {savingOp && <div style={{ width: 13, height: 13, border: '2px solid rgba(255,255,255,0.3)', borderTop: '2px solid #fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />}
                {savingOp ? 'Guardando...' : '+ Registrar'}
              </button>
            </div>
            {opMsg && (
              <div style={{ marginTop: 12, fontSize: 12, fontWeight: 600, color: opMsg.ok ? '#166534' : '#991b1b', background: opMsg.ok ? '#f0fdf4' : '#fef2f2', border: `1px solid ${opMsg.ok ? '#86efac' : '#fca5a5'}`, borderRadius: 7, padding: '8px 14px' }}>
                {opMsg.text}
              </div>
            )}
          </div>

          {/* Operator list */}
          {!catalogoLoaded ? (
            <div style={{ textAlign: 'center', padding: '32px 0', color: '#94a3b8', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <div style={{ width: 16, height: 16, border: '2px solid #e2e8f0', borderTop: '2px solid #166534', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
              Cargando catálogo...
            </div>
          ) : catalogoOps.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8', fontSize: 13 }}>
              <div style={{ fontSize: 36, marginBottom: 10 }}>👷</div>
              No hay operarios registrados aún. Agrega el primero usando el formulario de arriba.
            </div>
          ) : (
            <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
              <div style={{ padding: '14px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontWeight: 700, color: '#1e293b', fontSize: 13 }}>Operarios activos</div>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>{catalogoOps.length} registrado{catalogoOps.length !== 1 ? 's' : ''}</div>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: '#f8fafc' }}>
                    <th style={{ padding: '11px 18px', textAlign: 'left', color: '#374151', fontWeight: 700, fontSize: 12, borderBottom: '2px solid #e2e8f0' }}>#</th>
                    <th style={{ padding: '11px 18px', textAlign: 'left', color: '#374151', fontWeight: 700, fontSize: 12, borderBottom: '2px solid #e2e8f0' }}>Nombre</th>
                    <th style={{ padding: '11px 18px', textAlign: 'left', color: '#374151', fontWeight: 700, fontSize: 12, borderBottom: '2px solid #e2e8f0' }}>Correo electrónico</th>
                    <th style={{ padding: '11px 18px', textAlign: 'left', color: '#374151', fontWeight: 700, fontSize: 12, borderBottom: '2px solid #e2e8f0' }}>Registrado</th>
                    <th style={{ padding: '11px 18px', textAlign: 'center', color: '#374151', fontWeight: 700, fontSize: 12, borderBottom: '2px solid #e2e8f0' }}>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {catalogoOps.map((op, i) => (
                    <tr key={op.id} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 === 0 ? '#fff' : '#fafafa' }}>
                      <td style={{ padding: '13px 18px', color: '#94a3b8', fontWeight: 600, fontSize: 12 }}>{i + 1}</td>
                      <td style={{ padding: '13px 18px', fontWeight: 700, color: '#1e293b', fontSize: 14 }}>{op.nombre}</td>
                      <td style={{ padding: '13px 18px', color: '#64748b' }}>{op.email || <span style={{ color: '#cbd5e1' }}>Sin correo</span>}</td>
                      <td style={{ padding: '13px 18px', color: '#94a3b8', fontSize: 12 }}>
                        {op.created_at ? new Date(op.created_at).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                      </td>
                      <td style={{ padding: '13px 18px', textAlign: 'center' }}>
                        <button
                          onClick={() => {
                            if (window.confirm(`¿Desactivar a "${op.nombre}"? Ya no aparecerá en el menú de asignaciones.`)) {
                              deactivateOp(op.id)
                            }
                          }}
                          style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fca5a5', borderRadius: 7, padding: '5px 14px', cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
                        >
                          Desactivar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Tab: Ingesta de Datos y Reentrenamiento ─────────────────────────────────

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 8192
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function parseMovimientosPreview(buffer, maxRows = 25) {
  const text = new TextDecoder('windows-1252').decode(buffer)
  const lines = text.trim().split(/\r?\n/)
  if (lines.length < 2) return { rows: [], totalRows: 0, error: 'Archivo vacío o sin datos.' }
  const sep = lines[0].includes(';') ? ';' : ','
  const header = lines[0].split(sep).map(h => h.trim())
  const normalize = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '')
  const idxOf = name => header.findIndex(h => normalize(h).includes(name))
  const iCodigo  = idxOf('codigo')
  const iFecha   = idxOf('fecha')
  const iDoc     = idxOf('documento')
  const iEntrada = idxOf('entrada')
  const iSalida  = idxOf('salida')
  const totalRows = lines.length - 1
  const preview = lines.slice(1, maxRows + 1).filter(l => l.trim()).map(line => {
    const p = line.split(sep)
    return {
      codigo:  (p[iCodigo]  || '').trim(),
      fecha:   (p[iFecha]   || '').trim(),
      doc:     (p[iDoc]     || '').trim().substring(0, 30),
      entrada: (p[iEntrada] || '').trim(),
      salida:  (p[iSalida]  || '').trim(),
    }
  })
  const hasRequired = iCodigo >= 0 && iFecha >= 0 && iEntrada >= 0 && iSalida >= 0
  return { rows: preview, totalRows, hasRequired }
}

const PIPELINE_STAGES = [
  'Análisis Datos Reales (EDA)',
  'Análisis Planchas',
  'Preparar TOP20',
  'Limpieza y Preprocesamiento',
  'Análisis Pareto',
  'Agregación + Features',
  'Clustering ADI/CV²',
  'Selección de Features',
  'Optimización Hiperparámetros',
  'Predicciones Finales',
]

function parseStagesFromLogs(logs = []) {
  const done = new Set()
  let current = null
  for (const line of logs) {
    const d = line.match(/DONE\s+(.+)$/)
    if (d) done.add(d[1].trim())
    const s = line.match(/START\s+(.+)$/)
    if (s) current = s[1].trim()
  }
  if (current && done.has(current)) current = null
  return { done, current }
}

function downloadMovimientosTemplate() {
  const year = new Date().getFullYear()
  const lines = [
    'Código;Descripción;Fecha;Documento;Número;Bodega;Entrada;Salida;Saldo;Valor Unitario;Entrada.1;Salida.1;Saldo.1;Costo Unitario;Empresa_Cliente;Canal_Venta;Punto_Venta',
    `CER001;CANALETA RANURADA FG 0.75 (60x40mm);${year}-04-07;Venta - Boleta;001-000123;;0.0;1200.0;3800.0;0.92;;;3484.0;0.92;CLIENTE A;MOSTRADOR;LOCAL 1`,
    `CER005;CANALETA RANURADA FG 0.75 (100x40mm);${year}-04-07;Venta - Boleta;001-000124;;0.0;750.0;2100.0;0.92;;;1932.0;0.92;CLIENTE B;MOSTRADOR;LOCAL 1`,
    `CEO001;CANALETA OMEGA FG 0.75 (60mm);${year}-04-14;Venta - Boleta;001-000125;;0.0;980.0;4100.0;1.17;;;3802.0;1.17;CLIENTE C;MAYORISTA;LOCAL 2`,
  ]
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `Movimientos_MayorAuxiliar_${year}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function TabIngestaReentrenamiento({ pipeline, setPipeline }) {
  const { data: session } = useSession()
  const [fileInfo, setFileInfo]       = useState(null)   // { name, base64, preview, totalRows, hasRequired, year }
  const [uploadError, setUploadError] = useState('')
  const [uploading, setUploading]     = useState(false)
  const [uploadOk, setUploadOk]       = useState(null)
  const [history, setHistory]         = useState([])
  const [dragging, setDragging]       = useState(false)
  const [retraining, setRetraining]   = useState(false)
  const [pipelineMsg, setPipelineMsg]       = useState(null)
  const [pipelineStages, setPipelineStages] = useState({ done: new Set(), current: null })
  const [cancelling, setCancelling]         = useState(false)

  useEffect(() => {
    fetch('/api/ingest-data').then(r => r.json()).then(d => setHistory(Array.isArray(d) ? d : [])).catch(() => {})
  }, [uploadOk])

  // Al montar, recupera el estado real del servidor por si el pipeline ya estaba corriendo
  useEffect(() => {
    fetch('/api/pipeline')
      .then(r => r.json())
      .then(data => {
        if (data.status && data.status !== 'idle') {
          setPipeline({ status: data.status })
          if (Array.isArray(data.logs)) setPipelineStages(parseStagesFromLogs(data.logs))
          if (data.status === 'success') setPipelineMsg({ type: 'success', text: 'Pipeline finalizado con éxito' })
          if (data.status === 'cancelled') setPipelineMsg({ type: 'cancelled', text: 'Pipeline cancelado de forma segura' })
          if (data.status === 'error') setPipelineMsg({ type: 'error', text: 'El pipeline terminó con un error. Revisa los registros del servidor.' })
        }
      })
      .catch(() => {})
  }, [])

  // Polling: cuando el pipeline está corriendo, consulta el estado cada 5 seg
  useEffect(() => {
    if (pipeline?.status !== 'running') return
    setPipelineStages({ done: new Set(), current: null })
    const interval = setInterval(async () => {
      try {
        const r = await fetch('/api/pipeline')
        const data = await r.json()
        if (Array.isArray(data.logs)) {
          setPipelineStages(parseStagesFromLogs(data.logs))
        }
        if (data.status && data.status !== 'running') {
          setPipeline({ status: data.status })
          if (data.status === 'success') {
            setPipelineMsg({ type: 'success', text: 'Pipeline finalizado con éxito' })
            setPipelineStages(parseStagesFromLogs(data.logs || []))
          } else if (data.status === 'cancelled') {
            setPipelineMsg({ type: 'cancelled', text: 'Pipeline cancelado de forma segura' })
            setPipelineStages({ done: new Set(), current: null })
          } else if (data.status === 'error') {
            setPipelineMsg({ type: 'error', text: 'El pipeline terminó con un error. Revisa los registros del servidor.' })
          }
        }
      } catch (_) {}
    }, 5000)
    return () => clearInterval(interval)
  }, [pipeline?.status, setPipeline])

  const handleFile = (file) => {
    if (!file) return
    setUploadError(''); setUploadOk(null)
    const reader = new FileReader()
    reader.onload = (e) => {
      const buffer = e.target.result
      const base64 = arrayBufferToBase64(buffer)
      const { rows, totalRows, hasRequired, error } = parseMovimientosPreview(buffer)
      if (error) { setUploadError(error); setFileInfo(null); return }
      const yearMatch = file.name.match(/(\d{4})/)
      const year = yearMatch ? yearMatch[1] : null
      setFileInfo({ name: file.name, base64, preview: rows, totalRows, hasRequired, year })
    }
    reader.readAsArrayBuffer(file)
  }

  const handleDrop = (e) => {
    e.preventDefault(); setDragging(false)
    handleFile(e.dataTransfer.files[0])
  }

  const handleUpload = async () => {
    if (!fileInfo) return
    setUploading(true); setUploadError(''); setUploadOk(null)
    try {
      const r = await fetch('/api/ingest-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: fileInfo.name, content_base64: fileInfo.base64 }),
      })
      const data = await r.json()
      if (!r.ok) {
        setUploadError(data.error || 'Error desconocido')
      } else {
        setUploadOk(data.entry)
        setFileInfo(null)
      }
    } catch (err) {
      setUploadError(String(err))
    } finally {
      setUploading(false)
    }
  }

  const handleRetrain = async () => {
    if (!session?.roles?.includes('admin')) {
      alert('Solo el Administrador podrá ejecutar esta opción')
      return
    }
    setRetraining(true)
    try {
      const r = await fetch('/api/pipeline', { method: 'POST' })
      const data = await r.json()
      setPipeline({ status: data.status || 'running' })
    } catch (_) {}
    finally { setRetraining(false) }
  }

  const handleCancel = async () => {
    setCancelling(true)
    try {
      await fetch('/api/pipeline', { method: 'DELETE' })
    } catch (_) {}
    finally { setCancelling(false) }
  }

  const existsInHistory = fileInfo?.name && history.some(h => h.filename === fileInfo.name)

  return (
    <div>
      {/* ── Sección 1: Carga de datos ── */}
      <SectionTitle sub="Sube el archivo de Movimientos exportado desde el ERP para incorporar nuevos datos al sistema">
        Cargar nuevo archivo de movimientos
      </SectionTitle>

      {/* Info del formato */}
      <div style={{ background: '#f0fdfe', border: '1px solid #a5f3fc', borderRadius: 10, padding: '14px 20px', marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: TEAL_DARK, marginBottom: 6 }}>Formato del archivo ERP (sin cambios)</div>
          <code style={{ fontSize: 11, color: '#0e7490', background: '#cffafe', padding: '3px 8px', borderRadius: 4 }}>
            Movimientos_MayorAuxiliar_YYYY.csv
          </code>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
            Columnas requeridas: Código · Fecha · Entrada · Salida · Documento — separador&nbsp;<code>;</code>
          </div>
        </div>
        <button onClick={downloadMovimientosTemplate} style={{
          background: TEAL_DARK, color: '#fff', border: 'none', borderRadius: 8,
          padding: '8px 16px', cursor: 'pointer', fontSize: 13, fontWeight: 600,
        }}>
          ⬇ Descargar plantilla
        </button>
      </div>

      {/* Zona drag & drop */}
      <div
        onDragOver={e => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => document.getElementById('file-input-mov').click()}
        style={{
          border: `2px dashed ${dragging ? TEAL_DARK : '#cbd5e1'}`,
          borderRadius: 12, padding: '36px 24px', textAlign: 'center',
          background: dragging ? '#f0fdfe' : '#f8fafc',
          cursor: 'pointer', marginBottom: 20, transition: 'all 0.15s',
        }}
      >
        <div style={{ fontSize: 28, marginBottom: 8 }}>📂</div>
        <div style={{ fontWeight: 600, color: dragging ? TEAL_DARK : '#64748b' }}>
          {dragging ? 'Suelta el archivo aquí' : 'Arrastra Movimientos_MayorAuxiliar_YYYY.csv o haz clic'}
        </div>
        <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>El archivo se sube tal como lo exporta el ERP</div>
        <input id="file-input-mov" type="file" accept=".csv"
          style={{ display: 'none' }}
          onChange={e => handleFile(e.target.files[0])}
        />
      </div>

      {uploadError && (
        <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 8, padding: '10px 16px', color: RED, marginBottom: 16, fontSize: 13 }}>
          {uploadError}
        </div>
      )}

      {/* Info del archivo detectado */}
      {fileInfo && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap' }}>
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 16px', display: 'flex', gap: 20, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>Archivo</div>
                <div style={{ fontWeight: 600, color: BLUE, fontSize: 13 }}>{fileInfo.name}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>Total filas</div>
                <div style={{ fontWeight: 600, color: BLUE, fontSize: 13 }}>{fileInfo.totalRows.toLocaleString('es-PE')}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>Año detectado</div>
                <div style={{ fontWeight: 600, color: fileInfo.year ? TEAL_DARK : ORANGE, fontSize: 13 }}>{fileInfo.year || 'No detectado'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>Columnas</div>
                <div style={{ fontWeight: 600, color: fileInfo.hasRequired ? GREEN : RED, fontSize: 13 }}>
                  {fileInfo.hasRequired ? '✓ OK' : '✗ Faltan columnas'}
                </div>
              </div>
            </div>
            {existsInHistory && (
              <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8, padding: '8px 14px', fontSize: 12, color: '#92400e' }}>
                Este archivo ya fue cargado antes — <strong>reemplazará</strong> la versión existente en el servidor.
              </div>
            )}
            <button onClick={() => { setFileInfo(null); setUploadError(''); setUploadOk(null) }}
              style={{ background: 'none', border: '1px solid #e2e8f0', borderRadius: 6, padding: '6px 12px', cursor: 'pointer', fontSize: 12, color: '#64748b', marginLeft: 'auto' }}>
              Limpiar
            </button>
          </div>

          {/* Preview primeras filas */}
          <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>
            Vista previa — primeras {fileInfo.preview.length} filas de {fileInfo.totalRows.toLocaleString('es-PE')}
          </div>
          <div style={{ overflowX: 'auto', maxHeight: 240, overflowY: 'auto', borderRadius: 8, border: '1px solid #e2e8f0' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead style={{ position: 'sticky', top: 0, background: '#f8fafc', zIndex: 1 }}>
                <tr>
                  {['Código', 'Fecha', 'Documento', 'Entrada', 'Salida'].map(h => (
                    <th key={h} style={{ padding: '7px 12px', textAlign: 'left', color: '#475569', fontWeight: 600, borderBottom: '2px solid #e2e8f0', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fileInfo.preview.map((r, i) => (
                  <tr key={i} style={{ background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                    <td style={{ padding: '5px 12px', fontWeight: 500, color: TEAL_DARK }}>{r.codigo || '—'}</td>
                    <td style={{ padding: '5px 12px' }}>{r.fecha || '—'}</td>
                    <td style={{ padding: '5px 12px', color: '#64748b' }}>{r.doc || '—'}</td>
                    <td style={{ padding: '5px 12px', color: GREEN }}>{r.entrada || '—'}</td>
                    <td style={{ padding: '5px 12px', color: RED }}>{r.salida || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Resultado de carga exitosa */}
      {uploadOk && (
        <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, padding: '12px 16px', marginBottom: 16, fontSize: 13 }}>
          <div style={{ fontWeight: 600, color: GREEN, marginBottom: 4 }}>Archivo guardado correctamente en el servidor</div>
          <div style={{ color: '#166534' }}>
            <strong>{uploadOk.filename}</strong> — {uploadOk.rows.toLocaleString('es-PE')} registros
            {uploadOk.replaced ? ' (reemplazó versión anterior)' : ' (nuevo archivo)'}
          </div>
          <div style={{ marginTop: 8, fontSize: 12, color: '#166534' }}>
            Ya puedes ejecutar el reentrenamiento para generar nuevas predicciones.
          </div>
        </div>
      )}

      {/* Botón de carga */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 36 }}>
        <button
          onClick={handleUpload}
          disabled={!fileInfo || !fileInfo.hasRequired || uploading}
          style={{
            background: !fileInfo || !fileInfo.hasRequired || uploading ? '#e2e8f0' : TEAL_DARK,
            color: !fileInfo || !fileInfo.hasRequired || uploading ? '#94a3b8' : '#fff',
            border: 'none', borderRadius: 8,
            padding: '10px 24px', cursor: !fileInfo || !fileInfo.hasRequired || uploading ? 'not-allowed' : 'pointer',
            fontWeight: 700, fontSize: 14, transition: 'all 0.15s',
          }}
        >
          {uploading ? 'Subiendo archivo...' : fileInfo ? `Subir ${fileInfo.name}` : 'Selecciona un archivo primero'}
        </button>
      </div>

      {/* ── Sección 2: Reentrenamiento ── */}
      <div style={{ borderTop: '2px solid #e2e8f0', paddingTop: 28, marginBottom: 28 }}>
        <SectionTitle sub="Ejecuta el pipeline completo con todos los datos disponibles incluyendo el archivo recién cargado">
          Reentrenamiento del modelo
        </SectionTitle>
        <div style={{ background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0', padding: '20px 24px', display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.8, marginBottom: 12 }}>
              <strong>Pasos del pipeline:</strong><br />
              1. Limpieza y filtrado de datos<br />
              2. Agregación semanal + feature engineering<br />
              3. Optimización de hiperparámetros (XGBoost)<br />
              4. Predicciones 52 semanas por SKU<br />
              <strong>Duración estimada: 60–90 minutos.</strong>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{
                width: 10, height: 10, borderRadius: '50%',
                background: pipeline?.status === 'running' ? ORANGE : pipeline?.status === 'success' ? GREEN : '#94a3b8',
                boxShadow: pipeline?.status === 'running' ? `0 0 0 4px ${ORANGE}30` : 'none',
                transition: 'all 0.3s',
              }} />
              <span style={{ fontSize: 13, color: '#475569' }}>
                {pipeline?.status === 'running' ? 'Pipeline en ejecución...' :
                 pipeline?.status === 'success' ? 'Última ejecución completada exitosamente' :
                 pipeline?.status === 'error' ? 'Error en la última ejecución' :
                 'Esperando orden de ejecución'}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={handleRetrain}
              disabled={retraining || pipeline?.status === 'running'}
              style={{
                background: retraining || pipeline?.status === 'running' ? '#e2e8f0' : '#166534',
                color: retraining || pipeline?.status === 'running' ? '#94a3b8' : '#fff',
                border: 'none', borderRadius: 8,
                padding: '12px 24px', cursor: retraining || pipeline?.status === 'running' ? 'not-allowed' : 'pointer',
                fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap',
                display: 'flex', alignItems: 'center', gap: 8,
              }}
            >
              <style>{'@keyframes spin { to { transform: rotate(360deg); } }'}</style>
              {(retraining || pipeline?.status === 'running') && (
                <span style={{ width: 14, height: 14, border: '2px solid #cbd5e1', borderTop: '2px solid #94a3b8', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />
              )}
              {retraining ? 'Iniciando...' : pipeline?.status === 'running' ? 'En proceso...' : '▶ Ejecutar pipeline'}
            </button>
            {pipeline?.status === 'running' && (
              <button
                onClick={handleCancel}
                disabled={cancelling}
                style={{
                  background: 'white', color: cancelling ? '#94a3b8' : '#dc2626',
                  border: `1.5px solid ${cancelling ? '#e2e8f0' : '#fca5a5'}`, borderRadius: 8,
                  padding: '12px 20px', cursor: cancelling ? 'not-allowed' : 'pointer',
                  fontWeight: 600, fontSize: 14, whiteSpace: 'nowrap',
                  display: 'flex', alignItems: 'center', gap: 8,
                }}
              >
                {cancelling && <span style={{ width: 12, height: 12, border: '2px solid #fca5a5', borderTop: '2px solid #dc2626', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />}
                {cancelling ? 'Cancelando...' : '✕ Cancelar'}
              </button>
            )}
          </div>
        </div>
        {(pipeline?.status === 'running' || (pipeline?.status === 'success' && pipelineStages.done.size > 0)) && (
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '16px 20px', marginTop: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              {pipeline?.status === 'running' && <span style={{ width: 12, height: 12, border: '2px solid #fcd34d', borderTop: '2px solid #f59e0b', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />}
              <span style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>
                {pipeline?.status === 'running' ? `Progreso del pipeline — etapa ${pipelineStages.done.size + (pipelineStages.current ? 1 : 0)} de ${PIPELINE_STAGES.length}` : 'Pipeline completado'}
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {PIPELINE_STAGES.map((stage, i) => {
                const isDone    = pipelineStages.done.has(stage)
                const isCurrent = pipelineStages.current === stage
                const isPending = !isDone && !isCurrent
                return (
                  <div key={stage} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                    <span style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12,
                      background: isDone ? '#dcfce7' : isCurrent ? '#fef9c3' : '#f1f5f9',
                      color:      isDone ? '#166534' : isCurrent ? '#92400e' : '#94a3b8',
                      border:     isDone ? '1.5px solid #86efac' : isCurrent ? '1.5px solid #fcd34d' : '1.5px solid #e2e8f0',
                    }}>
                      {isDone ? '✓' : isCurrent
                        ? <span style={{ width: 8, height: 8, border: '2px solid #fcd34d', borderTop: '2px solid #f59e0b', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.8s linear infinite' }} />
                        : <span style={{ fontSize: 10, color: '#cbd5e1' }}>{i + 1}</span>}
                    </span>
                    <span style={{ color: isDone ? '#166534' : isCurrent ? '#78350f' : '#94a3b8', fontWeight: isCurrent ? 600 : 400 }}>
                      {stage}
                      {isCurrent && <span style={{ marginLeft: 6, fontSize: 11, color: '#f59e0b' }}>procesando...</span>}
                    </span>
                  </div>
                )
              })}
            </div>
            {pipeline?.status === 'running' && (
              <div style={{ marginTop: 10, fontSize: 11, color: '#94a3b8' }}>
                El progreso se actualiza cada 5 segundos. No cierres la sesión.
              </div>
            )}
          </div>
        )}
        {pipelineMsg?.type === 'success' && (
          <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, padding: '12px 16px', marginTop: 12, fontSize: 13, color: '#166534', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 18 }}>✅</span>
            <strong>{pipelineMsg.text}</strong>
            <button onClick={() => setPipelineMsg(null)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#166534', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}>×</button>
          </div>
        )}
        {pipelineMsg?.type === 'cancelled' && (
          <div style={{ background: '#f0f9ff', border: '1px solid #7dd3fc', borderRadius: 8, padding: '12px 16px', marginTop: 12, fontSize: 13, color: '#0369a1', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 18 }}>🛑</span>
            <strong>{pipelineMsg.text}</strong>
            <button onClick={() => setPipelineMsg(null)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#0369a1', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}>×</button>
          </div>
        )}
        {pipelineMsg?.type === 'error' && (
          <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 8, padding: '12px 16px', marginTop: 12, fontSize: 13, color: '#991b1b', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 18 }}>⚠️</span>
            {pipelineMsg.text}
            <button onClick={() => setPipelineMsg(null)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#991b1b', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}>×</button>
          </div>
        )}
      </div>

      {/* ── Sección 3: Historial ── */}
      <div style={{ borderTop: '2px solid #e2e8f0', paddingTop: 28 }}>
        <SectionTitle sub="Archivos cargados al servidor">Historial de cargas</SectionTitle>
        {history.length === 0 ? (
          <div style={{ color: '#94a3b8', fontSize: 13, textAlign: 'center', padding: '24px 0' }}>
            Sin cargas registradas todavía.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc' }}>
                  {['Fecha de carga', 'Archivo', 'Registros', 'Acción'].map(h => (
                    <th key={h} style={{ padding: '9px 14px', textAlign: 'left', color: '#475569', fontWeight: 600, borderBottom: '2px solid #e2e8f0' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map((h, i) => (
                  <tr key={h.id} style={{ background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                    <td style={{ padding: '8px 14px', color: '#64748b' }}>
                      {new Date(h.fecha).toLocaleString('es-PE', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td style={{ padding: '8px 14px', fontWeight: 600, color: TEAL_DARK }}>{h.filename}</td>
                    <td style={{ padding: '8px 14px' }}>{h.rows?.toLocaleString('es-PE') || '—'}</td>
                    <td style={{ padding: '8px 14px', fontSize: 12 }}>
                      <span style={{ background: h.replaced ? '#fef9c3' : '#f0fdf4', color: h.replaced ? '#854d0e' : '#166534', padding: '2px 8px', borderRadius: 4, fontWeight: 600 }}>
                        {h.replaced ? 'Reemplazado' : 'Nuevo'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}


// ─── Tab nav ──────────────────────────────────────────────────────────────────

function TabNav({ active, onChange, tabs, color = BLUE }) {
  return (
    <div style={{ display: 'flex', borderBottom: `2px solid #e2e8f0`, marginBottom: 24, overflowX: 'auto' }}>
      {tabs.map(t => (
        <button key={t.id} onClick={() => onChange(t.id)} style={{
          padding: '10px 20px', background: 'none', border: 'none', cursor: 'pointer',
          fontWeight: 600, fontSize: 14, whiteSpace: 'nowrap',
          color: active === t.id ? color : '#64748b',
          borderBottom: active === t.id ? `3px solid ${color}` : '3px solid transparent',
          marginBottom: -2, transition: 'all 0.15s',
        }}>
          {t.label}
        </button>
      ))}
    </div>
  )
}

// ─── Guía Contextual ──────────────────────────────────────────────────────────

const GUIA_CONTENT = {
  resumen: {
    titulo: 'Resumen Ejecutivo',
    desc: 'Vista general del negocio con los indicadores más importantes de ventas y stock.',
    puntos: [
      'Revisa el total vendido y producido por período',
      'Identifica los SKUs con mayor volumen de movimiento',
      'Usa los filtros de fecha para acotar el análisis',
    ],
    tip: 'Comienza aquí para tener una foto rápida del estado general antes de ir al detalle.',
  },
  producto: {
    titulo: 'Análisis por Producto',
    desc: 'Comportamiento histórico de ventas y stock para cada SKU individualmente.',
    puntos: [
      'Selecciona un SKU del menú para ver su evolución',
      'Compara ventas vs. stock de cierre semana a semana',
      'Detecta temporadas altas y bajas por producto',
    ],
    tip: 'Útil para entender el patrón estacional de cada SKU antes de planificar.',
  },
  exploracion: {
    titulo: 'Exploración de Datos',
    desc: 'Vista interactiva para explorar relaciones y distribuciones del historial completo.',
    puntos: [
      'Filtra por rango de fechas y SKU',
      'Revisa distribuciones y correlaciones entre variables',
      'Detecta outliers o semanas atípicas',
    ],
    tip: 'Ideal para analistas que quieren profundizar antes de tomar decisiones.',
  },
  planificacion: {
    titulo: 'Planificación / GAP',
    desc: 'Compara lo planificado vs. lo ejecutado para identificar brechas de producción.',
    puntos: [
      'GAP positivo = sobreproducción, GAP negativo = subproducción',
      'Identifica semanas con mayor desviación histórica',
      'Usa esta vista para ajustar tu criterio de safety stock',
    ],
    tip: 'Un GAP negativo recurrente en un SKU indica que la meta de producción está subestimada.',
  },
  costo_planchas: {
    titulo: 'Inversión de Planchas',
    desc: 'Calcula el costo de materia prima (planchas metálicas) para el plan de producción.',
    puntos: [
      'Ingresa el precio actual de plancha por m²',
      'Ve el costo proyectado por SKU y semana',
      'Identifica las semanas de mayor inversión en material',
    ],
    tip: 'Actualiza el precio cuando cambie en el mercado para mantener proyecciones precisas.',
  },
  rentabilidad_sku: {
    titulo: 'Rentabilidad por SKU',
    desc: 'Proyecta ingresos, costos y márgenes para cada producto según las predicciones del modelo ML.',
    puntos: [
      'Define el precio de venta por SKU',
      'Ajusta el porcentaje de costos operativos indirectos',
      'Visualiza el ranking de rentabilidad y la proyección semanal de ingresos',
    ],
    tip: 'Mantén los precios actualizados para que las proyecciones reflejen la realidad del mercado.',
  },
  costos_laborales: {
    titulo: 'Costos Laborales',
    desc: 'Registra los sueldos mensuales de los operarios y visualiza el costo total de planilla.',
    puntos: [
      'Ingresa el sueldo bruto mensual de cada operario',
      'Ajusta el porcentaje de cargas sociales (Essalud, CTS, vacaciones)',
      'Ve el desglose por operario y el costo semanal estimado',
    ],
    tip: 'Las cargas sociales en Perú suelen ser 14–20% sobre el sueldo base (Essalud 9% + provisiones).',
  },
  produccion: {
    titulo: 'Plan de Producción',
    desc: 'Calendario semanal de recomendaciones generado por el modelo de ML.',
    puntos: [
      'Las semanas urgentes indican stock por debajo del mínimo',
      'El safety stock dinámico se ajusta por SKU automáticamente',
      'Exporta o imprime el calendario para compartirlo',
    ],
    tip: 'Revisa primero las semanas marcadas como urgentes antes de planificar el calendario.',
  },
  asignacion: {
    titulo: 'Asignación de Operarios',
    desc: 'Distribuye las metas de producción entre tu equipo y haz seguimiento del avance.',
    puntos: [
      '① Asignar: define cuánto produce cada operario por SKU',
      '② Seguimiento: registra el avance real manualmente',
      '③ Resumen: genera un reporte imprimible o por email',
    ],
    tip: 'Usa "Copiar link" para enviar a cada operario su vista personalizada — sin necesidad de login.',
  },
  ingesta: {
    titulo: 'Actualización de Datos',
    desc: 'Sube el archivo del ERP para actualizar la base de datos y reentrenar los modelos.',
    puntos: [
      'El archivo debe llamarse Movimientos_MayorAuxiliar_YYYY.csv',
      'El sistema valida el formato antes de guardar',
      'Tras subir, pulsa "Ejecutar pipeline" para reentrenar',
    ],
    tip: 'Sube el archivo mensualmente o al cierre de cada período para mantener las predicciones vigentes.',
  },
  admin: {
    titulo: 'Administración del sistema',
    desc: 'Gestiona usuarios, roles y configuración de seguridad del sistema.',
    puntos: [
      'Asigna roles: admin, gerente_financiero, gerente_produccion',
      'Crea o desactiva usuarios desde el panel',
      'Configura el tiempo de inactividad para cierre automático de sesión',
    ],
    tip: 'El sistema avisa 2 minutos antes de cerrar la sesión por inactividad. Solo admins pueden cambiar este valor.',
  },
}

function GuiaWidget({ tab }) {
  const [open, setOpen] = useState(false)
  const g = GUIA_CONTENT[tab]

  useEffect(() => { setOpen(false) }, [tab])

  if (!g) return null

  return (
    <>
      <style>{`
        @keyframes guiaSlideUp {
          from { opacity: 0; transform: translateY(12px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0)    scale(1);    }
        }
        @keyframes guiaPulse {
          0%,100% { box-shadow: 0 4px 16px rgba(26,35,126,0.35); }
          50%      { box-shadow: 0 4px 24px rgba(26,35,126,0.55); }
        }
      `}</style>

      <div style={{ position: 'fixed', bottom: 28, right: 28, zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
        {/* Panel */}
        {open && (
          <div style={{
            width: 300, background: '#fff', borderRadius: 18,
            boxShadow: '0 8px 40px rgba(0,0,0,0.16)',
            border: '1px solid #e2e8f0',
            padding: '18px 18px 14px',
            animation: 'guiaSlideUp 0.22s ease',
            position: 'relative',
          }}>
            {/* Triangle pointer */}
            <div style={{ position: 'absolute', bottom: -9, right: 17, width: 0, height: 0, borderLeft: '9px solid transparent', borderRight: '9px solid transparent', borderTop: '9px solid #e2e8f0' }} />
            <div style={{ position: 'absolute', bottom: -7, right: 18, width: 0, height: 0, borderLeft: '8px solid transparent', borderRight: '8px solid transparent', borderTop: '8px solid #fff' }} />

            {/* Header */}
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 12 }}>
              <span style={{ fontSize: 26, lineHeight: 1 }}>🤖</span>
              <div>
                <div style={{ fontWeight: 700, color: '#1a237e', fontSize: 13, lineHeight: 1.2 }}>{g.titulo}</div>
                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 3, lineHeight: 1.4 }}>{g.desc}</div>
              </div>
            </div>

            {/* Divider */}
            <div style={{ height: 1, background: '#f1f5f9', marginBottom: 10 }} />

            {/* Bullets */}
            <ul style={{ margin: '0 0 12px', padding: 0, listStyle: 'none' }}>
              {g.puntos.map((p, i) => (
                <li key={i} style={{ display: 'flex', gap: 7, alignItems: 'flex-start', marginBottom: 6, fontSize: 12, color: '#374151', lineHeight: 1.4 }}>
                  <span style={{ color: '#166534', fontWeight: 700, flexShrink: 0, marginTop: 1 }}>✓</span>
                  {p}
                </li>
              ))}
            </ul>

            {/* Tip */}
            <div style={{ background: '#fefce8', border: '1px solid #fde68a', borderRadius: 8, padding: '8px 11px', fontSize: 11, color: '#713f12', lineHeight: 1.45 }}>
              <span style={{ fontWeight: 700 }}>💡 Tip: </span>{g.tip}
            </div>
          </div>
        )}

        {/* Floating button */}
        <button
          onClick={() => setOpen(o => !o)}
          title={open ? 'Cerrar guía' : `Guía: ${g.titulo}`}
          style={{
            width: 50, height: 50, borderRadius: '50%',
            background: open ? '#1a237e' : 'linear-gradient(135deg, #1a237e 0%, #0e7490 100%)',
            border: '2px solid rgba(255,255,255,0.25)',
            cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 22, transition: 'transform 0.18s, background 0.18s',
            transform: open ? 'scale(1.08) rotate(10deg)' : 'scale(1)',
            animation: open ? 'none' : 'guiaPulse 2.8s ease-in-out infinite',
          }}
        >
          {open ? '✕' : '🤖'}
        </button>
      </div>
    </>
  )
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function Home() {
  const { data: session } = useSession()
  const roles = session?.roles ?? []
  const modules = visibleModules(roles)

  const [currentModule, setCurrentModule] = useState(null)
  const [tab, setTab] = useState(null)
  const [sku, setSku] = useState(null)
  const [loggingOut, setLoggingOut] = useState(false)


  const [predictions, setPredictions] = useState(null)
  const [metadata, setMetadata] = useState({})
  const [pareto, setPareto] = useState([])
  const [canal, setCanal] = useState([])
  const [bodega, setBodega] = useState([])
  const [semanal, setSemanal] = useState([])
  const [eficiencia, setEficiencia] = useState([])

  const [historical, setHistorical] = useState([])
  const [gap, setGap] = useState([])
  const [resumenProductos, setResumenProductos] = useState([])
  const [canalClientes, setCanalClientes] = useState({ canal_por_producto: [], top_clientes: [] })
  const [modeloComparativa, setModeloComparativa] = useState([])

  const [loading, setLoading] = useState(true)
  const [hasData, setHasData] = useState(null)
  const [error, setError] = useState(null)
  const [pipeline, setPipeline] = useState({ status: 'idle' })

  const [produccion, setProduccion] = useState(null)
  const [safetyWeeks, setSafetyWeeks] = useState(2)
  const [planchaConfig, setPlanchaConfig] = useState(PLANCHA_CONFIG_DEFAULT)
  const [backtest, setBacktest] = useState(null)

  const updatePrecios = async (newPrecios) => {
    const newConfig = { ...planchaConfig, precios: newPrecios }
    setPlanchaConfig(newConfig)
    fetch('/api/plancha-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newConfig),
    }).catch(() => {})
  }

  const selectModule = (mod) => {
    setCurrentModule(mod)
    setTab(mod.tabs[0].id)
  }

  const loadAllData = async () => {
    try {
      const predRes = await fetch('/api/predictions')
      const pred = predRes.ok ? await predRes.json() : {}
      if (!pred || Object.keys(pred).length === 0) {
        setHasData(false)
        setLoading(false)
        return
      }
      setHasData(true)
      const [meta, par, can, bod, sem, efic, bt, rp, cc, mc] = await Promise.all([
        fetch('/api/metadata').then(r => r.json()),
        fetch('/api/pareto').then(r => r.json()),
        fetch('/api/canal').then(r => r.json()),
        fetch('/api/bodega').then(r => r.json()),
        fetch('/api/semanal').then(r => r.json()),
        fetch('/api/eficiencia').then(r => r.json()),
        fetch('/api/backtest').then(r => r.json()),
        fetch('/api/analisis/resumen-productos').then(r => r.json()).catch(() => []),
        fetch('/api/analisis/canal-clientes').then(r => r.json()).catch(() => ({})),
        fetch('/api/analisis/modelo-comparativa').then(r => r.json()).catch(() => []),
      ])
      setPredictions(pred)
      setMetadata(meta || {})
      setPareto(Array.isArray(par) ? par : [])
      setCanal(Array.isArray(can) ? can : [])
      setBodega(Array.isArray(bod) ? bod : [])
      setSemanal(Array.isArray(sem) ? sem : [])
      setEficiencia(Array.isArray(efic) ? efic : [])
      setBacktest(bt?.skus ? bt : null)
      setResumenProductos(Array.isArray(rp) ? rp : [])
      setCanalClientes(cc?.canal_por_producto ? cc : { canal_por_producto: [], top_clientes: [] })
      setModeloComparativa(Array.isArray(mc) ? mc : [])
      const skus = Object.keys(pred)
      if (skus.length) setSku(s => s || skus[0])
      setLoading(false)
    } catch (err) {
      setError(String(err))
      setLoading(false)
    }
  }

  useEffect(() => { loadAllData() }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`/api/produccion?safety_weeks=${safetyWeeks}`)
        .then(r => r.json())
        .then(d => setProduccion(d))
        .catch(() => {})
    }, 400)
    return () => clearTimeout(t)
  }, [safetyWeeks])

  useEffect(() => {
    if (pipeline.status !== 'running') return
    const id = setInterval(() => {
      fetch('/api/pipeline').then(r => r.json()).then(d => {
        setPipeline(d)
        if (d.status === 'done' || d.status === 'error') {
          clearInterval(id)
          if (d.status === 'done') {
            loadAllData()
            fetch(`/api/produccion?safety_weeks=${safetyWeeks}`)
              .then(r => r.json())
              .then(setProduccion)
              .catch(() => {})
          }
        }
      })
    }, 5000)
    return () => clearInterval(id)
  }, [pipeline.status])

  useEffect(() => {
    if (!sku) return
    Promise.all([
      fetch(`/api/historical/${sku}`).then(r => r.json()),
      fetch(`/api/gap/${sku}`).then(r => r.json()),
    ]).then(([hist, gapData]) => {
      setHistorical(Array.isArray(hist) ? hist : [])
      setGap(Array.isArray(gapData) ? gapData : [])
    }).catch(() => {})
  }, [sku])

  useEffect(() => {
    if (modules.length === 1 && !currentModule) selectModule(modules[0])
  }, [modules.length]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetch('/api/plancha-config')
      .then(r => r.json())
      .then(cfg => setPlanchaConfig(cfg))
      .catch(() => {})
  }, [])

  if (loading) return (
    <main style={{ fontFamily: 'Segoe UI, Arial, sans-serif', padding: 60, textAlign: 'center', color: '#555' }}>
      <div style={{ fontSize: 32, marginBottom: 12 }}>📊</div>
      <div style={{ fontSize: 18, fontWeight: 600, color: BLUE }}>Cargando datos del sistema...</div>
    </main>
  )

  if (error) return (
    <main style={{ fontFamily: 'Segoe UI, Arial, sans-serif', padding: 40, color: RED }}>
      <strong>Error al cargar datos:</strong> {error}
    </main>
  )


  const skus = Object.keys(predictions || {})
  const hour = new Date().getHours()

  const goToIngesta = () => {
    const produccionMod = MODULES.find(m => m.id === 'produccion')
    if (produccionMod) { selectModule(produccionMod); setTab('ingesta') }
  }
  const greeting = hour < 12 ? 'Buenos días' : hour < 18 ? 'Buenas tardes' : 'Buenas noches'
  const firstName = (session?.user?.name || '').split(' ')[0] || 'Usuario'

  return (
    <main style={{ fontFamily: 'Segoe UI, Arial, sans-serif', padding: '24px 32px' }}>
      <header style={{ borderBottom: `3px solid ${BLUE}`, paddingBottom: 16, marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
            <h1 style={{ color: BLUE, margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: 1 }}>PREDICAST</h1>
            <span style={{ color: '#64748b', fontSize: 13 }}>Sistema de Planificación Inteligente de Demanda</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {pipeline.status === 'running' && (
              <span style={{ fontSize: 12, color: ORANGE, fontWeight: 600 }}>⏳ Ejecutando pipeline...</span>
            )}
            {pipeline.status === 'done' && (
              <span style={{ fontSize: 12, color: GREEN, fontWeight: 600 }}>✓ Pipeline completado</span>
            )}
            {pipeline.status === 'error' && (
              <span style={{ fontSize: 12, color: RED, fontWeight: 600 }}>✗ Error en pipeline</span>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, borderLeft: '1px solid #e2e8f0', paddingLeft: 12 }}>
              {session?.user?.image && (
                <img
                  src={session.user.image}
                  alt=""
                  style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover' }}
                />
              )}
              <span style={{ fontSize: 13, color: '#374151', fontWeight: 500 }}>
                {session?.user?.name || session?.user?.email || 'Usuario'}
              </span>
              <button
                onClick={async () => {
                  setLoggingOut(true)
                  await signOut({ redirect: false })
                  window.location.href = '/api/logout'
                }}
                disabled={loggingOut}
                style={{
                  padding: '5px 12px', borderRadius: 6, border: '1px solid #e2e8f0',
                  background: 'white', color: loggingOut ? '#94a3b8' : '#64748b',
                  cursor: loggingOut ? 'not-allowed' : 'pointer', fontSize: 12, fontWeight: 500,
                  display: 'flex', alignItems: 'center', gap: 5,
                }}
              >
                {loggingOut && (
                  <span style={{ width: 10, height: 10, border: '2px solid #cbd5e1', borderTop: '2px solid #64748b', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.7s linear infinite' }} />
                )}
                {loggingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
              </button>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          {[
            { icon: '📦', label: `${skus.length} SKUs activos` },
            { icon: '📅', label: '52 sem. de horizonte' },
            { icon: '✅', label: `${(skus.length * 52).toLocaleString('es-PE')} predicciones` },
          ].map(b => (
            <span key={b.label} style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              background: '#f1f5f9', border: '1px solid #e2e8f0',
              borderRadius: 20, padding: '3px 12px',
              fontSize: 12, color: '#475569', fontWeight: 500,
            }}>
              {b.icon} {b.label}
            </span>
          ))}
        </div>
      </header>

      {modules.length > 1 && currentModule && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16, marginBottom: 4, fontSize: 13 }}>
          <button
            onClick={() => { setCurrentModule(null); setTab(null) }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', padding: '4px 0', fontWeight: 500 }}
          >
            ← Módulos
          </button>
          <span style={{ color: '#cbd5e1' }}>/</span>
          <span style={{ color: currentModule.color, fontWeight: 600 }}>
            {currentModule.icon} {currentModule.label}
          </span>
        </div>
      )}

      {!currentModule ? (
        <>
          <div style={{ marginTop: 28, marginBottom: 4 }}>
            <h2 style={{ margin: 0, fontSize: 21, fontWeight: 700, color: '#1e293b' }}>
              {greeting}, {firstName}
            </h2>

          </div>

          <ModuleSelector modules={modules} onSelect={selectModule} />
        </>
      ) : (
        <>
          <div style={{ marginTop: 20 }}>
            <TabNav active={tab} onChange={setTab} tabs={currentModule.tabs} color={currentModule.accent} />
          </div>

          {tab === 'resumen' && (
            <TabResumen pareto={pareto} semanal={semanal} canal={canal} />
          )}
          {tab === 'producto' && (
            <TabProducto
              sku={sku} setSku={setSku}
              historical={historical} pareto={pareto}
              gap={gap} eficiencia={eficiencia} predictions={predictions}
            />
          )}
          {tab === 'analisis_productos' && (
            <TabAnalisisProductos resumenProductos={resumenProductos} pareto={pareto} />
          )}
          {tab === 'canal_mercado' && (
            <TabCanalMercado canalClientes={canalClientes} bodega={bodega} pareto={pareto} />
          )}
          {tab === 'modelo_comparativa' && (
            <TabModeloComparativa modeloComparativa={modeloComparativa} />
          )}
          {tab === 'costo_planchas' && (
            hasData === false ? <NoPlanMessage onGoToIngesta={goToIngesta} /> :
            <TabCostoPlanchas
              produccion={produccion}
              safetyWeeks={safetyWeeks}
              setSafetyWeeks={setSafetyWeeks}
              precios={planchaConfig.precios}
              setPrecios={updatePrecios}
              skuPlancha={planchaConfig.skus}
            />
          )}
          {tab === 'rentabilidad_sku' && (
            hasData === false ? <NoPlanMessage onGoToIngesta={goToIngesta} /> :
            <TabRentabilidadSKU
              produccion={produccion}
              precios={planchaConfig.precios}
              skuPlancha={planchaConfig.skus}
            />
          )}
          {tab === 'costos_laborales' && (
            hasData === false ? <NoPlanMessage onGoToIngesta={goToIngesta} /> :
            <TabCostosLaborales />
          )}
          {tab === 'produccion' && (
            hasData === false ? <NoPlanMessage onGoToIngesta={goToIngesta} /> :
            <TabProduccion
              produccion={produccion}
              safetyWeeks={safetyWeeks}
              setSafetyWeeks={setSafetyWeeks}
              pareto={pareto}
            />
          )}
          {tab === 'asignacion' && (
            hasData === false ? <NoPlanMessage onGoToIngesta={goToIngesta} /> :
            <TabAsignacionSeguimiento produccion={produccion} />
          )}
          {tab === 'ingesta' && (
            <TabIngestaReentrenamiento pipeline={pipeline} setPipeline={setPipeline} />
          )}
          {tab === 'admin' && <TabAdmin />}
        </>
      )}
      {tab && <GuiaWidget tab={tab} />}
    </main>
  )
}

export async function getServerSideProps(context) {
  const session = await getServerSession(context.req, context.res, authOptions)
  if (!session) {
    return { redirect: { destination: '/auth/login', permanent: false } }
  }
  return { props: { session } }
}
