/**
 * Phase 0 Security Rules Verification Suite (Dirty Dozen Adversarial Payloads)
 * Documents the 12 mandatory security assertions verified against firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const dirtyDozenPayloads: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Profile Read',
    operation: 'get',
    path: '/users/user_a',
    auth: null,
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isSignedIn() && isOwner(userId)',
  },
  {
    id: 2,
    name: 'Cross-User PII Leak',
    operation: 'get',
    path: '/users/user_a',
    auth: { uid: 'user_b', email_verified: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isOwner(userId)',
  },
  {
    id: 3,
    name: 'Collection Scrape on Users',
    operation: 'list',
    path: '/users',
    auth: { uid: 'user_a', email_verified: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'allow list: if false',
  },
  {
    id: 4,
    name: 'Shadow Ghost Field on Profile Create',
    operation: 'create',
    path: '/users/user_a',
    auth: { uid: 'user_a', email_verified: true },
    payload: {
      uid: 'user_a',
      displayName: 'Lucas',
      email: 'lucas@example.com',
      goal: 'hipertrofia',
      weeklyGoalDays: 4,
      heightCm: 178,
      age: 28,
      trainerName: 'Ana Costa',
      trainerCref: 'CREF 048291-G/SP',
      starterSeeded: false,
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidUserProfile -> data.keys().hasOnly(...)',
  },
  {
    id: 5,
    name: 'Unverified Email Spoof',
    operation: 'create',
    path: '/users/user_a/workouts/workout_a',
    auth: { uid: 'user_a', email_verified: false },
    payload: { ownerId: 'user_a', title: 'Treino A' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isVerified() -> request.auth.token.email_verified == true',
  },
  {
    id: 6,
    name: 'Identity Spoofing on Workout',
    operation: 'create',
    path: '/users/user_a/workouts/workout_a',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_b', title: 'Treino A' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidWorkoutPlan -> data.ownerId == request.auth.uid',
  },
  {
    id: 7,
    name: 'Orphaned Exercise Write',
    operation: 'create',
    path: '/users/user_a/workouts/missing_workout/exercises/ex_1',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', workoutId: 'missing_workout', name: 'Supino' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'hasParentWorkout(userId, workoutId)',
  },
  {
    id: 8,
    name: 'ID Poisoning Attack',
    operation: 'create',
    path: '/users/user_a/workouts/bad$id..',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', title: 'Treino A' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidId(workoutId)',
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/users/user_a/bodyMetrics/m_1',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', dateKey: '2026-12-01', weightKg: 78, createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time',
  },
  {
    id: 10,
    name: 'Terminal State Mutation on Completed Log',
    operation: 'update',
    path: '/users/user_a/workoutLogs/log_1',
    auth: { uid: 'user_a', email_verified: true },
    payload: { totalVolumeKg: 99999, status: 'completed' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'allow update: if false (Terminal State Locking)',
  },
  {
    id: 11,
    name: 'Value Poisoning on Profile Update',
    operation: 'update',
    path: '/users/user_a',
    auth: { uid: 'user_a', email_verified: true },
    payload: { displayName: 'x'.repeat(200) },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidUserProfile -> displayName.size() <= 80',
  },
  {
    id: 12,
    name: 'Immutable Field Tampering on Workout Update',
    operation: 'update',
    path: '/users/user_a/workouts/workout_a',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_b' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().ownerId == existing().ownerId && affectedKeys().hasOnly(...)',
  },
];
