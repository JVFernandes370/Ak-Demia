import React, { useEffect, useRef, useState } from 'react';
import { sendPasswordResetEmail, signOut, type User } from 'firebase/auth';
import { Camera, CheckCircle2, KeyRound, LogOut, Save, Trash2 } from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  GOAL_LABELS,
  type BodyMetric,
  type GoalType,
  type ReassessmentMonths,
  type UserProfile,
} from '../types/gym';
import {
  removeUserAvatar,
  saveUserAvatar,
  updateUserProfile,
  type TrainingStats,
} from '../lib/gymService';

interface ProfileTabProps {
  user: User;
  profile: UserProfile;
  avatarUrl: string | null;
  hasCustomAvatar: boolean;
  latestMetric: BodyMetric | null;
  stats: TrainingStats;
}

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

export function ProfileTab({
  user,
  profile,
  avatarUrl,
  hasCustomAvatar,
  latestMetric,
  stats,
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

  return (
    <div className="max-w-4xl mx-auto space-y-5 lg:space-y-6">
      {/* Header Card with Profile Photo Upload */}
      <section className="bg-white rounded-3xl border border-zinc-200/90 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={`Foto de perfil de ${profile.displayName}`}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 rounded-2xl object-cover border border-zinc-200"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-[#111317] text-white font-display text-2xl font-bold flex items-center justify-center">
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
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#111317] truncate">
                {profile.displayName}
              </h1>
              <p className="text-xs sm:text-sm text-zinc-500 truncate">{profile.email}</p>
              <p className="text-xs text-zinc-600 mt-1 tabular-nums">
                {GOAL_LABELS[profile.goal]} · {profile.weeklyGoalDays}x/sem · {stats.totalDaysTrained}d treinados
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[42px] px-4 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-[#111317] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              {uploadingPhoto ? 'Salvando foto...' : avatarUrl ? 'Trocar foto' : 'Adicionar foto'}
            </button>
            {hasCustomAvatar && (
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={handleRemovePhoto}
                className="min-h-[42px] px-3.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remover
              </button>
            )}
          </div>
        </div>

        {photoError && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
            {photoError}
          </p>
        )}

        {bmi !== null && (
          <div className="pt-3.5 border-t border-zinc-100 flex items-center justify-between">
            <div>
              <p className="text-xs text-zinc-500">IMC estimado (peso mais recente)</p>
              <p className="text-xs text-[#0D9488]">{classifyBmi(bmi)}</p>
            </div>
            <p className="font-mono text-2xl font-bold text-[#111317] tabular-nums">{bmi}</p>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Editable Profile Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-white rounded-3xl border border-zinc-200/90 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#111317]">
                Dados do usuário e metas
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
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
              <label htmlFor="prof-name" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Nome completo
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="prof-goal" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Objetivo principal
                </label>
                <select
                  id="prof-goal"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value as GoalType)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-zinc-200 text-sm bg-white text-[#111317]"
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
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-zinc-200 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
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
              <p className="block text-xs font-medium text-zinc-700 mb-1.5">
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
                        ? 'bg-[#111317] text-white border-[#111317]'
                        : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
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

        {/* Account & Security Section */}
        <section className="lg:col-span-4 bg-white rounded-3xl border border-zinc-200/90 p-5 sm:p-6 space-y-3.5">
          <h2 className="font-display text-base font-semibold text-[#111317]">Conta e acesso</h2>
          {resetMessage && (
            <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-4 py-3">
              {resetMessage}
            </p>
          )}
          <div className="space-y-2.5">
            {isPasswordProvider ? (
              <button
                type="button"
                onClick={handlePasswordReset}
                className="w-full min-h-[46px] px-4 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-[#111317] text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                Redefinir senha por e-mail
              </button>
            ) : (
              <p className="text-xs text-zinc-500 leading-relaxed">
                Conectado com segurança via Google ({profile.email}).
              </p>
            )}

            <button
              type="button"
              onClick={() => signOut(auth)}
              className="w-full min-h-[46px] px-5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sair da conta
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
