import React, { useEffect, useMemo, useRef, useState } from 'react';
import { sendPasswordResetEmail, signOut, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  Bell,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  Copy,
  FileText,
  Flame,
  Gift,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  MessageSquareHeart,
  Monitor,
  Moon,
  Pencil,
  Send,
  Settings,
  Share2,
  Shield,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { ThemePreference } from '../lib/theme';
import {
  computeAgeFromBirthDate,
  removeUserAvatar,
  sanitizeBirthDate,
  saveUserAvatar,
  updateUserProfile,
  type TrainingStats,
} from '../lib/gymService';
import {
  BLUEPRINT_LIMITS,
  GOAL_LABELS,
  type GoalType,
  type NotificationSettings,
  type ReassessmentMonths,
  type SeasonProgressInfo,
  type SettingsTabId,
  type UserFeedbackCategory,
  type UserFeedbackRecord,
  type UserProfile,
} from '../types/gym';
import { NotificationSettingsSection } from './NotificationSettingsSection';

interface SettingsModalProps {
  open: boolean;
  initialTab: SettingsTabId;
  onClose: () => void;
  user: User;
  profile: UserProfile;
  avatarUrl: string | null;
  hasCustomAvatar: boolean;
  themePreference: ThemePreference;
  isDark: boolean;
  onChangeTheme: (pref: ThemePreference) => void;
  isPublicInRanking: boolean;
  togglingVisibility: boolean;
  onToggleRankingVisibility: () => Promise<void>;
  acceptsFriendRequests: boolean;
  togglingAcceptsRequests: boolean;
  onToggleAcceptsRequests: () => Promise<void>;
  notificationSettings: NotificationSettings | null;
  onOpenNotificationCenter: () => void;
  myFriendCode: string;
  myReferralCode: string;
  validReferralsCount: number;
  referralPointsCount: number;
  stats: TrainingStats;
  seasonProgress: SeasonProgressInfo;
  unlockedMedalsCount: number;
  totalMedalsCount: number;
  onGoToPersonal: () => void;
  onNotify: (message: string) => void;
}

interface AiPreferences {
  usePhysicalProfileInWorkouts: boolean;
  useNutritionRestrictions: boolean;
  detailedExecutionCues: boolean;
}

const AI_PREFS_STORAGE_KEY = 'forjafit_ai_prefs_v1';

const DEFAULT_AI_PREFS: AiPreferences = {
  usePhysicalProfileInWorkouts: true,
  useNutritionRestrictions: true,
  detailedExecutionCues: true,
};

function loadAiPrefs(): AiPreferences {
  try {
    const raw = window.localStorage.getItem(AI_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_AI_PREFS;
    const parsed = JSON.parse(raw) as Partial<AiPreferences>;
    return {
      usePhysicalProfileInWorkouts: parsed.usePhysicalProfileInWorkouts !== false,
      useNutritionRestrictions: parsed.useNutritionRestrictions !== false,
      detailedExecutionCues: parsed.detailedExecutionCues !== false,
    };
  } catch {
    return DEFAULT_AI_PREFS;
  }
}

const SETTINGS_TABS: {
  id: SettingsTabId;
  label: string;
  shortLabel: string;
  icon: typeof Settings;
}[] = [
  { id: 'perfil', label: 'Editar perfil', shortLabel: 'Perfil', icon: Pencil },
  { id: 'privacidade', label: 'Privacidade', shortLabel: 'Privacidade', icon: Shield },
  { id: 'ia', label: 'Uso de IA', shortLabel: 'Uso de IA', icon: Sparkles },
  { id: 'notificacoes', label: 'Notificações', shortLabel: 'Notificações', icon: Bell },
  {
    id: 'compartilhamento',
    label: 'Compartilhamento',
    shortLabel: 'Compartilhar',
    icon: Share2,
  },
  {
    id: 'comentarios',
    label: 'Fazer comentários',
    shortLabel: 'Comentários',
    icon: MessageSquareHeart,
  },
];

const FEEDBACK_CATEGORIES: { id: UserFeedbackCategory; label: string }[] = [
  { id: 'sugestao', label: 'Sugestão' },
  { id: 'elogio', label: 'Elogio' },
  { id: 'bug', label: 'Problema / Bug' },
  { id: 'outro', label: 'Outro' },
];

const FEEDBACK_CATEGORY_LABEL: Record<UserFeedbackCategory, string> = {
  sugestao: 'Sugestão',
  elogio: 'Elogio',
  bug: 'Problema / Bug',
  outro: 'Outro',
};

function compressAvatarToSquareDataUrl(file: File): Promise<string> {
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

function formatFeedbackDate(record: UserFeedbackRecord): string {
  const ts = record.createdAt;
  if (ts && typeof ts === 'object' && 'toDate' in ts && typeof ts.toDate === 'function') {
    return ts.toDate().toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  return 'Agora mesmo';
}

export function SettingsModal({
  open,
  initialTab,
  onClose,
  user,
  profile,
  avatarUrl,
  hasCustomAvatar,
  themePreference,
  isDark,
  onChangeTheme,
  isPublicInRanking,
  togglingVisibility,
  onToggleRankingVisibility,
  acceptsFriendRequests,
  togglingAcceptsRequests,
  onToggleAcceptsRequests,
  notificationSettings,
  onOpenNotificationCenter,
  myFriendCode,
  myReferralCode,
  validReferralsCount,
  referralPointsCount,
  stats,
  seasonProgress,
  unlockedMedalsCount,
  totalMedalsCount,
  onGoToPersonal,
  onNotify,
}: SettingsModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);

  // Profile form state
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [birthDate, setBirthDate] = useState(profile.birthDate || '');
  const [goal, setGoal] = useState<GoalType>(profile.goal);
  const [weeklyGoalDays, setWeeklyGoalDays] = useState(String(profile.weeklyGoalDays));
  const [heightCm, setHeightCm] = useState(String(profile.heightCm));
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Account security state
  const [resetSending, setResetSending] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  // Privacy & Reassessment preferences (persisted on UserProfile)
  const [friendRequestAlertsEnabled, setFriendRequestAlertsEnabled] = useState(
    profile.friendRequestAlertsEnabled !== false,
  );
  const [reassessmentAlertsEnabled, setReassessmentAlertsEnabled] = useState(
    profile.reassessmentAlertsEnabled !== false,
  );
  const [reassessmentMonths, setReassessmentMonths] = useState<ReassessmentMonths>(
    profile.reassessmentMonths || 3,
  );
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  // AI usage preferences (localStorage)
  const [aiPrefs, setAiPrefs] = useState<AiPreferences>(() => loadAiPrefs());

  // Sharing state
  const [copiedKey, setCopiedKey] = useState<'friend' | 'referral' | 'progress' | null>(null);

  // Feedback state (Firestore /users/{uid}/feedback)
  const [feedbackCategory, setFeedbackCategory] = useState<UserFeedbackCategory>('sugestao');
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackList, setFeedbackList] = useState<UserFeedbackRecord[]>([]);
  const [loadingFeedback, setLoadingFeedback] = useState(false);
  const [deletingFeedbackId, setDeletingFeedbackId] = useState<string | null>(null);

  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  const hasGoogleProvider = user.providerData.some((p) => p.providerId === 'google.com');

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setLegalDoc(null);
    setDisplayName(profile.displayName);
    setBirthDate(profile.birthDate || '');
    setGoal(profile.goal);
    setWeeklyGoalDays(String(profile.weeklyGoalDays));
    setHeightCm(String(profile.heightCm));
    setFriendRequestAlertsEnabled(profile.friendRequestAlertsEnabled !== false);
    setReassessmentAlertsEnabled(profile.reassessmentAlertsEnabled !== false);
    setReassessmentMonths(profile.reassessmentMonths || 3);
    setProfileError(null);
    setPhotoError(null);
    setResetMessage(null);
    setFeedbackError(null);
  }, [open, initialTab, profile]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (legalDoc) {
          setLegalDoc(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, legalDoc, onClose]);

  // Subscribe to user's own feedback history when on the Comentários tab
  useEffect(() => {
    if (!open || activeTab !== 'comentarios') return;
    setLoadingFeedback(true);
    const feedbackPath = `users/${user.uid}/feedback`;
    const q = query(
      collection(db, 'users', user.uid, 'feedback'),
      where('ownerId', '==', user.uid),
      limit(20),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<UserFeedbackRecord, 'id'>),
          }))
          .sort((a, b) => {
            const ta =
              a.createdAt && typeof a.createdAt === 'object' && 'toMillis' in a.createdAt
                ? a.createdAt.toMillis()
                : 0;
            const tb =
              b.createdAt && typeof b.createdAt === 'object' && 'toMillis' in b.createdAt
                ? b.createdAt.toMillis()
                : 0;
            return tb - ta;
          });
        setFeedbackList(items);
        setLoadingFeedback(false);
      },
      (err) => {
        setLoadingFeedback(false);
        handleFirestoreError(err, OperationType.LIST, feedbackPath);
      },
    );
    return unsub;
  }, [open, activeTab, user.uid]);

  const computedAge = useMemo(() => {
    const safe = sanitizeBirthDate(birthDate);
    if (!safe) return profile.age;
    return computeAgeFromBirthDate(safe, profile.age);
  }, [birthDate, profile.age]);

  const referralUrl = useMemo(() => {
    if (typeof window === 'undefined') return `https://forjafit.app/?ref=${myReferralCode}`;
    return `${window.location.origin}/?ref=${encodeURIComponent(myReferralCode)}`;
  }, [myReferralCode]);

  const whatsappInviteHref = useMemo(() => {
    const text = `Bora treinar no ForjaFit! Cadastre-se pelo meu link exclusivo e ganhe ritmo comigo: ${referralUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [referralUrl]);

  const progressShareText = useMemo(() => {
    return [
      `Meu progresso no ForjaFit:`,
      `• Nível ${seasonProgress.currentLevel.level} (${seasonProgress.currentLevel.name})`,
      `• ${seasonProgress.seasonWorkouts} Foguinhos na temporada`,
      `• Sequência atual: ${stats.currentStreakDays} dia(s)`,
      `• ${unlockedMedalsCount}/${totalMedalsCount} medalhas conquistadas`,
      `Treine comigo usando meu link: ${referralUrl}`,
    ].join('\n');
  }, [
    seasonProgress.currentLevel.level,
    seasonProgress.currentLevel.name,
    seasonProgress.seasonWorkouts,
    stats.currentStreakDays,
    unlockedMedalsCount,
    totalMedalsCount,
    referralUrl,
  ]);

  const initials = (profile.displayName || 'AT')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  if (!open) return null;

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
      const dataUrl = await compressAvatarToSquareDataUrl(file);
      await saveUserAvatar(user.uid, dataUrl);
      onNotify('Foto de perfil atualizada.');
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
      onNotify('Foto personalizada removida.');
    } catch {
      setPhotoError('Não foi possível remover a foto agora.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setProfileError('Informe seu nome para continuar.');
      return;
    }

    const cleanBirth = birthDate.trim();
    if (cleanBirth && !sanitizeBirthDate(cleanBirth)) {
      setProfileError('Informe uma data de nascimento válida.');
      return;
    }

    setSavingProfile(true);
    try {
      await updateUserProfile(user.uid, {
        displayName: trimmedName,
        birthDate: cleanBirth,
        goal,
        weeklyGoalDays: Number(weeklyGoalDays) || 4,
        heightCm: Number(heightCm) || 175,
        age: computedAge,
        reassessmentMonths: profile.reassessmentMonths || 3,
        workoutReminderEnabled: profile.workoutReminderEnabled !== false,
        friendRequestAlertsEnabled: profile.friendRequestAlertsEnabled !== false,
        reassessmentAlertsEnabled: profile.reassessmentAlertsEnabled !== false,
      });
      onNotify('Perfil atualizado com sucesso.');
    } catch {
      setProfileError('Não foi possível salvar as alterações agora. Tente novamente.');
    } finally {
      setSavingProfile(false);
    }
  };

  const persistPrivacyPreferences = async (next: {
    friendRequestAlertsEnabled: boolean;
    reassessmentAlertsEnabled: boolean;
    reassessmentMonths: ReassessmentMonths;
  }) => {
    setSavingPrivacy(true);
    try {
      await updateUserProfile(user.uid, {
        displayName: profile.displayName,
        birthDate: profile.birthDate || '',
        goal: profile.goal,
        weeklyGoalDays: profile.weeklyGoalDays,
        heightCm: profile.heightCm,
        age: profile.age,
        reassessmentMonths: next.reassessmentMonths,
        workoutReminderEnabled: profile.workoutReminderEnabled !== false,
        friendRequestAlertsEnabled: next.friendRequestAlertsEnabled,
        reassessmentAlertsEnabled: next.reassessmentAlertsEnabled,
      });
      onNotify('Preferência de privacidade salva.');
    } catch {
      onNotify('Não foi possível salvar essa preferência agora.');
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleUpdateAiPref = (key: keyof AiPreferences) => {
    const next: AiPreferences = { ...aiPrefs, [key]: !aiPrefs[key] };
    setAiPrefs(next);
    try {
      window.localStorage.setItem(AI_PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    onNotify('Preferência de uso de IA atualizada.');
  };

  const handleCopyText = async (
    text: string,
    key: 'friend' | 'referral' | 'progress',
    toastMsg: string,
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify(toastMsg);
      window.setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      onNotify('Não foi possível copiar automaticamente.');
    }
  };

  const handleNativeShare = async (title: string, text: string, url?: string) => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, ...(url ? { url } : {}) });
        return;
      } catch {
        // User cancelled or Web Share unavailable
      }
    }
    await handleCopyText(url ? `${text} ${url}` : text, url ? 'referral' : 'progress', 'Conteúdo copiado para compartilhar!');
  };

  const handleSendPasswordReset = async () => {
    if (!user.email || resetSending) return;
    setResetSending(true);
    setResetMessage(null);
    try {
      await sendPasswordResetEmail(auth, user.email);
      setResetMessage(
        `Enviamos um link de redefinição para ${user.email}. Confira sua caixa de entrada e spam.`,
      );
    } catch {
      setResetMessage('Não foi possível enviar o link agora. Tente novamente em alguns instantes.');
    } finally {
      setResetSending(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      onClose();
      await signOut(auth);
    } finally {
      setSigningOut(false);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);
    const trimmed = feedbackMessage.trim();
    if (trimmed.length < 5) {
      setFeedbackError('Escreva pelo menos 5 caracteres no seu comentário.');
      return;
    }
    if (trimmed.length > BLUEPRINT_LIMITS.feedbackMessageMax) {
      setFeedbackError(
        `O comentário deve ter no máximo ${BLUEPRINT_LIMITS.feedbackMessageMax} caracteres.`,
      );
      return;
    }

    setSubmittingFeedback(true);
    const path = `users/${user.uid}/feedback`;
    try {
      await addDoc(collection(db, 'users', user.uid, 'feedback'), {
        ownerId: user.uid,
        category: feedbackCategory,
        rating: feedbackRating,
        message: trimmed,
        createdAt: serverTimestamp(),
      });
      setFeedbackMessage('');
      setFeedbackRating(5);
      onNotify('Comentário enviado! Obrigado por ajudar a evoluir o ForjaFit.');
    } catch (err) {
      setFeedbackError('Não foi possível enviar seu comentário agora. Tente novamente.');
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const handleDeleteFeedback = async (feedbackId: string) => {
    if (deletingFeedbackId) return;
    setDeletingFeedbackId(feedbackId);
    const path = `users/${user.uid}/feedback/${feedbackId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'feedback', feedbackId));
      onNotify('Comentário removido.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setDeletingFeedbackId(null);
    }
  };

  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200 dark:border-zinc-700 text-sm text-[#111317] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#D94618]/25 focus:border-[#D94618]';

  const labelClass = 'block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl bg-white dark:bg-[#14171E] sm:rounded-3xl rounded-t-3xl border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden flex flex-col h-[92dvh] sm:h-[86dvh] max-h-[840px]">
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] flex items-center justify-center shrink-0">
              <Settings className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="settings-modal-title"
                className="font-display text-lg font-bold text-[#111317] dark:text-zinc-100 truncate"
              >
                {legalDoc === 'terms'
                  ? 'Termos de Uso'
                  : legalDoc === 'privacy'
                    ? 'Política de Privacidade'
                    : 'Configurações'}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {legalDoc
                  ? 'Documentos legais e transparência do ForjaFit'
                  : 'Personalize seu perfil, privacidade, IA, notificações e conta'}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Fechar configurações"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mobile Horizontal Tab Navigation */}
        {!legalDoc && (
          <nav
            aria-label="Seções de configuração"
            className="md:hidden flex items-center gap-1.5 overflow-x-auto px-4 py-2.5 border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-[#0F1218] shrink-0"
          >
            {SETTINGS_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317]'
                      : 'bg-white dark:bg-[#1B1F29] text-zinc-600 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.shortLabel}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Main 2-Column Body (Desktop Sidebar + Content Area) */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Desktop Left Sidebar */}
          <aside className="hidden md:flex w-64 shrink-0 border-r border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0F1218] flex-col justify-between p-4">
            <nav aria-label="Menu de configurações" className="space-y-1">
              {SETTINGS_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = !legalDoc && activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setLegalDoc(null);
                      setActiveTab(tab.id);
                    }}
                    className={`w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer text-left ${
                      active
                        ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317]'
                        : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800/70'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Desktop Sidebar Legal Footer */}
            <div className="pt-4 mt-4 border-t border-zinc-200/80 dark:border-zinc-800 space-y-1.5">
              <p className="px-2 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                Documentos legais
              </p>
              <button
                type="button"
                onClick={() => setLegalDoc('terms')}
                className={`w-full min-h-[38px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer text-left ${
                  legalDoc === 'terms'
                    ? 'bg-[#D94618]/10 text-[#D94618]'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/50'
                }`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>Termos de uso</span>
              </button>
              <button
                type="button"
                onClick={() => setLegalDoc('privacy')}
                className={`w-full min-h-[38px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer text-left ${
                  legalDoc === 'privacy'
                    ? 'bg-[#D94618]/10 text-[#D94618]'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/50'
                }`}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Política de privacidade</span>
              </button>
              <p className="px-2 pt-1 text-[10px] text-zinc-400 dark:text-zinc-500">
                ForjaFit · Versão web
              </p>
            </div>
          </aside>

          {/* Right Scrollable Content Pane */}
          <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6">
            {legalDoc ? (
              <div className="max-w-2xl space-y-5">
                <button
                  type="button"
                  onClick={() => setLegalDoc(null)}
                  className="min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium text-[#111317] dark:text-zinc-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Voltar às configurações
                </button>

                {legalDoc === 'terms' ? (
                  <article className="space-y-4 text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#111317] dark:text-zinc-100">
                        Termos de Uso — ForjaFit
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        Última atualização: 2026
                      </p>
                    </div>

                    <div className="space-y-3">
                      <section className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-1.5">
                        <h4 className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                          1. Finalidade da plataforma
                        </h4>
                        <p className="text-xs leading-relaxed">
                          O ForjaFit é uma plataforma digital para registro de treinos, acompanhamento de evolução física, encontros sociais de treino (Rodízio), ranking sazonal e apoio informativo com inteligência artificial.
                        </p>
                      </section>

                      <section className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-1.5">
                        <h4 className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                          2. Saúde e responsabilidade
                        </h4>
                        <p className="text-xs leading-relaxed">
                          As sugestões de treinos e planos alimentares geradas pelo Personal IA têm caráter educacional e organizacional, não substituindo avaliação médica, nutricional ou acompanhamento presencial de profissional de Educação Física habilitado.
                        </p>
                      </section>

                      <section className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-1.5">
                        <h4 className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                          3. Conta, Rodízio e programa Indique e Ganhe
                        </h4>
                        <p className="text-xs leading-relaxed">
                          O usuário compromete-se a manter seus dados de acesso seguros e a utilizar os recursos sociais, check-ins presenciais do Rodízio e links de indicação de forma legítima. Tentativas de fraude, autoindicação ou manipulação de check-ins podem resultar na anulação de pontos de Foguinho.
                        </p>
                      </section>

                      <section className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-1.5">
                        <h4 className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                          4. Conduta na comunidade
                        </h4>
                        <p className="text-xs leading-relaxed">
                          É proibido publicar nomes ofensivos, enviar convites abusivos ou utilizar a plataforma para fins ilícitos. Você pode ajustar sua visibilidade no ranking e pedidos de amizade a qualquer momento na aba Privacidade.
                        </p>
                      </section>
                    </div>
                  </article>
                ) : (
                  <article className="space-y-4 text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#111317] dark:text-zinc-100">
                        Política de Privacidade — ForjaFit
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        Em conformidade com a LGPD (Lei nº 13.709/2018)
                      </p>
                    </div>

                    <div className="space-y-3">
                      <section className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-1.5">
                        <h4 className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                          1. Dados coletados
                        </h4>
                        <p className="text-xs leading-relaxed">
                          Armazenamos apenas os dados necessários para o funcionamento do app: nome de exibição, e-mail de autenticação, medidas físicas e histórico de treinos que você registra, foto de perfil opcional, preferências de notificação e comentários enviados.
                        </p>
                      </section>

                      <section className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-1.5">
                        <h4 className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                          2. Privacidade social e localização
                        </h4>
                        <p className="text-xs leading-relaxed">
                          Seu e-mail, medidas corporais, avaliações físicas e plano alimentar são estritamente privados. No ranking e cartão de amigos são exibidos apenas nome de exibição, nível e estatísticas de treino. A localização GPS é consultada exclusivamente quando você toca em fazer check-in em um Rodízio.
                        </p>
                      </section>

                      <section className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-1.5">
                        <h4 className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                          3. Uso de Inteligência Artificial
                        </h4>
                        <p className="text-xs leading-relaxed">
                          Quando você solicita a geração de um treino ou plano nutricional, enviamos apenas os parâmetros de treino/saúde escolhidos para processamento seguro no servidor. Suas credenciais de acesso e dados de contato não são enviados aos modelos de IA.
                        </p>
                      </section>

                      <section className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-1.5">
                        <h4 className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                          4. Seus direitos e controle
                        </h4>
                        <p className="text-xs leading-relaxed">
                          Você pode editar seus dados cadastrais, ocultar seu perfil do ranking, pausar convites de amizade, desligar notificações e remover sua foto ou comentários enviados diretamente neste menu de Configurações.
                        </p>
                      </section>
                    </div>
                  </article>
                )}
              </div>
            ) : activeTab === 'perfil' ? (
              /* TAB 1: EDITAR PERFIL */
              <div className="max-w-2xl space-y-6">
                <div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-[#111317] dark:text-zinc-100">
                    Editar perfil
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Atualize sua foto, dados físicos, objetivo de treino, tema visual e acesso da conta.
                  </p>
                </div>

                {/* Avatar Upload Row */}
                <div className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={`Foto de ${profile.displayName}`}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-2xl object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-[#111317] dark:bg-zinc-800 text-white font-display text-xl font-bold flex items-center justify-center shrink-0">
                        {initials || 'AT'}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100 truncate">
                        Foto de perfil
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        JPG, PNG ou WebP · redimensionada automaticamente
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      <Camera className="w-4 h-4" />
                      {uploadingPhoto ? 'Salvando...' : avatarUrl ? 'Trocar foto' : 'Adicionar foto'}
                    </button>
                    {hasCustomAvatar && (
                      <button
                        type="button"
                        disabled={uploadingPhoto}
                        onClick={handleRemovePhoto}
                        className="min-h-[44px] px-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remover
                      </button>
                    )}
                  </div>
                </div>

                {photoError && (
                  <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-xl px-3.5 py-2.5">
                    {photoError}
                  </p>
                )}

                {/* Profile Data Form */}
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="sm:col-span-2">
                      <label htmlFor="settings-display-name" className={labelClass}>
                        Nome de exibição
                      </label>
                      <input
                        id="settings-display-name"
                        type="text"
                        required
                        maxLength={BLUEPRINT_LIMITS.displayNameMax}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label htmlFor="settings-birth-date" className={labelClass}>
                        Data de nascimento
                      </label>
                      <input
                        id="settings-birth-date"
                        type="date"
                        value={birthDate}
                        max={`${new Date().getFullYear() - 10}-12-31`}
                        min="1920-01-01"
                        onChange={(e) => setBirthDate(e.target.value)}
                        className={`${inputClass} font-mono`}
                      />
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
                        {sanitizeBirthDate(birthDate)
                          ? `Idade calculada: ${computedAge} anos`
                          : `Idade atual no perfil: ${profile.age} anos`}
                      </p>
                    </div>

                    <div>
                      <label htmlFor="settings-goal" className={labelClass}>
                        Objetivo principal
                      </label>
                      <select
                        id="settings-goal"
                        value={goal}
                        onChange={(e) => setGoal(e.target.value as GoalType)}
                        className={inputClass}
                      >
                        {(Object.keys(GOAL_LABELS) as GoalType[]).map((key) => (
                          <option key={key} value={key}>
                            {GOAL_LABELS[key]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="settings-weekly-goal" className={labelClass}>
                        Meta semanal (dias por semana)
                      </label>
                      <input
                        id="settings-weekly-goal"
                        type="number"
                        min={1}
                        max={7}
                        value={weeklyGoalDays}
                        onChange={(e) => setWeeklyGoalDays(e.target.value)}
                        className={`${inputClass} font-mono`}
                      />
                    </div>

                    <div>
                      <label htmlFor="settings-height" className={labelClass}>
                        Altura (cm)
                      </label>
                      <input
                        id="settings-height"
                        type="number"
                        min={100}
                        max={250}
                        value={heightCm}
                        onChange={(e) => setHeightCm(e.target.value)}
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>

                  {profileError && (
                    <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-xl px-3.5 py-2.5">
                      {profileError}
                    </p>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="min-h-[44px] px-5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {savingProfile ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      {savingProfile ? 'Salvando...' : 'Salvar alterações'}
                    </button>
                  </div>
                </form>

                {/* Theme Appearance */}
                <div className="pt-5 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
                  <div>
                    <h4 className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                      Aparência do aplicativo
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Tema ativo: {isDark ? 'Modo escuro' : 'Modo claro'}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(
                      [
                        { id: 'light', label: 'Claro', icon: Sun },
                        { id: 'dark', label: 'Escuro', icon: Moon },
                        { id: 'system', label: 'Automático', icon: Monitor },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const selected = themePreference === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeTheme(opt.id)}
                          className={`min-h-[48px] px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] border-[#111317] dark:border-zinc-100'
                              : 'bg-zinc-50 dark:bg-[#1B1F29] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-500'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Account & Security */}
                <div className="pt-5 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
                  <h4 className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                    Conta e segurança
                  </h4>
                  <div className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-zinc-500 dark:text-zinc-400">E-mail conectado</span>
                      <span className="font-mono font-medium text-[#111317] dark:text-zinc-100 break-all">
                        {user.email || profile.email}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800">
                      <span className="text-zinc-500 dark:text-zinc-400">Método de acesso</span>
                      <span className="font-medium text-[#111317] dark:text-zinc-100">
                        {hasGoogleProvider && hasPasswordProvider
                          ? 'Google e E-mail/senha'
                          : hasGoogleProvider
                            ? 'Conta Google'
                            : 'E-mail e senha'}
                      </span>
                    </div>

                    <div className="pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2.5">
                      {hasPasswordProvider && user.email ? (
                        <button
                          type="button"
                          disabled={resetSending}
                          onClick={handleSendPasswordReset}
                          className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-[#111317] dark:text-zinc-100 inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <KeyRound className="w-4 h-4 text-[#D94618]" />
                          {resetSending ? 'Enviando link...' : 'Redefinir senha por e-mail'}
                        </button>
                      ) : (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Senha gerenciada com segurança pela sua Conta Google.
                        </p>
                      )}

                      <button
                        type="button"
                        disabled={signingOut}
                        onClick={handleSignOut}
                        className="min-h-[44px] px-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 hover:bg-red-100 dark:hover:bg-red-950/50 text-xs font-semibold text-red-700 dark:text-red-300 inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <LogOut className="w-4 h-4" />
                        {signingOut ? 'Saindo...' : 'Sair da conta'}
                      </button>
                    </div>

                    {resetMessage && (
                      <p className="text-xs text-[#0D9488] bg-[#0D9488]/10 border border-[#0D9488]/25 rounded-xl px-3.5 py-2.5">
                        {resetMessage}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : activeTab === 'privacidade' ? (
              /* TAB 2: PRIVACIDADE */
              <div className="max-w-2xl space-y-5">
                <div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-[#111317] dark:text-zinc-100">
                    Privacidade e visibilidade
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Controle quem encontra seu perfil social, seus alertas de pedidos e como seus dados são protegidos.
                  </p>
                </div>

                <div className="space-y-3">
                  {/* Public Ranking Visibility */}
                  <div className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                        Aparecer no ranking público da temporada
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Exibe apenas seu nome de exibição, nível, Foguinhos e sequência. Sem e-mail ou medidas corporais.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isPublicInRanking}
                      disabled={togglingVisibility}
                      onClick={onToggleRankingVisibility}
                      className={`min-w-[52px] h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
                        isPublicInRanking ? 'bg-[#0D9488]' : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          isPublicInRanking ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Accept Friend Requests */}
                  <div className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                        Aceitar novos pedidos de amizade
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Permite que outros atletas enviem convites usando seu código de amigo ou o ranking.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={acceptsFriendRequests}
                      disabled={togglingAcceptsRequests}
                      onClick={onToggleAcceptsRequests}
                      className={`min-w-[52px] h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
                        acceptsFriendRequests ? 'bg-[#0D9488]' : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          acceptsFriendRequests ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Friend request menu badge */}
                  <div className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                        Indicador de pedidos pendentes no menu
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Mostra o contador de solicitações de amizade pendentes na aba Perfil.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={friendRequestAlertsEnabled}
                      disabled={savingPrivacy}
                      onClick={() => {
                        const nextVal = !friendRequestAlertsEnabled;
                        setFriendRequestAlertsEnabled(nextVal);
                        persistPrivacyPreferences({
                          friendRequestAlertsEnabled: nextVal,
                          reassessmentAlertsEnabled,
                          reassessmentMonths,
                        });
                      }}
                      className={`min-w-[52px] h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
                        friendRequestAlertsEnabled ? 'bg-[#0D9488]' : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          friendRequestAlertsEnabled ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Physical Reassessment Reminder */}
                  <div className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                          Lembrete privado de reavaliação física
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Exibe aviso interno na aba Evolução para atualizar peso e medidas corporais.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={reassessmentAlertsEnabled}
                        disabled={savingPrivacy}
                        onClick={() => {
                          const nextVal = !reassessmentAlertsEnabled;
                          setReassessmentAlertsEnabled(nextVal);
                          persistPrivacyPreferences({
                            friendRequestAlertsEnabled,
                            reassessmentAlertsEnabled: nextVal,
                            reassessmentMonths,
                          });
                        }}
                        className={`min-w-[52px] h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
                          reassessmentAlertsEnabled ? 'bg-[#0D9488]' : 'bg-zinc-300 dark:bg-zinc-700'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                            reassessmentAlertsEnabled ? 'translate-x-6' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {reassessmentAlertsEnabled && (
                      <div className="pt-3 border-t border-zinc-200/70 dark:border-zinc-800">
                        <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-2">
                          Frequência da reavaliação
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                          {([1, 3, 6] as ReassessmentMonths[]).map((months) => (
                            <button
                              key={months}
                              type="button"
                              disabled={savingPrivacy}
                              onClick={() => {
                                setReassessmentMonths(months);
                                persistPrivacyPreferences({
                                  friendRequestAlertsEnabled,
                                  reassessmentAlertsEnabled,
                                  reassessmentMonths: months,
                                });
                              }}
                              className={`min-h-[40px] px-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                                reassessmentMonths === months
                                  ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317]'
                                  : 'bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                              }`}
                            >
                              {months === 1 ? 'Mensal (1 mês)' : `A cada ${months} meses`}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Data Privacy Commitments */}
                <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-4 space-y-2.5">
                  <h4 className="text-xs font-semibold text-[#111317] dark:text-zinc-100 flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-[#0D9488]" />
                    Como seus dados ficam protegidos
                  </h4>
                  <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                    <li>
                      • Seus treinos, histórico de cargas, medidas corporais e plano alimentar ficam isolados na sua conta pessoal.
                    </li>
                    <li>
                      • A localização GPS só é solicitada no momento em que você confirma presença (check-in) em um Rodízio.
                    </li>
                    <li>
                      • Seu endereço de e-mail nunca é compartilhado no ranking, lista de amigos ou links de convite.
                    </li>
                  </ul>
                </div>
              </div>
            ) : activeTab === 'ia' ? (
              /* TAB 3: USO DE IA */
              <div className="max-w-2xl space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base sm:text-lg font-bold text-[#111317] dark:text-zinc-100">
                      Uso de Inteligência Artificial
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Defina como o Personal IA utiliza suas informações para gerar fichas de treino e planos alimentares.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToPersonal();
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    <Bot className="w-4 h-4" />
                    Abrir Personal IA
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                        Usar perfil físico na montagem de treinos
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Considera objetivo, idade, altura e frequência semanal ao sugerir divisões, séries e cargas.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={aiPrefs.usePhysicalProfileInWorkouts}
                      onClick={() => handleUpdateAiPref('usePhysicalProfileInWorkouts')}
                      className={`min-w-[52px] h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                        aiPrefs.usePhysicalProfileInWorkouts
                          ? 'bg-[#0D9488]'
                          : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          aiPrefs.usePhysicalProfileInWorkouts ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                        Aplicar restrições e orçamento no plano alimentar
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Adapta refeições e substituições conforme alergias, preferências e faixa de custo informadas.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={aiPrefs.useNutritionRestrictions}
                      onClick={() => handleUpdateAiPref('useNutritionRestrictions')}
                      className={`min-w-[52px] h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                        aiPrefs.useNutritionRestrictions
                          ? 'bg-[#0D9488]'
                          : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          aiPrefs.useNutritionRestrictions ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                        Incluir orientações detalhadas de execução
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Adiciona notas de postura, cadência e respiração em cada exercício criado pela IA.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={aiPrefs.detailedExecutionCues}
                      onClick={() => handleUpdateAiPref('detailedExecutionCues')}
                      className={`min-w-[52px] h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                        aiPrefs.detailedExecutionCues
                          ? 'bg-[#0D9488]'
                          : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          aiPrefs.detailedExecutionCues ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Transparency & Responsible Use Card */}
                <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 p-4 space-y-2.5">
                  <h4 className="text-xs font-semibold text-[#111317] dark:text-zinc-100 flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-[#D94618]" />
                    Transparência e uso responsável
                  </h4>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Todas as chamadas de IA acontecem por rotas seguras no servidor. Enviamos apenas os parâmetros de treino e nutrição que você informa na solicitação — nunca seu e-mail, senha ou dados de amigos.
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Aviso importante: os planos gerados por IA são sugestões de apoio à rotina e não substituem orientação individual de médico, nutricionista ou profissional de Educação Física.
                  </p>
                </div>
              </div>
            ) : activeTab === 'notificacoes' ? (
              /* TAB 4: NOTIFICAÇÕES */
              <div className="space-y-2">
                <NotificationSettingsSection
                  uid={user.uid}
                  liveSettings={notificationSettings}
                  onOpenCenter={() => {
                    onClose();
                    onOpenNotificationCenter();
                  }}
                />
              </div>
            ) : activeTab === 'compartilhamento' ? (
              /* TAB 5: COMPARTILHAMENTO */
              <div className="max-w-2xl space-y-5">
                <div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-[#111317] dark:text-zinc-100">
                    Compartilhamento e convites
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Convide amigos para treinar no ForjaFit, compartilhe seu código de atleta ou divulgue sua evolução.
                  </p>
                </div>

                {/* Indique e Ganhe Card */}
                <div className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-[#D94618]/12 text-[#D94618] flex items-center justify-center shrink-0">
                        <Gift className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                          Link exclusivo · Indique e Ganhe
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Cada novo cadastro válido rende +1 Foguinho para você.
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#D94618] tabular-nums">
                      {validReferralsCount} indicações · +{referralPointsCount} Foguinhos
                    </span>
                  </div>

                  <div className="rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 px-3.5 py-2.5 font-mono text-xs text-zinc-700 dark:text-zinc-300 truncate">
                    {referralUrl}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(referralUrl, 'referral', 'Link de indicação copiado!')
                      }
                      className="min-h-[44px] px-4 rounded-xl bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      {copiedKey === 'referral' ? (
                        <Check className="w-4 h-4 text-[#0D9488]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      {copiedKey === 'referral' ? 'Copiado!' : 'Copiar link'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleNativeShare(
                          'Convite ForjaFit',
                          'Bora treinar comigo no ForjaFit! Cadastre-se pelo meu link exclusivo:',
                          referralUrl,
                        )
                      }
                      className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-[#111317] dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Share2 className="w-4 h-4" />
                      Compartilhar
                    </button>

                    <a
                      href={whatsappInviteHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-4 rounded-xl bg-[#0D9488] hover:bg-[#0B7F74] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4" />
                      WhatsApp
                    </a>
                  </div>
                </div>

                {/* Friend Code Card */}
                <div className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#0D9488]/12 text-[#0D9488] flex items-center justify-center shrink-0">
                      <UserPlus className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                        Seu código de amigo
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Compartilhe para amigos te encontrarem e montarem Rodízios juntos.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-sm font-bold tracking-wider px-3 py-2 rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 text-[#111317] dark:text-zinc-100">
                      {myFriendCode}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(myFriendCode, 'friend', 'Código de amigo copiado!')
                      }
                      className="min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-[#111317] dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      {copiedKey === 'friend' ? (
                        <Check className="w-4 h-4 text-[#0D9488]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      {copiedKey === 'friend' ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                </div>

                {/* Progress Card Share */}
                <div className="rounded-2xl bg-[#111317] dark:bg-[#0F1218] border border-zinc-800 text-white p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Trophy className="w-4 h-4 text-[#F59E0B]" />
                      <p className="text-sm font-semibold">Resumo das suas conquistas</p>
                    </div>
                    <span className="text-[11px] font-mono text-zinc-400">
                      Nível {seasonProgress.currentLevel.level}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                      <p className="text-[11px] text-zinc-400 flex items-center gap-1">
                        <Flame className="w-3 h-3 text-[#F59E0B]" />
                        Foguinhos
                      </p>
                      <p className="font-mono text-lg font-bold tabular-nums mt-0.5">
                        {seasonProgress.seasonWorkouts}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                      <p className="text-[11px] text-zinc-400">Sequência</p>
                      <p className="font-mono text-lg font-bold tabular-nums mt-0.5">
                        {stats.currentStreakDays}d
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                      <p className="text-[11px] text-zinc-400">Medalhas</p>
                      <p className="font-mono text-lg font-bold tabular-nums mt-0.5">
                        {unlockedMedalsCount}/{totalMedalsCount}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleNativeShare('Meu progresso no ForjaFit', progressShareText)
                      }
                      className="min-h-[44px] px-4 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Users className="w-4 h-4" />
                      Compartilhar progresso
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          progressShareText,
                          'progress',
                          'Resumo do seu progresso copiado!',
                        )
                      }
                      className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {copiedKey === 'progress' ? (
                        <Check className="w-4 h-4 text-[#0D9488]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      {copiedKey === 'progress' ? 'Copiado!' : 'Copiar texto'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* TAB 6: FAZER COMENTÁRIOS */
              <div className="max-w-2xl space-y-6">
                <div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-[#111317] dark:text-zinc-100">
                    Fazer comentários
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Envie sugestões de melhoria, elogios ou relate algum problema encontrado no ForjaFit.
                  </p>
                </div>

                <form
                  onSubmit={handleSubmitFeedback}
                  className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 sm:p-5 space-y-4"
                >
                  <div>
                    <label className={labelClass}>Tipo de comentário</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {FEEDBACK_CATEGORIES.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setFeedbackCategory(cat.id)}
                          className={`min-h-[40px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            feedbackCategory === cat.id
                              ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317]'
                              : 'bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>Avaliação geral da experiência</label>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          aria-label={`${star} estrela${star > 1 ? 's' : ''}`}
                          onClick={() => setFeedbackRating(star)}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Star
                            className={`w-5 h-5 ${
                              star <= feedbackRating
                                ? 'text-[#F59E0B] fill-[#F59E0B]'
                                : 'text-zinc-300 dark:text-zinc-600'
                            }`}
                          />
                        </button>
                      ))}
                      <span className="ml-2 text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {feedbackRating}/5
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="settings-feedback-message"
                        className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        Seu comentário
                      </label>
                      <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                        {feedbackMessage.length}/{BLUEPRINT_LIMITS.feedbackMessageMax}
                      </span>
                    </div>
                    <textarea
                      id="settings-feedback-message"
                      rows={4}
                      maxLength={BLUEPRINT_LIMITS.feedbackMessageMax}
                      value={feedbackMessage}
                      onChange={(e) => setFeedbackMessage(e.target.value)}
                      placeholder="Conte o que você mais curte ou o que podemos melhorar nos treinos, Rodízio ou Personal IA..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 text-sm text-[#111317] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#D94618]/25 focus:border-[#D94618] resize-none"
                    />
                  </div>

                  {feedbackError && (
                    <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-xl px-3.5 py-2.5">
                      {feedbackError}
                    </p>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submittingFeedback}
                      className="min-h-[44px] px-5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {submittingFeedback ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      {submittingFeedback ? 'Enviando...' : 'Enviar comentário'}
                    </button>
                  </div>
                </form>

                {/* User's Submitted Feedback History */}
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                    Seus comentários enviados ({feedbackList.length})
                  </h4>

                  {loadingFeedback ? (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Carregando seu histórico de comentários...
                    </p>
                  ) : feedbackList.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 p-5 text-center">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Você ainda não enviou nenhum comentário. Sua opinião ajuda a moldar as próximas atualizações!
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {feedbackList.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl bg-white dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-semibold text-[#111317] dark:text-zinc-100">
                                {FEEDBACK_CATEGORY_LABEL[item.category] || 'Comentário'}
                              </span>
                              <span className="text-zinc-400">·</span>
                              <span className="inline-flex items-center gap-0.5 text-[#F59E0B] font-mono tabular-nums">
                                <Star className="w-3.5 h-3.5 fill-[#F59E0B]" />
                                {item.rating}/5
                              </span>
                              <span className="text-zinc-400">·</span>
                              <span className="text-zinc-500 dark:text-zinc-400">
                                {formatFeedbackDate(item)}
                              </span>
                            </div>

                            <button
                              type="button"
                              aria-label="Remover comentário"
                              disabled={deletingFeedbackId === item.id}
                              onClick={() => handleDeleteFeedback(item.id)}
                              className="min-w-[36px] min-h-[36px] rounded-lg text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap">
                            {item.message}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Bottom Legal Footer */}
        <footer className="md:hidden px-4 py-3 border-t border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/90 dark:bg-[#0F1218] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-4 text-xs">
            <button
              type="button"
              onClick={() => setLegalDoc('terms')}
              className={`font-medium transition-colors cursor-pointer ${
                legalDoc === 'terms'
                  ? 'text-[#D94618]'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100'
              }`}
            >
              Termos de uso
            </button>
            <button
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className={`font-medium transition-colors cursor-pointer ${
                legalDoc === 'privacy'
                  ? 'text-[#D94618]'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100'
              }`}
            >
              Política de privacidade
            </button>
          </div>
          <span className="text-[11px] text-zinc-400 dark:text-zinc-500">ForjaFit</span>
        </footer>
      </div>
    </div>
  );
}
