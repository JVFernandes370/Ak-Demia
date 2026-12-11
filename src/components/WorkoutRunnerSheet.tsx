import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Dumbbell,
  Flame,
  Info,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Timer,
  X,
} from 'lucide-react';
import {
  DIFFICULTY_LABELS,
  FEELING_LABELS,
  type ActiveWorkoutSession,
  type ExerciseRunSnapshot,
  type ExerciseRunStatus,
  type FeelingType,
  type WorkoutExercise,
  type WorkoutPlan,
} from '../types/gym';
import {
  clearActiveWorkoutSession,
  fetchWorkoutExercises,
  formatShortDateBr,
  getSessionStartedDateKey,
  getTodayDateKey,
  logCompletedWorkout,
  parseSessionExercises,
  saveActiveWorkoutSession,
} from '../lib/gymService';
import { getCoverImage } from '../data/starterProgram';
import { parseWorkoutNotesGuides } from '../lib/evolutionContext';
import { ResilientImage } from './ResilientImage';
import { ExerciseMediaViewer } from './ExerciseMediaViewer';
import { WorkoutStartOverlay } from './WorkoutStartOverlay';

export interface LoggedWorkoutResult {
  logId: string;
  workout: WorkoutPlan;
  dateKey: string;
  startedDateKey: string;
  countsForFoguinho: boolean;
  durationMinutes: number;
  totalVolumeKg: number;
  completedExercises: number;
  completedSets: number;
}

interface WorkoutRunnerSheetProps {
  uid: string;
  workout: WorkoutPlan;
  activeSession: ActiveWorkoutSession | null;
  onClose: () => void;
  onWorkoutLogged: (result: LoggedWorkoutResult) => void;
  onEditInPersonal: (workoutId: string) => void;
}

function parseFirstRepNumber(repsText: string): number {
  const match = repsText.match(/\d+/);
  return match ? Math.max(1, Number(match[0])) : 10;
}

export function WorkoutRunnerSheet({
  uid,
  workout,
  activeSession,
  onClose,
  onWorkoutLogged,
  onEditInPersonal,
}: WorkoutRunnerSheetProps) {
  const isResumingMatchingSession = Boolean(
    activeSession && activeSession.workoutId === workout.id,
  );

  const [exercises, setExercises] = useState<WorkoutExercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [runState, setRunState] = useState<Record<string, ExerciseRunSnapshot>>({});
  const [guideExercise, setGuideExercise] = useState<WorkoutExercise | null>(null);

  // Workout launch animation & session timer/pause state
  const [showStartAnimation, setShowStartAnimation] = useState(true);
  const [workoutPaused, setWorkoutPaused] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(
    isResumingMatchingSession && activeSession ? activeSession.elapsedSeconds : 0,
  );
  const [sessionStartedDateKey, setSessionStartedDateKey] = useState<string>(
    isResumingMatchingSession && activeSession
      ? getSessionStartedDateKey(activeSession)
      : getTodayDateKey(),
  );
  const startedAtMsRef = useRef<number>(
    isResumingMatchingSession && activeSession ? activeSession.startedAtMs : Date.now(),
  );
  const startedDateKeyRef = useRef<string>(sessionStartedDateKey);
  startedDateKeyRef.current = sessionStartedDateKey;
  const elapsedRef = useRef(elapsedSeconds);
  elapsedRef.current = elapsedSeconds;
  const runStateRef = useRef(runState);
  runStateRef.current = runState;
  const sessionInitializedRef = useRef(false);
  const finishedWorkoutRef = useRef(false);

  // Rest timer state
  const [restRemaining, setRestRemaining] = useState<number>(0);
  const [restActive, setRestActive] = useState(false);

  // Finish modal state
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [dateKey, setDateKey] = useState(getTodayDateKey());
  const [durationMinutes, setDurationMinutes] = useState(workout.estimatedMinutes);
  const [feeling, setFeeling] = useState<FeelingType>('otimo');
  const [saving, setSaving] = useState(false);
  const autoPromptedFinishRef = useRef(false);

  const persistSession = useCallback(
    (
      nextRunState: Record<string, ExerciseRunSnapshot>,
      nextStatus: 'active' | 'paused',
      nextElapsed?: number,
    ) => {
      if (finishedWorkoutRef.current) return;
      saveActiveWorkoutSession(uid, {
        workoutId: workout.id,
        workoutCode: workout.code,
        workoutTitle: workout.title,
        status: nextStatus,
        startedAtMs: startedAtMsRef.current,
        startedDateKey: startedDateKeyRef.current,
        elapsedSeconds: nextElapsed ?? elapsedRef.current,
        exercises: nextRunState,
      }).catch((err) => console.error(err));
    },
    [uid, workout.id, workout.code, workout.title],
  );

  // Load exercises and hydrate from activeSession if resuming this workout
  useEffect(() => {
    let mounted = true;
    setLoading(true);
    sessionInitializedRef.current = false;

    fetchWorkoutExercises(uid, workout.id)
      .then((list) => {
        if (!mounted) return;
        setExercises(list);

        const savedMap = isResumingMatchingSession
          ? parseSessionExercises(activeSession?.exercisesJson)
          : {};

        const initial: Record<string, ExerciseRunSnapshot> = {};
        list.forEach((ex) => {
          const restored = savedMap[ex.id];
          if (restored && Array.isArray(restored.completedSets)) {
            const normalizedSets = Array.from({ length: ex.sets }, (_, idx) =>
              Boolean(restored.completedSets[idx]),
            );
            const validStatus: ExerciseRunStatus =
              restored.status === 'completed' ||
              restored.status === 'paused' ||
              restored.status === 'active'
                ? restored.status
                : 'idle';
            initial[ex.id] = {
              // If resuming from a paused session, any previously active unclosed exercise remains paused until resumed
              status:
                validStatus === 'active' && activeSession?.status === 'paused'
                  ? 'paused'
                  : validStatus,
              completedSets: normalizedSets,
              actualWeightKg:
                typeof restored.actualWeightKg === 'number'
                  ? restored.actualWeightKg
                  : ex.idealWeightKg,
              actualReps:
                typeof restored.actualReps === 'number'
                  ? restored.actualReps
                  : parseFirstRepNumber(ex.reps),
            };
          } else {
            initial[ex.id] = {
              status: 'idle',
              completedSets: Array.from({ length: ex.sets }, () => false),
              actualWeightKg: ex.idealWeightKg,
              actualReps: parseFirstRepNumber(ex.reps),
            };
          }
        });

        setRunState(initial);
        runStateRef.current = initial;
        sessionInitializedRef.current = true;

        if (list.length > 0) {
          persistSession(initial, 'active', elapsedRef.current);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
    // Intentionally only re-fetch when uid or workout.id changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, workout.id]);

  // Workout elapsed timer (ticks only while workout is active and intro animation is done)
  useEffect(() => {
    if (loading || showStartAnimation || workoutPaused || showFinishModal || exercises.length === 0) {
      return;
    }
    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [loading, showStartAnimation, workoutPaused, showFinishModal, exercises.length]);

  // Rest countdown timer
  useEffect(() => {
    if (!restActive || restRemaining <= 0 || workoutPaused) {
      if (restRemaining <= 0 && restActive) {
        setRestActive(false);
      }
      return;
    }
    const timer = window.setInterval(() => {
      setRestRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [restActive, restRemaining, workoutPaused]);

  // Pause active exercises and save paused workout session cleanly
  const buildPausedState = (source: Record<string, ExerciseRunSnapshot>) => {
    const next: Record<string, ExerciseRunSnapshot> = {};
    Object.entries(source).forEach(([id, st]) => {
      next[id] = {
        ...st,
        status: st.status === 'active' ? 'paused' : st.status,
      };
    });
    return next;
  };

  const handleToggleWorkoutPause = () => {
    if (!workoutPaused) {
      const next = buildPausedState(runStateRef.current);
      setRunState(next);
      setWorkoutPaused(true);
      setRestActive(false);
      persistSession(next, 'paused');
    } else {
      setWorkoutPaused(false);
      persistSession(runStateRef.current, 'active');
    }
  };

  const handleExitAndPause = () => {
    if (exercises.length > 0 && sessionInitializedRef.current && !finishedWorkoutRef.current) {
      const next = buildPausedState(runStateRef.current);
      setRunState(next);
      persistSession(next, 'paused');
    }
    onClose();
  };

  // Reset a previous-day paused workout back to 0% so the athlete can perform it fresh today for a foguinho point
  const handleRestartFreshToday = () => {
    const freshTodayKey = getTodayDateKey();
    startedAtMsRef.current = Date.now();
    startedDateKeyRef.current = freshTodayKey;
    setSessionStartedDateKey(freshTodayKey);
    setDateKey(freshTodayKey);
    setElapsedSeconds(0);
    setWorkoutPaused(false);
    setRestActive(false);
    setRestRemaining(0);
    autoPromptedFinishRef.current = false;

    const resetMap: Record<string, ExerciseRunSnapshot> = {};
    exercises.forEach((ex) => {
      resetMap[ex.id] = {
        status: 'idle',
        completedSets: Array.from({ length: ex.sets }, () => false),
        actualWeightKg: ex.idealWeightKg,
        actualReps: parseFirstRepNumber(ex.reps),
      };
    });
    setRunState(resetMap);
    runStateRef.current = resetMap;
    persistSession(resetMap, 'active', 0);
  };

  // Start or Resume an individual exercise — automatically pauses any other unclosed active exercise
  const handleStartOrResumeExercise = (exerciseId: string) => {
    setWorkoutPaused(false);
    setRunState((prev) => {
      const target = prev[exerciseId];
      if (!target) return prev;
      const next: Record<string, ExerciseRunSnapshot> = {};
      Object.entries(prev).forEach(([id, st]) => {
        if (id === exerciseId) {
          next[id] = { ...st, status: 'active' };
        } else if (st.status === 'active') {
          // Any previously started but unclosed exercise automatically stays paused until closed
          next[id] = { ...st, status: 'paused' };
        } else {
          next[id] = st;
        }
      });
      persistSession(next, 'active');
      return next;
    });
  };

  const handlePauseExercise = (exerciseId: string) => {
    setRunState((prev) => {
      const target = prev[exerciseId];
      if (!target || target.status !== 'active') return prev;
      const next: Record<string, ExerciseRunSnapshot> = {
        ...prev,
        [exerciseId]: { ...target, status: 'paused' },
      };
      persistSession(next, workoutPaused ? 'paused' : 'active');
      return next;
    });
  };

  const handleCompleteExercise = (exercise: WorkoutExercise) => {
    setWorkoutPaused(false);
    setRunState((prev) => {
      const target = prev[exercise.id];
      if (!target) return prev;
      const allSetsChecked = target.completedSets.map(() => true);
      const next: Record<string, ExerciseRunSnapshot> = {
        ...prev,
        [exercise.id]: {
          ...target,
          status: 'completed',
          completedSets: allSetsChecked,
        },
      };
      persistSession(next, 'active');
      return next;
    });
    setRestActive(false);
  };

  const handleReopenExercise = (exerciseId: string) => {
    setWorkoutPaused(false);
    setRunState((prev) => {
      const target = prev[exerciseId];
      if (!target) return prev;
      const next: Record<string, ExerciseRunSnapshot> = {};
      Object.entries(prev).forEach(([id, st]) => {
        if (id === exerciseId) {
          next[id] = { ...st, status: 'active' };
        } else if (st.status === 'active') {
          next[id] = { ...st, status: 'paused' };
        } else {
          next[id] = st;
        }
      });
      persistSession(next, 'active');
      return next;
    });
  };

  const toggleSet = (exercise: WorkoutExercise, setIndex: number) => {
    const currentStatus = runStateRef.current[exercise.id]?.status;
    if (currentStatus !== 'active') return;

    setRunState((prev) => {
      const current = prev[exercise.id];
      if (!current || current.status !== 'active') return prev;
      const nextSets = [...current.completedSets];
      const willBeChecked = !nextSets[setIndex];
      nextSets[setIndex] = willBeChecked;

      const allSetsNowChecked = nextSets.length > 0 && nextSets.every(Boolean);

      if (willBeChecked && !allSetsNowChecked) {
        setRestRemaining(exercise.restSeconds);
        setRestActive(true);
      } else if (allSetsNowChecked) {
        setRestActive(false);
      }

      const next: Record<string, ExerciseRunSnapshot> = {
        ...prev,
        [exercise.id]: {
          ...current,
          completedSets: nextSets,
          status: allSetsNowChecked ? 'completed' : 'active',
        },
      };
      persistSession(next, workoutPaused ? 'paused' : 'active');
      return next;
    });
  };

  const adjustWeight = (exerciseId: string, delta: number) => {
    setRunState((prev) => {
      const current = prev[exerciseId];
      if (!current) return prev;
      const nextWeight = Math.max(
        0,
        Math.min(500, Number((current.actualWeightKg + delta).toFixed(1))),
      );
      const next: Record<string, ExerciseRunSnapshot> = {
        ...prev,
        [exerciseId]: { ...current, actualWeightKg: nextWeight },
      };
      persistSession(next, workoutPaused ? 'paused' : 'active');
      return next;
    });
  };

  const statsSummary = useMemo(() => {
    let totalSets = 0;
    let doneSets = 0;
    let completedExercises = 0;
    let pausedExercises = 0;
    let totalVolumeKg = 0;
    const summaryLines: string[] = [];

    exercises.forEach((ex) => {
      const st = runState[ex.id];
      totalSets += ex.sets;
      if (!st) return;
      const exDone = st.completedSets.filter(Boolean).length;
      doneSets += exDone;
      if (st.status === 'completed') {
        completedExercises += 1;
      } else if (st.status === 'paused') {
        pausedExercises += 1;
      }
      if (exDone > 0) {
        const effectiveWeight = st.actualWeightKg > 0 ? st.actualWeightKg : 0;
        totalVolumeKg += exDone * st.actualReps * effectiveWeight;
        summaryLines.push(
          `${ex.name}: ${exDone}x${ex.reps}${effectiveWeight > 0 ? ` (${effectiveWeight} kg)` : ' (peso corporal)'}`,
        );
      }
    });

    const allExercisesCompleted =
      exercises.length > 0 && completedExercises === exercises.length;

    return {
      totalSets,
      doneSets,
      completedExercises,
      pausedExercises,
      remainingExercises: Math.max(0, exercises.length - completedExercises),
      allExercisesCompleted,
      totalVolumeKg: Math.round(totalVolumeKg),
      summaryText:
        summaryLines.length > 0
          ? summaryLines.join(' · ')
          : exercises.map((e) => `${e.name} (${e.sets}x${e.reps})`).join(' · '),
    };
  }, [exercises, runState]);

  // Automatically open finish confirmation once ALL exercises are completed (green)
  useEffect(() => {
    if (
      statsSummary.allExercisesCompleted &&
      !autoPromptedFinishRef.current &&
      !showFinishModal &&
      !saving &&
      !showStartAnimation
    ) {
      autoPromptedFinishRef.current = true;
      const trackedMin = Math.max(5, Math.round(elapsedRef.current / 60) || workout.estimatedMinutes);
      setDateKey(getTodayDateKey());
      setDurationMinutes(trackedMin);
      const timer = window.setTimeout(() => {
        setRestActive(false);
        setShowFinishModal(true);
      }, 450);
      return () => window.clearTimeout(timer);
    }
    if (!statsSummary.allExercisesCompleted) {
      autoPromptedFinishRef.current = false;
    }
  }, [
    statsSummary.allExercisesCompleted,
    showFinishModal,
    saving,
    showStartAnimation,
    workout.estimatedMinutes,
  ]);

  const handleOpenFinishModal = () => {
    if (!statsSummary.allExercisesCompleted) return;
    const trackedMin =
      elapsedSeconds >= 60 ? Math.max(5, Math.round(elapsedSeconds / 60)) : workout.estimatedMinutes;
    setDateKey(getTodayDateKey());
    setDurationMinutes(trackedMin);
    setShowFinishModal(true);
  };

  const currentTodayKey = getTodayDateKey();
  const isExpiredFromPreviousDay = sessionStartedDateKey !== currentTodayKey;
  const willCountForFoguinho =
    sessionStartedDateKey === currentTodayKey && dateKey === currentTodayKey;

  const handleFinishSubmit = async () => {
    if (!statsSummary.allExercisesCompleted) return;
    setSaving(true);
    try {
      const closingTodayKey = getTodayDateKey();
      const countsForFoguinho =
        startedDateKeyRef.current === closingTodayKey && dateKey === closingTodayKey;
      const completedExCount = Math.max(1, exercises.length);
      const completedSetCount = Math.max(1, statsSummary.doneSets || statsSummary.totalSets || 1);
      const logId = await logCompletedWorkout(uid, {
        workoutId: workout.id,
        workoutTitle: workout.title,
        workoutCode: workout.code,
        dateKey,
        startedDateKey: startedDateKeyRef.current,
        countsForFoguinho,
        durationMinutes,
        totalVolumeKg: statsSummary.totalVolumeKg,
        completedExercises: completedExCount,
        totalSets: completedSetCount,
        exerciseSummary: statsSummary.summaryText,
        feeling,
      });
      finishedWorkoutRef.current = true;
      await clearActiveWorkoutSession(uid);
      setShowFinishModal(false);
      onWorkoutLogged({
        logId,
        workout,
        dateKey,
        startedDateKey: startedDateKeyRef.current,
        countsForFoguinho,
        durationMinutes,
        totalVolumeKg: statsSummary.totalVolumeKg,
        completedExercises: completedExCount,
        completedSets: completedSetCount,
      });
    } finally {
      setSaving(false);
    }
  };

  const formatTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleStartAnimationDone = useCallback(() => {
    setShowStartAnimation(false);
  }, []);

  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-28 lg:pb-32">
      {/* Workout Launch Animation */}
      {showStartAnimation && (
        <WorkoutStartOverlay
          workoutCode={workout.code}
          workoutTitle={workout.title}
          workoutFocus={workout.focus}
          isResuming={isResumingMatchingSession}
          completedExercisesCount={statsSummary.completedExercises}
          totalExercisesCount={exercises.length || workout.exerciseCount}
          onComplete={handleStartAnimationDone}
        />
      )}

      {/* Top Bar Back & Pause Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={handleExitAndPause}
          className="min-h-[44px] px-3 -ml-2 rounded-xl text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar aos treinos
        </button>

        <div className="flex items-center gap-2">
          {exercises.length > 0 && (
            <button
              type="button"
              onClick={handleToggleWorkoutPause}
              className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                workoutPaused
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/35'
              }`}
            >
              {workoutPaused ? (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  Retomar treino
                </>
              ) : (
                <>
                  <Pause className="w-4 h-4" />
                  Pausar treino
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => onEditInPersonal(workout.id)}
            className="min-h-[44px] px-3.5 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            Ajustar no Personal
          </button>
        </div>
      </div>

      {/* Previous-Day Session Notice (Same-Day Foguinho Rule) */}
      {isExpiredFromPreviousDay && (
        <div className="rounded-2xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100/90 dark:bg-[#1B1F29] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              Treino aberto em {formatShortDateBr(sessionStartedDateKey)} — virou o dia
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
              Como passou da virada do dia sem fechar, concluir esta pausa salva no histórico mas <strong className="font-semibold text-[#111317] dark:text-zinc-200">não pontua no foguinho</strong>. Quer fazer o treino completo hoje para pontuar?
            </p>
          </div>
          <button
            type="button"
            onClick={handleRestartFreshToday}
            className="min-h-[42px] px-4 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reiniciar hoje do zero
          </button>
        </div>
      )}

      {/* Paused Workout Alert Banner */}
      {workoutPaused && (
        <div className="rounded-2xl border border-amber-400/60 dark:border-amber-600/70 bg-amber-50/90 dark:bg-amber-950/35 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <Pause className="w-4 h-4 shrink-0" />
              Treino pausado
            </p>
            <p className="text-xs text-amber-800/90 dark:text-amber-300/90 mt-0.5">
              Seu progresso está salvo. Conclua todos os exercícios e feche ainda hoje para pontuar no foguinho.
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleWorkoutPause}
            className="min-h-[42px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Retomar agora
          </button>
        </div>
      )}

      {/* Workout Header Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-[#111317] min-h-[168px]">
        <ResilientImage
          src={getCoverImage(workout.coverKey)}
          alt={workout.title}
          fallbackTitle={`Treino ${workout.code}`}
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/25" />
        <div className="relative z-10 p-5 flex flex-col justify-end min-h-[168px] text-white">
          <p className="text-[11px] font-mono text-zinc-300">
            Treino {workout.code} · {workout.daySchedule} · {workout.estimatedMinutes} min ·{' '}
            {DIFFICULTY_LABELS[workout.difficulty]}
          </p>
          <h1 className="font-display text-xl font-semibold text-white mt-1">
            {workout.title}
          </h1>
          <p className="text-xs text-zinc-300 mt-1">
            Prescrito por {workout.trainerName}
            {(() => {
              const parsed = parseWorkoutNotesGuides(workout.notes);
              return parsed.generalNote ? ` — ${parsed.generalNote}` : '';
            })()}
          </p>
        </div>
      </div>

      {(() => {
        const parsedGuides = parseWorkoutNotesGuides(workout.notes);
        if (!parsedGuides.stretchingGuide && !parsedGuides.optionalCardio) return null;
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {parsedGuides.stretchingGuide && (
              <div className="rounded-2xl bg-teal-50/75 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/70 p-3.5 space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                  Alongamento indicado
                </p>
                <p className="text-xs text-teal-950 dark:text-teal-100 leading-relaxed">
                  {parsedGuides.stretchingGuide}
                </p>
              </div>
            )}
            {parsedGuides.optionalCardio && (
              <div className="rounded-2xl bg-orange-50/75 dark:bg-[#D94618]/12 border border-orange-200/80 dark:border-[#D94618]/35 p-3.5 space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D94618]">
                  Cárdio simples (opcional · pré ou pós)
                </p>
                <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed">
                  {parsedGuides.optionalCardio}
                </p>
              </div>
            )}
          </div>
        );
      })()}

      {/* Live Progress, Workout Clock & Rest Timer Bar */}
      <div className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-4 space-y-3">
        <div className="grid grid-cols-3 gap-3">
          <div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Tempo ativo</p>
            <p
              className={`font-mono text-base font-bold tabular-nums ${
                workoutPaused
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-[#111317] dark:text-zinc-100'
              }`}
            >
              {formatTimer(elapsedSeconds)}
            </p>
          </div>
          <div className="text-center">
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Exercícios</p>
            <p className="font-mono text-base font-bold text-[#111317] dark:text-zinc-100 tabular-nums">
              <span className={statsSummary.allExercisesCompleted ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                {statsSummary.completedExercises}
              </span>
              /{exercises.length}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Volume atual</p>
            <p className="font-mono text-base font-bold text-[#111317] dark:text-zinc-100 tabular-nums">
              {statsSummary.totalVolumeKg.toLocaleString('pt-BR')} kg
            </p>
          </div>
        </div>

        {/* Completion Progress Bar */}
        <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{
              width: `${exercises.length > 0 ? Math.round((statsSummary.completedExercises / exercises.length) * 100) : 0}%`,
            }}
          />
        </div>

        <div className="pt-2.5 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-[#1B1F29] text-[#111317] dark:text-zinc-100 flex-1">
            <Timer className="w-4 h-4 text-[#D94618]" />
            <span className="text-xs text-zinc-600 dark:text-zinc-400">Descanso:</span>
            <span className="font-mono text-sm font-semibold tabular-nums ml-auto">
              {formatTimer(restRemaining)}
            </span>
          </div>
          <button
            type="button"
            aria-label={restActive ? 'Pausar descanso' : 'Iniciar descanso'}
            onClick={() => {
              if (restRemaining === 0) setRestRemaining(60);
              setRestActive((prev) => !prev);
            }}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] flex items-center justify-center hover:bg-[#1B1F26] dark:hover:bg-white cursor-pointer"
          >
            {restActive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            type="button"
            aria-label="Zerar descanso"
            onClick={() => {
              setRestActive(false);
              setRestRemaining(0);
            }}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Exercise List with Individual Start / Pause / Green Complete Controls */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 animate-pulse h-36"
            />
          ))}
        </div>
      ) : exercises.length === 0 ? (
        <div className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200 dark:border-zinc-800 p-8 text-center">
          <Dumbbell className="w-7 h-7 text-zinc-400 dark:text-zinc-500 mx-auto mb-3" />
          <h3 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100">
            Nenhum exercício nesta ficha ainda
          </h3>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 mb-5">
            Adicione exercícios com instruções, repetições e carga ideal na área do Personal.
          </p>
          <button
            type="button"
            onClick={() => onEditInPersonal(workout.id)}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#D94618] text-white text-sm font-medium cursor-pointer"
          >
            Adicionar exercícios
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {exercises.map((exercise, index) => {
            const st = runState[exercise.id];
            const status: ExerciseRunStatus = st?.status || 'idle';
            const doneCount = st ? st.completedSets.filter(Boolean).length : 0;
            const isCompleted = status === 'completed';
            const isActive = status === 'active';
            const isPaused = status === 'paused';
            const isIdle = status === 'idle';

            return (
              <article
                key={exercise.id}
                className={`rounded-3xl border transition-all p-5 sm:p-6 ${
                  isCompleted
                    ? 'border-emerald-500/80 dark:border-emerald-500/70 bg-emerald-50/90 dark:bg-emerald-950/35'
                    : isActive
                      ? 'bg-white dark:bg-[#14171E] border-[#D94618]/70 ring-2 ring-[#D94618]/15'
                      : isPaused
                        ? 'bg-amber-50/55 dark:bg-amber-950/20 border-amber-400/75 dark:border-amber-600/70'
                        : 'bg-white dark:bg-[#14171E] border-zinc-200/90 dark:border-zinc-800'
                }`}
              >
                {/* Header + Visual Thumbnail + Status Text + Como fazer */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <ExerciseMediaViewer
                      variant="thumbnail"
                      exerciseName={exercise.name}
                      muscleGroup={exercise.muscleGroup}
                      onThumbnailClick={() => setGuideExercise(exercise)}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <span
                          className={`font-mono font-semibold ${
                            isCompleted
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-[#D94618]'
                          }`}
                        >
                          {String(index + 1).padStart(2, '0')}.
                        </span>
                        <span className="text-zinc-500 dark:text-zinc-400">
                          {exercise.muscleGroup}
                        </span>
                        <span aria-hidden="true" className="text-zinc-400">
                          ·
                        </span>
                        <span
                          className={`font-semibold inline-flex items-center gap-1 ${
                            isCompleted
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : isActive
                                ? 'text-[#D94618]'
                                : isPaused
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {isCompleted ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Concluído
                            </>
                          ) : isActive ? (
                            'Em execução'
                          ) : isPaused ? (
                            <>
                              <Pause className="w-3 h-3" />
                              Pausado ({doneCount}/{exercise.sets} séries)
                            </>
                          ) : (
                            'Aguardando início'
                          )}
                        </span>
                      </div>

                      <h2
                        className={`font-display text-lg sm:text-xl font-semibold mt-1 leading-snug ${
                          isCompleted
                            ? 'text-emerald-950 dark:text-emerald-100'
                            : 'text-[#111317] dark:text-zinc-100'
                        }`}
                      >
                        {exercise.name}
                      </h2>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setGuideExercise(exercise)}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isCompleted
                        ? 'bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-900 dark:text-emerald-200'
                        : 'bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[#111317] dark:text-zinc-100'
                    }`}
                  >
                    <BookOpen className="w-4 h-4 text-[#D94618]" />
                    Como fazer
                  </button>
                </div>

                {/* Prescription Metrics Row */}
                <div
                  className={`grid grid-cols-3 gap-3 py-3 border-y mb-4 ${
                    isCompleted
                      ? 'border-emerald-300/60 dark:border-emerald-800/70'
                      : 'border-zinc-100 dark:border-zinc-800'
                  }`}
                >
                  <div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Séries</p>
                    <p className="font-mono text-base font-semibold text-[#111317] dark:text-zinc-100 tabular-nums">
                      {exercise.sets}x
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Repetições</p>
                    <p className="font-mono text-base font-semibold text-[#111317] dark:text-zinc-100 tabular-nums">
                      {exercise.reps}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Peso ideal</p>
                    <p className="font-mono text-base font-semibold text-[#D94618] tabular-nums">
                      {exercise.idealWeightKg > 0 ? `${exercise.idealWeightKg} kg` : 'Corporal'}
                    </p>
                  </div>
                </div>

                {/* How-to preview */}
                <p
                  className={`text-xs sm:text-sm leading-relaxed mb-4 ${
                    isCompleted
                      ? 'text-emerald-900/80 dark:text-emerald-200/80'
                      : 'text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {exercise.howTo}
                </p>

                {/* Set Checkboxes & Load Adjuster (Interactive when active, clear preview otherwise) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {st?.completedSets.map((checked, setIdx) => (
                      <button
                        key={setIdx}
                        type="button"
                        disabled={!isActive}
                        onClick={() => toggleSet(exercise, setIdx)}
                        className={`min-w-[46px] min-h-[46px] px-3 rounded-xl font-mono text-xs font-semibold flex items-center justify-center gap-1 transition-all ${
                          checked
                            ? 'bg-emerald-600 text-white'
                            : isActive
                              ? 'bg-zinc-100 dark:bg-[#1B1F29] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer'
                              : 'bg-zinc-100/70 dark:bg-[#1B1F29]/50 text-zinc-400 dark:text-zinc-500 cursor-not-allowed'
                        }`}
                      >
                        {checked ? <Check className="w-3.5 h-3.5" /> : null}
                        <span>S{setIdx + 1}</span>
                      </button>
                    ))}
                  </div>

                  {/* Quick weight adjustment */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 mr-1">Carga usada:</span>
                    <button
                      type="button"
                      disabled={isIdle}
                      aria-label="Diminuir carga em 2 kg"
                      onClick={() => adjustWeight(exercise.id, -2)}
                      className="min-w-[40px] min-h-[40px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-sm font-semibold text-[#111317] dark:text-zinc-100 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      −
                    </button>
                    <span className="font-mono text-sm font-semibold text-[#111317] dark:text-zinc-100 tabular-nums min-w-[60px] text-center">
                      {st ? `${st.actualWeightKg} kg` : `${exercise.idealWeightKg} kg`}
                    </span>
                    <button
                      type="button"
                      disabled={isIdle}
                      aria-label="Aumentar carga em 2 kg"
                      onClick={() => adjustWeight(exercise.id, 2)}
                      className="min-w-[40px] min-h-[40px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-sm font-semibold text-[#111317] dark:text-zinc-100 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Individual Exercise Lifecycle Action Bar */}
                <div
                  className={`mt-4 pt-4 border-t flex flex-wrap items-center justify-between gap-2.5 ${
                    isCompleted
                      ? 'border-emerald-300/60 dark:border-emerald-800/70'
                      : 'border-zinc-100 dark:border-zinc-800'
                  }`}
                >
                  {isIdle && (
                    <button
                      type="button"
                      onClick={() => handleStartOrResumeExercise(exercise.id)}
                      className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] active:scale-[0.99] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Iniciar exercício
                    </button>
                  )}

                  {isActive && (
                    <div className="w-full flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleCompleteExercise(exercise)}
                        className="flex-1 min-h-[46px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Concluir exercício
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePauseExercise(exercise.id)}
                        className="min-h-[46px] px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/35 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Pause className="w-4 h-4" />
                        Pausar exercício
                      </button>
                    </div>
                  )}

                  {isPaused && (
                    <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <p className="text-xs text-amber-800 dark:text-amber-300">
                        Exercício pausado até você retomá-lo e concluir.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleStartOrResumeExercise(exercise.id)}
                        className="min-h-[46px] px-5 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-[0.99] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        Retomar exercício
                      </button>
                    </div>
                  )}

                  {isCompleted && (
                    <div className="w-full flex items-center justify-between gap-3">
                      <span className="text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        Exercício finalizado!
                      </span>
                      <button
                        type="button"
                        onClick={() => handleReopenExercise(exercise.id)}
                        className="min-h-[38px] px-3 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-900 dark:text-emerald-200 text-xs font-medium cursor-pointer whitespace-nowrap"
                      >
                        Reabrir
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Sticky Bottom Finish CTA — Locked until ALL exercises are green/completed */}
      {exercises.length > 0 && (
        <div className="fixed bottom-[64px] lg:bottom-0 left-0 right-0 z-30 p-3.5 lg:p-5 bg-gradient-to-t from-[#F6F7F8] via-[#F6F7F8]/95 dark:from-[#0B0D11] dark:via-[#0B0D11]/95 to-transparent pointer-events-none">
          <div className="max-w-4xl mx-auto pointer-events-auto">
            <button
              type="button"
              disabled={!statsSummary.allExercisesCompleted}
              onClick={handleOpenFinishModal}
              className={`w-full min-h-[52px] px-4 py-3 rounded-2xl text-sm font-medium flex items-center justify-center gap-2 shadow-lg transition-all ${
                statsSummary.allExercisesCompleted
                  ? 'bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white shadow-emerald-900/25 cursor-pointer'
                  : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 cursor-not-allowed shadow-none'
              }`}
            >
              {statsSummary.allExercisesCompleted ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-white" />
                  <span>Todos os exercícios concluídos! Fechar treino</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    Conclua todos os exercícios para fechar ({statsSummary.completedExercises}/
                    {exercises.length})
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Exercise Guide Bottom Sheet / Desktop Modal */}
      {guideExercise && (
        <div
          className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setGuideExercise(null)}
        >
          <div
            className="w-full sm:max-w-lg bg-white dark:bg-[#14171E] border border-transparent dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[85vh] overflow-y-auto pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <p className="text-xs font-medium text-[#D94618]">
                  Guia de execução · {guideExercise.muscleGroup}
                </p>
                <h3 className="font-display text-lg font-semibold text-[#111317] dark:text-zinc-100 mt-0.5">
                  {guideExercise.name}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Fechar guia"
                onClick={() => setGuideExercise(null)}
                className="min-w-[42px] min-h-[42px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 flex items-center justify-center text-zinc-700 dark:text-zinc-300 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ExerciseMediaViewer
              variant="player"
              exerciseName={guideExercise.name}
              muscleGroup={guideExercise.muscleGroup}
              className="mb-4"
            />

            <div className="grid grid-cols-3 gap-2.5 p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 mb-4">
              <div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Prescrição</p>
                <p className="font-mono text-sm font-semibold text-[#111317] dark:text-zinc-100 tabular-nums mt-0.5">
                  {guideExercise.sets} × {guideExercise.reps}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Peso ideal</p>
                <p className="font-mono text-sm font-semibold text-[#D94618] tabular-nums mt-0.5">
                  {guideExercise.idealWeightKg > 0 ? `${guideExercise.idealWeightKg} kg` : 'Corporal'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Descanso</p>
                <p className="font-mono text-sm font-semibold text-[#111317] dark:text-zinc-100 tabular-nums mt-0.5">
                  {guideExercise.restSeconds} seg
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111317] dark:text-zinc-100 mb-1.5">
                  <Info className="w-4 h-4 text-[#D94618]" />
                  <span>Como fazer passo a passo</span>
                </div>
                <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {guideExercise.howTo}
                </p>
              </div>

              {guideExercise.postureTip && (
                <div className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/70">
                  <div className="flex items-center gap-2 text-xs font-semibold text-teal-900 dark:text-teal-200 mb-1">
                    <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                    <span>Dica de postura e segurança</span>
                  </div>
                  <p className="text-xs text-teal-900/90 dark:text-teal-200/90 leading-relaxed">
                    {guideExercise.postureTip}
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setGuideExercise(null)}
              className="w-full min-h-[48px] mt-5 rounded-xl bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] text-sm font-medium hover:bg-[#1B1F26] dark:hover:bg-white cursor-pointer"
            >
              Entendido, voltar ao exercício
            </button>
          </div>
        </div>
      )}

      {/* Finish & Log Workout Bottom Sheet / Desktop Modal */}
      {showFinishModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowFinishModal(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white dark:bg-[#14171E] border border-transparent dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-semibold text-[#111317] dark:text-zinc-100">
                Fechar treino concluído
              </h3>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setShowFinishModal(false)}
                className="min-w-[42px] min-h-[42px] rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="log-date"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                  >
                    Data do treino
                  </label>
                  <input
                    id="log-date"
                    type="date"
                    value={dateKey}
                    onChange={(e) => setDateKey(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="log-duration"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                  >
                    Duração (min)
                  </label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="log-duration"
                      type="number"
                      min={5}
                      max={300}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value) || 45)}
                      className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm font-mono tabular-nums text-[#111317] dark:text-zinc-100"
                    />
                  </div>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Como foi a intensidade?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(FEELING_LABELS) as FeelingType[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFeeling(key)}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                        feeling === key
                          ? 'bg-[#111317] dark:bg-[#D94618] text-white border-[#111317] dark:border-[#D94618]'
                          : 'bg-zinc-50 dark:bg-[#1B1F29] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {FEELING_LABELS[key]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300 flex items-center justify-between">
                <span>Volume total calculado</span>
                <span className="font-mono font-semibold text-[#111317] dark:text-zinc-100 tabular-nums">
                  {statsSummary.totalVolumeKg.toLocaleString('pt-BR')} kg
                </span>
              </div>

              {/* Same-Day Foguinho Scoring Status */}
              <div
                className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
                  willCountForFoguinho
                    ? 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-300/70 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200'
                    : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300/70 dark:border-amber-700/60 text-amber-900 dark:text-amber-200'
                }`}
              >
                {willCountForFoguinho ? (
                  <Flame className="w-4 h-4 text-[#D94618] fill-[#F59E0B] shrink-0 mt-0.5" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                )}
                <span className="leading-relaxed">
                  {willCountForFoguinho
                    ? 'Aberto e fechado no mesmo dia — este treino soma +1 ponto no foguinho!'
                    : `Iniciado em ${formatShortDateBr(sessionStartedDateKey)} e fechado fora do mesmo dia — será salvo no histórico, mas sem ponto no foguinho.`}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleFinishSubmit}
              className="w-full min-h-[48px] mt-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving
                ? 'Salvando no histórico...'
                : willCountForFoguinho
                  ? 'Confirmar e pontuar no foguinho'
                  : 'Confirmar e salvar no histórico'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
