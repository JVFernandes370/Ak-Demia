import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  RefreshCw,
  Sparkles,
} from 'lucide-react';

export type AiRobotStageStatus = 'loading' | 'error' | 'success';
export type AiRobotMode = 'workout' | 'nutrition';

interface AiRobotGenerationStageProps {
  mode: AiRobotMode;
  status: AiRobotStageStatus;
  errorMessage?: string | null;
  evolutionSummaryLabel?: string;
  onRetry?: () => void;
  onBackToForm?: () => void;
  onViewResult?: () => void;
}

const WORKOUT_STEPS = [
  'Lendo suas respostas e dados da aba Evolução...',
  'Analisando medidas corporais, ritmo de treinos e comorbidades...',
  'Selecionando exercícios da biblioteca sem sobrecarregar cada músculo...',
  'Ajustando séries, cargas ideais e pausas para o seu desenvolvimento...',
  'Preparando indicações de alongamento e ideias de cárdio opcional...',
];

const NUTRITION_STEPS = [
  'Lendo suas preferências alimentares e dados da aba Evolução...',
  'Analisando peso, composição corporal, ritmo e comorbidades extras...',
  'Calculando metas diárias de calorias, proteínas, carboidratos e água...',
  'Montando refeições brasileiras equilibradas dentro do seu orçamento...',
  'Finalizando lista de compras, substituições e orientações de saúde...',
];

function RobotIllustration({
  status,
  mode,
}: {
  status: AiRobotStageStatus;
  mode: AiRobotMode;
}) {
  const accent =
    status === 'error'
      ? '#EF4444'
      : status === 'success'
        ? '#10B981'
        : mode === 'nutrition'
          ? '#0D9488'
          : '#D94618';

  const visorBg =
    status === 'error'
      ? '#2A0D10'
      : status === 'success'
        ? '#082F23'
        : '#111622';

  return (
    <div
      className={`relative w-44 h-44 sm:w-48 sm:h-48 mx-auto select-none ${
        status === 'loading'
          ? 'animate-robot-float'
          : status === 'error'
            ? 'animate-robot-shock'
            : 'animate-robot-pop'
      }`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 220 220"
        className="w-full h-full drop-shadow-md"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Ambient halo ring */}
        <circle
          cx="110"
          cy="116"
          r="84"
          fill={accent}
          fillOpacity={status === 'loading' ? 0.1 : 0.16}
        />
        <circle
          cx="110"
          cy="116"
          r="70"
          stroke={accent}
          strokeOpacity="0.3"
          strokeWidth="2"
          strokeDasharray={status === 'loading' ? '6 6' : undefined}
        />

        {/* Thought bubble (loading) */}
        {status === 'loading' && (
          <g>
            <circle cx="155" cy="54" r="4" fill={accent} fillOpacity="0.55" />
            <circle cx="164" cy="43" r="6" fill={accent} fillOpacity="0.7" />
            <rect
              x="148"
              y="12"
              width="58"
              height="28"
              rx="14"
              fill="#FFFFFF"
              stroke={accent}
              strokeWidth="2.2"
            />
            <circle cx="165" cy="26" r="3.4" fill={accent} className="animate-robot-dot-1" />
            <circle cx="177" cy="26" r="3.4" fill={accent} className="animate-robot-dot-2" />
            <circle cx="189" cy="26" r="3.4" fill={accent} className="animate-robot-dot-3" />
          </g>
        )}

        {/* Shock marks & exclamation (error) */}
        {status === 'error' && (
          <g>
            <path
              d="M36 52 L48 60 M32 68 L45 70 M184 52 L172 60 M188 68 L175 70"
              stroke="#EF4444"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <circle cx="174" cy="30" r="16" fill="#EF4444" />
            <path
              d="M174 22 V31"
              stroke="#FFFFFF"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <circle cx="174" cy="37.5" r="2.2" fill="#FFFFFF" />
          </g>
        )}

        {/* Verified checkmark badge & sparkles (success) */}
        {status === 'success' && (
          <g>
            <circle cx="173" cy="36" r="20" fill="#10B981" />
            <path
              d="M163 36.5 L170 43.5 L184 28.5"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M44 38 L47 45 L54 48 L47 51 L44 58 L41 51 L34 48 L41 45 Z"
              fill="#10B981"
            />
            <circle cx="56" cy="28" r="3.5" fill="#34D399" />
          </g>
        )}

        {/* Antenna */}
        <line
          x1="110"
          y1="30"
          x2="110"
          y2="49"
          stroke="#475569"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <circle
          cx="110"
          cy="26"
          r="7.5"
          fill={accent}
          className={status === 'loading' ? 'animate-pulse' : undefined}
        />
        <circle cx="107.5" cy="23.5" r="2.2" fill="#FFFFFF" fillOpacity="0.8" />

        {/* Ears / side pods */}
        <rect x="52" y="69" width="11" height="26" rx="5.5" fill={accent} />
        <rect x="157" y="69" width="11" height="26" rx="5.5" fill={accent} />

        {/* Robot Head */}
        <rect
          x="61"
          y="48"
          width="98"
          height="68"
          rx="22"
          fill="#F8FAFC"
          stroke="#334155"
          strokeWidth="3.2"
        />

        {/* Visor Faceplate */}
        <rect x="72" y="59" width="76" height="45" rx="14" fill={visorBg} />

        {/* Facial Expressions */}
        {status === 'loading' && (
          <g>
            {/* Focused thinking eyes looking slightly down toward notepad */}
            <ellipse cx="94" cy="79" rx="6.5" ry="7.5" fill="#38BDF8" />
            <ellipse cx="126" cy="79" rx="6.5" ry="7.5" fill="#38BDF8" />
            <circle cx="96" cy="81" r="2.2" fill="#FFFFFF" />
            <circle cx="128" cy="81" r="2.2" fill="#FFFFFF" />
            {/* Thinking brow + slight focused smile */}
            <path
              d="M86 68 Q94 65 101 69"
              stroke="#94A3B8"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M119 69 Q126 65 134 68"
              stroke="#94A3B8"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M101 93 Q110 97 119 93"
              stroke="#38BDF8"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </g>
        )}

        {status === 'error' && (
          <g>
            {/* Startled wide eyes (O_O) */}
            <circle cx="93" cy="78" r="9" fill="#FCA5A5" />
            <circle cx="127" cy="78" r="9" fill="#FCA5A5" />
            <circle cx="93" cy="78" r="3.5" fill="#7F1D1D" />
            <circle cx="127" cy="78" r="3.5" fill="#7F1D1D" />
            {/* Raised shocked brows */}
            <path
              d="M83 66 Q93 61 101 66"
              stroke="#F87171"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M119 66 Q127 61 137 66"
              stroke="#F87171"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            {/* Surprised "O" mouth */}
            <ellipse
              cx="110"
              cy="94"
              rx="6"
              ry="5"
              fill="#EF4444"
              stroke="#FCA5A5"
              strokeWidth="1.8"
            />
          </g>
        )}

        {status === 'success' && (
          <g>
            {/* Happy curved eyes (^ ^) */}
            <path
              d="M85 81 Q93 70 101 81"
              stroke="#34D399"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M119 81 Q127 70 135 81"
              stroke="#34D399"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
            />
            {/* Big joyful smile */}
            <path
              d="M97 91 Q110 101 123 91"
              stroke="#34D399"
              strokeWidth="3.5"
              strokeLinecap="round"
              fill="none"
            />
          </g>
        )}

        {/* Neck */}
        <rect x="99" y="116" width="22" height="10" rx="4" fill="#64748B" />

        {/* Torso */}
        <rect
          x="70"
          y="124"
          width="80"
          height="58"
          rx="20"
          fill="#F8FAFC"
          stroke="#334155"
          strokeWidth="3.2"
        />

        {/* Chest Core Screen */}
        <rect x="88" y="138" width="44" height="24" rx="8" fill="#1E293B" />
        {status === 'loading' && (
          <g>
            <rect x="94" y="145" width="18" height="3.5" rx="1.75" fill={accent} />
            <rect x="94" y="152" width="28" height="3.5" rx="1.75" fill="#38BDF8" />
          </g>
        )}
        {status === 'error' && (
          <g>
            <path
              d="M104 144 L116 156 M116 144 L104 156"
              stroke="#F87171"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </g>
        )}
        {status === 'success' && (
          <g>
            <path
              d="M101 150.5 L107.5 156.5 L120 144"
              stroke="#34D399"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Arms + Props by State */}
        {status === 'loading' && (
          <g>
            {/* Left arm holding clipboard */}
            <path
              d="M70 140 Q48 150 62 168"
              stroke="#334155"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <path
              d="M70 140 Q48 150 62 168"
              stroke="#E2E8F0"
              strokeWidth="5"
              strokeLinecap="round"
            />

            {/* Clipboard / Digital Pad */}
            <g transform="translate(54, 152) rotate(-8)">
              <rect
                x="0"
                y="0"
                width="54"
                height="44"
                rx="8"
                fill="#FFFFFF"
                stroke="#334155"
                strokeWidth="2.8"
              />
              <rect x="16" y="-4" width="22" height="8" rx="3" fill={accent} />
              <line x1="10" y1="14" x2="42" y2="14" stroke="#94A3B8" strokeWidth="2.6" strokeLinecap="round" />
              <line x1="10" y1="23" x2="36" y2="23" stroke={accent} strokeWidth="2.6" strokeLinecap="round" />
              <line x1="10" y1="32" x2="29" y2="32" stroke="#CBD5E1" strokeWidth="2.6" strokeLinecap="round" />
            </g>

            {/* Right arm animated writing with stylus */}
            <g className="animate-robot-write">
              <path
                d="M150 140 Q168 154 126 171"
                stroke="#334155"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                d="M150 140 Q168 154 126 171"
                stroke="#E2E8F0"
                strokeWidth="5"
                strokeLinecap="round"
              />
              {/* Stylus pen */}
              <path
                d="M126 171 L101 178"
                stroke={accent}
                strokeWidth="5"
                strokeLinecap="round"
              />
              <circle cx="99" cy="178.5" r="2.6" fill="#38BDF8" />
            </g>
          </g>
        )}

        {status === 'error' && (
          <g>
            {/* Both arms raised in startled shock */}
            <path
              d="M70 138 Q42 126 42 96"
              stroke="#334155"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <path
              d="M70 138 Q42 126 42 96"
              stroke="#E2E8F0"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <circle cx="42" cy="94" r="6" fill="#EF4444" />

            <path
              d="M150 138 Q178 126 178 96"
              stroke="#334155"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <path
              d="M150 138 Q178 126 178 96"
              stroke="#E2E8F0"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <circle cx="178" cy="94" r="6" fill="#EF4444" />
          </g>
        )}

        {status === 'success' && (
          <g>
            {/* Left arm resting happily */}
            <path
              d="M70 142 Q48 154 58 172"
              stroke="#334155"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <path
              d="M70 142 Q48 154 58 172"
              stroke="#E2E8F0"
              strokeWidth="5"
              strokeLinecap="round"
            />

            {/* Right arm lifted proudly pointing to verified emblem */}
            <path
              d="M150 138 Q176 118 173 74"
              stroke="#334155"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <path
              d="M150 138 Q176 118 173 74"
              stroke="#E2E8F0"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <circle cx="173" cy="70" r="7" fill="#10B981" />
          </g>
        )}

        {/* Base shadow */}
        <ellipse cx="110" cy="204" rx="46" ry="7" fill="#0F172A" fillOpacity="0.14" />
      </svg>
    </div>
  );
}

export function AiRobotGenerationStage({
  mode,
  status,
  errorMessage,
  evolutionSummaryLabel,
  onRetry,
  onBackToForm,
  onViewResult,
}: AiRobotGenerationStageProps) {
  const steps = mode === 'workout' ? WORKOUT_STEPS : NUTRITION_STEPS;
  const [stepIdx, setStepIdx] = useState(0);
  const [progress, setProgress] = useState(14);

  useEffect(() => {
    if (status !== 'loading') {
      if (status === 'success') setProgress(100);
      return;
    }

    setStepIdx(0);
    setProgress(14);

    const stepTimer = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % steps.length);
    }, 2200);

    const progressTimer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 92) return prev;
        const increment = prev < 50 ? 6 : prev < 78 ? 3.5 : 1.2;
        return Math.min(92, Number((prev + increment).toFixed(1)));
      });
    }, 450);

    return () => {
      window.clearInterval(stepTimer);
      window.clearInterval(progressTimer);
    };
  }, [status, steps.length]);

  const containerStyle =
    status === 'error'
      ? 'bg-red-50/95 dark:bg-red-950/40 border-2 border-red-500/85 ring-4 ring-red-500/15'
      : status === 'success'
        ? 'bg-emerald-50/95 dark:bg-emerald-950/35 border-2 border-emerald-500/85 ring-4 ring-emerald-500/15'
        : 'bg-white dark:bg-[#14171E] border border-zinc-200/90 dark:border-zinc-800';

  const progressBarFill =
    status === 'error'
      ? 'bg-red-500'
      : status === 'success'
        ? 'bg-emerald-500'
        : mode === 'nutrition'
          ? 'bg-[#0D9488]'
          : 'bg-[#D94618]';

  return (
    <section
      role="status"
      aria-live="polite"
      className={`rounded-3xl p-6 sm:p-8 text-center transition-all duration-300 space-y-5 ${containerStyle}`}
    >
      <RobotIllustration status={status} mode={mode} />

      {status === 'loading' && (
        <div className="max-w-md mx-auto space-y-4">
          <div className="space-y-1.5">
            <p
              className={`text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 ${
                mode === 'nutrition' ? 'text-[#0D9488]' : 'text-[#D94618]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {mode === 'workout'
                ? 'Personal IA escrevendo sua ficha...'
                : 'Personal IA montando seu plano nutricional...'}
            </p>
            <h2 className="font-display text-lg sm:text-xl font-semibold text-[#111317] dark:text-zinc-100">
              Pensando e personalizando no seu ritmo
            </h2>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 min-h-[40px] flex items-center justify-center leading-relaxed">
              {steps[stepIdx]}
            </p>
          </div>

          {/* Animated Loading Bar */}
          <div className="space-y-2">
            <div className="h-3 w-full rounded-full bg-zinc-200/80 dark:bg-zinc-800 overflow-hidden relative">
              <div
                className={`h-full rounded-full transition-all duration-500 ease-out relative overflow-hidden ${progressBarFill}`}
                style={{ width: `${progress}%` }}
              >
                <div className="absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-robot-shimmer" />
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
              <span>{evolutionSummaryLabel || 'Sincronizado com seu perfil e evolução'}</span>
              <span>{Math.round(progress)}%</span>
            </div>
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="max-w-md mx-auto space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-red-600 dark:text-red-400 inline-flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              Ops! Algo deu errado na geração
            </p>
            <h2 className="font-display text-lg sm:text-xl font-semibold text-red-950 dark:text-red-100">
              {mode === 'workout'
                ? 'Não foi possível montar sua ficha agora'
                : 'Não foi possível montar seu plano nutricional agora'}
            </h2>
            <p className="text-xs sm:text-sm text-red-800 dark:text-red-200 leading-relaxed bg-white/75 dark:bg-red-950/60 border border-red-200 dark:border-red-800/70 rounded-2xl p-3.5">
              {errorMessage || 'Ocorreu uma instabilidade temporária. Tente novamente em instantes.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                Tentar novamente
              </button>
            )}
            {onBackToForm && (
              <button
                type="button"
                onClick={onBackToForm}
                className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl bg-white dark:bg-[#1B1F29] hover:bg-red-100/60 dark:hover:bg-zinc-800 border border-red-200 dark:border-red-800/60 text-red-900 dark:text-red-100 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Voltar ao formulário
              </button>
            )}
          </div>
        </div>
      )}

      {status === 'success' && (
        <div className="max-w-md mx-auto space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Verificado e pronto!
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-emerald-950 dark:text-emerald-50">
              {mode === 'workout' ? 'Visualize sua ficha' : 'Visualize seu plano nutricional'}
            </h2>
            <p className="text-xs sm:text-sm text-emerald-900/85 dark:text-emerald-200/90 leading-relaxed">
              {mode === 'workout'
                ? 'Montamos seus treinos com exercícios da biblioteca, alongamentos e cárdio opcional no seu ritmo. Confira tudo e salve no final.'
                : 'Calculamos suas metas diárias, refeições brasileiras e lista de compras usando suas medidas e evolução. Confira tudo e salve no final.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            {onViewResult && (
              <button
                type="button"
                onClick={onViewResult}
                className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-sm"
              >
                <Eye className="w-4 h-4" />
                {mode === 'workout' ? 'Visualizar ficha' : 'Visualizar plano nutricional'}
              </button>
            )}
            {onBackToForm && (
              <button
                type="button"
                onClick={onBackToForm}
                className="w-full sm:w-auto min-h-[46px] px-4 rounded-xl bg-white/85 dark:bg-[#1B1F29] hover:bg-white dark:hover:bg-zinc-800 border border-emerald-300/80 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Refazer questionário
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
