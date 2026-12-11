import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Flame,
  Gift,
  Link2,
  MessageCircle,
  Share2,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatDateKeyBr } from '../lib/gymService';
import {
  computeReferralStats,
  getReferralShareUrl,
  getReferralWhatsAppUrl,
  shareReferralLink,
} from '../lib/referralService';
import {
  REFERRAL_REWARD_ORIGIN,
  type ReferralRecord,
  type ReferralReward,
} from '../types/gym';

interface ReferralSectionProps {
  referralCode: string;
  userDisplayName: string;
  referrals: ReferralRecord[];
  rewards: ReferralReward[];
  loadingCode?: boolean;
}

function formatReferralTimestamp(record: ReferralRecord, reward?: ReferralReward): string {
  if (reward?.dateKey) {
    return formatDateKeyBr(reward.dateKey);
  }
  const sec = record.convertedAt?.seconds ?? record.createdAt?.seconds;
  if (!sec) return 'Hoje';
  const dt = new Date(sec * 1000);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function ReferralSection({
  referralCode,
  userDisplayName,
  referrals,
  rewards,
  loadingCode = false,
}: ReferralSectionProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const stats = useMemo(
    () => computeReferralStats(referrals, rewards),
    [referrals, rewards],
  );

  const rewardByReferralId = useMemo(() => {
    const map: Record<string, ReferralReward> = {};
    for (const rw of rewards) {
      map[rw.referralId] = rw;
    }
    return map;
  }, [rewards]);

  const shareUrl = useMemo(() => getReferralShareUrl(referralCode), [referralCode]);
  const whatsappUrl = useMemo(
    () => getReferralWhatsAppUrl(referralCode, userDisplayName),
    [referralCode, userDisplayName],
  );

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setShareFeedback(null);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setShareFeedback('Selecione e copie o link manualmente acima.');
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(referralCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleNativeShare = async () => {
    setShareFeedback(null);
    try {
      const result = await shareReferralLink(referralCode, userDisplayName);
      if (result === 'copied') {
        setCopiedLink(true);
        setShareFeedback('Link copiado! Cole em qualquer aplicativo para convidar.');
        window.setTimeout(() => setCopiedLink(false), 2200);
      } else if (result === 'shared') {
        setShareFeedback('Convite compartilhado!');
        window.setTimeout(() => setShareFeedback(null), 2500);
      }
    } catch {
      setShareFeedback('Copie o link exclusivo acima para compartilhar.');
    }
  };

  return (
    <section
      id="indique-e-ganhe-section"
      className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 sm:p-6 space-y-5 scroll-mt-20"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 mb-1">
            <span className="w-8 h-8 rounded-xl bg-[#D94618]/12 text-[#D94618] flex items-center justify-center shrink-0">
              <Gift className="w-4 h-4" />
            </span>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#111317] dark:text-zinc-100 tracking-tight">
              Indique e Ganhe
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-2xl">
            Convide novos atletas para o ForjaFit usando seu link exclusivo. Cada novo cadastro válido garante{' '}
            <span className="font-semibold text-[#D94618]">+1 ponto de Foguinho</span> direto no seu saldo da
            temporada — sem limite de indicações.
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 self-start px-3 py-1.5 rounded-xl bg-[#D94618]/10 border border-[#D94618]/25 text-[#D94618] text-xs font-semibold shrink-0">
          <Flame className="w-3.5 h-3.5" />
          <span>+1 Foguinho por amigo</span>
        </div>
      </div>

      {/* 3 KPI Stat Cards */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#1B1F29] p-3.5 sm:p-4">
          <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 text-[11px] font-medium">
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Indicados</span>
          </div>
          <p className="font-mono text-xl sm:text-2xl font-bold text-[#111317] dark:text-zinc-100 tabular-nums mt-1">
            {stats.totalReferrals}
          </p>
          <p className="text-[10px] sm:text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
            Cadastros via link
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#1B1F29] p-3.5 sm:p-4">
          <div className="flex items-center gap-1.5 text-[#0D9488] text-[11px] font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Válidas</span>
          </div>
          <p className="font-mono text-xl sm:text-2xl font-bold text-[#111317] dark:text-zinc-100 tabular-nums mt-1">
            {stats.validReferrals}
          </p>
          <p className="text-[10px] sm:text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
            Contas confirmadas
          </p>
        </div>

        <div className="rounded-2xl border border-[#D94618]/25 bg-[#D94618]/[0.07] dark:bg-[#D94618]/12 p-3.5 sm:p-4">
          <div className="flex items-center gap-1.5 text-[#D94618] text-[11px] font-semibold">
            <Flame className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Foguinhos</span>
          </div>
          <p className="font-mono text-xl sm:text-2xl font-bold text-[#D94618] tabular-nums mt-1">
            +{stats.totalPoints}
          </p>
          <p className="text-[10px] sm:text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5 truncate">
            No saldo da temporada
          </p>
        </div>
      </div>

      {/* Exclusive Referral Link & Share Controls */}
      <div className="rounded-2xl bg-[#111317] dark:bg-[#0E1117] border border-zinc-800 p-4 sm:p-5 text-white space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-200">
            <Link2 className="w-4 h-4 text-[#F59E0B]" />
            <span>Seu link exclusivo de indicação</span>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            disabled={loadingCode}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-mono font-bold tracking-wider text-zinc-100 transition-colors cursor-pointer"
            title="Copiar código exclusivo"
          >
            <span>{copiedCode ? 'CÓDIGO COPIADO' : `CÓDIGO: ${referralCode}`}</span>
            {copiedCode ? (
              <Check className="w-3 h-3 text-emerald-400" />
            ) : (
              <Copy className="w-3 h-3 text-zinc-300" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2.5">
          <span className="font-mono text-xs sm:text-[13px] text-zinc-200 truncate flex-1 select-all">
            {shareUrl}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            disabled={loadingCode}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] active:scale-[0.99] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
          >
            {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copiedLink ? 'Link copiado!' : 'Copiar link'}</span>
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0B7E74] active:scale-[0.99] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={handleNativeShare}
            disabled={loadingCode}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 active:scale-[0.99] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
          >
            <Share2 className="w-4 h-4" />
            <span>Compartilhar</span>
          </button>
        </div>

        {shareFeedback && (
          <p className="text-[11px] text-emerald-300 font-medium">{shareFeedback}</p>
        )}
      </div>

      {/* Referral & Reward History */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-[#111317] dark:text-zinc-100 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#F59E0B]" />
            <span>Histórico de indicações e recompensas</span>
          </h3>
          {referrals.length > 0 && (
            <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
              {referrals.length} {referrals.length === 1 ? 'registro' : 'registros'}
            </span>
          )}
        </div>

        {referrals.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-[#1B1F29]/50 p-5 text-center">
            <div className="w-10 h-10 rounded-xl bg-[#D94618]/10 text-[#D94618] flex items-center justify-center mx-auto mb-2.5">
              <UserPlus className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
              Nenhuma indicação concluída ainda
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-md mx-auto leading-relaxed">
              Compartilhe seu link exclusivo acima. Assim que um novo amigo concluir o cadastro e confirmar o e-mail,
              ele aparece aqui e <span className="font-semibold text-[#D94618]">+1 Foguinho</span> entra automaticamente
              no seu saldo.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 overflow-hidden">
            {referrals.map((refItem) => {
              const reward = rewardByReferralId[refItem.id];
              const isCompleted = refItem.status === 'completed';
              const dateLabel = formatReferralTimestamp(refItem, reward);
              const initial = (refItem.referredName || 'A')[0]?.toUpperCase() || 'A';

              return (
                <div
                  key={refItem.id}
                  className="px-4 py-3 bg-white dark:bg-[#14171E] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#111317] dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-700 text-white font-display text-xs font-bold flex items-center justify-center shrink-0">
                      {initial}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100 truncate">
                        {refItem.referredName}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {reward?.origin || REFERRAL_REWARD_ORIGIN} · {dateLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                        isCompleted
                          ? 'bg-[#0D9488]/12 text-[#0D9488] border-[#0D9488]/30'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {isCompleted ? 'Validada' : 'Rejeitada'}
                    </span>
                    {reward && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-[#D94618]/12 text-[#D94618] font-mono text-xs font-bold tabular-nums">
                        +{reward.points} 🔥
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
