import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  BLUEPRINT_LIMITS,
  type AthleteProfile,
  type BodyMetric,
  type DifficultyLevel,
  type FeelingType,
  type Friendship,
  type GeneratedWorkoutDraft,
  type GoalType,
  type ReassessmentMonths,
  type SeasonInfo,
  type SeasonLeaderboardEntry,
  type SeasonLevelDef,
  type SeasonLevelNumber,
  type SeasonProgressInfo,
  type UserProfile,
  type WorkoutCoverKey,
  type WorkoutExercise,
  type WorkoutLog,
  type WorkoutPlan,
} from '../types/gym';
import { STARTER_WORKOUTS } from '../data/starterProgram';

function clampString(value: string, maxLength: number, fallback = ''): string {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLength);
}

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function getTodayDateKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateKeyBr(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatShortDateBr(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}`;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const displayName = clampString(
      user.displayName || user.email?.split('@')[0] || 'Atleta',
      BLUEPRINT_LIMITS.displayNameMax,
      'Atleta',
    );
    const email = clampString(
      user.email || 'usuario@forjafit.app',
      BLUEPRINT_LIMITS.emailMax,
      'usuario@forjafit.app',
    );

    const payload = {
      uid: user.uid,
      displayName,
      email,
      goal: 'hipertrofia' as GoalType,
      weeklyGoalDays: 4,
      heightCm: 175,
      age: 26,
      trainerName: 'Personal IA · ForjaFit',
      trainerCref: '',
      reassessmentMonths: 3 as ReassessmentMonths,
      starterSeeded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, payload);
    const createdSnap = await getDoc(ref);
    return (
      (createdSnap.data() as UserProfile) || {
        ...payload,
        createdAt: undefined,
        updatedAt: undefined,
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    goal: GoalType;
    weeklyGoalDays: number;
    heightCm: number;
    age: number;
    reassessmentMonths?: ReassessmentMonths;
  },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const safeMonths: ReassessmentMonths =
      updates.reassessmentMonths === 1 || updates.reassessmentMonths === 6 ? updates.reassessmentMonths : 3;
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampString(updates.displayName, BLUEPRINT_LIMITS.displayNameMax, 'Atleta'),
      goal: updates.goal,
      weeklyGoalDays: Math.round(clampNumber(updates.weeklyGoalDays, 1, 7, 4)),
      heightCm: Number(clampNumber(updates.heightCm, 100, 250, 175).toFixed(1)),
      age: Math.round(clampNumber(updates.age, 12, 100, 26)),
      reassessmentMonths: safeMonths,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateReassessmentMonths(
  uid: string,
  months: ReassessmentMonths,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const safeMonths: ReassessmentMonths = months === 1 || months === 6 ? months : 3;
    await updateDoc(doc(db, 'users', uid), {
      reassessmentMonths: safeMonths,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveUserAvatar(uid: string, photoDataUrl: string): Promise<void> {
  const path = `users/${uid}/avatar/profile`;
  const clean = photoDataUrl.trim();
  if (clean.length > BLUEPRINT_LIMITS.avatarDataUrlMax) {
    throw new Error('A imagem excede o limite permitido após compressão. Tente outra foto.');
  }
  if (clean !== '' && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(clean)) {
    throw new Error('Formato de imagem inválido. Escolha um arquivo JPG, PNG ou WebP.');
  }
  try {
    await setDoc(doc(db, 'users', uid, 'avatar', 'profile'), {
      ownerId: uid,
      photoDataUrl: clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeUserAvatar(uid: string): Promise<void> {
  const path = `users/${uid}/avatar/profile`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'avatar', 'profile'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedStarterProgram(uid: string, trainerName = 'Personal IA · ForjaFit'): Promise<void> {
  const safeTrainer = clampString(trainerName, BLUEPRINT_LIMITS.trainerNameMax, 'Personal IA · ForjaFit');
  const workoutsBasePath = `users/${uid}/workouts`;

  try {
    const workoutBatch = writeBatch(db);
    const createdPlans: { workoutId: string; templateIndex: number }[] = [];

    STARTER_WORKOUTS.forEach((template, idx) => {
      const workoutId = makeDocId(`treino_${template.code.toLowerCase()}`);
      createdPlans.push({ workoutId, templateIndex: idx });
      workoutBatch.set(doc(db, 'users', uid, 'workouts', workoutId), {
        ownerId: uid,
        title: clampString(template.title, BLUEPRINT_LIMITS.workoutTitleMax, 'Treino'),
        code: clampString(template.code, BLUEPRINT_LIMITS.workoutCodeMax, 'A'),
        focus: clampString(template.focus, BLUEPRINT_LIMITS.workoutFocusMax, 'Força'),
        daySchedule: clampString(template.daySchedule, BLUEPRINT_LIMITS.workoutScheduleMax, 'Rodízio'),
        trainerName: safeTrainer,
        notes: clampString(template.notes, BLUEPRINT_LIMITS.workoutNotesMax, ''),
        coverKey: template.coverKey,
        estimatedMinutes: template.estimatedMinutes,
        difficulty: template.difficulty,
        orderIndex: idx,
        exerciseCount: template.exercises.length,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await workoutBatch.commit();

    const exerciseBatch = writeBatch(db);
    for (const item of createdPlans) {
      const template = STARTER_WORKOUTS[item.templateIndex];
      template.exercises.forEach((ex, exIdx) => {
        const exerciseId = makeDocId(`ex_${exIdx + 1}`);
        exerciseBatch.set(doc(db, 'users', uid, 'workouts', item.workoutId, 'exercises', exerciseId), {
          ownerId: uid,
          workoutId: item.workoutId,
          name: clampString(ex.name, BLUEPRINT_LIMITS.exerciseNameMax, 'Exercício'),
          muscleGroup: clampString(ex.muscleGroup, BLUEPRINT_LIMITS.muscleGroupMax, 'Geral'),
          sets: Math.round(clampNumber(ex.sets, 1, 15, 3)),
          reps: clampString(ex.reps, BLUEPRINT_LIMITS.repsMax, '10-12'),
          idealWeightKg: Number(clampNumber(ex.idealWeightKg, 0, 500, 10).toFixed(1)),
          restSeconds: Math.round(clampNumber(ex.restSeconds, 15, 300, 60)),
          howTo: clampString(ex.howTo, BLUEPRINT_LIMITS.howToMax, 'Execute o movimento de forma controlada.'),
          postureTip: clampString(ex.postureTip, BLUEPRINT_LIMITS.postureTipMax, ''),
          orderIndex: exIdx,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }
    await exerciseBatch.commit();

    await updateDoc(doc(db, 'users', uid), {
      starterSeeded: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, workoutsBasePath);
  }
}

export async function saveGeneratedWorkoutProgram(
  uid: string,
  generatedWorkouts: GeneratedWorkoutDraft[],
  options: { replaceExisting: boolean; existingWorkouts: WorkoutPlan[] },
): Promise<void> {
  const workoutsBasePath = `users/${uid}/workouts`;
  try {
    if (options.replaceExisting && options.existingWorkouts.length > 0) {
      for (const oldWorkout of options.existingWorkouts) {
        await deleteWorkoutPlan(uid, oldWorkout.id);
      }
    }

    const baseOrder = options.replaceExisting ? 0 : options.existingWorkouts.length;

    // Phase 1: Commit parent workout plans first so hasParentWorkout() succeeds for exercises
    const workoutBatch = writeBatch(db);
    const createdPlans: { workoutId: string; draft: GeneratedWorkoutDraft }[] = [];

    generatedWorkouts.slice(0, 6).forEach((draft, idx) => {
      const code = clampString(draft.code, BLUEPRINT_LIMITS.workoutCodeMax, String.fromCharCode(65 + idx)).toUpperCase();
      const workoutId = makeDocId(`ia_${code.toLowerCase()}`);
      createdPlans.push({ workoutId, draft });
      workoutBatch.set(doc(db, 'users', uid, 'workouts', workoutId), {
        ownerId: uid,
        title: clampString(draft.title, BLUEPRINT_LIMITS.workoutTitleMax, `Treino ${code}`),
        code,
        focus: clampString(draft.focus, BLUEPRINT_LIMITS.workoutFocusMax, 'Treino Personalizado'),
        daySchedule: clampString(draft.daySchedule, BLUEPRINT_LIMITS.workoutScheduleMax, `Rodízio ${code}`),
        trainerName: 'Personal IA · ForjaFit',
        notes: clampString(draft.notes, BLUEPRINT_LIMITS.workoutNotesMax, ''),
        coverKey: draft.coverKey,
        estimatedMinutes: Math.round(clampNumber(draft.estimatedMinutes, 10, 180, 45)),
        difficulty: draft.difficulty,
        orderIndex: Math.min(100, baseOrder + idx),
        exerciseCount: Math.min(30, draft.exercises.length),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await workoutBatch.commit();

    // Phase 2: Commit child exercises under each created workout
    const exerciseBatch = writeBatch(db);
    for (const item of createdPlans) {
      item.draft.exercises.slice(0, 15).forEach((ex, exIdx) => {
        const exerciseId = makeDocId(`ex_${exIdx + 1}`);
        exerciseBatch.set(doc(db, 'users', uid, 'workouts', item.workoutId, 'exercises', exerciseId), {
          ownerId: uid,
          workoutId: item.workoutId,
          name: clampString(ex.name, BLUEPRINT_LIMITS.exerciseNameMax, 'Exercício'),
          muscleGroup: clampString(ex.muscleGroup, BLUEPRINT_LIMITS.muscleGroupMax, 'Geral'),
          sets: Math.round(clampNumber(ex.sets, 1, 15, 3)),
          reps: clampString(ex.reps, BLUEPRINT_LIMITS.repsMax, '10-12'),
          idealWeightKg: Number(clampNumber(ex.idealWeightKg, 0, 500, 0).toFixed(1)),
          restSeconds: Math.round(clampNumber(ex.restSeconds, 15, 300, 60)),
          howTo: clampString(
            ex.howTo,
            BLUEPRINT_LIMITS.howToMax,
            'Execute o exercício com controle e postura alinhada.',
          ),
          postureTip: clampString(ex.postureTip, BLUEPRINT_LIMITS.postureTipMax, ''),
          orderIndex: exIdx,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }
    await exerciseBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, workoutsBasePath);
  }
}

export async function fetchWorkoutExercises(uid: string, workoutId: string): Promise<WorkoutExercise[]> {
  const path = `users/${uid}/workouts/${workoutId}/exercises`;
  try {
    const q = query(
      collection(db, 'users', uid, 'workouts', workoutId, 'exercises'),
      where('ownerId', '==', uid),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkoutExercise, 'id'>) }))
      .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createWorkoutPlan(
  uid: string,
  input: {
    title: string;
    code: string;
    focus: string;
    daySchedule: string;
    trainerName: string;
    notes: string;
    coverKey: WorkoutCoverKey;
    estimatedMinutes: number;
    difficulty: DifficultyLevel;
    orderIndex: number;
  },
): Promise<string> {
  const workoutId = makeDocId('treino');
  const path = `users/${uid}/workouts/${workoutId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'workouts', workoutId), {
      ownerId: uid,
      title: clampString(input.title, BLUEPRINT_LIMITS.workoutTitleMax, 'Novo Treino'),
      code: clampString(input.code, BLUEPRINT_LIMITS.workoutCodeMax, 'A').toUpperCase(),
      focus: clampString(input.focus, BLUEPRINT_LIMITS.workoutFocusMax, 'Treino Geral'),
      daySchedule: clampString(input.daySchedule, BLUEPRINT_LIMITS.workoutScheduleMax, 'Rodízio'),
      trainerName: clampString(input.trainerName, BLUEPRINT_LIMITS.trainerNameMax, 'Personal IA · ForjaFit'),
      notes: clampString(input.notes, BLUEPRINT_LIMITS.workoutNotesMax, ''),
      coverKey: input.coverKey,
      estimatedMinutes: Math.round(clampNumber(input.estimatedMinutes, 10, 180, 45)),
      difficulty: input.difficulty,
      orderIndex: Math.round(clampNumber(input.orderIndex, 0, 100, 0)),
      exerciseCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return workoutId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWorkoutPlan(
  uid: string,
  workoutId: string,
  input: {
    title: string;
    code: string;
    focus: string;
    daySchedule: string;
    trainerName: string;
    notes: string;
    coverKey: WorkoutCoverKey;
    estimatedMinutes: number;
    difficulty: DifficultyLevel;
    orderIndex: number;
    exerciseCount: number;
  },
): Promise<void> {
  const path = `users/${uid}/workouts/${workoutId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'workouts', workoutId), {
      title: clampString(input.title, BLUEPRINT_LIMITS.workoutTitleMax, 'Treino'),
      code: clampString(input.code, BLUEPRINT_LIMITS.workoutCodeMax, 'A').toUpperCase(),
      focus: clampString(input.focus, BLUEPRINT_LIMITS.workoutFocusMax, 'Força'),
      daySchedule: clampString(input.daySchedule, BLUEPRINT_LIMITS.workoutScheduleMax, 'Rodízio'),
      trainerName: clampString(input.trainerName, BLUEPRINT_LIMITS.trainerNameMax, 'Personal IA · ForjaFit'),
      notes: clampString(input.notes, BLUEPRINT_LIMITS.workoutNotesMax, ''),
      coverKey: input.coverKey,
      estimatedMinutes: Math.round(clampNumber(input.estimatedMinutes, 10, 180, 45)),
      difficulty: input.difficulty,
      orderIndex: Math.round(clampNumber(input.orderIndex, 0, 100, 0)),
      exerciseCount: Math.round(clampNumber(input.exerciseCount, 0, 30, 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWorkoutPlan(uid: string, workoutId: string): Promise<void> {
  const path = `users/${uid}/workouts/${workoutId}`;
  try {
    const existingExercises = await fetchWorkoutExercises(uid, workoutId);
    if (existingExercises.length > 0) {
      const batch = writeBatch(db);
      existingExercises.forEach((ex) => {
        batch.delete(doc(db, 'users', uid, 'workouts', workoutId, 'exercises', ex.id));
      });
      await batch.commit();
    }
    await deleteDoc(doc(db, 'users', uid, 'workouts', workoutId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWorkoutExercise(
  uid: string,
  workoutId: string,
  exerciseId: string | null,
  input: {
    name: string;
    muscleGroup: string;
    sets: number;
    reps: string;
    idealWeightKg: number;
    restSeconds: number;
    howTo: string;
    postureTip: string;
    orderIndex: number;
  },
  nextExerciseCount: number,
): Promise<string> {
  const id = exerciseId || makeDocId('ex');
  const path = `users/${uid}/workouts/${workoutId}/exercises/${id}`;
  try {
    if (exerciseId) {
      await updateDoc(doc(db, 'users', uid, 'workouts', workoutId, 'exercises', id), {
        name: clampString(input.name, BLUEPRINT_LIMITS.exerciseNameMax, 'Exercício'),
        muscleGroup: clampString(input.muscleGroup, BLUEPRINT_LIMITS.muscleGroupMax, 'Geral'),
        sets: Math.round(clampNumber(input.sets, 1, 15, 3)),
        reps: clampString(input.reps, BLUEPRINT_LIMITS.repsMax, '10-12'),
        idealWeightKg: Number(clampNumber(input.idealWeightKg, 0, 500, 0).toFixed(1)),
        restSeconds: Math.round(clampNumber(input.restSeconds, 15, 300, 60)),
        howTo: clampString(
          input.howTo,
          BLUEPRINT_LIMITS.howToMax,
          'Execute o exercício com controle e amplitude segura.',
        ),
        postureTip: clampString(input.postureTip, BLUEPRINT_LIMITS.postureTipMax, ''),
        orderIndex: Math.round(clampNumber(input.orderIndex, 0, 50, 0)),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'workouts', workoutId, 'exercises', id), {
        ownerId: uid,
        workoutId,
        name: clampString(input.name, BLUEPRINT_LIMITS.exerciseNameMax, 'Exercício'),
        muscleGroup: clampString(input.muscleGroup, BLUEPRINT_LIMITS.muscleGroupMax, 'Geral'),
        sets: Math.round(clampNumber(input.sets, 1, 15, 3)),
        reps: clampString(input.reps, BLUEPRINT_LIMITS.repsMax, '10-12'),
        idealWeightKg: Number(clampNumber(input.idealWeightKg, 0, 500, 0).toFixed(1)),
        restSeconds: Math.round(clampNumber(input.restSeconds, 15, 300, 60)),
        howTo: clampString(
          input.howTo,
          BLUEPRINT_LIMITS.howToMax,
          'Execute o exercício com controle e amplitude segura.',
        ),
        postureTip: clampString(input.postureTip, BLUEPRINT_LIMITS.postureTipMax, ''),
        orderIndex: Math.round(clampNumber(input.orderIndex, 0, 50, 0)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', uid, 'workouts', workoutId), {
        exerciseCount: Math.round(clampNumber(nextExerciseCount, 0, 30, 1)),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, exerciseId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteWorkoutExercise(
  uid: string,
  workoutId: string,
  exerciseId: string,
  nextExerciseCount: number,
): Promise<void> {
  const path = `users/${uid}/workouts/${workoutId}/exercises/${exerciseId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workouts', workoutId, 'exercises', exerciseId));
    await updateDoc(doc(db, 'users', uid, 'workouts', workoutId), {
      exerciseCount: Math.round(clampNumber(nextExerciseCount, 0, 30, 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function logCompletedWorkout(
  uid: string,
  input: {
    workoutId: string;
    workoutTitle: string;
    workoutCode: string;
    dateKey: string;
    durationMinutes: number;
    totalVolumeKg: number;
    completedExercises: number;
    totalSets: number;
    exerciseSummary: string;
    feeling: FeelingType;
  },
): Promise<string> {
  const logId = makeDocId('log');
  const path = `users/${uid}/workoutLogs/${logId}`;
  const validDateKey = BLUEPRINT_LIMITS.dateKeyRegex.test(input.dateKey) ? input.dateKey : getTodayDateKey();
  try {
    await setDoc(doc(db, 'users', uid, 'workoutLogs', logId), {
      ownerId: uid,
      workoutId: input.workoutId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128) || 'treino_avulso',
      workoutTitle: clampString(input.workoutTitle, BLUEPRINT_LIMITS.workoutTitleMax, 'Treino Concluído'),
      workoutCode: clampString(input.workoutCode, BLUEPRINT_LIMITS.workoutCodeMax, 'A'),
      dateKey: validDateKey,
      durationMinutes: Math.round(clampNumber(input.durationMinutes, 1, 300, 45)),
      totalVolumeKg: Number(clampNumber(input.totalVolumeKg, 0, 200000, 0).toFixed(1)),
      completedExercises: Math.round(clampNumber(input.completedExercises, 1, 50, 1)),
      totalSets: Math.round(clampNumber(input.totalSets, 1, 200, 1)),
      exerciseSummary: clampString(input.exerciseSummary, BLUEPRINT_LIMITS.exerciseSummaryMax, ''),
      feeling: input.feeling,
      status: 'completed',
      createdAt: serverTimestamp(),
    });
    return logId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteWorkoutLog(uid: string, logId: string): Promise<void> {
  const path = `users/${uid}/workoutLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workoutLogs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveBodyMetric(
  uid: string,
  metricId: string | null,
  input: {
    dateKey: string;
    weightKg: number;
    heightCm: number;
    bodyFatPct: number;
    muscleMassKg: number;
    chestCm: number;
    waistCm: number;
    hipCm: number;
    armCm: number;
    thighCm: number;
    calfCm: number;
    notes: string;
  },
): Promise<string> {
  const id = metricId || makeDocId('metric');
  const path = `users/${uid}/bodyMetrics/${id}`;
  const validDateKey = BLUEPRINT_LIMITS.dateKeyRegex.test(input.dateKey) ? input.dateKey : getTodayDateKey();

  const numericPayload = {
    dateKey: validDateKey,
    weightKg: Number(clampNumber(input.weightKg, 25, 300, 70).toFixed(1)),
    heightCm: Number(clampNumber(input.heightCm, 100, 250, 175).toFixed(1)),
    bodyFatPct: Number(clampNumber(input.bodyFatPct, 3, 65, 18).toFixed(1)),
    muscleMassKg: Number(clampNumber(input.muscleMassKg, 15, 150, 34).toFixed(1)),
    chestCm: Number(clampNumber(input.chestCm, 40, 200, 96).toFixed(1)),
    waistCm: Number(clampNumber(input.waistCm, 40, 200, 82).toFixed(1)),
    hipCm: Number(clampNumber(input.hipCm, 40, 200, 98).toFixed(1)),
    armCm: Number(clampNumber(input.armCm, 15, 80, 34).toFixed(1)),
    thighCm: Number(clampNumber(input.thighCm, 25, 120, 56).toFixed(1)),
    calfCm: Number(clampNumber(input.calfCm, 15, 80, 37).toFixed(1)),
    notes: clampString(input.notes, BLUEPRINT_LIMITS.metricNotesMax, ''),
  };

  try {
    if (metricId) {
      await updateDoc(doc(db, 'users', uid, 'bodyMetrics', id), {
        ...numericPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'bodyMetrics', id), {
        ownerId: uid,
        ...numericPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, metricId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteBodyMetric(uid: string, metricId: string): Promise<void> {
  const path = `users/${uid}/bodyMetrics/${metricId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bodyMetrics', metricId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface WeekDayCell {
  dateKey: string;
  dayNum: string;
  weekdayShort: string;
  weekdayLabel: string;
  trained: boolean;
  isToday: boolean;
  isFuture: boolean;
  workoutCode?: string;
}

export interface TrainingStats {
  totalDaysTrained: number;
  monthDaysTrained: number;
  weekDaysTrained: number;
  weeklyGoalDays: number;
  weeklyCompletionPct: number;
  currentStreakDays: number;
  totalSessions: number;
  totalVolumeKg: number;
  totalMinutes: number;
  trainedDateSet: Set<string>;
  currentWeekDays: WeekDayCell[];
  currentWeekRangeLabel: string;
}

export function computeTrainingStats(logs: WorkoutLog[], weeklyGoalDays: number): TrainingStats {
  const trainedDateSet = new Set<string>(logs.map((l) => l.dateKey));
  const codeByDate = new Map<string, string>();
  logs.forEach((l) => {
    if (!codeByDate.has(l.dateKey)) {
      codeByDate.set(l.dateKey, l.workoutCode);
    }
  });

  const today = new Date();
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const todayKey = getTodayDateKey();
  const currentYearMonth = todayKey.slice(0, 7);

  const formatDate = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

  // Start of current week (Monday) through Sunday (7 days ONLY)
  const dayOfWeek = todayMidnight.getDay(); // 0 = Sun, 1 = Mon ...
  const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const monday = new Date(todayMidnight.getFullYear(), todayMidnight.getMonth(), todayMidnight.getDate() - diffToMonday);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);

  const weekdayShorts = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  const weekdayLabels = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

  const currentWeekDays: WeekDayCell[] = [];
  let weekDaysTrained = 0;

  for (let i = 0; i < 7; i++) {
    const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const key = formatDate(dt);
    const trained = trainedDateSet.has(key);
    if (trained) weekDaysTrained += 1;
    currentWeekDays.push({
      dateKey: key,
      dayNum: String(dt.getDate()).padStart(2, '0'),
      weekdayShort: weekdayShorts[i],
      weekdayLabel: weekdayLabels[i],
      trained,
      isToday: key === todayKey,
      isFuture: dt > todayMidnight,
      workoutCode: codeByDate.get(key),
    });
  }

  let monthDaysTrained = 0;
  trainedDateSet.forEach((dk) => {
    if (dk.startsWith(currentYearMonth)) {
      monthDaysTrained += 1;
    }
  });

  // Consecutive trained days streak ending today or yesterday
  let currentStreakDays = 0;
  const cursor = new Date(todayMidnight.getTime());
  if (!trainedDateSet.has(formatDate(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (trainedDateSet.has(formatDate(cursor))) {
    currentStreakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const totalVolumeKg = logs.reduce((acc, l) => acc + (l.totalVolumeKg || 0), 0);
  const totalMinutes = logs.reduce((acc, l) => acc + (l.durationMinutes || 0), 0);
  const safeGoal = Math.max(1, weeklyGoalDays || 4);

  const currentWeekRangeLabel = `${formatShortDateBr(formatDate(monday))} a ${formatShortDateBr(formatDate(sunday))}`;

  return {
    totalDaysTrained: trainedDateSet.size,
    monthDaysTrained,
    weekDaysTrained,
    weeklyGoalDays: safeGoal,
    weeklyCompletionPct: Math.min(100, Math.round((weekDaysTrained / safeGoal) * 100)),
    currentStreakDays,
    totalSessions: logs.length,
    totalVolumeKg,
    totalMinutes,
    trainedDateSet,
    currentWeekDays,
    currentWeekRangeLabel,
  };
}

export interface WorkoutRotationResult {
  suggestedWorkout: WorkoutPlan | null;
  orderedWorkouts: WorkoutPlan[];
  trainedToday: boolean;
  lastLog: WorkoutLog | null;
  rotationReason: string;
}

export function computeWorkoutRotation(
  workouts: WorkoutPlan[],
  logs: WorkoutLog[],
): WorkoutRotationResult {
  if (workouts.length === 0) {
    return {
      suggestedWorkout: null,
      orderedWorkouts: [],
      trainedToday: false,
      lastLog: logs[0] || null,
      rotationReason: '',
    };
  }

  const canonical = [...workouts].sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
  const todayKey = getTodayDateKey();
  const sortedLogs = [...logs].sort((a, b) => {
    const cmp = b.dateKey.localeCompare(a.dateKey);
    if (cmp !== 0) return cmp;
    const aSec = a.createdAt?.seconds ?? 0;
    const bSec = b.createdAt?.seconds ?? 0;
    return bSec - aSec;
  });

  const lastLog = sortedLogs[0] || null;
  const trainedToday = Boolean(lastLog && lastLog.dateKey === todayKey);

  // Day-of-year index so even without logs, the suggested workout rotates every day
  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / (1000 * 60 * 60 * 24));

  let startIndex = dayOfYear % canonical.length;
  let rotationReason = `Rodízio automático de hoje (${formatShortDateBr(todayKey)})`;

  if (lastLog) {
    const lastIdx = canonical.findIndex(
      (w) => w.id === lastLog.workoutId || w.code.toUpperCase() === lastLog.workoutCode.toUpperCase(),
    );
    if (lastIdx >= 0) {
      startIndex = (lastIdx + 1) % canonical.length;
      if (trainedToday) {
        rotationReason = `Você já concluiu o Treino ${lastLog.workoutCode} hoje · Próximo do rodízio: Treino ${canonical[startIndex].code}`;
      } else {
        rotationReason = `Último treino em ${formatShortDateBr(lastLog.dateKey)} foi o ${lastLog.workoutCode} · Hoje alternamos para o Treino ${canonical[startIndex].code}`;
      }
    }
  }

  const orderedWorkouts: WorkoutPlan[] = [];
  for (let i = 0; i < canonical.length; i++) {
    orderedWorkouts.push(canonical[(startIndex + i) % canonical.length]);
  }

  return {
    suggestedWorkout: orderedWorkouts[0] || null,
    orderedWorkouts,
    trainedToday,
    lastLog,
    rotationReason,
  };
}

export interface ReassessmentStatus {
  status: 'no_data' | 'overdue' | 'due_soon' | 'ok';
  intervalMonths: ReassessmentMonths;
  lastDateKey: string | null;
  nextDateKey: string | null;
  daysUntilNext: number | null;
}

export function computeReassessmentStatus(
  metrics: BodyMetric[],
  intervalMonths: ReassessmentMonths = 3,
): ReassessmentStatus {
  if (metrics.length === 0) {
    return {
      status: 'no_data',
      intervalMonths,
      lastDateKey: null,
      nextDateKey: null,
      daysUntilNext: null,
    };
  }

  const latest = [...metrics].sort((a, b) => b.dateKey.localeCompare(a.dateKey))[0];
  const [y, m, d] = latest.dateKey.split('-').map(Number);
  const nextDate = new Date(y, (m || 1) - 1 + intervalMonths, d || 1);
  const nextDateKey = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(nextDate.getDate()).padStart(2, '0')}`;

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = nextDate.getTime() - todayMidnight.getTime();
  const daysUntilNext = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  let status: ReassessmentStatus['status'] = 'ok';
  if (daysUntilNext <= 0) {
    status = 'overdue';
  } else if (daysUntilNext <= 7) {
    status = 'due_soon';
  }

  return {
    status,
    intervalMonths,
    lastDateKey: latest.dateKey,
    nextDateKey,
    daysUntilNext,
  };
}

export interface CycleProgressInfo {
  previousTotalWorkouts: number;
  newTotalWorkouts: number;
  cycleCodes: string[];
  completedCodesInCycle: string[];
  justCompletedCycle: boolean;
  completedCyclesCount: number;
  celebrationTier: 0 | 1 | 2 | 3 | 4 | 5;
}

export function computeCycleProgress(
  workouts: WorkoutPlan[],
  existingLogs: WorkoutLog[],
  justLogged: {
    logId: string;
    workoutId: string;
    workoutCode: string;
    dateKey: string;
  },
): CycleProgressInfo {
  const canonical = [...workouts].sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
  const cycleCodes =
    canonical.length > 0
      ? canonical.map((w) => w.code.toUpperCase())
      : [justLogged.workoutCode.toUpperCase()];

  const uniqueCycleCodes = Array.from(new Set(cycleCodes));
  const cycleLength = Math.max(1, uniqueCycleCodes.length);

  // Deduplicate in case Firestore local cache already emitted the just-created log
  const priorLogs = existingLogs.filter((l) => l.id !== justLogged.logId);
  const previousTotalWorkouts = priorLogs.length;
  const newTotalWorkouts = previousTotalWorkouts + 1;

  // Sort prior logs chronologically (oldest -> newest)
  const chronologicalPrior = [...priorLogs].sort((a, b) => {
    const cmp = a.dateKey.localeCompare(b.dateKey);
    if (cmp !== 0) return cmp;
    return (a.createdAt?.seconds ?? 0) - (b.createdAt?.seconds ?? 0);
  });

  const allEvents = [
    ...chronologicalPrior.map((l) => l.workoutCode.toUpperCase()),
    justLogged.workoutCode.toUpperCase(),
  ];

  const validCodeSet = new Set(uniqueCycleCodes);
  let completedCyclesCount = 0;
  let seen = new Set<string>();
  let justCompletedCycle = false;

  if (cycleLength === 1) {
    // Single-workout program: award a full cycle celebration every 3 completed sessions
    completedCyclesCount = Math.floor(newTotalWorkouts / 3);
    justCompletedCycle = newTotalWorkouts % 3 === 0;
    seen = new Set(uniqueCycleCodes);
  } else {
    allEvents.forEach((code, idx) => {
      const isLast = idx === allEvents.length - 1;
      if (validCodeSet.has(code)) {
        seen.add(code);
      }
      if (seen.size >= cycleLength) {
        completedCyclesCount += 1;
        if (isLast) {
          justCompletedCycle = true;
        } else {
          seen = new Set<string>();
        }
      }
    });
  }

  const celebrationTier: 0 | 1 | 2 | 3 | 4 | 5 = justCompletedCycle
    ? (Math.min(5, Math.max(1, completedCyclesCount)) as 1 | 2 | 3 | 4 | 5)
    : 0;

  return {
    previousTotalWorkouts,
    newTotalWorkouts,
    cycleCodes: uniqueCycleCodes,
    completedCodesInCycle: Array.from(seen),
    justCompletedCycle,
    completedCyclesCount,
    celebrationTier,
  };
}

export const MILESTONE_STEP = 10;

export const SEASON_LEVELS: readonly SeasonLevelDef[] = [
  {
    level: 1,
    name: 'Iniciante',
    shortTitle: 'Nível 1',
    minWorkouts: 0,
    maxWorkouts: 10,
    rangeLabel: '1 a 10 treinos',
    accentHex: '#D94618',
  },
  {
    level: 2,
    name: 'Intermediário',
    shortTitle: 'Nível 2',
    minWorkouts: 11,
    maxWorkouts: 25,
    rangeLabel: '11 a 25 treinos',
    accentHex: '#0D9488',
  },
  {
    level: 3,
    name: 'Consistente',
    shortTitle: 'Nível 3',
    minWorkouts: 26,
    maxWorkouts: 45,
    rangeLabel: '26 a 45 treinos',
    accentHex: '#0284C7',
  },
  {
    level: 4,
    name: 'Avançado',
    shortTitle: 'Nível 4',
    minWorkouts: 46,
    maxWorkouts: 65,
    rangeLabel: '46 a 65 treinos',
    accentHex: '#7C3AED',
  },
  {
    level: 5,
    name: 'Atleta',
    shortTitle: 'Nível 5',
    minWorkouts: 66,
    maxWorkouts: 85,
    rangeLabel: '66 a 85 treinos',
    accentHex: '#E11D48',
  },
  {
    level: 6,
    name: 'Elite',
    shortTitle: 'Nível 6',
    minWorkouts: 86,
    maxWorkouts: 105,
    rangeLabel: '86 a 105 treinos',
    accentHex: '#EA580C',
  },
  {
    level: 7,
    name: 'Mestre de Ferro',
    shortTitle: 'Nível 7',
    minWorkouts: 106,
    maxWorkouts: 125,
    rangeLabel: '106 a 125 treinos',
    accentHex: '#D97706',
  },
  {
    level: 8,
    name: 'Lendário da Temporada',
    shortTitle: 'Nível 8',
    minWorkouts: 126,
    maxWorkouts: null,
    rangeLabel: '126+ treinos',
    accentHex: '#EAB308',
  },
] as const;

export function getSeasonLevelForWorkouts(workoutCount: number): SeasonLevelDef {
  const safe = Math.max(0, Math.floor(workoutCount));
  for (let i = SEASON_LEVELS.length - 1; i >= 0; i -= 1) {
    if (safe >= SEASON_LEVELS[i].minWorkouts) {
      return SEASON_LEVELS[i];
    }
  }
  return SEASON_LEVELS[0];
}

export function getSeasonLevelByNumber(levelNumber: SeasonLevelNumber): SeasonLevelDef {
  return SEASON_LEVELS.find((item) => item.level === levelNumber) || SEASON_LEVELS[0];
}

export function getCurrentSeasonInfo(referenceDate = new Date()): SeasonInfo {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth(); // 0..11
  const semester: 1 | 2 = month < 6 ? 1 : 2;
  const id = `${year}-S${semester}`;

  const startDate = semester === 1 ? new Date(year, 0, 1) : new Date(year, 6, 1);
  const endDate = semester === 1 ? new Date(year, 5, 30) : new Date(year, 11, 31);
  const todayMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );

  const msPerDay = 1000 * 60 * 60 * 24;
  const totalSeasonDays = Math.round((endDate.getTime() - startDate.getTime()) / msPerDay) + 1;
  const daysElapsed = Math.max(
    1,
    Math.min(totalSeasonDays, Math.round((todayMidnight.getTime() - startDate.getTime()) / msPerDay) + 1),
  );
  const daysRemaining = Math.max(
    1,
    Math.round((endDate.getTime() - todayMidnight.getTime()) / msPerDay) + 1,
  );
  const seasonElapsedPct = Math.min(100, Math.max(1, Math.round((daysElapsed / totalSeasonDays) * 100)));

  return {
    id,
    semester,
    year,
    label: `Temporada ${semester} · ${year}`,
    rangeLabel: semester === 1 ? `Jan–Jun ${year}` : `Jul–Dez ${year}`,
    startDateKey: semester === 1 ? `${year}-01-01` : `${year}-07-01`,
    endDateKey: semester === 1 ? `${year}-06-30` : `${year}-12-31`,
    nextResetDateLabel: semester === 1 ? `01/07/${year}` : `01/01/${year + 1}`,
    daysRemaining,
    totalSeasonDays,
    seasonElapsedPct,
  };
}

export function computeSeasonProgress(
  workouts: WorkoutPlan[],
  logs: WorkoutLog[],
  justLogged?: {
    logId: string;
    workoutId: string;
    workoutCode: string;
    dateKey: string;
    totalVolumeKg?: number;
  },
): SeasonProgressInfo {
  const season = getCurrentSeasonInfo();

  // Filter logs to the active 6-month season so levels & leaderboard reset automatically every 6 months
  const inSeasonLogs = logs.filter(
    (l) => l.dateKey >= season.startDateKey && l.dateKey <= season.endDateKey,
  );

  const priorSeasonLogs = justLogged
    ? inSeasonLogs.filter((l) => l.id !== justLogged.logId)
    : inSeasonLogs;

  const isJustLoggedInSeason = Boolean(
    justLogged &&
      justLogged.dateKey >= season.startDateKey &&
      justLogged.dateKey <= season.endDateKey,
  );

  const previousSeasonWorkouts = justLogged
    ? priorSeasonLogs.length
    : Math.max(0, inSeasonLogs.length - 1);
  const seasonWorkouts = justLogged
    ? priorSeasonLogs.length + (isJustLoggedInSeason ? 1 : 0)
    : inSeasonLogs.length;

  const seasonVolumeKg =
    priorSeasonLogs.reduce((acc, l) => acc + (l.totalVolumeKg || 0), 0) +
    (isJustLoggedInSeason ? justLogged?.totalVolumeKg || 0 : 0);

  const currentLevel = getSeasonLevelForWorkouts(seasonWorkouts);
  const previousLevel = getSeasonLevelForWorkouts(
    justLogged ? previousSeasonWorkouts : seasonWorkouts,
  );
  const nextLevel =
    SEASON_LEVELS.find((lvl) => lvl.level === ((currentLevel.level + 1) as SeasonLevelNumber)) ||
    null;

  const leveledUp = Boolean(justLogged && currentLevel.level > previousLevel.level);
  const workoutsToNextLevel = nextLevel ? Math.max(0, nextLevel.minWorkouts - seasonWorkouts) : 0;

  let levelProgressPct = 100;
  if (nextLevel) {
    const floor = currentLevel.level === 1 ? 0 : currentLevel.minWorkouts - 1;
    const span = Math.max(1, nextLevel.minWorkouts - floor);
    const doneInLevel = Math.max(0, seasonWorkouts - floor);
    levelProgressPct = Math.min(100, Math.round((doneInLevel / span) * 100));
  }

  // 10-workout milestone tracker (10, 20, 30, 40...)
  const milestonesHit = Math.floor(seasonWorkouts / MILESTONE_STEP);
  const justHitMilestone = Boolean(
    seasonWorkouts > 0 && seasonWorkouts % MILESTONE_STEP === 0,
  );
  const achievedMilestoneNumber = justHitMilestone ? seasonWorkouts : null;
  const milestoneProgress = seasonWorkouts % MILESTONE_STEP;
  const currentMilestoneTarget = (milestonesHit + 1) * MILESTONE_STEP;
  const workoutsToNextMilestone = MILESTONE_STEP - milestoneProgress;

  // Cycle tracking scoped to the current 6-month season
  const canonical = [...workouts].sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
  const rawCodes =
    canonical.length > 0
      ? canonical.map((w) => w.code.toUpperCase())
      : justLogged
        ? [justLogged.workoutCode.toUpperCase()]
        : [];
  const cycleCodes = Array.from(new Set(rawCodes));
  const cycleLength = Math.max(1, cycleCodes.length);

  const chronologicalPrior = [...priorSeasonLogs].sort((a, b) => {
    const cmp = a.dateKey.localeCompare(b.dateKey);
    if (cmp !== 0) return cmp;
    return (a.createdAt?.seconds ?? 0) - (b.createdAt?.seconds ?? 0);
  });

  const allEvents = [
    ...chronologicalPrior.map((l) => l.workoutCode.toUpperCase()),
    ...(isJustLoggedInSeason && justLogged ? [justLogged.workoutCode.toUpperCase()] : []),
  ];

  const validCodeSet = new Set(cycleCodes);
  let completedCyclesInSeason = 0;
  let seen = new Set<string>();
  let justCompletedCycle = false;

  if (cycleCodes.length > 0) {
    if (cycleLength === 1) {
      completedCyclesInSeason = Math.floor(allEvents.length / 3);
      justCompletedCycle = Boolean(justLogged && allEvents.length > 0 && allEvents.length % 3 === 0);
      if (allEvents.length > 0) seen = new Set(cycleCodes);
    } else {
      allEvents.forEach((code, idx) => {
        const isLast = idx === allEvents.length - 1;
        if (validCodeSet.has(code)) {
          seen.add(code);
        }
        if (seen.size >= cycleLength) {
          completedCyclesInSeason += 1;
          if (justLogged && isLast) {
            justCompletedCycle = true;
          } else {
            seen = new Set<string>();
          }
        }
      });
    }
  }

  return {
    season,
    previousSeasonWorkouts,
    seasonWorkouts,
    seasonVolumeKg,
    currentLevel,
    previousLevel,
    nextLevel,
    leveledUp,
    workoutsToNextLevel,
    levelProgressPct,
    milestoneStep: MILESTONE_STEP,
    milestonesHit,
    currentMilestoneTarget,
    milestoneProgress,
    workoutsToNextMilestone,
    justHitMilestone,
    achievedMilestoneNumber,
    cycleCodes,
    completedCodesInCycle: Array.from(seen),
    justCompletedCycle,
    completedCyclesInSeason,
  };
}

export function sortLeaderboardEntries(entries: SeasonLeaderboardEntry[]): SeasonLeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.seasonWorkouts !== a.seasonWorkouts) return b.seasonWorkouts - a.seasonWorkouts;
    if (b.currentStreakDays !== a.currentStreakDays) return b.currentStreakDays - a.currentStreakDays;
    if (b.totalVolumeKg !== a.totalVolumeKg) return b.totalVolumeKg - a.totalVolumeKg;
    return a.displayName.localeCompare(b.displayName, 'pt-BR');
  });
}

export async function syncSeasonLeaderboardEntry(
  uid: string,
  input: {
    seasonId: string;
    displayName: string;
    seasonWorkouts: number;
    currentStreakDays: number;
    totalVolumeKg: number;
    levelNumber: SeasonLevelNumber;
    levelName: string;
    milestonesHit: number;
    completedCycles: number;
    isPublic: boolean;
  },
): Promise<void> {
  const entryId = `${input.seasonId}_${uid}`;
  const path = `seasonLeaderboard/${entryId}`;
  try {
    await setDoc(doc(db, 'seasonLeaderboard', entryId), {
      ownerId: uid,
      seasonId: input.seasonId,
      displayName: clampString(input.displayName, BLUEPRINT_LIMITS.seasonDisplayNameMax, 'Atleta'),
      seasonWorkouts: Math.round(clampNumber(input.seasonWorkouts, 0, 500, 0)),
      currentStreakDays: Math.round(clampNumber(input.currentStreakDays, 0, 366, 0)),
      totalVolumeKg: Number(clampNumber(input.totalVolumeKg, 0, 50000000, 0).toFixed(1)),
      levelNumber: Math.round(clampNumber(input.levelNumber, 1, 8, 1)),
      levelName: clampString(input.levelName, 40, 'Iniciante'),
      milestonesHit: Math.round(clampNumber(input.milestonesHit, 0, 60, 0)),
      completedCycles: Math.round(clampNumber(input.completedCycles, 0, 200, 0)),
      isPublic: Boolean(input.isPublic),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface AthleteClassInfo {
  title: string;
  tierName: string;
  accentHex: string;
}

export function getAthleteClassForLevel(level: SeasonLevelNumber): AthleteClassInfo {
  switch (level) {
    case 1:
      return { title: 'Bronze I', tierName: 'Classe Bronze', accentHex: '#CD7F32' };
    case 2:
      return { title: 'Bronze II', tierName: 'Classe Bronze', accentHex: '#D97706' };
    case 3:
      return { title: 'Prata I', tierName: 'Classe Prata', accentHex: '#94A3B8' };
    case 4:
      return { title: 'Prata II', tierName: 'Classe Prata', accentHex: '#CBD5E1' };
    case 5:
      return { title: 'Ouro I', tierName: 'Classe Ouro', accentHex: '#F59E0B' };
    case 6:
      return { title: 'Ouro II', tierName: 'Classe Ouro', accentHex: '#FBBF24' };
    case 7:
      return { title: 'Platina', tierName: 'Classe Platina', accentHex: '#38BDF8' };
    case 8:
    default:
      return { title: 'Diamante', tierName: 'Classe Diamante', accentHex: '#FACC15' };
  }
}

export type MedalIconKey =
  | 'flame'
  | 'target'
  | 'trophy'
  | 'shield'
  | 'zap'
  | 'award'
  | 'crown'
  | 'dumbbell';

export interface AthleteMedal {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progressLabel: string;
  accentHex: string;
  iconKey: MedalIconKey;
}

export interface AthleteAchievements {
  athleteClass: AthleteClassInfo;
  bestStreakDays: number;
  lifetimeMilestones: number;
  trophiesCount: number;
  medals: AthleteMedal[];
  unlockedMedalsCount: number;
}

function computeBestStreakDays(trainedDateSet: Set<string>): number {
  if (trainedDateSet.size === 0) return 0;
  const sorted = Array.from(trainedDateSet).sort();
  let best = 1;
  let current = 1;

  for (let i = 1; i < sorted.length; i += 1) {
    const [py, pm, pd] = sorted[i - 1].split('-').map(Number);
    const [cy, cm, cd] = sorted[i].split('-').map(Number);
    const prevDate = new Date(py, (pm || 1) - 1, pd || 1);
    const currDate = new Date(cy, (cm || 1) - 1, cd || 1);
    const diffDays = Math.round((currDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) {
      current += 1;
      if (current > best) best = current;
    } else if (diffDays > 1) {
      current = 1;
    }
  }
  return best;
}

export function computeAthleteAchievements(
  stats: TrainingStats,
  seasonProgress: SeasonProgressInfo,
  myRankPosition: number | null,
): AthleteAchievements {
  const athleteClass = getAthleteClassForLevel(seasonProgress.currentLevel.level);
  const bestStreakDays = Math.max(
    stats.currentStreakDays,
    computeBestStreakDays(stats.trainedDateSet),
  );
  const lifetimeMilestones = Math.floor(stats.totalSessions / MILESTONE_STEP);
  const podiumBonus = myRankPosition !== null && myRankPosition <= 3 && seasonProgress.seasonWorkouts > 0 ? 1 : 0;
  const levelTrophies = Math.max(0, seasonProgress.currentLevel.level - 1);
  const trophiesCount =
    seasonProgress.completedCyclesInSeason +
    lifetimeMilestones +
    levelTrophies +
    podiumBonus;

  const volumeTons = stats.totalVolumeKg / 1000;

  const medals: AthleteMedal[] = [
    {
      id: 'first-workout',
      title: 'Primeiro Passo',
      description: 'Conclua seu primeiro treino registrado.',
      unlocked: stats.totalSessions >= 1,
      progressLabel: `${Math.min(1, stats.totalSessions)}/1 treino`,
      accentHex: '#D94618',
      iconKey: 'flame',
    },
    {
      id: 'streak-3',
      title: 'Chama Acesa',
      description: 'Complete 3 dias seguidos de treino.',
      unlocked: bestStreakDays >= 3,
      progressLabel: `${Math.min(3, bestStreakDays)}/3 dias seguidos`,
      accentHex: '#EA580C',
      iconKey: 'zap',
    },
    {
      id: 'weekly-goal',
      title: 'Semana Cumprida',
      description: 'Bata sua meta semanal de dias treinados.',
      unlocked: stats.weekDaysTrained >= stats.weeklyGoalDays,
      progressLabel: `${Math.min(stats.weeklyGoalDays, stats.weekDaysTrained)}/${stats.weeklyGoalDays} dias na semana`,
      accentHex: '#0D9488',
      iconKey: 'shield',
    },
    {
      id: 'milestone-10',
      title: 'Meta de 10',
      description: 'Atinja sua primeira meta de 10 treinos.',
      unlocked: stats.totalSessions >= 10,
      progressLabel: `${Math.min(10, stats.totalSessions)}/10 treinos`,
      accentHex: '#0284C7',
      iconKey: 'target',
    },
    {
      id: 'full-cycle',
      title: 'Ficha Fechada',
      description: 'Complete um ciclo inteiro da sua ficha na temporada.',
      unlocked: seasonProgress.completedCyclesInSeason >= 1,
      progressLabel: `${Math.min(1, seasonProgress.completedCyclesInSeason)}/1 ficha completa`,
      accentHex: '#7C3AED',
      iconKey: 'award',
    },
    {
      id: 'streak-7',
      title: 'Sequência de Ferro',
      description: 'Mantenha 7 dias consecutivos treinando.',
      unlocked: bestStreakDays >= 7,
      progressLabel: `${Math.min(7, bestStreakDays)}/7 dias seguidos`,
      accentHex: '#E11D48',
      iconKey: 'flame',
    },
    {
      id: 'volume-10t',
      title: 'Força em Toneladas',
      description: 'Acumule 10 toneladas de carga movimentada.',
      unlocked: stats.totalVolumeKg >= 10000,
      progressLabel: `${Math.min(10, Number(volumeTons.toFixed(1)))}t/10t`,
      accentHex: '#D97706',
      iconKey: 'dumbbell',
    },
    {
      id: 'workouts-25',
      title: 'Ritmo Consistente',
      description: 'Alcance 25 treinos concluídos no histórico.',
      unlocked: stats.totalSessions >= 25,
      progressLabel: `${Math.min(25, stats.totalSessions)}/25 treinos`,
      accentHex: '#0D9488',
      iconKey: 'trophy',
    },
    {
      id: 'workouts-50',
      title: 'Meio Centenário',
      description: 'Complete 50 sessões de treino registradas.',
      unlocked: stats.totalSessions >= 50,
      progressLabel: `${Math.min(50, stats.totalSessions)}/50 treinos`,
      accentHex: '#F59E0B',
      iconKey: 'trophy',
    },
    {
      id: 'season-elite',
      title: 'Elite da Temporada',
      description: 'Alcance o Nível 6 (Elite) no semestre atual.',
      unlocked: seasonProgress.currentLevel.level >= 6,
      progressLabel: `Nível ${seasonProgress.currentLevel.level}/6`,
      accentHex: '#EAB308',
      iconKey: 'crown',
    },
  ];

  const unlockedMedalsCount = medals.filter((m) => m.unlocked).length;

  return {
    athleteClass,
    bestStreakDays,
    lifetimeMilestones,
    trophiesCount,
    medals,
    unlockedMedalsCount,
  };
}

// --- Friends & Social Athlete Profile Service (Zero PII) ---

export function deriveFriendCode(uid: string): string {
  // Deterministic 8-char uppercase alphanumeric code ("FF" + 6 unambiguous chars)
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let h1 = 2166136261;
  let h2 = 16777619;
  for (let i = 0; i < uid.length; i += 1) {
    const code = uid.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 16777619);
    h2 = Math.imul(h2 ^ (code + i * 31), 2246822519);
  }
  const unsigned1 = h1 >>> 0;
  const unsigned2 = h2 >>> 0;
  let out = 'FF';
  let seed = unsigned1;
  for (let i = 0; i < 3; i += 1) {
    out += alphabet[seed % alphabet.length];
    seed = Math.floor(seed / alphabet.length);
  }
  seed = unsigned2;
  for (let i = 0; i < 3; i += 1) {
    out += alphabet[seed % alphabet.length];
    seed = Math.floor(seed / alphabet.length);
  }
  return out;
}

export function normalizeFriendCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

export function buildFriendshipId(uidA: string, uidB: string): { id: string; userIds: [string, string] } {
  const userIds: [string, string] = uidA < uidB ? [uidA, uidB] : [uidB, uidA];
  return {
    id: `${userIds[0]}_${userIds[1]}`,
    userIds,
  };
}

export async function syncAthleteProfile(
  uid: string,
  input: {
    friendCode: string;
    displayName: string;
    levelNumber: SeasonLevelNumber;
    levelName: string;
    seasonWorkouts: number;
    totalDaysTrained: number;
    currentStreakDays: number;
    trophiesCount: number;
    acceptsFriendRequests: boolean;
  },
): Promise<void> {
  const path = `athleteProfiles/${uid}`;
  const cleanCode = normalizeFriendCode(input.friendCode || deriveFriendCode(uid));
  const safeCode = cleanCode.length >= 6 ? cleanCode : deriveFriendCode(uid);
  try {
    await setDoc(doc(db, 'athleteProfiles', uid), {
      ownerId: uid,
      friendCode: safeCode,
      displayName: clampString(input.displayName, BLUEPRINT_LIMITS.seasonDisplayNameMax, 'Atleta'),
      levelNumber: Math.round(clampNumber(input.levelNumber, 1, 8, 1)),
      levelName: clampString(input.levelName, 40, 'Iniciante'),
      seasonWorkouts: Math.round(clampNumber(input.seasonWorkouts, 0, 500, 0)),
      totalDaysTrained: Math.round(clampNumber(input.totalDaysTrained, 0, 5000, 0)),
      currentStreakDays: Math.round(clampNumber(input.currentStreakDays, 0, 366, 0)),
      trophiesCount: Math.round(clampNumber(input.trophiesCount, 0, 1000, 0)),
      acceptsFriendRequests: Boolean(input.acceptsFriendRequests),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function findAthleteByFriendCode(rawCode: string): Promise<AthleteProfile | null> {
  const cleanCode = normalizeFriendCode(rawCode);
  if (cleanCode.length < 6) return null;
  const path = 'athleteProfiles';
  try {
    const q = query(
      collection(db, 'athleteProfiles'),
      where('friendCode', '==', cleanCode),
      where('acceptsFriendRequests', '==', true),
      limit(5),
    );
    const snap = await getDocs(q);
    const firstDoc = snap.docs[0];
    if (!firstDoc) return null;
    return firstDoc.data() as AthleteProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAthleteProfilesByIds(uids: string[]): Promise<Record<string, AthleteProfile>> {
  const unique = Array.from(new Set(uids.filter((id) => BLUEPRINT_LIMITS.idRegex.test(id)))).slice(0, 30);
  if (unique.length === 0) return {};

  const entries = await Promise.all(
    unique.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, 'athleteProfiles', uid));
        if (snap.exists()) {
          return [uid, snap.data() as AthleteProfile] as const;
        }
      } catch {
        // Ignore individual unreadable profiles cleanly
      }
      return null;
    }),
  );

  const result: Record<string, AthleteProfile> = {};
  for (const item of entries) {
    if (item) {
      result[item[0]] = item[1];
    }
  }
  return result;
}

export async function sendFriendRequest(
  myUid: string,
  myDisplayName: string,
  targetUid: string,
  targetDisplayName: string,
): Promise<string> {
  if (myUid === targetUid) {
    throw new Error('Você não pode adicionar o seu próprio código de amigo.');
  }
  const { id, userIds } = buildFriendshipId(myUid, targetUid);
  const path = `friendships/${id}`;
  try {
    await setDoc(doc(db, 'friendships', id), {
      userIds,
      requesterId: myUid,
      recipientId: targetUid,
      requesterName: clampString(myDisplayName, BLUEPRINT_LIMITS.seasonDisplayNameMax, 'Atleta'),
      recipientName: clampString(targetDisplayName, BLUEPRINT_LIMITS.seasonDisplayNameMax, 'Atleta'),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acceptFriendRequest(friendshipId: string, myDisplayName: string): Promise<void> {
  const path = `friendships/${friendshipId}`;
  try {
    await updateDoc(doc(db, 'friendships', friendshipId), {
      status: 'accepted',
      recipientName: clampString(myDisplayName, BLUEPRINT_LIMITS.seasonDisplayNameMax, 'Atleta'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  const path = `friendships/${friendshipId}`;
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function getFriendOtherUserId(friendship: Friendship, myUid: string): string {
  return friendship.requesterId === myUid ? friendship.recipientId : friendship.requesterId;
}

export function getFriendOtherName(friendship: Friendship, myUid: string): string {
  return friendship.requesterId === myUid ? friendship.recipientName : friendship.requesterName;
}




