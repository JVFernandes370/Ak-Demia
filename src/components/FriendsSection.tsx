import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Flame,
  RefreshCw,
  Shield,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  findAthleteByFriendCode,
  getAthleteClassForLevel,
  getFriendOtherName,
  getFriendOtherUserId,
  normalizeFriendCode,
} from '../lib/gymService';
import type {
  AthleteProfile,
  Friendship,
  SeasonLeaderboardEntry,
} from '../types/gym';

interface FriendsSectionProps {
  currentUid: string;
  myFriendCode: string;
  acceptsFriendRequests: boolean;
  togglingAcceptsRequests: boolean;
  friendships: Friendship[];
  friendProfiles: Record<string, AthleteProfile>;
  loadingFriends: boolean;
  leaderboard: SeasonLeaderboardEntry[];
  onToggleAcceptsRequests: () => Promise<void>;
  onSendFriendRequest: (targetUid: string, targetDisplayName: string) => Promise<void>;
  onAcceptFriendRequest: (friendshipId: string) => Promise<void>;
  onRemoveFriendship: (friendshipId: string, label: string) => Promise<void>;
  onRefreshFriends: () => Promise<void>;
}

export function FriendsSection({
  currentUid,
  myFriendCode,
  acceptsFriendRequests,
  togglingAcceptsRequests,
  friendships,
  friendProfiles,
  loadingFriends,
  leaderboard,
  onToggleAcceptsRequests,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onRemoveFriendship,
  onRefreshFriends,
}: FriendsSectionProps) {
  const [codeInput, setCodeInput] = useState('');
  const [submittingCode, setSubmittingCode] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const incomingRequests = useMemo(
    () =>
      friendships.filter(
        (f) => f.status === 'pending' && f.recipientId === currentUid,
      ),
    [friendships, currentUid],
  );

  const outgoingRequests = useMemo(
    () =>
      friendships.filter(
        (f) => f.status === 'pending' && f.requesterId === currentUid,
      ),
    [friendships, currentUid],
  );

  const acceptedFriends = useMemo(
    () => friendships.filter((f) => f.status === 'accepted'),
    [friendships],
  );

  const connectedUidSet = useMemo(() => {
    const set = new Set<string>([currentUid]);
    friendships.forEach((f) => {
      set.add(f.requesterId);
      set.add(f.recipientId);
    });
    return set;
  }, [friendships, currentUid]);

  const leaderboardSuggestions = useMemo(
    () =>
      leaderboard
        .filter((entry) => !connectedUidSet.has(entry.ownerId))
        .slice(0, 4),
    [leaderboard, connectedUidSet],
  );

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(myFriendCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2400);
    } catch {
      setFeedback({
        type: 'error',
        text: `Não foi possível copiar automaticamente. Seu código é: ${myFriendCode}`,
      });
    }
  };

  const handleAddByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const clean = normalizeFriendCode(codeInput);
    if (clean.length < 6) {
      setFeedback({
        type: 'error',
        text: 'Digite um código de amigo válido com pelo menos 6 caracteres.',
      });
      return;
    }
    if (clean === myFriendCode) {
      setFeedback({
        type: 'error',
        text: 'Esse é o seu próprio código. Compartilhe-o com seus amigos!',
      });
      return;
    }

    setSubmittingCode(true);
    try {
      const target = await findAthleteByFriendCode(clean);
      if (!target) {
        setFeedback({
          type: 'error',
          text: 'Nenhum atleta encontrado com esse código (ou ele desativou novos convites).',
        });
        return;
      }

      const existing = friendships.find(
        (f) => f.requesterId === target.ownerId || f.recipientId === target.ownerId,
      );
      if (existing) {
        setFeedback({
          type: 'error',
          text:
            existing.status === 'accepted'
              ? `${target.displayName} já faz parte da sua lista de amigos.`
              : `Já existe um convite pendente com ${target.displayName}.`,
        });
        return;
      }

      await onSendFriendRequest(target.ownerId, target.displayName);
      setCodeInput('');
      setFeedback({
        type: 'success',
        text: `Convite enviado para ${target.displayName}!`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível enviar o convite agora. Tente novamente.',
      });
    } finally {
      setSubmittingCode(false);
    }
  };

  const handleQuickAddFromRanking = async (entry: SeasonLeaderboardEntry) => {
    setFeedback(null);
    setBusyId(entry.ownerId);
    try {
      await onSendFriendRequest(entry.ownerId, entry.displayName);
      setFeedback({
        type: 'success',
        text: `Convite enviado para ${entry.displayName}!`,
      });
    } catch {
      setFeedback({
        type: 'error',
        text: `${entry.displayName} ainda não ativou convites de amizade ou já possui vínculo.`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleAccept = async (friendship: Friendship) => {
    setFeedback(null);
    setBusyId(friendship.id);
    try {
      await onAcceptFriendRequest(friendship.id);
      setFeedback({
        type: 'success',
        text: `${friendship.requesterName} agora é seu amigo no ForjaFit!`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (friendship: Friendship, label: string) => {
    setFeedback(null);
    setBusyId(friendship.id);
    try {
      await onRemoveFriendship(friendship.id, label);
      setConfirmRemoveId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleManualRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await onRefreshFriends();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <section
      id="amigos-section"
      aria-label="Amigos e convites"
      className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 sm:p-6 space-y-5"
    >
      {/* Header + My Friend Code Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100 flex items-center gap-2">
            <Users className="w-4 h-4 text-[#D94618]" />
            <span>Amigos</span>
            <span className="font-mono text-xs font-semibold text-zinc-500 dark:text-zinc-400 tabular-nums">
              · {acceptedFriends.length}
            </span>
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Adicione parceiros de treino pelo código para acompanhar níveis, foguinho e disputar no ranking só de amigos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200 dark:border-zinc-800">
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Seu código</span>
            <span className="font-mono text-sm font-bold tracking-wider text-[#111317] dark:text-zinc-100 tabular-nums">
              {myFriendCode}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#111317] hover:bg-[#1B1F26] dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-[#111317] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5 text-[#0D9488]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedCode ? 'Copiado' : 'Copiar código'}</span>
          </button>
        </div>
      </div>

      {/* Add Friend by Code Form + Privacy Toggle */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        <form onSubmit={handleAddByCode} className="lg:col-span-8 flex flex-col sm:flex-row gap-2">
          <label htmlFor="friend-code-input" className="sr-only">
            Código de amigo
          </label>
          <input
            id="friend-code-input"
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(normalizeFriendCode(e.target.value))}
            placeholder="Digite o código do amigo (ex: FF8A2K4M)"
            maxLength={12}
            className="flex-1 min-h-[46px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm font-mono uppercase tracking-wider text-[#111317] dark:text-zinc-100 placeholder:normal-case placeholder:tracking-normal placeholder:font-sans placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-[#D94618]"
          />
          <button
            type="submit"
            disabled={submittingCode || codeInput.trim().length < 6}
            className="min-h-[46px] px-5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>{submittingCode ? 'Enviando...' : 'Adicionar amigo'}</span>
          </button>
        </form>

        <button
          type="button"
          disabled={togglingAcceptsRequests}
          onClick={onToggleAcceptsRequests}
          className={`lg:col-span-4 min-h-[46px] px-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
            acceptsFriendRequests
              ? 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200 dark:border-zinc-700 text-[#111317] dark:text-zinc-100'
              : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
          }`}
        >
          <span className="truncate">
            {acceptsFriendRequests ? 'Aceitando novos convites' : 'Convites pausados'}
          </span>
          <span
            className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
              acceptsFriendRequests ? 'bg-[#0D9488] justify-end' : 'bg-zinc-300 dark:bg-zinc-700 justify-start'
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
          </span>
        </button>
      </div>

      {feedback && (
        <p
          className={`text-xs rounded-xl px-4 py-3 border ${
            feedback.type === 'success'
              ? 'text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/50 border-teal-200 dark:border-teal-800/70'
              : 'text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800/70'
          }`}
        >
          {feedback.text}
        </p>
      )}

      {/* Incoming Friend Requests */}
      {incomingRequests.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-[#D94618] flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5" />
            <span>Pedidos recebidos ({incomingRequests.length})</span>
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {incomingRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-2xl border border-[#D94618]/30 bg-[#D94618]/5 dark:bg-[#D94618]/10 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100 truncate">
                    {req.requesterName}
                  </p>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                    Quer se conectar com você no ForjaFit
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={() => handleAccept(req)}
                    className="min-h-[38px] px-3 rounded-xl bg-[#0D9488] hover:bg-[#0B7F74] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Aceitar</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Recusar convite de ${req.requesterName}`}
                    disabled={busyId === req.id}
                    onClick={() => handleRemove(req, 'Convite recusado.')}
                    className="min-w-[38px] min-h-[38px] rounded-xl bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer disabled:opacity-60"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Connected Friends List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[#111317] dark:text-zinc-200">
            Seus amigos ({acceptedFriends.length})
          </h3>
          {acceptedFriends.length > 0 && (
            <button
              type="button"
              disabled={refreshing}
              onClick={handleManualRefresh}
              className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Atualizar dados</span>
            </button>
          )}
        </div>

        {loadingFriends ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-20 rounded-2xl bg-zinc-100 dark:bg-zinc-800/70 animate-pulse"
              />
            ))}
          </div>
        ) : acceptedFriends.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center">
            <Users className="w-5 h-5 text-zinc-400 dark:text-zinc-500 mx-auto mb-1.5" />
            <p className="text-xs font-medium text-[#111317] dark:text-zinc-200">
              Você ainda não adicionou nenhum amigo
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 max-w-md mx-auto">
              Envie seu código <strong className="font-mono text-[#111317] dark:text-zinc-200">{myFriendCode}</strong> ou
              adicione alguém pelo código acima para acompanhar o ritmo de treino juntos.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {acceptedFriends.map((friendship) => {
              const otherUid = getFriendOtherUserId(friendship, currentUid);
              const fallbackName = getFriendOtherName(friendship, currentUid);
              const card = friendProfiles[otherUid];
              const displayName = card?.displayName || fallbackName;
              const levelNumber = card?.levelNumber || 1;
              const levelName = card?.levelName || 'Iniciante';
              const athleteClass = getAthleteClassForLevel(levelNumber);
              const initials = displayName
                .split(' ')
                .filter(Boolean)
                .slice(0, 2)
                .map((p) => p[0]?.toUpperCase())
                .join('');
              const isConfirming = confirmRemoveId === friendship.id;

              return (
                <div
                  key={friendship.id}
                  className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#1B1F29] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-xl bg-[#111317] dark:bg-[#0B0D11] text-white font-display text-sm font-bold flex items-center justify-center shrink-0 border"
                        style={{ borderColor: athleteClass.accentHex }}
                      >
                        {initials || 'AT'}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100 truncate">
                          {displayName}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate flex items-center gap-1 mt-0.5">
                          <Shield
                            className="w-3 h-3 shrink-0"
                            style={{ color: athleteClass.accentHex }}
                          />
                          <span>
                            Nível {levelNumber} ({levelName}) · {athleteClass.title}
                          </span>
                        </p>
                      </div>
                    </div>

                    {isConfirming ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === friendship.id}
                          onClick={() => handleRemove(friendship, `${displayName} removido dos amigos.`)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-medium cursor-pointer"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(null)}
                          className="min-h-[34px] px-2 rounded-lg bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-[11px] font-medium cursor-pointer"
                        >
                          Não
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Remover ${displayName}`}
                        onClick={() => setConfirmRemoveId(friendship.id)}
                        className="min-w-[36px] min-h-[36px] rounded-xl text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Friend Stats Strip */}
                  <div className="pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800 grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Semestre</p>
                      <p className="font-mono text-xs font-bold text-[#111317] dark:text-zinc-100 tabular-nums inline-flex items-center justify-center gap-1 mt-0.5">
                        <Flame className="w-3 h-3 text-[#D94618]" />
                        {card?.seasonWorkouts ?? 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Dias treinados</p>
                      <p className="font-mono text-xs font-bold text-[#111317] dark:text-zinc-100 tabular-nums mt-0.5">
                        {card?.totalDaysTrained ?? 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Troféus</p>
                      <p className="font-mono text-xs font-bold text-[#111317] dark:text-zinc-100 tabular-nums inline-flex items-center justify-center gap-1 mt-0.5">
                        <Trophy className="w-3 h-3 text-[#F59E0B]" />
                        {card?.trophiesCount ?? 0}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Outgoing Pending Requests */}
      {outgoingRequests.length > 0 && (
        <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Convites enviados aguardando resposta ({outgoingRequests.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {outgoingRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200 dark:border-zinc-800 pl-3 pr-1.5 py-1.5 inline-flex items-center gap-2 text-xs"
              >
                <span className="font-medium text-[#111317] dark:text-zinc-200">
                  {req.recipientName}
                </span>
                <button
                  type="button"
                  disabled={busyId === req.id}
                  onClick={() => handleRemove(req, 'Convite cancelado.')}
                  className="min-h-[30px] px-2 rounded-lg text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Suggestions from Active Season Leaderboard */}
      {leaderboardSuggestions.length > 0 && (
        <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Atletas ativos no ranking da temporada
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {leaderboardSuggestions.map((entry) => (
              <div
                key={entry.ownerId}
                className="rounded-xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100 truncate">
                    {entry.displayName}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums truncate">
                    Nível {entry.levelNumber} · {entry.seasonWorkouts} treinos
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === entry.ownerId}
                  onClick={() => handleQuickAddFromRanking(entry)}
                  className="min-h-[36px] px-3 rounded-lg bg-[#111317] hover:bg-[#1B1F26] dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-[#111317] text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 disabled:opacity-60"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{busyId === entry.ownerId ? 'Enviando...' : 'Adicionar'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
