'use client'

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

type ScorePoint = {
  label: string
  score: number
  role: string
  date: string
}

export function ScoreTrendChart({ data }: { data: ScorePoint[] }) {
  if (data.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-2xl border border-dashed border-neutral-200 bg-neutral-50/60 font-mono text-xs text-neutral-500">
        Complete an interview to see your score trend chart.
      </div>
    )
  }

  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="evilAceAreaFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--brand-primary)" stopOpacity={0.28} />
              <stop offset="95%" stopColor="var(--brand-primary)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-subtle)" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}
          />
          <YAxis
            domain={[0, 100]}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const point = payload[0]?.payload as ScorePoint | undefined
              if (!point) return null
              return (
                <div className="rounded-xl border border-neutral-200 bg-white px-3 py-2 font-mono text-xs shadow-md">
                  <p className="font-semibold text-neutral-900">{point.role}</p>
                  <p className="mt-0.5 tabular-nums text-brand">Score: {point.score}/100</p>
                </div>
              )
            }}
          />
          <Area
            type="monotone"
            dataKey="score"
            stroke="var(--brand-primary)"
            strokeWidth={2.5}
            fillOpacity={1}
            fill="url(#evilAceAreaFill)"
            activeDot={{ r: 5, fill: 'var(--brand-primary)', stroke: '#ffffff', strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

type BreakdownItem = {
  type: string
  avgScore: number
  count: number
}

export function TopicBarChart({ data }: { data: BreakdownItem[] }) {
  if (data.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-2xl border border-dashed border-neutral-200 bg-neutral-50/60 font-mono text-xs text-neutral-500">
        No scored interview categories yet.
      </div>
    )
  }

  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-subtle)" />
          <XAxis
            dataKey="type"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 10, fill: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}
          />
          <YAxis
            domain={[0, 100]}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}
          />
          <Tooltip
            cursor={{ fill: 'var(--brand-tint)' }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const row = payload[0]?.payload as BreakdownItem | undefined
              if (!row) return null
              return (
                <div className="rounded-xl border border-neutral-200 bg-white px-3 py-2 font-mono text-xs shadow-md">
                  <p className="font-semibold text-neutral-900">{row.type}</p>
                  <p className="mt-0.5 tabular-nums text-brand">
                    Avg {row.avgScore}% ({row.count} session{row.count === 1 ? '' : 's'})
                  </p>
                </div>
              )
            }}
          />
          <Bar
            dataKey="avgScore"
            fill="var(--brand-primary)"
            radius={[8, 8, 4, 4]}
            maxBarSize={42}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
