import React, { useEffect, useMemo, useRef, useState } from 'react';
import { sendPasswordResetEmail, signOut, type User } from 'firebase/auth';
import {
  Award,
  CalendarCheck2,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Dumbbell,
  Flame,
  KeyRound,
  Lock,
  LogOut,
  Medal,
  Monitor,
  Moon,
  Save,
  Shield,
  SlidersHorizontal,
  Sun,
  Target,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import type { ThemePreference } from '../lib/theme';
import {
  GOAL_LABELS,
  type AthleteProfile,
  type BodyMetric,
  type Friendship,
  type GoalType,
  type ReassessmentMonths,
  type SeasonLeaderboardEntry,
  type SeasonProgressInfo,
  type UserProfile,
  type WorkoutLog,
} from '../types/gym';
import {
  computeAthleteAchievements,
  formatDateKeyBr,
  getTodayDateKey,
  removeUserAvatar,
  saveUserAvatar,
  updateUserProfile,
  type MedalIconKey,
  type TrainingStats,
} from '../lib/gymService';
import { FriendsSection } from './FriendsSection';

interface ProfileTabProps {
  user: User;
  profile: UserProfile;
  avatarUrl: string | null;
  hasCustomAvatar: boolean;
  latestMetric: BodyMetric | null;
  stats: TrainingStats;
  logs: WorkoutLog[];
  seasonProgress: SeasonProgressInfo;
  myRankPosition: number | null;
  themePreference: ThemePreference;
  isDark: boolean;
  onChangeTheme: (pref: ThemePreference) => void;
  myFriendCode: string;
  acceptsFriendRequests: boolean;
  togglingAcceptsRequests: boolean;
  friendships: Friendship[];
  friendProfiles: Record<string, AthleteProfile>;
  loadingFriends: boolean;
  leaderboard: SeasonLeaderboardEntry[];
  onToggleAcceptsRequests: () => Promise<void>;
  onSendFriendRequest: (targetUid: string, targetDisplayName: string) => Promise<void>;
  onAcceptFriendRequest: (friendshipId: string) => Promise<void>;
  onRemoveFriendship: (friendshipId: string, label: string) => Promise<void>;
  onRefreshFriends: () => Promise<void>;
  onGoToRodizio: () => void;
}

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEKDAY_HEADERS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function classifyBmi(bmi: number): string {
  if (bmi < 18.5) return 'Abaixo do peso';
  if (bmi < 25) return 'Faixa eutrófica';
  if (bmi < 30) return 'Sobrepeso';
  return 'Obesidade';
}

function compressImageToSquareDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem inválido.'));
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Não foi possível processar a imagem neste navegador.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        let quality = 0.76;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 42000 && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function renderMedalIcon(iconKey: MedalIconKey, className: string) {
  switch (iconKey) {
    case 'flame':
      return <Flame className={className} />;
    case 'target':
      return <Target className={className} />;
    case 'trophy':
      return <Trophy className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'award':
      return <Award className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'dumbbell':
      return <Dumbbell className={className} />;
  }
}

export function ProfileTab({
  user,
  profile,
  avatarUrl,
  hasCustomAvatar,
  latestMetric,
  stats,
  logs,
  seasonProgress,
  myRankPosition,
  themePreference,
  isDark,
  onChangeTheme,
  myFriendCode,
  acceptsFriendRequests,
  togglingAcceptsRequests,
  friendships,
  friendProfiles,
  loadingFriends,
  leaderboard,
  onToggleAcceptsRequests,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onRemoveFriendship,
  onRefreshFriends,
  onGoToRodizio,
}: ProfileTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [goal, setGoal] = useState<GoalType>(profile.goal);
  const [weeklyGoalDays, setWeeklyGoalDays] = useState(profile.weeklyGoalDays);
  const [heightCm, setHeightCm] = useState(profile.heightCm);
  const [age, setAge] = useState(profile.age);
  const [reassessmentMonths, setReassessmentMonths] = useState<ReassessmentMonths>(
    profile.reassessmentMonths === 1 || profile.reassessmentMonths === 6
      ? profile.reassessmentMonths
      : 3,
  );

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  // Calendar month navigation state
  const now = new Date();
  const [calendarYear, setCalendarYear] = useState(now.getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(now.getMonth()); // 0..11
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  // Medal filter state
  const [medalFilter, setMedalFilter] = useState<'all' | 'unlocked' | 'locked'>('all');

  useEffect(() => {
    setDisplayName(profile.displayName);
    setGoal(profile.goal);
    setWeeklyGoalDays(profile.weeklyGoalDays);
    setHeightCm(profile.heightCm);
    setAge(profile.age);
    setReassessmentMonths(
      profile.reassessmentMonths === 1 || profile.reassessmentMonths === 6
        ? profile.reassessmentMonths
        : 3,
    );
  }, [profile]);

  const achievements = useMemo(
    () => computeAthleteAchievements(stats, seasonProgress, myRankPosition),
    [stats, seasonProgress, myRankPosition],
  );

  // Map logs by dateKey for the interactive monthly calendar
  const logsByDate = useMemo(() => {
    const map = new Map<string, WorkoutLog[]>();
    logs.forEach((log) => {
      const existing = map.get(log.dateKey) || [];
      existing.push(log);
      map.set(log.dateKey, existing);
    });
    return map;
  }, [logs]);

  const todayKey = getTodayDateKey();
  const isCurrentMonth =
    calendarYear === now.getFullYear() && calendarMonth === now.getMonth();

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(calendarYear, calendarMonth, 1);
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const firstWeekday = firstOfMonth.getDay(); // 0=Sun..6=Sat
    const leadingBlanks = firstWeekday === 0 ? 6 : firstWeekday - 1;

    const cells: Array<
      | { empty: true; key: string }
      | {
          empty: false;
          key: string;
          dateKey: string;
          dayNum: number;
          dayLogs: WorkoutLog[];
          isToday: boolean;
        }
    > = [];

    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push({ empty: true, key: `blank-${i}` });
    }

    const mm = String(calendarMonth + 1).padStart(2, '0');
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dd = String(day).padStart(2, '0');
      const dateKey = `${calendarYear}-${mm}-${dd}`;
      cells.push({
        empty: false,
        key: dateKey,
        dateKey,
        dayNum: day,
        dayLogs: logsByDate.get(dateKey) || [],
        isToday: dateKey === todayKey,
      });
    }
    return cells;
  }, [calendarYear, calendarMonth, logsByDate, todayKey]);

  const trainedDaysInViewedMonth = useMemo(
    () => calendarCells.filter((cell) => !cell.empty && cell.dayLogs.length > 0).length,
    [calendarCells],
  );

  const selectedDayLogs = selectedDateKey ? logsByDate.get(selectedDateKey) || [] : [];

  const filteredMedals = useMemo(() => {
    if (medalFilter === 'unlocked') return achievements.medals.filter((m) => m.unlocked);
    if (medalFilter === 'locked') return achievements.medals.filter((m) => !m.unlocked);
    return achievements.medals;
  }, [achievements.medals, medalFilter]);

  const handlePrevMonth = () => {
    setSelectedDateKey(null);
    if (calendarMonth === 0) {
      setCalendarYear((y) => y - 1);
      setCalendarMonth(11);
    } else {
      setCalendarMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (isCurrentMonth) return;
    setSelectedDateKey(null);
    if (calendarMonth === 11) {
      setCalendarYear((y) => y + 1);
      setCalendarMonth(0);
    } else {
      setCalendarMonth((m) => m + 1);
    }
  };

  const initials = (profile.displayName || 'AT')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const bmi =
    latestMetric && heightCm >= 100
      ? Number((latestMetric.weightKg / ((heightCm / 100) * (heightCm / 100))).toFixed(1))
      : null;

  const isPasswordProvider = user.providerData.some((p) => p.providerId === 'password');

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError(null);
    if (!file.type.startsWith('image/')) {
      setPhotoError('Selecione um arquivo de imagem (JPG, PNG ou WebP).');
      return;
    }

    setUploadingPhoto(true);
    try {
      const dataUrl = await compressImageToSquareDataUrl(file);
      await saveUserAvatar(user.uid, dataUrl);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Não foi possível salvar a foto de perfil.',
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setPhotoError(null);
    setUploadingPhoto(true);
    try {
      await removeUserAvatar(user.uid);
    } catch {
      setPhotoError('Não foi possível remover a foto agora.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await updateUserProfile(user.uid, {
        displayName,
        goal,
        weeklyGoalDays,
        heightCm,
        age,
        reassessmentMonths,
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!user.email) return;
    setResetMessage(null);
    try {
      await sendPasswordResetEmail(auth, user.email);
      setResetMessage('Link de alteração de senha enviado para seu e-mail.');
    } catch {
      setResetMessage('Não foi possível enviar o link agora. Tente novamente.');
    }
  };

  const themeOptions: {
    id: ThemePreference;
    label: string;
    icon: typeof Sun;
  }[] = [
    { id: 'light', label: 'Claro', icon: Sun },
    { id: 'dark', label: 'Escuro', icon: Moon },
    { id: 'system', label: 'Automático', icon: Monitor },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-5 lg:space-y-6">
      {/* Personalized Athlete Achievement Banner */}
      <section className="relative bg-[#111317] dark:bg-[#14171E] dark:border dark:border-zinc-800 text-white rounded-3xl overflow-hidden p-5 sm:p-6 lg:p-7">
        {/* Subtle Level-Matched Atmospheric Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-25 blur-3xl"
          style={{ backgroundColor: seasonProgress.currentLevel.accentHex }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 w-64 h-64 rounded-full opacity-15 blur-3xl"
          style={{ backgroundColor: achievements.athleteClass.accentHex }}
        />

        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={`Foto de perfil de ${profile.displayName}`}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 rounded-2xl object-cover border-2"
                  style={{ borderColor: seasonProgress.currentLevel.accentHex }}
                />
              ) : (
                <div
                  className="w-20 h-20 rounded-2xl bg-white/10 text-white font-display text-2xl font-bold flex items-center justify-center border-2"
                  style={{ borderColor: seasonProgress.currentLevel.accentHex }}
                >
                  {initials || 'AT'}
                </div>
              )}
              <button
                type="button"
                disabled={uploadingPhoto}
                aria-label="Alterar foto de perfil"
                onClick={() => fileInputRef.current?.click()}
                className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white flex items-center justify-center shadow-sm cursor-pointer disabled:opacity-60"
              >
                <Camera className="w-4 h-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoChange}
                className="hidden"
              />
            </div>

            <div className="min-w-0">
              <p
                className="text-xs font-semibold tracking-wide"
                style={{ color: achievements.athleteClass.accentHex }}
              >
                {achievements.athleteClass.tierName} · {achievements.athleteClass.title}
                {myRankPosition ? ` · #${myRankPosition} no ranking` : ''}
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-white truncate mt-0.5">
                {profile.displayName}
              </h1>
              <p className="text-xs text-zinc-400 truncate mt-0.5">
                {GOAL_LABELS[profile.goal]} · {profile.weeklyGoalDays}x/sem · {profile.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              {uploadingPhoto ? 'Salvando foto...' : avatarUrl ? 'Trocar foto' : 'Adicionar foto'}
            </button>
            {hasCustomAvatar && (
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={handleRemovePhoto}
                className="min-h-[42px] px-3.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remover
              </button>
            )}
          </div>
        </div>

        {photoError && (
          <p className="relative mt-4 text-xs text-red-200 bg-red-500/15 border border-red-400/30 rounded-xl px-4 py-2.5">
            {photoError}
          </p>
        )}

        {/* Achievements Highlight Strip: Nível · Classe · Troféus · Medalhas */}
        <div className="relative mt-5 pt-5 border-t border-white/10 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="flex items-start gap-3">
            <div
              style={{ backgroundColor: seasonProgress.currentLevel.accentHex }}
              className="w-10 h-10 rounded-xl text-white font-display text-lg font-bold tabular-nums flex items-center justify-center shrink-0"
            >
              {seasonProgress.currentLevel.level}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-zinc-400">Nível atual</p>
              <p className="font-display text-sm sm:text-base font-bold text-white truncate">
                {seasonProgress.currentLevel.name}
              </p>
              <p className="text-[11px] font-mono text-zinc-400 tabular-nums">
                Nível {seasonProgress.currentLevel.level} de 8
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" style={{ color: achievements.athleteClass.accentHex }} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-zinc-400">Classe</p>
              <p className="font-display text-sm sm:text-base font-bold text-white truncate">
                {achievements.athleteClass.title}
              </p>
              <p className="text-[11px] text-zinc-400 truncate">
                {achievements.athleteClass.tierName}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5 text-[#F59E0B]" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-zinc-400">Troféus</p>
              <p className="font-display text-sm sm:text-base font-bold text-white tabular-nums">
                {achievements.trophiesCount}{' '}
                <span className="text-xs font-normal text-zinc-400">
                  {achievements.trophiesCount === 1 ? 'troféu' : 'troféus'}
                </span>
              </p>
              <p className="text-[11px] text-zinc-400 tabular-nums truncate">
                {seasonProgress.completedCyclesInSeason} fichas · {achievements.lifetimeMilestones} metas
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <Medal className="w-5 h-5 text-[#0D9488]" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-zinc-400">Medalhas & dias</p>
              <p className="font-display text-sm sm:text-base font-bold text-white tabular-nums">
                {achievements.unlockedMedalsCount}/{achievements.medals.length}{' '}
                <span className="text-xs font-normal text-zinc-400">medalhas</span>
              </p>
              <p className="text-[11px] text-zinc-400 tabular-nums">
                {stats.totalDaysTrained} dias concluídos
              </p>
            </div>
          </div>
        </div>

        {/* Level Progress Footer inside Banner */}
        <div className="relative mt-5 pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-zinc-300">
                {seasonProgress.nextLevel
                  ? `Rumo ao Nível ${seasonProgress.nextLevel.level} (${seasonProgress.nextLevel.name})`
                  : 'Nível máximo atingido nesta temporada'}
              </span>
              <span className="font-mono font-semibold text-white tabular-nums">
                {seasonProgress.nextLevel
                  ? `Faltam ${seasonProgress.workoutsToNextLevel}`
                  : '100%'}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(seasonProgress.seasonWorkouts > 0 ? 6 : 0, seasonProgress.levelProgressPct)}%`,
                  backgroundColor: seasonProgress.currentLevel.accentHex,
                }}
              />
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {bmi !== null && (
              <div className="text-right pr-3 border-r border-white/10">
                <p className="text-[10px] text-zinc-400">IMC · {classifyBmi(bmi)}</p>
                <p className="font-mono text-sm font-bold text-white tabular-nums">{bmi}</p>
              </div>
            )}
            <button
              type="button"
              onClick={onGoToRodizio}
              className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Flame className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>Abrir Rodízio</span>
            </button>
          </div>
        </div>
      </section>

      {/* Friends & Training Partners Section */}
      <FriendsSection
        currentUid={user.uid}
        myFriendCode={myFriendCode}
        acceptsFriendRequests={acceptsFriendRequests}
        togglingAcceptsRequests={togglingAcceptsRequests}
        friendships={friendships}
        friendProfiles={friendProfiles}
        loadingFriends={loadingFriends}
        leaderboard={leaderboard}
        onToggleAcceptsRequests={onToggleAcceptsRequests}
        onSendFriendRequest={onSendFriendRequest}
        onAcceptFriendRequest={onAcceptFriendRequest}
        onRemoveFriendship={onRemoveFriendship}
        onRefreshFriends={onRefreshFriends}
      />

      {/* Completed Workout Days Calendar + Earned Medals Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Completed Days Monthly Calendar */}
        <section className="lg:col-span-6 bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100 flex items-center gap-2">
                <CalendarCheck2 className="w-4 h-4 text-[#0D9488]" />
                <span>Calendário de dias concluídos</span>
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                {trainedDaysInViewedMonth}{' '}
                {trainedDaysInViewedMonth === 1 ? 'dia concluído' : 'dias concluídos'} neste mês ·{' '}
                {stats.totalDaysTrained} no total
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="Mês anterior"
                onClick={handlePrevMonth}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Próximo mês"
                disabled={isCurrentMonth}
                onClick={handleNextMonth}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100 mb-3">
            {MONTH_NAMES_PT[calendarMonth]} {calendarYear}
          </p>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 gap-1.5 mb-1.5">
            {WEEKDAY_HEADERS.map((wd) => (
              <div
                key={wd}
                className="text-center text-[10px] font-medium text-zinc-400 dark:text-zinc-500 py-1"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Month Day Grid */}
          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell) => {
              if (cell.empty) {
                return <div key={cell.key} className="aspect-square" />;
              }
              const trained = cell.dayLogs.length > 0;
              const isSelected = selectedDateKey === cell.dateKey;
              const primaryCode = cell.dayLogs[0]?.workoutCode;

              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() =>
                    setSelectedDateKey((prev) => (prev === cell.dateKey ? null : cell.dateKey))
                  }
                  title={
                    trained
                      ? `${formatDateKeyBr(cell.dateKey)} · Treino ${primaryCode || ''} concluído`
                      : formatDateKeyBr(cell.dateKey)
                  }
                  className={`aspect-square rounded-xl flex flex-col items-center justify-center text-xs font-mono tabular-nums transition-all cursor-pointer ${
                    trained
                      ? isSelected
                        ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] ring-2 ring-[#0D9488] ring-offset-1 dark:ring-offset-[#14171E]'
                        : 'bg-[#0D9488] text-white hover:bg-[#0B7F74]'
                      : isSelected
                        ? 'bg-zinc-200 dark:bg-zinc-700 text-[#111317] dark:text-zinc-100'
                        : cell.isToday
                          ? 'bg-[#D94618]/10 dark:bg-[#D94618]/20 text-[#D94618] border border-[#D94618]/50'
                          : 'bg-zinc-50 dark:bg-[#1B1F29] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span className="font-semibold leading-none">{cell.dayNum}</span>
                  {trained && (
                    <span className="text-[9px] font-bold leading-none mt-1 opacity-95">
                      {primaryCode || <Check className="w-2.5 h-2.5" />}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Day Inline Details */}
          <div className="mt-4 pt-3.5 border-t border-zinc-100 dark:border-zinc-800">
            {selectedDateKey ? (
              selectedDayLogs.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100 tabular-nums">
                    Treinos em {formatDateKeyBr(selectedDateKey)}
                  </p>
                  {selectedDayLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#111317] dark:text-zinc-100 truncate">
                          Treino {log.workoutCode} · {log.workoutTitle}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {log.completedExercises} exercícios · {log.totalSets} séries
                        </p>
                      </div>
                      <div className="text-right font-mono text-[11px] text-zinc-600 dark:text-zinc-400 tabular-nums shrink-0">
                        <p className="font-semibold text-[#111317] dark:text-zinc-100">
                          {log.durationMinutes} min
                        </p>
                        <p>{Math.round(log.totalVolumeKg).toLocaleString('pt-BR')} kg</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  Nenhum treino registrado em {formatDateKeyBr(selectedDateKey)}.
                </p>
              )
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span>Toque em um dia marcado para ver o resumo do treino.</span>
                <span className="font-mono text-[#111317] dark:text-zinc-200 tabular-nums">
                  Melhor sequência: {achievements.bestStreakDays}d
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Earned Medals Showcase */}
        <section className="lg:col-span-6 bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100 flex items-center gap-2">
                <Medal className="w-4 h-4 text-[#D94618]" />
                <span>Medalhas alcançadas</span>
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                {achievements.unlockedMedalsCount} de {achievements.medals.length} conquistas desbloqueadas
              </p>
            </div>
          </div>

          {/* Interactive Filter Segmented Control */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-100 dark:bg-[#0B0D11] rounded-xl mb-4">
            {(
              [
                { id: 'all', label: `Todas (${achievements.medals.length})` },
                { id: 'unlocked', label: `Conquistadas (${achievements.unlockedMedalsCount})` },
                {
                  id: 'locked',
                  label: `A conquistar (${achievements.medals.length - achievements.unlockedMedalsCount})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMedalFilter(tab.id)}
                className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                  medalFilter === tab.id
                    ? 'bg-white dark:bg-[#1B1F29] text-[#111317] dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredMedals.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center">
              <Trophy className="w-5 h-5 text-zinc-400 dark:text-zinc-500 mx-auto mb-1.5" />
              <p className="text-xs font-medium text-[#111317] dark:text-zinc-100">
                {medalFilter === 'unlocked'
                  ? 'Nenhuma medalha desbloqueada ainda'
                  : 'Você desbloqueou todas as medalhas!'}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                {medalFilter === 'unlocked'
                  ? 'Conclua seu primeiro treino para destravar a medalha Primeiro Passo.'
                  : 'Parabéns pela consistência extraordinária!'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredMedals.map((medal) => (
                <div
                  key={medal.id}
                  className={`rounded-2xl border p-3 flex items-start gap-3 transition-colors ${
                    medal.unlocked
                      ? 'bg-zinc-50/70 dark:bg-[#1B1F29] border-zinc-200 dark:border-zinc-800'
                      : 'bg-white dark:bg-[#14171E] border-zinc-200/70 dark:border-zinc-800/70 opacity-75'
                  }`}
                >
                  <div
                    style={
                      medal.unlocked
                        ? { backgroundColor: medal.accentHex }
                        : undefined
                    }
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      medal.unlocked
                        ? 'text-white'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-500'
                    }`}
                  >
                    {medal.unlocked ? (
                      renderMedalIcon(medal.iconKey, 'w-5 h-5')
                    ) : (
                      <Lock className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100 truncate">
                        {medal.title}
                      </p>
                      {medal.unlocked && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug mt-0.5">
                      {medal.description}
                    </p>
                    <p
                      className={`text-[10px] font-mono font-semibold tabular-nums mt-1.5 ${
                        medal.unlocked ? 'text-[#0D9488]' : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {medal.unlocked ? 'Conquistada' : medal.progressLabel}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Editable Profile Form + App Settings (Dark Mode) & Account */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100">
                Dados do usuário e metas
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Usados para calibrar sua meta semanal, IMC e treinos do Personal IA.
              </p>
            </div>
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488]">
                <CheckCircle2 className="w-4 h-4" />
                Salvo
              </span>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="prof-name"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Nome completo
              </label>
              <input
                id="prof-name"
                type="text"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="prof-goal"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Objetivo principal
                </label>
                <select
                  id="prof-goal"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value as GoalType)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-[#0B0D11] text-[#111317] dark:text-zinc-100"
                >
                  {(Object.keys(GOAL_LABELS) as GoalType[]).map((key) => (
                    <option key={key} value={key}>
                      {GOAL_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="prof-weekly"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Meta semanal (dias/sem)
                </label>
                <input
                  id="prof-weekly"
                  type="number"
                  required
                  min={1}
                  max={7}
                  value={weeklyGoalDays}
                  onChange={(e) => setWeeklyGoalDays(Number(e.target.value) || 4)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="prof-height"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Altura (cm)
                </label>
                <input
                  id="prof-height"
                  type="number"
                  required
                  min={100}
                  max={250}
                  value={heightCm}
                  onChange={(e) => setHeightCm(Number(e.target.value) || 175)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 font-mono tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="prof-age"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Idade
                </label>
                <input
                  id="prof-age"
                  type="number"
                  required
                  min={12}
                  max={100}
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value) || 26)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 font-mono tabular-nums"
                />
              </div>
            </div>

            <div>
              <p className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Aviso de reavaliação antropométrica
              </p>
              <div className="grid grid-cols-3 gap-2">
                {([1, 3, 6] as ReassessmentMonths[]).map((months) => (
                  <button
                    key={months}
                    type="button"
                    onClick={() => setReassessmentMonths(months)}
                    className={`min-h-[44px] rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      reassessmentMonths === months
                        ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] border-[#111317] dark:border-zinc-100'
                        : 'bg-zinc-50 dark:bg-[#1B1F29] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    A cada {months} {months === 1 ? 'mês' : 'meses'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] px-6 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Salvando...' : 'Salvar alterações'}
          </button>
        </form>

        {/* App Settings (Theme / Dark Mode) + Account & Security */}
        <div className="lg:col-span-5 space-y-5">
          {/* App Settings Card */}
          <section className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100 flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#D94618]" />
                <span>Configurações do aplicativo</span>
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Escolha o tema visual mais confortável para seus treinos.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">Aparência</span>
                <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                  {themePreference === 'system'
                    ? `Automático (${isDark ? 'Escuro' : 'Claro'})`
                    : themePreference === 'dark'
                      ? 'Modo escuro ativo'
                      : 'Modo claro ativo'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 p-1 bg-zinc-100 dark:bg-[#0B0D11] rounded-2xl">
                {themeOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = themePreference === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeTheme(opt.id)}
                      className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#1B1F29] text-[#111317] dark:text-zinc-100 shadow-xs'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-200'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Account & Security Card */}
          <section className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 sm:p-6 space-y-3.5">
            <h2 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100">
              Conta e acesso
            </h2>
            {resetMessage && (
              <p className="text-xs text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800/70 rounded-xl px-4 py-3">
                {resetMessage}
              </p>
            )}
            <div className="space-y-2.5">
              {isPasswordProvider ? (
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-zinc-100 dark:bg-[#1B1F29] hover:bg-zinc-200 dark:hover:bg-zinc-800 text-[#111317] dark:text-zinc-100 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  Redefinir senha por e-mail
                </button>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Conectado com segurança via Google ({profile.email}).
                </p>
              )}

              <button
                type="button"
                onClick={() => signOut(auth)}
                className="w-full min-h-[46px] px-5 rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/70 text-red-700 dark:text-red-300 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sair da conta
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
