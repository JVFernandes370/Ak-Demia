import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Bell, Bot, Dumbbell, Flame, TrendingUp, User as UserIcon } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { useTheme } from './lib/theme';
import {
  acceptFriendRequest,
  clearActiveWorkoutSession,
  computeAthleteAchievements,
  computeSeasonProgress,
  computeTrainingStats,
  computeWorkoutRotation,
  deriveFriendCode,
  ensureUserProfile,
  fetchAthleteProfilesByIds,
  getCurrentSeasonInfo,
  getFriendOtherUserId,
  getTodayDateKey,
  isSessionFromToday,
  removeFriendship,
  seedStarterProgram,
  sendFriendRequest,
  sortLeaderboardEntries,
  syncAthleteProfile,
  syncSeasonLeaderboardEntry,
} from './lib/gymService';
import {
  markAllNotificationsAsRead,
  markNotificationAsRead,
  PENDING_INVITE_STORAGE_KEY,
  subscribeToUserNotifications,
  subscribeToUserRotisserieRewards,
  subscribeToUserRotisseries,
} from './lib/rodizioService';
import {
  captureReferralCodeFromUrl,
  claimPendingReferral,
  clearPendingReferralCode,
  ensureMyReferralCode,
  subscribeToMyReferralRewards,
  subscribeToMyReferrals,
} from './lib/referralService';
import {
  deliverBrowserPushIfAllowed,
  evaluateBehavioralNotifications,
  inferNotificationCategory,
  subscribeToNotificationSettings,
  triggerWorkoutCompletedNotifications,
} from './lib/notificationService';
import type {
  ActiveWorkoutSession,
  AthleteProfile,
  BodyMetric,
  Friendship,
  NotificationSettings,
  ReferralRecord,
  ReferralReward,
  Rotisserie,
  RotisserieNotification,
  RotisserieReward,
  SeasonLeaderboardEntry,
  SettingsTabId,
  UserAvatar,
  UserProfile,
  WorkoutLog,
  WorkoutPlan,
} from './types/gym';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { BrandLogo } from './components/BrandLogo';
import { WorkoutsTab } from './components/WorkoutsTab';
import { RodizioTab } from './components/RodizioTab';
import { WorkoutRunnerSheet } from './components/WorkoutRunnerSheet';
import {
  WorkoutCelebrationOverlay,
  type CelebrationPayload,
} from './components/WorkoutCelebrationOverlay';
import { NotificationCenterModal } from './components/NotificationCenterModal';
import { SettingsModal } from './components/SettingsModal';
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

  // Rodízio social events, verified Foguinho rewards & notifications
  const [rotisseries, setRotisseries] = useState<Rotisserie[]>([]);
  const [rotisserieRewards, setRotisserieRewards] = useState<RotisserieReward[]>([]);
  const [rodizioNotifications, setRodizioNotifications] = useState<RotisserieNotification[]>([]);
  const [pendingInviteToken, setPendingInviteToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('rodizioInvite')?.trim() || '';
    if (fromUrl && /^[a-zA-Z0-9_-]{16,64}$/.test(fromUrl)) {
      try {
        window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, fromUrl);
      } catch {
        // Ignore storage restrictions
      }
      return fromUrl;
    }
    try {
      return window.sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  // Indique e Ganhe (Referral & Rewards) state
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [referralRewards, setReferralRewards] = useState<ReferralReward[]>([]);
  const [registeredReferralCode, setRegisteredReferralCode] = useState<string | null>(null);
  const [pendingReferralCode, setPendingReferralCode] = useState<string | null>(() =>
    captureReferralCodeFromUrl(),
  );
  const ensuredReferralSigRef = useRef<string | null>(null);
  const claimingReferralRef = useRef(false);

  // Personalized Notifications state
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings | null>(
    null,
  );
  const [notificationCenterOpen, setNotificationCenterOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTabId>('perfil');
  const [deepLinkRotisserieId, setDeepLinkRotisserieId] = useState<string | null>(null);
  const lastNotifEvalMsRef = useRef<number>(0);

  // Tier 2 Google Maps Demo Key quota-exhaustion banner state
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const [activeTab, setActiveTab] = useState<AppTab>('treinos');
  const [selectedWorkout, setSelectedWorkout] = useState<WorkoutPlan | null>(null);
  const [activeSession, setActiveSession] = useState<ActiveWorkoutSession | null>(null);
  const [personalJumpWorkoutId, setPersonalJumpWorkoutId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [quoteAccessKey, setQuoteAccessKey] = useState(0);
  const [celebrationData, setCelebrationData] = useState<CelebrationPayload | null>(null);

  const handleClearPendingInvite = useCallback(() => {
    setPendingInviteToken(null);
    try {
      window.sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
      const url = new URL(window.location.href);
      if (url.searchParams.has('rodizioInvite')) {
        url.searchParams.delete('rodizioInvite');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // Ignore history/storage restrictions
    }
  }, []);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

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
        setRotisseries([]);
        setRotisserieRewards([]);
        setRodizioNotifications([]);
        setNotificationSettings(null);
        setNotificationCenterOpen(false);
        setSettingsOpen(false);
        setDeepLinkRotisserieId(null);
        lastNotifEvalMsRef.current = 0;
        setReferrals([]);
        setReferralRewards([]);
        setRegisteredReferralCode(null);
        ensuredReferralSigRef.current = null;
        claimingReferralRef.current = false;
        lastSyncedSignatureRef.current = null;
        lastSyncedAthleteSigRef.current = null;
        setSelectedWorkout(null);
        setActiveSession(null);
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

    const activeSessionPath = `users/${uid}/activeSession/current`;
    const unsubActiveSession = onSnapshot(
      doc(db, 'users', uid, 'activeSession', 'current'),
      (snap) => {
        if (snap.exists()) {
          setActiveSession(snap.data() as ActiveWorkoutSession);
        } else {
          setActiveSession(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, activeSessionPath),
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

    const unsubRotisseries = subscribeToUserRotisseries(
      uid,
      setRotisseries,
      (err) => console.error('Rotisseries listener error:', err),
    );

    const unsubRotisserieRewards = subscribeToUserRotisserieRewards(
      uid,
      setRotisserieRewards,
      (err) => console.error('RotisserieRewards listener error:', err),
    );

    const unsubNotifications = subscribeToUserNotifications(uid, setRodizioNotifications);
    const unsubNotificationSettings = subscribeToNotificationSettings(
      uid,
      setNotificationSettings,
    );
    const unsubReferrals = subscribeToMyReferrals(uid, setReferrals);
    const unsubReferralRewards = subscribeToMyReferralRewards(uid, setReferralRewards);

    return () => {
      cancelled = true;
      unsubProfile();
      unsubAvatar();
      unsubActiveSession();
      unsubWorkouts();
      unsubLogs();
      unsubMetrics();
      unsubLeaderboard();
      unsubMyLeaderboard();
      unsubMyAthlete();
      unsubFriendships();
      unsubRotisseries();
      unsubRotisserieRewards();
      unsubNotifications();
      unsubNotificationSettings();
      unsubReferrals();
      unsubReferralRewards();
    };
  }, [authReady, uid, emailVerified]);

  // Auto-open Rodízio tab when authenticated user arrives with an invite link
  useEffect(() => {
    if (uid && emailVerified && profile && pendingInviteToken) {
      setSelectedWorkout(null);
      setActiveTab('rodizio');
    }
  }, [uid, emailVerified, profile, pendingInviteToken]);

  // Ensure exclusive referral code is registered on the backend for this verified athlete
  useEffect(() => {
    if (!uid || !emailVerified || !profile) return;
    const cleanName = (profile.displayName || 'Atleta').trim().slice(0, 40) || 'Atleta';
    const sig = `${uid}|${cleanName}`;
    if (ensuredReferralSigRef.current === sig) return;
    ensuredReferralSigRef.current = sig;

    ensureMyReferralCode(cleanName)
      .then((code) => {
        if (code) setRegisteredReferralCode(code);
      })
      .catch((err) => {
        ensuredReferralSigRef.current = null;
        console.error('Failed to ensure referral code:', err);
      });
  }, [uid, emailVerified, profile]);

  // Automatically validate & claim any captured ?ref=<CODE> after verified signup/login
  useEffect(() => {
    if (!uid || !emailVerified || !profile || !pendingReferralCode) return;
    if (claimingReferralRef.current) return;
    claimingReferralRef.current = true;

    claimPendingReferral(pendingReferralCode)
      .then((result) => {
        if (result.outcome === 'claimed') {
          clearPendingReferralCode();
          setPendingReferralCode(null);
          showToast(
            result.message || 'Indicação confirmada! +1 Foguinho creditado ao seu indicador.',
          );
        } else if (
          result.outcome === 'already_claimed' ||
          result.outcome === 'not_eligible'
        ) {
          clearPendingReferralCode();
          setPendingReferralCode(null);
        } else if (
          result.outcome === 'self_referral' ||
          result.outcome === 'invalid_code'
        ) {
          clearPendingReferralCode();
          setPendingReferralCode(null);
          if (result.message) {
            showToast(result.message);
          }
        }
        // On 'profile_pending', 'rate_limited', or transient 'error', keep stored code so it retries cleanly
      })
      .catch((err) => {
        console.error('Failed to claim referral:', err);
      })
      .finally(() => {
        claimingReferralRef.current = false;
      });
  }, [uid, emailVerified, profile, pendingReferralCode]);

  const stats = useMemo(
    () =>
      computeTrainingStats(
        logs,
        profile?.weeklyGoalDays || 4,
        rotisserieRewards,
        referralRewards,
      ),
    [logs, profile?.weeklyGoalDays, rotisserieRewards, referralRewards],
  );

  const rotation = useMemo(
    () => computeWorkoutRotation(workouts, logs),
    [workouts, logs],
  );

  const seasonProgress = useMemo(
    () =>
      computeSeasonProgress(
        workouts,
        logs,
        undefined,
        rotisserieRewards,
        referralRewards,
      ),
    [workouts, logs, rotisserieRewards, referralRewards],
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

  const myReferralCode = useMemo(
    () => registeredReferralCode || myFriendCode,
    [registeredReferralCode, myFriendCode],
  );

  const referralPointsCount = useMemo(
    () => referralRewards.reduce((sum, r) => sum + (r.points || 0), 0),
    [referralRewards],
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

  const activeSessionWorkout = useMemo(() => {
    if (!activeSession) return null;
    return workouts.find((w) => w.id === activeSession.workoutId) || null;
  }, [activeSession, workouts]);

  const effectiveActiveSession = activeSessionWorkout ? activeSession : null;
  const activeSessionIsToday = Boolean(
    effectiveActiveSession && isSessionFromToday(effectiveActiveSession),
  );

  // Clean up orphaned activeSession if the referenced workout was deleted in Personal IA
  useEffect(() => {
    if (!uid || loadingWorkouts || !activeSession) return;
    const exists = workouts.some((w) => w.id === activeSession.workoutId);
    if (!exists) {
      clearActiveWorkoutSession(uid).catch((err) => console.error(err));
    }
  }, [uid, loadingWorkouts, activeSession, workouts]);

  const handleRequestOpenWorkout = (workout: WorkoutPlan) => {
    setActiveTab('treinos');
    setSelectedWorkout(workout);
  };

  const handleDiscardActiveSession = async () => {
    if (!uid) return;
    await clearActiveWorkoutSession(uid);
    showToast('Treino pausado descartado.');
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

  const handleGoToReferralsSection = useCallback(() => {
    setSelectedWorkout(null);
    setActiveTab('perfil');
    window.setTimeout(() => {
      const el = document.getElementById('indique-e-ganhe-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
  }, []);

  const handleOpenSettings = useCallback((tab: SettingsTabId = 'perfil') => {
    setSettingsInitialTab(tab);
    setSettingsOpen(true);
  }, []);

  const handleGoToNotificationsSection = useCallback(() => {
    setSelectedWorkout(null);
    setNotificationCenterOpen(false);
    setSettingsInitialTab('notificacoes');
    setSettingsOpen(true);
  }, []);

  const handleNavigateDeepLink = useCallback(
    (deepLink: string) => {
      if (!deepLink) return;
      if (deepLink === 'treinos') {
        setSelectedWorkout(null);
        setActiveTab('treinos');
        return;
      }
      if (deepLink === 'evolucao') {
        setSelectedWorkout(null);
        setActiveTab('evolucao');
        return;
      }
      if (deepLink === 'perfil#indique-e-ganhe-section') {
        handleGoToReferralsSection();
        return;
      }
      if (deepLink === 'perfil#amigos-section') {
        handleGoToFriendsSection();
        return;
      }
      if (deepLink === 'perfil#notificacoes-section') {
        handleGoToNotificationsSection();
        return;
      }
      if (deepLink.startsWith('rodizio:')) {
        const targetId = deepLink.slice('rodizio:'.length).trim();
        setSelectedWorkout(null);
        if (targetId && rotisseries.some((r) => r.id === targetId)) {
          setDeepLinkRotisserieId(targetId);
        }
        setActiveTab('rodizio');
      }
    },
    [rotisseries, handleGoToReferralsSection, handleGoToNotificationsSection],
  );

  // Evaluate personalized behavioral notifications (throttled to every 10 min + foreground resume)
  useEffect(() => {
    if (!uid || !emailVerified || !profile || !logsLoaded) return;
    const nowMs = Date.now();
    if (nowMs - lastNotifEvalMsRef.current < 10 * 60 * 1000) return;
    lastNotifEvalMsRef.current = nowMs;

    const todayKey = getTodayDateKey();
    const trainedToday = logs.some((l) => l.dateKey === todayKey);
    let daysSinceLastWorkout: number | null = null;
    if (logs.length > 0) {
      const latestDateKey = logs[0].dateKey;
      const [y1, m1, d1] = latestDateKey.split('-').map(Number);
      const [y2, m2, d2] = todayKey.split('-').map(Number);
      const latestUtc = Date.UTC(y1, (m1 || 1) - 1, d1 || 1);
      const todayUtc = Date.UTC(y2, (m2 || 1) - 1, d2 || 1);
      daysSinceLastWorkout = Math.max(0, Math.round((todayUtc - latestUtc) / 86_400_000));
    }

    const upcomingRodizios = rotisseries
      .filter(
        (r) =>
          ['scheduled', 'confirmed', 'in_progress'].includes(r.status) &&
          r.confirmedIds.includes(uid),
      )
      .slice(0, 6)
      .map((r) => ({
        id: r.id,
        title: r.title,
        scheduledAtMs: r.scheduledAtMs,
        status: r.status,
        checkedIn: r.checkedInIds.includes(uid),
      }));

    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
    evaluateBehavioralNotifications({
      trainedToday,
      daysSinceLastWorkout,
      totalWorkouts: logs.length,
      foguinhoPoints: seasonProgress.seasonWorkouts,
      streakDays: stats.currentStreakDays,
      activeSession: effectiveActiveSession
        ? {
            status: effectiveActiveSession.status,
            workoutTitle: effectiveActiveSession.workoutTitle,
            startedAtMs: effectiveActiveSession.startedAtMs,
          }
        : null,
      upcomingRodizios,
      timezone: tz,
    }).catch((err) => {
      console.error('Notification evaluation skipped:', err);
    });
  }, [
    uid,
    emailVerified,
    profile,
    logsLoaded,
    logs,
    rotisseries,
    seasonProgress.seasonWorkouts,
    stats.currentStreakDays,
    effectiveActiveSession,
    quoteAccessKey,
  ]);

  // Deliver Browser Push for unread notifications respecting Quiet Hours & deferred delivery
  useEffect(() => {
    if (!uid || !notificationSettings) return;
    const timers: number[] = [];
    const nowMs = Date.now();

    for (const notif of rodizioNotifications) {
      if (notif.read) continue;
      if (notif.deferredUntilMs && notif.deferredUntilMs > nowMs) {
        const delayMs = notif.deferredUntilMs - nowMs;
        if (delayMs <= 12 * 60 * 60 * 1000) {
          const timerId = window.setTimeout(() => {
            deliverBrowserPushIfAllowed(notif, notificationSettings, handleNavigateDeepLink);
          }, delayMs + 1000);
          timers.push(timerId);
        }
        continue;
      }
      deliverBrowserPushIfAllowed(notif, notificationSettings, handleNavigateDeepLink);
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [uid, rodizioNotifications, notificationSettings, handleNavigateDeepLink]);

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
        hasPendingRodizioInvite={Boolean(pendingInviteToken)}
        pendingReferralCode={pendingReferralCode}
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

  const showFriendAlertBadge =
    profile.friendRequestAlertsEnabled !== false && pendingIncomingCount > 0;

  const pendingRodizioInvitesCount = rotisseries.filter(
    (r) =>
      r.status !== 'completed' &&
      r.status !== 'cancelled' &&
      !r.confirmedIds.includes(user.uid) &&
      r.memberIds.includes(user.uid),
  ).length;
  const totalUnreadNotificationsCount = rodizioNotifications.filter((n) => !n.read).length;
  const unreadRodizioOnlyCount = rodizioNotifications.filter(
    (n) => !n.read && inferNotificationCategory(n) === 'rodizio',
  ).length;
  const rodizioBadgeCount = Math.max(pendingRodizioInvitesCount, unreadRodizioOnlyCount);

  const navItems: { id: AppTab; label: string; icon: typeof Dumbbell; badge?: number }[] = [
    { id: 'treinos', label: 'Treinos', icon: Dumbbell },
    {
      id: 'rodizio',
      label: 'Rodízio',
      icon: Flame,
      badge: rodizioBadgeCount > 0 ? rodizioBadgeCount : undefined,
    },
    { id: 'evolucao', label: 'Evolução', icon: TrendingUp },
    { id: 'personal', label: 'Personal IA', icon: Bot },
    {
      id: 'perfil',
      label: 'Perfil',
      icon: UserIcon,
      badge: showFriendAlertBadge ? pendingIncomingCount : undefined,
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
      {/* Tier 2 Google Maps Demo Key Quota-Exhaustion Sticky Banner */}
      {mapsQuotaExceeded && (
        <div role="alert" className="sticky top-0 z-50 flex items-center justify-between gap-4 bg-amber-50 border-b border-amber-300 px-4 py-3 text-sm text-amber-950">
          <span>
            <strong>Google Maps daily demo limit reached.</strong> To continue using interactive maps, create your own API key in Google Cloud Console and update <code className="px-1 py-0.5 bg-amber-100 rounded">VITE_GOOGLE_MAPS_API_KEY</code> in AI Studio Secrets.
          </span>
          <a href="https://console.cloud.google.com/google/maps-apis/credentials" target="_blank" rel="noopener noreferrer" className="shrink-0 font-medium underline hover:no-underline">
            Get API Key &rarr;
          </a>
        </div>
      )}
      {/* Desktop 3-Zone Top Bar Contract (visible on lg+ screens) */}
      <header className="hidden lg:block sticky top-0 z-40 bg-white/95 dark:bg-[#14171E]/95 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setSelectedWorkout(null);
              setActiveTab('treinos');
            }}
            className="whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center"
          >
            <BrandLogo size="md" />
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

          <div className="shrink-0 flex items-center gap-2.5">
            <button
              type="button"
              aria-label="Abrir central de notificações"
              onClick={() => setNotificationCenterOpen(true)}
              className="relative w-10 h-10 rounded-xl bg-zinc-100 dark:bg-[#1B1F29] hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-zinc-700 dark:text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Bell className="w-4.5 h-4.5" />
              {totalUnreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D94618] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {totalUnreadNotificationsCount > 9 ? '9+' : totalUnreadNotificationsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeSessionWorkout && activeSessionIsToday) {
                  handleRequestOpenWorkout(activeSessionWorkout);
                } else if (rotation.suggestedWorkout) {
                  handleRequestOpenWorkout(rotation.suggestedWorkout);
                } else {
                  setSelectedWorkout(null);
                  setActiveTab('personal');
                }
              }}
              className={`px-4 py-2 rounded-xl text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSessionWorkout && activeSessionIsToday
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-[#111317] hover:bg-[#1B1F26] dark:bg-[#D94618] dark:hover:bg-[#BF3B12]'
              }`}
            >
              {activeSessionWorkout && activeSessionIsToday
                ? `Retomar Treino ${activeSessionWorkout.code}`
                : rotation.suggestedWorkout
                  ? `Treinar agora (${rotation.suggestedWorkout.code})`
                  : 'Criar treino IA'}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Sticky Top Bar (52px) */}
      <header className="lg:hidden sticky top-0 z-40 h-[52px] px-4 bg-white/95 dark:bg-[#14171E]/95 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setSelectedWorkout(null);
            setActiveTab('treinos');
          }}
          className="whitespace-nowrap cursor-pointer inline-flex items-center"
        >
          <BrandLogo
            size="sm"
            wordmarkClassName="font-display text-base font-bold tracking-tight text-[#111317] dark:text-zinc-100"
          />
        </button>
        <span className="text-sm font-semibold text-[#111317] dark:text-zinc-100 truncate">
          {selectedWorkout ? `Treino ${selectedWorkout.code}` : pageTitles[activeTab]}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            aria-label="Abrir central de notificações"
            onClick={() => setNotificationCenterOpen(true)}
            className="relative w-9 h-9 rounded-full bg-zinc-100 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {totalUnreadNotificationsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#D94618] text-white font-mono text-[9px] font-bold flex items-center justify-center tabular-nums">
                {totalUnreadNotificationsCount > 9 ? '9+' : totalUnreadNotificationsCount}
              </span>
            )}
          </button>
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
            {showFriendAlertBadge && (
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#D94618] ring-2 ring-white dark:ring-[#14171E]" />
            )}
          </button>
        </div>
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
            activeSession={effectiveActiveSession}
            onClose={() => setSelectedWorkout(null)}
            onWorkoutLogged={(result) => {
              const nextSeason = computeSeasonProgress(
                workouts,
                logs,
                {
                  logId: result.logId,
                  workoutId: result.workout.id,
                  workoutCode: result.workout.code,
                  dateKey: result.dateKey,
                  totalVolumeKg: result.totalVolumeKg,
                  countsForFoguinho: result.countsForFoguinho,
                },
                rotisserieRewards,
                referralRewards,
              );
              const isGrandCelebration =
                result.countsForFoguinho &&
                (nextSeason.justCompletedCycle ||
                  nextSeason.justHitMilestone ||
                  nextSeason.leveledUp);
              setSelectedWorkout(null);
              setCelebrationData({
                workoutCode: result.workout.code,
                workoutTitle: result.workout.title,
                durationMinutes: result.durationMinutes,
                totalVolumeKg: result.totalVolumeKg,
                completedSets: result.completedSets,
                completedExercises: result.completedExercises,
                countsForFoguinho: result.countsForFoguinho,
                startedDateKey: result.startedDateKey,
                seasonProgress: nextSeason,
                isGrandCelebration,
              });

              // Fire personalized Foguinho/achievement/PR + friend activity notifications
              const sameWorkoutLogs = logs.filter((l) => l.workoutId === result.workout.id);
              const prevBestVolume = sameWorkoutLogs.reduce(
                (max, l) => Math.max(max, l.totalVolumeKg || 0),
                0,
              );
              const isPersonalRecord =
                sameWorkoutLogs.length > 0 && result.totalVolumeKg > prevBestVolume;
              let returnedAfterAbsence = false;
              if (logs.length > 0) {
                const [y1, m1, d1] = logs[0].dateKey.split('-').map(Number);
                const [y2, m2, d2] = result.dateKey.split('-').map(Number);
                const diffDays = Math.round(
                  (Date.UTC(y2, (m2 || 1) - 1, d2 || 1) - Date.UTC(y1, (m1 || 1) - 1, d1 || 1)) /
                    86_400_000,
                );
                returnedAfterAbsence = diffDays >= 2;
              }
              const newAchievementTitle = nextSeason.justHitMilestone
                ? `Marco de ${nextSeason.seasonWorkouts} treinos na temporada`
                : nextSeason.justCompletedCycle
                  ? `Ciclo completo da ficha`
                  : '';

              triggerWorkoutCompletedNotifications({
                workoutTitle: `${result.workout.code} — ${result.workout.title}`,
                countsForFoguinho: result.countsForFoguinho,
                foguinhoPoints: nextSeason.seasonWorkouts,
                streakDays: stats.currentStreakDays + (result.countsForFoguinho ? 1 : 0),
                leveledUp: nextSeason.leveledUp,
                levelName: nextSeason.currentLevel.name,
                newAchievementTitle,
                isPersonalRecord,
                returnedAfterAbsence,
                friendIds: acceptedFriendIds,
              }).catch((err) => {
                console.error('Workout notification trigger failed:', err);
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
            activeSession={effectiveActiveSession}
            loadingWorkouts={loadingWorkouts}
            seeding={seeding}
            accessKey={quoteAccessKey}
            onSelectWorkout={handleRequestOpenWorkout}
            onDiscardActiveSession={handleDiscardActiveSession}
            onSeedStarter={handleSeedStarter}
            onGoToPersonal={() => setActiveTab('personal')}
            onGoToRodizio={() => setActiveTab('rodizio')}
          />
        ) : activeTab === 'rodizio' ? (
          <RodizioTab
            currentUid={user.uid}
            currentDisplayName={profile.displayName || 'Atleta'}
            stats={stats}
            rotation={rotation}
            seasonProgress={seasonProgress}
            activeSession={effectiveActiveSession}
            leaderboard={leaderboard}
            loadingLeaderboard={loadingLeaderboard}
            isPublicInRanking={isPublicInRanking}
            togglingVisibility={togglingVisibility}
            acceptedFriendIds={acceptedFriendIds}
            friendProfiles={friendProfiles}
            rotisseries={rotisseries}
            rotisserieRewards={rotisserieRewards}
            notifications={rodizioNotifications}
            pendingInviteToken={pendingInviteToken}
            onClearPendingInvite={handleClearPendingInvite}
            onMarkNotificationRead={(id) => markNotificationAsRead(user.uid, id)}
            onMarkAllNotificationsRead={() =>
              markAllNotificationsAsRead(user.uid, rodizioNotifications)
            }
            onToggleRankingVisibility={handleToggleRankingVisibility}
            onSelectWorkout={handleRequestOpenWorkout}
            onGoToWorkouts={() => setActiveTab('treinos')}
            onGoToFriends={handleGoToFriendsSection}
            referralPointsCount={referralPointsCount}
            onGoToReferrals={handleGoToReferralsSection}
            onOpenNotificationCenter={() => setNotificationCenterOpen(true)}
            externalSelectedRotisserieId={deepLinkRotisserieId}
            onClearExternalRotisserie={() => setDeepLinkRotisserieId(null)}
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
            metrics={metrics}
            logs={logs}
            workouts={workouts}
            initialWorkoutId={personalJumpWorkoutId}
            seeding={seeding}
            onSeedStarter={handleSeedStarter}
            onClearInitialWorkout={() => setPersonalJumpWorkoutId(null)}
            onProgramApplied={(msg) => {
              showToast(msg);
            }}
            onGoToWorkouts={() => setActiveTab('treinos')}
          />
        ) : (
          <ProfileTab
            user={user}
            profile={profile}
            avatarUrl={effectiveAvatarUrl}
            latestMetric={latestMetric}
            stats={stats}
            logs={logs}
            seasonProgress={seasonProgress}
            myRankPosition={myRankPosition}
            myFriendCode={myFriendCode}
            myReferralCode={myReferralCode}
            referrals={referrals}
            referralRewards={referralRewards}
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
            onOpenSettings={handleOpenSettings}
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

      {/* Unified Personalized Notification Center Modal */}
      <NotificationCenterModal
        open={notificationCenterOpen}
        onClose={() => setNotificationCenterOpen(false)}
        notifications={rodizioNotifications}
        settings={notificationSettings}
        onMarkIdsRead={async (ids) => {
          await Promise.all(ids.map((id) => markNotificationAsRead(user.uid, id)));
        }}
        onMarkAllRead={() => markAllNotificationsAsRead(user.uid, rodizioNotifications)}
        onNavigateDeepLink={handleNavigateDeepLink}
        onOpenSettings={handleGoToNotificationsSection}
      />

      {/* Unified Tabbed Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        initialTab={settingsInitialTab}
        onClose={() => setSettingsOpen(false)}
        user={user}
        profile={profile}
        avatarUrl={effectiveAvatarUrl}
        hasCustomAvatar={Boolean(customAvatarUrl)}
        themePreference={themePreference}
        isDark={isDark}
        onChangeTheme={setThemePreference}
        isPublicInRanking={isPublicInRanking}
        togglingVisibility={togglingVisibility}
        onToggleRankingVisibility={handleToggleRankingVisibility}
        acceptsFriendRequests={acceptsFriendRequests}
        togglingAcceptsRequests={togglingAcceptsRequests}
        onToggleAcceptsRequests={handleToggleAcceptsRequests}
        notificationSettings={notificationSettings}
        onOpenNotificationCenter={() => setNotificationCenterOpen(true)}
        myFriendCode={myFriendCode}
        myReferralCode={myReferralCode}
        validReferralsCount={referrals.filter((r) => r.status === 'completed').length}
        referralPointsCount={referralPointsCount}
        stats={stats}
        seasonProgress={seasonProgress}
        unlockedMedalsCount={achievements.unlockedMedalsCount}
        totalMedalsCount={achievements.medals.length}
        onGoToPersonal={() => {
          setSelectedWorkout(null);
          setActiveTab('personal');
        }}
        onNotify={showToast}
      />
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
