import type { Timestamp } from 'firebase/firestore';

export type GoalType =
  | 'hipertrofia'
  | 'emagrecimento'
  | 'resistencia'
  | 'forca'
  | 'condicionamento';

export type WorkoutCoverKey = 'upper' | 'lower' | 'back' | 'hero';

export type DifficultyLevel = 'iniciante' | 'intermediario' | 'avancado';

export type FeelingType = 'otimo' | 'bom' | 'intenso' | 'cansado';

export type ReassessmentMonths = 1 | 3 | 6;

export const BLUEPRINT_LIMITS = {
  idRegex: /^[a-zA-Z0-9_\-]+$/,
  dateKeyRegex: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  displayNameMax: 80,
  emailMax: 120,
  trainerNameMax: 80,
  trainerCrefMax: 40,
  workoutTitleMax: 80,
  workoutCodeMax: 10,
  workoutFocusMax: 80,
  workoutScheduleMax: 60,
  workoutNotesMax: 400,
  exerciseNameMax: 80,
  muscleGroupMax: 50,
  repsMax: 24,
  howToMax: 800,
  postureTipMax: 300,
  exerciseSummaryMax: 1000,
  metricNotesMax: 200,
  avatarDataUrlMax: 45000,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  goal: GoalType;
  weeklyGoalDays: number;
  heightCm: number;
  age: number;
  trainerName: string;
  trainerCref: string;
  reassessmentMonths?: ReassessmentMonths;
  starterSeeded: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserAvatar {
  ownerId: string;
  photoDataUrl: string;
  updatedAt?: Timestamp;
}

export interface WorkoutPlan {
  id: string;
  ownerId: string;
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
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorkoutExercise {
  id: string;
  ownerId: string;
  workoutId: string;
  name: string;
  muscleGroup: string;
  sets: number;
  reps: string;
  idealWeightKg: number;
  restSeconds: number;
  howTo: string;
  postureTip: string;
  orderIndex: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorkoutLog {
  id: string;
  ownerId: string;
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
  status: 'completed';
  createdAt?: Timestamp;
}

export interface BodyMetric {
  id: string;
  ownerId: string;
  dateKey: string;
  weightKg: number;
  heightCm?: number;
  bodyFatPct: number;
  muscleMassKg: number;
  chestCm?: number;
  waistCm: number;
  hipCm?: number;
  armCm?: number;
  thighCm?: number;
  calfCm?: number;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GeneratedExerciseDraft {
  name: string;
  muscleGroup: string;
  sets: number;
  reps: string;
  idealWeightKg: number;
  restSeconds: number;
  howTo: string;
  postureTip: string;
}

export interface GeneratedWorkoutDraft {
  code: string;
  title: string;
  focus: string;
  daySchedule: string;
  notes: string;
  coverKey: WorkoutCoverKey;
  estimatedMinutes: number;
  difficulty: DifficultyLevel;
  exercises: GeneratedExerciseDraft[];
}

export interface GeneratedProgramResult {
  summary: string;
  adaptationNotes: string;
  workouts: GeneratedWorkoutDraft[];
}

export const GOAL_LABELS: Record<GoalType, string> = {
  hipertrofia: 'Hipertrofia',
  emagrecimento: 'Emagrecimento',
  resistencia: 'Resistência',
  forca: 'Ganho de Força',
  condicionamento: 'Condicionamento',
};

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  iniciante: 'Iniciante',
  intermediario: 'Intermediário',
  avancado: 'Avançado',
};

export const FEELING_LABELS: Record<FeelingType, string> = {
  otimo: 'Ótimo ritmo',
  bom: 'Consistente',
  intenso: 'Muito intenso',
  cansado: 'Desgastante',
};
