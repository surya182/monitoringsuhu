import React, { useId } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TelemetryPoint } from '../../types';

interface RealtimeChartProps {
  data: TelemetryPoint[];
  tempThreshold?: number;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{
    name: string;
    value: number;
    color: string;
    dataKey: string;
  }>;
}

const CustomTooltip: React.FC<CustomTooltipProps> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-700/80 bg-slate-900/95 px-3.5 py-2.5 text-xs text-slate-100 shadow-xl backdrop-blur-md">
      <p className="mb-1.5 font-mono text-[10px] font-medium text-slate-400">{label}</p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.dataKey === 'temp' ? 'Suhu' : 'Kelembapan'}
            </span>
            <span className="font-mono font-bold tabular-nums text-white">
              {Number(entry.value).toFixed(1)}
              {entry.dataKey === 'temp' ? '°C' : '%'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

const RealtimeChart: React.FC<RealtimeChartProps> = ({ data }) => {
  const uid = useId().replace(/:/g, '');
  const tempGradId = `tempGrad-${uid}`;
  const humGradId = `humGrad-${uid}`;

  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 6, left: -24, bottom: 0 }}>
          <defs>
            <linearGradient id={tempGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id={humGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.24} />
              <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 4" stroke="#e2e8f0" vertical={false} />
          <XAxis
            dataKey="timestamp"
            stroke="#94a3b8"
            fontSize={10}
            tickLine={false}
            axisLine={false}
            minTickGap={22}
          />
          <YAxis
            stroke="#94a3b8"
            fontSize={10}
            tickLine={false}
            axisLine={false}
            domain={['auto', 'auto']}
          />
          <Tooltip content={<CustomTooltip />} />
          <Area
            type="monotone"
            dataKey="temp"
            stroke="#f43f5e"
            strokeWidth={2.2}
            fill={`url(#${tempGradId})`}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff', fill: '#f43f5e' }}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="hum"
            stroke="#0ea5e9"
            strokeWidth={2.2}
            fill={`url(#${humGradId})`}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff', fill: '#0ea5e9' }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export default RealtimeChart;
