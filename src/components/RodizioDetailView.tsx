import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Edit3,
  Flame,
  Loader2,
  LogOut,
  MapPin,
  Navigation,
  Share2,
  ShieldCheck,
  Trophy,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  ROTISSERIE_INVITE_STATUS_LABELS,
  ROTISSERIE_STATUS_LABELS,
  type AthleteProfile,
  type Rotisserie,
  type RotisserieMember,
  type RotisserieReward,
  type SelectedLocation,
} from '../types/gym';
import {
  cancelRodizio,
  canFinalizeRodizio,
  combineDateAndTimeToMs,
  finalizeRodizio,
  formatRodizioDateInput,
  formatRodizioDateTime,
  formatRodizioTimeOnly,
  getCheckinWindowState,
  getInviteShareUrl,
  getWhatsAppShareUrl,
  inviteFriendsToRodizio,
  performRodizioCheckin,
  requestBrowserGpsPosition,
  respondToRodizio,
  RODIZIO_MAX_PARTICIPANTS,
  subscribeToRodizioMembers,
  subscribeToRodizioRewardsForEvent,
  updateRodizio,
  type RodizioApiError,
} from '../lib/rodizioService';
import { RodizioMapPreview } from './RodizioMapPreview';
import { RodizioLocationPicker } from './RodizioLocationPicker';

interface RodizioDetailViewProps {
  rotisserie: Rotisserie;
  currentUid: string;
  acceptedFriendIds: string[];
  friendProfiles: Record<string, AthleteProfile>;
  onBack: () => void;
}

const SCORE_TABLE = [
  { people: 2, points: 2 },
  { people: 3, points: 3 },
  { people: 4, points: 4 },
  { people: 5, points: 5 },
  { people: 6, points: 6 },
];

export const RodizioDetailView: React.FC<RodizioDetailViewProps> = ({
  rotisserie,
  currentUid,
  acceptedFriendIds,
  friendProfiles,
  onBack,
}) => {
  const [members, setMembers] = useState<RotisserieMember[]>([]);
  const [eventRewards, setEventRewards] = useState<RotisserieReward[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);

  // Action states
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [checkinFeedback, setCheckinFeedback] = useState<{
    tone: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Inline modals
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [selectedNewFriends, setSelectedNewFriends] = useState<string[]>([]);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editTitle, setEditTitle] = useState(rotisserie.title);
  const [editDateStr, setEditDateStr] = useState(formatRodizioDateInput(rotisserie.scheduledAtMs));
  const [editTimeStr, setEditTimeStr] = useState(formatRodizioTimeOnly(rotisserie.scheduledAtMs));
  const [editLocation, setEditLocation] = useState<SelectedLocation>({
    locationName: rotisserie.locationName,
    address: rotisserie.address,
    placeId: rotisserie.placeId || '',
    latitude: rotisserie.latitude,
    longitude: rotisserie.longitude,
  });

  const autoFinalizeAttemptedRef = useRef(false);

  // Tick every 20 seconds so check-in window & finalize eligibility stay live
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 20000);
    return () => window.clearInterval(id);
  }, []);

  // Sync edit defaults if rotisserie updates
  useEffect(() => {
    setEditTitle(rotisserie.title);
    setEditDateStr(formatRodizioDateInput(rotisserie.scheduledAtMs));
    setEditTimeStr(formatRodizioTimeOnly(rotisserie.scheduledAtMs));
    setEditLocation({
      locationName: rotisserie.locationName,
      address: rotisserie.address,
      placeId: rotisserie.placeId || '',
      latitude: rotisserie.latitude,
      longitude: rotisserie.longitude,
    });
  }, [rotisserie]);

  useEffect(() => {
    const unsubMembers = subscribeToRodizioMembers(rotisserie.id, setMembers);
    const unsubRewards = subscribeToRodizioRewardsForEvent(
      rotisserie.id,
      currentUid,
      setEventRewards,
    );
    return () => {
      unsubMembers();
      unsubRewards();
    };
  }, [rotisserie.id, currentUid]);

  const isCreator = rotisserie.creatorId === currentUid;
  const isConfirmed = rotisserie.confirmedIds.includes(currentUid);
  const hasCheckedIn = rotisserie.checkedInIds.includes(currentUid);
  const myMember = members.find((m) => m.userId === currentUid) || null;
  const isPendingInvite =
    !isConfirmed &&
    rotisserie.memberIds.includes(currentUid) &&
    (!myMember || myMember.invitationStatus === 'pending');

  const slotsRemaining = Math.max(0, RODIZIO_MAX_PARTICIPANTS - rotisserie.confirmedIds.length);
  const hasStarted = nowMs >= rotisserie.scheduledAtMs;
  const canCreatorEdit =
    isCreator &&
    !hasStarted &&
    (rotisserie.status === 'scheduled' || rotisserie.status === 'confirmed');
  const canCreatorCancel =
    isCreator && rotisserie.status !== 'completed' && rotisserie.status !== 'cancelled';
  const canGuestLeave =
    !isCreator &&
    isConfirmed &&
    !hasStarted &&
    (rotisserie.status === 'scheduled' || rotisserie.status === 'confirmed');

  const checkinWindowState = getCheckinWindowState(rotisserie.scheduledAtMs, nowMs);
  const eligibleToFinalize = isConfirmed && canFinalizeRodizio(rotisserie, nowMs);

  // Auto-finalize once check-in window closes so results & points appear automatically
  useEffect(() => {
    const windowClosed = nowMs > rotisserie.scheduledAtMs + 30 * 60 * 1000;
    if (
      windowClosed &&
      isConfirmed &&
      rotisserie.status !== 'completed' &&
      rotisserie.status !== 'cancelled' &&
      !autoFinalizeAttemptedRef.current
    ) {
      autoFinalizeAttemptedRef.current = true;
      finalizeRodizio(rotisserie.id).catch(() => {
        autoFinalizeAttemptedRef.current = false;
      });
    }
  }, [isConfirmed, nowMs, rotisserie.id, rotisserie.scheduledAtMs, rotisserie.status]);

  const confirmedMembers = useMemo(
    () => members.filter((m) => m.invitationStatus === 'accepted'),
    [members],
  );
  const pendingMembers = useMemo(
    () => members.filter((m) => m.invitationStatus === 'pending'),
    [members],
  );
  const attendedMembers = useMemo(
    () => confirmedMembers.filter((m) => m.checkedIn || rotisserie.checkedInIds.includes(m.userId)),
    [confirmedMembers, rotisserie.checkedInIds],
  );
  const absentMembers = useMemo(
    () => confirmedMembers.filter((m) => !m.checkedIn && !rotisserie.checkedInIds.includes(m.userId)),
    [confirmedMembers, rotisserie.checkedInIds],
  );

  const myReward = eventRewards.find((r) => r.userId === currentUid) || null;

  const invitableFriends = useMemo(() => {
    const existingIds = new Set(members.map((m) => m.userId));
    return acceptedFriendIds
      .filter((uid) => !existingIds.has(uid) && uid !== currentUid)
      .map((uid) => ({ uid, profile: friendProfiles[uid] }));
  }, [acceptedFriendIds, currentUid, friendProfiles, members]);

  const shareUrl = getInviteShareUrl(rotisserie.inviteToken);
  const whatsAppUrl = getWhatsAppShareUrl(rotisserie);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setActionError('Não foi possível copiar automaticamente. Selecione e copie o link manualmente.');
    }
  };

  const handleRespond = async (decision: 'accept' | 'decline' | 'leave') => {
    setBusyAction(decision);
    setActionError(null);
    setActionSuccess(null);
    try {
      await respondToRodizio({ rotisserieId: rotisserie.id, decision });
      setConfirmLeave(false);
      if (decision === 'accept') {
        setActionSuccess('Presença confirmada! Nos vemos no treino.');
      } else if (decision === 'decline') {
        onBack();
      } else {
        onBack();
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao responder convite.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCheckin = async () => {
    setBusyAction('checkin');
    setCheckinFeedback(null);
    setActionError(null);

    // Quick UX pre-checks before requesting GPS permission
    if (hasCheckedIn) {
      setCheckinFeedback({
        tone: 'success',
        text: 'Check-in já realizado! Sua presença já está registrada neste Rodízio.',
      });
      setBusyAction(null);
      return;
    }
    if (checkinWindowState === 'too_early') {
      const openTime = formatRodizioTimeOnly(rotisserie.scheduledAtMs - 15 * 60 * 1000);
      setCheckinFeedback({
        tone: 'warning',
        text: `Horário de check-in ainda não iniciado. O check-in libera 15 minutos antes (${openTime}).`,
      });
      setBusyAction(null);
      return;
    }
    if (checkinWindowState === 'closed') {
      setCheckinFeedback({
        tone: 'error',
        text: 'Prazo de check-in encerrado. A tolerância máxima é de 30 minutos após o horário marcado.',
      });
      setBusyAction(null);
      return;
    }

    try {
      // Request GPS ONLY when user explicitly triggers check-in
      const gps = await requestBrowserGpsPosition();
      const res = await performRodizioCheckin({
        rotisserieId: rotisserie.id,
        latitude: gps.latitude,
        longitude: gps.longitude,
        accuracyMeters: gps.accuracyMeters,
        clientTimestampMs: gps.timestampMs,
      });
      setCheckinFeedback({
        tone: 'success',
        text: res.message,
      });
    } catch (err) {
      const apiErr = err as RodizioApiError;
      const tone =
        apiErr.code === 'ALREADY_CHECKED_IN'
          ? 'success'
          : apiErr.code === 'TOO_EARLY'
            ? 'warning'
            : 'error';
      setCheckinFeedback({
        tone,
        text: apiErr.message || 'Não foi possível validar seu check-in agora.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleFinalize = async () => {
    setBusyAction('finalize');
    setActionError(null);
    try {
      await finalizeRodizio(rotisserie.id);
      setActionSuccess('Rodízio concluído e pontuação de Foguinho calculada!');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao encerrar o Rodízio.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelEvent = async () => {
    setBusyAction('cancel');
    setActionError(null);
    try {
      await cancelRodizio(rotisserie.id);
      setConfirmCancel(false);
      setActionSuccess('Rodízio cancelado e participantes notificados.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao cancelar Rodízio.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveEdit = async () => {
    const nextMs = combineDateAndTimeToMs(editDateStr, editTimeStr);
    if (Number.isNaN(nextMs) || nextMs <= Date.now() + 60 * 1000) {
      setActionError('Escolha uma data e horário futuros válidos.');
      return;
    }
    setBusyAction('edit');
    setActionError(null);
    try {
      await updateRodizio({
        rotisserieId: rotisserie.id,
        title: editTitle.trim(),
        scheduledAtMs: nextMs,
        location: editLocation,
      });
      setShowEditModal(false);
      setActionSuccess('Informações atualizadas! Alterações de horário/local notificam os participantes.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao atualizar o Rodízio.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendMoreInvites = async () => {
    if (selectedNewFriends.length === 0) return;
    setBusyAction('invite');
    setActionError(null);
    try {
      const res = await inviteFriendsToRodizio(rotisserie.id, selectedNewFriends);
      setSelectedNewFriends([]);
      setShowInviteModal(false);
      setActionSuccess(`${res.invitedCount} novo(s) convite(s) enviado(s)!`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao enviar convites.');
    } finally {
      setBusyAction(null);
    }
  };

  const statusBadgeStyle = (() => {
    switch (rotisserie.status) {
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
  })();

  return (
    <div className="space-y-5">
      {/* Top back bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14171E] px-3.5 py-2 text-xs font-semibold text-[#111317] dark:text-zinc-200 hover:border-[#D94618]/50 transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar para Rodízio
        </button>

        <span
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${statusBadgeStyle}`}
        >
          {ROTISSERIE_STATUS_LABELS[rotisserie.status]}
        </span>
      </div>

      {/* Main Header Card */}
      <section className="bg-[#111317] dark:bg-[#14171E] dark:border dark:border-zinc-800 text-white rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs font-medium text-[#F59E0B] inline-flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 fill-[#F59E0B] text-[#D94618]" />
              Organizado por {rotisserie.creatorName}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {rotisserie.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-zinc-300 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[#D94618]" />
                {formatRodizioDateTime(rotisserie.scheduledAtMs)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#0D9488]" />
                {rotisserie.confirmedIds.length}/{RODIZIO_MAX_PARTICIPANTS} confirmados ({slotsRemaining}{' '}
                {slotsRemaining === 1 ? 'vaga' : 'vagas'})
              </span>
            </div>
          </div>

          {canCreatorEdit && (
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowEditModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Editar
              </button>
              {slotsRemaining > 0 && (
                <button
                  type="button"
                  onClick={() => setShowInviteModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Convidar
                </button>
              )}
            </div>
          )}
        </div>

        {/* Pending Invite Actions */}
        {isPendingInvite && rotisserie.status !== 'cancelled' && rotisserie.status !== 'completed' && (
          <div className="rounded-2xl bg-amber-500/15 border border-amber-400/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-amber-100">
              <p className="font-bold text-white">Você recebeu um convite para este Rodízio!</p>
              <p className="text-amber-100/90 mt-0.5">
                {slotsRemaining > 0
                  ? `Restam ${slotsRemaining} vaga(s). Confirme sua presença para participar do check-in e ganhar Foguinho.`
                  : 'Todas as vagas já foram preenchidas.'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleRespond('decline')}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
              >
                Recusar
              </button>
              <button
                type="button"
                disabled={busyAction !== null || slotsRemaining === 0}
                onClick={() => handleRespond('accept')}
                className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-xs font-bold text-white inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                {busyAction === 'accept' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                Aceitar convite
              </button>
            </div>
          </div>
        )}
      </section>

      {/* General Feedback Banners */}
      {actionError && (
        <div className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* COMPLETED RESULTS SCREEN */}
      {rotisserie.status === 'completed' && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="rounded-3xl border border-[#D94618]/35 bg-gradient-to-br from-[#111317] via-[#171A21] to-[#1D1512] text-white p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#D94618]/20 border border-[#D94618]/40 flex items-center justify-center shrink-0">
                <Trophy className="w-6 h-6 text-[#F59E0B]" />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#F59E0B]">
                  Resultado oficial do Rodízio
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-bold mt-0.5">
                  {rotisserie.pointsPerParticipant >= 2
                    ? `+${rotisserie.pointsPerParticipant} pontos de Foguinho por atleta presente! 🔥`
                    : 'Rodízio concluído sem pontuação'}
                </h2>
                <p className="text-xs text-zinc-300 mt-1">
                  {rotisserie.validCheckinsCount} check-in(s) válido(s) por GPS de{' '}
                  {rotisserie.confirmedIds.length} confirmado(s).
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 text-center shrink-0">
              <p className="text-[11px] text-zinc-300">Sua recompensa</p>
              <p className="font-display text-2xl font-bold text-[#F59E0B] tabular-nums">
                +{myReward ? myReward.points : 0}{' '}
                <span className="text-xs font-normal text-zinc-300">pts</span>
              </p>
            </div>
          </div>

          {myReward ? (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/35 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-100">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>
                Confirmado! <strong>+{myReward.points} pontos de Foguinho</strong> foram adicionados automaticamente ao seu perfil, temporada e ranking do ForjaFit.
              </span>
            </div>
          ) : hasCheckedIn && rotisserie.pointsPerParticipant >= 2 ? (
            <div className="rounded-2xl bg-amber-500/15 border border-amber-400/35 px-4 py-3 flex items-center gap-2.5 text-xs text-amber-100">
              <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                Você realizou check-in, mas já havia pontuado em outro Rodízio nesta data ({rotisserie.dateKey}) — limite de 1 Rodízio pontuado por dia.
              </span>
            </div>
          ) : rotisserie.validCheckinsCount < 2 ? (
            <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 text-xs text-zinc-200">
              São necessários pelo menos <strong>2 check-ins válidos</strong> para gerar pontos de Foguinho.
            </div>
          ) : (
            <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 text-xs text-zinc-200">
              Você não registrou check-in GPS neste encontro, portanto não recebeu pontos desta sessão.
            </div>
          )}

          {/* Attended vs Absent */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                Presentes com check-in ({attendedMembers.length})
              </p>
              {attendedMembers.length === 0 ? (
                <p className="text-xs text-zinc-400">Nenhum check-in registrado.</p>
              ) : (
                <ul className="space-y-2">
                  {attendedMembers.map((m) => (
                    <li key={m.userId} className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        {m.displayName}
                        {m.userId === currentUid && ' (Você)'}
                      </span>
                      <span className="font-mono text-[#F59E0B] font-bold">
                        +{rotisserie.pointsPerParticipant} 🔥
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Ausentes ({absentMembers.length})
              </p>
              {absentMembers.length === 0 ? (
                <p className="text-xs text-zinc-400">100% dos confirmados compareceram!</p>
              ) : (
                <ul className="space-y-2">
                  {absentMembers.map((m) => (
                    <li key={m.userId} className="flex items-center justify-between text-xs text-zinc-300">
                      <span className="inline-flex items-center gap-1.5">
                        <XCircle className="w-3.5 h-3.5 text-zinc-500" />
                        {m.displayName}
                      </span>
                      <span className="font-mono text-zinc-500">0 pts</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </motion.section>
      )}

      {/* GPS CHECK-IN CARD (Active / Scheduled Events for Confirmed Users) */}
      {isConfirmed && rotisserie.status !== 'completed' && rotisserie.status !== 'cancelled' && (
        <section className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#D94618] inline-flex items-center gap-1.5">
                <Navigation className="w-3.5 h-3.5" />
                Check-in por Geolocalização (GPS)
              </p>
              <h2 className="font-display text-lg font-bold text-[#111317] dark:text-zinc-100">
                {hasCheckedIn
                  ? 'Presença validada com sucesso!'
                  : checkinWindowState === 'open'
                    ? 'Janela de check-in aberta agora'
                    : checkinWindowState === 'too_early'
                      ? `Check-in abre às ${formatRodizioTimeOnly(rotisserie.scheduledAtMs - 15 * 60 * 1000)}`
                      : 'Janela de check-in encerrada'}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Raio de 100 m do local · Janela de -15 min até +30 min · Sua localização pessoal nunca é compartilhada com outros participantes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasCheckedIn ? (
                <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-4 py-2.5 text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  Check-in aprovado ({rotisserie.validCheckinsCount} no local)
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleCheckin}
                  className={`min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60 ${
                    checkinWindowState === 'open'
                      ? 'bg-[#D94618] hover:bg-[#BF3B12] text-white shadow-sm'
                      : 'bg-zinc-900 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white'
                  }`}
                >
                  {busyAction === 'checkin' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Validando GPS...
                    </>
                  ) : (
                    <>
                      <MapPin className="w-4 h-4" />
                      Fazer check-in
                    </>
                  )}
                </button>
              )}

              {eligibleToFinalize && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleFinalize}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                >
                  {busyAction === 'finalize' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Flame className="w-4 h-4 fill-[#F59E0B]" />
                  )}
                  Finalizar e pontuar
                </button>
              )}
            </div>
          </div>

          {checkinFeedback && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs sm:text-sm flex items-start gap-2.5 ${
                checkinFeedback.tone === 'success'
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : checkinFeedback.tone === 'warning'
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300'
              }`}
            >
              {checkinFeedback.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{checkinFeedback.text}</span>
            </div>
          )}

          <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
            <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0" />
            <span>
              Validação antifraude no servidor: distância Haversine, precisão do sinal e janela de horário verificados automaticamente.
            </span>
          </div>
        </section>
      )}

      {/* MAP & LOCATION */}
      <RodizioMapPreview
        latitude={rotisserie.latitude}
        longitude={rotisserie.longitude}
        locationName={rotisserie.locationName}
        address={rotisserie.address}
      />

      {/* PARTICIPANTS & SLOTS */}
      <section className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[#111317] dark:text-zinc-100">
              Participantes e vagas ({rotisserie.confirmedIds.length}/{RODIZIO_MAX_PARTICIPANTS})
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {slotsRemaining > 0
                ? `${slotsRemaining} vaga(s) disponível(is) · Mínimo 2 presentes para gerar Foguinho`
                : 'Grupo completo (6/6 vagas ocupadas)'}
            </p>
          </div>
        </div>

        {/* 6 Visual Slot Bar */}
        <div className="grid grid-cols-6 gap-2">
          {Array.from({ length: RODIZIO_MAX_PARTICIPANTS }).map((_, idx) => {
            const member = confirmedMembers[idx];
            const isChecked =
              member && (member.checkedIn || rotisserie.checkedInIds.includes(member.userId));
            return (
              <div
                key={idx}
                className={`rounded-xl border p-2 text-center transition ${
                  isChecked
                    ? 'border-emerald-500/50 bg-emerald-500/10'
                    : member
                      ? 'border-[#D94618]/40 bg-[#D94618]/10'
                      : 'border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#1B1F29]'
                }`}
              >
                <div className="mx-auto w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold bg-white dark:bg-[#14171E] text-[#111317] dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700">
                  {member ? member.displayName.slice(0, 2).toUpperCase() : idx + 1}
                </div>
                <p className="mt-1 truncate text-[10px] font-semibold text-zinc-600 dark:text-zinc-300">
                  {member ? member.displayName.split(' ')[0] : 'Livre'}
                </p>
              </div>
            );
          })}
        </div>

        {/* Confirmed List */}
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Confirmados ({confirmedMembers.length})
          </p>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-xl border border-zinc-200/80 dark:border-zinc-800 overflow-hidden">
            {confirmedMembers.map((m) => {
              const checked = m.checkedIn || rotisserie.checkedInIds.includes(m.userId);
              return (
                <div
                  key={m.userId}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-zinc-50/50 dark:bg-[#181C25]/50"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-[#111317] dark:bg-zinc-800 text-white flex items-center justify-center text-xs font-bold shrink-0">
                      {m.displayName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100 truncate inline-flex items-center gap-1.5">
                        <span>{m.displayName}</span>
                        {m.role === 'creator' && (
                          <Crown className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                        )}
                        {m.userId === currentUid && (
                          <span className="text-[11px] font-normal text-zinc-400">(Você)</span>
                        )}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {m.role === 'creator'
                          ? 'Organizador'
                          : m.invitedVia === 'link'
                            ? 'Entrou via link'
                            : 'Convidado pelo app'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-lg ${
                      checked
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {checked ? 'Check-in OK ✓' : 'Confirmado'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pending Invites List */}
        {pendingMembers.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Convites pendentes ({pendingMembers.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {pendingMembers.map((m) => (
                <span
                  key={m.userId}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300"
                >
                  <Clock className="w-3 h-3" />
                  {m.displayName} · {ROTISSERIE_INVITE_STATUS_LABELS[m.invitationStatus]}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* INVITE LINK & WHATSAPP SHARE */}
      {rotisserie.status !== 'completed' && rotisserie.status !== 'cancelled' && (
        <section className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-[#111317] dark:text-zinc-100">
                Link exclusivo de convite
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Compartilhe com seus parceiros de treino. O link valida vagas automaticamente.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#1B1F29] px-3 py-2.5 font-mono text-xs text-zinc-700 dark:text-zinc-300"
            />
            <button
              type="button"
              onClick={handleCopyLink}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#1B1F29] hover:border-[#D94618]/50 text-xs font-semibold text-[#111317] dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-500" />
                  Copiado!
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#D94618]" />
                  Copiar link
                </>
              )}
            </button>
            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#1FB857] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition shrink-0"
            >
              <Share2 className="w-4 h-4" />
              WhatsApp
            </a>
          </div>
        </section>
      )}

      {/* FOGUINHO SCORING TABLE */}
      <section className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm sm:text-base font-bold text-[#111317] dark:text-zinc-100 inline-flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-[#D94618] fill-[#F59E0B]" />
            Tabela de pontuação do Rodízio
          </h2>
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            1 ponto por presente (mín. 2)
          </span>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {SCORE_TABLE.map((row) => {
            const isActiveTier = rotisserie.validCheckinsCount === row.people;
            return (
              <div
                key={row.people}
                className={`rounded-xl border p-2.5 text-center ${
                  isActiveTier
                    ? 'border-[#D94618] bg-[#D94618]/10'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#1B1F29]'
                }`}
              >
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{row.people} pessoas</p>
                <p className="font-display text-base font-bold text-[#111317] dark:text-zinc-100 mt-0.5 tabular-nums">
                  +{row.points} 🔥
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* DANGER / LEAVE ACTIONS */}
      {(canCreatorCancel || canGuestLeave) && (
        <section className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-3">
          {canCreatorCancel && !confirmCancel && (
            <button
              type="button"
              onClick={() => setConfirmCancel(true)}
              className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
            >
              <XCircle className="w-4 h-4" />
              Cancelar este Rodízio
            </button>
          )}
          {canCreatorCancel && confirmCancel && (
            <div className="flex flex-wrap items-center gap-2 w-full justify-between">
              <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                Tem certeza? Todos os participantes serão notificados do cancelamento.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                >
                  Manter
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleCancelEvent}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {busyAction === 'cancel' ? 'Cancelando...' : 'Confirmar cancelamento'}
                </button>
              </div>
            </div>
          )}

          {canGuestLeave && !confirmLeave && (
            <button
              type="button"
              onClick={() => setConfirmLeave(true)}
              className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sair do Rodízio
            </button>
          )}
          {canGuestLeave && confirmLeave && (
            <div className="flex flex-wrap items-center gap-2 w-full justify-between">
              <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                Confirmar saída? Sua vaga voltará a ficar livre para outros atletas.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmLeave(false)}
                  className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                >
                  Ficar
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleRespond('leave')}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {busyAction === 'leave' ? 'Saindo...' : 'Confirmar saída'}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* EDIT MODAL (Creator Only Before Start) */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-[#111317] dark:text-zinc-100">
                Editar Rodízio
              </h3>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Nome do Rodízio</label>
                <input
                  type="text"
                  maxLength={80}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#1B1F29] px-3 py-2.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Data</label>
                  <input
                    type="date"
                    min={formatRodizioDateInput(Date.now())}
                    value={editDateStr}
                    onChange={(e) => setEditDateStr(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#1B1F29] px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Horário</label>
                  <input
                    type="time"
                    value={editTimeStr}
                    onChange={(e) => setEditTimeStr(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#1B1F29] px-3 py-2.5 text-sm"
                  />
                </div>
              </div>
              <RodizioLocationPicker value={editLocation} onChange={setEditLocation} />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleSaveEdit}
                className="px-5 py-2 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {busyAction === 'edit' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Salvar alterações
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INVITE MORE FRIENDS MODAL */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-[#111317] dark:text-zinc-100">
                Convidar mais amigos
              </h3>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {invitableFriends.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Todos os seus amigos do aplicativo já foram convidados ou você ainda não possui amigos adicionados. Use o link de convite acima!
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {invitableFriends.map(({ uid, profile }) => {
                  const selected = selectedNewFriends.includes(uid);
                  return (
                    <button
                      key={uid}
                      type="button"
                      onClick={() =>
                        setSelectedNewFriends((prev) =>
                          prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
                        )
                      }
                      className={`w-full flex items-center justify-between rounded-xl border p-3 text-left text-xs font-semibold cursor-pointer ${
                        selected
                          ? 'border-[#D94618] bg-[#D94618]/10'
                          : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#1B1F29]'
                      }`}
                    >
                      <span>{profile?.displayName || 'Atleta'}</span>
                      {selected && <Check className="w-4 h-4 text-[#D94618]" />}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
              >
                Fechar
              </button>
              {invitableFriends.length > 0 && (
                <button
                  type="button"
                  disabled={selectedNewFriends.length === 0 || busyAction !== null}
                  onClick={handleSendMoreInvites}
                  className="px-4 py-2 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {busyAction === 'invite' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Enviar ({selectedNewFriends.length})
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
