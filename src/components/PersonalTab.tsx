import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  Edit3,
  HeartPulse,
  Info,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { NutritionSection } from './NutritionSection';
import { ExerciseLibraryExplorer } from './ExerciseLibraryExplorer';
import { ExerciseMediaViewer } from './ExerciseMediaViewer';
import { AiRobotGenerationStage } from './AiRobotGenerationStage';
import {
  DIFFICULTY_LABELS,
  type BodyMetric,
  type DifficultyLevel,
  type GeneratedExerciseDraft,
  type GeneratedProgramResult,
  type UserProfile,
  type WorkoutCoverKey,
  type WorkoutExercise,
  type WorkoutLog,
  type WorkoutPlan,
} from '../types/gym';
import type { ExerciseTemplate } from '../data/starterProgram';
import { EXPANDED_EXERCISE_LIBRARY } from '../data/exerciseLibrary';
import {
  buildEvolutionAiContext,
  formatEvolutionSyncLabel,
  parseWorkoutNotesGuides,
} from '../lib/evolutionContext';
import {
  createWorkoutPlan,
  deleteWorkoutExercise,
  deleteWorkoutPlan,
  fetchWorkoutExercises,
  saveGeneratedWorkoutProgram,
  saveWorkoutExercise,
  updateWorkoutPlan,
} from '../lib/gymService';

interface PersonalTabProps {
  uid: string;
  profile: UserProfile;
  latestMetric: BodyMetric | null;
  metrics: BodyMetric[];
  logs: WorkoutLog[];
  workouts: WorkoutPlan[];
  initialWorkoutId?: string | null;
  seeding: boolean;
  onSeedStarter: () => Promise<void>;
  onClearInitialWorkout: () => void;
  onProgramApplied: (msg: string) => void;
  onGoToWorkouts: () => void;
}

const COVER_OPTIONS: { key: WorkoutCoverKey; label: string }[] = [
  { key: 'upper', label: 'Superiores / Supino' },
  { key: 'lower', label: 'Pernas / Rack' },
  { key: 'back', label: 'Costas / Halteres' },
  { key: 'hero', label: 'Estúdio Geral' },
];

const AI_GOALS = [
  { id: 'hipertrofia', label: 'Hipertrofia' },
  { id: 'emagrecimento', label: 'Emagrecimento' },
  { id: 'forca', label: 'Ganho de força' },
  { id: 'definicao', label: 'Definição' },
  { id: 'resistencia', label: 'Resistência' },
  { id: 'condicionamento', label: 'Condicionamento' },
] as const;

const AI_LEVELS: { id: DifficultyLevel; label: string }[] = [
  { id: 'iniciante', label: 'Iniciante' },
  { id: 'intermediario', label: 'Intermediário' },
  { id: 'avancado', label: 'Avançado' },
];

const AI_DAYS = [2, 3, 4, 5, 6] as const;
const AI_DURATIONS = [30, 45, 60, 75] as const;

const AI_ENVIRONMENTS = [
  { id: 'academia_completa', label: 'Academia completa' },
  { id: 'academia_basica', label: 'Condomínio / Básica' },
  { id: 'halteres_casa', label: 'Halteres em casa' },
  { id: 'peso_corporal', label: 'Peso corporal' },
] as const;

const AI_FOCUS_AREAS = [
  { id: 'corpo_inteiro', label: 'Corpo inteiro' },
  { id: 'peito_bracos', label: 'Peito e braços' },
  { id: 'costas_postura', label: 'Costas e postura' },
  { id: 'pernas_gluteos', label: 'Pernas e glúteos' },
  { id: 'core_abdomen', label: 'Core / Abdômen' },
] as const;

export function PersonalTab({
  uid,
  profile,
  latestMetric,
  metrics,
  logs,
  workouts,
  initialWorkoutId,
  seeding,
  onSeedStarter,
  onClearInitialWorkout,
  onProgramApplied,
  onGoToWorkouts,
}: PersonalTabProps) {
  const [activeSection, setActiveSection] = useState<'treinos' | 'biblioteca' | 'nutricao'>(
    'treinos',
  );
  const [justAppliedWorkout, setJustAppliedWorkout] = useState<boolean>(false);
  const [showAiWorkoutBuilder, setShowAiWorkoutBuilder] = useState<boolean>(workouts.length === 0);

  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string | null>(initialWorkoutId || null);
  const [exercises, setExercises] = useState<WorkoutExercise[]>([]);
  const [loadingExercises, setLoadingExercises] = useState(false);
  const [previewExercise, setPreviewExercise] = useState<WorkoutExercise | null>(null);
  const [previewDraftExercise, setPreviewDraftExercise] = useState<GeneratedExerciseDraft | null>(
    null,
  );

  // AI Questionnaire state (buttons & selectors only, plus conditional comorbidities textarea)
  const [aiGoal, setAiGoal] = useState<string>(profile.goal || 'hipertrofia');
  const [aiLevel, setAiLevel] = useState<DifficultyLevel>('intermediario');
  const [aiDays, setAiDays] = useState<number>(Math.min(6, Math.max(2, profile.weeklyGoalDays || 4)));
  const [aiDuration, setAiDuration] = useState<number>(45);
  const [aiEnvironment, setAiEnvironment] = useState<string>('academia_completa');
  const [aiFocusAreas, setAiFocusAreas] = useState<string[]>(['corpo_inteiro']);
  const [hasComorbidities, setHasComorbidities] = useState<boolean>(false);
  const [comorbiditiesText, setComorbiditiesText] = useState<string>('');
  const [generatingAi, setGeneratingAi] = useState<boolean>(false);
  const [aiStage, setAiStage] = useState<'idle' | 'loading' | 'error' | 'success' | 'preview'>(
    'idle',
  );
  const [aiError, setAiError] = useState<string | null>(null);
  const [generatedPlan, setGeneratedPlan] = useState<GeneratedProgramResult | null>(null);
  const [applyingPlan, setApplyingPlan] = useState<boolean>(false);

  const evolutionContext = useMemo(
    () => buildEvolutionAiContext(metrics, logs, profile),
    [metrics, logs, profile],
  );
  const evolutionSyncLabel = useMemo(
    () => formatEvolutionSyncLabel(evolutionContext),
    [evolutionContext],
  );

  // Manual workout modal state
  const [showWorkoutForm, setShowWorkoutForm] = useState(false);
  const [editingWorkout, setEditingWorkout] = useState<WorkoutPlan | null>(null);
  const [wCode, setWCode] = useState('A');
  const [wTitle, setWTitle] = useState('');
  const [wFocus, setWFocus] = useState('');
  const [wSchedule, setWSchedule] = useState('');
  const [wNotes, setWNotes] = useState('');
  const [wCover, setWCover] = useState<WorkoutCoverKey>('upper');
  const [wMinutes, setWMinutes] = useState(50);
  const [wDifficulty, setWDifficulty] = useState<DifficultyLevel>('intermediario');
  const [savingWorkout, setSavingWorkout] = useState(false);

  // Manual exercise modal state
  const [showExerciseForm, setShowExerciseForm] = useState(false);
  const [showLibraryPicker, setShowLibraryPicker] = useState(false);
  const [editingExercise, setEditingExercise] = useState<WorkoutExercise | null>(null);
  const [exName, setExName] = useState('');
  const [exMuscle, setExMuscle] = useState('');
  const [exSets, setExSets] = useState(4);
  const [exReps, setExReps] = useState('10-12');
  const [exWeight, setExWeight] = useState(20);
  const [exRest, setExRest] = useState(75);
  const [exHowTo, setExHowTo] = useState('');
  const [exPosture, setExPosture] = useState('');
  const [savingExercise, setSavingExercise] = useState(false);

  const selectedWorkout = workouts.find((w) => w.id === selectedWorkoutId) || null;

  useEffect(() => {
    if (initialWorkoutId) {
      setActiveSection('treinos');
      setSelectedWorkoutId(initialWorkoutId);
      onClearInitialWorkout();
    }
  }, [initialWorkoutId, onClearInitialWorkout]);

  useEffect(() => {
    if (workouts.length === 0) {
      setShowAiWorkoutBuilder(true);
    }
  }, [workouts.length]);

  const loadExercisesFor = async (workoutId: string) => {
    setLoadingExercises(true);
    try {
      const list = await fetchWorkoutExercises(uid, workoutId);
      setExercises(list);
    } finally {
      setLoadingExercises(false);
    }
  };

  useEffect(() => {
    if (selectedWorkoutId) {
      loadExercisesFor(selectedWorkoutId);
    } else {
      setExercises([]);
    }
  }, [uid, selectedWorkoutId]);

  const toggleFocusArea = (areaId: string) => {
    setAiFocusAreas((prev) => {
      if (areaId === 'corpo_inteiro') {
        return ['corpo_inteiro'];
      }
      const withoutWhole = prev.filter((id) => id !== 'corpo_inteiro');
      if (withoutWhole.includes(areaId)) {
        const next = withoutWhole.filter((id) => id !== areaId);
        return next.length > 0 ? next : ['corpo_inteiro'];
      }
      return [...withoutWhole, areaId];
    });
  };

  const handleGenerateWithAi = async () => {
    setAiError(null);
    if (hasComorbidities && comorbiditiesText.trim().length < 3) {
      setAiError('Descreva brevemente suas dores, lesões ou comorbidades para a IA adaptar seu treino com segurança.');
      return;
    }

    // Close the form and reveal the animated robot thinking & writing stage
    setGeneratedPlan(null);
    setAiStage('loading');
    setGeneratingAi(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        setAiError('Sessão expirada. Faça login novamente para gerar seu treino.');
        setAiStage('error');
        return;
      }

      const response = await fetch('/api/ai/generate-workout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          goal: aiGoal,
          level: aiLevel,
          daysPerWeek: aiDays,
          durationMinutes: aiDuration,
          environment: aiEnvironment,
          focusAreas: aiFocusAreas,
          hasComorbidities,
          comorbiditiesText: hasComorbidities ? comorbiditiesText.trim() : '',
          age: profile.age,
          heightCm: latestMetric?.heightCm || profile.heightCm,
          weightKg: latestMetric?.weightKg,
          evolutionContext,
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setAiError(
          'O servidor do Personal IA não está disponível nesta hospedagem estática. Abra o aplicativo pelo link do servidor ativo para gerar treinos com IA.',
        );
        setAiStage('error');
        return;
      }

      const data = (await response.json()) as GeneratedProgramResult & { error?: string };
      if (!response.ok) {
        setAiError(data.error || 'Não foi possível gerar o treino agora. Tente novamente.');
        setAiStage('error');
        return;
      }

      setGeneratedPlan(data);
      setAiStage('success');
    } catch {
      setAiError('Falha de conexão com o Personal IA. Verifique sua internet e tente novamente.');
      setAiStage('error');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleApplyGeneratedPlan = async (replaceExisting: boolean) => {
    if (!generatedPlan || applyingPlan) return;
    setApplyingPlan(true);
    try {
      await saveGeneratedWorkoutProgram(uid, generatedPlan.workouts, {
        replaceExisting,
        existingWorkouts: workouts,
      });
      setGeneratedPlan(null);
      setAiStage('idle');
      setJustAppliedWorkout(true);
      setShowAiWorkoutBuilder(false);
      onProgramApplied(
        replaceExisting
          ? 'Novo plano de treino da IA salvo e aplicado ao seu rodízio!'
          : 'Fichas geradas pela IA adicionadas à sua lista!',
      );
    } finally {
      setApplyingPlan(false);
    }
  };

  const openCreateWorkout = () => {
    const nextLetter = String.fromCharCode(65 + Math.min(workouts.length, 25));
    setEditingWorkout(null);
    setWCode(nextLetter);
    setWTitle('');
    setWFocus('');
    setWSchedule(`Rodízio ${nextLetter}`);
    setWNotes('');
    setWCover('upper');
    setWMinutes(50);
    setWDifficulty('intermediario');
    setShowWorkoutForm(true);
  };

  const openEditWorkout = (w: WorkoutPlan) => {
    setEditingWorkout(w);
    setWCode(w.code);
    setWTitle(w.title);
    setWFocus(w.focus);
    setWSchedule(w.daySchedule);
    setWNotes(w.notes);
    setWCover(w.coverKey);
    setWMinutes(w.estimatedMinutes);
    setWDifficulty(w.difficulty);
    setShowWorkoutForm(true);
  };

  const handleSaveWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWorkout(true);
    try {
      if (editingWorkout) {
        await updateWorkoutPlan(uid, editingWorkout.id, {
          title: wTitle,
          code: wCode,
          focus: wFocus,
          daySchedule: wSchedule,
          trainerName: editingWorkout.trainerName || 'Personal IA · ForjaFit',
          notes: wNotes,
          coverKey: wCover,
          estimatedMinutes: wMinutes,
          difficulty: wDifficulty,
          orderIndex: editingWorkout.orderIndex,
          exerciseCount: editingWorkout.exerciseCount,
        });
      } else {
        const newId = await createWorkoutPlan(uid, {
          title: wTitle,
          code: wCode,
          focus: wFocus,
          daySchedule: wSchedule,
          trainerName: 'Personal IA · ForjaFit',
          notes: wNotes,
          coverKey: wCover,
          estimatedMinutes: wMinutes,
          difficulty: wDifficulty,
          orderIndex: workouts.length,
        });
        setSelectedWorkoutId(newId);
      }
      setShowWorkoutForm(false);
    } finally {
      setSavingWorkout(false);
    }
  };

  const handleDeleteWorkout = async (workoutId: string) => {
    await deleteWorkoutPlan(uid, workoutId);
    if (selectedWorkoutId === workoutId) {
      setSelectedWorkoutId(null);
    }
  };

  const openCreateExercise = (template?: ExerciseTemplate) => {
    setEditingExercise(null);
    setExName(template?.name || '');
    setExMuscle(template?.muscleGroup || '');
    setExSets(template?.sets || 4);
    setExReps(template?.reps || '10-12');
    setExWeight(template?.idealWeightKg ?? 20);
    setExRest(template?.restSeconds || 75);
    setExHowTo(template?.howTo || '');
    setExPosture(template?.postureTip || '');
    setShowLibraryPicker(false);
    setShowExerciseForm(true);
  };

  const openEditExercise = (ex: WorkoutExercise) => {
    setEditingExercise(ex);
    setExName(ex.name);
    setExMuscle(ex.muscleGroup);
    setExSets(ex.sets);
    setExReps(ex.reps);
    setExWeight(ex.idealWeightKg);
    setExRest(ex.restSeconds);
    setExHowTo(ex.howTo);
    setExPosture(ex.postureTip);
    setShowExerciseForm(true);
  };

  const handleSaveExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWorkout) return;
    setSavingExercise(true);
    try {
      const nextCount = editingExercise ? exercises.length : exercises.length + 1;
      await saveWorkoutExercise(
        uid,
        selectedWorkout.id,
        editingExercise?.id || null,
        {
          name: exName,
          muscleGroup: exMuscle,
          sets: exSets,
          reps: exReps,
          idealWeightKg: exWeight,
          restSeconds: exRest,
          howTo: exHowTo,
          postureTip: exPosture,
          orderIndex: editingExercise ? editingExercise.orderIndex : exercises.length,
        },
        nextCount,
      );
      setShowExerciseForm(false);
      await loadExercisesFor(selectedWorkout.id);
    } finally {
      setSavingExercise(false);
    }
  };

  const handleDeleteExercise = async (exerciseId: string) => {
    if (!selectedWorkout) return;
    await deleteWorkoutExercise(uid, selectedWorkout.id, exerciseId, Math.max(0, exercises.length - 1));
    await loadExercisesFor(selectedWorkout.id);
  };

  // --- Detail View: Managing Exercises Inside a Selected Workout ---
  if (selectedWorkout) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedWorkoutId(null)}
            className="min-h-[44px] px-3 -ml-2 rounded-xl text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 inline-flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar ao Personal IA
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openEditWorkout(selectedWorkout)}
              className="min-h-[42px] px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium text-[#111317] dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              Editar ficha
            </button>
            <button
              type="button"
              onClick={() => setShowLibraryPicker(true)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#111317] dark:bg-zinc-100 hover:bg-[#1B1F26] dark:hover:bg-white text-xs font-medium text-white dark:text-[#111317] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              Biblioteca
            </button>
            <button
              type="button"
              onClick={() => openCreateExercise()}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Novo exercício
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 sm:p-6">
          <p className="text-xs font-mono text-[#D94618]">
            Treino {selectedWorkout.code} · {selectedWorkout.daySchedule} ·{' '}
            {DIFFICULTY_LABELS[selectedWorkout.difficulty]}
          </p>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#111317] dark:text-zinc-100 mt-1">
            {selectedWorkout.title}
          </h1>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
            {selectedWorkout.focus} · {selectedWorkout.estimatedMinutes} min
          </p>
          {selectedWorkout.notes && (() => {
            const parsedGuides = parseWorkoutNotesGuides(selectedWorkout.notes);
            return (
              <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
                {parsedGuides.generalNote && (
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {parsedGuides.generalNote}
                  </p>
                )}
                {(parsedGuides.stretchingGuide || parsedGuides.optionalCardio) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {parsedGuides.stretchingGuide && (
                      <div className="rounded-2xl bg-teal-50/75 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/70 p-3 space-y-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                          Alongamento indicado
                        </p>
                        <p className="text-xs text-teal-950 dark:text-teal-100 leading-relaxed">
                          {parsedGuides.stretchingGuide}
                        </p>
                      </div>
                    )}
                    {parsedGuides.optionalCardio && (
                      <div className="rounded-2xl bg-orange-50/75 dark:bg-[#D94618]/12 border border-orange-200/80 dark:border-[#D94618]/35 p-3 space-y-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D94618]">
                          Cárdio simples (opcional · pré ou pós)
                        </p>
                        <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed">
                          {parsedGuides.optionalCardio}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {loadingExercises ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 h-28 animate-pulse" />
            ))}
          </div>
        ) : exercises.length === 0 ? (
          <div className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200 dark:border-zinc-800 p-8 text-center">
            <Dumbbell className="w-7 h-7 text-zinc-400 dark:text-zinc-500 mx-auto mb-3" />
            <h2 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100">
              Monte os exercícios desta ficha
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto mt-1 mb-6">
              Adicione exercícios com instruções passo a passo, séries, repetições e peso ideal em kg.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => openCreateExercise()}
                className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl bg-[#D94618] text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Criar exercício
              </button>
              <button
                type="button"
                onClick={() => setShowLibraryPicker(true)}
                className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[#111317] dark:text-zinc-100 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                Escolher da biblioteca
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {exercises.map((ex, idx) => (
              <div
                key={ex.id}
                className="bg-white dark:bg-[#14171E] rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 flex-1 min-w-0">
                  <ExerciseMediaViewer
                    variant="thumbnail"
                    exerciseName={ex.name}
                    muscleGroup={ex.muscleGroup}
                    onThumbnailClick={() => setPreviewExercise(ex)}
                  />
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="font-mono font-semibold text-[#D94618]">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span>{ex.muscleGroup}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[#111317] dark:text-zinc-100 font-medium tabular-nums">
                        {ex.sets}x{ex.reps}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[#D94618] font-medium tabular-nums">
                        Peso ideal: {ex.idealWeightKg > 0 ? `${ex.idealWeightKg} kg` : 'Corporal'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Descanso {ex.restSeconds}s</span>
                    </div>
                    <h3 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100">
                      {ex.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">{ex.howTo}</p>
                    {ex.postureTip && (
                      <p className="text-xs text-teal-800 dark:text-teal-300">Dica técnica: {ex.postureTip}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewExercise(ex)}
                    className="min-h-[44px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium text-[#111317] dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4 text-[#D94618]" />
                    <span>Ver demo</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Editar ${ex.name}`}
                    onClick={() => openEditExercise(ex)}
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 flex items-center justify-center cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remover ${ex.name}`}
                    onClick={() => handleDeleteExercise(ex.id)}
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/70 text-red-600 dark:text-red-400 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Categorized Exercise Library Picker Sheet / Modal */}
        {showLibraryPicker && (
          <div
            className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowLibraryPicker(false)}
          >
            <div
              className="w-full sm:max-w-4xl bg-[#F6F7F8] dark:bg-[#0B0D11] border border-transparent dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl max-h-[92dvh] flex flex-col overflow-hidden pb-safe"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 sm:px-6 py-3.5 bg-white dark:bg-[#14171E] border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h3 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100 truncate">
                    Biblioteca de exercícios · Treino {selectedWorkout.code}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    Escolha classes e tipos para acrescentar um ou mais exercícios à ficha.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Fechar biblioteca"
                  onClick={() => setShowLibraryPicker(false)}
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                <ExerciseLibraryExplorer
                  uid={uid}
                  workouts={workouts}
                  mode="picker"
                  targetWorkout={selectedWorkout}
                  onExercisesAdded={async (workoutId, _count, msg) => {
                    setShowLibraryPicker(false);
                    onProgramApplied(msg);
                    await loadExercisesFor(workoutId);
                  }}
                  onQuickCustomizeSingle={(ex) => openCreateExercise(ex)}
                  onClosePicker={() => setShowLibraryPicker(false)}
                />
              </div>
            </div>
          </div>
        )}

        {/* Create / Edit Exercise Sheet / Modal */}
        {showExerciseForm && (
          <div
            className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowExerciseForm(false)}
          >
            <div
              className="w-full sm:max-w-lg bg-white dark:bg-[#14171E] border border-transparent dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto pb-safe"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-4 sm:hidden" />
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-lg font-semibold text-[#111317] dark:text-zinc-100">
                  {editingExercise ? 'Editar exercício' : 'Adicionar exercício'}
                </h3>
                <button
                  type="button"
                  aria-label="Fechar"
                  onClick={() => setShowExerciseForm(false)}
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveExercise} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Nome do exercício
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={exName}
                    onChange={(e) => setExName(e.target.value)}
                    placeholder="Ex.: Supino Reto com Barra"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Grupo muscular
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={50}
                    value={exMuscle}
                    onChange={(e) => setExMuscle(e.target.value)}
                    placeholder="Ex.: Peitoral, Quadríceps, Dorsais"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Séries</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={15}
                      value={exSets}
                      onChange={(e) => setExSets(Number(e.target.value) || 3)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm font-mono tabular-nums text-[#111317] dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Repetições</label>
                    <input
                      type="text"
                      required
                      maxLength={24}
                      value={exReps}
                      onChange={(e) => setExReps(e.target.value)}
                      placeholder="10-12"
                      className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm font-mono text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Peso ideal (kg)</label>
                    <input
                      type="number"
                      required
                      min={0}
                      max={500}
                      step={0.5}
                      value={exWeight}
                      onChange={(e) => setExWeight(Number(e.target.value) || 0)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm font-mono tabular-nums text-[#111317] dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Descanso (s)</label>
                    <input
                      type="number"
                      required
                      min={15}
                      max={300}
                      step={5}
                      value={exRest}
                      onChange={(e) => setExRest(Number(e.target.value) || 60)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm font-mono tabular-nums text-[#111317] dark:text-zinc-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Como fazer (execução passo a passo)
                  </label>
                  <textarea
                    required
                    minLength={5}
                    maxLength={800}
                    rows={4}
                    value={exHowTo}
                    onChange={(e) => setExHowTo(e.target.value)}
                    placeholder="Explique postura inicial, amplitude, cadência e respiração..."
                    className="w-full p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 leading-relaxed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Dica de postura e segurança (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={exPosture}
                    onChange={(e) => setExPosture(e.target.value)}
                    placeholder="Ex.: Mantenha as escápulas encaixadas e abdômen firme"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingExercise}
                  className="w-full min-h-[48px] rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium cursor-pointer disabled:opacity-60"
                >
                  {savingExercise ? 'Salvando...' : editingExercise ? 'Salvar alterações' : 'Adicionar à ficha'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Exercise Visual Demonstration Modal */}
        {previewExercise && (
          <div
            className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setPreviewExercise(null)}
          >
            <div
              className="w-full sm:max-w-lg bg-white dark:bg-[#14171E] border border-transparent dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[88vh] overflow-y-auto pb-safe"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-4 sm:hidden" />
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <p className="text-xs font-medium text-[#D94618]">
                    Demonstração visual · {previewExercise.muscleGroup}
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#111317] dark:text-zinc-100 mt-0.5">
                    {previewExercise.name}
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Fechar demonstração"
                  onClick={() => setPreviewExercise(null)}
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 flex items-center justify-center text-zinc-700 dark:text-zinc-300 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <ExerciseMediaViewer
                variant="player"
                exerciseName={previewExercise.name}
                muscleGroup={previewExercise.muscleGroup}
                className="mb-4"
              />

              <div className="grid grid-cols-3 gap-2.5 p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 mb-4">
                <div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Prescrição</p>
                  <p className="font-mono text-sm font-semibold text-[#111317] dark:text-zinc-100 tabular-nums mt-0.5">
                    {previewExercise.sets} × {previewExercise.reps}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Peso ideal</p>
                  <p className="font-mono text-sm font-semibold text-[#D94618] tabular-nums mt-0.5">
                    {previewExercise.idealWeightKg > 0 ? `${previewExercise.idealWeightKg} kg` : 'Corporal'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Descanso</p>
                  <p className="font-mono text-sm font-semibold text-[#111317] dark:text-zinc-100 tabular-nums mt-0.5">
                    {previewExercise.restSeconds} seg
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
                    {previewExercise.howTo}
                  </p>
                </div>

                {previewExercise.postureTip && (
                  <div className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/70">
                    <div className="flex items-center gap-2 text-xs font-semibold text-teal-900 dark:text-teal-200 mb-1">
                      <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                      <span>Dica de postura e segurança</span>
                    </div>
                    <p className="text-xs text-teal-900/90 dark:text-teal-200/90 leading-relaxed">
                      {previewExercise.postureTip}
                    </p>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setPreviewExercise(null)}
                className="w-full min-h-[48px] mt-5 rounded-xl bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] text-sm font-medium hover:bg-[#1B1F26] dark:hover:bg-white cursor-pointer"
              >
                Fechar demonstração
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- Main Personal IA Hub: Treinos (Montar/Modificar/Alterar) + Nutrição (Cardápio IA) ---
  const hasWorkouts = workouts.length > 0;

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#D94618]">
            Assistente Inteligente de Treino e Nutrição
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111317] dark:text-zinc-100 tracking-tight mt-0.5">
            Personal IA
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {activeSection === 'treinos'
              ? hasWorkouts
                ? 'Modifique suas fichas ativas ou gere um novo plano de treino com IA.'
                : 'Toque nas opções abaixo para a IA montar suas fichas rotativas com segurança.'
              : activeSection === 'biblioteca'
                ? 'Explore classes e tipos de exercícios para montar um novo treino ou acrescentar em fichas prontas.'
                : 'Monte um cardápio prático baseado no Ministério da Saúde e em nutrição esportiva.'}
          </p>
        </div>

        {activeSection === 'treinos' && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasWorkouts && (
              <button
                type="button"
                onClick={() => {
                  if (aiStage !== 'idle') {
                    setAiStage('idle');
                    setShowAiWorkoutBuilder(false);
                  } else {
                    setShowAiWorkoutBuilder((prev) => !prev);
                  }
                }}
                className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  showAiWorkoutBuilder || aiStage !== 'idle'
                    ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317]'
                    : 'bg-[#D94618] hover:bg-[#BF3B12] text-white'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                {showAiWorkoutBuilder || aiStage !== 'idle'
                  ? 'Ocultar gerador IA'
                  : 'Novo treino com IA'}
              </button>
            )}
            <button
              type="button"
              onClick={openCreateWorkout}
              className="min-h-[44px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[#111317] dark:text-zinc-100 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Ficha manual
            </button>
          </div>
        )}
      </div>

      {/* Section Switcher: Treinos | Biblioteca | Nutrição */}
      <div
        role="tablist"
        aria-label="Seções do Personal IA"
        className="grid grid-cols-3 gap-1.5 sm:gap-2 p-1.5 rounded-2xl bg-zinc-100 dark:bg-[#14171E] border border-zinc-200/80 dark:border-zinc-800 max-w-2xl"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'treinos'}
          onClick={() => setActiveSection('treinos')}
          className={`min-h-[46px] px-2.5 sm:px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSection === 'treinos'
              ? 'bg-white dark:bg-[#1E2330] text-[#111317] dark:text-white shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-200'
          }`}
        >
          <Dumbbell className={`w-4 h-4 shrink-0 ${activeSection === 'treinos' ? 'text-[#D94618]' : ''}`} />
          <span>Treinos</span>
          {hasWorkouts && (
            <span className="hidden sm:inline text-[11px] font-mono text-zinc-400 dark:text-zinc-500 tabular-nums">
              · {workouts.length}
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'biblioteca'}
          onClick={() => setActiveSection('biblioteca')}
          className={`min-h-[46px] px-2.5 sm:px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSection === 'biblioteca'
              ? 'bg-white dark:bg-[#1E2330] text-[#111317] dark:text-white shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-200'
          }`}
        >
          <BookOpen className={`w-4 h-4 shrink-0 ${activeSection === 'biblioteca' ? 'text-[#D94618]' : ''}`} />
          <span>Biblioteca</span>
          <span className="hidden sm:inline text-[11px] font-mono text-zinc-400 dark:text-zinc-500 tabular-nums">
            · {EXPANDED_EXERCISE_LIBRARY.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'nutricao'}
          onClick={() => setActiveSection('nutricao')}
          className={`min-h-[46px] px-2.5 sm:px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSection === 'nutricao'
              ? 'bg-white dark:bg-[#1E2330] text-[#111317] dark:text-white shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-200'
          }`}
        >
          {Boolean(latestMetric?.weightKg && latestMetric?.heightCm) ? (
            <Utensils className={`w-4 h-4 shrink-0 ${activeSection === 'nutricao' ? 'text-[#0D9488]' : ''}`} />
          ) : (
            <Lock className={`w-4 h-4 shrink-0 ${activeSection === 'nutricao' ? 'text-[#D94618]' : 'text-zinc-400'}`} />
          )}
          <span>Nutrição</span>
        </button>
      </div>

      {/* Post-Workout Generation Banner inviting user to Nutrição or Treinos */}
      {justAppliedWorkout && activeSection === 'treinos' && (
        <section className="rounded-3xl bg-[#111317] dark:bg-[#14171E] border border-[#0D9488]/40 text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#5EEAD4] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Treino pronto no seu rodízio
            </p>
            <h2 className="font-display text-base sm:text-lg font-semibold text-white">
              Agora complete sua rotina com um cardápio inteligente
            </h2>
            <p className="text-xs text-zinc-300 leading-relaxed max-w-xl">
              Você pode ajustar suas fichas abaixo ou ir direto para a área de Nutrição para montar um plano alimentar alinhado ao seu objetivo e orçamento.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveSection('nutricao');
                setJustAppliedWorkout(false);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Utensils className="w-4 h-4" />
              Montar cardápio na Nutrição
            </button>
            <button
              type="button"
              onClick={onGoToWorkouts}
              className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              Ir para aba Treinos
            </button>
          </div>
        </section>
      )}

      {activeSection === 'nutricao' ? (
        <NutritionSection
          uid={uid}
          profile={profile}
          latestMetric={latestMetric}
          metrics={metrics}
          logs={logs}
          activeWorkoutsCount={workouts.length}
        />
      ) : activeSection === 'biblioteca' ? (
        <ExerciseLibraryExplorer
          uid={uid}
          workouts={workouts}
          mode="builder"
          onWorkoutCreated={(workoutId, msg) => {
            onProgramApplied(msg);
            setSelectedWorkoutId(workoutId);
            setActiveSection('treinos');
          }}
          onExercisesAdded={(workoutId, _count, msg) => {
            onProgramApplied(msg);
            setSelectedWorkoutId(workoutId);
            setActiveSection('treinos');
          }}
        />
      ) : (
        <>
          {/* Animated AI Robot Stage (replaces form while loading, on error, or on verified success) */}
          {(aiStage === 'loading' || aiStage === 'error' || aiStage === 'success') && (
            <AiRobotGenerationStage
              mode="workout"
              status={aiStage}
              errorMessage={aiError}
              evolutionSummaryLabel={evolutionSyncLabel}
              onRetry={handleGenerateWithAi}
              onBackToForm={() => {
                setAiStage('idle');
                setShowAiWorkoutBuilder(true);
              }}
              onViewResult={() => setAiStage('preview')}
            />
          )}

          {/* Full Visual Workout Sheet Preview (opened after verified robot success) */}
          {aiStage === 'preview' && generatedPlan && (
            <section className="space-y-5">
              <div className="rounded-3xl bg-emerald-50/90 dark:bg-emerald-950/30 border-2 border-emerald-500/70 p-5 sm:p-6 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      Ficha montada pelo Personal IA · Baseada na biblioteca e na sua Evolução
                    </p>
                    <h2 className="font-display text-xl sm:text-2xl font-semibold text-emerald-950 dark:text-emerald-50">
                      {generatedPlan.workouts.length} fichas prontas para o seu rodízio
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAiStage('idle');
                      setShowAiWorkoutBuilder(true);
                    }}
                    className="min-h-[42px] px-3.5 rounded-xl bg-white/85 dark:bg-[#14171E] border border-emerald-300 dark:border-emerald-800 text-xs font-medium text-emerald-950 dark:text-emerald-100 inline-flex items-center gap-1.5 cursor-pointer self-start shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Refazer questionário
                  </button>
                </div>

                <p className="text-xs sm:text-sm text-emerald-950/90 dark:text-emerald-100/90 leading-relaxed">
                  {generatedPlan.summary}
                </p>

                {generatedPlan.adaptationNotes && (
                  <div className="rounded-2xl bg-white/80 dark:bg-[#14171E]/85 border border-emerald-200/80 dark:border-emerald-800/60 p-3.5 text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed">
                    <p className="font-semibold text-[#111317] dark:text-zinc-100 mb-1 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Cuidados, ritmo e adaptações aplicadas:
                    </p>
                    <p>{generatedPlan.adaptationNotes}</p>
                  </div>
                )}
              </div>

              {/* Generated Workout Sheets with Exercise Thumbnails, Stretching & Optional Cardio */}
              <div className="space-y-4">
                {generatedPlan.workouts.map((w) => {
                  const parsedNotes = parseWorkoutNotesGuides(w.notes);
                  const stretchText = w.stretchingGuide || parsedNotes.stretchingGuide;
                  const cardioText = w.optionalCardio || parsedNotes.optionalCardio;

                  return (
                    <article
                      key={w.code + w.title}
                      className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 sm:p-6 space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
                        <div>
                          <p className="text-xs font-mono font-semibold text-[#D94618]">
                            Treino {w.code} · {w.daySchedule} · {w.estimatedMinutes} min ·{' '}
                            {DIFFICULTY_LABELS[w.difficulty]}
                          </p>
                          <h3 className="font-display text-lg sm:text-xl font-semibold text-[#111317] dark:text-zinc-100 mt-0.5">
                            {w.title}
                          </h3>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {w.focus}
                          </p>
                        </div>
                        <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                          {w.exercises.length} exercícios da biblioteca
                        </span>
                      </div>

                      {/* Stretching & Optional Simple Cardio Cards */}
                      {(stretchText || cardioText) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {stretchText && (
                            <div className="rounded-2xl bg-teal-50/75 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/70 p-3.5 space-y-1">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
                                <Activity className="w-3.5 h-3.5" />
                                Alongamento indicado
                              </p>
                              <p className="text-xs text-teal-950 dark:text-teal-100 leading-relaxed">
                                {stretchText}
                              </p>
                            </div>
                          )}
                          {cardioText && (
                            <div className="rounded-2xl bg-orange-50/75 dark:bg-[#D94618]/12 border border-orange-200/80 dark:border-[#D94618]/35 p-3.5 space-y-1">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D94618] flex items-center gap-1.5">
                                <HeartPulse className="w-3.5 h-3.5" />
                                Cárdio simples (opcional · pré ou pós)
                              </p>
                              <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed">
                                {cardioText}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Exercise Cards with Visual Demo Thumbnails */}
                      <div className="space-y-2.5">
                        {w.exercises.map((ex, i) => (
                          <div
                            key={`${w.code}-${i}-${ex.name}`}
                            className="rounded-2xl bg-zinc-50/90 dark:bg-[#1B1F29]/65 border border-zinc-200/75 dark:border-zinc-800 p-3.5 flex items-start gap-3"
                          >
                            <ExerciseMediaViewer
                              variant="thumbnail"
                              exerciseName={ex.name}
                              muscleGroup={ex.muscleGroup}
                              onThumbnailClick={() => setPreviewDraftExercise(ex)}
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                                <span className="font-mono font-semibold text-[#D94618]">
                                  {String(i + 1).padStart(2, '0')}.
                                </span>
                                <span>{ex.muscleGroup}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono font-semibold text-[#111317] dark:text-zinc-100 tabular-nums">
                                  {ex.sets}x{ex.reps}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-[#D94618] tabular-nums">
                                  {ex.idealWeightKg > 0 ? `${ex.idealWeightKg} kg` : 'Corporal'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">Descanso {ex.restSeconds}s</span>
                              </div>
                              <h4 className="font-display text-sm sm:text-base font-semibold text-[#111317] dark:text-zinc-100 leading-snug">
                                {ex.name}
                              </h4>
                              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                                {ex.howTo}
                              </p>
                              {ex.postureTip && (
                                <p className="text-[11px] text-teal-800 dark:text-teal-300">
                                  Dica técnica: {ex.postureTip}
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Bottom Save Action Card */}
              <div className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 sm:p-6 space-y-3">
                <div className="space-y-1">
                  <h3 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100">
                    Gostou da ficha montada?
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Salve agora para ativar no seu rodízio de treinos — depois você ainda pode ajustar cargas ou trocar qualquer exercício.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    disabled={applyingPlan}
                    onClick={() => handleApplyGeneratedPlan(workouts.length > 0)}
                    className="flex-1 min-h-[50px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    {applyingPlan ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Salvando ficha...
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        {workouts.length > 0
                          ? 'Salvar e substituir minhas fichas atuais'
                          : 'Salvar esta ficha'}
                      </>
                    )}
                  </button>
                  {workouts.length > 0 && (
                    <button
                      type="button"
                      disabled={applyingPlan}
                      onClick={() => handleApplyGeneratedPlan(false)}
                      className="min-h-[50px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[#111317] dark:text-zinc-100 text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      Salvar sem apagar as atuais
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Main Responsive Split: Left AI Questionnaire (when idle & open or empty), Right Active Workout List */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Button-Only AI Questionnaire (closed while robot is generating, showing error/success, or previewing) */}
            {aiStage === 'idle' && (showAiWorkoutBuilder || !hasWorkouts) && (
            <section className="lg:col-span-7 bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 sm:p-6 space-y-6">
              <div className="flex items-center gap-3 pb-4 border-b border-zinc-100 dark:border-zinc-800">
                <div className="w-10 h-10 rounded-xl bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100">
                    Questionário rápido de prescrição
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Apenas selecione nos botões — sem precisar digitar nada.
                  </p>
                </div>
              </div>

          {/* 1. Objetivo */}
          <div>
            <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100 mb-2.5">1. Qual seu objetivo principal?</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {AI_GOALS.map((g) => {
                const active = aiGoal === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setAiGoal(g.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] border-[#111317] dark:border-zinc-100'
                        : 'bg-zinc-50 dark:bg-[#1B1F29] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Nível */}
          <div>
            <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100 mb-2.5">2. Seu nível na musculação</p>
            <div className="grid grid-cols-3 gap-2">
              {AI_LEVELS.map((lvl) => {
                const active = aiLevel === lvl.id;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setAiLevel(lvl.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] border-[#111317] dark:border-zinc-100'
                        : 'bg-zinc-50 dark:bg-[#1B1F29] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {lvl.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Dias por semana & 4. Duração */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100 mb-2.5">3. Dias por semana</p>
              <div className="grid grid-cols-5 gap-1.5">
                {AI_DAYS.map((d) => {
                  const active = aiDays === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setAiDays(d)}
                      className={`min-h-[44px] rounded-xl font-mono text-xs font-semibold border transition-all cursor-pointer tabular-nums ${
                        active
                          ? 'bg-[#D94618] text-white border-[#D94618]'
                          : 'bg-zinc-50 dark:bg-[#1B1F29] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {d}x
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100 mb-2.5">4. Tempo por treino</p>
              <div className="grid grid-cols-4 gap-1.5">
                {AI_DURATIONS.map((mins) => {
                  const active = aiDuration === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setAiDuration(mins)}
                      className={`min-h-[44px] rounded-xl font-mono text-xs font-semibold border transition-all cursor-pointer tabular-nums ${
                        active
                          ? 'bg-[#D94618] text-white border-[#D94618]'
                          : 'bg-zinc-50 dark:bg-[#1B1F29] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {mins}m
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 5. Equipamentos / Local */}
          <div>
            <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100 mb-2.5">5. Onde você vai treinar?</p>
            <div className="grid grid-cols-2 gap-2">
              {AI_ENVIRONMENTS.map((env) => {
                const active = aiEnvironment === env.id;
                return (
                  <button
                    key={env.id}
                    type="button"
                    onClick={() => setAiEnvironment(env.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] border-[#111317] dark:border-zinc-100'
                        : 'bg-zinc-50 dark:bg-[#1B1F29] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {env.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6. Áreas de foco */}
          <div>
            <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100 mb-2.5">
              6. Foco prioritário <span className="font-normal text-zinc-500 dark:text-zinc-400">(pode marcar mais de um)</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {AI_FOCUS_AREAS.map((area) => {
                const active = aiFocusAreas.includes(area.id);
                return (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => toggleFocusArea(area.id)}
                    className={`min-h-[42px] px-3.5 rounded-xl text-xs font-medium border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                      active
                        ? 'bg-[#0D9488] text-white border-[#0D9488]'
                        : 'bg-zinc-50 dark:bg-[#1B1F29] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" />}
                    {area.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 7. Comorbidades / Dores / Limitações (Conditional text block ONLY when "Sim" is clicked) */}
          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
            <div className="flex items-start gap-2 mb-2.5">
              <ShieldAlert className="w-4 h-4 text-[#D94618] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100">
                  7. Possui comorbidades, dores ou problemas nas articulações?
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Lesões, dores no joelho/ombro/lombar, hérnia, hipertensão, cirurgia recente, etc.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setHasComorbidities(false);
                  setAiError(null);
                }}
                className={`min-h-[46px] px-4 rounded-xl text-xs sm:text-sm font-medium border transition-all cursor-pointer ${
                  !hasComorbidities
                    ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] border-[#111317] dark:border-zinc-100'
                    : 'bg-zinc-50 dark:bg-[#1B1F29] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                Não possuo
              </button>
              <button
                type="button"
                onClick={() => {
                  setHasComorbidities(true);
                  setAiError(null);
                }}
                className={`min-h-[46px] px-4 rounded-xl text-xs sm:text-sm font-medium border transition-all cursor-pointer ${
                  hasComorbidities
                    ? 'bg-[#D94618] text-white border-[#D94618]'
                    : 'bg-zinc-50 dark:bg-[#1B1F29] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                Sim, possuo
              </button>
            </div>

            {hasComorbidities && (
              <div className="mt-3">
                <label
                  htmlFor="ai-comorbidities"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Descreva suas limitações ou condições para a IA adaptar seu treino:
                </label>
                <textarea
                  id="ai-comorbidities"
                  rows={3}
                  maxLength={500}
                  value={comorbiditiesText}
                  onChange={(e) => setComorbiditiesText(e.target.value)}
                  placeholder="Ex.: Dor no joelho direito ao agachar fundo (condromalácia), protusão discal lombar ou hipertensão controlada..."
                  className="w-full p-3.5 rounded-xl border border-[#D94618]/40 bg-orange-50/30 dark:bg-[#D94618]/10 text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#D94618]/25 focus:border-[#D94618] leading-relaxed"
                />
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 text-right tabular-nums">
                  {comorbiditiesText.length}/500
                </p>
              </div>
            )}
          </div>

          {aiError && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{aiError}</span>
            </div>
          )}

          <div className="rounded-2xl bg-zinc-50 dark:bg-[#0B0D11]/70 border border-zinc-200/80 dark:border-zinc-800 px-4 py-3 text-xs text-zinc-600 dark:text-zinc-300 flex flex-wrap items-center gap-x-2 gap-y-1">
            <Activity className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
            <span className="font-semibold text-[#111317] dark:text-zinc-100">
              {evolutionSyncLabel}
            </span>
            <span className="text-zinc-500 dark:text-zinc-400">
              · Medidas, ritmo, comorbidades da Evolução, alongamento e cárdio opcional inclusos.
            </span>
          </div>

          <button
            type="button"
            disabled={generatingAi}
            onClick={handleGenerateWithAi}
            className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] active:scale-[0.99] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-65"
          >
            <Bot className="w-4 h-4" />
            <span>Gerar plano de treino com IA</span>
          </button>
        </section>
            )}

        {/* Right Column (expands to full 12 cols when AI builder is closed/generating): Active Workout List */}
        <div
          className={`${
            aiStage === 'idle' && (showAiWorkoutBuilder || !hasWorkouts)
              ? 'lg:col-span-5'
              : 'lg:col-span-12'
          } space-y-5`}
        >

          {/* Active Workouts Management */}
          <section className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100">
                  Suas fichas ativas
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Toque em Exercícios para ajustar cargas ou instruções.
                </p>
              </div>
              <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                {workouts.length} {workouts.length === 1 ? 'ficha' : 'fichas'}
              </span>
            </div>

            {workouts.length === 0 ? (
              <div className="py-6 text-center space-y-3">
                <ClipboardList className="w-7 h-7 text-zinc-300 dark:text-zinc-600 mx-auto" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">Nenhuma ficha salva ainda</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Responda o questionário ao lado para gerar com IA ou carregue a ficha ABC base.
                </p>
                <button
                  type="button"
                  disabled={seeding}
                  onClick={onSeedStarter}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[#111317] dark:text-zinc-100 text-xs font-medium cursor-pointer disabled:opacity-60"
                >
                  {seeding ? 'Carregando...' : 'Carregar ficha ABC padrão'}
                </button>
              </div>
            ) : (
              <div
                className={
                  showAiWorkoutBuilder || !hasWorkouts
                    ? 'space-y-3'
                    : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4'
                }
              >
                {workouts.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#1B1F29]/50 p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-mono text-[#D94618]">
                            Treino {w.code} · {w.daySchedule}
                          </p>
                          <h3 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100 mt-0.5">
                            {w.title}
                          </h3>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label={`Editar ficha ${w.title}`}
                            onClick={() => openEditWorkout(w)}
                            className="min-w-[38px] min-h-[38px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Excluir ficha ${w.title}`}
                            onClick={() => handleDeleteWorkout(w.id)}
                            className="min-w-[38px] min-h-[38px] rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/70 text-red-600 dark:text-red-400 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        {w.focus} · {w.estimatedMinutes} min · {DIFFICULTY_LABELS[w.difficulty]}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
                        {w.exerciseCount} {w.exerciseCount === 1 ? 'exercício' : 'exercícios'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedWorkoutId(w.id)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#111317] dark:bg-zinc-100 hover:bg-[#1B1F26] dark:hover:bg-white text-white dark:text-[#111317] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        Exercícios
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Compact Nutrition Callout when viewing active workouts */}
          {hasWorkouts && !justAppliedWorkout && (
            <section className="rounded-3xl border border-[#0D9488]/30 bg-[#0D9488]/6 dark:bg-[#0D9488]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#0D9488]/15 text-[#0D9488] flex items-center justify-center shrink-0">
                  <Utensils className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100">
                    Potencialize seus treinos com Nutrição IA
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-0.5 leading-relaxed">
                    Monte um cardápio alinhado ao seu objetivo, número de refeições, orçamento mensal e preferências de suplementação.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('nutricao')}
                className="min-h-[44px] px-4 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                Abrir Nutrição
                <ChevronRight className="w-4 h-4" />
              </button>
            </section>
          )}
        </div>
      </div>
          {/* Draft Exercise Visual Demonstration Modal (inside AI Preview) */}
          {previewDraftExercise && (
            <div
              className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setPreviewDraftExercise(null)}
            >
              <div
                className="w-full sm:max-w-lg bg-white dark:bg-[#14171E] border border-transparent dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[88vh] overflow-y-auto pb-safe"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-4 sm:hidden" />
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div>
                    <p className="text-xs font-medium text-[#D94618]">
                      Demonstração visual · {previewDraftExercise.muscleGroup}
                    </p>
                    <h3 className="font-display text-lg font-semibold text-[#111317] dark:text-zinc-100 mt-0.5">
                      {previewDraftExercise.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    aria-label="Fechar demonstração"
                    onClick={() => setPreviewDraftExercise(null)}
                    className="min-w-[42px] min-h-[42px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 flex items-center justify-center text-zinc-700 dark:text-zinc-300 cursor-pointer shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <ExerciseMediaViewer
                  variant="player"
                  exerciseName={previewDraftExercise.name}
                  muscleGroup={previewDraftExercise.muscleGroup}
                  className="mb-4"
                />

                <div className="space-y-3">
                  <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {previewDraftExercise.howTo}
                  </p>
                  {previewDraftExercise.postureTip && (
                    <div className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/70">
                      <p className="text-xs font-semibold text-teal-900 dark:text-teal-200 mb-1">
                        Dica de postura e segurança
                      </p>
                      <p className="text-xs text-teal-900/90 dark:text-teal-200/90 leading-relaxed">
                        {previewDraftExercise.postureTip}
                      </p>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewDraftExercise(null)}
                  className="w-full min-h-[48px] mt-5 rounded-xl bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] text-sm font-medium cursor-pointer"
                >
                  Voltar para prévia da ficha
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Create / Edit Manual Workout Plan Sheet / Modal */}
      {showWorkoutForm && (
        <div
          className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowWorkoutForm(false)}
        >
          <div
            className="w-full sm:max-w-lg bg-white dark:bg-[#14171E] border border-transparent dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-semibold text-[#111317] dark:text-zinc-100">
                {editingWorkout ? 'Editar ficha de treino' : 'Criar ficha manual'}
              </h3>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setShowWorkoutForm(false)}
                className="min-w-[42px] min-h-[42px] rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveWorkout} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Código</label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={wCode}
                    onChange={(e) => setWCode(e.target.value)}
                    placeholder="A"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm font-mono uppercase text-[#111317] dark:text-zinc-100"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Título do treino
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={wTitle}
                    onChange={(e) => setWTitle(e.target.value)}
                    placeholder="Ex.: Peito, Ombro e Tríceps"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Foco principal</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={wFocus}
                    onChange={(e) => setWFocus(e.target.value)}
                    placeholder="Ex.: Hipertrofia Superior"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Etiqueta de rodízio
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={wSchedule}
                    onChange={(e) => setWSchedule(e.target.value)}
                    placeholder="Ex.: Rodízio A"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Nível</label>
                  <select
                    value={wDifficulty}
                    onChange={(e) => setWDifficulty(e.target.value as DifficultyLevel)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-[#0B0D11] text-[#111317] dark:text-zinc-100"
                  >
                    <option value="iniciante">Iniciante</option>
                    <option value="intermediario">Intermediário</option>
                    <option value="avancado">Avançado</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Duração (min)</label>
                  <input
                    type="number"
                    required
                    min={10}
                    max={180}
                    value={wMinutes}
                    onChange={(e) => setWMinutes(Number(e.target.value) || 45)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm font-mono tabular-nums text-[#111317] dark:text-zinc-100"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Capa visual</label>
                  <select
                    value={wCover}
                    onChange={(e) => setWCover(e.target.value as WorkoutCoverKey)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-[#0B0D11] text-[#111317] dark:text-zinc-100"
                  >
                    {COVER_OPTIONS.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Orientações gerais (opcional)
                </label>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={wNotes}
                  onChange={(e) => setWNotes(e.target.value)}
                  placeholder="Ex.: Aquecimento articular de 5 minutos e controle na descida..."
                  className="w-full p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                />
              </div>

              <button
                type="submit"
                disabled={savingWorkout}
                className="w-full min-h-[48px] rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium cursor-pointer disabled:opacity-60"
              >
                {savingWorkout ? 'Salvando ficha...' : editingWorkout ? 'Salvar ficha' : 'Criar ficha e adicionar exercícios'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
