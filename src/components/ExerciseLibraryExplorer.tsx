import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  FolderPlus,
  Layers,
  ListPlus,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  EXERCISE_CLASSES,
  EXERCISE_CLASS_MAP,
  EXPANDED_EXERCISE_LIBRARY,
  type ExerciseClassId,
  type ExerciseEquipment,
  type LibraryExercise,
} from '../data/exerciseLibrary';
import {
  addExercisesToWorkoutPlan,
  createCustomWorkoutWithExercises,
  type ExerciseDraftInput,
} from '../lib/gymService';
import {
  DIFFICULTY_LABELS,
  type DifficultyLevel,
  type WorkoutCoverKey,
  type WorkoutPlan,
} from '../types/gym';
import { ExerciseMediaViewer } from './ExerciseMediaViewer';

interface EditableSelectedExercise extends ExerciseDraftInput {
  libraryId: string;
  classId: ExerciseClassId;
  exerciseType: string;
}

interface ExerciseLibraryExplorerProps {
  uid: string;
  workouts: WorkoutPlan[];
  mode: 'builder' | 'picker';
  targetWorkout?: WorkoutPlan | null;
  onWorkoutCreated?: (workoutId: string, summaryMessage: string) => void;
  onExercisesAdded?: (workoutId: string, addedCount: number, summaryMessage: string) => void;
  onQuickCustomizeSingle?: (exercise: LibraryExercise) => void;
  onClosePicker?: () => void;
}

const EQUIPMENTS: ExerciseEquipment[] = [
  'Barra',
  'Halteres',
  'Máquina',
  'Polia',
  'Peso Corporal',
  'Kettlebell',
  'Cardio',
];

const DIFFICULTIES: { id: DifficultyLevel; label: string }[] = [
  { id: 'iniciante', label: 'Iniciante' },
  { id: 'intermediario', label: 'Intermediário' },
  { id: 'avancado', label: 'Avançado' },
];

const COVER_OPTIONS: { key: WorkoutCoverKey; label: string }[] = [
  { key: 'upper', label: 'Superiores / Supino' },
  { key: 'lower', label: 'Pernas / Rack' },
  { key: 'back', label: 'Costas / Halteres' },
  { key: 'hero', label: 'Estúdio Geral' },
];

function inferDefaultCover(items: EditableSelectedExercise[]): WorkoutCoverKey {
  if (items.length === 0) return 'upper';
  const counts: Record<WorkoutCoverKey, number> = { upper: 0, lower: 0, back: 0, hero: 0 };
  items.forEach((item) => {
    const cover = EXERCISE_CLASS_MAP[item.classId]?.coverKey || 'upper';
    counts[cover] += 1;
  });
  return (Object.keys(counts) as WorkoutCoverKey[]).sort((a, b) => counts[b] - counts[a])[0];
}

function inferDefaultTitle(items: EditableSelectedExercise[]): string {
  if (items.length === 0) return 'Treino Personalizado';
  const uniqueNames: string[] = [];
  items.forEach((item) => {
    const meta = EXERCISE_CLASS_MAP[item.classId];
    if (meta && !uniqueNames.includes(meta.shortName)) {
      uniqueNames.push(meta.shortName);
    }
  });
  if (uniqueNames.length === 1) return `Treino de ${uniqueNames[0]}`;
  if (uniqueNames.length === 2) return `${uniqueNames[0]} e ${uniqueNames[1]}`;
  return `${uniqueNames.slice(0, 2).join(', ')} e ${uniqueNames[2]}`;
}

export function ExerciseLibraryExplorer({
  uid,
  workouts,
  mode,
  targetWorkout = null,
  onWorkoutCreated,
  onExercisesAdded,
  onQuickCustomizeSingle,
  onClosePicker,
}: ExerciseLibraryExplorerProps) {
  // Multi-select classes & nested types within selected classes
  const [selectedClasses, setSelectedClasses] = useState<ExerciseClassId[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [equipmentFilter, setEquipmentFilter] = useState<ExerciseEquipment | 'all'>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyLevel | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedExerciseId, setExpandedExerciseId] = useState<string | null>(null);

  // Selected exercises basket (editable sets/reps/weight/order)
  const [selectedItems, setSelectedItems] = useState<EditableSelectedExercise[]>([]);

  // Action modal state: 'create' (Montar novo treino) | 'append' (Acrescentar em treino pronto) | null
  const [actionModal, setActionModal] = useState<'create' | 'append' | null>(null);
  const [appendTargetId, setAppendTargetId] = useState<string>(
    targetWorkout?.id || workouts[0]?.id || '',
  );
  const [savingAction, setSavingAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // New workout form fields
  const [newCode, setNewCode] = useState('A');
  const [newTitle, setNewTitle] = useState('');
  const [newFocus, setNewFocus] = useState('');
  const [newSchedule, setNewSchedule] = useState('');
  const [newDifficulty, setNewDifficulty] = useState<DifficultyLevel>('intermediario');
  const [newMinutes, setNewMinutes] = useState(45);
  const [newCover, setNewCover] = useState<WorkoutCoverKey>('upper');
  const [newNotes, setNewNotes] = useState('');

  // Exercise counts per class
  const countByClass = useMemo(() => {
    const map: Record<ExerciseClassId, number> = {
      peito: 0,
      costas: 0,
      pernas: 0,
      gluteos: 0,
      ombros: 0,
      bracos: 0,
      core: 0,
      cardio: 0,
      funcional: 0,
    };
    EXPANDED_EXERCISE_LIBRARY.forEach((ex) => {
      map[ex.classId] += 1;
    });
    return map;
  }, []);

  // Available exercise types inside the currently selected classes
  const availableTypes = useMemo(() => {
    const sourceClasses =
      selectedClasses.length > 0
        ? EXERCISE_CLASSES.filter((c) => selectedClasses.includes(c.id))
        : [];
    const entries: { classId: ExerciseClassId; className: string; typeName: string; count: number }[] =
      [];
    sourceClasses.forEach((cls) => {
      cls.types.forEach((typeName) => {
        const count = EXPANDED_EXERCISE_LIBRARY.filter(
          (ex) => ex.classId === cls.id && ex.exerciseType === typeName,
        ).length;
        if (count > 0) {
          entries.push({
            classId: cls.id,
            className: cls.shortName,
            typeName,
            count,
          });
        }
      });
    });
    return entries;
  }, [selectedClasses]);

  const toggleClass = (classId: ExerciseClassId) => {
    setSelectedClasses((prev) => {
      const next = prev.includes(classId)
        ? prev.filter((id) => id !== classId)
        : [...prev, classId];
      // Prune any selected types that no longer belong to the active classes
      if (next.length === 0) {
        setSelectedTypes([]);
      } else {
        const allowedTypeKeys = new Set(
          EXERCISE_CLASSES.filter((c) => next.includes(c.id)).flatMap((c) =>
            c.types.map((t) => `${c.id}::${t}`),
          ),
        );
        setSelectedTypes((prevTypes) => prevTypes.filter((k) => allowedTypeKeys.has(k)));
      }
      return next;
    });
  };

  const toggleType = (classId: ExerciseClassId, typeName: string) => {
    const key = `${classId}::${typeName}`;
    setSelectedTypes((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  // Filtered exercise catalog
  const filteredExercises = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EXPANDED_EXERCISE_LIBRARY.filter((ex) => {
      if (selectedClasses.length > 0 && !selectedClasses.includes(ex.classId)) {
        return false;
      }
      if (selectedTypes.length > 0 && !selectedTypes.includes(`${ex.classId}::${ex.exerciseType}`)) {
        return false;
      }
      if (equipmentFilter !== 'all' && ex.equipment !== equipmentFilter) {
        return false;
      }
      if (difficultyFilter !== 'all' && ex.difficulty !== difficultyFilter) {
        return false;
      }
      if (q) {
        const classMeta = EXERCISE_CLASS_MAP[ex.classId];
        const haystack = [
          ex.name,
          ex.muscleGroup,
          ex.exerciseType,
          ex.equipment,
          classMeta?.name || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [selectedClasses, selectedTypes, equipmentFilter, difficultyFilter, searchQuery]);

  const selectedIdSet = useMemo(
    () => new Set(selectedItems.map((i) => i.libraryId)),
    [selectedItems],
  );

  const toggleSelectExercise = (ex: LibraryExercise) => {
    setSelectedItems((prev) => {
      if (prev.some((item) => item.libraryId === ex.id)) {
        return prev.filter((item) => item.libraryId !== ex.id);
      }
      return [
        ...prev,
        {
          libraryId: ex.id,
          classId: ex.classId,
          exerciseType: ex.exerciseType,
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          sets: ex.sets,
          reps: ex.reps,
          idealWeightKg: ex.idealWeightKg,
          restSeconds: ex.restSeconds,
          howTo: ex.howTo,
          postureTip: ex.postureTip,
        },
      ];
    });
  };

  const updateSelectedItem = (
    libraryId: string,
    patch: Partial<Pick<EditableSelectedExercise, 'sets' | 'reps' | 'idealWeightKg' | 'restSeconds'>>,
  ) => {
    setSelectedItems((prev) =>
      prev.map((item) => (item.libraryId === libraryId ? { ...item, ...patch } : item)),
    );
  };

  const moveSelectedItem = (index: number, direction: -1 | 1) => {
    setSelectedItems((prev) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIndex, 0, moved);
      return copy;
    });
  };

  const removeSelectedItem = (libraryId: string) => {
    setSelectedItems((prev) => prev.filter((i) => i.libraryId !== libraryId));
  };

  const openCreateWorkoutDrawer = () => {
    const nextLetter = String.fromCharCode(65 + Math.min(workouts.length, 25));
    const suggestedTitle = inferDefaultTitle(selectedItems);
    const uniqueTypes = Array.from(new Set(selectedItems.map((i) => i.exerciseType))).slice(0, 3);
    setNewCode(nextLetter);
    setNewTitle(suggestedTitle);
    setNewFocus(uniqueTypes.join(' · ') || 'Treino Personalizado');
    setNewSchedule(`Rodízio ${nextLetter}`);
    setNewDifficulty('intermediario');
    setNewMinutes(Math.min(120, Math.max(25, selectedItems.length * 8 + 10)));
    setNewCover(inferDefaultCover(selectedItems));
    setNewNotes('');
    setActionError(null);
    setActionModal('create');
  };

  const openAppendWorkoutDrawer = () => {
    setAppendTargetId(targetWorkout?.id || workouts[0]?.id || '');
    setActionError(null);
    setActionModal('append');
  };

  const handleConfirmCreateWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedItems.length === 0 || savingAction) return;
    setActionError(null);
    setSavingAction(true);
    try {
      const workoutId = await createCustomWorkoutWithExercises(
        uid,
        {
          title: newTitle.trim() || 'Treino Personalizado',
          code: newCode.trim() || 'A',
          focus: newFocus.trim() || 'Treino Personalizado',
          daySchedule: newSchedule.trim() || `Rodízio ${newCode.trim() || 'A'}`,
          trainerName: 'Biblioteca · ForjaFit',
          notes: newNotes.trim(),
          coverKey: newCover,
          estimatedMinutes: newMinutes,
          difficulty: newDifficulty,
          orderIndex: workouts.length,
        },
        selectedItems,
      );
      const count = selectedItems.length;
      setSelectedItems([]);
      setActionModal(null);
      onWorkoutCreated?.(
        workoutId,
        `Treino ${newCode.toUpperCase()} criado com ${count} ${count === 1 ? 'exercício' : 'exercícios'} da biblioteca!`,
      );
    } catch {
      setActionError('Não foi possível salvar o novo treino agora. Tente novamente.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleConfirmAppendToWorkout = async (explicitWorkoutId?: string) => {
    const targetId = explicitWorkoutId || targetWorkout?.id || appendTargetId;
    const chosenWorkout =
      (targetWorkout && targetWorkout.id === targetId ? targetWorkout : null) ||
      workouts.find((w) => w.id === targetId);
    if (!chosenWorkout || selectedItems.length === 0 || savingAction) return;

    setActionError(null);
    setSavingAction(true);
    try {
      const added = await addExercisesToWorkoutPlan(
        uid,
        chosenWorkout.id,
        selectedItems,
        chosenWorkout.exerciseCount,
      );
      if (added === 0) {
        setActionError('Esta ficha já atingiu o limite máximo de 30 exercícios.');
        return;
      }
      setSelectedItems([]);
      setActionModal(null);
      onExercisesAdded?.(
        chosenWorkout.id,
        added,
        `${added} ${added === 1 ? 'exercício acrescentado' : 'exercícios acrescentados'} ao Treino ${chosenWorkout.code}!`,
      );
    } catch {
      setActionError('Não foi possível acrescentar os exercícios agora. Tente novamente.');
    } finally {
      setSavingAction(false);
    }
  };

  const hasAnyFilter =
    selectedClasses.length > 0 ||
    selectedTypes.length > 0 ||
    equipmentFilter !== 'all' ||
    difficultyFilter !== 'all' ||
    searchQuery.trim().length > 0;

  return (
    <div className="space-y-5">
      {/* Intro / Stats Strip */}
      <div className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100">
                {mode === 'picker' && targetWorkout
                  ? `Acrescentar ao Treino ${targetWorkout.code} · ${targetWorkout.title}`
                  : 'Biblioteca de exercícios por classes'}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                {EXPANDED_EXERCISE_LIBRARY.length} exercícios · {EXERCISE_CLASSES.length} classes ·
                Selecione uma ou mais classes para explorar os tipos e montar seu treino.
              </p>
            </div>
          </div>

          {hasAnyFilter && (
            <button
              type="button"
              onClick={() => {
                setSelectedClasses([]);
                setSelectedTypes([]);
                setEquipmentFilter('all');
                setDifficultyFilter('all');
                setSearchQuery('');
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              Limpar filtros
            </button>
          )}
        </div>

        {/* STEP 1: CLASSES SELECTOR */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#D94618]" />
              <span>1. Escolha as classes de treino</span>
            </p>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
              {selectedClasses.length === 0
                ? 'Mostrando todas'
                : `${selectedClasses.length} ${selectedClasses.length === 1 ? 'classe selecionada' : 'classes selecionadas'}`}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {EXERCISE_CLASSES.map((cls) => {
              const active = selectedClasses.includes(cls.id);
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => toggleClass(cls.id)}
                  className={`min-h-[60px] p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                    active
                      ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] border-[#111317] dark:border-zinc-100 shadow-xs'
                      : 'bg-zinc-50 dark:bg-[#1B1F29] text-[#111317] dark:text-zinc-100 border-zinc-200/90 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">{cls.name}</span>
                    {active ? (
                      <Check className="w-3.5 h-3.5 text-[#D94618] shrink-0" />
                    ) : (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: cls.accentHex }}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <p
                    className={`text-[11px] font-mono tabular-nums ${
                      active
                        ? 'text-zinc-300 dark:text-zinc-600'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {countByClass[cls.id]} exercícios · {cls.types.length} tipos
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* STEP 2: EXERCISE TYPES INSIDE SELECTED CLASSES */}
        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100 flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>2. Tipos de exercícios dentro das classes selecionadas</span>
            </p>
            {selectedTypes.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedTypes([])}
                className="text-[11px] font-medium text-[#D94618] hover:underline cursor-pointer"
              >
                Ver todos os tipos
              </button>
            )}
          </div>

          {selectedClasses.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Toque em uma ou mais classes acima (ex.: Peitoral, Pernas, Glúteos ou Costas) para filtrar pelos tipos específicos de cada classe.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {availableTypes.map((item) => {
                const key = `${item.classId}::${item.typeName}`;
                const active = selectedTypes.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleType(item.classId, item.typeName)}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#0D9488] text-white border-[#0D9488]'
                        : 'bg-white dark:bg-[#1B1F29] text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                    <span>
                      {selectedClasses.length > 1
                        ? `${item.className}: ${item.typeName}`
                        : item.typeName}
                    </span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        active ? 'text-teal-100' : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                    >
                      ({item.count})
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Search + Equipment + Difficulty Toolbar */}
        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nome, músculo ou equipamento..."
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200 dark:border-zinc-700 text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#D94618]/25 focus:border-[#D94618]"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Filtrar por equipamento"
              value={equipmentFilter}
              onChange={(e) => setEquipmentFilter(e.target.value as ExerciseEquipment | 'all')}
              className="w-full min-h-[44px] px-3 rounded-xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200 dark:border-zinc-700 text-xs sm:text-sm text-[#111317] dark:text-zinc-100"
            >
              <option value="all">Todos equipamentos</option>
              {EQUIPMENTS.map((eq) => (
                <option key={eq} value={eq}>
                  {eq}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Filtrar por nível"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value as DifficultyLevel | 'all')}
              className="w-full min-h-[44px] px-3 rounded-xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200 dark:border-zinc-700 text-xs sm:text-sm text-[#111317] dark:text-zinc-100"
            >
              <option value="all">Todos os níveis</option>
              {DIFFICULTIES.map((diff) => (
                <option key={diff.id} value={diff.id}>
                  {diff.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Results Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400 tabular-nums">
          Exibindo <span className="font-semibold text-[#111317] dark:text-zinc-100">{filteredExercises.length}</span>{' '}
          {filteredExercises.length === 1 ? 'exercício' : 'exercícios'}
        </p>
        {selectedItems.length > 0 && (
          <p className="text-xs font-semibold text-[#D94618] tabular-nums">
            {selectedItems.length}{' '}
            {selectedItems.length === 1 ? 'selecionado para o treino' : 'selecionados para o treino'}
          </p>
        )}
      </div>

      {/* Exercise Catalog List */}
      {filteredExercises.length === 0 ? (
        <div className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-8 text-center space-y-2">
          <Dumbbell className="w-7 h-7 text-zinc-400 dark:text-zinc-500 mx-auto" />
          <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
            Nenhum exercício encontrado com esses filtros
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Tente remover o filtro de equipamento, nível ou limpar a busca.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pb-24">
          {filteredExercises.map((ex) => {
            const isSelected = selectedIdSet.has(ex.id);
            const isExpanded = expandedExerciseId === ex.id;
            const classMeta = EXERCISE_CLASS_MAP[ex.classId];

            return (
              <article
                key={ex.id}
                className={`rounded-2xl border p-4 sm:p-5 transition-colors flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'bg-orange-50/50 dark:bg-[#D94618]/10 border-[#D94618]'
                    : 'bg-white dark:bg-[#14171E] border-zinc-200/90 dark:border-zinc-800'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <ExerciseMediaViewer
                      variant="thumbnail"
                      exerciseName={ex.name}
                      muscleGroup={ex.muscleGroup}
                      libraryId={ex.id}
                      classId={ex.classId}
                      onThumbnailClick={() => setExpandedExerciseId(isExpanded ? null : ex.id)}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        <span className="font-semibold" style={{ color: classMeta?.accentHex }}>
                          {classMeta?.name}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{ex.exerciseType}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{ex.equipment}</span>
                      </p>

                      <h3 className="font-display text-sm sm:text-base font-semibold text-[#111317] dark:text-zinc-100 leading-snug">
                        {ex.name}
                      </h3>

                      <p className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                        {ex.muscleGroup} · {DIFFICULTY_LABELS[ex.difficulty]} ·{' '}
                        <span className="font-mono font-semibold text-[#111317] dark:text-zinc-200">
                          {ex.sets}x{ex.reps}
                        </span>{' '}
                        · {ex.idealWeightKg > 0 ? `${ex.idealWeightKg} kg` : 'Peso corporal'} ·{' '}
                        {ex.restSeconds}s
                      </p>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-3 border-t border-zinc-200/70 dark:border-zinc-800 space-y-3 text-xs">
                      <ExerciseMediaViewer
                        variant="player"
                        exerciseName={ex.name}
                        muscleGroup={ex.muscleGroup}
                        libraryId={ex.id}
                        classId={ex.classId}
                      />
                      <div className="space-y-1.5">
                        <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">{ex.howTo}</p>
                        {ex.postureTip && (
                          <p className="text-teal-800 dark:text-teal-300">
                            Dica técnica: {ex.postureTip}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedExerciseId(isExpanded ? null : ex.id)}
                      className="min-h-[40px] px-2.5 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      {isExpanded ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          Ocultar
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          Demonstração
                        </>
                      )}
                    </button>

                    {mode === 'picker' && onQuickCustomizeSingle && (
                      <button
                        type="button"
                        onClick={() => onQuickCustomizeSingle(ex)}
                        className="min-h-[40px] px-2.5 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                      >
                        Editar antes
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleSelectExercise(ex)}
                    className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#D94618] text-white hover:bg-[#BF3B12]'
                        : 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] hover:bg-[#1B1F26] dark:hover:bg-white'
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Selecionado
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        Selecionar
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Floating Sticky Selection Action Dock */}
      {selectedItems.length > 0 && (
        <div
          className={`${
            mode === 'picker'
              ? 'sticky bottom-0 z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#14171E]/95 backdrop-blur-md'
              : 'fixed bottom-[72px] lg:bottom-6 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-24px)] max-w-3xl rounded-2xl border border-zinc-800 bg-[#111317] dark:bg-[#1B1F29] text-white shadow-2xl px-4 py-3'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center justify-between sm:justify-start gap-3">
              <div>
                <p
                  className={`text-xs sm:text-sm font-semibold tabular-nums ${
                    mode === 'picker' ? 'text-[#111317] dark:text-zinc-100' : 'text-white'
                  }`}
                >
                  {selectedItems.length}{' '}
                  {selectedItems.length === 1
                    ? 'exercício selecionado'
                    : 'exercícios selecionados'}
                </p>
                <p
                  className={`text-[11px] truncate max-w-[240px] sm:max-w-xs ${
                    mode === 'picker'
                      ? 'text-zinc-500 dark:text-zinc-400'
                      : 'text-zinc-300'
                  }`}
                >
                  {selectedItems.map((i) => i.name).join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItems([])}
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                  mode === 'picker'
                    ? 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    : 'text-zinc-300 hover:bg-white/10'
                }`}
              >
                Limpar
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {mode === 'picker' && targetWorkout ? (
                <button
                  type="button"
                  disabled={savingAction}
                  onClick={() => handleConfirmAppendToWorkout(targetWorkout.id)}
                  className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {savingAction ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ListPlus className="w-4 h-4" />
                  )}
                  {savingAction
                    ? 'Acrescentando...'
                    : `Acrescentar ao Treino ${targetWorkout.code}`}
                </button>
              ) : (
                <>
                  {workouts.length > 0 && (
                    <button
                      type="button"
                      onClick={openAppendWorkoutDrawer}
                      className="flex-1 sm:flex-none min-h-[44px] px-3.5 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <ListPlus className="w-4 h-4 text-[#5EEAD4]" />
                      Acrescentar em treino
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openCreateWorkoutDrawer}
                    className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <FolderPlus className="w-4 h-4" />
                    Montar novo treino
                  </button>
                </>
              )}
            </div>
          </div>

          {actionError && mode === 'picker' && (
            <p className="mt-2 text-xs text-red-600 dark:text-red-400">{actionError}</p>
          )}
        </div>
      )}

      {/* Modal 1: Montar Novo Treino com os Exercícios Selecionados */}
      {actionModal === 'create' && (
        <div
          className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActionModal(null)}
        >
          <div
            className="w-full sm:max-w-2xl bg-white dark:bg-[#14171E] border border-transparent dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[92dvh] overflow-y-auto pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#111317] dark:text-zinc-100">
                  Montar novo treino
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  Revise a ficha e ajuste séries, repetições ou carga ideal dos {selectedItems.length}{' '}
                  exercícios escolhidos.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setActionModal(null)}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmCreateWorkout} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Código
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm font-mono uppercase text-[#111317] dark:text-zinc-100"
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
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Foco
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={newFocus}
                    onChange={(e) => setNewFocus(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Etiqueta de rodízio
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={newSchedule}
                    onChange={(e) => setNewSchedule(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Nível
                  </label>
                  <select
                    value={newDifficulty}
                    onChange={(e) => setNewDifficulty(e.target.value as DifficultyLevel)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100"
                  >
                    <option value="iniciante">Iniciante</option>
                    <option value="intermediario">Intermediário</option>
                    <option value="avancado">Avançado</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Duração (min)
                  </label>
                  <input
                    type="number"
                    required
                    min={10}
                    max={180}
                    value={newMinutes}
                    onChange={(e) => setNewMinutes(Number(e.target.value) || 45)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm font-mono tabular-nums text-[#111317] dark:text-zinc-100"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Capa
                  </label>
                  <select
                    value={newCover}
                    onChange={(e) => setNewCover(e.target.value as WorkoutCoverKey)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100"
                  >
                    {COVER_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Orientações (opcional)
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Ex.: Aquecimento de 5 min antes de iniciar..."
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100"
                />
              </div>

              {/* Editable Exercise Order & Targets */}
              <div className="space-y-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100">
                  Exercícios incluídos ({selectedItems.length})
                </p>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {selectedItems.map((item, idx) => (
                    <div
                      key={item.libraryId}
                      className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100 truncate">
                          <span className="font-mono text-[#D94618] mr-1.5">
                            {String(idx + 1).padStart(2, '0')}.
                          </span>
                          {item.name}
                        </p>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label="Mover para cima"
                            disabled={idx === 0}
                            onClick={() => moveSelectedItem(idx, -1)}
                            className="w-8 h-8 rounded-lg bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Mover para baixo"
                            disabled={idx === selectedItems.length - 1}
                            onClick={() => moveSelectedItem(idx, 1)}
                            className="w-8 h-8 rounded-lg bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Remover exercício"
                            onClick={() => removeSelectedItem(item.libraryId)}
                            className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-0.5">
                            Séries
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={15}
                            value={item.sets}
                            onChange={(e) =>
                              updateSelectedItem(item.libraryId, {
                                sets: Number(e.target.value) || 3,
                              })
                            }
                            className="w-full h-9 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#14171E] text-xs font-mono tabular-nums text-[#111317] dark:text-zinc-100"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-0.5">
                            Reps / Tempo
                          </label>
                          <input
                            type="text"
                            maxLength={24}
                            value={item.reps}
                            onChange={(e) =>
                              updateSelectedItem(item.libraryId, { reps: e.target.value })
                            }
                            className="w-full h-9 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#14171E] text-xs font-mono text-[#111317] dark:text-zinc-100"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-0.5">
                            Peso (kg)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={500}
                            step={0.5}
                            value={item.idealWeightKg}
                            onChange={(e) =>
                              updateSelectedItem(item.libraryId, {
                                idealWeightKg: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full h-9 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#14171E] text-xs font-mono tabular-nums text-[#111317] dark:text-zinc-100"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {actionError && (
                <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-xl px-3.5 py-2.5">
                  {actionError}
                </p>
              )}

              <button
                type="submit"
                disabled={savingAction || selectedItems.length === 0}
                className="w-full min-h-[48px] rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {savingAction ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                {savingAction
                  ? 'Criando treino...'
                  : `Salvar Treino ${newCode.toUpperCase()} (${selectedItems.length} exercícios)`}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Acrescentar em um Treino Pronto */}
      {actionModal === 'append' && (
        <div
          className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActionModal(null)}
        >
          <div
            className="w-full sm:max-w-lg bg-white dark:bg-[#14171E] border border-transparent dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[90dvh] overflow-y-auto pb-safe space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-2 sm:hidden" />
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#111317] dark:text-zinc-100">
                  Acrescentar em um treino pronto
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  Escolha qual ficha vai receber os {selectedItems.length}{' '}
                  {selectedItems.length === 1 ? 'exercício selecionado' : 'exercícios selecionados'}.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setActionModal(null)}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              {workouts.map((w) => {
                const selected = appendTargetId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setAppendTargetId(w.id)}
                    className={`w-full p-3.5 rounded-2xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                      selected
                        ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] border-[#111317] dark:border-zinc-100'
                        : 'bg-zinc-50 dark:bg-[#1B1F29] text-[#111317] dark:text-zinc-100 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-[11px] font-mono ${
                          selected ? 'text-[#D94618]' : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        Treino {w.code} · {w.exerciseCount} exercícios atuais
                      </p>
                      <p className="text-sm font-semibold truncate mt-0.5">{w.title}</p>
                    </div>
                    {selected && <Check className="w-4 h-4 text-[#0D9488] shrink-0" />}
                  </button>
                );
              })}
            </div>

            {actionError && (
              <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-xl px-3.5 py-2.5">
                {actionError}
              </p>
            )}

            <button
              type="button"
              disabled={!appendTargetId || savingAction}
              onClick={() => handleConfirmAppendToWorkout(appendTargetId)}
              className="w-full min-h-[48px] rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {savingAction ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ListPlus className="w-4 h-4" />
              )}
              {savingAction
                ? 'Acrescentando...'
                : `Acrescentar ${selectedItems.length} ${selectedItems.length === 1 ? 'exercício' : 'exercícios'}`}
            </button>
          </div>
        </div>
      )}

      {/* Optional close action when in picker mode with nothing selected */}
      {mode === 'picker' && onClosePicker && selectedItems.length === 0 && (
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClosePicker}
            className="min-h-[42px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
          >
            Fechar biblioteca
          </button>
        </div>
      )}
    </div>
  );
}
