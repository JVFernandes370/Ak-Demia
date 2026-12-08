import React, { useEffect, useState } from 'react';
import { sendPasswordResetEmail, signOut, type User } from 'firebase/auth';
import { CheckCircle2, KeyRound, LogOut, Save } from 'lucide-react';
import { auth } from '../lib/firebase';
import { GOAL_LABELS, type BodyMetric, type GoalType, type UserProfile } from '../types/gym';
import { updateUserProfile, type TrainingStats } from '../lib/gymService';

interface ProfileTabProps {
  user: User;
  profile: UserProfile;
  latestMetric: BodyMetric | null;
  stats: TrainingStats;
}

function classifyBmi(bmi: number): string {
  if (bmi < 18.5) return 'Abaixo do peso';
  if (bmi < 25) return 'Faixa eutrófica';
  if (bmi < 30) return 'Sobrepeso';
  return 'Obesidade';
}

export function ProfileTab({ user, profile, latestMetric, stats }: ProfileTabProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [goal, setGoal] = useState<GoalType>(profile.goal);
  const [weeklyGoalDays, setWeeklyGoalDays] = useState(profile.weeklyGoalDays);
  const [heightCm, setHeightCm] = useState(profile.heightCm);
  const [age, setAge] = useState(profile.age);
  const [trainerName, setTrainerName] = useState(profile.trainerName);
  const [trainerCref, setTrainerCref] = useState(profile.trainerCref);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setGoal(profile.goal);
    setWeeklyGoalDays(profile.weeklyGoalDays);
    setHeightCm(profile.heightCm);
    setAge(profile.age);
    setTrainerName(profile.trainerName);
    setTrainerCref(profile.trainerCref);
  }, [profile]);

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
        trainerName,
        trainerCref,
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

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header Card */}
      <section className="bg-white rounded-3xl border border-zinc-200/90 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 rounded-2xl bg-[#111317] text-white font-display text-xl font-bold flex items-center justify-center shrink-0">
            {initials || 'AT'}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold text-[#111317] truncate">
              {profile.displayName}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 truncate">{profile.email}</p>
            <p className="text-xs text-zinc-600 mt-1 tabular-nums">
              {GOAL_LABELS[profile.goal]} · Meta {profile.weeklyGoalDays}x/semana ·{' '}
              {stats.totalDaysTrained} dias treinados
            </p>
          </div>
        </div>

        {bmi !== null && (
          <div className="sm:text-right border-t sm:border-t-0 pt-4 sm:pt-0 border-zinc-100 shrink-0">
            <p className="text-xs text-zinc-500">IMC estimado</p>
            <p className="font-mono text-2xl font-bold text-[#111317] tabular-nums">{bmi}</p>
            <p className="text-xs text-[#0D9488]">{classifyBmi(bmi)}</p>
          </div>
        )}
      </section>

      {/* Editable Profile Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl border border-zinc-200/90 p-6 sm:p-7 space-y-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#111317]">
              Dados do perfil e metas
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Suas metas calibram o acompanhamento semanal de dias treinados.
            </p>
          </div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D9488]">
              <CheckCircle2 className="w-4 h-4" />
              Salvo
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-zinc-700 mb-1.5">
              Nome do aluno
            </label>
            <input
              id="prof-name"
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200 text-sm text-[#111317]"
            />
          </div>

          <div>
            <label htmlFor="prof-goal" className="block text-xs font-medium text-zinc-700 mb-1.5">
              Objetivo principal
            </label>
            <select
              id="prof-goal"
              value={goal}
              onChange={(e) => setGoal(e.target.value as GoalType)}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200 text-sm bg-white text-[#111317]"
            >
              {(Object.keys(GOAL_LABELS) as GoalType[]).map((key) => (
                <option key={key} value={key}>
                  {GOAL_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prof-weekly" className="block text-xs font-medium text-zinc-700 mb-1.5">
              Meta semanal (dias/semana)
            </label>
            <input
              id="prof-weekly"
              type="number"
              required
              min={1}
              max={7}
              value={weeklyGoalDays}
              onChange={(e) => setWeeklyGoalDays(Number(e.target.value) || 4)}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200 text-sm font-mono tabular-nums"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prof-height" className="block text-xs font-medium text-zinc-700 mb-1.5">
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
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="prof-age" className="block text-xs font-medium text-zinc-700 mb-1.5">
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
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prof-trainer" className="block text-xs font-medium text-zinc-700 mb-1.5">
              Personal Trainer responsável
            </label>
            <input
              id="prof-trainer"
              type="text"
              maxLength={80}
              value={trainerName}
              onChange={(e) => setTrainerName(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200 text-sm"
            />
          </div>

          <div>
            <label htmlFor="prof-cref" className="block text-xs font-medium text-zinc-700 mb-1.5">
              Registro CREF do Personal
            </label>
            <input
              id="prof-cref"
              type="text"
              maxLength={40}
              value={trainerCref}
              onChange={(e) => setTrainerCref(e.target.value)}
              placeholder="CREF 048291-G/SP"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200 text-sm"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Salvando...' : 'Salvar alterações'}
          </button>
        </div>
      </form>

      {/* Account & Security Section */}
      <section className="bg-white rounded-3xl border border-zinc-200/90 p-6 sm:p-7 space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#111317]">Conta e acesso</h2>
        {resetMessage && (
          <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-4 py-3">
            {resetMessage}
          </p>
        )}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {isPasswordProvider ? (
            <button
              type="button"
              onClick={handlePasswordReset}
              className="min-h-[46px] px-4 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-[#111317] text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              Redefinir senha por e-mail
            </button>
          ) : (
            <p className="text-xs text-zinc-500">
              Conectado com segurança via Google ({profile.email}).
            </p>
          )}

          <button
            type="button"
            onClick={() => signOut(auth)}
            className="min-h-[46px] px-5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sair da conta
          </button>
        </div>
      </section>
    </div>
  );
}
