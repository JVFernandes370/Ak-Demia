import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Eye,
  EyeOff,
  Flame,
  Medal,
  Target,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { SEASON_LEVELS, sortLeaderboardEntries } from '../lib/gymService';
import type {
  AthleteProfile,
  SeasonLeaderboardEntry,
  SeasonProgressInfo,
} from '../types/gym';

interface SeasonCompetitionSectionProps {
  currentUid: string;
  currentDisplayName: string;
  currentStreakDays: number;
  seasonProgress: SeasonProgressInfo;
  leaderboard: SeasonLeaderboardEntry[];
  loadingLeaderboard: boolean;
  isPublicInRanking: boolean;
  togglingVisibility: boolean;
  acceptedFriendIds: string[];
  friendProfiles: Record<string, AthleteProfile>;
  onToggleVisibility: () => Promise<void>;
  onGoToFriends?: () => void;
}

export function SeasonCompetitionSection({
  currentUid,
  currentDisplayName,
  currentStreakDays,
  seasonProgress,
  leaderboard,
  loadingLeaderboard,
  isPublicInRanking,
  togglingVisibility,
  acceptedFriendIds,
  friendProfiles,
  onToggleVisibility,
  onGoToFriends,
}: SeasonCompetitionSectionProps) {
  const [showAllLevels, setShowAllLevels] = useState(false);
  const [showFullRanking, setShowFullRanking] = useState(false);
  const [rankingScope, setRankingScope] = useState<'global' | 'friends'>('global');

  const {
    season,
    seasonWorkouts,
    currentLevel,
    nextLevel,
    workoutsToNextLevel,
    levelProgressPct,
    milestonesHit,
    currentMilestoneTarget,
    milestoneProgress,
    workoutsToNextMilestone,
    justHitMilestone,
  } = seasonProgress;

  // When a 10-workout milestone was just hit (10, 20, 30...), display all 10 segments lit up
  const filledSegments = justHitMilestone ? 10 : milestoneProgress;
  const displayedGoal = justHitMilestone ? seasonWorkouts : currentMilestoneTarget;

  const friendIdSet = useMemo(() => new Set(acceptedFriendIds), [acceptedFriendIds]);

  const friendsLeaderboard = useMemo(() => {
    const byUid = new Map<string, SeasonLeaderboardEntry>();
    leaderboard.forEach((entry) => {
      if (entry.ownerId === currentUid || friendIdSet.has(entry.ownerId)) {
        byUid.set(entry.ownerId, entry);
      }
    });

    // Ensure connected friends appear in the Friends leaderboard even if hidden from global ranking
    acceptedFriendIds.forEach((fUid) => {
      if (!byUid.has(fUid)) {
        const card = friendProfiles[fUid];
        if (card) {
          byUid.set(fUid, {
            id: `${season.id}_${fUid}`,
            ownerId: fUid,
            seasonId: season.id,
            displayName: card.displayName,
            seasonWorkouts: card.seasonWorkouts,
            currentStreakDays: card.currentStreakDays,
            totalVolumeKg: 0,
            levelNumber: card.levelNumber,
            levelName: card.levelName,
            milestonesHit: Math.floor(card.seasonWorkouts / 10),
            completedCycles: 0,
            isPublic: true,
          });
        }
      }
    });

    // Ensure the current user always appears in their own Friends leaderboard
    if (!byUid.has(currentUid)) {
      byUid.set(currentUid, {
        id: `${season.id}_${currentUid}`,
        ownerId: currentUid,
        seasonId: season.id,
        displayName: currentDisplayName,
        seasonWorkouts,
        currentStreakDays,
        totalVolumeKg: seasonProgress.seasonVolumeKg,
        levelNumber: currentLevel.level,
        levelName: currentLevel.name,
        milestonesHit,
        completedCycles: seasonProgress.completedCyclesInSeason,
        isPublic: isPublicInRanking,
      });
    }

    return sortLeaderboardEntries(Array.from(byUid.values()));
  }, [
    leaderboard,
    currentUid,
    currentDisplayName,
    currentStreakDays,
    friendIdSet,
    acceptedFriendIds,
    friendProfiles,
    season.id,
    seasonWorkouts,
    seasonProgress.seasonVolumeKg,
    seasonProgress.completedCyclesInSeason,
    currentLevel.level,
    currentLevel.name,
    milestonesHit,
    isPublicInRanking,
  ]);

  const activeLeaderboard = rankingScope === 'friends' ? friendsLeaderboard : leaderboard;
  const myRankIndex = activeLeaderboard.findIndex((entry) => entry.ownerId === currentUid);
  const myRankPosition = myRankIndex >= 0 ? myRankIndex + 1 : null;
  const visibleLeaderboard = showFullRanking ? activeLeaderboard : activeLeaderboard.slice(0, 6);

  const renderRankMarker = (rank: number) => {
    if (rank === 1) {
      return (
        <span className="w-7 h-7 rounded-lg bg-[#FEF3C7] dark:bg-amber-500/20 text-[#B45309] dark:text-amber-300 flex items-center justify-center shrink-0">
          <Crown className="w-4 h-4" />
        </span>
      );
    }
    if (rank === 2) {
      return (
        <span className="w-7 h-7 rounded-lg bg-zinc-200/90 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 flex items-center justify-center shrink-0">
          <Medal className="w-4 h-4" />
        </span>
      );
    }
    if (rank === 3) {
      return (
        <span className="w-7 h-7 rounded-lg bg-[#FFEDD5] dark:bg-orange-500/20 text-[#C2410C] dark:text-orange-300 flex items-center justify-center shrink-0">
          <Award className="w-4 h-4" />
        </span>
      );
    }
    return (
      <span className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-mono text-xs font-semibold tabular-nums flex items-center justify-center shrink-0">
        {rank}
      </span>
    );
  };

  return (
    <section
      aria-label="Níveis da temporada, mostrador de metas e competição de 6 meses"
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start"
    >
      {/* Left Column: 8-Level Semi-Annual Progression & 10-Workout Milestone Meter */}
      <div className="lg:col-span-7 bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-4 lg:p-5 space-y-5">
        {/* Season Header & 6-Month Reset Countdown */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              {season.label} · {season.rangeLabel}
            </p>
            <h2 className="font-display text-base lg:text-lg font-semibold text-[#111317] dark:text-zinc-100 mt-0.5">
              Nível da temporada & metas
            </h2>
          </div>
          <div className="text-right">
            <p className="text-xs font-mono font-semibold text-[#111317] dark:text-zinc-100 tabular-nums inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#D94618]" />
              {season.daysRemaining} {season.daysRemaining === 1 ? 'dia restante' : 'dias restantes'}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
              Reinicia em {season.nextResetDateLabel}
            </p>
          </div>
        </div>

        {/* Current Level Card */}
        <div className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                style={{ backgroundColor: currentLevel.accentHex }}
                className="w-12 h-12 rounded-2xl text-white flex flex-col items-center justify-center shrink-0 shadow-xs"
              >
                <span className="text-[9px] font-mono uppercase tracking-wider opacity-90 leading-none">
                  Nível
                </span>
                <span className="font-display text-xl font-bold tabular-nums leading-none mt-0.5">
                  {currentLevel.level}
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                  Nível {currentLevel.level} de 8 · {currentLevel.rangeLabel}
                </p>
                <h3 className="font-display text-lg lg:text-xl font-bold text-[#111317] dark:text-zinc-100 leading-tight truncate">
                  {currentLevel.name}
                </h3>
              </div>
            </div>

            <div className="text-right shrink-0">
              <div className="inline-flex items-center gap-1 font-display text-2xl font-bold text-[#111317] dark:text-zinc-100 tabular-nums leading-none">
                <Flame className="w-5 h-5 text-[#D94618] fill-[#F59E0B]" />
                <span>{seasonWorkouts}</span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">no semestre</p>
            </div>
          </div>

          {/* Progress toward Next Level */}
          <div className="mt-4">
            <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
              <span className="text-zinc-600 dark:text-zinc-300">
                {nextLevel ? (
                  <>
                    Próximo:{' '}
                    <strong className="font-semibold text-[#111317] dark:text-zinc-100">
                      {nextLevel.name}
                    </strong>{' '}
                    <span className="text-zinc-400 dark:text-zinc-500">({nextLevel.rangeLabel})</span>
                  </>
                ) : (
                  <strong className="font-semibold text-[#111317] dark:text-zinc-100">
                    Topo alcançado nesta temporada
                  </strong>
                )}
              </span>
              <span className="font-mono font-semibold text-[#111317] dark:text-zinc-100 tabular-nums whitespace-nowrap">
                {nextLevel ? `Faltam ${workoutsToNextLevel}` : '100%'}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-zinc-200/80 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(seasonWorkouts > 0 ? 6 : 0, levelProgressPct)}%`,
                  backgroundColor: currentLevel.accentHex,
                }}
              />
            </div>
          </div>
        </div>

        {/* Mostrador de Meta (a cada 10 treinos concluídos) */}
        <div className="pt-1">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#D94618] shrink-0" />
              <div>
                <h3 className="font-display text-sm font-semibold text-[#111317] dark:text-zinc-100 leading-tight">
                  Mostrador de meta · a cada 10 treinos
                </h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                  {justHitMilestone
                    ? `Meta de ${seasonWorkouts} treinos batida! Próxima meta: ${seasonWorkouts + 10}`
                    : `Faltam ${workoutsToNextMilestone} ${
                        workoutsToNextMilestone === 1 ? 'treino' : 'treinos'
                      } para bater a meta de ${currentMilestoneTarget}`}
                </p>
              </div>
            </div>
            <span className="font-mono text-xs font-bold text-[#111317] dark:text-zinc-100 tabular-nums whitespace-nowrap">
              {filledSegments}/10
            </span>
          </div>

          {/* 10-Step Milestone Visual Gauge */}
          <div
            className="grid grid-cols-10 gap-1.5"
            role="img"
            aria-label={`${filledSegments} de 10 treinos na meta atual`}
          >
            {Array.from({ length: 10 }).map((_, idx) => {
              const stepNum = idx + 1;
              const isCompleted = stepNum <= filledSegments;
              const isGoalCap = stepNum === 10;
              return (
                <div
                  key={stepNum}
                  className={`h-8 rounded-lg flex items-center justify-center font-mono text-[11px] font-semibold tabular-nums border transition-colors ${
                    isCompleted
                      ? justHitMilestone
                        ? 'bg-[#0D9488] border-[#0D9488] text-white'
                        : 'bg-[#D94618] border-[#D94618] text-white'
                      : isGoalCap
                        ? 'bg-zinc-100 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                        : 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200 dark:border-zinc-800 text-zinc-400 dark:text-zinc-500'
                  }`}
                >
                  {isCompleted && isGoalCap ? (
                    <Trophy className="w-3.5 h-3.5" />
                  ) : isGoalCap ? (
                    displayedGoal
                  ) : (
                    stepNum
                  )}
                </div>
              );
            })}
          </div>

          {/* Milestone Summary Footer */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="tabular-nums">
              Metas de 10 concluídas na temporada:{' '}
              <strong className="font-mono text-[#111317] dark:text-zinc-100">{milestonesHit}</strong>
            </span>
            <button
              type="button"
              onClick={() => setShowAllLevels((prev) => !prev)}
              className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium text-[#111317] dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>{showAllLevels ? 'Ocultar os 8 níveis' : 'Ver tabela dos 8 níveis'}</span>
              {showAllLevels ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Expandable 8-Level Ladder */}
          {showAllLevels && (
            <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SEASON_LEVELS.map((lvl) => {
                const isCurrent = lvl.level === currentLevel.level;
                const isUnlocked = lvl.level < currentLevel.level;
                return (
                  <div
                    key={lvl.level}
                    className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-xs ${
                      isCurrent
                        ? 'border-[#111317] dark:border-zinc-400 bg-zinc-50 dark:bg-[#1B1F29]'
                        : isUnlocked
                          ? 'border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#14171E]'
                          : 'border-zinc-200/60 dark:border-zinc-800/70 bg-white dark:bg-[#14171E] opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        style={{
                          backgroundColor: isCurrent || isUnlocked ? lvl.accentHex : undefined,
                        }}
                        className={`w-6 h-6 rounded-lg font-mono text-[11px] font-bold flex items-center justify-center shrink-0 ${
                          isCurrent || isUnlocked
                            ? 'text-white'
                            : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {isUnlocked ? <Check className="w-3.5 h-3.5" strokeWidth={2.5} /> : lvl.level}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-[#111317] dark:text-zinc-100 truncate">
                          {lvl.name}
                          {isCurrent && (
                            <span className="ml-1.5 text-[10px] font-mono text-[#D94618]">
                              Atual
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {lvl.rangeLabel}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Column: 6-Month Season Competition Leaderboard */}
      <div className="lg:col-span-5 bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-4 lg:p-5 flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#0D9488] inline-flex items-center gap-1">
              <Trophy className="w-3.5 h-3.5" />
              <span>Competição semestral</span>
            </p>
            <h2 className="font-display text-base lg:text-lg font-semibold text-[#111317] dark:text-zinc-100 mt-0.5">
              Ranking da temporada
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
              Zera a cada 6 meses · Próximo ciclo em {season.nextResetDateLabel}
            </p>
          </div>

          <button
            type="button"
            disabled={togglingVisibility}
            onClick={onToggleVisibility}
            title={
              isPublicInRanking
                ? 'Clique para ocultar seu nome da competição'
                : 'Clique para participar do ranking público'
            }
            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
              isPublicInRanking
                ? 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200 dark:border-zinc-700 text-[#111317] dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800'
            }`}
          >
            {isPublicInRanking ? (
              <>
                <Eye className="w-3.5 h-3.5 text-[#0D9488]" />
                <span>No ranking</span>
              </>
            ) : (
              <>
                <EyeOff className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                <span>Oculto</span>
              </>
            )}
          </button>
        </div>

        {/* Geral vs Só amigos Segmented Filter */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 dark:bg-[#0B0D11] rounded-xl mb-3">
          <button
            type="button"
            onClick={() => {
              setRankingScope('global');
              setShowFullRanking(false);
            }}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              rankingScope === 'global'
                ? 'bg-white dark:bg-[#1B1F29] text-[#111317] dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-200'
            }`}
          >
            Geral ({leaderboard.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setRankingScope('friends');
              setShowFullRanking(false);
            }}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              rankingScope === 'friends'
                ? 'bg-white dark:bg-[#1B1F29] text-[#111317] dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-200'
            }`}
          >
            Só amigos ({acceptedFriendIds.length})
          </button>
        </div>

        {/* User's own position banner */}
        <div className="rounded-xl bg-[#111317] dark:bg-[#0B0D11] dark:border dark:border-zinc-800 text-white px-3.5 py-2.5 mb-3.5 flex items-center justify-between gap-3">
          <div className="text-xs min-w-0">
            {rankingScope === 'friends' || isPublicInRanking ? (
              myRankPosition ? (
                <p className="font-medium truncate">
                  {rankingScope === 'friends' ? 'Entre amigos:' : 'Sua posição:'}{' '}
                  <strong className="font-mono text-[#FACC15] tabular-nums">
                    #{myRankPosition}
                  </strong>{' '}
                  <span className="text-zinc-400 tabular-nums">
                    de {activeLeaderboard.length}{' '}
                    {activeLeaderboard.length === 1 ? 'atleta' : 'atletas'}
                  </span>
                </p>
              ) : (
                <p className="text-zinc-300">Sincronizando sua posição no ranking...</p>
              )
            ) : (
              <p className="text-zinc-300">
                Modo privado · Ative “No ranking” para disputar posições
              </p>
            )}
          </div>
          <span className="font-mono text-xs font-semibold text-white tabular-nums whitespace-nowrap shrink-0">
            {seasonWorkouts} {seasonWorkouts === 1 ? 'treino' : 'treinos'}
          </span>
        </div>

        {/* Leaderboard List */}
        {loadingLeaderboard && rankingScope === 'global' ? (
          <div className="space-y-2">
            {[1, 2, 3].map((row) => (
              <div
                key={row}
                className="h-12 rounded-xl bg-zinc-100 dark:bg-zinc-800/70 animate-pulse"
              />
            ))}
          </div>
        ) : rankingScope === 'friends' && acceptedFriendIds.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-5 text-center space-y-2.5">
            <Users className="w-5 h-5 text-zinc-400 dark:text-zinc-500 mx-auto" />
            <div>
              <p className="text-xs font-medium text-[#111317] dark:text-zinc-100">
                Ainda sem amigos na competição
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                Adicione amigos pelo código na aba Perfil para disputar um ranking exclusivo entre vocês.
              </p>
            </div>
            {onGoToFriends && (
              <button
                type="button"
                onClick={onGoToFriends}
                className="min-h-[40px] px-4 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Adicionar amigos</span>
              </button>
            )}
          </div>
        ) : activeLeaderboard.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-5 text-center">
            <Users className="w-5 h-5 text-zinc-400 dark:text-zinc-500 mx-auto mb-1.5" />
            <p className="text-xs font-medium text-[#111317] dark:text-zinc-100">
              Nenhum competidor público ainda nesta temporada
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
              Conclua um treino e mantenha seu perfil visível para abrir o placar de {season.rangeLabel}.
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {visibleLeaderboard.map((entry, idx) => {
              const rank = idx + 1;
              const isMe = entry.ownerId === currentUid;
              const isFriend = !isMe && friendIdSet.has(entry.ownerId);
              return (
                <div
                  key={entry.id}
                  className={`rounded-xl px-3 py-2.5 flex items-center justify-between gap-2.5 border transition-colors ${
                    isMe
                      ? 'bg-[#D94618]/5 dark:bg-[#D94618]/15 border-[#D94618]/35'
                      : 'bg-zinc-50/70 dark:bg-[#1B1F29] border-zinc-200/70 dark:border-zinc-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {renderRankMarker(rank)}
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-[#111317] dark:text-zinc-100 truncate">
                        {entry.displayName}
                        {isMe && (
                          <span className="ml-1.5 text-[10px] font-mono text-[#D94618]">
                            Você
                          </span>
                        )}
                        {isFriend && (
                          <span className="ml-1.5 text-[10px] font-mono text-[#0D9488]">
                            Amigo
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate tabular-nums">
                        Nível {entry.levelNumber} · {entry.levelName}
                        {entry.milestonesHit > 0 && ` · ${entry.milestonesHit}x meta 10`}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-bold text-[#111317] dark:text-zinc-100 tabular-nums inline-flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-[#D94618]" />
                      {entry.seasonWorkouts}
                    </p>
                    {entry.currentStreakDays > 0 && (
                      <p className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {entry.currentStreakDays}d seq.
                      </p>
                    )}
                  </div>
                </div>
              );
            })}

            {activeLeaderboard.length > 6 && (
              <button
                type="button"
                onClick={() => setShowFullRanking((prev) => !prev)}
                className="w-full min-h-[40px] mt-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[#111317] dark:text-zinc-100 text-xs font-medium transition-colors cursor-pointer"
              >
                {showFullRanking
                  ? 'Mostrar menos'
                  : `Ver todos os ${activeLeaderboard.length} atletas`}
              </button>
            )}

            {rankingScope === 'friends' && onGoToFriends && (
              <button
                type="button"
                onClick={onGoToFriends}
                className="w-full min-h-[38px] mt-1 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-[#1B1F29] text-zinc-600 dark:text-zinc-300 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Gerenciar amigos</span>
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
