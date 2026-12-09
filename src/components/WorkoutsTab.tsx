import {
  Bot,
  CalendarCheck2,
  Check,
  ChevronRight,
  Flame,
  Play,
  RefreshCw,
} from 'lucide-react';
import { getCoverImage } from '../data/starterProgram';
import { DIFFICULTY_LABELS, GOAL_LABELS, type UserProfile, type WorkoutPlan } from '../types/gym';
import type { TrainingStats, WorkoutRotationResult } from '../lib/gymService';
import { ResilientImage } from './ResilientImage';

interface WorkoutsTabProps {
  profile: UserProfile;
  rotation: WorkoutRotationResult;
  stats: TrainingStats;
  loadingWorkouts: boolean;
  seeding: boolean;
  onSelectWorkout: (workout: WorkoutPlan) => void;
  onSeedStarter: () => Promise<void>;
  onGoToPersonal: () => void;
}

export function WorkoutsTab({
  profile,
  rotation,
  stats,
  loadingWorkouts,
  seeding,
  onSelectWorkout,
  onSeedStarter,
  onGoToPersonal,
}: WorkoutsTabProps) {
  const firstName = profile.displayName.split(' ')[0] || 'Atleta';
  const { suggestedWorkout, orderedWorkouts, trainedToday, rotationReason } = rotation;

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
            <p className="text-xs font-medium text-zinc-500 truncate">
              Objetivo · {GOAL_LABELS[profile.goal]}
            </p>
            <h1 className="font-display text-2xl lg:text-3xl font-semibold text-[#111317] tracking-tight mt-0.5 truncate">
              Olá, {firstName}
            </h1>
          </div>
          {suggestedWorkout ? (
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
              onClick={onGoToPersonal}
              className="min-h-[44px] px-4 lg:px-5 py-2 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Bot className="w-4 h-4" />
              Criar com IA
            </button>
          )}
        </div>

        {/* Responsive KPI Strip: 2x2 on mobile, 4 columns on desktop */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
          {/* Meta Semanal with SVG Ring */}
          <div className="bg-white rounded-2xl border border-zinc-200/90 p-3.5 lg:p-4 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] lg:text-xs text-zinc-500">Frequência semanal</p>
              <p className="font-display text-xl lg:text-2xl font-bold text-[#111317] tabular-nums mt-0.5">
                {stats.weekDaysTrained}
                <span className="text-xs font-normal text-zinc-400">/{stats.weeklyGoalDays}</span>
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">nesta semana</p>
            </div>
            <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
              <svg className="w-11 h-11 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
                <circle
                  cx="24"
                  cy="24"
                  r={radius}
                  fill="none"
                  stroke="#E4E4E7"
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
              <span className="absolute text-[10px] font-mono font-semibold text-[#111317] tabular-nums">
                {stats.weeklyCompletionPct}%
              </span>
            </div>
          </div>

          {/* Total de Dias Treinados */}
          <div className="bg-white rounded-2xl border border-zinc-200/90 p-3.5 lg:p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] lg:text-xs text-zinc-500">Dias treinados</p>
              <CalendarCheck2 className="w-4 h-4 text-[#0D9488]" />
            </div>
            <p className="font-display text-xl lg:text-2xl font-bold text-[#111317] tabular-nums mt-0.5">
              {stats.totalDaysTrained}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
              {stats.monthDaysTrained} {stats.monthDaysTrained === 1 ? 'dia' : 'dias'} no mês
            </p>
          </div>

          {/* Sequência */}
          <div className="bg-white rounded-2xl border border-zinc-200/90 p-3.5 lg:p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] lg:text-xs text-zinc-500">Sequência ativa</p>
              <Flame className="w-4 h-4 text-[#D94618]" />
            </div>
            <p className="font-display text-xl lg:text-2xl font-bold text-[#111317] tabular-nums mt-0.5">
              {stats.currentStreakDays}
              <span className="text-xs font-normal text-zinc-500 ml-1">
                {stats.currentStreakDays === 1 ? 'dia' : 'dias'}
              </span>
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">consecutivos</p>
          </div>

          {/* Volume Total */}
          <div className="bg-white rounded-2xl border border-zinc-200/90 p-3.5 lg:p-4">
            <p className="text-[11px] lg:text-xs text-zinc-500">Volume registrado</p>
            <p className="font-display text-xl lg:text-2xl font-bold text-[#111317] tabular-nums mt-0.5">
              {stats.totalVolumeKg >= 1000
                ? `${(stats.totalVolumeKg / 1000).toFixed(1)}t`
                : `${Math.round(stats.totalVolumeKg)} kg`}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
              {stats.totalSessions} {stats.totalSessions === 1 ? 'sessão' : 'sessões'}
            </p>
          </div>
        </div>
      </section>

      {/* Current Week Calendar + AI Assistant Strip (Side-by-side on desktop, stacked on mobile) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
        {/* Current Week Calendar ONLY (Seg–Dom) */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-zinc-200/90 p-4 lg:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="font-display text-sm lg:text-base font-semibold text-[#111317]">
                  Frequência desta semana
                </h2>
                <p className="text-[11px] lg:text-xs text-zinc-500 tabular-nums mt-0.5">
                  Semana atual · {stats.currentWeekRangeLabel}
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-[#111317] tabular-nums">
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
                        ? 'bg-[#D94618]/10 text-[#D94618] border border-[#D94618]/45'
                        : day.isFuture
                          ? 'bg-zinc-50 text-zinc-400'
                          : 'bg-zinc-100/80 text-zinc-600'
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

          {/* Weekly Progress Bar */}
          <div className="mt-4 pt-3 border-t border-zinc-100">
            <div className="h-1.5 w-full rounded-full bg-zinc-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0D9488] transition-all duration-300"
                style={{ width: `${stats.weeklyCompletionPct}%` }}
              />
            </div>
          </div>
        </section>

        {/* AI Personal Trainer Assistant Card (Replaces physical personal trainer) */}
        <section className="lg:col-span-5 bg-[#111317] text-white rounded-2xl p-4 lg:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#D94618] text-white flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#0D9488]">Assistente de Treinos com IA</p>
              <h2 className="font-display text-base lg:text-lg font-semibold text-white mt-0.5 leading-snug">
                Monte sua ficha ideal com base no que você precisa
              </h2>
              <p className="text-xs text-zinc-300 leading-relaxed mt-1.5">
                Selecione seu objetivo, dias e eventuais limitações nos botões — a IA analisa e
                prescreve treinos com carga, repetições e execução.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToPersonal}
            className="w-full min-h-[44px] px-4 rounded-xl bg-white hover:bg-zinc-100 text-[#111317] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Criar treino personalizado com IA</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </section>
      </div>

      {/* Workout List with Daily Rotation */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-3.5">
          <div>
            <h2 className="font-display text-lg lg:text-xl font-semibold text-[#111317] tracking-tight">
              Lista de treinos em rodízio
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5 flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5 text-[#D94618] shrink-0" />
              <span>
                {orderedWorkouts.length > 0
                  ? rotationReason
                  : 'A lista alterna automaticamente a cada dia para evitar repetir o treino anterior.'}
              </span>
            </p>
          </div>
          <span className="text-xs font-mono text-zinc-500 tabular-nums whitespace-nowrap">
            {orderedWorkouts.length} {orderedWorkouts.length === 1 ? 'ficha' : 'fichas'}
          </span>
        </div>

        {loadingWorkouts ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="bg-white rounded-3xl border border-zinc-200 overflow-hidden animate-pulse"
              >
                <div className="h-36 bg-zinc-200" />
                <div className="p-4 space-y-2.5">
                  <div className="h-4 bg-zinc-200 rounded w-1/3" />
                  <div className="h-5 bg-zinc-200 rounded w-3/4" />
                </div>
              </div>
            ))}
          </div>
        ) : orderedWorkouts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-zinc-200 p-6 lg:p-10 text-center max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-[#D94618]/10 text-[#D94618] flex items-center justify-center mx-auto mb-3">
              <Bot className="w-6 h-6" />
            </div>
            <h3 className="font-display text-base lg:text-lg font-semibold text-[#111317] mb-1">
              Monte sua primeira rotina de treinos
            </h3>
            <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed mb-5">
              Use o Assistente de IA na aba Personal para gerar fichas sob medida para o seu corpo e
              objetivos, ou carregue uma ficha base ABC para começar agora.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-2.5">
              <button
                type="button"
                onClick={onGoToPersonal}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Bot className="w-4 h-4" />
                Montar treino com IA
              </button>
              <button
                type="button"
                disabled={seeding}
                onClick={onSeedStarter}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-[#111317] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {seeding ? 'Carregando...' : 'Usar ficha ABC padrão'}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-5">
            {orderedWorkouts.map((workout, index) => {
              const isTodaySuggestion = index === 0;
              return (
                <button
                  key={workout.id}
                  type="button"
                  onClick={() => onSelectWorkout(workout)}
                  className={`group w-full text-left bg-white rounded-3xl border overflow-hidden active:scale-[0.99] transition-all flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D94618] ${
                    isTodaySuggestion
                      ? 'border-[#D94618]/50 ring-1 ring-[#D94618]/20'
                      : 'border-zinc-200/90 hover:border-zinc-300'
                  }`}
                >
                  <div className="relative h-40 w-full overflow-hidden bg-[#111317]">
                    <ResilientImage
                      src={getCoverImage(workout.coverKey)}
                      alt={`Foto de capa do Treino ${workout.code} - ${workout.title}`}
                      fallbackTitle={`Treino ${workout.code}`}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 text-white">
                      <p className="text-[11px] font-mono text-zinc-200 tracking-wide">
                        {isTodaySuggestion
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
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
                        <span>{workout.focus}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{workout.estimatedMinutes} min</span>
                        <span aria-hidden="true">·</span>
                        <span>{DIFFICULTY_LABELS[workout.difficulty]}</span>
                      </div>
                      {workout.notes && (
                        <p className="text-xs text-zinc-600 leading-relaxed mt-2 line-clamp-2">
                          {workout.notes}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-zinc-100 flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-700 tabular-nums">
                        {workout.exerciseCount}{' '}
                        {workout.exerciseCount === 1 ? 'exercício' : 'exercícios'}
                      </span>
                      <span
                        className={`font-medium inline-flex items-center gap-1 ${
                          isTodaySuggestion ? 'text-[#D94618]' : 'text-[#111317]'
                        }`}
                      >
                        {isTodaySuggestion ? 'Iniciar sugerido' : 'Abrir ficha'}
                        <ChevronRight className="w-4 h-4" />
                      </span>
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
