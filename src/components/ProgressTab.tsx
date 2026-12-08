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
  Calendar,
  ChevronDown,
  ChevronUp,
  History,
  Plus,
  Scale,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { FEELING_LABELS, type BodyMetric, type WorkoutLog } from '../types/gym';
import {
  deleteBodyMetric,
  deleteWorkoutLog,
  formatDateKeyBr,
  formatShortDateBr,
  getTodayDateKey,
  saveBodyMetric,
  type TrainingStats,
} from '../lib/gymService';

interface ProgressTabProps {
  uid: string;
  logs: WorkoutLog[];
  metrics: BodyMetric[];
  stats: TrainingStats;
}

type ChartKey = 'weightKg' | 'muscleMassKg' | 'bodyFatPct' | 'volume';

export function ProgressTab({ uid, logs, metrics, stats }: ProgressTabProps) {
  const [activeChart, setActiveChart] = useState<ChartKey>('weightKg');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  // Body metric form state
  const [showMetricModal, setShowMetricModal] = useState(false);
  const [mDate, setMDate] = useState(getTodayDateKey());
  const [mWeight, setMWeight] = useState(74);
  const [mFat, setMFat] = useState(18);
  const [mMuscle, setMMuscle] = useState(35);
  const [mWaist, setMWaist] = useState(82);
  const [mNotes, setMNotes] = useState('');
  const [savingMetric, setSavingMetric] = useState(false);

  const sortedMetricsAsc = useMemo(
    () => [...metrics].sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    [metrics],
  );

  const latestMetric = sortedMetricsAsc[sortedMetricsAsc.length - 1] || null;
  const firstMetric = sortedMetricsAsc[0] || null;

  const weightDelta =
    latestMetric && firstMetric && sortedMetricsAsc.length > 1
      ? Number((latestMetric.weightKg - firstMetric.weightKg).toFixed(1))
      : null;

  const muscleDelta =
    latestMetric && firstMetric && sortedMetricsAsc.length > 1
      ? Number((latestMetric.muscleMassKg - firstMetric.muscleMassKg).toFixed(1))
      : null;

  const fatDelta =
    latestMetric && firstMetric && sortedMetricsAsc.length > 1
      ? Number((latestMetric.bodyFatPct - firstMetric.bodyFatPct).toFixed(1))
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
    if (latestMetric) {
      setMWeight(latestMetric.weightKg);
      setMFat(latestMetric.bodyFatPct);
      setMMuscle(latestMetric.muscleMassKg);
      setMWaist(latestMetric.waistCm);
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
        bodyFatPct: mFat,
        muscleMassKg: mMuscle,
        waistCm: mWaist,
        notes: mNotes,
      });
      setShowMetricModal(false);
    } finally {
      setSavingMetric(false);
    }
  };

  const chartMeta: Record<ChartKey, { title: string; unit: string; color: string }> = {
    weightKg: { title: 'Peso corporal', unit: 'kg', color: '#111317' },
    muscleMassKg: { title: 'Massa muscular', unit: 'kg', color: '#0D9488' },
    bodyFatPct: { title: 'Percentual de gordura', unit: '%', color: '#D94618' },
    volume: { title: 'Volume por treino', unit: 'kg', color: '#D94618' },
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-zinc-500">Evolução física e consistência</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111317] tracking-tight mt-0.5">
            Progresso e histórico
          </h1>
        </div>
        <button
          type="button"
          onClick={openNewMetric}
          className="min-h-[46px] px-5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Registrar medidas
        </button>
      </div>

      {/* Physical Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-zinc-200/90 p-4">
          <p className="text-xs text-zinc-500">Peso atual</p>
          <p className="font-display text-2xl font-bold text-[#111317] tabular-nums mt-1">
            {latestMetric ? `${latestMetric.weightKg} kg` : '—'}
          </p>
          <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
            {weightDelta !== null
              ? `${weightDelta > 0 ? '+' : ''}${weightDelta} kg no período`
              : 'Sem comparativo'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-zinc-200/90 p-4">
          <p className="text-xs text-zinc-500">Massa muscular</p>
          <p className="font-display text-2xl font-bold text-[#111317] tabular-nums mt-1">
            {latestMetric ? `${latestMetric.muscleMassKg} kg` : '—'}
          </p>
          <p className="text-xs text-[#0D9488] mt-0.5 tabular-nums">
            {muscleDelta !== null
              ? `${muscleDelta > 0 ? '+' : ''}${muscleDelta} kg de variação`
              : 'Registre 2 avaliações'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-zinc-200/90 p-4">
          <p className="text-xs text-zinc-500">Gordura corporal</p>
          <p className="font-display text-2xl font-bold text-[#111317] tabular-nums mt-1">
            {latestMetric ? `${latestMetric.bodyFatPct}%` : '—'}
          </p>
          <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
            {fatDelta !== null ? `${fatDelta > 0 ? '+' : ''}${fatDelta}% no período` : 'Cintura: ' + (latestMetric ? `${latestMetric.waistCm} cm` : '—')}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-zinc-200/90 p-4">
          <p className="text-xs text-zinc-500">Total de dias treinados</p>
          <p className="font-display text-2xl font-bold text-[#111317] tabular-nums mt-1">
            {stats.totalDaysTrained}
          </p>
          <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
            {Math.round(stats.totalMinutes / 60)}h {stats.totalMinutes % 60}min acumulados
          </p>
        </div>
      </div>

      {/* Main Layout: Charts + 28-Day Attendance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Interactive Evolution Chart */}
        <section className="lg:col-span-8 bg-white rounded-3xl border border-zinc-200/90 p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#111317]">
                Gráfico de evolução física
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {chartMeta[activeChart].title} ({chartMeta[activeChart].unit})
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-xl">
              {(
                [
                  { key: 'weightKg', label: 'Peso' },
                  { key: 'muscleMassKg', label: 'Massa' },
                  { key: 'bodyFatPct', label: '% Gordura' },
                  { key: 'volume', label: 'Volume' },
                ] as { key: ChartKey; label: string }[]
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveChart(item.key)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeChart === item.key
                      ? 'bg-white text-[#111317] shadow-xs'
                      : 'text-zinc-600 hover:text-[#111317]'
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
                <TrendingUp className="w-7 h-7 text-zinc-300 mb-2" />
                <p className="text-sm font-medium text-zinc-700">Sem sessões registradas ainda</p>
                <p className="text-xs text-zinc-500 mt-1">
                  Conclua seu primeiro treino para acompanhar a evolução de volume levantado.
                </p>
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={volumeChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F4F4F5" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#71717A' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#71717A' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111317',
                        border: 'none',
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
              <Scale className="w-7 h-7 text-zinc-300 mb-2" />
              <p className="text-sm font-medium text-zinc-700">Nenhuma avaliação física registrada</p>
              <p className="text-xs text-zinc-500 mt-1 mb-4 max-w-sm">
                Registre seu peso, percentual de gordura e massa muscular para gerar automaticamente os gráficos de evolução.
              </p>
              <button
                type="button"
                onClick={openNewMetric}
                className="min-h-[42px] px-4 rounded-xl bg-[#111317] text-white text-xs font-medium cursor-pointer"
              >
                Registrar primeira medida
              </button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={bodyChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="metricFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={chartMeta[activeChart].color} stopOpacity={0.2} />
                      <stop offset="95%" stopColor={chartMeta[activeChart].color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F4F4F5" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#71717A' }} axisLine={false} tickLine={false} />
                  <YAxis
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#71717A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111317',
                      border: 'none',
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
                    dot={{ r: 4, fill: chartMeta[activeChart].color, strokeWidth: 2, stroke: '#fff' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* 28-Day Trained Days Calendar */}
        <section className="lg:col-span-4 bg-white rounded-3xl border border-zinc-200/90 p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h2 className="font-display text-lg font-semibold text-[#111317]">
                Calendário (28 dias)
              </h2>
              <Calendar className="w-4 h-4 text-zinc-400" />
            </div>
            <p className="text-xs text-zinc-500 mb-4 tabular-nums">
              {stats.last28Days.filter((d) => d.trained).length} dias treinados nas últimas 4 semanas
            </p>

            <div className="grid grid-cols-7 gap-2">
              {stats.last28Days.map((day) => (
                <div
                  key={day.dateKey}
                  title={`${formatDateKeyBr(day.dateKey)}${day.trained ? ' — Treinado' : ''}`}
                  className={`aspect-square rounded-xl flex flex-col items-center justify-center text-xs font-mono tabular-nums ${
                    day.trained
                      ? 'bg-[#0D9488] text-white font-semibold'
                      : day.isToday
                        ? 'bg-[#D94618]/12 text-[#D94618] border border-[#D94618]/40 font-semibold'
                        : 'bg-zinc-100 text-zinc-500'
                  }`}
                >
                  <span className="text-[9px] opacity-75 leading-none">{day.weekdayShort}</span>
                  <span className="mt-0.5 leading-none">{day.dayNum}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-500">
            <span>Meta semanal: {stats.weeklyGoalDays} dias</span>
            <span className="font-mono font-semibold text-[#111317] tabular-nums">
              Sequência: {stats.currentStreakDays}d
            </span>
          </div>
        </section>
      </div>

      {/* Body Metrics History Table */}
      {metrics.length > 0 && (
        <section className="bg-white rounded-3xl border border-zinc-200/90 p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-[#111317]">
              Avaliações físicas registradas
            </h2>
            <span className="text-xs text-zinc-500 tabular-nums">{metrics.length} registros</span>
          </div>
          <div className="divide-y divide-zinc-100">
            {metrics.map((m) => (
              <div
                key={m.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-medium text-[#111317] tabular-nums">
                    {formatDateKeyBr(m.dateKey)}
                  </p>
                  <p className="text-xs text-zinc-500 tabular-nums mt-0.5">
                    Peso {m.weightKg} kg · Massa muscular {m.muscleMassKg} kg · Gordura {m.bodyFatPct}% · Cintura {m.waistCm} cm
                  </p>
                  {m.notes && <p className="text-xs text-zinc-600 mt-1">{m.notes}</p>}
                </div>
                <button
                  type="button"
                  aria-label={`Remover medição de ${formatDateKeyBr(m.dateKey)}`}
                  onClick={() => deleteBodyMetric(uid, m.id)}
                  className="self-end sm:self-center min-w-[40px] min-h-[40px] rounded-xl text-zinc-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Workout & Exercise History */}
      <section className="bg-white rounded-3xl border border-zinc-200/90 p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#111317]">
              Histórico de exercícios e treinos
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Cada treino concluído contabiliza automaticamente seus dias treinados.
            </p>
          </div>
          <span className="text-xs font-mono text-zinc-500 tabular-nums">{logs.length} sessões</span>
        </div>

        {logs.length === 0 ? (
          <div className="py-10 text-center">
            <History className="w-7 h-7 text-zinc-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-zinc-700">Seu histórico está vazio</p>
            <p className="text-xs text-zinc-500 mt-1">
              Abra uma ficha na aba Treinos e clique em &ldquo;Finalizar e registrar treino&rdquo;.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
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
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 tabular-nums">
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
                      <h3 className="font-display text-base font-semibold text-[#111317] mt-0.5">
                        {log.workoutTitle}
                      </h3>
                      <p className="text-xs text-zinc-600 tabular-nums mt-0.5">
                        {log.completedExercises} exercícios · {log.totalSets} séries · Volume{' '}
                        {Math.round(log.totalVolumeKg).toLocaleString('pt-BR')} kg
                      </p>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={expanded ? 'Ocultar exercícios' : 'Ver exercícios'}
                        onClick={() => setExpandedLogId(expanded ? null : log.id)}
                        className="min-w-[40px] min-h-[40px] rounded-xl text-zinc-500 hover:bg-zinc-100 flex items-center justify-center cursor-pointer"
                      >
                        {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        aria-label="Excluir registro do histórico"
                        onClick={() => deleteWorkoutLog(uid, log.id)}
                        className="min-w-[40px] min-h-[40px] rounded-xl text-zinc-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {expanded && log.exerciseSummary && (
                    <div className="mt-3 p-3.5 rounded-2xl bg-zinc-50 text-xs text-zinc-700 leading-relaxed">
                      <p className="font-medium text-[#111317] mb-1">Resumo dos exercícios feitos:</p>
                      <p>{log.exerciseSummary}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Register Body Metric Sheet */}
      {showMetricModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowMetricModal(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-zinc-300 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-xl font-semibold text-[#111317]">
                Nova avaliação física
              </h3>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setShowMetricModal(false)}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMetric} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">Data da medição</label>
                <input
                  type="date"
                  required
                  value={mDate}
                  onChange={(e) => setMDate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">Peso (kg)</label>
                  <input
                    type="number"
                    required
                    min={25}
                    max={300}
                    step={0.1}
                    value={mWeight}
                    onChange={(e) => setMWeight(Number(e.target.value) || 70)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">Massa muscular (kg)</label>
                  <input
                    type="number"
                    required
                    min={15}
                    max={150}
                    step={0.1}
                    value={mMuscle}
                    onChange={(e) => setMMuscle(Number(e.target.value) || 32)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">Gordura corporal (%)</label>
                  <input
                    type="number"
                    required
                    min={3}
                    max={65}
                    step={0.1}
                    value={mFat}
                    onChange={(e) => setMFat(Number(e.target.value) || 18)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">Cintura (cm)</label>
                  <input
                    type="number"
                    required
                    min={40}
                    max={200}
                    step={0.5}
                    value={mWaist}
                    onChange={(e) => setMWaist(Number(e.target.value) || 82)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">Observação (opcional)</label>
                <input
                  type="text"
                  maxLength={200}
                  value={mNotes}
                  onChange={(e) => setMNotes(e.target.value)}
                  placeholder="Ex.: Bioimpedância pós-revisão de dieta"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={savingMetric}
                className="w-full min-h-[48px] rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium cursor-pointer disabled:opacity-60"
              >
                {savingMetric ? 'Salvando avaliação...' : 'Salvar no gráfico de evolução'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
