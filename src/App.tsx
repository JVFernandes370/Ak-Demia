import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Bot, Dumbbell, Flame, TrendingUp, User as UserIcon } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { useTheme } from './lib/theme';
import {
  acceptFriendRequest,
  computeAthleteAchievements,
  computeSeasonProgress,
  computeTrainingStats,
  computeWorkoutRotation,
  deriveFriendCode,
  ensureUserProfile,
  fetchAthleteProfilesByIds,
  getCurrentSeasonInfo,
  getFriendOtherUserId,
  getSeasonLevelByNumber,
  MILESTONE_STEP,
  removeFriendship,
  SEASON_LEVELS,
  seedStarterProgram,
  sendFriendRequest,
  sortLeaderboardEntries,
  syncAthleteProfile,
  syncSeasonLeaderboardEntry,
} from './lib/gymService';
import type {
  AthleteProfile,
  BodyMetric,
  Friendship,
  SeasonLeaderboardEntry,
  SeasonLevelNumber,
  UserAvatar,
  UserProfile,
  WorkoutLog,
  WorkoutPlan,
} from './types/gym';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { WorkoutsTab } from './components/WorkoutsTab';
import { RodizioTab } from './components/RodizioTab';
import { WorkoutRunnerSheet } from './components/WorkoutRunnerSheet';
import {
  WorkoutCelebrationOverlay,
  type CelebrationPayload,
} from './components/WorkoutCelebrationOverlay';
import { PersonalTab } from './components/PersonalTab';
import { ProgressTab } from './components/ProgressTab';
import { ProfileTab } from './components/ProfileTab';

type AppTab = 'treinos' | 'rodizio' | 'evolucao' | 'personal' | 'perfil';

function GymAppShell() {
  const { themePreference, setThemePreference, isDark } = useTheme();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | null>(null);
  const [workouts, setWorkouts] = useState<WorkoutPlan[]>([]);
  const [logs, setLogs] = useState<WorkoutLog[]>([]);
  const [metrics, setMetrics] = useState<BodyMetric[]>([]);
  const [loadingWorkouts, setLoadingWorkouts] = useState(true);
  const [logsLoaded, setLogsLoaded] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [leaderboard, setLeaderboard] = useState<SeasonLeaderboardEntry[]>([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(true);
  const [myLeaderboardEntry, setMyLeaderboardEntry] = useState<SeasonLeaderboardEntry | null>(null);
  const [myLeaderboardLoaded, setMyLeaderboardLoaded] = useState(false);
  const [togglingVisibility, setTogglingVisibility] = useState(false);
  const lastSyncedSignatureRef = useRef<string | null>(null);

  // Friends & Social Athlete Profile state
  const [myAthleteProfile, setMyAthleteProfile] = useState<AthleteProfile | null>(null);
  const [myAthleteProfileLoaded, setMyAthleteProfileLoaded] = useState(false);
  const [togglingAcceptsRequests, setTogglingAcceptsRequests] = useState(false);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(true);
  const [friendProfiles, setFriendProfiles] = useState<Record<string, AthleteProfile>>({});
  const lastSyncedAthleteSigRef = useRef<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('treinos');
  const [selectedWorkout, setSelectedWorkout] = useState<WorkoutPlan | null>(null);
  const [personalJumpWorkoutId, setPersonalJumpWorkoutId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [quoteAccessKey, setQuoteAccessKey] = useState(0);
  const [celebrationData, setCelebrationData] = useState<CelebrationPayload | null>(null);
  const [previewLevel, setPreviewLevel] = useState<SeasonLevelNumber>(1);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 3500);
  };

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setQuoteAccessKey((prev) => prev + 1);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setQuoteAccessKey((prev) => prev + 1);
      if (!nextUser) {
        setProfile(null);
        setCustomAvatarUrl(null);
        setWorkouts([]);
        setLogs([]);
        setLogsLoaded(false);
        setMetrics([]);
        setLeaderboard([]);
        setMyLeaderboardEntry(null);
        setMyLeaderboardLoaded(false);
        setMyAthleteProfile(null);
        setMyAthleteProfileLoaded(false);
        setFriendships([]);
        setFriendProfiles({});
        lastSyncedSignatureRef.current = null;
        lastSyncedAthleteSigRef.current = null;
        setSelectedWorkout(null);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid || null;
  const emailVerified = Boolean(user?.emailVerified);

  // Bootstrap profile and subscribe to scoped collections only when authenticated & verified
  useEffect(() => {
    if (!authReady || !user || !uid || !emailVerified) return;

    let cancelled = false;
    setLoadingWorkouts(true);
    setLoadingFriends(true);

    ensureUserProfile(user)
      .then((initialProfile) => {
        if (!cancelled) setProfile(initialProfile);
      })
      .catch((err) => {
        console.error(err);
      });

    const profilePath = `users/${uid}`;
    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, profilePath),
    );

    const avatarPath = `users/${uid}/avatar/profile`;
    const unsubAvatar = onSnapshot(
      doc(db, 'users', uid, 'avatar', 'profile'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserAvatar;
          setCustomAvatarUrl(data.photoDataUrl || null);
        } else {
          setCustomAvatarUrl(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, avatarPath),
    );

    const workoutsPath = `users/${uid}/workouts`;
    const workoutsQuery = query(
      collection(db, 'users', uid, 'workouts'),
      where('ownerId', '==', uid),
      limit(30),
    );
    const unsubWorkouts = onSnapshot(
      workoutsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkoutPlan, 'id'>) }))
          .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
        setWorkouts(list);
        setLoadingWorkouts(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, workoutsPath),
    );

    const logsPath = `users/${uid}/workoutLogs`;
    const logsQuery = query(
      collection(db, 'users', uid, 'workoutLogs'),
      where('ownerId', '==', uid),
      limit(250),
    );
    const unsubLogs = onSnapshot(
      logsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkoutLog, 'id'>) }))
          .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
        setLogs(list);
        setLogsLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, logsPath),
    );

    const metricsPath = `users/${uid}/bodyMetrics`;
    const metricsQuery = query(
      collection(db, 'users', uid, 'bodyMetrics'),
      where('ownerId', '==', uid),
      limit(60),
    );
    const unsubMetrics = onSnapshot(
      metricsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<BodyMetric, 'id'>) }))
          .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
        setMetrics(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, metricsPath),
    );

    const activeSeasonId = getCurrentSeasonInfo().id;
    const leaderboardPath = 'seasonLeaderboard';
    const leaderboardQuery = query(
      collection(db, 'seasonLeaderboard'),
      where('seasonId', '==', activeSeasonId),
      where('isPublic', '==', true),
      limit(50),
    );
    const unsubLeaderboard = onSnapshot(
      leaderboardQuery,
      (snap) => {
        const entries = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SeasonLeaderboardEntry, 'id'>),
        }));
        setLeaderboard(sortLeaderboardEntries(entries));
        setLoadingLeaderboard(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, leaderboardPath),
    );

    const myEntryId = `${activeSeasonId}_${uid}`;
    const myEntryPath = `seasonLeaderboard/${myEntryId}`;
    const unsubMyLeaderboard = onSnapshot(
      doc(db, 'seasonLeaderboard', myEntryId),
      (snap) => {
        if (snap.exists()) {
          setMyLeaderboardEntry({
            id: snap.id,
            ...(snap.data() as Omit<SeasonLeaderboardEntry, 'id'>),
          });
        } else {
          setMyLeaderboardEntry(null);
        }
        setMyLeaderboardLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.GET, myEntryPath),
    );

    const myAthletePath = `athleteProfiles/${uid}`;
    const unsubMyAthlete = onSnapshot(
      doc(db, 'athleteProfiles', uid),
      (snap) => {
        if (snap.exists()) {
          setMyAthleteProfile(snap.data() as AthleteProfile);
        } else {
          setMyAthleteProfile(null);
        }
        setMyAthleteProfileLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.GET, myAthletePath),
    );

    const friendshipsPath = 'friendships';
    const friendshipsQuery = query(
      collection(db, 'friendships'),
      where('userIds', 'array-contains', uid),
      limit(50),
    );
    const unsubFriendships = onSnapshot(
      friendshipsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Friendship, 'id'>),
        }));
        setFriendships(list);
        setLoadingFriends(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, friendshipsPath),
    );

    return () => {
      cancelled = true;
      unsubProfile();
      unsubAvatar();
      unsubWorkouts();
      unsubLogs();
      unsubMetrics();
      unsubLeaderboard();
      unsubMyLeaderboard();
      unsubMyAthlete();
      unsubFriendships();
    };
  }, [authReady, uid, emailVerified]);

  const stats = useMemo(
    () => computeTrainingStats(logs, profile?.weeklyGoalDays || 4),
    [logs, profile?.weeklyGoalDays],
  );

  const rotation = useMemo(
    () => computeWorkoutRotation(workouts, logs),
    [workouts, logs],
  );

  const seasonProgress = useMemo(
    () => computeSeasonProgress(workouts, logs),
    [workouts, logs],
  );

  const isPublicInRanking = myLeaderboardEntry ? myLeaderboardEntry.isPublic : true;

  const myRankPosition = useMemo(() => {
    if (!uid || !isPublicInRanking) return null;
    const idx = leaderboard.findIndex((entry) => entry.ownerId === uid);
    return idx >= 0 ? idx + 1 : null;
  }, [leaderboard, uid, isPublicInRanking]);

  const achievements = useMemo(
    () => computeAthleteAchievements(stats, seasonProgress, myRankPosition),
    [stats, seasonProgress, myRankPosition],
  );

  const myFriendCode = useMemo(
    () => myAthleteProfile?.friendCode || (uid ? deriveFriendCode(uid) : 'FF000000'),
    [myAthleteProfile?.friendCode, uid],
  );

  const acceptsFriendRequests = myAthleteProfile ? myAthleteProfile.acceptsFriendRequests : true;

  const acceptedFriendIds = useMemo(() => {
    if (!uid) return [];
    return friendships
      .filter((f) => f.status === 'accepted')
      .map((f) => getFriendOtherUserId(f, uid));
  }, [friendships, uid]);

  const pendingIncomingCount = useMemo(() => {
    if (!uid) return 0;
    return friendships.filter((f) => f.status === 'pending' && f.recipientId === uid).length;
  }, [friendships, uid]);

  const refreshFriendProfiles = useCallback(async () => {
    if (acceptedFriendIds.length === 0) {
      setFriendProfiles({});
      return;
    }
    const fetched = await fetchAthleteProfilesByIds(acceptedFriendIds);
    setFriendProfiles(fetched);
  }, [acceptedFriendIds]);

  useEffect(() => {
    refreshFriendProfiles().catch((err) => console.error(err));
  }, [refreshFriendProfiles]);

  // Quota-safe sync: only writes to Firestore when computed season stats differ from stored leaderboard entry
  useEffect(() => {
    if (!uid || !emailVerified || !profile || !logsLoaded || !myLeaderboardLoaded) return;

    const cleanName = (profile.displayName || 'Atleta').trim().slice(0, 40) || 'Atleta';
    const nextVolume = Number(seasonProgress.seasonVolumeKg.toFixed(1));
    const desiredPublic = myLeaderboardEntry ? myLeaderboardEntry.isPublic : true;

    const alreadySynced =
      myLeaderboardEntry !== null &&
      myLeaderboardEntry.seasonId === seasonProgress.season.id &&
      myLeaderboardEntry.displayName === cleanName &&
      myLeaderboardEntry.seasonWorkouts === seasonProgress.seasonWorkouts &&
      myLeaderboardEntry.currentStreakDays === stats.currentStreakDays &&
      Math.round(myLeaderboardEntry.totalVolumeKg) === Math.round(nextVolume) &&
      myLeaderboardEntry.levelNumber === seasonProgress.currentLevel.level &&
      myLeaderboardEntry.levelName === seasonProgress.currentLevel.name &&
      myLeaderboardEntry.milestonesHit === seasonProgress.milestonesHit &&
      myLeaderboardEntry.completedCycles === seasonProgress.completedCyclesInSeason &&
      myLeaderboardEntry.isPublic === desiredPublic;

    if (alreadySynced) return;

    const signature = [
      seasonProgress.season.id,
      cleanName,
      seasonProgress.seasonWorkouts,
      stats.currentStreakDays,
      Math.round(nextVolume),
      seasonProgress.currentLevel.level,
      seasonProgress.milestonesHit,
      seasonProgress.completedCyclesInSeason,
      desiredPublic,
    ].join('|');

    if (lastSyncedSignatureRef.current === signature) return;
    lastSyncedSignatureRef.current = signature;

    syncSeasonLeaderboardEntry(uid, {
      seasonId: seasonProgress.season.id,
      displayName: cleanName,
      seasonWorkouts: seasonProgress.seasonWorkouts,
      currentStreakDays: stats.currentStreakDays,
      totalVolumeKg: nextVolume,
      levelNumber: seasonProgress.currentLevel.level,
      levelName: seasonProgress.currentLevel.name,
      milestonesHit: seasonProgress.milestonesHit,
      completedCycles: seasonProgress.completedCyclesInSeason,
      isPublic: desiredPublic,
    }).catch((err) => {
      lastSyncedSignatureRef.current = null;
      console.error(err);
    });
  }, [
    uid,
    emailVerified,
    profile,
    logsLoaded,
    myLeaderboardLoaded,
    myLeaderboardEntry,
    seasonProgress,
    stats.currentStreakDays,
  ]);

  // Quota-safe sync for /athleteProfiles/{uid} (Social Friend Card, Zero PII)
  useEffect(() => {
    if (!uid || !emailVerified || !profile || !logsLoaded || !myAthleteProfileLoaded) return;

    const cleanName = (profile.displayName || 'Atleta').trim().slice(0, 40) || 'Atleta';
    const desiredAccepts = myAthleteProfile ? myAthleteProfile.acceptsFriendRequests : true;
    const code = myAthleteProfile?.friendCode || deriveFriendCode(uid);

    const alreadySynced =
      myAthleteProfile !== null &&
      myAthleteProfile.friendCode === code &&
      myAthleteProfile.displayName === cleanName &&
      myAthleteProfile.levelNumber === seasonProgress.currentLevel.level &&
      myAthleteProfile.levelName === seasonProgress.currentLevel.name &&
      myAthleteProfile.seasonWorkouts === seasonProgress.seasonWorkouts &&
      myAthleteProfile.totalDaysTrained === stats.totalDaysTrained &&
      myAthleteProfile.currentStreakDays === stats.currentStreakDays &&
      myAthleteProfile.trophiesCount === achievements.trophiesCount &&
      myAthleteProfile.acceptsFriendRequests === desiredAccepts;

    if (alreadySynced) return;

    const signature = [
      code,
      cleanName,
      seasonProgress.currentLevel.level,
      seasonProgress.seasonWorkouts,
      stats.totalDaysTrained,
      stats.currentStreakDays,
      achievements.trophiesCount,
      desiredAccepts,
    ].join('|');

    if (lastSyncedAthleteSigRef.current === signature) return;
    lastSyncedAthleteSigRef.current = signature;

    syncAthleteProfile(uid, {
      friendCode: code,
      displayName: cleanName,
      levelNumber: seasonProgress.currentLevel.level,
      levelName: seasonProgress.currentLevel.name,
      seasonWorkouts: seasonProgress.seasonWorkouts,
      totalDaysTrained: stats.totalDaysTrained,
      currentStreakDays: stats.currentStreakDays,
      trophiesCount: achievements.trophiesCount,
      acceptsFriendRequests: desiredAccepts,
    }).catch((err) => {
      lastSyncedAthleteSigRef.current = null;
      console.error(err);
    });
  }, [
    uid,
    emailVerified,
    profile,
    logsLoaded,
    myAthleteProfileLoaded,
    myAthleteProfile,
    seasonProgress.currentLevel.level,
    seasonProgress.currentLevel.name,
    seasonProgress.seasonWorkouts,
    stats.totalDaysTrained,
    stats.currentStreakDays,
    achievements.trophiesCount,
  ]);

  const latestMetric = useMemo(() => {
    if (metrics.length === 0) return null;
    return [...metrics].sort((a, b) => b.dateKey.localeCompare(a.dateKey))[0];
  }, [metrics]);

  const effectiveAvatarUrl = customAvatarUrl || user?.photoURL || null;

  const handleSeedStarter = async () => {
    if (!uid || seeding) return;
    setSeeding(true);
    try {
      await seedStarterProgram(uid, 'Personal IA · ForjaFit');
      showToast('Ficha ABC padrão carregada com sucesso.');
    } finally {
      setSeeding(false);
    }
  };

  const handleToggleRankingVisibility = async () => {
    if (!uid || !profile || togglingVisibility) return;
    setTogglingVisibility(true);
    const nextPublic = !isPublicInRanking;
    try {
      const cleanName = (profile.displayName || 'Atleta').trim().slice(0, 40) || 'Atleta';
      await syncSeasonLeaderboardEntry(uid, {
        seasonId: seasonProgress.season.id,
        displayName: cleanName,
        seasonWorkouts: seasonProgress.seasonWorkouts,
        currentStreakDays: stats.currentStreakDays,
        totalVolumeKg: Number(seasonProgress.seasonVolumeKg.toFixed(1)),
        levelNumber: seasonProgress.currentLevel.level,
        levelName: seasonProgress.currentLevel.name,
        milestonesHit: seasonProgress.milestonesHit,
        completedCycles: seasonProgress.completedCyclesInSeason,
        isPublic: nextPublic,
      });
      showToast(
        nextPublic
          ? 'Você voltou a aparecer no ranking da temporada.'
          : 'Seu perfil foi ocultado do ranking público.',
      );
    } finally {
      setTogglingVisibility(false);
    }
  };

  const handleToggleAcceptsRequests = async () => {
    if (!uid || !profile || togglingAcceptsRequests) return;
    setTogglingAcceptsRequests(true);
    const nextAccepts = !acceptsFriendRequests;
    try {
      const cleanName = (profile.displayName || 'Atleta').trim().slice(0, 40) || 'Atleta';
      await syncAthleteProfile(uid, {
        friendCode: myFriendCode,
        displayName: cleanName,
        levelNumber: seasonProgress.currentLevel.level,
        levelName: seasonProgress.currentLevel.name,
        seasonWorkouts: seasonProgress.seasonWorkouts,
        totalDaysTrained: stats.totalDaysTrained,
        currentStreakDays: stats.currentStreakDays,
        trophiesCount: achievements.trophiesCount,
        acceptsFriendRequests: nextAccepts,
      });
      showToast(
        nextAccepts
          ? 'Você voltou a aceitar convites de amizade.'
          : 'Novos convites de amizade pausados.',
      );
    } finally {
      setTogglingAcceptsRequests(false);
    }
  };

  const handleSendFriendRequest = async (targetUid: string, targetDisplayName: string) => {
    if (!uid || !profile) return;
    await sendFriendRequest(uid, profile.displayName || 'Atleta', targetUid, targetDisplayName);
    showToast(`Convite enviado para ${targetDisplayName}.`);
  };

  const handleAcceptFriendRequest = async (friendshipId: string) => {
    if (!profile) return;
    await acceptFriendRequest(friendshipId, profile.displayName || 'Atleta');
    showToast('Amizade confirmada!');
  };

  const handleRemoveFriendship = async (friendshipId: string, label: string) => {
    await removeFriendship(friendshipId);
    showToast(label);
  };

  const handleGoToFriendsSection = () => {
    setSelectedWorkout(null);
    setActiveTab('perfil');
    window.setTimeout(() => {
      const el = document.getElementById('amigos-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
  };

  const handlePreviewWorkoutAnimation = () => {
    const canonicalCodes =
      workouts.length > 0
        ? Array.from(
            new Set(
              [...workouts]
                .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0))
                .map((w) => w.code.toUpperCase()),
            ),
          )
        : ['A', 'B', 'C'];
    const sampleWorkout = rotation.suggestedWorkout || workouts[0];
    const firstCode = sampleWorkout?.code?.toUpperCase() || canonicalCodes[0] || 'A';
    const nextSeasonCount = seasonProgress.seasonWorkouts + 1;
    const nextMilestonesHit = Math.floor(nextSeasonCount / MILESTONE_STEP);
    const hitMilestone = nextSeasonCount % MILESTONE_STEP === 0;

    setCelebrationData({
      workoutCode: firstCode,
      workoutTitle: sampleWorkout?.title || `Treino ${firstCode}`,
      durationMinutes: sampleWorkout?.estimatedMinutes || 50,
      totalVolumeKg: 4820,
      completedSets: 18,
      completedExercises: sampleWorkout?.exerciseCount || 6,
      isGrandCelebration: false,
      seasonProgress: {
        ...seasonProgress,
        previousSeasonWorkouts: seasonProgress.seasonWorkouts,
        seasonWorkouts: nextSeasonCount,
        milestonesHit: nextMilestonesHit,
        milestoneProgress: nextSeasonCount % MILESTONE_STEP,
        currentMilestoneTarget: (nextMilestonesHit + 1) * MILESTONE_STEP,
        workoutsToNextMilestone: MILESTONE_STEP - (nextSeasonCount % MILESTONE_STEP),
        justHitMilestone: hitMilestone,
        achievedMilestoneNumber: hitMilestone ? nextSeasonCount : null,
        cycleCodes: canonicalCodes,
        completedCodesInCycle: [firstCode],
        justCompletedCycle: false,
      },
    });
  };

  const handlePreviewCycleAnimation = () => {
    const canonicalCodes =
      workouts.length > 0
        ? Array.from(
            new Set(
              [...workouts]
                .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0))
                .map((w) => w.code.toUpperCase()),
            ),
          )
        : ['A', 'B', 'C', 'D', 'E'];
    const lastCode = canonicalCodes[canonicalCodes.length - 1] || 'C';

    const levelDef = getSeasonLevelByNumber(previewLevel);
    const prevLevelDef =
      previewLevel > 1
        ? getSeasonLevelByNumber((previewLevel - 1) as SeasonLevelNumber)
        : levelDef;
    const nextLevelDef =
      SEASON_LEVELS.find((l) => l.level === ((previewLevel + 1) as SeasonLevelNumber)) || null;

    // Sample 10-workout milestone count inside each of the 8 levels (10, 20, 30, 50, 70, 90, 110, 130)
    const sampleWorkoutsByLevel: Record<SeasonLevelNumber, number> = {
      1: 10,
      2: 20,
      3: 30,
      4: 50,
      5: 70,
      6: 90,
      7: 110,
      8: 130,
    };
    const simulatedWorkouts = sampleWorkoutsByLevel[previewLevel];
    const simulatedMilestones = Math.floor(simulatedWorkouts / MILESTONE_STEP);

    setCelebrationData({
      workoutCode: lastCode,
      workoutTitle: `Ficha ${canonicalCodes.join('')} completa`,
      durationMinutes: 55,
      totalVolumeKg: 6450,
      completedSets: 20,
      completedExercises: 6,
      isGrandCelebration: true,
      seasonProgress: {
        ...seasonProgress,
        previousSeasonWorkouts: simulatedWorkouts - 1,
        seasonWorkouts: simulatedWorkouts,
        currentLevel: levelDef,
        previousLevel: prevLevelDef,
        nextLevel: nextLevelDef,
        leveledUp: previewLevel > 1,
        workoutsToNextLevel: nextLevelDef ? Math.max(0, nextLevelDef.minWorkouts - simulatedWorkouts) : 0,
        levelProgressPct: nextLevelDef ? 65 : 100,
        milestonesHit: simulatedMilestones,
        currentMilestoneTarget: (simulatedMilestones + 1) * MILESTONE_STEP,
        milestoneProgress: 0,
        workoutsToNextMilestone: MILESTONE_STEP,
        justHitMilestone: true,
        achievedMilestoneNumber: simulatedWorkouts,
        cycleCodes: canonicalCodes,
        completedCodesInCycle: canonicalCodes,
        justCompletedCycle: true,
        completedCyclesInSeason: previewLevel * 2,
      },
    });

    setPreviewLevel((prev) => (prev >= 8 ? 1 : ((prev + 1) as SeasonLevelNumber)));
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F7F8] dark:bg-[#0B0D11] flex items-center justify-center">
        <div className="text-center">
          <p className="font-display text-xl font-bold text-[#111317] dark:text-zinc-100 tracking-tight">
            ForjaFit
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
            Preparando seus treinos...
          </p>
        </div>
      </div>
    );
  }

  if (!user || !user.emailVerified) {
    return (
      <AuthScreen
        unverifiedUser={user && !user.emailVerified ? user : null}
        onVerificationChecked={async () => {
          if (!auth.currentUser) return;
          await auth.currentUser.reload();
          await auth.currentUser.getIdToken(true);
          setUser({ ...auth.currentUser } as User);
        }}
      />
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-[#F6F7F8] dark:bg-[#0B0D11] flex items-center justify-center">
        <div className="text-center">
          <p className="font-display text-xl font-bold text-[#111317] dark:text-zinc-100 tracking-tight">
            ForjaFit
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
            Carregando seu perfil...
          </p>
        </div>
      </div>
    );
  }

  const navItems: { id: AppTab; label: string; icon: typeof Dumbbell; badge?: number }[] = [
    { id: 'treinos', label: 'Treinos', icon: Dumbbell },
    { id: 'rodizio', label: 'Rodízio', icon: Flame },
    { id: 'evolucao', label: 'Evolução', icon: TrendingUp },
    { id: 'personal', label: 'Personal IA', icon: Bot },
    {
      id: 'perfil',
      label: 'Perfil',
      icon: UserIcon,
      badge: pendingIncomingCount > 0 ? pendingIncomingCount : undefined,
    },
  ];

  const pageTitles: Record<AppTab, string> = {
    treinos: 'Treinos',
    rodizio: 'Rodízio',
    evolucao: 'Evolução',
    personal: 'Personal IA',
    perfil: 'Perfil',
  };

  return (
    <div className="min-h-screen bg-[#F6F7F8] dark:bg-[#0B0D11] text-[#111317] dark:text-zinc-100 flex flex-col transition-colors">
      {/* Desktop 3-Zone Top Bar Contract (visible on lg+ screens) */}
      <header className="hidden lg:block sticky top-0 z-40 bg-white/95 dark:bg-[#14171E]/95 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setSelectedWorkout(null);
              setActiveTab('treinos');
            }}
            className="font-display text-xl font-bold tracking-tight text-[#111317] dark:text-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ForjaFit
          </button>

          <nav aria-label="Navegação principal" className="flex items-center gap-8 text-sm font-medium">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedWorkout(null);
                    setActiveTab(item.id);
                  }}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 inline-flex items-center gap-1.5 ${
                    active
                      ? 'text-[#111317] dark:text-white border-[#D94618]'
                      : 'text-zinc-500 dark:text-zinc-400 border-transparent hover:text-[#111317] dark:hover:text-zinc-100'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#D94618] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                if (rotation.suggestedWorkout) {
                  setActiveTab('treinos');
                  setSelectedWorkout(rotation.suggestedWorkout);
                } else {
                  setSelectedWorkout(null);
                  setActiveTab('personal');
                }
              }}
              className="px-4 py-2 rounded-xl bg-[#111317] hover:bg-[#1B1F26] dark:bg-[#D94618] dark:hover:bg-[#BF3B12] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {rotation.suggestedWorkout
                ? `Treinar agora (${rotation.suggestedWorkout.code})`
                : 'Criar treino IA'}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Sticky Top Bar (52px) */}
      <header className="lg:hidden sticky top-0 z-40 h-[52px] px-4 bg-white/95 dark:bg-[#14171E]/95 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            setSelectedWorkout(null);
            setActiveTab('treinos');
          }}
          className="font-display text-lg font-bold tracking-tight text-[#111317] dark:text-zinc-100 whitespace-nowrap cursor-pointer"
        >
          ForjaFit
        </button>
        <span className="text-sm font-semibold text-[#111317] dark:text-zinc-100 truncate">
          {selectedWorkout ? `Treino ${selectedWorkout.code}` : pageTitles[activeTab]}
        </span>
        <button
          type="button"
          aria-label="Abrir perfil"
          onClick={() => {
            setSelectedWorkout(null);
            setActiveTab('perfil');
          }}
          className="relative w-9 h-9 rounded-full bg-[#111317] dark:bg-[#1B1F29] dark:border dark:border-zinc-700 text-white text-xs font-display font-bold flex items-center justify-center overflow-hidden cursor-pointer shrink-0"
        >
          {effectiveAvatarUrl ? (
            <img
              src={effectiveAvatarUrl}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            (profile.displayName || 'A')[0]?.toUpperCase()
          )}
          {pendingIncomingCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#D94618] ring-2 ring-white dark:ring-[#14171E]" />
          )}
        </button>
      </header>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-16 lg:top-20 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-32px)] px-4 py-2.5 rounded-xl bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] text-xs font-medium text-center shadow-lg">
          {toastMessage}
        </div>
      )}

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 lg:pt-8 pb-24 lg:pb-12">
        {selectedWorkout && activeTab === 'treinos' ? (
          <WorkoutRunnerSheet
            uid={user.uid}
            workout={selectedWorkout}
            onClose={() => setSelectedWorkout(null)}
            onWorkoutLogged={(result) => {
              const nextSeason = computeSeasonProgress(workouts, logs, {
                logId: result.logId,
                workoutId: result.workout.id,
                workoutCode: result.workout.code,
                dateKey: result.dateKey,
                totalVolumeKg: result.totalVolumeKg,
              });
              const isGrandCelebration =
                nextSeason.justCompletedCycle ||
                nextSeason.justHitMilestone ||
                nextSeason.leveledUp;
              setSelectedWorkout(null);
              setCelebrationData({
                workoutCode: result.workout.code,
                workoutTitle: result.workout.title,
                durationMinutes: result.durationMinutes,
                totalVolumeKg: result.totalVolumeKg,
                completedSets: result.completedSets,
                completedExercises: result.completedExercises,
                seasonProgress: nextSeason,
                isGrandCelebration,
              });
            }}
            onEditInPersonal={(wId) => {
              setSelectedWorkout(null);
              setPersonalJumpWorkoutId(wId);
              setActiveTab('personal');
            }}
          />
        ) : activeTab === 'treinos' ? (
          <WorkoutsTab
            profile={profile}
            rotation={rotation}
            stats={stats}
            seasonProgress={seasonProgress}
            loadingWorkouts={loadingWorkouts}
            seeding={seeding}
            accessKey={quoteAccessKey}
            nextPreviewLevel={previewLevel}
            onSelectWorkout={(w) => setSelectedWorkout(w)}
            onSeedStarter={handleSeedStarter}
            onGoToPersonal={() => setActiveTab('personal')}
            onGoToRodizio={() => setActiveTab('rodizio')}
            onPreviewWorkoutAnimation={handlePreviewWorkoutAnimation}
            onPreviewCycleAnimation={handlePreviewCycleAnimation}
          />
        ) : activeTab === 'rodizio' ? (
          <RodizioTab
            currentUid={user.uid}
            currentDisplayName={profile.displayName || 'Atleta'}
            stats={stats}
            rotation={rotation}
            seasonProgress={seasonProgress}
            leaderboard={leaderboard}
            loadingLeaderboard={loadingLeaderboard}
            isPublicInRanking={isPublicInRanking}
            togglingVisibility={togglingVisibility}
            acceptedFriendIds={acceptedFriendIds}
            friendProfiles={friendProfiles}
            onToggleRankingVisibility={handleToggleRankingVisibility}
            onSelectWorkout={(w) => {
              setActiveTab('treinos');
              setSelectedWorkout(w);
            }}
            onGoToWorkouts={() => setActiveTab('treinos')}
            onGoToFriends={handleGoToFriendsSection}
          />
        ) : activeTab === 'evolucao' ? (
          <ProgressTab
            uid={user.uid}
            profile={profile}
            logs={logs}
            metrics={metrics}
            stats={stats}
            isDark={isDark}
          />
        ) : activeTab === 'personal' ? (
          <PersonalTab
            uid={user.uid}
            profile={profile}
            latestMetric={latestMetric}
            workouts={workouts}
            initialWorkoutId={personalJumpWorkoutId}
            seeding={seeding}
            onSeedStarter={handleSeedStarter}
            onClearInitialWorkout={() => setPersonalJumpWorkoutId(null)}
            onProgramApplied={(msg) => {
              setActiveTab('treinos');
              showToast(msg);
            }}
          />
        ) : (
          <ProfileTab
            user={user}
            profile={profile}
            avatarUrl={effectiveAvatarUrl}
            hasCustomAvatar={Boolean(customAvatarUrl)}
            latestMetric={latestMetric}
            stats={stats}
            logs={logs}
            seasonProgress={seasonProgress}
            myRankPosition={myRankPosition}
            themePreference={themePreference}
            isDark={isDark}
            onChangeTheme={setThemePreference}
            myFriendCode={myFriendCode}
            acceptsFriendRequests={acceptsFriendRequests}
            togglingAcceptsRequests={togglingAcceptsRequests}
            friendships={friendships}
            friendProfiles={friendProfiles}
            loadingFriends={loadingFriends}
            leaderboard={leaderboard}
            onToggleAcceptsRequests={handleToggleAcceptsRequests}
            onSendFriendRequest={handleSendFriendRequest}
            onAcceptFriendRequest={handleAcceptFriendRequest}
            onRemoveFriendship={handleRemoveFriendship}
            onRefreshFriends={refreshFriendProfiles}
            onGoToRodizio={() => setActiveTab('rodizio')}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (Thumb Zone, 64px — hidden on desktop lg+) */}
      <nav
        aria-label="Navegação inferior"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#14171E]/95 backdrop-blur-md border-t border-zinc-200/90 dark:border-zinc-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedWorkout(null);
                  setActiveTab(item.id);
                }}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#D94618]'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-200'
                }`}
              >
                <span className="relative">
                  <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.3 : 1.8} />
                  {item.badge && (
                    <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-0.5 rounded-full bg-[#D94618] text-white font-mono text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="text-[11px] font-medium tracking-tight leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Workout Completion & Escalating Full-Cycle Celebration Overlay */}
      {celebrationData && (
        <WorkoutCelebrationOverlay
          data={celebrationData}
          onGoToProgress={() => {
            setCelebrationData(null);
            setActiveTab('evolucao');
          }}
          onBackToWorkouts={() => {
            setCelebrationData(null);
            setActiveTab('treinos');
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GymAppShell />
    </ErrorBoundary>
  );
}
