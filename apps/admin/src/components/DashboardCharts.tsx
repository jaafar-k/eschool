import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import { useChartColors } from '../hooks/useChartColors';

type TooltipPayload = { name?: string; value?: number; color?: string };

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayload[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="rounded-lg border px-2.5 py-1.5 text-xs shadow-sm"
      style={{
        background: 'var(--card-bg)',
        borderColor: 'var(--card-border)',
        color: 'var(--page-fg)',
      }}
    >
      {label != null && label !== '' && (
        <div className="mb-1 font-medium">{label}</div>
      )}
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <span
            className="inline-block size-2 rounded-sm"
            style={{ background: p.color }}
          />
          <span className="es-muted">{p.name}:</span>
          <span className="font-medium">{p.value}</span>
        </div>
      ))}
    </div>
  );
}

type NamedCount = { name: string; count: number };

export function UsersByRoleChart({ data }: { data: NamedCount[] }) {
  const colors = useChartColors();
  const total = data.reduce((s, d) => s + d.count, 0);
  if (total === 0) return null;

  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={data}
          dataKey="count"
          nameKey="name"
          innerRadius="55%"
          outerRadius="80%"
          paddingAngle={2}
          stroke="var(--card-bg)"
          strokeWidth={2}
        >
          {data.map((_, i) => (
            <Cell key={i} fill={colors.palette[i % colors.palette.length]} />
          ))}
        </Pie>
        <Tooltip content={<ChartTooltip />} />
        <Legend
          verticalAlign="bottom"
          height={28}
          iconType="circle"
          iconSize={8}
          formatter={(value) => (
            <span style={{ color: colors.muted, fontSize: 11 }}>{value}</span>
          )}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function AssignmentsBarChart({
  data,
  seriesName,
}: {
  data: NamedCount[];
  seriesName: string;
}) {
  const colors = useChartColors();
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid stroke={colors.line} strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="name"
          tick={{ fill: colors.muted, fontSize: 11 }}
          axisLine={{ stroke: colors.line }}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fill: colors.muted, fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--soft-bg)' }} />
        <Bar
          dataKey="count"
          name={seriesName}
          fill={colors.brand}
          radius={[6, 6, 0, 0]}
          maxBarSize={48}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

type AttendancePoint = {
  label: string;
  present: number;
  absent: number;
  late: number;
};

export function AttendanceTrendChart({
  data,
  labels,
}: {
  data: AttendancePoint[];
  labels: { present: string; absent: string; late: string };
}) {
  const colors = useChartColors();
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid stroke={colors.line} strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fill: colors.muted, fontSize: 10 }}
          axisLine={{ stroke: colors.line }}
          tickLine={false}
          interval="preserveStartEnd"
        />
        <YAxis
          allowDecimals={false}
          tick={{ fill: colors.muted, fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip content={<ChartTooltip />} />
        <Legend
          verticalAlign="bottom"
          height={28}
          iconType="plainline"
          formatter={(value) => (
            <span style={{ color: colors.muted, fontSize: 11 }}>{value}</span>
          )}
        />
        <Line
          type="monotone"
          dataKey="present"
          name={labels.present}
          stroke={colors.leaf}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
        />
        <Line
          type="monotone"
          dataKey="absent"
          name={labels.absent}
          stroke={colors.coral}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
        />
        <Line
          type="monotone"
          dataKey="late"
          name={labels.late}
          stroke={colors.sun}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function GradesDistributionChart({
  data,
  seriesName,
}: {
  data: NamedCount[];
  seriesName: string;
}) {
  const colors = useChartColors();
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid stroke={colors.line} strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="name"
          tick={{ fill: colors.muted, fontSize: 11 }}
          axisLine={{ stroke: colors.line }}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fill: colors.muted, fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--soft-bg)' }} />
        <Bar
          dataKey="count"
          name={seriesName}
          radius={[6, 6, 0, 0]}
          maxBarSize={40}
        >
          {data.map((_, i) => (
            <Cell key={i} fill={colors.palette[i % colors.palette.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
