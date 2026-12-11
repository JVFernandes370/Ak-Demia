import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Loader2,
  Moon,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  NotificationCategory,
  NotificationPersonality,
  NotificationSettings,
  NotificationStyle,
  NotificationTemplateRecord,
} from '../types/gym';
import {
  DEFAULT_CLIENT_NOTIFICATION_SETTINGS,
  deleteNotificationTemplate,
  fetchNotificationConfig,
  getPushPermissionState,
  PERSONALITY_META,
  requestPushPermission,
  saveNotificationSettings,
  saveNotificationTemplate,
  sendTestPreviewNotification,
  type PushPermissionState,
} from '../lib/notificationService';

interface NotificationSettingsSectionProps {
  uid: string;
  liveSettings: NotificationSettings | null;
  onOpenCenter: () => void;
}

const WEEKDAYS = [
  { id: 0, label: 'Dom' },
  { id: 1, label: 'Seg' },
  { id: 2, label: 'Ter' },
  { id: 3, label: 'Qua' },
  { id: 4, label: 'Qui' },
  { id: 5, label: 'Sex' },
  { id: 6, label: 'Sáb' },
];

const CATEGORY_OPTIONS: { id: NotificationCategory; label: string; defaultEventKey: string }[] = [
  { id: 'workout_reminder', label: 'Lembrete de treino', defaultEventKey: 'workout_reminder' },
  { id: 'workout_unfinished', label: 'Treino inacabado', defaultEventKey: 'workout_unfinished' },
  { id: 'inactivity', label: 'Ausência de treinos', defaultEventKey: 'inactivity_mid' },
  { id: 'friend_activity', label: 'Atividades dos amigos', defaultEventKey: 'friend_workout' },
  { id: 'foguinho_achievement', label: 'Foguinho e conquistas', defaultEventKey: 'foguinho_earned' },
  { id: 'rodizio', label: 'Rodízio', defaultEventKey: 'rodizio_invite' },
  { id: 'referral', label: 'Indique e Ganhe', defaultEventKey: 'referral_reward' },
  { id: 'missions', label: 'Missões e desafios', defaultEventKey: 'mission_available' },
  { id: 'news', label: 'Novidades', defaultEventKey: 'app_news' },
];

const STYLE_LABELS: Record<NotificationStyle, string> = {
  ironico: 'Irônico',
  motivacional: 'Motivacional',
  divertido: 'Divertido',
};

const VARIABLE_CHIPS = [
  '{nome}',
  '{amigo}',
  '{pontos}',
  '{sequencia}',
  '{treino}',
  '{conquista}',
  '{nivel}',
];

export const NotificationSettingsSection: React.FC<NotificationSettingsSectionProps> = ({
  uid,
  liveSettings,
  onOpenCenter,
}) => {
  const [settings, setSettings] = useState<NotificationSettings>({
    ownerId: uid,
    ...DEFAULT_CLIENT_NOTIFICATION_SETTINGS,
  });
  const [templates, setTemplates] = useState<NotificationTemplateRecord[]>([]);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [pushState, setPushState] = useState<PushPermissionState>(() => getPushPermissionState());
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Dynamic Message Manager state
  const [managerOpen, setManagerOpen] = useState(false);
  const [filterCat, setFilterCat] = useState<string>('all');
  const [editingTemplate, setEditingTemplate] = useState<{
    templateId?: string;
    category: NotificationCategory;
    eventKey: string;
    style: NotificationStyle;
    title: string;
    body: string;
    active: boolean;
    campaignTag: string;
  } | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);

  useEffect(() => {
    if (liveSettings) {
      setSettings(liveSettings);
    }
  }, [liveSettings]);

  useEffect(() => {
    let active = true;
    setLoadingConfig(true);
    fetchNotificationConfig()
      .then((res) => {
        if (!active) return;
        setSettings(res.settings);
        setTemplates(res.templates);
      })
      .catch(() => {
        // Keep defaults / live listener values
      })
      .finally(() => {
        if (active) setLoadingConfig(false);
      });
    return () => {
      active = false;
    };
  }, [uid]);

  const showFeedback = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const updateSettings = async (patch: Partial<NotificationSettings>, successMsg?: string) => {
    const previous = settings;
    const optimistic = { ...settings, ...patch };
    setSettings(optimistic);
    setSavingSettings(true);
    try {
      const saved = await saveNotificationSettings(patch);
      setSettings(saved);
      if (successMsg) showFeedback('ok', successMsg);
    } catch (err) {
      setSettings(previous);
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Não foi possível salvar a preferência.',
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleToggleRestDay = (dayId: number) => {
    const exists = settings.restDays.includes(dayId);
    const next = exists
      ? settings.restDays.filter((d) => d !== dayId)
      : [...settings.restDays, dayId].sort((a, b) => a - b);
    void updateSettings({ restDays: next });
  };

  const handleEnableBrowserPush = async () => {
    const res = await requestPushPermission();
    setPushState(res);
    if (res === 'granted') {
      await updateSettings({ pushEnabled: true }, 'Push ativado no navegador!');
    } else if (res === 'denied') {
      showFeedback('err', 'Permissão bloqueada no navegador. Libere nas configurações do site.');
    }
  };

  const handleSendTest = async () => {
    setSendingTest(true);
    try {
      const notif = await sendTestPreviewNotification('workout_reminder');
      showFeedback('ok', `Teste enviado: “${notif.body}”`);
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Erro ao disparar notificação de teste.',
      );
    } finally {
      setSendingTest(false);
    }
  };

  const handleToggleTemplateActive = async (tpl: NotificationTemplateRecord) => {
    const nextActive = !tpl.active;
    setTemplates((prev) =>
      prev.map((item) =>
        item.templateId === tpl.templateId ? { ...item, active: nextActive } : item,
      ),
    );
    try {
      const saved = await saveNotificationTemplate({
        templateId: tpl.templateId,
        category: tpl.category,
        eventKey: tpl.eventKey,
        style: tpl.style,
        title: tpl.title,
        body: tpl.body,
        active: nextActive,
        campaignTag: tpl.campaignTag,
      });
      setTemplates((prev) =>
        prev.map((item) => (item.templateId === saved.templateId ? saved : item)),
      );
    } catch (err) {
      setTemplates((prev) =>
        prev.map((item) => (item.templateId === tpl.templateId ? tpl : item)),
      );
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Não foi possível atualizar a mensagem.',
      );
    }
  };

  const handleSaveTemplateForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTemplate) return;
    setSavingTemplate(true);
    try {
      const saved = await saveNotificationTemplate({
        templateId: editingTemplate.templateId,
        category: editingTemplate.category,
        eventKey: editingTemplate.eventKey,
        style: editingTemplate.style,
        title: editingTemplate.title,
        body: editingTemplate.body,
        active: editingTemplate.active,
        campaignTag: editingTemplate.campaignTag.trim() || undefined,
      });
      setTemplates((prev) => {
        const idx = prev.findIndex((t) => t.templateId === saved.templateId);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = saved;
          return copy;
        }
        return [saved, ...prev];
      });
      setEditingTemplate(null);
      showFeedback('ok', 'Mensagem salva no banco dinâmico!');
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Erro ao salvar mensagem.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleDeleteTemplate = async (templateId: string) => {
    try {
      await deleteNotificationTemplate(templateId);
      const refreshed = await fetchNotificationConfig();
      setTemplates(refreshed.templates);
      showFeedback('ok', 'Mensagem removida / restaurada com sucesso.');
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Não foi possível excluir a mensagem.',
      );
    }
  };

  const visibleTemplates = useMemo(() => {
    if (filterCat === 'all') return templates;
    return templates.filter((t) => t.category === filterCat);
  }, [templates, filterCat]);

  return (
    <section
      id="notificacoes-section"
      className="bg-white dark:bg-[#14171E] border border-zinc-200/90 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#D94618]/15 border border-[#D94618]/25 flex items-center justify-center text-[#D94618] shrink-0">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#111317] dark:text-zinc-100">
                Notificações Personalizadas
              </h2>
              {savingSettings && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D94618]" />}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 max-w-xl">
              Escolha a personalidade do ForjaFit, seus horários e quais alertas quer receber —
              sempre respeitando seus dias de descanso e horário silencioso.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCenter}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-white/5 hover:bg-zinc-200 dark:hover:bg-white/10 border border-zinc-200/80 dark:border-zinc-700 text-xs font-semibold text-[#111317] dark:text-zinc-100 transition-colors cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5 text-[#D94618]" />
            Central
          </button>
          <button
            type="button"
            onClick={() => void handleSendTest()}
            disabled={sendingTest}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] disabled:opacity-60 text-xs font-bold text-white transition-colors cursor-pointer"
          >
            {sendingTest ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            Testar frase
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#0D9488]/10 border-[#0D9488]/30 text-teal-800 dark:text-teal-200'
              : 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300'
          }`}
        >
          {feedback.type === 'ok' ? (
            <Check className="w-4 h-4 shrink-0 text-[#0D9488]" />
          ) : (
            <X className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. Personalidade das notificações */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Personalidade das notificações
          </p>
          <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
            Adapta o tom ao seu momento
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(['ironico', 'equilibrado', 'motivacional'] as NotificationPersonality[]).map((key) => {
            const meta = PERSONALITY_META[key];
            const selected = settings.personality === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() =>
                  void updateSettings({ personality: key }, `Estilo ${meta.label} ativado!`)
                }
                className={`text-left p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                  selected
                    ? 'bg-[#D94618]/8 dark:bg-[#D94618]/12 border-[#D94618] shadow-xs'
                    : 'bg-zinc-50/70 dark:bg-[#111317] border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-[#111317] dark:text-zinc-100">
                      {meta.label}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        selected
                          ? 'bg-[#D94618] text-white'
                          : 'bg-zinc-200/70 dark:bg-white/5 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {meta.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-1.5 leading-relaxed">
                    {meta.description}
                  </p>
                </div>
                <p className="text-[11px] italic text-zinc-700 dark:text-zinc-200 bg-white dark:bg-black/25 rounded-xl px-2.5 py-2 border border-zinc-200/70 dark:border-white/5">
                  {meta.sample}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Preferências por categoria */}
      <div className="space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          O que você quer receber
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {(
            [
              {
                key: 'workoutRemindersEnabled',
                label: 'Lembretes de treino',
                desc: 'Horário habitual, treino inacabado e retomada após ausência.',
              },
              {
                key: 'friendActivitiesEnabled',
                label: 'Atividades dos amigos',
                desc: 'Quando amigos concluem treinos (agrupados no mesmo dia).',
              },
              {
                key: 'rodizioEnabled',
                label: 'Rodízio',
                desc: 'Convites, confirmações, check-in liberado e pontos em grupo.',
              },
              {
                key: 'foguinhoAchievementsEnabled',
                label: 'Foguinho e conquistas',
                desc: 'Pontos de foguinho, níveis, medalhas, recordes e indicações.',
              },
              {
                key: 'missionsChallengesEnabled',
                label: 'Missões e desafios',
                desc: 'Desafios semanais e metas extras da temporada.',
              },
              {
                key: 'appNewsEnabled',
                label: 'Novidades do ForjaFit',
                desc: 'Lançamentos de recursos e campanhas especiais.',
              },
            ] as { key: keyof NotificationSettings; label: string; desc: string }[]
          ).map((item) => {
            const checked = Boolean(settings[item.key]);
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-zinc-50/70 dark:bg-[#111317] border border-zinc-200/80 dark:border-zinc-800"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#111317] dark:text-zinc-100">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                    {item.desc}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  onClick={() => void updateSettings({ [item.key]: !checked })}
                  className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                    checked ? 'bg-[#D94618]' : 'bg-zinc-300 dark:bg-white/15'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      checked ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Push, Horário Silencioso & Rotina */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Push & Quiet Hours */}
        <div className="p-4 rounded-2xl bg-zinc-50/70 dark:bg-[#111317] border border-zinc-200/80 dark:border-zinc-800 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#111317] dark:text-zinc-100 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-[#D94618]" />
                Push notifications
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Alertas no navegador com clique direto para a tela certa.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.pushEnabled}
              onClick={() => void updateSettings({ pushEnabled: !settings.pushEnabled })}
              className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                settings.pushEnabled ? 'bg-[#D94618]' : 'bg-zinc-300 dark:bg-white/15'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  settings.pushEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {settings.pushEnabled && pushState !== 'granted' && pushState !== 'unsupported' && (
            <button
              type="button"
              onClick={() => void handleEnableBrowserPush()}
              className="w-full py-2 px-3 rounded-xl bg-[#D94618]/12 hover:bg-[#D94618]/20 border border-[#D94618]/30 text-xs font-bold text-[#D94618] transition-colors cursor-pointer"
            >
              Permitir notificações neste navegador
            </button>
          )}
          {settings.pushEnabled && pushState === 'granted' && (
            <p className="text-[11px] text-[#0D9488] font-semibold">
              Push autorizado neste dispositivo.
            </p>
          )}

          <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#111317] dark:text-zinc-100 flex items-center gap-1.5">
                  <Moon className="w-3.5 h-3.5 text-[#F59E0B]" />
                  Horário silencioso
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Pausa avisos não urgentes enquanto você descansa.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.quietHoursEnabled}
                onClick={() =>
                  void updateSettings({ quietHoursEnabled: !settings.quietHoursEnabled })
                }
                className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                  settings.quietHoursEnabled ? 'bg-[#0D9488]' : 'bg-zinc-300 dark:bg-white/15'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    settings.quietHoursEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {settings.quietHoursEnabled && (
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                    Início
                  </span>
                  <input
                    type="time"
                    value={settings.quietHoursStart}
                    onChange={(e) => {
                      if (/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(e.target.value)) {
                        void updateSettings({ quietHoursStart: e.target.value });
                      }
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-[#111317] dark:text-zinc-100"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                    Fim
                  </span>
                  <input
                    type="time"
                    value={settings.quietHoursEnd}
                    onChange={(e) => {
                      if (/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(e.target.value)) {
                        void updateSettings({ quietHoursEnd: e.target.value });
                      }
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-[#111317] dark:text-zinc-100"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Workout Schedule & Rest Days */}
        <div className="p-4 rounded-2xl bg-zinc-50/70 dark:bg-[#111317] border border-zinc-200/80 dark:border-zinc-800 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-bold text-[#111317] dark:text-zinc-100 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#D94618]" />
                Horário de treino
              </span>
              <input
                type="time"
                value={settings.preferredWorkoutTime}
                onChange={(e) => {
                  if (/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(e.target.value)) {
                    void updateSettings({ preferredWorkoutTime: e.target.value });
                  }
                }}
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-[#111317] dark:text-zinc-100"
              />
            </label>

            <label className="block">
              <span className="text-xs font-bold text-[#111317] dark:text-zinc-100 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[#F59E0B]" />
                Treino inacabado
              </span>
              <select
                value={settings.unfinishedIntervalMinutes}
                onChange={(e) =>
                  void updateSettings({ unfinishedIntervalMinutes: Number(e.target.value) })
                }
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-[#111317] dark:text-zinc-100"
              >
                <option value={30}>Após 30 min</option>
                <option value={60}>Após 60 min</option>
                <option value={90}>Após 90 min</option>
                <option value={120}>Após 2 horas</option>
              </select>
            </label>
          </div>

          <div className="space-y-2 pt-2 border-t border-zinc-200/80 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#111317] dark:text-zinc-100">
                Dias de descanso
              </span>
              <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                Sem cobrança nesses dias
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((day) => {
                const active = settings.restDays.includes(day.id);
                return (
                  <button
                    key={day.id}
                    type="button"
                    onClick={() => handleToggleRestDay(day.id)}
                    className={`py-2 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0D9488]/15 border-[#0D9488] text-teal-800 dark:text-[#5EEAD4]'
                        : 'bg-white dark:bg-[#14171E] border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100'
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Dynamic Message Bank Manager (Expandable) */}
      <div className="border-t border-zinc-200/80 dark:border-zinc-800 pt-4">
        <button
          type="button"
          onClick={() => setManagerOpen((v) => !v)}
          className="w-full flex items-center justify-between gap-3 py-1 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#F59E0B]" />
            <div>
              <p className="text-sm font-bold text-[#111317] dark:text-zinc-100">
                Banco Dinâmico de Mensagens e Campanhas
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {templates.length} frases disponíveis • Ative, desative, edite ou crie campanhas
                especiais sem redeploy.
              </p>
            </div>
          </div>
          {managerOpen ? (
            <ChevronUp className="w-4 h-4 text-zinc-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-400" />
          )}
        </button>

        {managerOpen && (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setFilterCat('all')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    filterCat === 'all'
                      ? 'bg-[#D94618] text-white'
                      : 'bg-zinc-100 dark:bg-white/5 text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100'
                  }`}
                >
                  Todas ({templates.length})
                </button>
                {CATEGORY_OPTIONS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFilterCat(cat.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      filterCat === cat.id
                        ? 'bg-[#D94618] text-white'
                        : 'bg-zinc-100 dark:bg-white/5 text-zinc-600 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-zinc-100'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  setEditingTemplate({
                    category: 'workout_reminder',
                    eventKey: 'workout_reminder',
                    style: 'divertido',
                    title: '',
                    body: '',
                    active: true,
                    campaignTag: '',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-xs font-bold text-white transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Nova mensagem
              </button>
            </div>

            {editingTemplate && (
              <form
                onSubmit={(e) => void handleSaveTemplateForm(e)}
                className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#111317] border border-[#D94618]/40 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#111317] dark:text-zinc-100">
                    {editingTemplate.templateId
                      ? 'Editar mensagem'
                      : 'Criar nova mensagem / campanha'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditingTemplate(null)}
                    className="p-1 text-zinc-400 hover:text-[#111317] dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="block">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Categoria</span>
                    <select
                      value={editingTemplate.category}
                      onChange={(e) => {
                        const cat = e.target.value as NotificationCategory;
                        const found = CATEGORY_OPTIONS.find((c) => c.id === cat);
                        setEditingTemplate({
                          ...editingTemplate,
                          category: cat,
                          eventKey: found?.defaultEventKey || 'workout_reminder',
                        });
                      }}
                      className="mt-1 w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 text-xs text-[#111317] dark:text-zinc-100"
                    >
                      {CATEGORY_OPTIONS.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Estilo</span>
                    <select
                      value={editingTemplate.style}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          style: e.target.value as NotificationStyle,
                        })
                      }
                      className="mt-1 w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 text-xs text-[#111317] dark:text-zinc-100"
                    >
                      <option value="ironico">Irônico</option>
                      <option value="motivacional">Motivacional</option>
                      <option value="divertido">Divertido</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Campanha (opcional)
                    </span>
                    <input
                      type="text"
                      value={editingTemplate.campaignTag}
                      onChange={(e) =>
                        setEditingTemplate({ ...editingTemplate, campaignTag: e.target.value })
                      }
                      placeholder="Ex: Verão, Ano Novo"
                      maxLength={40}
                      className="mt-1 w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 text-xs text-[#111317] dark:text-zinc-100"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Título</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={editingTemplate.title}
                    onChange={(e) =>
                      setEditingTemplate({ ...editingTemplate, title: e.target.value })
                    }
                    placeholder="Ex: Hora do ferro, {nome}!"
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 text-xs text-[#111317] dark:text-zinc-100"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Mensagem</span>
                  <textarea
                    required
                    minLength={2}
                    maxLength={300}
                    rows={2}
                    value={editingTemplate.body}
                    onChange={(e) =>
                      setEditingTemplate({ ...editingTemplate, body: e.target.value })
                    }
                    placeholder="Ex: Seu treino {treino} está esperando. Bora buscar +{pontos} foguinhos!"
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white dark:bg-[#14171E] border border-zinc-200 dark:border-zinc-700 text-xs text-[#111317] dark:text-zinc-100 resize-none"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-zinc-500 font-semibold">Variáveis:</span>
                  {VARIABLE_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() =>
                        setEditingTemplate({
                          ...editingTemplate,
                          body: `${editingTemplate.body}${editingTemplate.body.endsWith(' ') || !editingTemplate.body ? '' : ' '}${chip}`,
                        })
                      }
                      className="px-2 py-0.5 rounded-md bg-amber-500/10 hover:bg-amber-500/20 text-[10px] font-mono text-amber-700 dark:text-[#F59E0B] cursor-pointer"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingTemplate(null)}
                    className="px-3 py-1.5 rounded-xl bg-zinc-200/70 dark:bg-white/5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingTemplate}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#D94618] hover:bg-[#BF3B12] disabled:opacity-60 text-xs font-bold text-white cursor-pointer"
                  >
                    {savingTemplate && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Salvar mensagem
                  </button>
                </div>
              </form>
            )}

            {loadingConfig ? (
              <div className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                Carregando banco de mensagens...
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
                {visibleTemplates.map((tpl) => (
                  <div
                    key={tpl.templateId}
                    className={`p-3 rounded-2xl border flex flex-col justify-between gap-2 ${
                      tpl.active
                        ? 'bg-zinc-50/70 dark:bg-[#111317] border-zinc-200/80 dark:border-zinc-800'
                        : 'bg-zinc-100/50 dark:bg-[#111317]/40 border-zinc-200/50 dark:border-zinc-800/50 opacity-60'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-[#F59E0B]">
                          {STYLE_LABELS[tpl.style]}
                        </span>
                        <div className="flex items-center gap-1">
                          {tpl.campaignTag && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#0D9488]/15 text-teal-700 dark:text-[#5EEAD4] font-semibold">
                              {tpl.campaignTag}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setEditingTemplate({
                                templateId: tpl.templateId,
                                category: tpl.category,
                                eventKey: tpl.eventKey,
                                style: tpl.style,
                                title: tpl.title,
                                body: tpl.body,
                                active: tpl.active,
                                campaignTag: tpl.campaignTag || '',
                              })
                            }
                            title="Editar mensagem"
                            className="p-1 rounded-lg hover:bg-zinc-200/70 dark:hover:bg-white/10 text-zinc-500 dark:text-zinc-400 hover:text-[#111317] dark:hover:text-white cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {tpl.isCustom && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteTemplate(tpl.templateId)}
                              title="Excluir mensagem customizada"
                              className="p-1 rounded-lg hover:bg-red-500/15 text-zinc-500 dark:text-zinc-400 hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs font-bold text-[#111317] dark:text-zinc-100 mt-1.5">
                        {tpl.title}
                      </p>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5 leading-snug">
                        {tpl.body}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-zinc-200/70 dark:border-zinc-800/70">
                      <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono">
                        {tpl.eventKey}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleToggleTemplateActive(tpl)}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md cursor-pointer ${
                          tpl.active
                            ? 'bg-[#0D9488]/15 text-teal-700 dark:text-[#5EEAD4]'
                            : 'bg-zinc-200/80 dark:bg-white/5 text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {tpl.active ? 'Ativa' : 'Inativa'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
