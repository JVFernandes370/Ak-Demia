import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  Gift,
  History,
  Link2,
  Loader2,
  MapPin,
  Navigation,
  Play,
  Plus,
  RefreshCw,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  getAthleteClassForLevel,
  isSessionFromToday,
  type TrainingStats,
  type WorkoutRotationResult,
} from '../lib/gymService';
import {
  formatRodizioDateTime,
  getCheckinWindowState,
  resolveRodizioInviteToken,
  respondToRodizio,
  RODIZIO_MAX_PARTICIPANTS,
} from '../lib/rodizioService';
import {
  ROTISSERIE_STATUS_LABELS,
  type ActiveWorkoutSession,
  type AthleteProfile,
  type Rotisserie,
  type RotisserieInvitePreview,
  type RotisserieNotification,
  type RotisserieReward,
  type SeasonLeaderboardEntry,
  type SeasonProgressInfo,
  type WorkoutPlan,
} from '../types/gym';
import { SeasonCompetitionSection } from './SeasonCompetitionSection';
import { RodizioCreateFlow } from './RodizioCreateFlow';
import { RodizioDetailView } from './RodizioDetailView';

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
  rotisseries: Rotisserie[];
  rotisserieRewards: RotisserieReward[];
  notifications: RotisserieNotification[];
  pendingInviteToken: string | null;
  onClearPendingInvite: () => void;
  onMarkNotificationRead: (notificationId: string) => Promise<void>;
  onMarkAllNotificationsRead: () => Promise<void>;
  onToggleRankingVisibility: () => Promise<void>;
  onSelectWorkout: (workout: WorkoutPlan) => void;
  onGoToWorkouts: () => void;
  onGoToFriends: () => void;
  referralPointsCount: number;
  onGoToReferrals: () => void;
  onOpenNotificationCenter: () => void;
  externalSelectedRotisserieId?: string | null;
  onClearExternalRotisserie?: () => void;
}

function getStatusBadgeClasses(status: Rotisserie['status']): string {
  switch (status) {
    case 'confirmed':
      return 'bg-[#0D9488]/15 text-[#0D9488] border-[#0D9488]/30';
    case 'in_progress':
      return 'bg-[#D94618]/15 text-[#D94618] border-[#D94618]/30';
    case 'completed':
      return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
    case 'cancelled':
      return 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30';
    default:
      return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30';
  }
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
  rotisseries,
  rotisserieRewards,
  notifications,
  pendingInviteToken,
  onClearPendingInvite,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onToggleRankingVisibility,
  onSelectWorkout,
  onGoToWorkouts,
  onGoToFriends,
  referralPointsCount,
  onGoToReferrals,
  onOpenNotificationCenter,
  externalSelectedRotisserieId,
  onClearExternalRotisserie,
}: RodizioTabProps) {
  const [subTab, setSubTab] = useState<'encontros' | 'temporada'>('temporada');
  const [creating, setCreating] = useState(false);
  const [selectedRotisserieId, setSelectedRotisserieId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [quickError, setQuickError] = useState<string | null>(null);

  useEffect(() => {
    if (externalSelectedRotisserieId) {
      setSubTab('encontros');
      setSelectedRotisserieId(externalSelectedRotisserieId);
      onClearExternalRotisserie?.();
    }
  }, [externalSelectedRotisserieId, onClearExternalRotisserie]);

  // Invite token preview state
  const [invitePreview, setInvitePreview] = useState<RotisserieInvitePreview | null>(null);
  const [loadingInvitePreview, setLoadingInvitePreview] = useState(false);
  const [invitePreviewError, setInvitePreviewError] = useState<string | null>(null);
  const [acceptingLinkInvite, setAcceptingLinkInvite] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Resolve deep-linked invite token (?rodizioInvite=...)
  useEffect(() => {
    if (!pendingInviteToken) {
      setInvitePreview(null);
      setInvitePreviewError(null);
      return;
    }
    let cancelled = false;
    setSubTab('encontros');
    setLoadingInvitePreview(true);
    setInvitePreviewError(null);
    resolveRodizioInviteToken(pendingInviteToken)
      .then((preview) => {
        if (cancelled) return;
        setInvitePreview(preview);
        if (preview.alreadyConfirmed) {
          setSelectedRotisserieId(preview.rotisserieId);
          onClearPendingInvite();
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setInvitePreviewError(
          err instanceof Error ? err.message : 'Convite inválido ou expirado.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingInvitePreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pendingInviteToken, onClearPendingInvite]);

  const selectedRotisserie = useMemo(
    () => rotisseries.find((r) => r.id === selectedRotisserieId) || null,
    [rotisseries, selectedRotisserieId],
  );

  const rewardByRotisserieId = useMemo(() => {
    const map: Record<string, RotisserieReward> = {};
    for (const r of rotisserieRewards) {
      map[r.rotisserieId] = r;
    }
    return map;
  }, [rotisserieRewards]);

  const totalRodizioPoints = useMemo(
    () => rotisserieRewards.reduce((sum, r) => sum + (r.points || 0), 0),
    [rotisserieRewards],
  );

  const receivedInvites = useMemo(
    () =>
      rotisseries
        .filter(
          (r) =>
            r.status !== 'completed' &&
            r.status !== 'cancelled' &&
            !r.confirmedIds.includes(currentUid) &&
            r.memberIds.includes(currentUid),
        )
        .sort((a, b) => a.scheduledAtMs - b.scheduledAtMs),
    [rotisseries, currentUid],
  );

  const upcomingRotisseries = useMemo(
    () =>
      rotisseries
        .filter(
          (r) =>
            r.status !== 'completed' &&
            r.status !== 'cancelled' &&
            r.confirmedIds.includes(currentUid),
        )
        .sort((a, b) => a.scheduledAtMs - b.scheduledAtMs),
    [rotisseries, currentUid],
  );

  const historyRotisseries = useMemo(
    () =>
      rotisseries
        .filter((r) => r.status === 'completed' || r.status === 'cancelled')
        .sort((a, b) => b.scheduledAtMs - a.scheduledAtMs),
    [rotisseries],
  );

  // Imminent workout reminder (starts within 45 min or check-in open)
  const imminentRodizio = useMemo(
    () =>
      upcomingRotisseries.find((r) => {
        const diff = r.scheduledAtMs - nowMs;
        return diff <= 45 * 60 * 1000 && diff >= -30 * 60 * 1000 && !r.checkedInIds.includes(currentUid);
      }) || null,
    [upcomingRotisseries, nowMs, currentUid],
  );

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const handleQuickRespond = async (
    rotisserieId: string,
    decision: 'accept' | 'decline',
  ) => {
    setBusyId(rotisserieId);
    setQuickError(null);
    try {
      await respondToRodizio({ rotisserieId, decision });
      if (decision === 'accept') {
        setSelectedRotisserieId(rotisserieId);
      }
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Erro ao responder convite.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAcceptLinkInvite = async () => {
    if (!invitePreview) return;
    setAcceptingLinkInvite(true);
    setInvitePreviewError(null);
    try {
      const res = await respondToRodizio({
        inviteToken: invitePreview.inviteToken,
        decision: 'accept',
      });
      onClearPendingInvite();
      setInvitePreview(null);
      setSelectedRotisserieId(res.rotisserieId);
    } catch (err) {
      setInvitePreviewError(
        err instanceof Error ? err.message : 'Não foi possível entrar no Rodízio.',
      );
    } finally {
      setAcceptingLinkInvite(false);
    }
  };

  const athleteClass = getAthleteClassForLevel(seasonProgress.currentLevel.level);
  const completedCycleSet = new Set(seasonProgress.completedCodesInCycle);
  const splitLabel = seasonProgress.cycleCodes.join('');
  const activeSessionWorkout =
    activeSession && isSessionFromToday(activeSession)
      ? rotation.orderedWorkouts.find((w) => w.id === activeSession.workoutId) || null
      : null;

  // Detail View Mode
  if (selectedRotisserie && subTab === 'encontros') {
    return (
      <RodizioDetailView
        rotisserie={selectedRotisserie}
        currentUid={currentUid}
        acceptedFriendIds={acceptedFriendIds}
        friendProfiles={friendProfiles}
        onBack={() => setSelectedRotisserieId(null)}
      />
    );
  }

  // Creation Flow Mode
  if (creating && subTab === 'encontros') {
    return (
      <RodizioCreateFlow
        currentDisplayName={currentDisplayName}
        acceptedFriendIds={acceptedFriendIds}
        friendProfiles={friendProfiles}
        onClose={() => setCreating(false)}
        onCreated={(rotisserieId) => {
          setCreating(false);
          setSelectedRotisserieId(rotisserieId);
        }}
        onGoToFriends={onGoToFriends}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Sub-navigation switcher: Temporada & Ranking | Rodízio Social */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14171E] p-1">
          <button
            type="button"
            onClick={() => setSubTab('temporada')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer ${
              subTab === 'temporada'
                ? 'bg-[#111317] dark:bg-[#D94618] text-white shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>Temporada & Ranking</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('encontros')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer ${
              subTab === 'encontros'
                ? 'bg-[#111317] dark:bg-[#D94618] text-white shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Rodízio Social</span>
            {receivedInvites.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-[#D94618] text-white font-mono text-[10px] font-bold">
                {receivedInvites.length}
              </span>
            )}
          </button>
        </div>

        {/* Notifications Bell (Unified Notification Center) */}
        <button
          type="button"
          onClick={onOpenNotificationCenter}
          className="relative inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14171E] px-3.5 py-2 text-xs font-semibold text-[#111317] dark:text-zinc-200 hover:border-[#D94618]/50 transition cursor-pointer"
        >
          <Bell className="w-4 h-4 text-[#D94618]" />
          <span>Notificações</span>
          {unreadNotificationsCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-md bg-[#D94618] text-white font-mono text-[10px] font-bold">
              {unreadNotificationsCount}
            </span>
          )}
        </button>
      </div>

      {/* ================================================================ */}
      {/* SUB-TAB 1: ENCONTROS (RODÍZIO SOCIAL)                             */}
      {/* ================================================================ */}
      {subTab === 'encontros' && (
        <div className="space-y-6">
          {/* Pending Invite Link Banner (?rodizioInvite=token) */}
          {(loadingInvitePreview || invitePreview || invitePreviewError) && (
            <section className="rounded-3xl border-2 border-[#D94618]/50 bg-white dark:bg-[#14171E] p-5 space-y-4 shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#D94618]/15 flex items-center justify-center shrink-0">
                    <Link2 className="w-5 h-5 text-[#D94618]" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#D94618]">
                      Convite por link recebido
                    </p>
                    <h2 className="font-display text-lg font-bold text-[#111317] dark:text-zinc-100">
                      {loadingInvitePreview
                        ? 'Validando convite...'
                        : invitePreview
                          ? invitePreview.title
                          : 'Convite indisponível'}
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInvitePreview(null);
                    setInvitePreviewError(null);
                    onClearPendingInvite();
                  }}
                  className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {loadingInvitePreview && (
                <div className="flex items-center gap-2 text-xs text-zinc-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#D94618]" />
                  Verificando vagas disponíveis...
                </div>
              )}

              {invitePreviewError && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{invitePreviewError}</span>
                </div>
              )}

              {invitePreview && !loadingInvitePreview && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl bg-zinc-50 dark:bg-[#1B1F29] p-3">
                      <p className="text-zinc-500 dark:text-zinc-400">Quando</p>
                      <p className="font-semibold text-[#111317] dark:text-zinc-100 mt-0.5">
                        {formatRodizioDateTime(invitePreview.scheduledAtMs)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-zinc-50 dark:bg-[#1B1F29] p-3">
                      <p className="text-zinc-500 dark:text-zinc-400">Local</p>
                      <p className="font-semibold text-[#111317] dark:text-zinc-100 mt-0.5 truncate">
                        {invitePreview.locationName}
                      </p>
                    </div>
                    <div className="rounded-xl bg-zinc-50 dark:bg-[#1B1F29] p-3">
                      <p className="text-zinc-500 dark:text-zinc-400">Vagas</p>
                      <p className="font-semibold text-[#0D9488] mt-0.5">
                        {invitePreview.slotsAvailable > 0
                          ? `${invitePreview.slotsAvailable} livre(s) (${invitePreview.confirmedCount}/${invitePreview.maxParticipants})`
                          : 'Lotado (6/6)'}
                      </p>
                    </div>
                  </div>

                  {invitePreview.hasDailyClaimConflict && (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      Atenção: você já pontuou em outro Rodízio nessa data ({invitePreview.dateKey}).
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setInvitePreview(null);
                        onClearPendingInvite();
                      }}
                      className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                    >
                      Agora não
                    </button>
                    <button
                      type="button"
                      disabled={
                        acceptingLinkInvite ||
                        invitePreview.slotsAvailable <= 0 ||
                        invitePreview.status === 'cancelled' ||
                        invitePreview.status === 'completed' ||
                        invitePreview.hasDailyClaimConflict
                      }
                      onClick={handleAcceptLinkInvite}
                      className="px-5 py-2.5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                    >
                      {acceptingLinkInvite ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                      Aceitar e entrar no Rodízio
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Imminent Reminder Banner */}
          {imminentRodizio && (
            <div className="rounded-2xl border border-[#D94618]/40 bg-[#D94618]/10 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Navigation className="w-5 h-5 text-[#D94618] shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm">
                  <p className="font-bold text-[#111317] dark:text-zinc-100">
                    {getCheckinWindowState(imminentRodizio.scheduledAtMs, nowMs) === 'open'
                      ? `Check-in GPS aberto agora: ${imminentRodizio.title}`
                      : `Lembrete: "${imminentRodizio.title}" começa em breve!`}
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-300 text-xs mt-0.5">
                    {imminentRodizio.locationName} · {formatRodizioDateTime(imminentRodizio.scheduledAtMs)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRotisserieId(imminentRodizio.id)}
                className="px-4 py-2 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-xs font-bold shrink-0 transition cursor-pointer"
              >
                Abrir e fazer check-in
              </button>
            </div>
          )}

          {/* Rodízio Social Hero */}
          <section className="relative bg-[#111317] dark:bg-[#14171E] dark:border dark:border-zinc-800 text-white rounded-3xl overflow-hidden p-5 sm:p-6 lg:p-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-25 blur-3xl bg-[#D94618]"
            />

            <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex items-start gap-4 min-w-0">
                <div className="w-14 h-14 rounded-2xl bg-[#D94618]/20 border border-[#D94618]/40 flex items-center justify-center shrink-0">
                  <Flame className="w-8 h-8 text-[#D94618] fill-[#F59E0B]" strokeWidth={1.9} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#F59E0B]">
                    Rodízio ForjaFit · Treinos coletivos com GPS
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white mt-0.5">
                    Treine em grupo e multiplique seu Foguinho
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-300 mt-1.5 max-w-2xl leading-relaxed">
                    Agende encontros com até <strong className="text-white">6 amigos</strong> na academia, valide a presença pelo GPS (raio de 100 m) e conquiste de{' '}
                    <strong className="text-[#F59E0B]">2 a 6 pontos de Foguinho</strong> integrados ao seu ranking.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCreating(true)}
                className="w-full lg:w-auto min-h-[48px] px-5 py-3 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] active:scale-[0.98] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer shrink-0 shadow-lg shadow-[#D94618]/20"
              >
                <Plus className="w-5 h-5" />
                <span>Criar novo Rodízio</span>
              </button>
            </div>

            {/* 3 KPIs Strip */}
            <div className="relative mt-5 pt-5 border-t border-white/10 grid grid-cols-3 gap-4">
              <div>
                <p className="text-[11px] text-zinc-400">Foguinho via Rodízios</p>
                <p className="font-display text-lg sm:text-xl font-bold text-[#F59E0B] tabular-nums mt-0.5">
                  +{totalRodizioPoints}{' '}
                  <span className="text-xs font-normal text-zinc-400">pts</span>
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Próximos encontros</p>
                <p className="font-display text-lg sm:text-xl font-bold text-white tabular-nums mt-0.5">
                  {upcomingRotisseries.length}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Convites pendentes</p>
                <p className="font-display text-lg sm:text-xl font-bold text-white tabular-nums mt-0.5">
                  {receivedInvites.length}
                </p>
              </div>
            </div>
          </section>

          {quickError && (
            <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{quickError}</span>
            </div>
          )}

          {/* RECEIVED INVITES SECTION */}
          {receivedInvites.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-base font-bold text-[#111317] dark:text-zinc-100 flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#D94618]" />
                Convites recebidos ({receivedInvites.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {receivedInvites.map((ev) => {
                  const slotsLeft = Math.max(0, RODIZIO_MAX_PARTICIPANTS - ev.confirmedIds.length);
                  return (
                    <div
                      key={ev.id}
                      className="rounded-2xl border-2 border-amber-500/35 bg-white dark:bg-[#14171E] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                            Convite de {ev.creatorName}
                          </p>
                          <h3 className="font-display text-base font-bold text-[#111317] dark:text-zinc-100 truncate">
                            {ev.title}
                          </h3>
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border shrink-0 ${getStatusBadgeClasses(ev.status)}`}
                        >
                          {ROTISSERIE_STATUS_LABELS[ev.status]}
                        </span>
                      </div>

                      <div className="space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                        <p className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[#D94618] shrink-0" />
                          {formatRodizioDateTime(ev.scheduledAtMs)}
                        </p>
                        <p className="flex items-center gap-1.5 truncate">
                          <MapPin className="w-3.5 h-3.5 text-[#D94618] shrink-0" />
                          <span className="truncate">{ev.locationName}</span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                          {ev.confirmedIds.length}/{RODIZIO_MAX_PARTICIPANTS} confirmados ·{' '}
                          {slotsLeft} {slotsLeft === 1 ? 'vaga livre' : 'vagas livres'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busyId === ev.id || slotsLeft === 0}
                          onClick={() => handleQuickRespond(ev.id, 'accept')}
                          className="flex-1 py-2 px-3 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                        >
                          {busyId === ev.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          Aceitar
                        </button>
                        <button
                          type="button"
                          disabled={busyId === ev.id}
                          onClick={() => handleQuickRespond(ev.id, 'decline')}
                          className="py-2 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-[#1B1F29] transition cursor-pointer disabled:opacity-50"
                        >
                          Recusar
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedRotisserieId(ev.id)}
                          className="py-2 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-[#111317] dark:text-zinc-100 hover:border-[#D94618]/50 transition cursor-pointer"
                        >
                          Detalhes
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* UPCOMING SCHEDULED RODÍZIOS */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#111317] dark:text-zinc-100 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#D94618]" />
                Próximos Rodízios agendados
              </h2>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Ordem cronológica
              </span>
            </div>

            {upcomingRotisseries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#14171E] p-8 text-center space-y-3">
                <div className="mx-auto w-12 h-12 rounded-2xl bg-[#D94618]/10 flex items-center justify-center">
                  <Flame className="w-6 h-6 text-[#D94618]" />
                </div>
                <div className="space-y-1">
                  <p className="font-display text-base font-bold text-[#111317] dark:text-zinc-100">
                    Nenhum Rodízio agendado ainda
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                    Chame de 1 a 5 amigos para treinar na mesma academia, valide pelo GPS e ganhe até +6 pontos de Foguinho em um único encontro!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCreating(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] px-4 py-2.5 text-xs font-bold text-white transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Criar meu primeiro Rodízio
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {upcomingRotisseries.map((ev) => {
                  const slotsLeft = Math.max(0, RODIZIO_MAX_PARTICIPANTS - ev.confirmedIds.length);
                  const checkinState = getCheckinWindowState(ev.scheduledAtMs, nowMs);
                  const userCheckedIn = ev.checkedInIds.includes(currentUid);

                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedRotisserieId(ev.id)}
                      className="text-left rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#14171E] hover:border-[#D94618]/60 p-4 space-y-3 transition shadow-xs cursor-pointer group"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-bold text-[#111317] dark:text-zinc-100 truncate group-hover:text-[#D94618] transition">
                            {ev.title}
                          </h3>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Org. {ev.creatorName}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border shrink-0 ${getStatusBadgeClasses(ev.status)}`}
                        >
                          {ROTISSERIE_STATUS_LABELS[ev.status]}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                        <p className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#D94618] shrink-0" />
                          <span className="font-medium">{formatRodizioDateTime(ev.scheduledAtMs)}</span>
                        </p>
                        <p className="flex items-center gap-1.5 truncate">
                          <MapPin className="w-3.5 h-3.5 text-[#D94618] shrink-0" />
                          <span className="truncate">{ev.locationName}</span>
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#111317] dark:text-zinc-100 tabular-nums">
                            {ev.confirmedIds.length}/{RODIZIO_MAX_PARTICIPANTS}
                          </span>
                          <span className="text-zinc-500 dark:text-zinc-400">
                            ({slotsLeft === 0 ? 'Lotado' : `${slotsLeft} ${slotsLeft === 1 ? 'vaga' : 'vagas'}`})
                          </span>
                        </div>

                        {userCheckedIn ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Check-in OK
                          </span>
                        ) : checkinState === 'open' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#D94618]">
                            <Navigation className="w-3.5 h-3.5" />
                            Check-in aberto!
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-zinc-400 group-hover:text-[#D94618]">
                            Ver detalhes
                            <ChevronRight className="w-4 h-4" />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* HISTORY SECTION (COMPLETED & CANCELLED) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#111317] dark:text-zinc-100 flex items-center gap-2">
                <History className="w-4 h-4 text-[#0D9488]" />
                Histórico de Rodízios ({historyRotisseries.length})
              </h2>
              <span className="font-mono text-xs font-bold text-[#D94618] tabular-nums">
                Total acumulado: +{totalRodizioPoints} 🔥
              </span>
            </div>

            {historyRotisseries.length === 0 ? (
              <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#14171E] p-5 text-xs text-zinc-500 dark:text-zinc-400">
                Seus Rodízios concluídos e cancelados aparecerão aqui com a lista de presentes e pontos conquistados.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#14171E] overflow-hidden">
                {historyRotisseries.map((ev) => {
                  const reward = rewardByRotisserieId[ev.id];
                  const earnedPts = reward ? reward.points : 0;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedRotisserieId(ev.id)}
                      className="w-full text-left p-4 hover:bg-zinc-50 dark:hover:bg-[#1B1F29] transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-sm sm:text-base font-bold text-[#111317] dark:text-zinc-100 truncate">
                            {ev.title}
                          </h3>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${getStatusBadgeClasses(ev.status)}`}
                          >
                            {ROTISSERIE_STATUS_LABELS[ev.status]}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                          {formatRodizioDateTime(ev.scheduledAtMs)} · {ev.locationName}
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                        {ev.status === 'completed' && (
                          <div className="text-right">
                            <p className="font-mono text-xs font-bold text-[#D94618] tabular-nums">
                              {earnedPts > 0 ? `+${earnedPts} 🔥` : '0 pts'}
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {ev.validCheckinsCount} presente(s)
                            </p>
                          </div>
                        )}
                        <ChevronRight className="w-4 h-4 text-zinc-400" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================================================================ */}
      {/* SUB-TAB 2: TEMPORADA & RANKING (EXISTING FOGUINHO SYSTEM)        */}
      {/* ================================================================ */}
      {subTab === 'temporada' && (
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
                    Conclua e feche o treino <strong className="font-semibold text-white">no mesmo dia</strong> ou participe de um{' '}
                    <strong className="font-semibold text-[#F59E0B]">Rodízio com amigos</strong> para somar pontos no foguinho, avançar de nível e competir no semestre (reset em{' '}
                    <span className="font-mono text-white">{seasonProgress.season.nextResetDateLabel}</span>
                    ). Ao passar de <strong className="font-semibold text-white">3 dias sem pontuar</strong>, o foguinho zera.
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
                  foguinho foi zerado. Feche um treino ou participe de um Rodízio hoje para reacender sua pontuação!
                </span>
              </div>
            ) : stats.daysSinceLastWorkout !== null &&
              stats.daysSinceLastWorkout >= 2 &&
              stats.daysSinceLastWorkout <= 3 ? (
              <div className="relative mt-4 rounded-2xl bg-amber-500/15 border border-amber-400/35 px-4 py-3 flex items-center gap-2.5 text-xs text-amber-100">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                <span>
                  {stats.daysSinceLastWorkout === 3
                    ? 'Último dia! Feche um treino ou Rodízio hoje para não zerar a pontuação do foguinho.'
                    : 'Você está há 2 dias sem pontuar — feche um treino até amanhã para manter o foguinho aceso.'}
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
                    {seasonProgress.seasonWorkouts === 1 ? 'ponto' : 'pontos'}
                  </span>
                </p>
                <p className="text-[11px] font-mono text-[#F59E0B] tabular-nums">
                  {stats.currentStreakDays}{' '}
                  {stats.currentStreakDays === 1 ? 'dia seguido' : 'dias seguidos'}
                  {totalRodizioPoints > 0 ? ` · +${totalRodizioPoints} Rodízio` : ''}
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

          {/* Indique e Ganhe Quick-Action Banner */}
          <section className="bg-white dark:bg-[#14171E] rounded-2xl border border-[#D94618]/25 dark:border-[#D94618]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#D94618]/12 text-[#D94618] flex items-center justify-center shrink-0">
                <Gift className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-sm font-bold text-[#111317] dark:text-zinc-100">
                    Indique e Ganhe · +1 Foguinho por amigo
                  </h2>
                  {referralPointsCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-[#D94618]/12 text-[#D94618] font-mono text-[11px] font-bold tabular-nums">
                      +{referralPointsCount} 🔥 ganhos
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Compartilhe seu link exclusivo. Cada novo cadastro válido soma +1 Foguinho direto no seu ranking.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToReferrals}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <span>Meu link de indicação</span>
              <ChevronRight className="w-4 h-4" />
            </button>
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
      )}
    </div>
  );
}
