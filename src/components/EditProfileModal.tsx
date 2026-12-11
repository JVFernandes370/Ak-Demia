import React, { useEffect, useState } from 'react';
import { sendPasswordResetEmail, signOut, type User } from 'firebase/auth';
import {
  Bell,
  Calendar,
  KeyRound,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Save,
  ShieldCheck,
  Sun,
  UserRound,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import type { ThemePreference } from '../lib/theme';
import {
  type ReassessmentMonths,
  type UserProfile,
} from '../types/gym';
import {
  computeAgeFromBirthDate,
  sanitizeBirthDate,
  updateUserProfile,
} from '../lib/gymService';

interface EditProfileModalProps {
  open: boolean;
  user: User;
  profile: UserProfile;
  themePreference: ThemePreference;
  isDark: boolean;
  onChangeTheme: (pref: ThemePreference) => void;
  onClose: () => void;
  onSaved: () => void;
  onOpenAdvancedNotifications?: () => void;
}

function getMaxBirthDate(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 12);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function EditProfileModal({
  open,
  user,
  profile,
  themePreference,
  isDark,
  onChangeTheme,
  onClose,
  onSaved,
  onOpenAdvancedNotifications,
}: EditProfileModalProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [birthDate, setBirthDate] = useState(profile.birthDate || '');
  const [age, setAge] = useState(profile.age);
  const [reassessmentMonths, setReassessmentMonths] = useState<ReassessmentMonths>(
    profile.reassessmentMonths === 1 || profile.reassessmentMonths === 6
      ? profile.reassessmentMonths
      : 3,
  );
  const [workoutReminderEnabled, setWorkoutReminderEnabled] = useState(
    profile.workoutReminderEnabled !== false,
  );
  const [friendRequestAlertsEnabled, setFriendRequestAlertsEnabled] = useState(
    profile.friendRequestAlertsEnabled !== false,
  );
  const [reassessmentAlertsEnabled, setReassessmentAlertsEnabled] = useState(
    profile.reassessmentAlertsEnabled !== false,
  );
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  const isPasswordProvider = user.providerData.some((p) => p.providerId === 'password');

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile.displayName);
    setBirthDate(profile.birthDate || '');
    setAge(profile.age);
    setReassessmentMonths(
      profile.reassessmentMonths === 1 || profile.reassessmentMonths === 6
        ? profile.reassessmentMonths
        : 3,
    );
    setWorkoutReminderEnabled(profile.workoutReminderEnabled !== false);
    setFriendRequestAlertsEnabled(profile.friendRequestAlertsEnabled !== false);
    setReassessmentAlertsEnabled(profile.reassessmentAlertsEnabled !== false);
    setErrorMessage(null);
    setResetMessage(null);
  }, [open, profile]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const validBirthDate = sanitizeBirthDate(birthDate);
  const computedAge = validBirthDate
    ? computeAgeFromBirthDate(validBirthDate, age)
    : age;

  const themeOptions: {
    id: ThemePreference;
    label: string;
    icon: typeof Sun;
  }[] = [
    { id: 'light', label: 'Claro', icon: Sun },
    { id: 'dark', label: 'Escuro', icon: Moon },
    { id: 'system', label: 'Automático', icon: Monitor },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setErrorMessage('Informe seu nome para continuar.');
      return;
    }
    if (birthDate.trim() !== '' && !validBirthDate) {
      setErrorMessage('Informe uma data de nascimento válida.');
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    try {
      await updateUserProfile(user.uid, {
        displayName: trimmedName,
        birthDate: validBirthDate,
        goal: profile.goal,
        weeklyGoalDays: profile.weeklyGoalDays,
        heightCm: profile.heightCm,
        age: computedAge,
        reassessmentMonths,
        workoutReminderEnabled,
        friendRequestAlertsEnabled,
        reassessmentAlertsEnabled,
      });
      onSaved();
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Não foi possível salvar suas alterações agora.',
      );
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-profile-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full sm:max-w-xl max-h-[92dvh] sm:max-h-[88vh] bg-white dark:bg-[#14171E] border border-zinc-200/90 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Sticky Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2
              id="edit-profile-title"
              className="font-display text-lg sm:text-xl font-semibold text-[#111317] dark:text-zinc-100"
            >
              Editar perfil
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Dados cadastrais, avisos, aparência e acesso à conta.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Fechar janela de edição de perfil"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-100 dark:bg-[#1B1F29] hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form
          id="edit-profile-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6"
        >
          {errorMessage && (
            <p className="text-xs text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-xl px-4 py-3">
              {errorMessage}
            </p>
          )}

          {/* Section 1: Dados cadastrais */}
          <section aria-labelledby="section-cadastro" className="space-y-4">
            <div className="flex items-center gap-2">
              <UserRound className="w-4 h-4 text-[#D94618]" />
              <h3
                id="section-cadastro"
                className="font-display text-sm sm:text-base font-semibold text-[#111317] dark:text-zinc-100"
              >
                Dados cadastrais
              </h3>
            </div>

            <div className="space-y-3.5">
              <div>
                <label
                  htmlFor="edit-prof-name"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Nome completo
                </label>
                <input
                  id="edit-prof-name"
                  type="text"
                  required
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Seu nome"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#D94618]/40 focus:border-[#D94618]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="edit-prof-birthdate"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                  >
                    Data de nascimento
                  </label>
                  <div className="relative">
                    <input
                      id="edit-prof-birthdate"
                      type="date"
                      min="1920-01-01"
                      max={getMaxBirthDate()}
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#D94618]/40 focus:border-[#D94618]"
                    />
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 flex items-center gap-1 tabular-nums">
                    <Calendar className="w-3 h-3 shrink-0" />
                    {validBirthDate
                      ? `Idade calculada: ${computedAge} anos`
                      : `Idade atual no perfil: ${age} anos`}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="edit-prof-email"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                  >
                    E-mail cadastrado
                  </label>
                  <div className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-[#1B1F29]/70 text-sm text-zinc-500 dark:text-zinc-400 flex items-center justify-between gap-2">
                    <span id="edit-prof-email" className="truncate">
                      {profile.email}
                    </span>
                    <Lock className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  </div>
                </div>
              </div>
            </div>
          </section>

          <hr className="border-zinc-200/80 dark:border-zinc-800" />

          {/* Section 2: Avisos */}
          <section aria-labelledby="section-avisos" className="space-y-3.5">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#D94618]" />
              <h3
                id="section-avisos"
                className="font-display text-sm sm:text-base font-semibold text-[#111317] dark:text-zinc-100"
              >
                Avisos
              </h3>
            </div>

            <div className="space-y-2.5">
              {/* Toggle 1: Daily workout reminder */}
              <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#1B1F29]/60 px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-[#111317] dark:text-zinc-100">
                    Lembrete diário de treino
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                    Exibe aviso na tela inicial quando você ainda não registrou o treino do dia.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={workoutReminderEnabled}
                  onClick={() => setWorkoutReminderEnabled((v) => !v)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                    workoutReminderEnabled
                      ? 'bg-[#0D9488] text-white'
                      : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {workoutReminderEnabled ? 'Ativo' : 'Desativado'}
                </button>
              </div>

              {/* Toggle 2: Friend request alerts */}
              <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#1B1F29]/60 px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-[#111317] dark:text-zinc-100">
                    Avisos de convites de amigos
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                    Mostra contador no menu quando houver pedidos de amizade pendentes.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={friendRequestAlertsEnabled}
                  onClick={() => setFriendRequestAlertsEnabled((v) => !v)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                    friendRequestAlertsEnabled
                      ? 'bg-[#0D9488] text-white'
                      : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {friendRequestAlertsEnabled ? 'Ativo' : 'Desativado'}
                </button>
              </div>

              {/* Toggle 3: Reassessment alert + interval */}
              <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#1B1F29]/60 px-4 py-3 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-medium text-[#111317] dark:text-zinc-100">
                      Aviso de reavaliação física
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                      Lembra periodicamente de atualizar peso e medidas na aba Evolução.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={reassessmentAlertsEnabled}
                    onClick={() => setReassessmentAlertsEnabled((v) => !v)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                      reassessmentAlertsEnabled
                        ? 'bg-[#0D9488] text-white'
                        : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {reassessmentAlertsEnabled ? 'Ativo' : 'Desativado'}
                  </button>
                </div>

                {reassessmentAlertsEnabled && (
                  <div className="pt-2.5 border-t border-zinc-200/80 dark:border-zinc-700/70">
                    <p className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-2">
                      Frequência do aviso de reavaliação
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {([1, 3, 6] as ReassessmentMonths[]).map((months) => (
                        <button
                          key={months}
                          type="button"
                          onClick={() => setReassessmentMonths(months)}
                          className={`min-h-[40px] rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                            reassessmentMonths === months
                              ? 'bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] border-[#111317] dark:border-zinc-100'
                              : 'bg-white dark:bg-[#0B0D11] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          A cada {months} {months === 1 ? 'mês' : 'meses'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {onOpenAdvancedNotifications && (
                <button
                  type="button"
                  onClick={onOpenAdvancedNotifications}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#D94618]/10 hover:bg-[#D94618]/15 border border-[#D94618]/25 text-xs font-semibold text-[#D94618] transition-colors cursor-pointer text-center"
                >
                  Personalizar personalidade (irônico/motivacional), horário silencioso e frases →
                </button>
              )}
            </div>
          </section>

          <hr className="border-zinc-200/80 dark:border-zinc-800" />

          {/* Section 3: Aparência do app */}
          <section aria-labelledby="section-aparencia" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-[#D94618]" />
                <h3
                  id="section-aparencia"
                  className="font-display text-sm sm:text-base font-semibold text-[#111317] dark:text-zinc-100"
                >
                  Aparência do app
                </h3>
              </div>
              <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                {themePreference === 'system'
                  ? `Automático (${isDark ? 'Escuro' : 'Claro'})`
                  : themePreference === 'dark'
                    ? 'Modo escuro'
                    : 'Modo claro'}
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
                    className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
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
          </section>

          <hr className="border-zinc-200/80 dark:border-zinc-800" />

          {/* Section 4: Conta e acesso */}
          <section aria-labelledby="section-conta" className="space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#D94618]" />
              <h3
                id="section-conta"
                className="font-display text-sm sm:text-base font-semibold text-[#111317] dark:text-zinc-100"
              >
                Conta e acesso
              </h3>
            </div>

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
                  className="w-full min-h-[46px] px-4 rounded-xl bg-zinc-100 dark:bg-[#1B1F29] hover:bg-zinc-200 dark:hover:bg-zinc-800 text-[#111317] dark:text-zinc-100 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  Redefinir senha por e-mail
                </button>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Conectado com segurança via Google.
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
        </form>

        {/* Sticky Footer Actions */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-[#0F1218] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="min-h-[46px] px-4 rounded-xl bg-zinc-200/80 dark:bg-[#1B1F29] hover:bg-zinc-300/80 dark:hover:bg-zinc-800 text-[#111317] dark:text-zinc-200 text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="edit-profile-form"
            disabled={saving}
            className="min-h-[46px] px-5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Salvando...' : 'Salvar alterações'}
          </button>
        </div>
      </div>
    </div>
  );
}
