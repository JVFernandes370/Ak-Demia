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
  type GoalType,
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
    const email = clampString(user.email || 'usuario@forjafit.app', BLUEPRINT_LIMITS.emailMax, 'usuario@forjafit.app');

    const payload = {
      uid: user.uid,
      displayName,
      email,
      goal: 'hipertrofia' as GoalType,
      weeklyGoalDays: 4,
      heightCm: 175,
      age: 26,
      trainerName: 'Personal Ana Costa',
      trainerCref: 'CREF 048291-G/SP',
      starterSeeded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, payload);
    const createdSnap = await getDoc(ref);
    return (createdSnap.data() as UserProfile) || {
      ...payload,
      createdAt: undefined,
      updatedAt: undefined,
    };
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
    trainerName: string;
    trainerCref: string;
  },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampString(updates.displayName, BLUEPRINT_LIMITS.displayNameMax, 'Atleta'),
      goal: updates.goal,
      weeklyGoalDays: Math.round(clampNumber(updates.weeklyGoalDays, 1, 7, 4)),
      heightCm: Number(clampNumber(updates.heightCm, 100, 250, 175).toFixed(1)),
      age: Math.round(clampNumber(updates.age, 12, 100, 26)),
      trainerName: clampString(updates.trainerName, BLUEPRINT_LIMITS.trainerNameMax, 'Personal Ana Costa'),
      trainerCref: clampString(updates.trainerCref, BLUEPRINT_LIMITS.trainerCrefMax, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedStarterProgram(uid: string, trainerName: string): Promise<void> {
  const safeTrainer = clampString(trainerName, BLUEPRINT_LIMITS.trainerNameMax, 'Personal Ana Costa');
  const workoutsBasePath = `users/${uid}/workouts`;

  try {
    // Phase 1: Create parent workout plans first so hasParentWorkout() succeeds on exercise writes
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
        daySchedule: clampString(template.daySchedule, BLUEPRINT_LIMITS.workoutScheduleMax, 'Segunda'),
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

    // Phase 2: Create child exercises under each committed workout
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

    // Mark profile starterSeeded = true
    await updateDoc(doc(db, 'users', uid), {
      starterSeeded: true,
      updatedAt: serverTimestamp(),
    });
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
      daySchedule: clampString(input.daySchedule, BLUEPRINT_LIMITS.workoutScheduleMax, 'Livre'),
      trainerName: clampString(input.trainerName, BLUEPRINT_LIMITS.trainerNameMax, 'Personal'),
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
      daySchedule: clampString(input.daySchedule, BLUEPRINT_LIMITS.workoutScheduleMax, 'Livre'),
      trainerName: clampString(input.trainerName, BLUEPRINT_LIMITS.trainerNameMax, 'Personal'),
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
    bodyFatPct: number;
    muscleMassKg: number;
    waistCm: number;
    notes: string;
  },
): Promise<string> {
  const id = metricId || makeDocId('metric');
  const path = `users/${uid}/bodyMetrics/${id}`;
  const validDateKey = BLUEPRINT_LIMITS.dateKeyRegex.test(input.dateKey) ? input.dateKey : getTodayDateKey();

  try {
    if (metricId) {
      await updateDoc(doc(db, 'users', uid, 'bodyMetrics', id), {
        dateKey: validDateKey,
        weightKg: Number(clampNumber(input.weightKg, 25, 300, 70).toFixed(1)),
        bodyFatPct: Number(clampNumber(input.bodyFatPct, 3, 65, 18).toFixed(1)),
        muscleMassKg: Number(clampNumber(input.muscleMassKg, 15, 150, 34).toFixed(1)),
        waistCm: Number(clampNumber(input.waistCm, 40, 200, 82).toFixed(1)),
        notes: clampString(input.notes, BLUEPRINT_LIMITS.metricNotesMax, ''),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'bodyMetrics', id), {
        ownerId: uid,
        dateKey: validDateKey,
        weightKg: Number(clampNumber(input.weightKg, 25, 300, 70).toFixed(1)),
        bodyFatPct: Number(clampNumber(input.bodyFatPct, 3, 65, 18).toFixed(1)),
        muscleMassKg: Number(clampNumber(input.muscleMassKg, 15, 150, 34).toFixed(1)),
        waistCm: Number(clampNumber(input.waistCm, 40, 200, 82).toFixed(1)),
        notes: clampString(input.notes, BLUEPRINT_LIMITS.metricNotesMax, ''),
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
  last28Days: { dateKey: string; dayNum: string; weekdayShort: string; trained: boolean; isToday: boolean }[];
}

export function computeTrainingStats(logs: WorkoutLog[], weeklyGoalDays: number): TrainingStats {
  const trainedDateSet = new Set<string>(logs.map((l) => l.dateKey));
  const today = new Date();
  const todayKey = getTodayDateKey();
  const currentYearMonth = todayKey.slice(0, 7);

  // Start of current week (Monday)
  const dayOfWeek = today.getDay(); // 0 = Sun, 1 = Mon ...
  const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - diffToMonday);

  let monthDaysTrained = 0;
  let weekDaysTrained = 0;

  trainedDateSet.forEach((dk) => {
    if (dk.startsWith(currentYearMonth)) {
      monthDaysTrained += 1;
    }
    const [y, m, d] = dk.split('-').map(Number);
    if (y && m && d) {
      const dateObj = new Date(y, m - 1, d);
      if (dateObj >= monday && dateObj <= new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59)) {
        weekDaysTrained += 1;
      }
    }
  });

  // Consecutive trained days streak ending today or yesterday
  let currentStreakDays = 0;
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const formatCursor = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

  if (!trainedDateSet.has(formatCursor(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (trainedDateSet.has(formatCursor(cursor))) {
    currentStreakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Last 28 days timeline
  const weekdayNames = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  const last28Days: TrainingStats['last28Days'] = [];
  for (let i = 27; i >= 0; i--) {
    const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = formatCursor(dt);
    last28Days.push({
      dateKey: key,
      dayNum: String(dt.getDate()).padStart(2, '0'),
      weekdayShort: weekdayNames[dt.getDay()],
      trained: trainedDateSet.has(key),
      isToday: key === todayKey,
    });
  }

  const totalVolumeKg = logs.reduce((acc, l) => acc + (l.totalVolumeKg || 0), 0);
  const totalMinutes = logs.reduce((acc, l) => acc + (l.durationMinutes || 0), 0);
  const safeGoal = Math.max(1, weeklyGoalDays || 4);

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
    last28Days,
  };
}
