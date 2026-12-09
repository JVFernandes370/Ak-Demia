import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Dumbbell, Flame, Play } from 'lucide-react';

interface WorkoutStartOverlayProps {
  workoutCode: string;
  workoutTitle: string;
  workoutFocus: string;
  isResuming: boolean;
  completedExercisesCount?: number;
  totalExercisesCount?: number;
  onComplete: () => void;
}

export function WorkoutStartOverlay({
  workoutCode,
  workoutTitle,
  workoutFocus,
  isResuming,
  completedExercisesCount = 0,
  totalExercisesCount = 0,
  onComplete,
}: WorkoutStartOverlayProps) {
  const [step, setStep] = useState<number>(isResuming ? 1 : 3);

  useEffect(() => {
    if (isResuming) {
      const t = window.setTimeout(() => {
        onComplete();
      }, 1350);
      return () => window.clearTimeout(t);
    }

    const t1 = window.setTimeout(() => setStep(2), 520);
    const t2 = window.setTimeout(() => setStep(1), 1040);
    const t3 = window.setTimeout(() => setStep(0), 1560);
    const tDone = window.setTimeout(() => onComplete(), 2150);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(tDone);
    };
  }, [isResuming, onComplete]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      className="fixed inset-0 z-50 bg-[#0B0D11]/95 backdrop-blur-md flex items-center justify-center p-5"
      role="dialog"
      aria-modal="true"
      aria-label={isResuming ? `Retomando Treino ${workoutCode}` : `Iniciando Treino ${workoutCode}`}
    >
      <div className="relative w-full max-w-md flex flex-col items-center text-center">
        {/* Expanding kinetic ring */}
        <motion.div
          aria-hidden="true"
          initial={{ scale: 0.7, opacity: 0.5 }}
          animate={{ scale: 1.55, opacity: 0 }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut' }}
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 rounded-full border-2 border-[#D94618]/50"
        />

        {/* Glow orb */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full bg-[#D94618]/20 blur-3xl"
        />

        {/* Animated Emblem */}
        <motion.div
          initial={{ scale: 0.65, rotate: -10, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 280, damping: 20 }}
          className="relative w-24 h-24 rounded-3xl bg-gradient-to-br from-[#D94618] to-[#F59E0B] shadow-2xl shadow-[#D94618]/30 flex items-center justify-center mb-6"
        >
          {isResuming ? (
            <Flame className="w-11 h-11 text-white fill-white/25" strokeWidth={2} />
          ) : (
            <Dumbbell className="w-11 h-11 text-white" strokeWidth={2.1} />
          )}
        </motion.div>

        {/* Step / Status Headline */}
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="text-xs font-mono uppercase tracking-[0.2em] text-[#F59E0B] font-semibold"
        >
          {isResuming ? `Retomando · Treino ${workoutCode}` : `Iniciando · Treino ${workoutCode}`}
        </motion.p>

        <motion.h2
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.08 }}
          className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight mt-2"
          style={{ textWrap: 'balance' }}
        >
          {workoutTitle}
        </motion.h2>

        <p className="text-xs sm:text-sm text-zinc-400 mt-1.5">
          {isResuming && totalExercisesCount > 0
            ? `${completedExercisesCount} de ${totalExercisesCount} exercícios já concluídos`
            : workoutFocus}
        </p>

        {/* Kinetic Countdown / Go Indicator */}
        <div className="mt-7 h-14 flex items-center justify-center">
          {isResuming ? (
            <motion.span
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.25 }}
              className="font-display text-xl sm:text-2xl font-bold text-emerald-400 tracking-wide"
            >
              De volta ao foco!
            </motion.span>
          ) : (
            <motion.span
              key={step}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className={`font-display font-bold tabular-nums ${
                step === 0
                  ? 'text-3xl sm:text-4xl text-[#F59E0B] tracking-tight'
                  : 'text-5xl text-white'
              }`}
            >
              {step === 0 ? 'BORA!' : step}
            </motion.span>
          )}
        </div>

        {/* Progress Bar */}
        <div className="w-48 h-1.5 rounded-full bg-white/10 overflow-hidden mt-3">
          <motion.div
            initial={{ width: '0%' }}
            animate={{ width: '100%' }}
            transition={{ duration: isResuming ? 1.3 : 2.1, ease: 'linear' }}
            className="h-full rounded-full bg-gradient-to-r from-[#D94618] to-[#F59E0B]"
          />
        </div>

        {/* Instant Skip / Start Button */}
        <button
          type="button"
          onClick={onComplete}
          className="mt-7 min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 active:scale-[0.98] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          {isResuming ? 'Continuar agora' : 'Começar agora'}
        </button>
      </div>
    </motion.div>
  );
}
