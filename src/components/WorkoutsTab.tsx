import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarCheck2,
  Check,
  ChevronRight,
  Clock,
  Flame,
  Pause,
  Play,
  RefreshCw,
  Shuffle,
  X,
} from 'lucide-react';
import { getCoverImage } from '../data/starterProgram';
import { pickNextGymQuote, type GymQuote } from '../data/gymQuotes';
import {
  DIFFICULTY_LABELS,
  type ActiveWorkoutSession,
  type SeasonProgressInfo,
  type UserProfile,
  type WorkoutPlan,
} from '../types/gym';
import {
  formatShortDateBr,
  getAthleteClassForLevel,
  getSessionStartedDateKey,
  isSessionFromToday,
  parseSessionExercises,
  type TrainingStats,
  type WorkoutRotationResult,
} from '../lib/gymService';
import { ResilientImage } from './ResilientImage';

interface WorkoutsTabProps {
  profile: UserProfile;
  rotation: WorkoutRotationResult;
  stats: TrainingStats;
  seasonProgress: SeasonProgressInfo;
  activeSession: ActiveWorkoutSession | null;
  loadingWorkouts: boolean;
  seeding: boolean;
  accessKey: number;
  onSelectWorkout: (workout: WorkoutPlan) => void;
  onDiscardActiveSession: () => Promise<void>;
  onSeedStarter: () => Promise<void>;
  onGoToPersonal: () => void;
  onGoToRodizio: () => void;
}

export function WorkoutsTab({
  profile,
  rotation,
  stats,
  seasonProgress,
  activeSession,
  loadingWorkouts,
  seeding,
  accessKey,
  onSelectWorkout,
  onDiscardActiveSession,
  onSeedStarter,
  onGoToPersonal,
  onGoToRodizio,
}: WorkoutsTabProps) {
  const firstName = profile.displayName.split(' ')[0] || 'Atleta';
  const { suggestedWorkout, orderedWorkouts, trainedToday, rotationReason } = rotation;
  const [quote, setQuote] = useState<GymQuote>(() => pickNextGymQuote());
  const lastAccessKeyRef = useRef(accessKey);
  const athleteClass = getAthleteClassForLevel(seasonProgress.currentLevel.level);

  const activeSessionWorkout = useMemo(() => {
    if (!activeSession) return null;
    return orderedWorkouts.find((w) => w.id === activeSession.workoutId) || null;
  }, [activeSession, orderedWorkouts]);

  const activeSessionIsToday = useMemo(() => {
    if (!activeSession) return false;
    return isSessionFromToday(activeSession);
  }, [activeSession]);

  const activeSessionStartedLabel = useMemo(() => {
    if (!activeSession) return '';
    return formatShortDateBr(getSessionStartedDateKey(activeSession));
  }, [activeSession]);

  const activeSessionProgress = useMemo(() => {
    if (!activeSession) return null;
    const map = parseSessionExercises(activeSession.exercisesJson);
    const values = Object.values(map);
    const completed = values.filter((v) => v.status === 'completed').length;
    const total = values.length || activeSessionWorkout?.exerciseCount || 0;
    return { completed, total };
  }, [activeSession, activeSessionWorkout]);

  useEffect(() => {
    if (accessKey !== lastAccessKeyRef.current) {
      lastAccessKeyRef.current = accessKey;
      setQuote((prev) => pickNextGymQuote(prev.id));
    }
  }, [accessKey]);

  const handleSwapQuote = () => {
    setQuote((prev) => pickNextGymQuote(prev.id));
  };

  // SVG progress ring geometry
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (stats.weeklyCompletionPct / 100) * circumference;

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Greeting & Quick Start */}
      <section aria-label="Resumo de treinos">
        <div className="flex items-center justify-between gap-3 mb-4 lg:mb-5">
          <div className="min-w-0">
            <h1 className="font-display text-2xl lg:text-3xl font-semibold text-[#111317] dark:text-zinc-100 tracking-tight truncate">
              Olá, {firstName}
            </h1>
          </div>
          {activeSessionWorkout && activeSessionIsToday ? (
            <button
              type="button"
              onClick={() => onSelectWorkout(activeSessionWorkout)}
              className="min-h-[44px] px-4 lg:px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-[0.98] text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Retomar {activeSessionWorkout.code}
            </button>
          ) : suggestedWorkout ? (
            <button
              type="button"
              onClick={() => onSelectWorkout(suggestedWorkout)}
              className="min-h-[44px] px-4 lg:px-5 py-2 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] active:scale-[0.98] text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Treino {suggestedWorkout.code}
            </button>
          ) : (
            <button
              type="button"
              onClick={onGoToRodizio}
              className="min-h-[44px] px-4 lg:px-5 py-2 rounded-xl bg-[#111317] hover:bg-[#1B1F26] dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-[#111317] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Flame className="w-4 h-4 text-[#F59E0B]" />
              Rodízio
            </button>
          )}
        </div>

        {/* Active/Paused Workout Banner (Same-Day vs Previous-Day Expired Notice) */}
        {activeSession && activeSessionWorkout && (
          <div
            className={`mb-4 rounded-2xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              activeSessionIsToday
                ? 'border-amber-400/70 dark:border-amber-600/70 bg-amber-50/90 dark:bg-amber-950/35'
                : 'border-zinc-300/90 dark:border-zinc-700 bg-zinc-100/90 dark:bg-[#1B1F29]'
            }`}
          >
            <div className="min-w-0">
              <p
                className={`text-xs font-semibold flex items-center gap-1.5 ${
                  activeSessionIsToday
                    ? 'text-amber-900 dark:text-amber-200'
                    : 'text-[#111317] dark:text-zinc-100'
                }`}
              >
                {activeSessionIsToday ? (
                  <Pause className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Clock className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                )}
                <span>
                  {activeSessionIsToday
                    ? `Treino ${activeSessionWorkout.code} pausado hoje · ${activeSessionProgress?.completed ?? 0}/${activeSessionProgress?.total ?? activeSessionWorkout.exerciseCount} exercícios concluídos`
                    : `Treino ${activeSessionWorkout.code} aberto em ${activeSessionStartedLabel} · virou o dia`}
                </span>
              </p>
              <p
                className={`text-xs mt-0.5 ${
                  activeSessionIsToday
                    ? 'text-amber-800/90 dark:text-amber-300/90'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {activeSessionIsToday ? (
                  <>
                    Feche <strong className="font-semibold">{activeSessionWorkout.title}</strong> ainda hoje para pontuar no foguinho — ou abra qualquer outra ficha normalmente.
                  </>
                ) : (
                  <>
                    Como não foi fechado no mesmo dia, concluir esta pausa não aumenta o foguinho. Você pode retomar para salvar no histórico ou iniciar qualquer ficha de hoje.
                  </>
                )}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onSelectWorkout(activeSessionWorkout)}
                className={`min-h-[42px] px-4 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  activeSessionIsToday
                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                    : 'bg-[#111317] dark:bg-zinc-100 hover:bg-[#1B1F26] dark:hover:bg-white text-white dark:text-[#111317]'
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {activeSessionIsToday ? 'Retomar treino' : 'Abrir pausado'}
              </button>
              <button
                type="button"
                aria-label="Descartar treino pausado"
                title="Descartar pausa"
                onClick={() => onDiscardActiveSession()}
                className="min-w-[42px] min-h-[42px] rounded-xl bg-white/80 dark:bg-zinc-800 hover:bg-white dark:hover:bg-zinc-700 border border-zinc-200/80 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Responsive KPI Strip: 2x2 on mobile, 4 columns on desktop */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
          {/* Meta Semanal with SVG Ring */}
          <div className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-3.5 lg:p-4 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] lg:text-xs text-zinc-500 dark:text-zinc-400">
                Frequência semanal
              </p>
              <p className="font-display text-xl lg:text-2xl font-bold text-[#111317] dark:text-zinc-100 tabular-nums mt-0.5">
                {stats.weekDaysTrained}
                <span className="text-xs font-normal text-zinc-400 dark:text-zinc-500">
                  /{stats.weeklyGoalDays}
                </span>
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">nesta semana</p>
            </div>
            <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
              <svg className="w-11 h-11 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
                <circle
                  cx="24"
                  cy="24"
                  r={radius}
                  fill="none"
                  className="stroke-zinc-200 dark:stroke-zinc-800"
                  strokeWidth="4"
                />
                <circle
                  cx="24"
                  cy="24"
                  r={radius}
                  fill="none"
                  stroke="#D94618"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                />
              </svg>
              <span className="absolute text-[10px] font-mono font-semibold text-[#111317] dark:text-zinc-100 tabular-nums">
                {stats.weeklyCompletionPct}%
              </span>
            </div>
          </div>

          {/* Total de Dias Treinados */}
          <div className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-3.5 lg:p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] lg:text-xs text-zinc-500 dark:text-zinc-400">
                Dias treinados
              </p>
              <CalendarCheck2 className="w-4 h-4 text-[#0D9488]" />
            </div>
            <p className="font-display text-xl lg:text-2xl font-bold text-[#111317] dark:text-zinc-100 tabular-nums mt-0.5">
              {stats.totalDaysTrained}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {stats.monthDaysTrained} {stats.monthDaysTrained === 1 ? 'dia' : 'dias'} no mês
            </p>
          </div>

          {/* Foguinho / Sequência */}
          <div className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-3.5 lg:p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] lg:text-xs text-zinc-500 dark:text-zinc-400">
                Foguinho ativo
              </p>
              <Flame
                className={`w-4 h-4 ${
                  stats.currentStreakDays > 0
                    ? 'text-[#D94618] fill-[#F59E0B]'
                    : 'text-zinc-400 dark:text-zinc-500'
                }`}
              />
            </div>
            <p className="font-display text-xl lg:text-2xl font-bold text-[#111317] dark:text-zinc-100 tabular-nums mt-0.5">
              {stats.currentStreakDays}
              <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400 ml-1">
                {stats.currentStreakDays === 1 ? 'dia' : 'dias'}
              </span>
            </p>
            <p
              className={`text-[11px] mt-0.5 truncate ${
                stats.foguinhoResetByInactivity
                  ? 'text-red-600 dark:text-red-400 font-medium'
                  : stats.daysSinceLastWorkout === 3
                    ? 'text-amber-600 dark:text-amber-400 font-medium'
                    : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {stats.foguinhoResetByInactivity
                ? 'Zerado (>3 dias sem fechar)'
                : stats.daysSinceLastWorkout === 3
                  ? 'Último dia p/ manter'
                  : 'feche no mesmo dia p/ pontuar'}
            </p>
          </div>

          {/* Volume Total */}
          <div className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-3.5 lg:p-4">
            <p className="text-[11px] lg:text-xs text-zinc-500 dark:text-zinc-400">
              Volume registrado
            </p>
            <p className="font-display text-xl lg:text-2xl font-bold text-[#111317] dark:text-zinc-100 tabular-nums mt-0.5">
              {stats.totalVolumeKg >= 1000
                ? `${(stats.totalVolumeKg / 1000).toFixed(1)}t`
                : `${Math.round(stats.totalVolumeKg)} kg`}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {stats.totalSessions} {stats.totalSessions === 1 ? 'sessão' : 'sessões'}
            </p>
          </div>
        </div>
      </section>

      {/* Dynamic Access Message — Highlighted Motivational Spotlight */}
      <section
        aria-label="Mensagem do acesso"
        className="relative overflow-hidden rounded-3xl bg-[#111317] dark:bg-[#14171E] border border-[#D94618]/35 text-white px-5 py-5 sm:px-6 sm:py-6 flex items-center justify-between gap-4 shadow-md"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-12 w-56 h-56 rounded-full bg-[#D94618]/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-4 bottom-4 w-1 rounded-r-full bg-gradient-to-b from-[#F59E0B] to-[#D94618]"
        />

        <div className="relative min-w-0 flex-1 pl-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#F59E0B] mb-2">
            <Flame className="w-3.5 h-3.5 text-[#D94618] fill-[#F59E0B]" />
            <span>Motivação do dia</span>
          </div>
          <p
            className="font-display text-base sm:text-lg lg:text-xl font-semibold text-white leading-snug tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            “{quote.text}”
          </p>
          <p className="text-xs sm:text-[13px] text-zinc-300 mt-2">
            {quote.footnote}
          </p>
        </div>

        <button
          type="button"
          onClick={handleSwapQuote}
          aria-label="Trocar frase"
          title="Outra frase"
          className="relative min-w-[46px] min-h-[46px] rounded-2xl bg-white/10 hover:bg-[#D94618] active:scale-[0.97] border border-white/15 hover:border-[#D94618] text-white flex items-center justify-center shrink-0 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
        >
          <Shuffle className="w-4 h-4" />
        </button>
      </section>

      {/* Current Week Calendar + User Level & Completed Workout Days Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
        {/* Current Week Calendar ONLY (Seg–Dom) */}
        <section className="lg:col-span-7 bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-4 lg:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="font-display text-sm lg:text-base font-semibold text-[#111317] dark:text-zinc-100">
                  Frequência desta semana
                </h2>
                <p className="text-[11px] lg:text-xs text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                  Semana atual · {stats.currentWeekRangeLabel}
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-[#111317] dark:text-zinc-100 tabular-nums">
                {stats.weekDaysTrained}/{stats.weeklyGoalDays} dias
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5 lg:gap-2.5">
              {stats.currentWeekDays.map((day) => (
                <div
                  key={day.dateKey}
                  title={`${day.weekdayLabel} (${day.dayNum})${day.trained ? ` · Treino ${day.workoutCode || ''} concluído` : ''}`}
                  className={`rounded-xl py-2.5 px-1 flex flex-col items-center justify-center transition-colors ${
                    day.trained
                      ? 'bg-[#0D9488] text-white'
                      : day.isToday
                        ? 'bg-[#D94618]/10 dark:bg-[#D94618]/20 text-[#D94618] border border-[#D94618]/45'
                        : day.isFuture
                          ? 'bg-zinc-50 dark:bg-[#1B1F29]/70 text-zinc-400 dark:text-zinc-500'
                          : 'bg-zinc-100/80 dark:bg-[#1B1F29] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  <span className="text-[10px] font-medium opacity-85">{day.weekdayShort}</span>
                  <span className="text-xs lg:text-sm font-mono font-semibold tabular-nums mt-1">
                    {day.dayNum}
                  </span>
                  <span className="h-3.5 mt-1 flex items-center justify-center text-[10px] font-mono font-bold">
                    {day.trained ? (
                      day.workoutCode ? (
                        day.workoutCode
                      ) : (
                        <Check className="w-3 h-3" />
                      )
                    ) : day.isToday ? (
                      'Hoje'
                    ) : (
                      '·'
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Weekly Progress Bar & Optional Daily Workout Reminder */}
          <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
            <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0D9488] transition-all duration-300"
                style={{ width: `${stats.weeklyCompletionPct}%` }}
              />
            </div>

            {profile.workoutReminderEnabled !== false && !trainedToday && suggestedWorkout && (
              <div className="flex items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-300 pt-0.5">
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  <Bell className="w-3.5 h-3.5 text-[#D94618] shrink-0" />
                  <span className="truncate">
                    Lembrete de hoje · Treino {suggestedWorkout.code} aguardando você
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => onSelectWorkout(suggestedWorkout)}
                  className="text-xs font-medium text-[#D94618] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  Iniciar
                </button>
              </div>
            )}
          </div>
        </section>

        {/* User Level & Completed Workout Days Card (Replaces Create with AI block) */}
        <section
          aria-label="Nível do usuário e dias concluídos"
          className="lg:col-span-5 bg-[#111317] dark:bg-[#14171E] dark:border dark:border-zinc-800 text-white rounded-2xl p-4 lg:p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                style={{ backgroundColor: seasonProgress.currentLevel.accentHex }}
                className="w-12 h-12 rounded-2xl text-white flex flex-col items-center justify-center shrink-0 shadow-xs"
              >
                <span className="text-[9px] font-mono uppercase tracking-wider opacity-90 leading-none">
                  Nível
                </span>
                <span className="font-display text-xl font-bold tabular-nums leading-none mt-0.5">
                  {seasonProgress.currentLevel.level}
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-zinc-400">
                  Nível {seasonProgress.currentLevel.level}/8 · {athleteClass.title}
                </p>
                <h2 className="font-display text-lg lg:text-xl font-bold text-white leading-tight truncate mt-0.5">
                  {seasonProgress.currentLevel.name}
                </h2>
              </div>
            </div>
          </div>

          {/* Completed Workout Days Highlight */}
          <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#D94618]/20 flex items-center justify-center shrink-0">
                <Flame className="w-5 h-5 text-[#D94618] fill-[#F59E0B]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-zinc-400">Dias de treinos concluídos</p>
                <p className="font-display text-2xl font-bold text-white tabular-nums leading-none mt-1">
                  {stats.totalDaysTrained}{' '}
                  <span className="text-xs font-normal text-zinc-300">
                    {stats.totalDaysTrained === 1 ? 'dia concluído' : 'dias concluídos'}
                  </span>
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="font-mono text-xs font-semibold text-[#F59E0B] tabular-nums">
                {stats.totalSessions} {stats.totalSessions === 1 ? 'treino' : 'treinos'}
              </p>
              <p className="text-[10px] text-zinc-400 mt-0.5">no histórico</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onGoToRodizio}
            className="w-full min-h-[44px] px-4 rounded-xl bg-white hover:bg-zinc-100 text-[#111317] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Flame className="w-4 h-4 text-[#D94618]" />
            <span>Ver metas e ranking no Rodízio</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </section>
      </div>

      {/* Workout List with Daily Rotation */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-3.5">
          <div>
            <h2 className="font-display text-lg lg:text-xl font-semibold text-[#111317] dark:text-zinc-100 tracking-tight">
              Lista de treinos em rodízio
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5 text-[#D94618] shrink-0" />
              <span>
                {orderedWorkouts.length > 0
                  ? rotationReason
                  : 'A lista alterna automaticamente a cada dia para evitar repetir o treino anterior.'}
              </span>
            </p>
          </div>
          <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
            {orderedWorkouts.length} {orderedWorkouts.length === 1 ? 'ficha' : 'fichas'}
          </span>
        </div>

        {loadingWorkouts ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200 dark:border-zinc-800 overflow-hidden animate-pulse"
              >
                <div className="h-36 bg-zinc-200 dark:bg-zinc-800" />
                <div className="p-4 space-y-2.5">
                  <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded w-1/3" />
                  <div className="h-5 bg-zinc-200 dark:bg-zinc-800 rounded w-3/4" />
                </div>
              </div>
            ))}
          </div>
        ) : orderedWorkouts.length === 0 ? (
          <div className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200 dark:border-zinc-800 p-6 lg:p-10 text-center max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-[#D94618]/10 text-[#D94618] flex items-center justify-center mx-auto mb-3">
              <Flame className="w-6 h-6" />
            </div>
            <h3 className="font-display text-base lg:text-lg font-semibold text-[#111317] dark:text-zinc-100 mb-1">
              Monte sua primeira rotina de treinos
            </h3>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed mb-5">
              Carregue uma ficha base ABC para começar agora ou monte sua rotina sob medida na aba
              Personal IA.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-2.5">
              <button
                type="button"
                disabled={seeding}
                onClick={onSeedStarter}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {seeding ? 'Carregando...' : 'Usar ficha ABC padrão'}
              </button>
              <button
                type="button"
                onClick={onGoToPersonal}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-zinc-100 dark:bg-[#1B1F29] hover:bg-zinc-200 dark:hover:bg-zinc-800 text-[#111317] dark:text-zinc-100 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                Abrir Personal IA
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-5">
            {orderedWorkouts.map((workout, index) => {
              const isTodaySuggestion = index === 0;
              const isActivePaused = Boolean(
                activeSession && activeSession.workoutId === workout.id,
              );
              const isActivePausedToday = isActivePaused && activeSessionIsToday;

              return (
                <button
                  key={workout.id}
                  type="button"
                  onClick={() => onSelectWorkout(workout)}
                  className={`group w-full text-left bg-white dark:bg-[#14171E] rounded-3xl border overflow-hidden transition-all active:scale-[0.99] cursor-pointer flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D94618] ${
                    isActivePausedToday
                      ? 'border-amber-500/80 ring-2 ring-amber-500/20'
                      : isTodaySuggestion
                        ? 'border-[#D94618]/50 ring-1 ring-[#D94618]/20'
                        : 'border-zinc-200/90 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="relative h-40 w-full overflow-hidden bg-[#111317]">
                    <ResilientImage
                      src={getCoverImage(workout.coverKey)}
                      alt={`Foto de capa do Treino ${workout.code} - ${workout.title}`}
                      fallbackTitle={`Treino ${workout.code}`}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                    {isActivePaused && (
                      <div
                        className={`absolute top-3 right-3 px-2.5 py-1 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 shadow-sm ${
                          isActivePausedToday
                            ? 'bg-amber-500 text-white'
                            : 'bg-zinc-900/85 border border-white/15 text-zinc-200'
                        }`}
                      >
                        {isActivePausedToday ? (
                          <>
                            <Pause className="w-3 h-3" />
                            Pausado hoje
                          </>
                        ) : (
                          <>
                            <Clock className="w-3 h-3 text-amber-400" />
                            Aberto ({activeSessionStartedLabel})
                          </>
                        )}
                      </div>
                    )}
                    <div className="absolute bottom-3 left-4 right-4 text-white">
                      <p className="text-[11px] font-mono text-zinc-200 tracking-wide">
                        {isActivePausedToday
                          ? `Em andamento hoje · Treino ${workout.code}`
                          : isTodaySuggestion
                            ? trainedToday
                              ? `Próximo do rodízio · Treino ${workout.code}`
                              : `Sugestão de hoje · Treino ${workout.code}`
                            : `Treino ${workout.code} · ${workout.daySchedule}`}
                      </p>
                      <h3 className="font-display text-lg font-semibold leading-snug text-white mt-0.5">
                        {workout.title}
                      </h3>
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                        <span>{workout.focus}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{workout.estimatedMinutes} min</span>
                        <span aria-hidden="true">·</span>
                        <span>{DIFFICULTY_LABELS[workout.difficulty]}</span>
                      </div>
                      {workout.notes && (
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed mt-2 line-clamp-2">
                          {workout.notes}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300 tabular-nums shrink-0">
                        {workout.exerciseCount}{' '}
                        {workout.exerciseCount === 1 ? 'exercício' : 'exercícios'}
                      </span>
                      {isActivePausedToday ? (
                        <span className="font-semibold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                          Retomar treino
                          <ChevronRight className="w-4 h-4" />
                        </span>
                      ) : isActivePaused ? (
                        <span className="font-medium text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1">
                          Abrir pausado
                          <ChevronRight className="w-4 h-4" />
                        </span>
                      ) : (
                        <span
                          className={`font-medium inline-flex items-center gap-1 ${
                            isTodaySuggestion
                              ? 'text-[#D94618]'
                              : 'text-[#111317] dark:text-zinc-100'
                          }`}
                        >
                          {isTodaySuggestion ? 'Iniciar sugerido' : 'Abrir ficha'}
                          <ChevronRight className="w-4 h-4" />
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
