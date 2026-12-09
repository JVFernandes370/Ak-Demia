import { AlertTriangle, Check, Flame, Play, RefreshCw, Trophy } from 'lucide-react';
import {
  getAthleteClassForLevel,
  isSessionFromToday,
  type TrainingStats,
  type WorkoutRotationResult,
} from '../lib/gymService';
import type {
  ActiveWorkoutSession,
  AthleteProfile,
  SeasonLeaderboardEntry,
  SeasonProgressInfo,
  WorkoutPlan,
} from '../types/gym';
import { SeasonCompetitionSection } from './SeasonCompetitionSection';

interface RodizioTabProps {
  currentUid: string;
  currentDisplayName: string;
  stats: TrainingStats;
  rotation: WorkoutRotationResult;
  seasonProgress: SeasonProgressInfo;
  activeSession: ActiveWorkoutSession | null;
  leaderboard: SeasonLeaderboardEntry[];
  loadingLeaderboard: boolean;
  isPublicInRanking: boolean;
  togglingVisibility: boolean;
  acceptedFriendIds: string[];
  friendProfiles: Record<string, AthleteProfile>;
  onToggleRankingVisibility: () => Promise<void>;
  onSelectWorkout: (workout: WorkoutPlan) => void;
  onGoToWorkouts: () => void;
  onGoToFriends: () => void;
}

export function RodizioTab({
  currentUid,
  currentDisplayName,
  stats,
  rotation,
  seasonProgress,
  activeSession,
  leaderboard,
  loadingLeaderboard,
  isPublicInRanking,
  togglingVisibility,
  acceptedFriendIds,
  friendProfiles,
  onToggleRankingVisibility,
  onSelectWorkout,
  onGoToWorkouts,
  onGoToFriends,
}: RodizioTabProps) {
  const athleteClass = getAthleteClassForLevel(seasonProgress.currentLevel.level);
  const completedCycleSet = new Set(seasonProgress.completedCodesInCycle);
  const splitLabel = seasonProgress.cycleCodes.join('');
  const activeSessionWorkout =
    activeSession && isSessionFromToday(activeSession)
      ? rotation.orderedWorkouts.find((w) => w.id === activeSession.workoutId) || null
      : null;

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Rodízio Flame Hero Banner */}
      <section className="relative bg-[#111317] dark:bg-[#14171E] dark:border dark:border-zinc-800 text-white rounded-3xl overflow-hidden p-5 sm:p-6 lg:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-20 blur-3xl"
          style={{ backgroundColor: seasonProgress.currentLevel.accentHex }}
        />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-[#D94618]/20 border border-[#D94618]/40 flex items-center justify-center shrink-0">
              <Flame className="w-8 h-8 text-[#D94618] fill-[#F59E0B]" strokeWidth={1.9} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#F59E0B]">
                Rodízio · {seasonProgress.season.label} ({seasonProgress.season.rangeLabel})
              </p>
              <h1
                className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white mt-0.5"
                style={{ textWrap: 'balance' }}
              >
                Mantenha o foguinho aceso
              </h1>
              <p className="text-xs sm:text-sm text-zinc-300 mt-1.5 max-w-2xl leading-relaxed">
                Conclua e feche o treino <strong className="font-semibold text-white">no mesmo dia</strong> para somar ponto no foguinho, avançar de nível e competir no semestre (reset em{' '}
                <span className="font-mono text-white">{seasonProgress.season.nextResetDateLabel}</span>
                ). Se virar o dia aberto, o treino não pontua — e ao passar de{' '}
                <strong className="font-semibold text-white">3 dias sem pontuar</strong>, o foguinho zera.
              </p>
            </div>
          </div>

          <div className="shrink-0">
            {activeSessionWorkout ? (
              <button
                type="button"
                onClick={() => onSelectWorkout(activeSessionWorkout)}
                className="w-full lg:w-auto min-h-[46px] px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-[0.98] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Retomar Treino {activeSessionWorkout.code}</span>
              </button>
            ) : rotation.suggestedWorkout ? (
              <button
                type="button"
                onClick={() => onSelectWorkout(rotation.suggestedWorkout!)}
                className="w-full lg:w-auto min-h-[46px] px-5 py-2.5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] active:scale-[0.98] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Treinar agora ({rotation.suggestedWorkout.code})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoToWorkouts}
                className="w-full lg:w-auto min-h-[46px] px-5 py-2.5 rounded-xl bg-white hover:bg-zinc-100 text-[#111317] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Ver treinos</span>
              </button>
            )}
          </div>
        </div>

        {/* 3-Day Inactivity Foguinho Alert / Reset Notice */}
        {stats.foguinhoResetByInactivity ? (
          <div className="relative mt-4 rounded-2xl bg-red-500/15 border border-red-400/35 px-4 py-3 flex items-center gap-2.5 text-xs text-red-100">
            <AlertTriangle className="w-4 h-4 text-red-300 shrink-0" />
            <span>
              Passaram mais de 3 dias sem fechar treinos ({stats.daysSinceLastWorkout} dias) e o
              foguinho foi zerado. Feche um treino hoje para reacender sua pontuação!
            </span>
          </div>
        ) : stats.daysSinceLastWorkout !== null &&
          stats.daysSinceLastWorkout >= 2 &&
          stats.daysSinceLastWorkout <= 3 ? (
          <div className="relative mt-4 rounded-2xl bg-amber-500/15 border border-amber-400/35 px-4 py-3 flex items-center gap-2.5 text-xs text-amber-100">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              {stats.daysSinceLastWorkout === 3
                ? 'Último dia! Feche um treino hoje para não zerar a pontuação do foguinho.'
                : 'Você está há 2 dias sem fechar treino — feche até amanhã para manter o foguinho aceso.'}
            </span>
          </div>
        ) : null}

        {/* 4-Column Season Summary Strip */}
        <div className="relative mt-5 pt-5 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <p className="text-[11px] text-zinc-400">Nível & Classe</p>
            <p className="font-display text-base sm:text-lg font-bold text-white mt-0.5 truncate">
              {seasonProgress.currentLevel.name}
            </p>
            <p className="text-[11px] font-mono text-zinc-400 tabular-nums">
              Nível {seasonProgress.currentLevel.level}/8 · {athleteClass.title}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">Foguinho da temporada</p>
            <p className="font-display text-base sm:text-lg font-bold text-white tabular-nums mt-0.5">
              {seasonProgress.seasonWorkouts}{' '}
              <span className="text-xs font-normal text-zinc-400">
                {seasonProgress.seasonWorkouts === 1 ? 'treino' : 'treinos'}
              </span>
            </p>
            <p className="text-[11px] font-mono text-[#F59E0B] tabular-nums">
              {stats.currentStreakDays}{' '}
              {stats.currentStreakDays === 1 ? 'dia seguido' : 'dias seguidos'}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">Fichas fechadas</p>
            <p className="font-display text-base sm:text-lg font-bold text-white tabular-nums mt-0.5">
              {seasonProgress.completedCyclesInSeason}
            </p>
            <p className="text-[11px] text-zinc-400 tabular-nums">
              {seasonProgress.milestonesHit}{' '}
              {seasonProgress.milestonesHit === 1 ? 'meta de 10' : 'metas de 10'}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">Tempo de temporada</p>
            <p className="font-display text-base sm:text-lg font-bold text-white tabular-nums mt-0.5">
              {seasonProgress.season.daysRemaining}{' '}
              <span className="text-xs font-normal text-zinc-400">dias</span>
            </p>
            <p className="text-[11px] font-mono text-zinc-400 tabular-nums">
              Reset {seasonProgress.season.nextResetDateLabel}
            </p>
          </div>
        </div>
      </section>

      {/* Current Split Cycle Progress Strip */}
      {seasonProgress.cycleCodes.length > 1 && (
        <section className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-4 lg:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-display text-sm lg:text-base font-semibold text-[#111317] dark:text-zinc-100">
                Ciclo atual da sua ficha ({splitLabel})
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Conclua todas as letras da sua ficha para desbloquear uma celebração especial e somar um ciclo completo.
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#111317] dark:text-zinc-100 tabular-nums inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-[#D94618]" />
              {completedCycleSet.size}/{seasonProgress.cycleCodes.length} concluídos
            </span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-2">
            {seasonProgress.cycleCodes.map((code) => {
              const isDone = completedCycleSet.has(code);
              return (
                <div
                  key={code}
                  className={`min-h-[46px] rounded-xl border px-3 py-2 flex items-center justify-center gap-1.5 font-mono text-xs font-bold ${
                    isDone
                      ? 'bg-[#0D9488] border-[#0D9488] text-white'
                      : 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {isDone && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                  <span>Treino {code}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 8-Level Semi-Annual Progression, 10-Workout Milestone Meter & Competition Leaderboard */}
      <SeasonCompetitionSection
        currentUid={currentUid}
        currentDisplayName={currentDisplayName}
        currentStreakDays={stats.currentStreakDays}
        seasonProgress={seasonProgress}
        leaderboard={leaderboard}
        loadingLeaderboard={loadingLeaderboard}
        isPublicInRanking={isPublicInRanking}
        togglingVisibility={togglingVisibility}
        acceptedFriendIds={acceptedFriendIds}
        friendProfiles={friendProfiles}
        onToggleVisibility={onToggleRankingVisibility}
        onGoToFriends={onGoToFriends}
      />
    </div>
  );
}
