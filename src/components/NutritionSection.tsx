import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Droplets,
  Flame,
  HeartPulse,
  Loader2,
  Lock,
  Pill,
  RefreshCw,
  Ruler,
  Scale,
  ShieldAlert,
  ShoppingBasket,
  Sparkles,
  Trash2,
  Utensils,
  Wallet,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { AiRobotGenerationStage } from './AiRobotGenerationStage';
import { buildEvolutionAiContext, formatEvolutionSyncLabel } from '../lib/evolutionContext';
import {
  deleteNutritionPlan,
  fetchSavedNutritionPlan,
  getTodayDateKey,
  saveBodyMetric,
  saveNutritionPlan,
  updateUserProfile,
} from '../lib/gymService';
import type {
  BodyMetric,
  GeneratedNutritionResult,
  NutritionAllergyKey,
  NutritionBudgetTier,
  NutritionComorbidityKey,
  NutritionDietaryStyle,
  NutritionGoalType,
  NutritionPlan,
  NutritionSupplementPreference,
  NutritionTrainingTime,
  UserProfile,
  WorkoutLog,
} from '../types/gym';

interface NutritionSectionProps {
  uid: string;
  profile: UserProfile;
  latestMetric: BodyMetric | null;
  metrics: BodyMetric[];
  logs: WorkoutLog[];
  activeWorkoutsCount: number;
}

const NUTRITION_GOAL_OPTIONS: { key: NutritionGoalType; label: string; hint: string }[] = [
  { key: 'hipertrofia', label: 'Hipertrofia', hint: 'Ganho de massa' },
  { key: 'emagrecimento', label: 'Emagrecimento', hint: 'Perda de gordura' },
  { key: 'definicao', label: 'Definição', hint: 'Recomposição' },
  { key: 'forca', label: 'Força', hint: 'Carga e energia' },
  { key: 'resistencia', label: 'Resistência', hint: 'Fôlego e ritmo' },
  { key: 'saude', label: 'Saúde geral', hint: 'Constância diária' },
];

const BUDGET_OPTIONS: { key: NutritionBudgetTier; label: string; range: string; hint: string }[] = [
  { key: 'economico', label: 'Econômico', range: 'Até R$ 600/mês', hint: 'Ovos, frango, arroz, feijão e feira' },
  { key: 'moderado', label: 'Moderado', range: 'R$ 600 a R$ 1.200/mês', hint: 'Equilíbrio entre variedade e custo' },
  { key: 'flexivel', label: 'Flexível', range: 'Acima de R$ 1.200/mês', hint: 'Maior variedade e praticidade' },
];

const DIETARY_STYLE_OPTIONS: { key: NutritionDietaryStyle; label: string }[] = [
  { key: 'onivoro', label: 'Como de tudo' },
  { key: 'sem_carne_vermelha', label: 'Sem carne vermelha' },
  { key: 'vegetariano', label: 'Vegetariano' },
  { key: 'vegano', label: 'Vegano' },
  { key: 'low_carb', label: 'Low-carb moderado' },
];

const ALLERGY_OPTIONS: { key: NutritionAllergyKey; label: string }[] = [
  { key: 'lactose', label: 'Lactose / Leite' },
  { key: 'gluten', label: 'Glúten' },
  { key: 'ovo', label: 'Ovo' },
  { key: 'amendoim_castanhas', label: 'Amendoim / Castanhas' },
  { key: 'frutos_do_mar', label: 'Frutos do mar' },
  { key: 'soja', label: 'Soja' },
  { key: 'peixe', label: 'Peixe' },
];

const COMORBIDITY_OPTIONS: { key: NutritionComorbidityKey; label: string; hint: string }[] = [
  { key: 'diabetes', label: 'Diabetes / Pré-diabetes', hint: 'Baixo índice glicêmico e fibras' },
  { key: 'hipertensao', label: 'Hipertensão', hint: 'Menor sódio e sem estimulantes' },
  { key: 'tireoide', label: 'Tireoide', hint: 'Hipo ou hipertireoidismo' },
  { key: 'colesterol_alto', label: 'Colesterol / Triglicerídeos', hint: 'Fibras solúveis e gorduras boas' },
  { key: 'gastrite_refluxo', label: 'Gastrite / Refluxo', hint: 'Digestão leve e menos acidez' },
  { key: 'resistencia_insulina', label: 'Resistência à insulina', hint: 'Carboidratos complexos' },
  { key: 'renal', label: 'Condição renal', hint: 'Cautela proteica e médica' },
];

const COMORBIDITY_LABEL_MAP: Record<NutritionComorbidityKey, string> = {
  diabetes: 'Diabetes',
  hipertensao: 'Hipertensão',
  tireoide: 'Tireoide',
  colesterol_alto: 'Colesterol alto',
  gastrite_refluxo: 'Gastrite / Refluxo',
  resistencia_insulina: 'Resistência à insulina',
  renal: 'Condição renal',
};

const SUPPLEMENT_OPTIONS: { key: NutritionSupplementPreference; label: string; hint: string }[] = [
  { key: 'nenhum', label: 'Não quero suplementos', hint: '100% alimentação natural' },
  { key: 'basico', label: 'Apenas o básico', hint: 'Creatina e/ou proteína' },
  { key: 'completo', label: 'Aberto a pré-treino e suplementos', hint: 'Protocolo esportivo completo' },
];

const TRAINING_TIME_OPTIONS: { key: NutritionTrainingTime; label: string; hint: string }[] = [
  { key: 'manha', label: 'Manhã', hint: '6h – 11h' },
  { key: 'tarde', label: 'Tarde', hint: '12h – 17h' },
  { key: 'noite', label: 'Noite', hint: '18h – 22h' },
  { key: 'variavel', label: 'Variável', hint: 'Muda na semana' },
];

const GOAL_LABEL_MAP: Record<NutritionGoalType, string> = {
  hipertrofia: 'Hipertrofia',
  emagrecimento: 'Emagrecimento',
  definicao: 'Definição',
  forca: 'Força',
  resistencia: 'Resistência',
  saude: 'Saúde geral',
};

const BUDGET_LABEL_MAP: Record<NutritionBudgetTier, string> = {
  economico: 'Econômico',
  moderado: 'Moderado',
  flexivel: 'Flexível',
};

const SUPPLEMENT_LABEL_MAP: Record<NutritionSupplementPreference, string> = {
  nenhum: 'Sem suplementação',
  basico: 'Suplementação básica',
  completo: 'Pré-treino + suplementos',
};

function mapProfileGoalToNutritionGoal(goal: UserProfile['goal']): NutritionGoalType {
  if (goal === 'condicionamento') return 'saude';
  return goal;
}

export function NutritionSection({
  uid,
  profile,
  latestMetric,
  metrics,
  logs,
  activeWorkoutsCount,
}: NutritionSectionProps) {
  const [savedPlan, setSavedPlan] = useState<NutritionPlan | null>(null);
  const [pendingGeneratedPlan, setPendingGeneratedPlan] =
    useState<GeneratedNutritionResult | null>(null);
  const [aiStage, setAiStage] = useState<'idle' | 'loading' | 'error' | 'success' | 'preview'>(
    'idle',
  );
  const [savingPendingPlan, setSavingPendingPlan] = useState(false);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [showForm, setShowForm] = useState(false);

  // Questionnaire state
  const [goal, setGoal] = useState<NutritionGoalType>(mapProfileGoalToNutritionGoal(profile.goal));
  const [mealsPerDay, setMealsPerDay] = useState<number>(4);
  const [budgetTier, setBudgetTier] = useState<NutritionBudgetTier>('moderado');
  const [monthlyBudgetInput, setMonthlyBudgetInput] = useState<string>('');
  const [dietaryStyle, setDietaryStyle] = useState<NutritionDietaryStyle>('onivoro');
  const [hasAllergies, setHasAllergies] = useState<boolean>(false);
  const [allergies, setAllergies] = useState<NutritionAllergyKey[]>([]);
  const [allergyNotes, setAllergyNotes] = useState<string>('');
  const [comorbidities, setComorbidities] = useState<NutritionComorbidityKey[]>([]);
  const [comorbidityNotes, setComorbidityNotes] = useState<string>('');
  const [supplementPreference, setSupplementPreference] =
    useState<NutritionSupplementPreference>('basico');
  const [trainingTime, setTrainingTime] = useState<NutritionTrainingTime>('noite');

  // Mandatory initial assessment (weight + height only) gate
  const [unlockedMetrics, setUnlockedMetrics] = useState<{
    weightKg: number;
    heightCm: number;
  } | null>(null);
  const [initWeightInput, setInitWeightInput] = useState<string>(
    latestMetric?.weightKg ? String(latestMetric.weightKg) : '',
  );
  const [initHeightInput, setInitHeightInput] = useState<string>(
    latestMetric?.heightCm ? String(latestMetric.heightCm) : '',
  );
  const [savingInitialEval, setSavingInitialEval] = useState(false);

  // Full-screen disclaimer modal before generating nutrition plan
  const [showDisclaimerModal, setShowDisclaimerModal] = useState(false);

  // Generation & UI states
  const [generating, setGenerating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [expandedMealIdx, setExpandedMealIdx] = useState<number | null>(0);
  const [checkedShopping, setCheckedShopping] = useState<Record<string, boolean>>({});

  const effectiveWeightKg = unlockedMetrics?.weightKg ?? latestMetric?.weightKg ?? 0;
  const effectiveHeightCm = unlockedMetrics?.heightCm ?? latestMetric?.heightCm ?? 0;
  const hasInitialAssessment = effectiveWeightKg >= 25 && effectiveHeightCm >= 100;

  const evolutionContext = useMemo(
    () => buildEvolutionAiContext(metrics, logs, profile),
    [metrics, logs, profile],
  );
  const evolutionSyncLabel = useMemo(
    () => formatEvolutionSyncLabel(evolutionContext),
    [evolutionContext],
  );

  const shoppingStorageKey = useMemo(() => `forjafit_shopping_v1_${uid}`, [uid]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(shoppingStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, boolean>;
        if (parsed && typeof parsed === 'object') {
          setCheckedShopping(parsed);
        }
      }
    } catch {
      // ignore localStorage errors
    }
  }, [shoppingStorageKey]);

  useEffect(() => {
    let mounted = true;
    setLoadingSaved(true);
    fetchSavedNutritionPlan(uid)
      .then((plan) => {
        if (!mounted) return;
        setSavedPlan(plan);
        if (plan) {
          setGoal(plan.goal);
          setMealsPerDay(plan.mealsPerDay);
          setBudgetTier(plan.budgetTier);
          setMonthlyBudgetInput(plan.monthlyBudgetBrl > 0 ? String(plan.monthlyBudgetBrl) : '');
          setDietaryStyle(plan.dietaryStyle);
          const hasAnyAllergy = (plan.allergies?.length || 0) > 0 || Boolean(plan.allergyNotes);
          setHasAllergies(hasAnyAllergy);
          setAllergies(plan.allergies || []);
          setAllergyNotes(plan.allergyNotes || '');
          setComorbidities(plan.comorbidities || []);
          setComorbidityNotes(plan.comorbidityNotes || '');
          setSupplementPreference(plan.supplementPreference);
          setTrainingTime(plan.trainingTime);
          setShowForm(false);
        } else {
          setShowForm(true);
        }
      })
      .catch(() => {
        if (mounted) {
          setShowForm(true);
        }
      })
      .finally(() => {
        if (mounted) setLoadingSaved(false);
      });

    return () => {
      mounted = false;
    };
  }, [uid]);

  const toggleAllergy = (key: NutritionAllergyKey) => {
    setAllergies((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const toggleComorbidity = (key: NutritionComorbidityKey) => {
    setComorbidities((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const toggleShoppingItem = (item: string) => {
    setCheckedShopping((prev) => {
      const next = { ...prev, [item]: !prev[item] };
      try {
        localStorage.setItem(shoppingStorageKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const parseDecimal = (raw: string): number => {
    const normalized = raw.trim().replace(',', '.');
    return Number(normalized);
  };

  const handleSaveInitialAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsedWeight = parseDecimal(initWeightInput);
    const rawHeight = parseDecimal(initHeightInput);
    // Allow users who enter meters (e.g. 1.75) to be converted cleanly to cm (175)
    const parsedHeightCm =
      Number.isFinite(rawHeight) && rawHeight >= 1 && rawHeight <= 2.5
        ? Math.round(rawHeight * 100)
        : rawHeight;

    if (!Number.isFinite(parsedWeight) || parsedWeight < 25 || parsedWeight > 300) {
      setErrorMsg('Informe um peso válido entre 25 kg e 300 kg.');
      return;
    }
    if (!Number.isFinite(parsedHeightCm) || parsedHeightCm < 100 || parsedHeightCm > 250) {
      setErrorMsg('Informe uma altura válida em centímetros (ex.: 175) ou metros (ex.: 1,75).');
      return;
    }

    const cleanWeight = Number(parsedWeight.toFixed(1));
    const cleanHeight = Number(parsedHeightCm.toFixed(1));
    const estimatedMuscleKg = Number(Math.max(15, Math.min(150, cleanWeight * 0.45)).toFixed(1));

    setSavingInitialEval(true);
    try {
      await saveBodyMetric(uid, null, {
        dateKey: getTodayDateKey(),
        weightKg: cleanWeight,
        heightCm: cleanHeight,
        bodyFatPct: latestMetric?.bodyFatPct ?? 18,
        muscleMassKg: latestMetric?.muscleMassKg ?? estimatedMuscleKg,
        chestCm: latestMetric?.chestCm ?? 96,
        waistCm: latestMetric?.waistCm ?? 82,
        hipCm: latestMetric?.hipCm ?? 98,
        armCm: latestMetric?.armCm ?? 34,
        thighCm: latestMetric?.thighCm ?? 56,
        calfCm: latestMetric?.calfCm ?? 37,
        notes: 'Avaliação inicial (peso e altura)',
      });
      await updateUserProfile(uid, {
        displayName: profile.displayName,
        birthDate: profile.birthDate,
        goal: profile.goal,
        weeklyGoalDays: profile.weeklyGoalDays,
        heightCm: cleanHeight,
        age: profile.age,
        reassessmentMonths: profile.reassessmentMonths,
        workoutReminderEnabled: profile.workoutReminderEnabled,
        friendRequestAlertsEnabled: profile.friendRequestAlertsEnabled,
        reassessmentAlertsEnabled: profile.reassessmentAlertsEnabled,
      });
      setUnlockedMetrics({ weightKg: cleanWeight, heightCm: cleanHeight });
      setSuccessMsg('Avaliação inicial registrada! Área de Nutrição liberada.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar sua avaliação inicial. Tente novamente.',
      );
    } finally {
      setSavingInitialEval(false);
    }
  };

  const handleRequestGenerateNutrition = (e: React.FormEvent) => {
    e.preventDefault();
    if (generating) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowDisclaimerModal(true);
  };

  const executeGenerateNutrition = async () => {
    setShowDisclaimerModal(false);
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsedBudget = Number(monthlyBudgetInput.replace(/[^\d]/g, ''));
    const monthlyBudgetBrl =
      Number.isFinite(parsedBudget) && parsedBudget >= 150 ? Math.min(20000, parsedBudget) : 0;

    // Close the form and reveal the animated robot thinking & writing stage
    setShowForm(false);
    setPendingGeneratedPlan(null);
    setAiStage('loading');
    setGenerating(true);
    try {
      const idToken = (await auth.currentUser?.getIdToken())?.trim();
      if (!idToken) {
        throw new Error('Sessão expirada. Faça login novamente para gerar seu plano alimentar.');
      }

      const resp = await fetch('/api/ai/generate-nutrition', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          goal,
          mealsPerDay,
          budgetTier,
          monthlyBudgetBrl,
          dietaryStyle,
          allergies: hasAllergies ? allergies : [],
          allergyNotes: hasAllergies ? allergyNotes.trim() : '',
          comorbidities,
          comorbidityNotes: comorbidityNotes.trim(),
          supplementPreference,
          trainingTime,
          age: profile.age,
          heightCm: effectiveHeightCm || profile.heightCm,
          weightKg: effectiveWeightKg || undefined,
          weeklyGoalDays: profile.weeklyGoalDays || Math.max(3, activeWorkoutsCount),
          evolutionContext,
        }),
      });

      const contentType = resp.headers.get('content-type') || '';
      const rawText = await resp.text();
      if (!contentType.includes('application/json')) {
        if (resp.status === 502 || resp.status === 504) {
          throw new Error(
            'A geração do cardápio demorou mais do que o esperado. Tente novamente em instantes.',
          );
        }
        throw new Error(
          'O servidor de Nutrição IA não está disponível nesta hospedagem. Publique novamente o site ou abra pelo link do servidor ativo.',
        );
      }

      let data: (GeneratedNutritionResult & { error?: string }) | null = null;
      try {
        data = rawText
          ? (JSON.parse(rawText) as GeneratedNutritionResult & { error?: string })
          : null;
      } catch {
        throw new Error(
          'O servidor retornou uma resposta incompleta ao montar o cardápio. Tente novamente.',
        );
      }

      if (!resp.ok || !data) {
        throw new Error(data?.error || 'Não foi possível montar o cardápio agora. Tente novamente.');
      }

      setPendingGeneratedPlan(data);
      setExpandedMealIdx(0);
      setAiStage('success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg || /did not match the expected pattern/i.test(msg)) {
        setErrorMsg(
          'Não foi possível se comunicar com o servidor de Nutrição IA. Atualize a página e tente novamente.',
        );
      } else {
        setErrorMsg(msg);
      }
      setAiStage('error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSavePendingNutritionPlan = async () => {
    if (!pendingGeneratedPlan || savingPendingPlan) return;
    setSavingPendingPlan(true);
    setErrorMsg(null);
    try {
      const persisted = await saveNutritionPlan(uid, pendingGeneratedPlan);
      setSavedPlan(persisted);
      setPendingGeneratedPlan(null);
      setAiStage('idle');
      setShowForm(false);
      setExpandedMealIdx(0);
      setCheckedShopping({});
      try {
        localStorage.removeItem(shoppingStorageKey);
      } catch {
        // ignore
      }
      setSuccessMsg('Plano nutricional salvo no seu perfil!');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível salvar o plano nutricional agora.',
      );
    } finally {
      setSavingPendingPlan(false);
    }
  };

  const handleDeletePlan = async () => {
    setDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteNutritionPlan(uid);
      setSavedPlan(null);
      setShowForm(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao remover o cardápio salvo.');
    } finally {
      setDeleting(false);
    }
  };

  const isPreviewMode = aiStage === 'preview' && Boolean(pendingGeneratedPlan);
  const activeDisplayPlan = isPreviewMode ? pendingGeneratedPlan : savedPlan;

  const checkedCount = useMemo(() => {
    if (!activeDisplayPlan) return 0;
    return activeDisplayPlan.shoppingList.filter((item) => checkedShopping[item]).length;
  }, [activeDisplayPlan, checkedShopping]);

  if (loadingSaved) {
    return (
      <div className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-8 flex flex-col items-center justify-center gap-3 text-center">
        <Loader2 className="w-6 h-6 text-[#0D9488] animate-spin" />
        <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">
          Carregando seu plano nutricional...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {errorMsg && aiStage !== 'error' && (
        <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2.5">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {successMsg}
          </span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-[11px] font-semibold underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Animated AI Robot Stage for Nutrition */}
      {hasInitialAssessment &&
        (aiStage === 'loading' || aiStage === 'error' || aiStage === 'success') && (
          <AiRobotGenerationStage
            mode="nutrition"
            status={aiStage}
            errorMessage={errorMsg}
            evolutionSummaryLabel={evolutionSyncLabel}
            onRetry={executeGenerateNutrition}
            onBackToForm={() => {
              setAiStage('idle');
              setShowForm(true);
            }}
            onViewResult={() => setAiStage('preview')}
          />
        )}

      {/* Mandatory Initial Assessment Gate (Weight & Height ONLY) */}
      {!hasInitialAssessment && (
        <section className="max-w-xl bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-6 sm:p-7 space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#D94618]/12 dark:bg-[#D94618]/20 text-[#D94618] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#D94618]">
                Etapa obrigatória para liberar a Nutrição
              </p>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#111317] dark:text-zinc-100">
                Preencha sua avaliação inicial
              </h2>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Para calcular seu gasto energético e montar um cardápio coerente com o seu corpo, informe apenas seu peso e sua altura.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveInitialAssessment} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="nutrition-init-weight"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#111317] dark:text-zinc-200 mb-1.5"
                >
                  <Scale className="w-3.5 h-3.5 text-[#0D9488]" />
                  Peso atual (kg)
                </label>
                <input
                  id="nutrition-init-weight"
                  type="text"
                  inputMode="decimal"
                  required
                  value={initWeightInput}
                  onChange={(e) => setInitWeightInput(e.target.value)}
                  placeholder="Ex.: 74,5"
                  className="w-full min-h-[48px] px-4 rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0D11] text-base font-mono tabular-nums text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                />
              </div>

              <div>
                <label
                  htmlFor="nutrition-init-height"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#111317] dark:text-zinc-200 mb-1.5"
                >
                  <Ruler className="w-3.5 h-3.5 text-[#0D9488]" />
                  Altura (cm)
                </label>
                <input
                  id="nutrition-init-height"
                  type="text"
                  inputMode="decimal"
                  required
                  value={initHeightInput}
                  onChange={(e) => setInitHeightInput(e.target.value)}
                  placeholder="Ex.: 175"
                  className="w-full min-h-[48px] px-4 rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0D11] text-base font-mono tabular-nums text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingInitialEval}
              className="w-full min-h-[50px] px-5 rounded-2xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 transition-colors"
            >
              {savingInitialEval ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Salvando avaliação...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  Salvar avaliação e liberar Nutrição
                </>
              )}
            </button>
          </form>
        </section>
      )}

      {/* Intake Form Mode (unlocked + idle + either no saved plan yet, or user clicked to edit/regenerate) */}
      {hasInitialAssessment && aiStage === 'idle' && showForm && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 sm:p-6 space-y-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#0D9488]/12 dark:bg-[#0D9488]/20 text-[#0D9488] flex items-center justify-center shrink-0">
                  <Utensils className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#111317] dark:text-zinc-100">
                    Montar cardápio inteligente com IA
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                    Baseado no Guia Alimentar do Ministério da Saúde e em diretrizes esportivas (SBMEE, ISSN e ACSM), adaptado à sua rotina e bolso.
                  </p>
                </div>
              </div>
              {savedPlan && (
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#1B1F29] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 shrink-0 cursor-pointer"
                >
                  Ver cardápio salvo
                </button>
              )}
            </div>

            <form onSubmit={handleRequestGenerateNutrition} className="space-y-6">
              {/* 1. Objetivo */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#111317] dark:text-zinc-200">
                  1. Qual é o seu objetivo nutricional atual?
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {NUTRITION_GOAL_OPTIONS.map((opt) => {
                    const active = goal === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setGoal(opt.key)}
                        className={`min-h-[54px] px-3.5 py-2.5 rounded-2xl text-left border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#111317] dark:bg-zinc-100 border-[#111317] dark:border-zinc-100 text-white dark:text-[#111317]'
                            : 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <p className="text-xs font-semibold">{opt.label}</p>
                        <p
                          className={`text-[11px] mt-0.5 ${
                            active
                              ? 'text-zinc-300 dark:text-zinc-600'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {opt.hint}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Quantas refeições por dia */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#111317] dark:text-zinc-200">
                  2. Quantas refeições você consegue fazer por dia?
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {[3, 4, 5, 6].map((count) => {
                    const active = mealsPerDay === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setMealsPerDay(count)}
                        className={`min-h-[52px] rounded-2xl font-mono text-sm font-semibold border transition-colors cursor-pointer flex flex-col items-center justify-center ${
                          active
                            ? 'bg-[#0D9488] border-[#0D9488] text-white'
                            : 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <span>{count}x</span>
                        <span
                          className={`text-[10px] font-sans font-normal ${
                            active ? 'text-white/85' : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          refeições
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Quanto pode investir */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#111317] dark:text-zinc-200">
                  3. Quanto pode investir na alimentação por mês?
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {BUDGET_OPTIONS.map((opt) => {
                    const active = budgetTier === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setBudgetTier(opt.key)}
                        className={`min-h-[68px] px-3.5 py-3 rounded-2xl text-left border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#111317] dark:bg-zinc-100 border-[#111317] dark:border-zinc-100 text-white dark:text-[#111317]'
                            : 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold">{opt.label}</span>
                          <span
                            className={`text-[11px] font-mono ${
                              active ? 'text-[#5EEAD4] dark:text-[#0D9488]' : 'text-[#0D9488]'
                            }`}
                          >
                            {opt.range}
                          </span>
                        </div>
                        <p
                          className={`text-[11px] mt-1 leading-snug ${
                            active
                              ? 'text-zinc-300 dark:text-zinc-600'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {opt.hint}
                        </p>
                      </button>
                    );
                  })}
                </div>
                <div className="pt-1">
                  <label
                    htmlFor="monthly-budget-brl"
                    className="block text-[11px] text-zinc-500 dark:text-zinc-400 mb-1.5"
                  >
                    Valor mensal aproximado em reais (opcional, ex.: 750)
                  </label>
                  <div className="relative max-w-xs">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-zinc-400">
                      R$
                    </span>
                    <input
                      id="monthly-budget-brl"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={monthlyBudgetInput}
                      onChange={(e) => setMonthlyBudgetInput(e.target.value.replace(/[^\d]/g, ''))}
                      placeholder="Ex.: 800"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm font-mono tabular-nums text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                    />
                  </div>
                </div>
              </div>

              {/* 4. Estilo alimentar */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#111317] dark:text-zinc-200">
                  4. Estilo ou preferência alimentar
                </p>
                <div className="flex flex-wrap gap-2">
                  {DIETARY_STYLE_OPTIONS.map((opt) => {
                    const active = dietaryStyle === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setDietaryStyle(opt.key)}
                        className={`min-h-[44px] px-3.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#111317] dark:bg-zinc-100 border-[#111317] dark:border-zinc-100 text-white dark:text-[#111317]'
                            : 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 5. Alergias ou intolerâncias */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#111317] dark:text-zinc-200">
                  5. Tem alergia ou intolerância a algum alimento?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setHasAllergies(false);
                      setAllergies([]);
                      setAllergyNotes('');
                    }}
                    className={`min-h-[46px] px-4 rounded-2xl text-xs font-semibold border transition-colors cursor-pointer ${
                      !hasAllergies
                        ? 'bg-[#111317] dark:bg-zinc-100 border-[#111317] dark:border-zinc-100 text-white dark:text-[#111317]'
                        : 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    Não possuo alergias
                  </button>
                  <button
                    type="button"
                    onClick={() => setHasAllergies(true)}
                    className={`min-h-[46px] px-4 rounded-2xl text-xs font-semibold border transition-colors cursor-pointer ${
                      hasAllergies
                        ? 'bg-[#D94618] border-[#D94618] text-white'
                        : 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    Sim, tenho restrições
                  </button>
                </div>

                {hasAllergies && (
                  <div className="pt-2 space-y-3 rounded-2xl bg-zinc-50 dark:bg-[#0B0D11]/70 border border-zinc-200/80 dark:border-zinc-800 p-4">
                    <p className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                      Selecione os alimentos que devem ser totalmente evitados:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {ALLERGY_OPTIONS.map((opt) => {
                        const selected = allergies.includes(opt.key);
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => toggleAllergy(opt.key)}
                            className={`min-h-[42px] px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[#D94618] border-[#D94618] text-white'
                                : 'bg-white dark:bg-[#14171E] border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    <div>
                      <label
                        htmlFor="allergy-notes"
                        className="block text-[11px] text-zinc-500 dark:text-zinc-400 mb-1"
                      >
                        Outra alergia ou alimento que não consome (opcional)
                      </label>
                      <input
                        id="allergy-notes"
                        type="text"
                        maxLength={240}
                        value={allergyNotes}
                        onChange={(e) => setAllergyNotes(e.target.value)}
                        placeholder="Ex.: alergia a kiwi, intolerância leve a café..."
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#14171E] text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 6. Comorbidades e condições de saúde */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#111317] dark:text-zinc-200 flex items-center gap-1.5">
                    <HeartPulse className="w-3.5 h-3.5 text-[#D94618]" />
                    6. Possui alguma comorbidade ou condição de saúde? (opcional)
                  </p>
                  {(comorbidities.length > 0 || comorbidityNotes.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setComorbidities([]);
                        setComorbidityNotes('');
                      }}
                      className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-[#D94618] cursor-pointer"
                    >
                      Limpar
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Marque caso tenha diabetes, hipertensão, alterações na tireoide ou outras condições para a IA adaptar o cardápio.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {COMORBIDITY_OPTIONS.map((opt) => {
                    const selected = comorbidities.includes(opt.key);
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => toggleComorbidity(opt.key)}
                        className={`min-h-[54px] px-3.5 py-2.5 rounded-2xl text-left border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#D94618] border-[#D94618] text-white'
                            : 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">{opt.label}</span>
                          {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </div>
                        <p
                          className={`text-[11px] mt-0.5 leading-snug ${
                            selected ? 'text-white/85' : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {opt.hint}
                        </p>
                      </button>
                    );
                  })}
                </div>
                <div className="pt-1">
                  <label
                    htmlFor="nutrition-comorbidity-notes"
                    className="block text-[11px] text-zinc-500 dark:text-zinc-400 mb-1"
                  >
                    Outra comorbidade ou observação médica (opcional)
                  </label>
                  <input
                    id="nutrition-comorbidity-notes"
                    type="text"
                    maxLength={240}
                    value={comorbidityNotes}
                    onChange={(e) => setComorbidityNotes(e.target.value)}
                    placeholder="Ex.: hipotireoidismo em uso de medicação em jejum, esteatose hepática..."
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                  />
                </div>
              </div>

              {/* 7. Pré-treino e suplementação */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#111317] dark:text-zinc-200">
                  7. Está disposto a usar pré-treino ou suplementação?
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {SUPPLEMENT_OPTIONS.map((opt) => {
                    const active = supplementPreference === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setSupplementPreference(opt.key)}
                        className={`min-h-[60px] px-3.5 py-2.5 rounded-2xl text-left border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0D9488] border-[#0D9488] text-white'
                            : 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <p className="text-xs font-semibold leading-snug">{opt.label}</p>
                        <p
                          className={`text-[11px] mt-1 ${
                            active ? 'text-white/85' : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {opt.hint}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 8. Horário do treino */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#111317] dark:text-zinc-200">
                  8. Em qual horário você costuma treinar?
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {TRAINING_TIME_OPTIONS.map((opt) => {
                    const active = trainingTime === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setTrainingTime(opt.key)}
                        className={`min-h-[50px] px-3 py-2 rounded-2xl text-center border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#111317] dark:bg-zinc-100 border-[#111317] dark:border-zinc-100 text-white dark:text-[#111317]'
                            : 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <p className="text-xs font-semibold">{opt.label}</p>
                        <p
                          className={`text-[10px] mt-0.5 ${
                            active
                              ? 'text-zinc-300 dark:text-zinc-600'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {opt.hint}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Contextual profile metrics + Evolution sync summary */}
              <div className="rounded-2xl bg-zinc-50 dark:bg-[#0B0D11]/70 border border-zinc-200/80 dark:border-zinc-800 px-4 py-3 text-xs text-zinc-600 dark:text-zinc-300 space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-semibold text-[#111317] dark:text-zinc-100">
                    Base da avaliação:
                  </span>
                  <span className="font-mono tabular-nums">{effectiveWeightKg} kg</span>
                  <span className="text-zinc-400">·</span>
                  <span className="font-mono tabular-nums">{effectiveHeightCm} cm</span>
                  <span className="text-zinc-400">·</span>
                  <span className="font-mono tabular-nums">{profile.age} anos</span>
                  <span className="text-zinc-400">·</span>
                  <span className="font-mono tabular-nums">
                    {profile.weeklyGoalDays}x treinos/sem
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                  <span>
                    <strong className="text-zinc-700 dark:text-zinc-200">{evolutionSyncLabel}</strong>{' '}
                    — medidas, ritmo e observações/comorbidades extras da Evolução serão considerados.
                  </span>
                </p>
              </div>

              <button
                type="submit"
                disabled={generating}
                className="w-full min-h-[50px] px-5 rounded-2xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 transition-colors"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Calculando cardápio e diretrizes...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    {savedPlan ? 'Gerar novo plano nutricional' : 'Gerar plano nutricional'}
                  </>
                )}
              </button>
            </form>
          </section>

          {/* Right Column: Methodology & Standards Info */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="bg-[#111317] dark:bg-[#14171E] dark:border dark:border-zinc-800 text-white rounded-3xl p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5 text-[#5EEAD4]" />
                <h3 className="font-display text-base font-semibold">
                  Base científica e prática
                </h3>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                O cardápio é estruturado para sustentar seu ritmo de treino sem receitas impossíveis, combinando referências confiáveis:
              </p>
              <ul className="space-y-3 text-xs text-zinc-200">
                <li className="border-t border-white/10 pt-3">
                  <p className="font-semibold text-white">Ministério da Saúde</p>
                  <p className="text-zinc-400 mt-0.5 leading-relaxed">
                    Guia Alimentar para a População Brasileira: foco em alimentos in natura, comida brasileira de verdade e menos ultraprocessados.
                  </p>
                </li>
                <li className="border-t border-white/10 pt-3">
                  <p className="font-semibold text-white">Educação Física &amp; Nutrição Esportiva</p>
                  <p className="text-zinc-400 mt-0.5 leading-relaxed">
                    Distribuição proteica, energia pré-treino, recuperação pós-treino e hidratação alinhadas às diretrizes da SBMEE, ISSN e ACSM.
                  </p>
                </li>
                <li className="border-t border-white/10 pt-3">
                  <p className="font-semibold text-white">Trocas e lista de compras</p>
                  <p className="text-zinc-400 mt-0.5 leading-relaxed">
                    Cada refeição traz opções equivalentes e uma lista semanal pronta para facilitar sua ida ao mercado.
                  </p>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      )}

      {/* Active Saved Plan OR Fresh AI Preview Display */}
      {hasInitialAssessment &&
        ((aiStage === 'idle' && !showForm && activeDisplayPlan) ||
          (isPreviewMode && activeDisplayPlan)) && (
        <div className="space-y-6">
          {isPreviewMode && (
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border-2 border-emerald-500/70 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-emerald-950 dark:text-emerald-100">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold text-sm">
                    Prévia do seu plano nutricional pronta!
                  </p>
                  <p className="text-emerald-900/85 dark:text-emerald-200/90">
                    Revise suas metas diárias, refeições e lista de compras abaixo e clique em <strong>Salvar este plano nutricional</strong> no final da página.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAiStage('idle');
                  setPendingGeneratedPlan(null);
                  setShowForm(true);
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#14171E] border border-emerald-300 dark:border-emerald-800 text-xs font-medium text-emerald-950 dark:text-emerald-100 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refazer questionário
              </button>
            </div>
          )}

          {/* Top Hero: Daily Targets & Actions */}
          <section className="bg-[#111317] dark:bg-[#14171E] dark:border dark:border-zinc-800 text-white rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#5EEAD4]">
                  {isPreviewMode ? 'Prévia Personal IA' : 'Cardápio Personal IA'} ·{' '}
                  {GOAL_LABEL_MAP[activeDisplayPlan.goal]} · {activeDisplayPlan.mealsPerDay}{' '}
                  refeições/dia
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-white">
                  {isPreviewMode ? 'Visualize seu plano nutricional' : 'Seu plano nutricional ativo'}
                </h2>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-2xl">
                  {activeDisplayPlan.summary}
                </p>
              </div>
              {!isPreviewMode && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowForm(true)}
                    className="min-h-[44px] px-4 rounded-xl bg-white/12 hover:bg-white/18 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Refazer / Ajustar
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    aria-label="Excluir cardápio salvo"
                    onClick={handleDeletePlan}
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-white/8 hover:bg-red-500/25 text-zinc-300 hover:text-red-200 flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* 4 Macro KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-white/8 border border-white/10 p-3.5">
                <p className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-[#D94618]" />
                  Meta calórica
                </p>
                <p className="font-mono text-xl sm:text-2xl font-bold text-white tabular-nums mt-1">
                  {activeDisplayPlan.dailyTargets.caloriesKcal}
                  <span className="text-xs font-normal text-zinc-400 ml-1">kcal</span>
                </p>
              </div>
              <div className="rounded-2xl bg-white/8 border border-white/10 p-3.5">
                <p className="text-[11px] text-zinc-400">Proteínas</p>
                <p className="font-mono text-xl sm:text-2xl font-bold text-[#5EEAD4] tabular-nums mt-1">
                  {activeDisplayPlan.dailyTargets.proteinG}
                  <span className="text-xs font-normal text-zinc-400 ml-1">g/dia</span>
                </p>
              </div>
              <div className="rounded-2xl bg-white/8 border border-white/10 p-3.5">
                <p className="text-[11px] text-zinc-400">Carboidratos</p>
                <p className="font-mono text-xl sm:text-2xl font-bold text-white tabular-nums mt-1">
                  {activeDisplayPlan.dailyTargets.carbsG}
                  <span className="text-xs font-normal text-zinc-400 ml-1">g/dia</span>
                </p>
              </div>
              <div className="rounded-2xl bg-white/8 border border-white/10 p-3.5">
                <p className="text-[11px] text-zinc-400">Gorduras boas</p>
                <p className="font-mono text-xl sm:text-2xl font-bold text-white tabular-nums mt-1">
                  {activeDisplayPlan.dailyTargets.fatG}
                  <span className="text-xs font-normal text-zinc-400 ml-1">g/dia</span>
                </p>
              </div>
            </div>

            {/* Inline hydration, budget & supplement preferences */}
            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-300">
              <span className="inline-flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-sky-400" />
                Água:{' '}
                <strong className="font-mono text-white tabular-nums">
                  {activeDisplayPlan.dailyTargets.waterLiters} L/dia
                </strong>
              </span>
              <span className="text-zinc-600">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-[#5EEAD4]" />
                {BUDGET_LABEL_MAP[activeDisplayPlan.budgetTier]}:{' '}
                <strong className="text-white">
                  {activeDisplayPlan.dailyTargets.estimatedMonthlyCostLabel}
                </strong>
              </span>
              <span className="text-zinc-600">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Pill className="w-3.5 h-3.5 text-amber-300" />
                {SUPPLEMENT_LABEL_MAP[activeDisplayPlan.supplementPreference]}
              </span>
              {activeDisplayPlan.allergies.length > 0 && (
                <>
                  <span className="text-zinc-600">·</span>
                  <span className="text-amber-300">
                    Sem: {activeDisplayPlan.allergies.join(', ')}
                  </span>
                </>
              )}
              {((activeDisplayPlan.comorbidities && activeDisplayPlan.comorbidities.length > 0) ||
                activeDisplayPlan.comorbidityNotes) && (
                <>
                  <span className="text-zinc-600">·</span>
                  <span className="inline-flex items-center gap-1.5 text-rose-300">
                    <HeartPulse className="w-3.5 h-3.5" />
                    Adaptado:{' '}
                    {[
                      ...(activeDisplayPlan.comorbidities || []).map(
                        (c) => COMORBIDITY_LABEL_MAP[c] || c,
                      ),
                      ...(activeDisplayPlan.comorbidityNotes ? ['Outras'] : []),
                    ].join(', ')}
                  </span>
                </>
              )}
            </div>
          </section>

          {/* Main Grid: Meals (Left 7 cols) + Supplements, Guidelines & Shopping (Right 5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Daily Meal Plan */}
            <section className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between px-1">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100">
                    Cardápio diário ({activeDisplayPlan.meals.length} refeições)
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Toque em cada refeição para ver porções, trocas equivalentes e dica de preparo.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {activeDisplayPlan.meals.map((meal, idx) => {
                  const isExpanded = expandedMealIdx === idx;
                  return (
                    <article
                      key={`${meal.name}-${idx}`}
                      className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedMealIdx(isExpanded ? null : idx)}
                        className="w-full p-4 sm:p-5 text-left flex items-start justify-between gap-3 cursor-pointer hover:bg-zinc-50/70 dark:hover:bg-white/3 transition-colors"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-[#0D9488]">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {meal.suggestedTime}
                            </span>
                            <span className="text-zinc-400">·</span>
                            <span className="font-sans font-medium text-zinc-500 dark:text-zinc-400">
                              {meal.purpose}
                            </span>
                          </div>
                          <h4 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100">
                            {meal.name}
                          </h4>
                          <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {meal.approxCalories} kcal · P {meal.proteinG}g · C {meal.carbsG}g · G{' '}
                            {meal.fatG}g
                          </p>
                        </div>
                        <span className="min-w-[36px] min-h-[36px] rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0">
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </span>
                      </button>

                      {isExpanded && (
                        <div className="px-4 sm:px-5 pb-5 pt-1 space-y-4 border-t border-zinc-100 dark:border-zinc-800/80">
                          <div className="space-y-2 pt-3">
                            <p className="text-xs font-semibold text-[#111317] dark:text-zinc-200">
                              Alimentos e porções
                            </p>
                            <ul className="space-y-1.5">
                              {meal.foods.map((food, fIdx) => (
                                <li
                                  key={fIdx}
                                  className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-200 flex items-start gap-2 leading-relaxed"
                                >
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488] mt-2 shrink-0" />
                                  <span>{food}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          {meal.swapOptions.length > 0 && (
                            <div className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29]/70 border border-zinc-200/70 dark:border-zinc-800 p-3.5 space-y-1.5">
                              <p className="text-[11px] font-semibold text-[#111317] dark:text-zinc-200">
                                Opções de troca equivalentes
                              </p>
                              <ul className="space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                                {meal.swapOptions.map((swap, sIdx) => (
                                  <li key={sIdx}>• {swap}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {meal.prepTip && (
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                              <strong className="text-zinc-700 dark:text-zinc-200">
                                Dica de preparo:
                              </strong>{' '}
                              {meal.prepTip}
                            </p>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Right Column: Comorbidities (when saved) + Supplements + Weekly Shopping List + Health Guidelines */}
            <div className="lg:col-span-5 space-y-5">
              {!isPreviewMode && (
                <section className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-2xl bg-[#D94618]/12 text-[#D94618] flex items-center justify-center shrink-0">
                        <HeartPulse className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100">
                          Comorbidades e saúde
                        </h3>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Diabetes, hipertensão, tireoide e outras condições
                        </p>
                      </div>
                    </div>
                    {(comorbidities.length > 0 || comorbidityNotes.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          setComorbidities([]);
                          setComorbidityNotes('');
                        }}
                        className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-[#D94618] cursor-pointer"
                      >
                        Limpar
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {COMORBIDITY_OPTIONS.map((opt) => {
                      const selected = comorbidities.includes(opt.key);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => toggleComorbidity(opt.key)}
                          className={`min-h-[40px] px-3 rounded-xl text-xs font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#D94618] border-[#D94618] text-white'
                              : 'bg-zinc-50 dark:bg-[#1B1F29] border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <input
                    type="text"
                    maxLength={240}
                    value={comorbidityNotes}
                    onChange={(e) => setComorbidityNotes(e.target.value)}
                    placeholder="Outra condição ou observação médica (opcional)..."
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0D11] text-xs sm:text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                  />

                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => setShowDisclaimerModal(true)}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-65 transition-colors"
                  >
                    {generating ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Atualizando plano...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" />
                        Atualizar plano com estas comorbidades
                      </>
                    )}
                  </button>
                </section>
              )}

              {/* Supplements Card */}
              <section className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 space-y-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-[#D94618]/10 text-[#D94618] flex items-center justify-center shrink-0">
                    <Pill className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100">
                      Pré-treino e suplementação
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {SUPPLEMENT_LABEL_MAP[activeDisplayPlan.supplementPreference]}
                    </p>
                  </div>
                </div>

                {activeDisplayPlan.supplements.length === 0 ? (
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed bg-zinc-50 dark:bg-[#1B1F29]/70 rounded-2xl p-3.5">
                    Conforme sua preferência, este plano foi montado 100% com alimentação natural e comida de verdade, sem necessidade de suplementos.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {activeDisplayPlan.supplements.map((sup, idx) => (
                      <div
                        key={`${sup.name}-${idx}`}
                        className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#1B1F29]/50 p-3.5 space-y-1"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-sm font-semibold text-[#111317] dark:text-zinc-100">
                            {sup.name}
                          </p>
                          <span className="text-[11px] font-mono text-[#D94618] shrink-0">
                            {sup.dosage}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Horário: {sup.timing}
                        </p>
                        <p className="text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed pt-0.5">
                          {sup.purpose}
                        </p>
                        <p className="text-[11px] text-[#0D9488]">{sup.evidenceNote}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Shopping List Checklist */}
              {activeDisplayPlan.shoppingList.length > 0 && (
                <section className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-2xl bg-[#0D9488]/12 text-[#0D9488] flex items-center justify-center shrink-0">
                        <ShoppingBasket className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100">
                          Lista de compras semanal
                        </h3>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Toque para marcar o que já garantiu
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {checkedCount}/{activeDisplayPlan.shoppingList.length}
                    </span>
                  </div>

                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 max-h-[300px] overflow-y-auto pr-1">
                    {activeDisplayPlan.shoppingList.map((item, idx) => {
                      const done = Boolean(checkedShopping[item]);
                      return (
                        <button
                          key={`${item}-${idx}`}
                          type="button"
                          onClick={() => toggleShoppingItem(item)}
                          className="w-full min-h-[44px] py-2 text-left flex items-center gap-3 cursor-pointer"
                        >
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              done
                                ? 'bg-[#0D9488] border-[#0D9488] text-white'
                                : 'border-zinc-300 dark:border-zinc-600 bg-white dark:bg-[#0B0D11]'
                            }`}
                          >
                            {done && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <span
                            className={`text-xs sm:text-sm leading-snug ${
                              done
                                ? 'line-through text-zinc-400 dark:text-zinc-500'
                                : 'text-zinc-700 dark:text-zinc-200'
                            }`}
                          >
                            {item}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Ministério da Saúde & Sports Nutrition Guidelines */}
              <section className="bg-white dark:bg-[#14171E] rounded-3xl border border-zinc-200/90 dark:border-zinc-800 p-5 space-y-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-[#111317] dark:text-zinc-100 flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#111317] dark:text-zinc-100">
                      Diretrizes e boas práticas
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Ministério da Saúde &amp; referências de educação física
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {activeDisplayPlan.healthGuidelines.map((guide, idx) => (
                    <div
                      key={`${guide.title}-${idx}`}
                      className="rounded-2xl bg-zinc-50 dark:bg-[#1B1F29]/60 border border-zinc-200/70 dark:border-zinc-800 p-3.5 space-y-1"
                    >
                      <p className="text-xs font-semibold text-[#111317] dark:text-zinc-100">
                        {guide.title}
                      </p>
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                        {guide.guidance}
                      </p>
                      <p className="text-[11px] font-medium text-[#0D9488] pt-0.5">
                        Fonte: {guide.reference}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>

          {/* Responsible Disclaimer */}
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed px-1">
            {activeDisplayPlan.disclaimer}
          </p>

          {/* Bottom Save Action Bar when previewing a newly generated Nutrition Plan */}
          {isPreviewMode && (
            <section className="bg-white dark:bg-[#14171E] rounded-3xl border-2 border-emerald-500/70 p-5 sm:p-6 space-y-3">
              <div className="space-y-1">
                <h3 className="font-display text-base sm:text-lg font-semibold text-[#111317] dark:text-zinc-100">
                  Gostou do seu plano nutricional?
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Salve agora para deixar este cardápio e sua lista de compras ativos no seu perfil.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  disabled={savingPendingPlan}
                  onClick={handleSavePendingNutritionPlan}
                  className="flex-1 min-h-[50px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                >
                  {savingPendingPlan ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Salvando plano nutricional...
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      Salvar este plano nutricional
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={savingPendingPlan}
                  onClick={() => {
                    setPendingGeneratedPlan(null);
                    setAiStage('idle');
                    setShowForm(!savedPlan);
                  }}
                  className="min-h-[50px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[#111317] dark:text-zinc-100 text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-60 transition-colors"
                >
                  {savedPlan ? 'Descartar e manter o anterior' : 'Refazer formulário'}
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Full-Screen Nutritionist Orientation Disclaimer Overlay */}
      {showDisclaimerModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="nutrition-disclaimer-title"
          className="fixed inset-0 z-[100] bg-[#0B0D11]/95 backdrop-blur-md flex items-center justify-center p-5 sm:p-8"
        >
          <div className="w-full max-w-md bg-[#14171E] border border-zinc-800 rounded-3xl p-6 sm:p-8 text-center space-y-6 shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-8 h-8" />
            </div>

            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                Aviso importante
              </p>
              <h2
                id="nutrition-disclaimer-title"
                className="font-display text-xl sm:text-2xl font-semibold text-white leading-snug"
              >
                Este plano não substitui a orientação de um profissional nutricionista, tenha este plano como base.
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                O cardápio gerado pela IA tem caráter educativo e orientativo, inspirado no Guia Alimentar do Ministério da Saúde e em referências esportivas. Para acompanhamento clínico e individualizado, consulte um nutricionista (CRN).
              </p>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={executeGenerateNutrition}
                className="w-full min-h-[52px] px-5 rounded-2xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-base font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Check className="w-5 h-5" />
                Aceito
              </button>
              <button
                type="button"
                onClick={() => setShowDisclaimerModal(false)}
                className="w-full min-h-[44px] px-4 rounded-2xl bg-white/8 hover:bg-white/12 text-zinc-300 text-xs font-medium cursor-pointer transition-colors"
              >
                Voltar e revisar formulário
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
