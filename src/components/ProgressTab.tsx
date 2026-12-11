import React, { useMemo, useState } from 'react';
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
} from 'recharts';
import {
  BellRing,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  History,
  Plus,
  Ruler,
  Scale,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  FEELING_LABELS,
  type BodyMetric,
  type ReassessmentMonths,
  type UserProfile,
  type WorkoutLog,
} from '../types/gym';
import {
  computeReassessmentStatus,
  deleteBodyMetric,
  deleteWorkoutLog,
  formatDateKeyBr,
  formatShortDateBr,
  getTodayDateKey,
  saveBodyMetric,
  updateReassessmentMonths,
  type TrainingStats,
} from '../lib/gymService';

interface ProgressTabProps {
  uid: string;
  profile: UserProfile;
  logs: WorkoutLog[];
  metrics: BodyMetric[];
  stats: TrainingStats;
  isDark?: boolean;
}

type ChartKey = 'weightKg' | 'muscleMassKg' | 'bodyFatPct' | 'waistCm' | 'volume';

export function ProgressTab({ uid, profile, logs, metrics, stats, isDark = false }: ProgressTabProps) {
  const [activeChart, setActiveChart] = useState<ChartKey>('weightKg');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [updatingInterval, setUpdatingInterval] = useState(false);

  // Anthropometric assessment form state
  const [showMetricModal, setShowMetricModal] = useState(false);
  const [mDate, setMDate] = useState(getTodayDateKey());
  const [mWeight, setMWeight] = useState(74);
  const [mHeight, setMHeight] = useState(profile.heightCm || 175);
  const [mFat, setMFat] = useState(18);
  const [mMuscle, setMMuscle] = useState(35);
  const [mChest, setMChest] = useState(96);
  const [mWaist, setMWaist] = useState(82);
  const [mHip, setMHip] = useState(98);
  const [mArm, setMArm] = useState(34);
  const [mThigh, setMThigh] = useState(56);
  const [mCalf, setMCalf] = useState(37);
  const [mNotes, setMNotes] = useState('');
  const [savingMetric, setSavingMetric] = useState(false);

  const intervalMonths: ReassessmentMonths =
    profile.reassessmentMonths === 1 || profile.reassessmentMonths === 6
      ? profile.reassessmentMonths
      : 3;

  const sortedMetricsAsc = useMemo(
    () => [...metrics].sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    [metrics],
  );

  const latestMetric = sortedMetricsAsc[sortedMetricsAsc.length - 1] || null;
  const firstMetric = sortedMetricsAsc[0] || null;

  const reassessment = useMemo(
    () => computeReassessmentStatus(metrics, intervalMonths),
    [metrics, intervalMonths],
  );

  const calcDelta = (latestVal?: number, firstVal?: number): number | null => {
    if (
      sortedMetricsAsc.length < 2 ||
      typeof latestVal !== 'number' ||
      typeof firstVal !== 'number'
    ) {
      return null;
    }
    return Number((latestVal - firstVal).toFixed(1));
  };

  const weightDelta = calcDelta(latestMetric?.weightKg, firstMetric?.weightKg);
  const muscleDelta = calcDelta(latestMetric?.muscleMassKg, firstMetric?.muscleMassKg);
  const fatDelta = calcDelta(latestMetric?.bodyFatPct, firstMetric?.bodyFatPct);

  const effectiveHeight = latestMetric?.heightCm || profile.heightCm || 175;
  const latestBmi =
    latestMetric && effectiveHeight >= 100
      ? Number((latestMetric.weightKg / ((effectiveHeight / 100) * (effectiveHeight / 100))).toFixed(1))
      : null;

  const bodyChartData = useMemo(
    () =>
      sortedMetricsAsc.map((m) => ({
        label: formatShortDateBr(m.dateKey),
        dateFull: formatDateKeyBr(m.dateKey),
        weightKg: m.weightKg,
        muscleMassKg: m.muscleMassKg,
        bodyFatPct: m.bodyFatPct,
        waistCm: m.waistCm,
      })),
    [sortedMetricsAsc],
  );

  const volumeChartData = useMemo(
    () =>
      [...logs]
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
        .slice(-12)
        .map((l) => ({
          label: formatShortDateBr(l.dateKey),
          treino: `Treino ${l.workoutCode}`,
          volume: Math.round(l.totalVolumeKg),
          duration: l.durationMinutes,
        })),
    [logs],
  );

  const openNewMetric = () => {
    setMDate(getTodayDateKey());
    setMHeight(latestMetric?.heightCm || profile.heightCm || 175);
    if (latestMetric) {
      setMWeight(latestMetric.weightKg);
      setMFat(latestMetric.bodyFatPct);
      setMMuscle(latestMetric.muscleMassKg);
      setMChest(latestMetric.chestCm ?? 96);
      setMWaist(latestMetric.waistCm);
      setMHip(latestMetric.hipCm ?? 98);
      setMArm(latestMetric.armCm ?? 34);
      setMThigh(latestMetric.thighCm ?? 56);
      setMCalf(latestMetric.calfCm ?? 37);
    }
    setMNotes('');
    setShowMetricModal(true);
  };

  const handleSaveMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMetric(true);
    try {
      await saveBodyMetric(uid, null, {
        dateKey: mDate,
        weightKg: mWeight,
        heightCm: mHeight,
        bodyFatPct: mFat,
        muscleMassKg: mMuscle,
        chestCm: mChest,
        waistCm: mWaist,
        hipCm: mHip,
        armCm: mArm,
        thighCm: mThigh,
        calfCm: mCalf,
        notes: mNotes,
      });
      setShowMetricModal(false);
    } finally {
      setSavingMetric(false);
    }
  };

  const handleSelectInterval = async (months: ReassessmentMonths) => {
    if (updatingInterval || months === intervalMonths) return;
    setUpdatingInterval(true);
    try {
      await updateReassessmentMonths(uid, months);
    } finally {
      setUpdatingInterval(false);
    }
  };

  const chartMeta: Record<ChartKey, { title: string; unit: string; color: string }> = {
    weightKg: { title: 'Peso corporal', unit: 'kg', color: isDark ? '#F4F4F5' : '#111317' },
    muscleMassKg: { title: 'Massa muscular', unit: 'kg', color: '#0D9488' },
    bodyFatPct: { title: 'Percentual de gordura', unit: '%', color: '#D94618' },
    waistCm: { title: 'Circunferência de cintura', unit: 'cm', color: '#0D9488' },
    volume: { title: 'Volume por treino', unit: 'kg', color: '#D94618' },
  };

  const gridStroke = isDark ? '#27272A' : '#F4F4F5';
  const axisTickColor = isDark ? '#A1A1AA' : '#71717A';

  const anthropometricCards = [
    {
      label: 'Altura',
      value: `${effectiveHeight} cm`,
      delta: null as number | null,
      unit: 'cm',
    },
    {
      label: 'IMC atual',
      value: latestBmi !== null ? `${latestBmi}` : '—',
      delta: null as number | null,
      unit: '',
    },
    {
      label: 'Peito / Tórax',
      value: latestMetric?.chestCm ? `${latestMetric.chestCm} cm` : '—',
      delta: calcDelta(latestMetric?.chestCm, firstMetric?.chestCm),
      unit: 'cm',
    },
    {
      label: 'Cintura',
      value: latestMetric ? `${latestMetric.waistCm} cm` : '—',
      delta: calcDelta(latestMetric?.waistCm, firstMetric?.waistCm),
      unit: 'cm',
    },
    {
      label: 'Quadril',
      value: latestMetric?.hipCm ? `${latestMetric.hipCm} cm` : '—',
      delta: calcDelta(latestMetric?.hipCm, firstMetric?.hipCm),
      unit: 'cm',
    },
    {
      label: 'Braço',
      value: latestMetric?.armCm ? `${latestMetric.armCm} cm` : '—',
      delta: calcDelta(latestMetric?.armCm, firstMetric?.armCm),
      unit: 'cm',
    },
    {
      label: 'Coxa',
      value: latestMetric?.thighCm ? `${latestMetric.thighCm} cm` : '—',
      delta: calcDelta(latestMetric?.thighCm, firstMetric?.thighCm),
      unit: 'cm',
    },
    {
      label: 'Panturrilha',
      value: latestMetric?.calfCm ? `${latestMetric.calfCm} cm` : '—',
      delta: calcDelta(latestMetric?.calfCm, firstMetric?.calfCm),
      unit: 'cm',
    },
  ];

  return (
    <div className="space-y-6 lg:space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Evolução física e antropometria
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111317] dark:text-zinc-100 tracking-tight mt-0.5">
            Progresso e medidas
          </h1>
        </div>
        <button
          type="button"
          onClick={openNewMetric}
          className="min-h-[46px] px-5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Registrar avaliação
        </button>
      </div>

      {/* Periodic Reassessment Reminder & 1 / 3 / 6 Months Selector */}
      {profile.reassessmentAlertsEnabled !== false && (
        <section
          className={`rounded-3xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
            reassessment.status === 'overdue'
              ? 'bg-orange-50/80 dark:bg-orange-950/30 border-[#D94618]/40'
              : reassessment.status === 'due_soon'
                ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700/60'
                : 'bg-white dark:bg-[#14171E] border-zinc-200/90 dark:border-zinc-800'
          }`}
        >
          <div className="flex items-start gap-3.5">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                reassessment.status === 'overdue' || reassessment.status === 'due_soon'
                  ? 'bg-[#D94618] text-white'
                  : 'bg-[#111317] dark:bg-zinc-800 text-white'
              }`}
            >
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100">
                {reassessment.status === 'no_data'
                  ? `Avaliação periódica (${intervalMonths} ${intervalMonths === 1 ? 'mês' : 'meses'})`
                  : reassessment.status === 'overdue'
                    ? `Hora da sua reavaliação de ${intervalMonths} ${intervalMonths === 1 ? 'mês' : 'meses'}!`
                    : reassessment.status === 'due_soon'
                      ? `Sua reavaliação vence em ${reassessment.daysUntilNext} ${reassessment.daysUntilNext === 1 ? 'dia' : 'dias'}`
                      : `Próxima avaliação física em ${formatDateKeyBr(reassessment.nextDateKey || '')}`}
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                {reassessment.status === 'no_data'
                  ? 'Registre sua primeira medição antropométrica para ativar o lembrete automático de evolução.'
                  : reassessment.status === 'overdue'
                    ? `Última medição em ${formatDateKeyBr(reassessment.lastDateKey || '')}. Atualize suas medidas para comparar a evolução.`
                    : `Última avaliação em ${formatDateKeyBr(reassessment.lastDateKey || '')} · Faltam ${reassessment.daysUntilNext} dias para o próximo ciclo.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div
              className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-[#0B0D11] rounded-xl"
              role="group"
              aria-label="Intervalo de aviso de avaliação"
            >
              {([1, 3, 6] as ReassessmentMonths[]).map((months) => (
                <button
                  key={months}
                  type="button"
                  disabled={updatingInterval}
                  onClick={() => handleSelectInterval(months)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    intervalMonths === months
                      ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100'
                  }`}
                >
                  {months} {months === 1 ? 'mês' : 'meses'}
                </button>
              ))}
            </div>
            {(reassessment.status === 'overdue' ||
              reassessment.status === 'due_soon' ||
              reassessment.status === 'no_data') && (
              <button
                type="button"
                onClick={openNewMetric}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                Medir agora
              </button>
            )}
          </div>
        </section>
      )}

      {/* Physical Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
        <div className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Peso atual</p>
          <p className="font-display text-2xl font-bold text-[#111317] dark:text-zinc-100 tabular-nums mt-1">
            {latestMetric ? `${latestMetric.weightKg} kg` : '—'}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
            {weightDelta !== null
              ? `${weightDelta > 0 ? '+' : ''}${weightDelta} kg no período`
              : 'Sem comparativo'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Massa muscular</p>
          <p className="font-display text-2xl font-bold text-[#111317] dark:text-zinc-100 tabular-nums mt-1">
            {latestMetric ? `${latestMetric.muscleMassKg} kg` : '—'}
          </p>
          <p className="text-xs text-[#0D9488] mt-0.5 tabular-nums">
            {muscleDelta !== null
              ? `${muscleDelta > 0 ? '+' : ''}${muscleDelta} kg de variação`
              : 'Registre 2 avaliações'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Gordura corporal</p>
          <p className="font-display text-2xl font-bold text-[#111317] dark:text-zinc-100 tabular-nums mt-1">
            {latestMetric ? `${latestMetric.bodyFatPct}%` : '—'}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
            {fatDelta !== null
              ? `${fatDelta > 0 ? '+' : ''}${fatDelta}% no período`
              : 'Cintura: ' + (latestMetric ? `${latestMetric.waistCm} cm` : '—')}
          </p>
        </div>

        <div className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Total de dias treinados</p>
          <p className="font-display text-2xl font-bold text-[#111317] dark:text-zinc-100 tabular-nums mt-1">
            {stats.totalDaysTrained}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
            {Math.floor(stats.totalMinutes / 60)}h {stats.totalMinutes % 60}min acumulados
          </p>
        </div>
      </div>

      {/* Anthropometric Body Parts Grid */}
      <section className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5">
            <Ruler className="w-4 h-4 text-[#D94618]" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100">
                Dados antropométricos e medidas corporais
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {latestMetric
                  ? `Última avaliação em ${formatDateKeyBr(latestMetric.dateKey)}`
                  : 'Registre suas medidas corporais para acompanhar cada parte do corpo.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openNewMetric}
            className="text-xs font-medium text-[#D94618] hover:underline self-start sm:self-center cursor-pointer whitespace-nowrap"
          >
            Atualizar medidas
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
          {anthropometricCards.map((item) => (
            <div
              key={item.label}
              className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/70 dark:border-zinc-800 p-3.5"
            >
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{item.label}</p>
              <p className="font-mono text-base sm:text-lg font-bold text-[#111317] dark:text-zinc-100 tabular-nums mt-0.5">
                {item.value}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                {item.delta !== null
                  ? `${item.delta > 0 ? '+' : ''}${item.delta} ${item.unit}`
                  : 'Referência'}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Main Layout: Charts + Current Week Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Interactive Evolution Chart */}
        <section className="lg:col-span-8 bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100">
                Gráfico de evolução física
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {chartMeta[activeChart].title} ({chartMeta[activeChart].unit})
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 dark:bg-[#0B0D11] rounded-xl">
              {(
                [
                  { key: 'weightKg', label: 'Peso' },
                  { key: 'muscleMassKg', label: 'Massa' },
                  { key: 'bodyFatPct', label: '% Gord.' },
                  { key: 'waistCm', label: 'Cintura' },
                  { key: 'volume', label: 'Volume' },
                ] as { key: ChartKey; label: string }[]
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveChart(item.key)}
                  className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeChart === item.key
                      ? 'bg-white dark:bg-[#1B1F29] text-[#111317] dark:text-zinc-100 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {activeChart === 'volume' ? (
            volumeChartData.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center text-center px-4">
                <TrendingUp className="w-7 h-7 text-zinc-300 dark:text-zinc-600 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                  Sem sessões registradas ainda
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Conclua seu primeiro treino para acompanhar a evolução de volume levantado.
                </p>
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={volumeChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: axisTickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: axisTickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111317',
                        border: isDark ? '1px solid #27272A' : 'none',
                        borderRadius: '12px',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                      formatter={(val) => [
                        `${Number(val ?? 0).toLocaleString('pt-BR')} kg`,
                        'Volume',
                      ]}
                    />
                    <Bar dataKey="volume" fill="#D94618" radius={[8, 8, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )
          ) : bodyChartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center px-4">
              <Scale className="w-7 h-7 text-zinc-300 dark:text-zinc-600 mb-2" />
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                Nenhuma avaliação física registrada
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 mb-4 max-w-sm">
                Registre seu peso, altura, gordura, massa muscular e circunferências para gerar os
                gráficos de evolução.
              </p>
              <button
                type="button"
                onClick={openNewMetric}
                className="min-h-[42px] px-4 rounded-xl bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] text-xs font-medium cursor-pointer"
              >
                Registrar primeira avaliação
              </button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={bodyChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="metricFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={chartMeta[activeChart].color} stopOpacity={0.22} />
                      <stop offset="95%" stopColor={chartMeta[activeChart].color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: axisTickColor }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: axisTickColor }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111317',
                      border: isDark ? '1px solid #27272A' : 'none',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                    formatter={(val) => [
                      `${Number(val ?? 0)} ${chartMeta[activeChart].unit}`,
                      chartMeta[activeChart].title,
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey={activeChart}
                    stroke={chartMeta[activeChart].color}
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#metricFill)"
                    dot={{
                      r: 4,
                      fill: chartMeta[activeChart].color,
                      strokeWidth: 2,
                      stroke: isDark ? '#14171E' : '#fff',
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Current Week Attendance Calendar ONLY (Seg–Dom) */}
        <section className="lg:col-span-4 bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-4 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100">
                Calendário da semana
              </h2>
              <Calendar className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4 tabular-nums">
              Semana atual ({stats.currentWeekRangeLabel}) · {stats.weekDaysTrained}/
              {stats.weeklyGoalDays} dias da meta
            </p>

            <div className="grid grid-cols-7 gap-1.5">
              {stats.currentWeekDays.map((day) => (
                <div
                  key={day.dateKey}
                  title={`${day.weekdayLabel} (${formatDateKeyBr(day.dateKey)})${day.trained ? ' — Treinado' : ''}`}
                  className={`rounded-xl py-3 flex flex-col items-center justify-center text-xs font-mono tabular-nums ${
                    day.trained
                      ? 'bg-[#0D9488] text-white font-semibold'
                      : day.isToday
                        ? 'bg-[#D94618]/12 dark:bg-[#D94618]/20 text-[#D94618] border border-[#D94618]/40 font-semibold'
                        : 'bg-zinc-100 dark:bg-[#1B1F29] text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  <span className="text-[10px] opacity-80 leading-none">{day.weekdayShort}</span>
                  <span className="mt-1.5 leading-none">{day.dayNum}</span>
                  <span className="mt-1.5 h-3.5 flex items-center justify-center text-[10px]">
                    {day.trained ? day.workoutCode || <Check className="w-3 h-3" /> : '·'}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/70 dark:border-zinc-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-600 dark:text-zinc-400">Frequência semanal</span>
                <span className="font-mono font-semibold text-[#111317] dark:text-zinc-100 tabular-nums">
                  {stats.weeklyCompletionPct}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0D9488] transition-all duration-300"
                  style={{ width: `${stats.weeklyCompletionPct}%` }}
                />
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {stats.weekDaysTrained >= stats.weeklyGoalDays
                  ? 'Meta semanal atingida! Excelente constância.'
                  : `Faltam ${Math.max(0, stats.weeklyGoalDays - stats.weekDaysTrained)} ${
                      stats.weeklyGoalDays - stats.weekDaysTrained === 1 ? 'treino' : 'treinos'
                    } para bater sua meta desta semana.`}
              </p>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Meta: {stats.weeklyGoalDays} dias/sem</span>
            <span className="font-mono font-semibold text-[#111317] dark:text-zinc-100 tabular-nums">
              Sequência: {stats.currentStreakDays}d
            </span>
          </div>
        </section>
      </div>

      {/* Body Metrics History Table */}
      {metrics.length > 0 && (
        <section className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-4 sm:p-6">
          <div className="flex items-center justify-between mb-3 sm:mb-4">
            <h2 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100">
              Histórico de avaliações antropométricas
            </h2>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              {metrics.length} registros
            </span>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {metrics.map((m) => (
              <div key={m.id} className="py-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111317] dark:text-zinc-100 tabular-nums">
                    {formatDateKeyBr(m.dateKey)}
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 tabular-nums mt-0.5 leading-relaxed">
                    Peso {m.weightKg} kg
                    {m.heightCm ? ` · Altura ${m.heightCm} cm` : ''}
                    {` · Massa ${m.muscleMassKg} kg · Gordura ${m.bodyFatPct}%`}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5 leading-relaxed">
                    Cintura {m.waistCm} cm
                    {m.chestCm ? ` · Peito ${m.chestCm} cm` : ''}
                    {m.hipCm ? ` · Quadril ${m.hipCm} cm` : ''}
                    {m.armCm ? ` · Braço ${m.armCm} cm` : ''}
                    {m.thighCm ? ` · Coxa ${m.thighCm} cm` : ''}
                    {m.calfCm ? ` · Panturrilha ${m.calfCm} cm` : ''}
                  </p>
                  {m.notes && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">{m.notes}</p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={`Remover medição de ${formatDateKeyBr(m.dateKey)}`}
                  onClick={() => deleteBodyMetric(uid, m.id)}
                  className="shrink-0 min-w-[40px] min-h-[40px] rounded-xl text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Workout & Exercise History */}
      <section className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-3 sm:mb-4">
          <div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100">
              Histórico de exercícios e treinos
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Contabiliza automaticamente seus dias treinados e atualiza o rodízio diário.
            </p>
          </div>
          <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
            {logs.length} sessões
          </span>
        </div>

        {logs.length === 0 ? (
          <div className="py-10 text-center">
            <History className="w-7 h-7 text-zinc-300 dark:text-zinc-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
              Seu histórico está vazio
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Abra uma ficha na aba Treinos e clique em &ldquo;Finalizar e registrar treino&rdquo;.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {logs.map((log) => {
              const expanded = expandedLogId === log.id;
              return (
                <div key={log.id} className="py-4">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setExpandedLogId(expanded ? null : log.id)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                        <span className="font-mono font-semibold text-[#D94618]">
                          Treino {log.workoutCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateKeyBr(log.dateKey)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{log.durationMinutes} min</span>
                        <span aria-hidden="true">·</span>
                        <span>{FEELING_LABELS[log.feeling]}</span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100 mt-0.5">
                        {log.workoutTitle}
                      </h3>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums mt-0.5">
                        {log.completedExercises} exercícios · {log.totalSets} séries · Volume{' '}
                        {Math.round(log.totalVolumeKg).toLocaleString('pt-BR')} kg
                      </p>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={expanded ? 'Ocultar exercícios' : 'Ver exercícios'}
                        onClick={() => setExpandedLogId(expanded ? null : log.id)}
                        className="min-w-[40px] min-h-[40px] rounded-xl text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                      >
                        {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        aria-label="Excluir registro do histórico"
                        onClick={() => deleteWorkoutLog(uid, log.id)}
                        className="min-w-[40px] min-h-[40px] rounded-xl text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {expanded && log.exerciseSummary && (
                    <div className="mt-3 p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      <p className="font-medium text-[#111317] dark:text-zinc-100 mb-1">
                        Resumo dos exercícios feitos:
                      </p>
                      <p>{log.exerciseSummary}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Register Anthropometric Assessment Sheet / Modal */}
      {showMetricModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowMetricModal(false)}
        >
          <div
            className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#14171E] dark:border dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display text-lg sm:text-xl font-semibold text-[#111317] dark:text-zinc-100">
                  Nova avaliação antropométrica
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Composição corporal + medidas das partes do corpo.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setShowMetricModal(false)}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-100 dark:bg-[#1B1F29] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMetric} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Data da avaliação
                </label>
                <input
                  type="date"
                  required
                  value={mDate}
                  onChange={(e) => setMDate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Peso (kg)
                  </label>
                  <input
                    type="number"
                    required
                    min={25}
                    max={300}
                    step={0.1}
                    value={mWeight}
                    onChange={(e) => setMWeight(Number(e.target.value) || 70)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Altura (cm)
                  </label>
                  <input
                    type="number"
                    required
                    min={100}
                    max={250}
                    step={0.5}
                    value={mHeight}
                    onChange={(e) => setMHeight(Number(e.target.value) || 175)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Massa muscular (kg)
                  </label>
                  <input
                    type="number"
                    required
                    min={15}
                    max={150}
                    step={0.1}
                    value={mMuscle}
                    onChange={(e) => setMMuscle(Number(e.target.value) || 32)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Gordura corporal (%)
                  </label>
                  <input
                    type="number"
                    required
                    min={3}
                    max={65}
                    step={0.1}
                    value={mFat}
                    onChange={(e) => setMFat(Number(e.target.value) || 18)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100 mb-3">
                  Circunferências corporais (cm)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {[
                    { label: 'Peito / Tórax', val: mChest, set: setMChest, min: 40, max: 200, fb: 96 },
                    { label: 'Cintura', val: mWaist, set: setMWaist, min: 40, max: 200, fb: 82 },
                    { label: 'Quadril', val: mHip, set: setMHip, min: 40, max: 200, fb: 98 },
                    { label: 'Braço', val: mArm, set: setMArm, min: 15, max: 80, fb: 34 },
                    { label: 'Coxa', val: mThigh, set: setMThigh, min: 25, max: 120, fb: 56 },
                    { label: 'Panturrilha', val: mCalf, set: setMCalf, min: 15, max: 80, fb: 37 },
                  ].map((field) => (
                    <div key={field.label}>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        {field.label}
                      </label>
                      <input
                        type="number"
                        required
                        min={field.min}
                        max={field.max}
                        step={0.5}
                        value={field.val}
                        onChange={(e) => field.set(Number(e.target.value) || field.fb)}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 font-mono tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Observações, dores ou comorbidades extras (opcional — usado pela IA)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={mNotes}
                  onChange={(e) => setMNotes(e.target.value)}
                  placeholder="Ex.: Desconforto no joelho esquerdo, pressão controlada ou avaliação em jejum"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                />
              </div>

              <button
                type="submit"
                disabled={savingMetric}
                className="w-full min-h-[48px] rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium cursor-pointer disabled:opacity-60"
              >
                {savingMetric ? 'Salvando avaliação...' : 'Salvar avaliação antropométrica'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
