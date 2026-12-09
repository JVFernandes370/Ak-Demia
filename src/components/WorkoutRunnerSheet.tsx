import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Dumbbell,
  Info,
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
  type FeelingType,
  type WorkoutExercise,
  type WorkoutPlan,
} from '../types/gym';
import { fetchWorkoutExercises, getTodayDateKey, logCompletedWorkout } from '../lib/gymService';
import { getCoverImage } from '../data/starterProgram';
import { ResilientImage } from './ResilientImage';

interface WorkoutRunnerSheetProps {
  uid: string;
  workout: WorkoutPlan;
  onClose: () => void;
  onWorkoutLogged: () => void;
  onEditInPersonal: (workoutId: string) => void;
}

interface ExerciseRunState {
  completedSets: boolean[];
  actualWeightKg: number;
  actualReps: number;
}

function parseFirstRepNumber(repsText: string): number {
  const match = repsText.match(/\d+/);
  return match ? Math.max(1, Number(match[0])) : 10;
}

export function WorkoutRunnerSheet({
  uid,
  workout,
  onClose,
  onWorkoutLogged,
  onEditInPersonal,
}: WorkoutRunnerSheetProps) {
  const [exercises, setExercises] = useState<WorkoutExercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [runState, setRunState] = useState<Record<string, ExerciseRunState>>({});
  const [guideExercise, setGuideExercise] = useState<WorkoutExercise | null>(null);

  // Rest timer state
  const [restRemaining, setRestRemaining] = useState<number>(0);
  const [restActive, setRestActive] = useState(false);

  // Finish modal state
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [dateKey, setDateKey] = useState(getTodayDateKey());
  const [durationMinutes, setDurationMinutes] = useState(workout.estimatedMinutes);
  const [feeling, setFeeling] = useState<FeelingType>('otimo');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    fetchWorkoutExercises(uid, workout.id)
      .then((list) => {
        if (!mounted) return;
        setExercises(list);
        const initial: Record<string, ExerciseRunState> = {};
        list.forEach((ex) => {
          initial[ex.id] = {
            completedSets: Array.from({ length: ex.sets }, () => false),
            actualWeightKg: ex.idealWeightKg,
            actualReps: parseFirstRepNumber(ex.reps),
          };
        });
        setRunState(initial);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [uid, workout.id]);

  useEffect(() => {
    if (!restActive || restRemaining <= 0) {
      if (restRemaining <= 0 && restActive) {
        setRestActive(false);
      }
      return;
    }
    const timer = window.setInterval(() => {
      setRestRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [restActive, restRemaining]);

  const toggleSet = (exercise: WorkoutExercise, setIndex: number) => {
    setRunState((prev) => {
      const current = prev[exercise.id];
      if (!current) return prev;
      const nextSets = [...current.completedSets];
      const willBeChecked = !nextSets[setIndex];
      nextSets[setIndex] = willBeChecked;

      if (willBeChecked) {
        setRestRemaining(exercise.restSeconds);
        setRestActive(true);
      }

      return {
        ...prev,
        [exercise.id]: {
          ...current,
          completedSets: nextSets,
        },
      };
    });
  };

  const adjustWeight = (exerciseId: string, delta: number) => {
    setRunState((prev) => {
      const current = prev[exerciseId];
      if (!current) return prev;
      const next = Math.max(0, Math.min(500, Number((current.actualWeightKg + delta).toFixed(1))));
      return {
        ...prev,
        [exerciseId]: { ...current, actualWeightKg: next },
      };
    });
  };

  const statsSummary = useMemo(() => {
    let totalSets = 0;
    let doneSets = 0;
    let completedExercises = 0;
    let totalVolumeKg = 0;
    const summaryLines: string[] = [];

    exercises.forEach((ex) => {
      const st = runState[ex.id];
      totalSets += ex.sets;
      if (!st) return;
      const exDone = st.completedSets.filter(Boolean).length;
      doneSets += exDone;
      if (exDone > 0) {
        completedExercises += 1;
        const effectiveWeight = st.actualWeightKg > 0 ? st.actualWeightKg : 0;
        totalVolumeKg += exDone * st.actualReps * effectiveWeight;
        summaryLines.push(
          `${ex.name}: ${exDone}x${ex.reps}${effectiveWeight > 0 ? ` (${effectiveWeight} kg)` : ' (peso corporal)'}`,
        );
      }
    });

    return {
      totalSets,
      doneSets,
      completedExercises,
      totalVolumeKg: Math.round(totalVolumeKg),
      summaryText:
        summaryLines.length > 0
          ? summaryLines.join(' · ')
          : exercises.map((e) => `${e.name} (${e.sets}x${e.reps})`).join(' · '),
    };
  }, [exercises, runState]);

  const handleFinishSubmit = async () => {
    setSaving(true);
    try {
      const completedExCount = Math.max(1, statsSummary.completedExercises || exercises.length);
      const completedSetCount = Math.max(1, statsSummary.doneSets || statsSummary.totalSets || 1);
      await logCompletedWorkout(uid, {
        workoutId: workout.id,
        workoutTitle: workout.title,
        workoutCode: workout.code,
        dateKey,
        durationMinutes,
        totalVolumeKg: statsSummary.totalVolumeKg,
        completedExercises: completedExCount,
        totalSets: completedSetCount,
        exerciseSummary: statsSummary.summaryText,
        feeling,
      });
      setShowFinishModal(false);
      onWorkoutLogged();
    } finally {
      setSaving(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-24 lg:pb-28">
      {/* Top Bar Back Control */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] px-3 -ml-2 rounded-xl text-sm font-medium text-zinc-700 hover:bg-zinc-200/70 inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar aos treinos
        </button>
        <button
          type="button"
          onClick={() => onEditInPersonal(workout.id)}
          className="min-h-[44px] px-3.5 rounded-xl text-xs font-medium text-zinc-600 hover:text-[#111317] hover:bg-zinc-200/60 transition-colors cursor-pointer whitespace-nowrap"
        >
          Ajustar no Personal
        </button>
      </div>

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
            {workout.notes ? ` — ${workout.notes}` : ''}
          </p>
        </div>
      </div>

      {/* Live Progress & Rest Timer Bar */}
      <div className="bg-white rounded-2xl border border-zinc-200/90 p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] text-zinc-500">Séries concluídas</p>
            <p className="font-mono text-base font-bold text-[#111317] tabular-nums">
              {statsSummary.doneSets}/{statsSummary.totalSets}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-zinc-500">Volume atual</p>
            <p className="font-mono text-base font-bold text-[#111317] tabular-nums">
              {statsSummary.totalVolumeKg.toLocaleString('pt-BR')} kg
            </p>
          </div>
        </div>

        <div className="pt-2.5 border-t border-zinc-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-100 text-[#111317] flex-1">
            <Timer className="w-4 h-4 text-[#D94618]" />
            <span className="text-xs text-zinc-600">Descanso:</span>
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
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#111317] text-white flex items-center justify-center hover:bg-[#1B1F26] cursor-pointer"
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
            className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-100 text-zinc-700 flex items-center justify-center hover:bg-zinc-200 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Exercise List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl border border-zinc-200 p-5 animate-pulse h-36" />
          ))}
        </div>
      ) : exercises.length === 0 ? (
        <div className="bg-white rounded-3xl border border-zinc-200 p-8 text-center">
          <Dumbbell className="w-7 h-7 text-zinc-400 mx-auto mb-3" />
          <h3 className="font-display text-base font-semibold text-[#111317]">
            Nenhum exercício nesta ficha ainda
          </h3>
          <p className="text-sm text-zinc-500 mt-1 mb-5">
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
            const doneCount = st ? st.completedSets.filter(Boolean).length : 0;
            const allDone = doneCount === exercise.sets && exercise.sets > 0;

            return (
              <article
                key={exercise.id}
                className={`bg-white rounded-3xl border transition-colors p-5 sm:p-6 ${
                  allDone ? 'border-[#0D9488]/45 bg-teal-50/20' : 'border-zinc-200/90'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-zinc-500">
                      <span className="font-mono font-semibold text-[#D94618]">
                        {String(index + 1).padStart(2, '0')}.
                      </span>
                      <span>{exercise.muscleGroup}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Descanso {exercise.restSeconds}s</span>
                    </div>
                    <h2 className="font-display text-lg sm:text-xl font-semibold text-[#111317] mt-1">
                      {exercise.name}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => setGuideExercise(exercise)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-[#111317] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-4 h-4 text-[#D94618]" />
                    Como fazer
                  </button>
                </div>

                {/* Prescription Metrics Row (Zero-pill clean typography) */}
                <div className="grid grid-cols-3 gap-3 py-3.5 border-y border-zinc-100 mb-4">
                  <div>
                    <p className="text-[11px] text-zinc-500">Séries</p>
                    <p className="font-mono text-base font-semibold text-[#111317] tabular-nums">
                      {exercise.sets}x
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500">Repetições</p>
                    <p className="font-mono text-base font-semibold text-[#111317] tabular-nums">
                      {exercise.reps}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500">Peso ideal</p>
                    <p className="font-mono text-base font-semibold text-[#D94618] tabular-nums">
                      {exercise.idealWeightKg > 0 ? `${exercise.idealWeightKg} kg` : 'Corporal'}
                    </p>
                  </div>
                </div>

                {/* Concise How-to preview right on the card */}
                <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed mb-4">
                  {exercise.howTo}
                </p>

                {/* Interactive Set Checkboxes & Load Adjuster */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {st?.completedSets.map((checked, setIdx) => (
                      <button
                        key={setIdx}
                        type="button"
                        onClick={() => toggleSet(exercise, setIdx)}
                        className={`min-w-[46px] min-h-[46px] px-3 rounded-xl font-mono text-xs font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                          checked
                            ? 'bg-[#0D9488] text-white'
                            : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                      >
                        {checked ? <Check className="w-3.5 h-3.5" /> : null}
                        <span>S{setIdx + 1}</span>
                      </button>
                    ))}
                  </div>

                  {/* Quick weight adjustment for today's execution */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-zinc-500 mr-1">Carga usada:</span>
                    <button
                      type="button"
                      aria-label="Diminuir carga em 2 kg"
                      onClick={() => adjustWeight(exercise.id, -2)}
                      className="min-w-[40px] min-h-[40px] rounded-xl bg-zinc-100 hover:bg-zinc-200 text-sm font-semibold text-[#111317] cursor-pointer"
                    >
                      −
                    </button>
                    <span className="font-mono text-sm font-semibold text-[#111317] tabular-nums min-w-[60px] text-center">
                      {st ? `${st.actualWeightKg} kg` : `${exercise.idealWeightKg} kg`}
                    </span>
                    <button
                      type="button"
                      aria-label="Aumentar carga em 2 kg"
                      onClick={() => adjustWeight(exercise.id, 2)}
                      className="min-w-[40px] min-h-[40px] rounded-xl bg-zinc-100 hover:bg-zinc-200 text-sm font-semibold text-[#111317] cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Sticky Bottom Finish CTA (Mobile bottom above tab bar, desktop centered bar) */}
      {exercises.length > 0 && (
        <div className="fixed bottom-[64px] lg:bottom-0 left-0 right-0 z-30 p-3.5 lg:p-5 bg-gradient-to-t from-[#F6F7F8] via-[#F6F7F8]/95 to-transparent pointer-events-none">
          <div className="max-w-4xl mx-auto pointer-events-auto">
            <button
              type="button"
              onClick={() => setShowFinishModal(true)}
              className="w-full min-h-[50px] px-4 py-3 rounded-2xl bg-[#111317] hover:bg-[#1B1F26] active:scale-[0.99] text-white text-sm font-medium flex items-center justify-center gap-2 shadow-lg shadow-black/15 transition-all cursor-pointer"
            >
              <CheckCircle2 className="w-5 h-5 text-[#0D9488]" />
              Finalizar e registrar treino
            </button>
          </div>
        </div>
      )}

      {/* Exercise Guide Bottom Sheet / Desktop Modal */}
      {guideExercise && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setGuideExercise(null)}
        >
          <div
            className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[85vh] overflow-y-auto pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-zinc-300 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <p className="text-xs font-medium text-[#D94618]">
                  Guia de execução · {guideExercise.muscleGroup}
                </p>
                <h3 className="font-display text-lg font-semibold text-[#111317] mt-0.5">
                  {guideExercise.name}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Fechar guia"
                onClick={() => setGuideExercise(null)}
                className="min-w-[42px] min-h-[42px] rounded-xl bg-zinc-100 hover:bg-zinc-200 flex items-center justify-center text-zinc-700 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 p-3.5 rounded-2xl bg-zinc-50 border border-zinc-200/80 mb-4">
              <div>
                <p className="text-[11px] text-zinc-500">Prescrição</p>
                <p className="font-mono text-sm font-semibold text-[#111317] tabular-nums mt-0.5">
                  {guideExercise.sets} × {guideExercise.reps}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">Peso ideal</p>
                <p className="font-mono text-sm font-semibold text-[#D94618] tabular-nums mt-0.5">
                  {guideExercise.idealWeightKg > 0 ? `${guideExercise.idealWeightKg} kg` : 'Corporal'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">Descanso</p>
                <p className="font-mono text-sm font-semibold text-[#111317] tabular-nums mt-0.5">
                  {guideExercise.restSeconds} seg
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111317] mb-1.5">
                  <Info className="w-4 h-4 text-[#D94618]" />
                  <span>Como fazer passo a passo</span>
                </div>
                <p className="text-sm text-zinc-700 leading-relaxed">{guideExercise.howTo}</p>
              </div>

              {guideExercise.postureTip && (
                <div className="p-3.5 rounded-2xl bg-teal-50/70 border border-teal-200/80">
                  <div className="flex items-center gap-2 text-xs font-semibold text-teal-900 mb-1">
                    <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                    <span>Dica de postura e segurança</span>
                  </div>
                  <p className="text-xs text-teal-900/90 leading-relaxed">
                    {guideExercise.postureTip}
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setGuideExercise(null)}
              className="w-full min-h-[48px] mt-5 rounded-xl bg-[#111317] text-white text-sm font-medium hover:bg-[#1B1F26] cursor-pointer"
            >
              Entendido, voltar ao exercício
            </button>
          </div>
        </div>
      )}

      {/* Finish & Log Workout Bottom Sheet / Desktop Modal */}
      {showFinishModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowFinishModal(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-zinc-300 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-semibold text-[#111317]">
                Registrar treino concluído
              </h3>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setShowFinishModal(false)}
                className="min-w-[42px] min-h-[42px] rounded-xl bg-zinc-100 flex items-center justify-center text-zinc-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="log-date" className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Data do treino
                  </label>
                  <input
                    id="log-date"
                    type="date"
                    value={dateKey}
                    onChange={(e) => setDateKey(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm text-[#111317]"
                  />
                </div>
                <div>
                  <label htmlFor="log-duration" className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Duração (min)
                  </label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="log-duration"
                      type="number"
                      min={5}
                      max={300}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value) || 45)}
                      className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-zinc-200 text-sm font-mono tabular-nums text-[#111317]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-zinc-700 mb-2">Como foi a intensidade?</p>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(FEELING_LABELS) as FeelingType[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFeeling(key)}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                        feeling === key
                          ? 'bg-[#111317] text-white border-[#111317]'
                          : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                      }`}
                    >
                      {FEELING_LABELS[key]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-zinc-50 border border-zinc-200/80 text-xs text-zinc-600 flex items-center justify-between">
                <span>Volume total calculado</span>
                <span className="font-mono font-semibold text-[#111317] tabular-nums">
                  {statsSummary.totalVolumeKg.toLocaleString('pt-BR')} kg
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleFinishSubmit}
              className="w-full min-h-[48px] mt-6 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Salvando no histórico...' : 'Confirmar e contabilizar dia treinado'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
