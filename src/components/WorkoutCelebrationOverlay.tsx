import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Award,
  Check,
  Crown,
  Flame,
  Medal,
  Shield,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type { SeasonLevelNumber, SeasonProgressInfo } from '../types/gym';

export interface CelebrationPayload {
  workoutCode: string;
  workoutTitle: string;
  durationMinutes: number;
  totalVolumeKg: number;
  completedSets: number;
  completedExercises: number;
  countsForFoguinho?: boolean;
  startedDateKey?: string;
  seasonProgress: SeasonProgressInfo;
  isGrandCelebration: boolean;
}

interface WorkoutCelebrationOverlayProps {
  data: CelebrationPayload;
  onGoToProgress: () => void;
  onBackToWorkouts: () => void;
}

interface LevelTheme {
  kicker: string;
  headline: string;
  subtitle: string;
  darkBackdrop: boolean;
  accentHex: string;
  secondaryHex: string;
  particleColors: string[];
  particleCount: number;
  burstWaves: number;
  flameScale: number;
  ringCount: number;
  hasHaloRays: boolean;
  badgeType: 'check' | 'award' | 'zap' | 'shield' | 'medal' | 'flame' | 'trophy' | 'crown' | 'legend';
}

function getLevelTheme(
  progress: SeasonProgressInfo,
  isGrand: boolean,
  scoredFoguinho: boolean,
): LevelTheme {
  const splitLabel = progress.cycleCodes.join('') || 'ABC';
  const lvl: SeasonLevelNumber = progress.currentLevel.level;

  if (!scoredFoguinho) {
    return {
      kicker: 'Treino registrado no histórico · Fora do mesmo dia',
      headline: 'Treino salvo, sem ponto no foguinho',
      subtitle:
        'Como este treino ficou aberto e só foi fechado após a virada do dia, a pontuação do foguinho não aumentou. Conclua e feche o próximo no mesmo dia para pontuar!',
      darkBackdrop: false,
      accentHex: '#64748B',
      secondaryHex: '#94A3B8',
      particleColors: [],
      particleCount: 0,
      burstWaves: 1,
      flameScale: 1,
      ringCount: 0,
      hasHaloRays: false,
      badgeType: 'check',
    };
  }

  if (!isGrand) {
    return {
      kicker: `Treino concluído · ${progress.currentLevel.shortTitle} (${progress.currentLevel.name})`,
      headline: 'Parabéns, treino pago!',
      subtitle:
        progress.workoutsToNextMilestone === 1
          ? `Mais um passo firme! Falta apenas 1 treino para bater a meta de ${progress.currentMilestoneTarget} na temporada.`
          : `Mais uma sessão concluída na ${progress.season.label}. Faltam ${progress.workoutsToNextMilestone} treinos para a meta de ${progress.currentMilestoneTarget}.`,
      darkBackdrop: false,
      accentHex: '#D94618',
      secondaryHex: '#0D9488',
      particleColors: ['#D94618', '#0D9488', '#F59E0B'],
      particleCount: 18,
      burstWaves: 1,
      flameScale: 1,
      ringCount: 1,
      hasHaloRays: false,
      badgeType: 'check',
    };
  }

  const grandReason = progress.justHitMilestone
    ? `Meta de ${progress.achievedMilestoneNumber} treinos batida!`
    : progress.leveledUp
      ? `Novo nível alcançado: ${progress.currentLevel.name}!`
      : `Ficha ${splitLabel} completa (${progress.completedCyclesInSeason}º ciclo)`;

  switch (lvl) {
    case 1:
      return {
        kicker: `Nível 1/8 · Iniciante · ${grandReason}`,
        headline: 'Primeiro grande passo dado!',
        subtitle: `Você completou a sequência e já soma ${progress.seasonWorkouts} treinos nesta temporada. A constância começa aqui.`,
        darkBackdrop: false,
        accentHex: '#D94618',
        secondaryHex: '#0D9488',
        particleColors: ['#D94618', '#F59E0B', '#0D9488', '#FB923C'],
        particleCount: 26,
        burstWaves: 1,
        flameScale: 1.08,
        ringCount: 2,
        hasHaloRays: false,
        badgeType: 'award',
      };
    case 2:
      return {
        kicker: `Nível 2/8 · Intermediário · ${grandReason}`,
        headline: 'Ritmo de Intermediário!',
        subtitle: `${progress.seasonWorkouts} treinos na temporada. Você saiu da fase inicial e entrou no ritmo firme de evolução.`,
        darkBackdrop: false,
        accentHex: '#0D9488',
        secondaryHex: '#D94618',
        particleColors: ['#0D9488', '#14B8A6', '#D94618', '#F59E0B'],
        particleCount: 32,
        burstWaves: 2,
        flameScale: 1.12,
        ringCount: 2,
        hasHaloRays: false,
        badgeType: 'zap',
      };
    case 3:
      return {
        kicker: `Nível 3/8 · Consistente · ${grandReason}`,
        headline: 'Consistência de respeito!',
        subtitle: `Com ${progress.seasonWorkouts} treinos em ${progress.season.rangeLabel}, treinar já virou parte da sua rotina semanal.`,
        darkBackdrop: false,
        accentHex: '#0284C7',
        secondaryHex: '#0D9488',
        particleColors: ['#0284C7', '#38BDF8', '#0D9488', '#F59E0B', '#D94618'],
        particleCount: 38,
        burstWaves: 2,
        flameScale: 1.16,
        ringCount: 2,
        hasHaloRays: false,
        badgeType: 'shield',
      };
    case 4:
      return {
        kicker: `Nível 4/8 · Avançado · ${grandReason}`,
        headline: 'Nível Avançado desbloqueado!',
        subtitle: `${progress.seasonWorkouts} treinos entregues na temporada. Poucos mantêm essa regularidade por tanto tempo.`,
        darkBackdrop: false,
        accentHex: '#7C3AED',
        secondaryHex: '#D94618',
        particleColors: ['#7C3AED', '#A78BFA', '#F59E0B', '#D94618', '#0D9488'],
        particleCount: 44,
        burstWaves: 2,
        flameScale: 1.2,
        ringCount: 3,
        hasHaloRays: true,
        badgeType: 'medal',
      };
    case 5:
      return {
        kicker: `Nível 5/8 · Atleta · ${grandReason}`,
        headline: 'Mentalidade de Atleta!',
        subtitle: `${progress.seasonWorkouts} treinos acumulados nesta temporada de 6 meses. Sua disciplina está puxando o topo do ranking.`,
        darkBackdrop: true,
        accentHex: '#F43F5E',
        secondaryHex: '#F59E0B',
        particleColors: ['#F43F5E', '#FB7185', '#F59E0B', '#14B8A6', '#FFFFFF'],
        particleCount: 50,
        burstWaves: 2,
        flameScale: 1.24,
        ringCount: 3,
        hasHaloRays: true,
        badgeType: 'flame',
      };
    case 6:
      return {
        kicker: `Nível 6/8 · Elite · ${grandReason}`,
        headline: 'Bem-vindo à Elite!',
        subtitle: `${progress.seasonWorkouts} treinos na temporada. Volume, constância e presença de quem joga para vencer a competição.`,
        darkBackdrop: true,
        accentHex: '#FB923C',
        secondaryHex: '#F59E0B',
        particleColors: ['#FB923C', '#D94618', '#F59E0B', '#14B8A6', '#FDE047'],
        particleCount: 56,
        burstWaves: 3,
        flameScale: 1.28,
        ringCount: 3,
        hasHaloRays: true,
        badgeType: 'trophy',
      };
    case 7:
      return {
        kicker: `Nível 7/8 · Mestre de Ferro · ${grandReason}`,
        headline: 'Mestre de Ferro na temporada!',
        subtitle: `${progress.seasonWorkouts} treinos pagos no semestre. Falta pouco para o topo absoluto antes do reset de 6 meses!`,
        darkBackdrop: true,
        accentHex: '#F59E0B',
        secondaryHex: '#D94618',
        particleColors: ['#F59E0B', '#FBBF24', '#FDE68A', '#D94618', '#0D9488', '#FFFFFF'],
        particleCount: 62,
        burstWaves: 3,
        flameScale: 1.34,
        ringCount: 3,
        hasHaloRays: true,
        badgeType: 'crown',
      };
    case 8:
    default:
      return {
        kicker: `Nível 8/8 · Lendário da Temporada · ${grandReason}`,
        headline: 'Conquista Lendária desbloqueada!',
        subtitle: `${progress.seasonWorkouts} treinos no semestre (${progress.season.rangeLabel}). Você chegou ao nível máximo da competição!`,
        darkBackdrop: true,
        accentHex: '#FACC15',
        secondaryHex: '#D94618',
        particleColors: ['#FACC15', '#D94618', '#14B8A6', '#FB923C', '#F43F5E', '#38BDF8', '#FFFFFF'],
        particleCount: 72,
        burstWaves: 3,
        flameScale: 1.4,
        ringCount: 3,
        hasHaloRays: true,
        badgeType: 'legend',
      };
  }
}

interface ConfettiParticle {
  id: number;
  angle: number;
  distance: number;
  size: number;
  height: number;
  color: string;
  delay: number;
  rotate: number;
  originX: number;
  originY: number;
}

export function WorkoutCelebrationOverlay({
  data,
  onGoToProgress,
  onBackToWorkouts,
}: WorkoutCelebrationOverlayProps) {
  const prefersReducedMotion = useReducedMotion();
  const { seasonProgress, isGrandCelebration } = data;
  const scoredFoguinho = data.countsForFoguinho !== false;
  const splitLabel = seasonProgress.cycleCodes.join('') || data.workoutCode.toUpperCase();

  const theme = useMemo(
    () => getLevelTheme(seasonProgress, isGrandCelebration, scoredFoguinho),
    [seasonProgress, isGrandCelebration, scoredFoguinho],
  );

  // Animated flame counter: starts at previous season count and pops into new count
  const [displayedCount, setDisplayedCount] = useState(
    prefersReducedMotion ? seasonProgress.seasonWorkouts : seasonProgress.previousSeasonWorkouts,
  );
  const [countPopped, setCountPopped] = useState(Boolean(prefersReducedMotion));

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplayedCount(seasonProgress.seasonWorkouts);
      setCountPopped(true);
      return;
    }
    setDisplayedCount(seasonProgress.previousSeasonWorkouts);
    setCountPopped(false);
    const timer = window.setTimeout(() => {
      setDisplayedCount(seasonProgress.seasonWorkouts);
      setCountPopped(true);
    }, 480);
    return () => window.clearTimeout(timer);
  }, [seasonProgress.previousSeasonWorkouts, seasonProgress.seasonWorkouts, prefersReducedMotion]);

  // Deterministic celebratory particle burst coordinates
  const particles = useMemo<ConfettiParticle[]>(() => {
    const list: ConfettiParticle[] = [];
    for (let i = 0; i < theme.particleCount; i += 1) {
      const wave = i % theme.burstWaves;
      const spreadAngle = ((i * 137.508) % 360) * (Math.PI / 180);
      const distance = 90 + ((i * 29) % 155) + wave * 24;
      const originX = wave === 1 ? -65 : wave === 2 ? 65 : 0;
      const originY = wave === 0 ? 0 : -15;
      list.push({
        id: i,
        angle: spreadAngle,
        distance,
        size: 6 + (i % 5),
        height: i % 3 === 0 ? 6 + (i % 4) : 11 + (i % 6),
        color: theme.particleColors[i % theme.particleColors.length],
        delay: wave * 0.22 + (i % 7) * 0.025,
        rotate: (i % 2 === 0 ? 1 : -1) * (160 + ((i * 23) % 240)),
        originX,
        originY,
      });
    }
    return list;
  }, [theme.particleCount, theme.burstWaves, theme.particleColors]);

  const completedSet = useMemo(
    () => new Set(seasonProgress.completedCodesInCycle),
    [seasonProgress.completedCodesInCycle],
  );
  const remainingCount = Math.max(0, seasonProgress.cycleCodes.length - completedSet.size);

  // For 10-workout milestone display inside overlay:
  // If user just hit a multiple of 10 (e.g. 10, 20, 30), show 10/10 full segments!
  const filledSegments = seasonProgress.justHitMilestone ? 10 : seasonProgress.milestoneProgress;
  const activeMilestoneGoal = seasonProgress.justHitMilestone
    ? seasonProgress.achievedMilestoneNumber || seasonProgress.currentMilestoneTarget
    : seasonProgress.currentMilestoneTarget;

  const renderEmblemIcon = () => {
    switch (theme.badgeType) {
      case 'award':
        return <Award className="w-9 h-9 text-white" strokeWidth={2.2} />;
      case 'zap':
        return <Zap className="w-9 h-9 text-white fill-white/25" strokeWidth={2.2} />;
      case 'shield':
        return <Shield className="w-9 h-9 text-white fill-white/15" strokeWidth={2.2} />;
      case 'medal':
        return <Medal className="w-9 h-9 text-white" strokeWidth={2.2} />;
      case 'flame':
        return <Flame className="w-9 h-9 text-white fill-white/25" strokeWidth={2.2} />;
      case 'trophy':
        return <Trophy className="w-9 h-9 text-[#111317]" strokeWidth={2.2} />;
      case 'crown':
        return <Crown className="w-9 h-9 text-[#111317]" strokeWidth={2.2} />;
      case 'legend':
        return <Sparkles className="w-9 h-9 text-[#111317] fill-[#111317]/15" strokeWidth={2.2} />;
      default:
        return <Check className="w-9 h-9 text-white" strokeWidth={2.6} />;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={theme.headline}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={onBackToWorkouts}
    >
      <motion.div
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-md rounded-3xl overflow-hidden border p-6 sm:p-7 text-center shadow-2xl my-auto ${
          theme.darkBackdrop
            ? 'bg-[#111317] text-white border-white/15'
            : 'bg-white dark:bg-[#14171E] text-[#111317] dark:text-zinc-100 border-zinc-200 dark:border-zinc-800'
        }`}
      >
        {/* Close button */}
        <button
          type="button"
          aria-label="Fechar parabéns"
          onClick={onBackToWorkouts}
          className={`absolute top-4 right-4 z-20 min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
            theme.darkBackdrop
              ? 'bg-white/10 hover:bg-white/20 text-zinc-200'
              : 'bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300'
          }`}
        >
          <X className="w-4 h-4" />
        </button>

        {/* Celebration Stage: Burst Rings + Confetti + Emblem */}
        <div className="relative h-32 flex items-center justify-center mb-3">
          {!prefersReducedMotion &&
            Array.from({ length: theme.ringCount }).map((_, ringIdx) => (
              <motion.span
                key={ringIdx}
                aria-hidden="true"
                initial={{ scale: 0.45, opacity: 0.85 }}
                animate={{ scale: 2.3 + ringIdx * 0.45, opacity: 0 }}
                transition={{
                  type: 'tween',
                  duration: 1.25 + ringIdx * 0.25,
                  delay: ringIdx * 0.22,
                  repeat: theme.hasHaloRays ? Infinity : 1,
                  repeatDelay: 0.7,
                  ease: 'easeOut',
                }}
                style={{ borderColor: ringIdx % 2 === 0 ? theme.accentHex : theme.secondaryHex }}
                className="absolute w-20 h-20 rounded-full border-2 pointer-events-none"
              />
            ))}

          {!prefersReducedMotion && theme.hasHaloRays && (
            <motion.svg
              aria-hidden="true"
              viewBox="0 0 160 160"
              className="absolute w-40 h-40 pointer-events-none opacity-30"
              animate={{ rotate: 360 }}
              transition={{
                type: 'tween',
                duration: seasonProgress.currentLevel.level >= 7 ? 8 : 13,
                repeat: Infinity,
                ease: 'linear',
              }}
            >
              {Array.from({ length: 12 }).map((_, i) => (
                <rect
                  key={i}
                  x="78"
                  y="6"
                  width="4"
                  height="26"
                  rx="2"
                  fill={i % 2 === 0 ? theme.accentHex : theme.secondaryHex}
                  transform={`rotate(${i * 30} 80 80)`}
                />
              ))}
            </motion.svg>
          )}

          {/* Confetti Particle Bursts */}
          {!prefersReducedMotion && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-visible">
              {particles.map((p) => {
                const targetX = p.originX + Math.cos(p.angle) * p.distance;
                const targetY = p.originY + Math.sin(p.angle) * p.distance + 28;
                return (
                  <motion.span
                    key={p.id}
                    initial={{ x: p.originX, y: p.originY, scale: 0, opacity: 1, rotate: 0 }}
                    animate={{
                      x: targetX,
                      y: targetY,
                      scale: [0, 1.15, 0.85],
                      opacity: [1, 1, 0],
                      rotate: p.rotate,
                    }}
                    transition={{
                      type: 'tween',
                      duration: 1.25 + (p.id % 4) * 0.18,
                      delay: p.delay,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    style={{
                      width: p.size,
                      height: p.height,
                      backgroundColor: p.color,
                      borderRadius: p.size === p.height ? '9999px' : '2px',
                    }}
                    className="absolute"
                  />
                );
              })}
            </div>
          )}

          {/* Main Emblem (2-keyframe spring only!) */}
          <motion.div
            initial={
              prefersReducedMotion
                ? { scale: 1, rotate: 0 }
                : { scale: 0, rotate: isGrandCelebration ? -22 : -10 }
            }
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.08 }}
            style={{ backgroundColor: theme.accentHex }}
            className="relative z-10 w-20 h-20 rounded-3xl flex items-center justify-center shadow-lg"
          >
            {renderEmblemIcon()}
          </motion.div>
        </div>

        {/* Headline & Kicker */}
        <p style={{ color: theme.accentHex }} className="text-xs font-semibold tracking-wide">
          {theme.kicker}
        </p>
        <h2
          className={`font-display text-2xl sm:text-[26px] font-bold tracking-tight mt-1 ${
            theme.darkBackdrop ? 'text-white' : 'text-[#111317] dark:text-zinc-100'
          }`}
          style={{ textWrap: 'balance' }}
        >
          {theme.headline}
        </h2>
        <p
          className={`text-xs sm:text-sm leading-relaxed mt-1.5 ${
            theme.darkBackdrop ? 'text-zinc-300' : 'text-zinc-600 dark:text-zinc-300'
          }`}
        >
          {theme.subtitle}
        </p>

        {/* Highlight Banner for 10-workout Milestone or Level-Up */}
        {(seasonProgress.justHitMilestone || seasonProgress.leveledUp) && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.18, duration: 0.25 }}
            className={`mt-4 rounded-xl px-3.5 py-2.5 text-left flex items-center gap-2.5 border ${
              theme.darkBackdrop
                ? 'bg-white/10 border-white/15 text-white'
                : 'bg-[#0D9488]/10 border-[#0D9488]/30 text-[#111317] dark:text-zinc-100'
            }`}
          >
            <Target
              className="w-4 h-4 shrink-0"
              style={{ color: theme.darkBackdrop ? theme.accentHex : '#0D9488' }}
            />
            <div className="text-xs leading-snug">
              {seasonProgress.justHitMilestone && (
                <p className="font-semibold">
                  Meta de {activeMilestoneGoal} treinos alcançada!
                </p>
              )}
              {seasonProgress.leveledUp && (
                <p className={seasonProgress.justHitMilestone ? 'opacity-85 mt-0.5' : 'font-semibold'}>
                  Você subiu para o Nível {seasonProgress.currentLevel.level}:{' '}
                  {seasonProgress.currentLevel.name}
                </p>
              )}
            </div>
          </motion.div>
        )}

        {/* Animated Flame Counter (Foguinho contabilizando treinos da temporada) */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.24, duration: 0.3 }}
          className={`mt-4 rounded-2xl border p-4 flex items-center justify-between gap-4 ${
            theme.darkBackdrop
              ? 'bg-white/5 border-white/10'
              : 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200/90 dark:border-zinc-800'
          }`}
        >
          <div className="flex items-center gap-3.5 text-left">
            <motion.div
              animate={
                prefersReducedMotion || !scoredFoguinho
                  ? undefined
                  : countPopped
                    ? {
                        scale: [theme.flameScale, theme.flameScale * 1.22, theme.flameScale],
                        rotate: [0, -7, 7, -3, 0],
                      }
                    : { scale: [0.95, 1.05, 0.95] }
              }
              transition={{
                type: 'tween',
                ease: 'easeInOut',
                duration: countPopped ? 0.65 : 1.1,
                repeat: countPopped && isGrandCelebration ? Infinity : 0,
                repeatDelay: 1.2,
              }}
              className={`relative w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                scoredFoguinho ? 'bg-[#D94618]/15' : 'bg-zinc-200/80 dark:bg-zinc-800'
              }`}
            >
              <Flame
                className={`w-7 h-7 ${
                  scoredFoguinho
                    ? 'text-[#D94618] fill-[#F59E0B]'
                    : 'text-zinc-400 dark:text-zinc-500'
                }`}
                strokeWidth={2}
              />
            </motion.div>
            <div>
              <p className={`text-[11px] ${theme.darkBackdrop ? 'text-zinc-400' : 'text-zinc-500 dark:text-zinc-400'}`}>
                Treinos na {seasonProgress.season.label}
              </p>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <motion.span
                  key={displayedCount}
                  initial={prefersReducedMotion ? undefined : { y: -12, opacity: 0, scale: 0.85 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                  className={`font-display text-3xl font-bold tabular-nums leading-none ${
                    theme.darkBackdrop ? 'text-white' : 'text-[#111317] dark:text-zinc-100'
                  }`}
                >
                  {displayedCount}
                </motion.span>
                {scoredFoguinho ? (
                  <span className="text-xs font-mono font-semibold text-[#D94618]">+1 hoje</span>
                ) : (
                  <span className="text-xs font-mono font-medium text-amber-700 dark:text-amber-400">
                    sem ponto (virou o dia)
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="text-right text-xs">
            <p
              className={`font-mono font-semibold tabular-nums ${
                theme.darkBackdrop ? 'text-white' : 'text-[#111317] dark:text-zinc-100'
              }`}
            >
              {data.durationMinutes} min
            </p>
            <p
              className={`font-mono tabular-nums mt-0.5 ${
                theme.darkBackdrop ? 'text-zinc-400' : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {data.totalVolumeKg.toLocaleString('pt-BR')} kg
            </p>
          </div>
        </motion.div>

        {/* Compact 10-Workout Milestone Meter inside Celebration */}
        <div className="mt-4 text-left">
          <div className="flex items-center justify-between text-[11px] mb-1.5">
            <span className={theme.darkBackdrop ? 'text-zinc-400' : 'text-zinc-500 dark:text-zinc-400'}>
              Mostrador de meta (a cada 10 treinos)
            </span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                seasonProgress.justHitMilestone
                  ? 'text-[#0D9488]'
                  : theme.darkBackdrop
                    ? 'text-zinc-200'
                    : 'text-[#111317] dark:text-zinc-100'
              }`}
            >
              {filledSegments}/10 · Meta {activeMilestoneGoal}
            </span>
          </div>
          <div className="grid grid-cols-10 gap-1">
            {Array.from({ length: 10 }).map((_, idx) => {
              const filled = idx < filledSegments;
              return (
                <div
                  key={idx}
                  className={`h-2 rounded-sm transition-colors ${
                    filled
                      ? ''
                      : theme.darkBackdrop
                        ? 'bg-white/10'
                        : 'bg-zinc-200/80 dark:bg-zinc-800'
                  }`}
                  style={filled ? { backgroundColor: theme.accentHex } : undefined}
                />
              );
            })}
          </div>
        </div>

        {/* Split Cycle Progress Strip (A · B · C · D · E) */}
        {seasonProgress.cycleCodes.length > 1 && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-[11px] mb-2">
              <span className={theme.darkBackdrop ? 'text-zinc-400' : 'text-zinc-500 dark:text-zinc-400'}>
                Progresso da ficha ({splitLabel})
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  seasonProgress.justCompletedCycle
                    ? 'text-[#0D9488]'
                    : theme.darkBackdrop
                      ? 'text-zinc-200'
                      : 'text-[#111317] dark:text-zinc-100'
                }`}
              >
                {seasonProgress.justCompletedCycle
                  ? `Ciclo #${seasonProgress.completedCyclesInSeason} completo`
                  : `Faltam ${remainingCount} ${remainingCount === 1 ? 'treino' : 'treinos'}`}
              </span>
            </div>

            <div className="flex items-center justify-center gap-2">
              {seasonProgress.cycleCodes.map((code, idx) => {
                const isDone = completedSet.has(code);
                const isCurrent = code === data.workoutCode.toUpperCase();
                return (
                  <motion.div
                    key={code}
                    initial={
                      prefersReducedMotion
                        ? undefined
                        : isCurrent || seasonProgress.justCompletedCycle
                          ? { scale: 0.75, opacity: 0.5 }
                          : undefined
                    }
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{
                      type: 'spring',
                      stiffness: 380,
                      damping: 18,
                      delay: seasonProgress.justCompletedCycle ? 0.32 + idx * 0.07 : 0.28,
                    }}
                      className={`flex-1 min-h-[40px] rounded-xl font-mono text-xs font-bold flex items-center justify-center gap-1 border ${
                        isDone
                          ? seasonProgress.justCompletedCycle && theme.darkBackdrop
                            ? 'bg-[#F59E0B] text-[#111317] border-[#F59E0B]'
                            : 'bg-[#0D9488] text-white border-[#0D9488]'
                          : theme.darkBackdrop
                            ? 'bg-white/5 text-zinc-400 border-white/10'
                            : 'bg-zinc-100 dark:bg-[#1B1F29] text-zinc-400 dark:text-zinc-500 border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {isDone && <Check className="w-3.5 h-3.5" strokeWidth={2.6} />}
                      <span>{code}</span>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              onClick={onGoToProgress}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] active:scale-[0.99] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <TrendingUp className="w-4 h-4" />
              Ver minha evolução
            </button>
            <button
              type="button"
              onClick={onBackToWorkouts}
              className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                theme.darkBackdrop
                  ? 'bg-white/10 hover:bg-white/15 text-white'
                  : 'bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[#111317] dark:text-zinc-100'
              }`}
            >
              Voltar aos treinos
            </button>
          </div>
      </motion.div>
    </div>
  );
}
