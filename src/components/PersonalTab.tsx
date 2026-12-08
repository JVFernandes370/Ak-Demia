import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  Edit3,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  DIFFICULTY_LABELS,
  type DifficultyLevel,
  type UserProfile,
  type WorkoutCoverKey,
  type WorkoutExercise,
  type WorkoutPlan,
} from '../types/gym';
import { APP_IMAGES, EXERCISE_LIBRARY, type ExerciseTemplate } from '../data/starterProgram';
import {
  createWorkoutPlan,
  deleteWorkoutExercise,
  deleteWorkoutPlan,
  fetchWorkoutExercises,
  saveWorkoutExercise,
  updateWorkoutPlan,
} from '../lib/gymService';
import { ResilientImage } from './ResilientImage';

interface PersonalTabProps {
  uid: string;
  profile: UserProfile;
  workouts: WorkoutPlan[];
  initialWorkoutId?: string | null;
  seeding: boolean;
  onSeedStarter: () => Promise<void>;
  onClearInitialWorkout: () => void;
}

const COVER_OPTIONS: { key: WorkoutCoverKey; label: string }[] = [
  { key: 'upper', label: 'Superiores / Supino' },
  { key: 'lower', label: 'Pernas / Rack' },
  { key: 'back', label: 'Costas / Halteres' },
  { key: 'hero', label: 'Estúdio Geral' },
];

export function PersonalTab({
  uid,
  profile,
  workouts,
  initialWorkoutId,
  seeding,
  onSeedStarter,
  onClearInitialWorkout,
}: PersonalTabProps) {
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string | null>(initialWorkoutId || null);
  const [exercises, setExercises] = useState<WorkoutExercise[]>([]);
  const [loadingExercises, setLoadingExercises] = useState(false);

  // Workout modal state
  const [showWorkoutForm, setShowWorkoutForm] = useState(false);
  const [editingWorkout, setEditingWorkout] = useState<WorkoutPlan | null>(null);
  const [wCode, setWCode] = useState('A');
  const [wTitle, setWTitle] = useState('');
  const [wFocus, setWFocus] = useState('');
  const [wSchedule, setWSchedule] = useState('');
  const [wTrainer, setWTrainer] = useState(profile.trainerName || 'Personal Ana Costa');
  const [wNotes, setWNotes] = useState('');
  const [wCover, setWCover] = useState<WorkoutCoverKey>('upper');
  const [wMinutes, setWMinutes] = useState(50);
  const [wDifficulty, setWDifficulty] = useState<DifficultyLevel>('intermediario');
  const [savingWorkout, setSavingWorkout] = useState(false);

  // Exercise modal state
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
      setSelectedWorkoutId(initialWorkoutId);
      onClearInitialWorkout();
    }
  }, [initialWorkoutId, onClearInitialWorkout]);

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

  const openCreateWorkout = () => {
    const nextLetter = String.fromCharCode(65 + Math.min(workouts.length, 25));
    setEditingWorkout(null);
    setWCode(nextLetter);
    setWTitle('');
    setWFocus('');
    setWSchedule('Segunda e Quinta');
    setWTrainer(profile.trainerName || 'Personal Ana Costa');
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
    setWTrainer(w.trainerName);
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
          trainerName: wTrainer,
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
          trainerName: wTrainer,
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
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedWorkoutId(null)}
            className="min-h-[44px] px-3 -ml-2 rounded-xl text-sm font-medium text-zinc-700 hover:bg-zinc-200/70 inline-flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Todas as fichas
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openEditWorkout(selectedWorkout)}
              className="min-h-[44px] px-4 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-xs font-medium text-[#111317] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              Editar ficha
            </button>
            <button
              type="button"
              onClick={() => setShowLibraryPicker(true)}
              className="min-h-[44px] px-4 rounded-xl bg-[#111317] hover:bg-[#1B1F26] text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              Biblioteca
            </button>
            <button
              type="button"
              onClick={() => openCreateExercise()}
              className="min-h-[44px] px-4 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Novo exercício
            </button>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-zinc-200/90 p-5 sm:p-6">
          <p className="text-xs font-mono text-[#D94618]">
            Treino {selectedWorkout.code} · {selectedWorkout.daySchedule} ·{' '}
            {DIFFICULTY_LABELS[selectedWorkout.difficulty]}
          </p>
          <h1 className="font-display text-2xl font-semibold text-[#111317] mt-1">
            {selectedWorkout.title}
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            {selectedWorkout.focus} · Responsável: {selectedWorkout.trainerName}
          </p>
          {selectedWorkout.notes && (
            <p className="text-xs text-zinc-500 mt-3 pt-3 border-t border-zinc-100 leading-relaxed">
              {selectedWorkout.notes}
            </p>
          )}
        </div>

        {loadingExercises ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="bg-white rounded-2xl border border-zinc-200 p-5 h-28 animate-pulse" />
            ))}
          </div>
        ) : exercises.length === 0 ? (
          <div className="bg-white rounded-3xl border border-zinc-200 p-8 text-center">
            <Dumbbell className="w-7 h-7 text-zinc-400 mx-auto mb-3" />
            <h2 className="font-display text-base font-semibold text-[#111317]">
              Monte os exercícios desta ficha
            </h2>
            <p className="text-sm text-zinc-500 max-w-md mx-auto mt-1 mb-6">
              Adicione cada exercício com instruções detalhadas de como fazer, número de séries,
              repetições e carga ideal em kg.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => openCreateExercise()}
                className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl bg-[#D94618] text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Criar exercício personalizado
              </button>
              <button
                type="button"
                onClick={() => setShowLibraryPicker(true)}
                className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-[#111317] text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                Escolher da biblioteca pronta
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {exercises.map((ex, idx) => (
              <div
                key={ex.id}
                className="bg-white rounded-2xl border border-zinc-200/90 p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    <span className="font-mono font-semibold text-[#D94618]">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span>{ex.muscleGroup}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#111317] font-medium tabular-nums">
                      {ex.sets}x{ex.reps}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#D94618] font-medium tabular-nums">
                      Peso ideal: {ex.idealWeightKg > 0 ? `${ex.idealWeightKg} kg` : 'Corporal'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Descanso {ex.restSeconds}s</span>
                  </div>
                  <h3 className="font-display text-base sm:text-lg font-semibold text-[#111317]">
                    {ex.name}
                  </h3>
                  <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">{ex.howTo}</p>
                  {ex.postureTip && (
                    <p className="text-xs text-teal-800">Dica técnica: {ex.postureTip}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    aria-label={`Editar ${ex.name}`}
                    onClick={() => openEditExercise(ex)}
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 flex items-center justify-center cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remover ${ex.name}`}
                    onClick={() => handleDeleteExercise(ex.id)}
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Exercise Library Picker Modal */}
        {showLibraryPicker && (
          <div
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowLibraryPicker(false)}
          >
            <div
              className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-3xl p-6 max-h-[85vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1.5 bg-zinc-300 rounded-full mx-auto mb-4 sm:hidden" />
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#111317]">
                    Biblioteca do Personal
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Selecione um exercício para preencher automaticamente instruções, reps e peso ideal.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Fechar biblioteca"
                  onClick={() => setShowLibraryPicker(false)}
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="overflow-y-auto divide-y divide-zinc-100 -mx-2 px-2">
                {EXERCISE_LIBRARY.map((tpl) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() => openCreateExercise(tpl)}
                    className="w-full text-left py-3.5 px-2 hover:bg-zinc-50 rounded-xl flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111317] truncate">{tpl.name}</p>
                      <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                        {tpl.muscleGroup} · {tpl.sets}x{tpl.reps} ·{' '}
                        {tpl.idealWeightKg > 0 ? `${tpl.idealWeightKg} kg` : 'Peso corporal'}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Create / Edit Exercise Modal */}
        {showExerciseForm && (
          <div
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowExerciseForm(false)}
          >
            <div
              className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-6 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1.5 bg-zinc-300 rounded-full mx-auto mb-4 sm:hidden" />
              <div className="flex items-center justify-between mb-5">
                <h3 className="font-display text-xl font-semibold text-[#111317]">
                  {editingExercise ? 'Editar exercício' : 'Prescrever exercício'}
                </h3>
                <button
                  type="button"
                  aria-label="Fechar"
                  onClick={() => setShowExerciseForm(false)}
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveExercise} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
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
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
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
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1.5">Séries</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={15}
                      value={exSets}
                      onChange={(e) => setExSets(Number(e.target.value) || 3)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1.5">Repetições</label>
                    <input
                      type="text"
                      required
                      maxLength={24}
                      value={exReps}
                      onChange={(e) => setExReps(e.target.value)}
                      placeholder="10-12"
                      className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1.5">Peso ideal (kg)</label>
                    <input
                      type="number"
                      required
                      min={0}
                      max={500}
                      step={0.5}
                      value={exWeight}
                      onChange={(e) => setExWeight(Number(e.target.value) || 0)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1.5">Descanso (s)</label>
                    <input
                      type="number"
                      required
                      min={15}
                      max={300}
                      step={5}
                      value={exRest}
                      onChange={(e) => setExRest(Number(e.target.value) || 60)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Informativo de como fazer (execução passo a passo)
                  </label>
                  <textarea
                    required
                    minLength={5}
                    maxLength={800}
                    rows={4}
                    value={exHowTo}
                    onChange={(e) => setExHowTo(e.target.value)}
                    placeholder="Explique postura inicial, amplitude, cadência e respiração..."
                    className="w-full p-3.5 rounded-xl border border-zinc-200 text-sm leading-relaxed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Dica de postura e segurança (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={exPosture}
                    onChange={(e) => setExPosture(e.target.value)}
                    placeholder="Ex.: Mantenha as escápulas encaixadas e abdômen firme"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm"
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
      </div>
    );
  }

  // --- Main Personal Trainer Overview ---
  return (
    <div className="space-y-6">
      {/* Personal Header */}
      <div className="bg-white rounded-3xl border border-zinc-200/90 p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <ResilientImage
            src={APP_IMAGES.trainerAvatar}
            alt={profile.trainerName || 'Personal Trainer'}
            fallbackTitle="Personal"
            className="w-16 h-16 rounded-2xl object-cover shrink-0"
          />
          <div>
            <p className="text-xs font-medium text-[#D94618]">
              Área do Personal Trainer · {profile.trainerCref || 'Prescrição de Treinos'}
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#111317] mt-0.5">
              {profile.trainerName || 'Personal Ana Costa'}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
              Monte, organize e atualize as fichas de treino com instruções, repetições e carga ideal.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {workouts.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedStarter}
              className="min-h-[46px] px-4 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-[#111317] text-xs font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4 text-[#D94618]" />
              {seeding ? 'Carregando...' : 'Carregar ficha ABC padrão'}
            </button>
          )}
          <button
            type="button"
            onClick={openCreateWorkout}
            className="min-h-[46px] px-5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Montar novo treino
          </button>
        </div>
      </div>

      {/* Workouts Builder List */}
      <section>
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="font-display text-lg font-semibold text-[#111317]">
            Fichas prescritas para {profile.displayName.split(' ')[0]}
          </h2>
          <span className="text-xs text-zinc-500 tabular-nums">
            {workouts.length} {workouts.length === 1 ? 'treino ativo' : 'treinos ativos'}
          </span>
        </div>

        {workouts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-zinc-200 p-8 text-center">
            <ClipboardList className="w-7 h-7 text-zinc-400 mx-auto mb-3" />
            <p className="font-display text-base font-semibold text-[#111317]">
              Nenhuma ficha montada ainda
            </p>
            <p className="text-sm text-zinc-500 max-w-md mx-auto mt-1 mb-5">
              Crie uma nova ficha (ex.: Treino A, B, C) ou carregue o programa inicial pronto para
              personalizar.
            </p>
            <button
              type="button"
              onClick={openCreateWorkout}
              className="min-h-[46px] px-5 rounded-xl bg-[#111317] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Criar primeira ficha
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {workouts.map((w) => (
              <div
                key={w.id}
                className="bg-white rounded-2xl border border-zinc-200/90 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-mono text-[#D94618]">
                        Treino {w.code} · {w.daySchedule}
                      </p>
                      <h3 className="font-display text-lg font-semibold text-[#111317] mt-0.5">
                        {w.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Editar ficha ${w.title}`}
                        onClick={() => openEditWorkout(w)}
                        className="min-w-[40px] min-h-[40px] rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 flex items-center justify-center cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Excluir ficha ${w.title}`}
                        onClick={() => handleDeleteWorkout(w.id)}
                        className="min-w-[40px] min-h-[40px] rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-zinc-500 mt-1.5">
                    {w.focus} · {w.estimatedMinutes} min · {DIFFICULTY_LABELS[w.difficulty]}
                  </p>
                </div>

                <div className="pt-3.5 border-t border-zinc-100 flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-zinc-700 tabular-nums">
                    {w.exerciseCount} {w.exerciseCount === 1 ? 'exercício' : 'exercícios'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedWorkoutId(w.id)}
                    className="min-h-[42px] px-4 rounded-xl bg-[#111317] hover:bg-[#1B1F26] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    Gerenciar exercícios
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Create / Edit Workout Plan Modal */}
      {showWorkoutForm && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowWorkoutForm(false)}
        >
          <div
            className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-6 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-zinc-300 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-xl font-semibold text-[#111317]">
                {editingWorkout ? 'Editar ficha de treino' : 'Montar nova ficha de treino'}
              </h3>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setShowWorkoutForm(false)}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveWorkout} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">Código</label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={wCode}
                    onChange={(e) => setWCode(e.target.value)}
                    placeholder="A"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm font-mono uppercase"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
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
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">Foco principal</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={wFocus}
                    onChange={(e) => setWFocus(e.target.value)}
                    placeholder="Ex.: Hipertrofia Superior"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Dias recomendados
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={wSchedule}
                    onChange={(e) => setWSchedule(e.target.value)}
                    placeholder="Ex.: Segunda e Quinta"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">Nível</label>
                  <select
                    value={wDifficulty}
                    onChange={(e) => setWDifficulty(e.target.value as DifficultyLevel)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm bg-white"
                  >
                    <option value="iniciante">Iniciante</option>
                    <option value="intermediario">Intermediário</option>
                    <option value="avancado">Avançado</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">Duração (min)</label>
                  <input
                    type="number"
                    required
                    min={10}
                    max={180}
                    value={wMinutes}
                    onChange={(e) => setWMinutes(Number(e.target.value) || 45)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">Capa visual</label>
                  <select
                    value={wCover}
                    onChange={(e) => setWCover(e.target.value as WorkoutCoverKey)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm bg-white"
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
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Personal responsável
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={wTrainer}
                  onChange={(e) => setWTrainer(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Orientações gerais do personal (opcional)
                </label>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={wNotes}
                  onChange={(e) => setWNotes(e.target.value)}
                  placeholder="Ex.: Aquecimento articular de 5 minutos e controle na descida..."
                  className="w-full p-3.5 rounded-xl border border-zinc-200 text-sm"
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
