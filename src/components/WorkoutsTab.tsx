import { CalendarCheck2, ChevronRight, Flame, Play, Plus, Sparkles, UserCheck } from 'lucide-react';
import { APP_IMAGES, getCoverImage } from '../data/starterProgram';
import { DIFFICULTY_LABELS, type UserProfile, type WorkoutPlan } from '../types/gym';
import type { TrainingStats } from '../lib/gymService';
import { ResilientImage } from './ResilientImage';

interface WorkoutsTabProps {
  profile: UserProfile;
  workouts: WorkoutPlan[];
  stats: TrainingStats;
  loadingWorkouts: boolean;
  seeding: boolean;
  onSelectWorkout: (workout: WorkoutPlan) => void;
  onSeedStarter: () => Promise<void>;
  onGoToPersonal: () => void;
}

export function WorkoutsTab({
  profile,
  workouts,
  stats,
  loadingWorkouts,
  seeding,
  onSelectWorkout,
  onSeedStarter,
  onGoToPersonal,
}: WorkoutsTabProps) {
  const firstName = profile.displayName.split(' ')[0] || 'Atleta';
  const last14 = stats.last28Days.slice(-14);

  // SVG progress ring geometry
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (stats.weeklyCompletionPct / 100) * circumference;

  return (
    <div className="space-y-5">
      {/* Greeting & Quick Start */}
      <section aria-label="Resumo de treinos">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-zinc-500 truncate">
              {profile.trainerName ? `Prescrição · ${profile.trainerName}` : 'Plano de Treino Ativo'}
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#111317] tracking-tight mt-0.5 truncate">
              Olá, {firstName}
            </h1>
          </div>
          {workouts.length > 0 && (
            <button
              type="button"
              onClick={() => onSelectWorkout(workouts[0])}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] active:scale-[0.98] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Treino {workouts[0].code}
            </button>
          )}
        </div>

        {/* Mobile 2x2 KPI Grid */}
        <div className="grid grid-cols-2 gap-3">
          {/* Meta Semanal with SVG Ring */}
          <div className="bg-white rounded-2xl border border-zinc-200/90 p-3.5 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] text-zinc-500">Meta semanal</p>
              <p className="font-display text-xl font-bold text-[#111317] tabular-nums mt-0.5">
                {stats.weekDaysTrained}
                <span className="text-xs font-normal text-zinc-400">/{stats.weeklyGoalDays}</span>
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">na semana</p>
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
          <div className="bg-white rounded-2xl border border-zinc-200/90 p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-zinc-500">Dias treinados</p>
              <CalendarCheck2 className="w-4 h-4 text-[#0D9488]" />
            </div>
            <p className="font-display text-xl font-bold text-[#111317] tabular-nums mt-0.5">
              {stats.totalDaysTrained}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
              {stats.monthDaysTrained} {stats.monthDaysTrained === 1 ? 'dia' : 'dias'} no mês
            </p>
          </div>

          {/* Sequência */}
          <div className="bg-white rounded-2xl border border-zinc-200/90 p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-zinc-500">Sequência ativa</p>
              <Flame className="w-4 h-4 text-[#D94618]" />
            </div>
            <p className="font-display text-xl font-bold text-[#111317] tabular-nums mt-0.5">
              {stats.currentStreakDays}
              <span className="text-xs font-normal text-zinc-500 ml-1">
                {stats.currentStreakDays === 1 ? 'dia' : 'dias'}
              </span>
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">consecutivos</p>
          </div>

          {/* Volume Total */}
          <div className="bg-white rounded-2xl border border-zinc-200/90 p-3.5">
            <p className="text-[11px] text-zinc-500">Volume registrado</p>
            <p className="font-display text-xl font-bold text-[#111317] tabular-nums mt-0.5">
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

      {/* 14-Day Attendance Strip (2 crisp mobile rows of 7) */}
      <section className="bg-white rounded-2xl border border-zinc-200/90 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-sm font-semibold text-[#111317]">
            Frequência recente (14 dias)
          </h2>
          <span className="text-xs text-zinc-500 tabular-nums">
            {last14.filter((d) => d.trained).length}/14 dias
          </span>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {last14.map((day) => (
            <div
              key={day.dateKey}
              title={`${day.dateKey}${day.trained ? ' · Treino concluído' : ''}`}
              className={`rounded-xl py-2 flex flex-col items-center justify-center transition-colors ${
                day.trained
                  ? 'bg-[#111317] text-white'
                  : day.isToday
                    ? 'bg-[#D94618]/10 text-[#D94618] border border-[#D94618]/40'
                    : 'bg-zinc-50 text-zinc-500'
              }`}
            >
              <span className="text-[10px] font-medium opacity-75">{day.weekdayShort}</span>
              <span className="text-xs font-mono font-semibold tabular-nums mt-0.5">{day.dayNum}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Personal Trainer Strip */}
      <section className="bg-[#111317] text-white rounded-2xl p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <ResilientImage
            src={APP_IMAGES.trainerAvatar}
            alt={profile.trainerName || 'Personal Trainer'}
            fallbackTitle="Personal"
            className="w-11 h-11 rounded-xl object-cover shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <UserCheck className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
              <span className="truncate">{profile.trainerCref || 'Personal responsável'}</span>
            </div>
            <p className="font-display text-sm font-semibold text-white truncate mt-0.5">
              {profile.trainerName || 'Personal Ana Costa'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onGoToPersonal}
          className="min-h-[42px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-medium inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Montar
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </section>

      {/* Workout List to Follow (Mobile 1-Column Feed) */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#111317] tracking-tight">
              Lista de treinos a seguir
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Toque em uma ficha para ver como fazer, reps e carga ideal.
            </p>
          </div>
          <span className="text-xs font-mono text-zinc-500 tabular-nums whitespace-nowrap">
            {workouts.length} {workouts.length === 1 ? 'ficha' : 'fichas'}
          </span>
        </div>

        {loadingWorkouts ? (
          <div className="space-y-3.5">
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
        ) : workouts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-zinc-200 p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#D94618]/10 text-[#D94618] flex items-center justify-center mx-auto mb-3">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="font-display text-base font-semibold text-[#111317] mb-1">
              Sua lista de treinos está vazia
            </h3>
            <p className="text-xs text-zinc-600 leading-relaxed mb-5">
              Carregue a ficha ABC montada pela Personal Ana Costa ou crie seus próprios treinos na
              aba Personal.
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={seeding}
                onClick={onSeedStarter}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {seeding ? 'Montando fichas...' : 'Carregar ficha ABC do Personal'}
              </button>
              <button
                type="button"
                onClick={onGoToPersonal}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-[#111317] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Criar ficha do zero
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {workouts.map((workout) => (
              <button
                key={workout.id}
                type="button"
                onClick={() => onSelectWorkout(workout)}
                className="group w-full text-left bg-white rounded-3xl border border-zinc-200/90 overflow-hidden active:scale-[0.99] transition-all flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D94618]"
              >
                <div className="relative h-40 w-full overflow-hidden bg-[#111317]">
                  <ResilientImage
                    src={getCoverImage(workout.coverKey)}
                    alt={`Foto de capa do Treino ${workout.code} - ${workout.title}`}
                    fallbackTitle={`Treino ${workout.code}`}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <p className="text-[11px] font-mono text-zinc-300 tracking-wide">
                      Treino {workout.code} · {workout.daySchedule}
                    </p>
                    <h3 className="font-display text-lg font-semibold leading-snug text-white mt-0.5">
                      {workout.title}
                    </h3>
                  </div>
                </div>

                <div className="p-4 flex flex-col gap-3">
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
                      {workout.exerciseCount === 1 ? 'exercício prescrito' : 'exercícios prescritos'}
                    </span>
                    <span className="font-medium text-[#D94618] inline-flex items-center gap-1">
                      Abrir ficha
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
