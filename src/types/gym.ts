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
  feedbackMessageMax: 1000,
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
  stretchingGuide?: string;
  optionalCardio?: string;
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

export interface EvolutionAiContext {
  assessmentsCount: number;
  latestAssessmentDate?: string;
  latestMeasurements?: {
    weightKg?: number;
    heightCm?: number;
    bmi?: number;
    bodyFatPct?: number;
    muscleMassKg?: number;
    chestCm?: number;
    waistCm?: number;
    hipCm?: number;
    armCm?: number;
    thighCm?: number;
    calfCm?: number;
  };
  progressDeltas?: {
    weightDeltaKg?: number;
    muscleDeltaKg?: number;
    bodyFatDeltaPct?: number;
    waistDeltaCm?: number;
  };
  evolutionNotes: string[];
  trainingRhythm: {
    totalWorkoutsLogged: number;
    workoutsLast30Days: number;
    avgWorkoutsPerWeek: number;
    avgDurationMinutes: number | null;
    predominantFeeling: FeelingType | null;
    tiredOrIntenseRatioPct: number;
    lastWorkoutDate?: string;
  };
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

// --- Rodízio Social Group Workout Types ---

export type RotisserieStatus =
  | 'scheduled'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type RotisserieMemberRole = 'creator' | 'guest';

export type RotisserieInvitationStatus = 'pending' | 'accepted' | 'declined' | 'left';

export type RotisserieNotificationType =
  | 'invite'
  | 'accepted'
  | 'declined'
  | 'time_changed'
  | 'location_changed'
  | 'cancelled'
  | 'reminder'
  | 'reward'
  | 'referral_reward'
  | 'workout_reminder'
  | 'workout_unfinished'
  | 'inactivity'
  | 'friend_activity'
  | 'foguinho_achievement'
  | 'referral_nudge'
  | 'rodizio_checkin_open'
  | 'mission'
  | 'news';

export type NotificationPersonality = 'ironico' | 'equilibrado' | 'motivacional';
export type NotificationStyle = 'ironico' | 'motivacional' | 'divertido';
export type NotificationCategory =
  | 'workout_reminder'
  | 'workout_unfinished'
  | 'inactivity'
  | 'friend_activity'
  | 'foguinho_achievement'
  | 'rodizio'
  | 'referral'
  | 'missions'
  | 'news';

export interface Rotisserie {
  id: string;
  creatorId: string;
  creatorName: string;
  title: string;
  locationName: string;
  address: string;
  placeId?: string;
  latitude: number;
  longitude: number;
  scheduledAt?: Timestamp;
  scheduledAtMs: number;
  dateKey: string;
  timezone: string;
  status: RotisserieStatus;
  inviteToken: string;
  maxParticipants: number;
  memberIds: string[];
  confirmedIds: string[];
  checkedInIds: string[];
  validCheckinsCount: number;
  pointsPerParticipant: number;
  rewardsDistributed: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RotisserieMember {
  id: string;
  rotisserieId: string;
  userId: string;
  displayName: string;
  avatarUrl: string;
  role: RotisserieMemberRole;
  invitationStatus: RotisserieInvitationStatus;
  invitedVia: 'app' | 'link';
  checkedIn: boolean;
  checkedInAtMs: number;
  joinedAtMs: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RotisserieInvitePreview {
  inviteToken: string;
  rotisserieId: string;
  creatorId: string;
  creatorName: string;
  title: string;
  locationName: string;
  address: string;
  latitude: number;
  longitude: number;
  scheduledAtMs: number;
  dateKey: string;
  timezone: string;
  status: RotisserieStatus;
  confirmedCount: number;
  maxParticipants: number;
  slotsAvailable: number;
  alreadyMember?: boolean;
  alreadyConfirmed?: boolean;
  hasDailyClaimConflict?: boolean;
}

export interface RotisserieReward {
  id: string;
  rotisserieId: string;
  userId: string;
  eventTitle: string;
  eventDateKey: string;
  validParticipantsCount: number;
  points: number;
  viewerIds: string[];
  createdAt?: Timestamp;
}

export interface RotisserieNotification {
  id: string;
  userId: string;
  actorId: string;
  rotisserieId: string;
  type: RotisserieNotificationType;
  category?: NotificationCategory;
  eventKey?: string;
  tone?: NotificationStyle;
  templateId?: string;
  dedupeKey?: string;
  deepLink?: string;
  isTransactional?: boolean;
  deferredUntilMs?: number;
  title: string;
  body: string;
  read: boolean;
  createdAt?: Timestamp;
}

export interface NotificationSettings {
  ownerId: string;
  personality: NotificationPersonality;
  workoutRemindersEnabled: boolean;
  friendActivitiesEnabled: boolean;
  rodizioEnabled: boolean;
  foguinhoAchievementsEnabled: boolean;
  missionsChallengesEnabled: boolean;
  appNewsEnabled: boolean;
  pushEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  preferredWorkoutTime: string;
  restDays: number[];
  unfinishedIntervalMinutes: number;
  timezone: string;
  recentTemplateIds: string[];
  recentDedupeKeys: string[];
  dailyBehavioralDateKey: string;
  dailyBehavioralCount: number;
  lastReturnDateKey: string;
  updatedAt?: Timestamp;
}

export interface NotificationTemplateRecord {
  id: string;
  ownerId?: string;
  templateId: string;
  category: NotificationCategory;
  eventKey: string;
  style: NotificationStyle;
  title: string;
  body: string;
  variables: string[];
  active: boolean;
  campaignTag?: string;
  isCustom?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SelectedLocation {
  locationName: string;
  address: string;
  placeId: string;
  latitude: number;
  longitude: number;
}

export const ROTISSERIE_STATUS_LABELS: Record<RotisserieStatus, string> = {
  scheduled: 'Agendado',
  confirmed: 'Confirmado',
  in_progress: 'Em andamento',
  completed: 'Concluído',
  cancelled: 'Cancelado',
};

export const ROTISSERIE_INVITE_STATUS_LABELS: Record<RotisserieInvitationStatus, string> = {
  pending: 'Pendente',
  accepted: 'Confirmado',
  declined: 'Recusado',
  left: 'Saiu',
};

// --- Indique e Ganhe (Referral & Rewards) Types ---

export const REFERRAL_REWARD_ORIGIN = 'Indicação de novo usuário' as const;

export type ReferralStatus = 'completed' | 'rejected';

export interface ReferralCodeDoc {
  code: string;
  ownerId: string;
  ownerName: string;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ReferralRecord {
  id: string;
  referrerId: string;
  referrerName: string;
  referredUserId: string;
  referredName: string;
  referralCode: string;
  status: ReferralStatus;
  createdAt?: Timestamp;
  convertedAt?: Timestamp;
}

export interface ReferralReward {
  id: string;
  referralId: string;
  userId: string;
  referredUserId: string;
  referredName: string;
  points: number;
  origin: typeof REFERRAL_REWARD_ORIGIN;
  dateKey: string;
  createdAt?: Timestamp;
}

export interface ReferralStats {
  totalReferrals: number;
  validReferrals: number;
  totalPoints: number;
}

// --- Settings & User Feedback Types ---

export type SettingsTabId =
  | 'perfil'
  | 'privacidade'
  | 'ia'
  | 'notificacoes'
  | 'compartilhamento'
  | 'comentarios';

export type UserFeedbackCategory = 'sugestao' | 'elogio' | 'bug' | 'outro';

export interface UserFeedbackRecord {
  id: string;
  ownerId: string;
  category: UserFeedbackCategory;
  rating: number;
  message: string;
  createdAt?: Timestamp;
}





