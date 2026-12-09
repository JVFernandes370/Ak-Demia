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
  seasonDisplayNameMax: 40,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  goal: GoalType;
  weeklyGoalDays: number;
  heightCm: number;
  age: number;
  birthDate?: string;
  trainerName: string;
  trainerCref: string;
  reassessmentMonths?: ReassessmentMonths;
  workoutReminderEnabled?: boolean;
  friendRequestAlertsEnabled?: boolean;
  reassessmentAlertsEnabled?: boolean;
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
  startedDateKey?: string;
  countsForFoguinho?: boolean;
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

export type SeasonLevelNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface SeasonLevelDef {
  level: SeasonLevelNumber;
  name: string;
  shortTitle: string;
  minWorkouts: number;
  maxWorkouts: number | null;
  rangeLabel: string;
  accentHex: string;
}

export interface SeasonInfo {
  id: string;
  semester: 1 | 2;
  year: number;
  label: string;
  rangeLabel: string;
  startDateKey: string;
  endDateKey: string;
  nextResetDateLabel: string;
  daysRemaining: number;
  totalSeasonDays: number;
  seasonElapsedPct: number;
}

export interface SeasonProgressInfo {
  season: SeasonInfo;
  previousSeasonWorkouts: number;
  seasonWorkouts: number;
  seasonVolumeKg: number;
  currentLevel: SeasonLevelDef;
  previousLevel: SeasonLevelDef;
  nextLevel: SeasonLevelDef | null;
  leveledUp: boolean;
  workoutsToNextLevel: number;
  levelProgressPct: number;
  milestoneStep: number;
  milestonesHit: number;
  currentMilestoneTarget: number;
  milestoneProgress: number;
  workoutsToNextMilestone: number;
  justHitMilestone: boolean;
  achievedMilestoneNumber: number | null;
  cycleCodes: string[];
  completedCodesInCycle: string[];
  justCompletedCycle: boolean;
  completedCyclesInSeason: number;
  foguinhoResetByInactivity?: boolean;
  daysSinceLastWorkout?: number | null;
  daysUntilFoguinhoReset?: number | null;
}

export interface SeasonLeaderboardEntry {
  id: string;
  ownerId: string;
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
  updatedAt?: Timestamp;
}

export type FriendshipStatus = 'pending' | 'accepted';

export interface AthleteProfile {
  ownerId: string;
  friendCode: string;
  displayName: string;
  levelNumber: SeasonLevelNumber;
  levelName: string;
  seasonWorkouts: number;
  totalDaysTrained: number;
  currentStreakDays: number;
  trophiesCount: number;
  acceptsFriendRequests: boolean;
  updatedAt?: Timestamp;
}

export interface Friendship {
  id: string;
  userIds: [string, string];
  requesterId: string;
  recipientId: string;
  requesterName: string;
  recipientName: string;
  status: FriendshipStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ExerciseRunStatus = 'idle' | 'active' | 'paused' | 'completed';

export interface ExerciseRunSnapshot {
  status: ExerciseRunStatus;
  completedSets: boolean[];
  actualWeightKg: number;
  actualReps: number;
}

export interface ActiveWorkoutSession {
  ownerId: string;
  workoutId: string;
  workoutCode: string;
  workoutTitle: string;
  status: 'active' | 'paused';
  startedAtMs: number;
  startedDateKey?: string;
  elapsedSeconds: number;
  exercisesJson: string;
  updatedAt?: Timestamp;
}

export type NutritionGoalType =
  | 'hipertrofia'
  | 'emagrecimento'
  | 'definicao'
  | 'forca'
  | 'resistencia'
  | 'saude';

export type NutritionBudgetTier = 'economico' | 'moderado' | 'flexivel';

export type NutritionDietaryStyle =
  | 'onivoro'
  | 'sem_carne_vermelha'
  | 'vegetariano'
  | 'vegano'
  | 'low_carb';

export type NutritionAllergyKey =
  | 'lactose'
  | 'gluten'
  | 'ovo'
  | 'amendoim_castanhas'
  | 'frutos_do_mar'
  | 'soja'
  | 'peixe';

export type NutritionComorbidityKey =
  | 'diabetes'
  | 'hipertensao'
  | 'tireoide'
  | 'colesterol_alto'
  | 'gastrite_refluxo'
  | 'resistencia_insulina'
  | 'renal';

export type NutritionSupplementPreference = 'nenhum' | 'basico' | 'completo';

export type NutritionTrainingTime = 'manha' | 'tarde' | 'noite' | 'variavel';

export interface NutritionDailyTargets {
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  waterLiters: number;
  estimatedMonthlyCostLabel: string;
}

export interface NutritionMeal {
  name: string;
  suggestedTime: string;
  purpose: string;
  approxCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  foods: string[];
  swapOptions: string[];
  prepTip: string;
}

export interface NutritionSupplement {
  name: string;
  dosage: string;
  timing: string;
  purpose: string;
  evidenceNote: string;
}

export interface NutritionGuideline {
  title: string;
  guidance: string;
  reference: string;
}

export interface NutritionPlan {
  ownerId: string;
  goal: NutritionGoalType;
  mealsPerDay: number;
  budgetTier: NutritionBudgetTier;
  monthlyBudgetBrl: number;
  dietaryStyle: NutritionDietaryStyle;
  allergies: NutritionAllergyKey[];
  allergyNotes: string;
  comorbidities?: NutritionComorbidityKey[];
  comorbidityNotes?: string;
  supplementPreference: NutritionSupplementPreference;
  trainingTime: NutritionTrainingTime;
  summary: string;
  dailyTargets: NutritionDailyTargets;
  meals: NutritionMeal[];
  supplements: NutritionSupplement[];
  healthGuidelines: NutritionGuideline[];
  shoppingList: string[];
  disclaimer: string;
  updatedAt?: Timestamp;
}

export type GeneratedNutritionResult = Omit<NutritionPlan, 'ownerId' | 'updatedAt'>;



