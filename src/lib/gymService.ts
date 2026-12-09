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
  type BodyMetric,
  type DifficultyLevel,
  type FeelingType,
  type GeneratedWorkoutDraft,
  type GoalType,
  type ReassessmentMonths,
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
