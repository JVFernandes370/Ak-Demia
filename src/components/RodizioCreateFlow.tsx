import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Flame,
  Link2,
  Loader2,
  MapPin,
  Users,
  X,
} from 'lucide-react';
import type { AthleteProfile, SelectedLocation } from '../types/gym';
import {
  combineDateAndTimeToMs,
  createRodizio,
  formatRodizioDateInput,
  formatRodizioDateTime,
  RODIZIO_MAX_PARTICIPANTS,
} from '../lib/rodizioService';
import { RodizioLocationPicker } from './RodizioLocationPicker';

interface RodizioCreateFlowProps {
  currentDisplayName: string;
  acceptedFriendIds: string[];
  friendProfiles: Record<string, AthleteProfile>;
  onClose: () => void;
  onCreated: (rotisserieId: string) => void;
  onGoToFriends: () => void;
}

const STEPS = [
  { id: 1, label: 'Informações' },
  { id: 2, label: 'Localização' },
  { id: 3, label: 'Convidar' },
  { id: 4, label: 'Confirmar' },
] as const;

export const RodizioCreateFlow: React.FC<RodizioCreateFlowProps> = ({
  currentDisplayName,
  acceptedFriendIds,
  friendProfiles,
  onClose,
  onCreated,
  onGoToFriends,
}) => {
  const defaultFuture = useMemo(() => {
    const dt = new Date(Date.now() + 2 * 60 * 60 * 1000);
    dt.setMinutes(0, 0, 0);
    const dateStr = formatRodizioDateInput(dt.getTime());
    const hh = String(dt.getHours()).padStart(2, '0');
    return { dateStr, timeStr: `${hh}:00` };
  }, []);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [title, setTitle] = useState('');
  const [dateStr, setDateStr] = useState(defaultFuture.dateStr);
  const [timeStr, setTimeStr] = useState(defaultFuture.timeStr);
  const [location, setLocation] = useState<SelectedLocation | null>(null);
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scheduledAtMs = useMemo(
    () => combineDateAndTimeToMs(dateStr, timeStr),
    [dateStr, timeStr],
  );

  const maxInvitableFriends = RODIZIO_MAX_PARTICIPANTS - 1;
  const availableFriends = useMemo(
    () =>
      acceptedFriendIds
        .map((uid) => ({
          uid,
          profile: friendProfiles[uid],
        }))
        .sort((a, b) =>
          (a.profile?.displayName || 'Atleta').localeCompare(
            b.profile?.displayName || 'Atleta',
            'pt-BR',
          ),
        ),
    [acceptedFriendIds, friendProfiles],
  );

  const toggleFriend = (uid: string) => {
    setError(null);
    setSelectedFriendIds((prev) => {
      if (prev.includes(uid)) {
        return prev.filter((id) => id !== uid);
      }
      if (prev.length >= maxInvitableFriends) {
        setError(
          `Limite máximo de ${RODIZIO_MAX_PARTICIPANTS} pessoas por Rodízio (você + até ${maxInvitableFriends} convidados).`,
        );
        return prev;
      }
      return [...prev, uid];
    });
  };

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      if (!dateStr || !timeStr || Number.isNaN(scheduledAtMs)) {
        setError('Informe uma data e horário válidos para o encontro.');
        return;
      }
      if (scheduledAtMs <= Date.now() + 60 * 1000) {
        setError('Escolha uma data e horário futuros para o Rodízio.');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!location || location.locationName.trim().length < 2) {
        setError('Selecione a academia ou ponto de encontro no mapa antes de avançar.');
        return;
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      setStep(4);
    }
  };

  const handleConfirmCreate = async () => {
    if (!location) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await createRodizio({
        title: title.trim(),
        scheduledAtMs,
        location,
        invitedFriendIds: selectedFriendIds,
      });
      onCreated(res.rotisserieId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar o Rodízio.');
    } finally {
      setSubmitting(false);
    }
  };

  const resolvedTitle =
    title.trim().length >= 2
      ? title.trim()
      : location
        ? `Rodízio • ${location.locationName}`
        : 'Novo Rodízio';

  const remainingSlotsAfterConfirm = RODIZIO_MAX_PARTICIPANTS - 1;

  return (
    <div className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 overflow-hidden shadow-sm">
      {/* Header */}
      <div className="bg-[#111317] dark:bg-[#181C25] px-5 py-4 text-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#D94618]/20 border border-[#D94618]/40 flex items-center justify-center shrink-0">
            <Flame className="w-5 h-5 text-[#D94618] fill-[#F59E0B]" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#F59E0B]">
              Etapa {step} de 4 · {STEPS[step - 1].label}
            </p>
            <h2 className="font-display text-lg font-bold tracking-tight truncate">
              Criar novo Rodízio
            </h2>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar criação de Rodízio"
          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-center text-zinc-200 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Step progress indicator */}
      <div className="grid grid-cols-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#181B23]">
        {STEPS.map((s) => {
          const isCurrent = s.id === step;
          const isDone = s.id < step;
          return (
            <button
              key={s.id}
              type="button"
              disabled={s.id > step}
              onClick={() => s.id < step && setStep(s.id)}
              className={`px-2 py-2.5 text-center text-[11px] sm:text-xs font-semibold transition border-b-2 ${
                isCurrent
                  ? 'border-[#D94618] text-[#D94618]'
                  : isDone
                    ? 'border-[#0D9488] text-[#0D9488] cursor-pointer'
                    : 'border-transparent text-zinc-400 dark:text-zinc-500 cursor-not-allowed'
              }`}
            >
              <span className="inline-flex items-center justify-center gap-1">
                {isDone && <Check className="w-3 h-3" />}
                <span>{s.id}. {s.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="p-5 sm:p-6 space-y-5">
        {error && (
          <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-red-700 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* STEP 1: INFORMAÇÕES */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#111317] dark:text-zinc-100">
                Quando vai ser o treino em grupo?
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                O check-in por GPS abrirá automaticamente 15 minutos antes do horário agendado, com tolerância de 30 minutos após o início.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111317] dark:text-zinc-200 mb-1.5">
                Nome do Rodízio <span className="font-normal text-zinc-400">(opcional)</span>
              </label>
              <input
                type="text"
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Treinão de Pernas, Sábado na SmartFit..."
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#1B1F29] px-3.5 py-3 text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 focus:border-[#D94618] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#111317] dark:text-zinc-200 mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#D94618]" />
                    Data do encontro
                  </span>
                </label>
                <input
                  type="date"
                  min={formatRodizioDateInput(Date.now())}
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#1B1F29] px-3.5 py-3 text-sm text-[#111317] dark:text-zinc-100 focus:border-[#D94618] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111317] dark:text-zinc-200 mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#D94618]" />
                    Horário de início
                  </span>
                </label>
                <input
                  type="time"
                  value={timeStr}
                  onChange={(e) => setTimeStr(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#1B1F29] px-3.5 py-3 text-sm text-[#111317] dark:text-zinc-100 focus:border-[#D94618] focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#1B1F29] p-3.5 text-xs text-zinc-600 dark:text-zinc-300 space-y-1">
              <p className="font-semibold text-[#111317] dark:text-zinc-100">
                Regras do Rodízio 🔥
              </p>
              <p>• De 2 a 6 atletas por encontro (você já ocupa 1 vaga).</p>
              <p>• Cada atleta presente ganha de 2 a 6 pontos de Foguinho, igual ao total de check-ins válidos.</p>
              <p>• Limite de 1 Rodízio pontuado por dia por usuário.</p>
            </div>
          </div>
        )}

        {/* STEP 2: LOCALIZAÇÃO */}
        {step === 2 && (
          <div className="space-y-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#111317] dark:text-zinc-100">
                Onde será o encontro?
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                As coordenadas geográficas serão usadas pelo servidor para validar o check-in por GPS dentro de 100 metros.
              </p>
            </div>
            <RodizioLocationPicker value={location} onChange={setLocation} />
          </div>
        )}

        {/* STEP 3: CONVIDAR AMIGOS */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-[#111317] dark:text-zinc-100">
                  Convidar amigos
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Selecione amigos do ForjaFit ou compartilhe o link exclusivo logo após criar.
                </p>
              </div>
              <span className="font-mono text-xs font-bold px-3 py-1 rounded-lg bg-[#D94618]/10 text-[#D94618] tabular-nums">
                {1 + selectedFriendIds.length}/{RODIZIO_MAX_PARTICIPANTS} pessoas
              </span>
            </div>

            {/* Option A: App Friends */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#D94618]" />
                  Amigos no ForjaFit
                </p>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Até {maxInvitableFriends} convites
                </span>
              </div>

              {availableFriends.length === 0 ? (
                <div className="rounded-xl bg-zinc-50 dark:bg-[#1B1F29] p-4 text-center space-y-2">
                  <p className="text-xs text-zinc-600 dark:text-zinc-300">
                    Você ainda não adicionou amigos no aplicativo. Você pode criar o Rodízio agora e enviar o link exclusivo pelo WhatsApp!
                  </p>
                  <button
                    type="button"
                    onClick={onGoToFriends}
                    className="text-xs font-semibold text-[#D94618] hover:underline cursor-pointer"
                  >
                    Ir para aba de Amigos no Perfil →
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                  {availableFriends.map(({ uid, profile }) => {
                    const isSelected = selectedFriendIds.includes(uid);
                    const name = profile?.displayName || 'Atleta ForjaFit';
                    const initials = name.slice(0, 2).toUpperCase();
                    return (
                      <button
                        key={uid}
                        type="button"
                        onClick={() => toggleFriend(uid)}
                        className={`flex items-center justify-between gap-2.5 rounded-xl border p-3 text-left transition cursor-pointer ${
                          isSelected
                            ? 'border-[#D94618] bg-[#D94618]/10'
                            : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#1B1F29] hover:border-zinc-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                              isSelected
                                ? 'bg-[#D94618] text-white'
                                : 'bg-zinc-200 dark:bg-zinc-800 text-[#111317] dark:text-zinc-200'
                            }`}
                          >
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100 truncate">
                              {name}
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {profile ? `Nível ${profile.levelNumber} · ${profile.levelName}` : 'Amigo confirmado'}
                            </p>
                          </div>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-[#D94618] border-[#D94618] text-white'
                              : 'border-zinc-300 dark:border-zinc-600'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Option B: Shareable Invite Link */}
            <div className="rounded-2xl border border-[#0D9488]/30 bg-[#0D9488]/10 p-4 flex items-start gap-3">
              <Link2 className="w-5 h-5 text-[#0D9488] shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <p className="font-bold text-[#111317] dark:text-zinc-100">
                  Link exclusivo de convite automático
                </p>
                <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  Ao confirmar a criação, o ForjaFit gera um link seguro com token aleatório para copiar ou compartilhar direto no WhatsApp. Quem abrir o link entra no encontro enquanto houver vagas.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: CONFIRMAÇÃO */}
        {step === 4 && location && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#111317] dark:text-zinc-100">
                Revise e confirme o Rodízio
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Os amigos selecionados serão notificados imediatamente e o link de convite ficará pronto para compartilhar.
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#1B1F29] p-4 space-y-3">
              <div className="flex items-start justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D94618]">
                    Nome do encontro
                  </p>
                  <p className="font-display text-lg font-bold text-[#111317] dark:text-zinc-100">
                    {resolvedTitle}
                  </p>
                </div>
                <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#0D9488]/15 text-[#0D9488] shrink-0">
                  {remainingSlotsAfterConfirm} vagas abertas
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="flex items-start gap-2">
                  <Calendar className="w-4 h-4 text-[#D94618] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-zinc-500 dark:text-zinc-400">Data e horário</p>
                    <p className="font-semibold text-[#111317] dark:text-zinc-100">
                      {formatRodizioDateTime(scheduledAtMs)}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Users className="w-4 h-4 text-[#D94618] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-zinc-500 dark:text-zinc-400">Organizador</p>
                    <p className="font-semibold text-[#111317] dark:text-zinc-100">
                      {currentDisplayName} (vaga 1/{RODIZIO_MAX_PARTICIPANTS})
                    </p>
                  </div>
                </div>
                <div className="sm:col-span-2 flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#D94618] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-zinc-500 dark:text-zinc-400">Local do treino</p>
                    <p className="font-semibold text-[#111317] dark:text-zinc-100">
                      {location.locationName}
                    </p>
                    <p className="text-zinc-500 dark:text-zinc-400 break-words">
                      {location.address}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
                <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2">
                  Amigos convidados ({selectedFriendIds.length})
                </p>
                {selectedFriendIds.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Nenhum amigo selecionado pelo app — você poderá compartilhar o link de convite na próxima tela.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedFriendIds.map((uid) => (
                      <span
                        key={uid}
                        className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 px-2.5 py-1 text-xs font-medium text-[#111317] dark:text-zinc-200"
                      >
                        {friendProfiles[uid]?.displayName || 'Atleta'}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Footer Buttons */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          {step > 1 ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setError(null);
                setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1));
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs sm:text-sm font-semibold text-[#111317] dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-[#1B1F29] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs sm:text-sm font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-[#1B1F29] transition cursor-pointer"
            >
              Cancelar
            </button>
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={handleNext}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] active:scale-[0.98] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              Próxima etapa
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmCreate}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] active:scale-[0.98] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Criando Rodízio...
                </>
              ) : (
                <>
                  <Flame className="w-4 h-4 fill-[#F59E0B]" />
                  Confirmar e criar Rodízio
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
