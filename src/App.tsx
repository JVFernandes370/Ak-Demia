import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Bot, Dumbbell, TrendingUp, User as UserIcon } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  computeTrainingStats,
  computeWorkoutRotation,
  ensureUserProfile,
  seedStarterProgram,
} from './lib/gymService';
import type { BodyMetric, UserAvatar, UserProfile, WorkoutLog, WorkoutPlan } from './types/gym';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { WorkoutsTab } from './components/WorkoutsTab';
import { WorkoutRunnerSheet } from './components/WorkoutRunnerSheet';
import { PersonalTab } from './components/PersonalTab';
import { ProgressTab } from './components/ProgressTab';
import { ProfileTab } from './components/ProfileTab';

type AppTab = 'treinos' | 'evolucao' | 'personal' | 'perfil';

function GymAppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | null>(null);
  const [workouts, setWorkouts] = useState<WorkoutPlan[]>([]);
  const [logs, setLogs] = useState<WorkoutLog[]>([]);
  const [metrics, setMetrics] = useState<BodyMetric[]>([]);
  const [loadingWorkouts, setLoadingWorkouts] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [activeTab, setActiveTab] = useState<AppTab>('treinos');
  const [selectedWorkout, setSelectedWorkout] = useState<WorkoutPlan | null>(null);
  const [personalJumpWorkoutId, setPersonalJumpWorkoutId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 3500);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setCustomAvatarUrl(null);
        setWorkouts([]);
        setLogs([]);
        setMetrics([]);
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
      limit(90),
    );
    const unsubLogs = onSnapshot(
      logsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkoutLog, 'id'>) }))
          .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
        setLogs(list);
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

    return () => {
      cancelled = true;
      unsubProfile();
      unsubAvatar();
      unsubWorkouts();
      unsubLogs();
      unsubMetrics();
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

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F7F8] flex items-center justify-center">
        <div className="text-center">
          <p className="font-display text-xl font-bold text-[#111317] tracking-tight">ForjaFit</p>
          <p className="text-xs text-zinc-500 mt-1.5">Preparando seus treinos...</p>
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
      <div className="min-h-screen bg-[#F6F7F8] flex items-center justify-center">
        <div className="text-center">
          <p className="font-display text-xl font-bold text-[#111317] tracking-tight">ForjaFit</p>
          <p className="text-xs text-zinc-500 mt-1.5">Carregando seu perfil...</p>
        </div>
      </div>
    );
  }

  const navItems: { id: AppTab; label: string; icon: typeof Dumbbell }[] = [
    { id: 'treinos', label: 'Treinos', icon: Dumbbell },
    { id: 'evolucao', label: 'Evolução', icon: TrendingUp },
    { id: 'personal', label: 'Personal IA', icon: Bot },
    { id: 'perfil', label: 'Perfil', icon: UserIcon },
  ];

  const pageTitles: Record<AppTab, string> = {
    treinos: 'Treinos',
    evolucao: 'Evolução',
    personal: 'Personal IA',
    perfil: 'Perfil',
  };

  return (
    <div className="min-h-screen bg-[#F6F7F8] text-[#111317] flex flex-col">
      {/* Desktop 3-Zone Top Bar Contract (visible on lg+ screens) */}
      <header className="hidden lg:block sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-zinc-200/80">
        <div className="max-w-7xl mx-auto px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setSelectedWorkout(null);
              setActiveTab('treinos');
            }}
            className="font-display text-xl font-bold tracking-tight text-[#111317] whitespace-nowrap shrink-0 cursor-pointer"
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
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    active
                      ? 'text-[#111317] border-[#D94618]'
                      : 'text-zinc-500 border-transparent hover:text-[#111317]'
                  }`}
                >
                  {item.label}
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
              className="px-4 py-2 rounded-xl bg-[#111317] hover:bg-[#1B1F26] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {rotation.suggestedWorkout
                ? `Treinar agora (${rotation.suggestedWorkout.code})`
                : 'Criar treino IA'}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Sticky Top Bar (52px, identical to current mobile version) */}
      <header className="lg:hidden sticky top-0 z-40 h-[52px] px-4 bg-white/95 backdrop-blur-md border-b border-zinc-200/80 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            setSelectedWorkout(null);
            setActiveTab('treinos');
          }}
          className="font-display text-lg font-bold tracking-tight text-[#111317] whitespace-nowrap cursor-pointer"
        >
          ForjaFit
        </button>
        <span className="text-sm font-semibold text-[#111317] truncate">
          {selectedWorkout ? `Treino ${selectedWorkout.code}` : pageTitles[activeTab]}
        </span>
        <button
          type="button"
          aria-label="Abrir perfil"
          onClick={() => {
            setSelectedWorkout(null);
            setActiveTab('perfil');
          }}
          className="w-9 h-9 rounded-full bg-[#111317] text-white text-xs font-display font-bold flex items-center justify-center overflow-hidden cursor-pointer shrink-0"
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
        </button>
      </header>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-16 lg:top-20 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-32px)] px-4 py-2.5 rounded-xl bg-[#111317] text-white text-xs font-medium text-center shadow-lg">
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
            onWorkoutLogged={() => {
              setSelectedWorkout(null);
              setActiveTab('evolucao');
              showToast('Treino registrado! Seu cálculo de dias treinados e rodízio foram atualizados.');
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
            loadingWorkouts={loadingWorkouts}
            seeding={seeding}
            onSelectWorkout={(w) => setSelectedWorkout(w)}
            onSeedStarter={handleSeedStarter}
            onGoToPersonal={() => setActiveTab('personal')}
          />
        ) : activeTab === 'evolucao' ? (
          <ProgressTab
            uid={user.uid}
            profile={profile}
            logs={logs}
            metrics={metrics}
            stats={stats}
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
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (Thumb Zone, 64px — hidden on desktop lg+) */}
      <nav
        aria-label="Navegação inferior"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-zinc-200/90 pb-safe"
      >
        <div className="grid grid-cols-4 h-16 items-center">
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
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active ? 'text-[#D94618]' : 'text-zinc-500 hover:text-[#111317]'
                }`}
              >
                <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.3 : 1.8} />
                <span className="text-[11px] font-medium tracking-tight leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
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
