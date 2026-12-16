// client/src/pages/admin/Analytics.jsx
import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../../api/axios';

// Chart colors: one hue for magnitude, neutral inks for everything else
const C = {
  series: '#257de0',
  ink: '#191919',
  ink2: '#666666',
  grid: '#e7e7e7',
  axis: '#c2c2c2',
  critical: '#dc3c3d',
};

const RANGES = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
];

const prettify = (s) => s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const formatHours = (h) => {
  if (h === null || h === undefined) return '–';
  if (h < 1) return `${Math.round(h * 60)} min`;
  if (h < 48) return `${h.toFixed(1)} h`;
  return `${(h / 24).toFixed(1)} days`;
};

// "2026-12-14" -> "Dec 14" (parsed by hand so the browser time zone can't shift the day)
const shortDay = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
};

function Card({ title, subtitle, children }) {
  return (
    <section className="bg-white border rounded-xl shadow-sm p-5">
      <h2 className="font-semibold">{title}</h2>
      {subtitle && <p className="text-xs text-gray-500 mt-0.5 mb-4">{subtitle}</p>}
      {!subtitle && <div className="mb-4" />}
      {children}
    </section>
  );
}

function Tile({ label, value, note, alert }) {
  return (
    <div className="bg-white border rounded-xl shadow-sm p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-2xl font-semibold mt-1" style={{ color: C.ink }}>
        {value}
      </p>
      {note && (
        <p className="text-xs mt-1" style={{ color: alert ? C.critical : C.ink2 }}>
          {alert && <span aria-hidden="true">&#9650; </span>}
          {note}
        </p>
      )}
    </div>
  );
}

// Hover tooltip shared by every chart
function ChartTip({ active, payload, label, unit = 'tickets', format = (v) => v }) {
  if (!active || !payload?.length) return null;
  const p = payload[0];
  return (
    <div className="bg-white border rounded-lg shadow-sm px-3 py-2 text-xs">
      <p className="text-gray-500">{format(label ?? p.payload.name)}</p>
      <p className="font-semibold" style={{ color: C.ink }}>
        {p.value} {unit}
      </p>
    </div>
  );
}

function BarCard({ title, subtitle, data }) {
  const height = Math.max(data.length * 34 + 8, 80);
  return (
    <Card title={title} subtitle={subtitle}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 32, bottom: 0, left: 0 }}>
          <XAxis type="number" hide domain={[0, 'dataMax']} />
          <YAxis
            type="category"
            dataKey="label"
            width={116}
            tickLine={false}
            axisLine={{ stroke: C.axis }}
            tick={{ fill: C.ink2, fontSize: 12 }}
          />
          <Tooltip cursor={{ fill: 'rgba(11,11,11,0.04)' }} content={<ChartTip />} />
          <Bar dataKey="count" fill={C.series} barSize={16} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            <LabelList dataKey="count" position="right" style={{ fill: C.ink, fontSize: 12 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </Card>
  );
}

export default function Analytics() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    api
      .get('/analytics', { params: { days, tz } })
      .then((res) => !cancelled && setData(res.data))
      .catch(() => !cancelled && setError('Could not load analytics'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [days]);

  const s = data?.summary;
  const sla = s && s.resolved_count > 0 ? Math.round((s.resolved_in_sla / s.resolved_count) * 100) : null;

  const withLabels = (rows) => rows.map((r) => ({ ...r, label: prettify(r.name) }));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
        <h1 className="text-xl font-semibold">Analytics</h1>
        <div className="inline-flex rounded-lg border bg-white p-0.5" role="group" aria-label="Date range">
          {RANGES.map((r) => (
            <button
              key={r.days}
              onClick={() => setDays(r.days)}
              aria-pressed={days === r.days}
              className={`px-3 py-1.5 text-sm rounded-md ${
                days === r.days ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <p className="text-sm text-gray-500 mb-5">Tickets created in the last {days} days</p>

      {error && <div className="mb-4 rounded bg-red-50 text-red-700 px-3 py-2 text-sm">{error}</div>}
      {loading && !data && <div className="p-8 text-center text-gray-500">Loading...</div>}

      {data && (
        <div className={`space-y-5 ${loading ? 'opacity-60' : ''}`}>
          {/* KPI row */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <Tile label="Total tickets" value={s.total} />
            <Tile label="Active now" value={s.active} />
            <Tile
              label="Overdue"
              value={s.overdue}
              note={s.overdue > 0 ? 'Needs attention' : 'None overdue'}
              alert={s.overdue > 0}
            />
            <Tile label="Avg resolution time" value={formatHours(s.avg_resolution_hours)} />
            <Tile
              label="Resolved within SLA"
              value={sla === null ? '–' : `${sla}%`}
              note={s.resolved_count > 0 ? `${s.resolved_in_sla} of ${s.resolved_count} on time` : 'No resolved tickets yet'}
            />
          </div>

          {/* Tickets per day */}
          <Card title="Tickets created per day" subtitle="By your local calendar day">
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={data.daily} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis
                  dataKey="day"
                  tickFormatter={shortDay}
                  tickLine={false}
                  axisLine={{ stroke: C.axis }}
                  tick={{ fill: C.ink2, fontSize: 12 }}
                  minTickGap={28}
                />
                <YAxis
                  allowDecimals={false}
                  width={32}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: C.ink2, fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ stroke: C.axis, strokeWidth: 1 }}
                  content={<ChartTip unit="created" format={shortDay} />}
                />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke={C.series}
                  strokeWidth={2}
                  fill={C.series}
                  fillOpacity={0.1}
                  dot={false}
                  activeDot={{ r: 5, fill: C.series, stroke: '#ffffff', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>

            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-gray-600">View data table</summary>
              <div className="mt-2 max-h-48 overflow-y-auto border rounded-lg">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-left text-gray-500 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 font-medium">Day</th>
                      <th className="px-3 py-2 font-medium text-right">Tickets created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.daily.map((d) => (
                      <tr key={d.day}>
                        <td className="px-3 py-1.5">{shortDay(d.day)}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{d.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </Card>

          {/* Breakdowns */}
          <div className="grid lg:grid-cols-3 gap-5">
            <BarCard title="By status" data={withLabels(data.byStatus)} />
            <BarCard title="By priority" data={withLabels(data.byPriority)} />
            <BarCard title="By category" data={withLabels(data.byCategory)} />
          </div>

          {/* Agent performance */}
          <Card title="Agent performance" subtitle="Tickets assigned to each agent, created in this period">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-gray-500">
                  <tr className="border-b">
                    <th className="py-2 pr-4 font-medium">Agent</th>
                    <th className="py-2 px-4 font-medium text-right">Active</th>
                    <th className="py-2 px-4 font-medium text-right">Resolved</th>
                    <th className="py-2 px-4 font-medium text-right">Overdue</th>
                    <th className="py-2 pl-4 font-medium text-right">Avg resolution</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.agents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-gray-500">
                        No agents yet.
                      </td>
                    </tr>
                  ) : (
                    data.agents.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 pr-4 font-medium">
                          {a.name}
                          {!a.is_active && <span className="ml-2 text-xs text-gray-400">(inactive)</span>}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums">{a.active}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">{a.resolved}</td>
                        <td
                          className="py-2.5 px-4 text-right tabular-nums"
                          style={a.overdue > 0 ? { color: C.critical, fontWeight: 600 } : undefined}
                        >
                          {a.overdue}
                        </td>
                        <td className="py-2.5 pl-4 text-right tabular-nums">{formatHours(a.avg_resolution_hours)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <p className="text-xs text-gray-400">
            Resolution time and SLA figures count tickets that were marked Resolved. SLA is met when a ticket is resolved
            before its due time.
          </p>
        </div>
      )}
    </div>
  );
}