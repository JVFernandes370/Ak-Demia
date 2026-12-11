import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from './firebase';
import type {
  NotificationCategory,
  NotificationPersonality,
  NotificationSettings,
  NotificationStyle,
  NotificationTemplateRecord,
  RotisserieNotification,
} from '../types/gym';

const PUSH_DELIVERED_STORAGE_KEY = 'forjafit_pushed_notif_ids_v1';

export const DEFAULT_CLIENT_NOTIFICATION_SETTINGS: Omit<NotificationSettings, 'ownerId'> = {
  personality: 'equilibrado',
  workoutRemindersEnabled: true,
  friendActivitiesEnabled: true,
  rodizioEnabled: true,
  foguinhoAchievementsEnabled: true,
  missionsChallengesEnabled: false,
  appNewsEnabled: false,
  pushEnabled: true,
  quietHoursEnabled: true,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
  preferredWorkoutTime: '18:00',
  restDays: [0],
  unfinishedIntervalMinutes: 60,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo',
  recentTemplateIds: [],
  recentDedupeKeys: [],
  dailyBehavioralDateKey: '',
  dailyBehavioralCount: 0,
  lastReturnDateKey: '',
};

async function callNotificationApi<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Faça login para acessar suas notificações.');
  }
  const idToken = await user.getIdToken();
  const resp = await fetch(`/api/notifications/${encodeURIComponent(action)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ ...payload, action }),
  });
  const data = (await resp.json().catch(() => ({}))) as T & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'Não foi possível atualizar suas notificações.');
  }
  return data;
}

export async function fetchNotificationConfig(): Promise<{
  settings: NotificationSettings;
  templates: NotificationTemplateRecord[];
}> {
  const res = await callNotificationApi<{
    settings: NotificationSettings;
    templates: NotificationTemplateRecord[];
  }>('get-config');
  return {
    settings: res.settings,
    templates: (res.templates || []).map((t) => ({
      ...t,
      id: t.templateId,
    })),
  };
}

export async function saveNotificationSettings(
  partial: Partial<NotificationSettings>,
): Promise<NotificationSettings> {
  const res = await callNotificationApi<{ settings: NotificationSettings }>(
    'save-settings',
    partial as Record<string, unknown>,
  );
  return res.settings;
}

export async function saveNotificationTemplate(template: {
  templateId?: string;
  category: NotificationCategory;
  eventKey: string;
  style: NotificationStyle;
  title: string;
  body: string;
  active: boolean;
  campaignTag?: string;
}): Promise<NotificationTemplateRecord> {
  const res = await callNotificationApi<{ template: NotificationTemplateRecord }>(
    'save-template',
    template as Record<string, unknown>,
  );
  return { ...res.template, id: res.template.templateId };
}

export async function deleteNotificationTemplate(templateId: string): Promise<void> {
  await callNotificationApi('delete-template', { templateId });
}

export interface EvaluateNotificationPayload {
  trainedToday: boolean;
  daysSinceLastWorkout: number | null;
  totalWorkouts: number;
  foguinhoPoints: number;
  streakDays: number;
  activeSession: {
    status: 'active' | 'paused';
    workoutTitle: string;
    startedAtMs: number;
  } | null;
  upcomingRodizios: {
    id: string;
    title: string;
    scheduledAtMs: number;
    status: string;
    checkedIn: boolean;
  }[];
  timezone: string;
}

export async function evaluateBehavioralNotifications(
  payload: EvaluateNotificationPayload,
): Promise<{ createdCount: number }> {
  return callNotificationApi<{ createdCount: number }>(
    'evaluate',
    payload as unknown as Record<string, unknown>,
  );
}

export async function triggerWorkoutCompletedNotifications(payload: {
  workoutTitle: string;
  countsForFoguinho: boolean;
  foguinhoPoints: number;
  streakDays: number;
  leveledUp: boolean;
  levelName: string;
  newAchievementTitle: string;
  isPersonalRecord: boolean;
  returnedAfterAbsence: boolean;
  friendIds: string[];
}): Promise<void> {
  await callNotificationApi('trigger', {
    triggerType: 'workout_completed',
    ...payload,
  });
}

export async function sendTestPreviewNotification(eventKey = 'workout_reminder'): Promise<{
  id: string;
  title: string;
  body: string;
  tone: NotificationStyle;
}> {
  const res = await callNotificationApi<{
    notification: { id: string; title: string; body: string; tone: NotificationStyle };
  }>('trigger', {
    triggerType: 'test_preview',
    eventKey,
  });
  return res.notification;
}

export function subscribeToNotificationSettings(
  uid: string,
  onChange: (settings: NotificationSettings) => void,
): () => void {
  const ref = doc(db, 'users', uid, 'notificationSettings', 'current');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<NotificationSettings>;
        onChange({
          ownerId: uid,
          ...DEFAULT_CLIENT_NOTIFICATION_SETTINGS,
          ...data,
        });
      } else {
        onChange({
          ownerId: uid,
          ...DEFAULT_CLIENT_NOTIFICATION_SETTINGS,
        });
      }
    },
    () => {
      onChange({
        ownerId: uid,
        ...DEFAULT_CLIENT_NOTIFICATION_SETTINGS,
      });
    },
  );
}

// --- Client-side Quiet Hours & Browser Push Manager ---

export type PushPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getPushPermissionState(): PushPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as PushPermissionState;
}

export async function requestPushPermission(): Promise<PushPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result as PushPermissionState;
  } catch {
    return getPushPermissionState();
  }
}

function getPushedIdSet(): Set<string> {
  try {
    const raw = window.localStorage.getItem(PUSH_DELIVERED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function markIdAsPushed(id: string): void {
  try {
    const list = Array.from(getPushedIdSet());
    if (!list.includes(id)) {
      list.unshift(id);
      window.localStorage.setItem(
        PUSH_DELIVERED_STORAGE_KEY,
        JSON.stringify(list.slice(0, 80)),
      );
    }
  } catch {
    // Ignore storage quota errors
  }
}

function parseHHMM(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function isNowWithinQuietHoursClient(settings: NotificationSettings): boolean {
  if (!settings.quietHoursEnabled) return false;
  const start = parseHHMM(settings.quietHoursStart);
  const end = parseHHMM(settings.quietHoursEnd);
  if (start === end) return false;
  const now = new Date();
  const current = now.getHours() * 60 + now.getMinutes();
  if (start > end) {
    return current >= start || current < end;
  }
  return current >= start && current < end;
}

export function inferNotificationCategory(notif: RotisserieNotification): NotificationCategory {
  if (notif.category) return notif.category;
  switch (notif.type) {
    case 'workout_reminder':
      return 'workout_reminder';
    case 'workout_unfinished':
      return 'workout_unfinished';
    case 'inactivity':
      return 'inactivity';
    case 'friend_activity':
      return 'friend_activity';
    case 'foguinho_achievement':
      return 'foguinho_achievement';
    case 'referral_reward':
    case 'referral_nudge':
      return 'referral';
    case 'mission':
      return 'missions';
    case 'news':
      return 'news';
    default:
      return 'rodizio';
  }
}

export function isNotificationCategoryEnabledClient(
  notif: RotisserieNotification,
  settings: NotificationSettings,
): boolean {
  const category = inferNotificationCategory(notif);
  switch (category) {
    case 'workout_reminder':
    case 'workout_unfinished':
    case 'inactivity':
      return settings.workoutRemindersEnabled;
    case 'friend_activity':
      return settings.friendActivitiesEnabled;
    case 'rodizio':
      return settings.rodizioEnabled;
    case 'foguinho_achievement':
    case 'referral':
      return settings.foguinhoAchievementsEnabled;
    case 'missions':
      return settings.missionsChallengesEnabled;
    case 'news':
      return settings.appNewsEnabled;
    default:
      return true;
  }
}

export function deliverBrowserPushIfAllowed(
  notif: RotisserieNotification,
  settings: NotificationSettings,
  onSelectDeepLink?: (deepLink: string) => void,
): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (!settings.pushEnabled || Notification.permission !== 'granted') return false;
  if (notif.read) return false;
  if (!isNotificationCategoryEnabledClient(notif, settings)) return false;

  const pushed = getPushedIdSet();
  if (pushed.has(notif.id)) return false;

  // Respect deferred push delivery during Quiet Hours unless urgent transactional check-in
  const nowMs = Date.now();
  const isUrgent = notif.type === 'rodizio_checkin_open';
  if (!isUrgent) {
    if (notif.deferredUntilMs && notif.deferredUntilMs > nowMs) return false;
    if (isNowWithinQuietHoursClient(settings)) return false;
  }

  // Only push reasonably recent notifications (last 18 hours)
  const createdMs = notif.createdAt ? notif.createdAt.toMillis() : nowMs;
  if (nowMs - createdMs > 18 * 60 * 60 * 1000) {
    markIdAsPushed(notif.id);
    return false;
  }

  try {
    const browserNotif = new Notification(notif.title, {
      body: notif.body,
      tag: notif.dedupeKey || notif.id,
    });
    browserNotif.onclick = () => {
      window.focus();
      if (notif.deepLink && onSelectDeepLink) {
        onSelectDeepLink(notif.deepLink);
      }
      browserNotif.close();
    };
    markIdAsPushed(notif.id);
    return true;
  } catch {
    return false;
  }
}

// --- Smart Grouping (Same-Day Friend Activity Aggregation) ---

export interface DisplayNotificationItem {
  id: string;
  underlyingIds: string[];
  category: NotificationCategory;
  type: RotisserieNotification['type'];
  tone?: NotificationStyle;
  title: string;
  body: string;
  read: boolean;
  deepLink: string;
  createdAtMs: number;
  groupedCount: number;
  rotisserieId: string;
}

function getLocalDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function groupNotificationsForDisplay(
  notifications: RotisserieNotification[],
  settings: NotificationSettings | null,
): DisplayNotificationItem[] {
  const visible = settings
    ? notifications.filter((n) => {
        // Always keep already-sent transactional invites/rewards visible, filter optional friend_activity if muted
        if (n.type === 'friend_activity' && !settings.friendActivitiesEnabled) {
          return false;
        }
        return true;
      })
    : notifications;

  const friendGroups = new Map<string, RotisserieNotification[]>();
  const nonFriendItems: DisplayNotificationItem[] = [];

  for (const notif of visible) {
    const createdAtMs = notif.createdAt ? notif.createdAt.toMillis() : Date.now();
    const category = inferNotificationCategory(notif);
    const defaultDeepLink =
      notif.deepLink ||
      (notif.type === 'referral_reward'
        ? 'perfil#indique-e-ganhe-section'
        : category === 'rodizio'
          ? `rodizio:${notif.rotisserieId}`
          : category === 'friend_activity'
            ? 'perfil#amigos-section'
            : category === 'foguinho_achievement'
              ? 'evolucao'
              : 'treinos');

    if (notif.type === 'friend_activity') {
      const dayKey = getLocalDateKey(createdAtMs);
      const bucket = friendGroups.get(dayKey) || [];
      bucket.push(notif);
      friendGroups.set(dayKey, bucket);
      continue;
    }

    nonFriendItems.push({
      id: notif.id,
      underlyingIds: [notif.id],
      category,
      type: notif.type,
      tone: notif.tone,
      title: notif.title,
      body: notif.body,
      read: notif.read,
      deepLink: defaultDeepLink,
      createdAtMs,
      groupedCount: 1,
      rotisserieId: notif.rotisserieId,
    });
  }

  for (const [dayKey, group] of friendGroups.entries()) {
    const sorted = [...group].sort(
      (a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0),
    );
    const latest = sorted[0];
    const latestMs = latest.createdAt ? latest.createdAt.toMillis() : Date.now();

    if (sorted.length === 1) {
      nonFriendItems.push({
        id: latest.id,
        underlyingIds: [latest.id],
        category: 'friend_activity',
        type: 'friend_activity',
        tone: latest.tone ?? 'divertido',
        title: latest.title,
        body: latest.body,
        read: latest.read,
        deepLink: latest.deepLink || 'perfil#amigos-section',
        createdAtMs: latestMs,
        groupedCount: 1,
        rotisserieId: latest.rotisserieId,
      });
    } else {
      const names = Array.from(
        new Set(
          sorted.map((item) => {
            const firstWord = item.title.split(/\s+/)[0]?.trim();
            return firstWord && firstWord.length >= 2 ? firstWord : 'Um amigo';
          }),
        ),
      );
      const namesLabel =
        names.length <= 2
          ? names.join(' e ')
          : `${names[0]}, ${names[1]} e +${names.length - 2}`;

      nonFriendItems.push({
        id: `grp_friends_${dayKey}`,
        underlyingIds: sorted.map((n) => n.id),
        category: 'friend_activity',
        type: 'friend_activity',
        tone: 'divertido',
        title: `${namesLabel} já treinaram hoje!`,
        body: `${sorted.length} amigos garantiram o foguinho hoje. Bora entrar nessa disputa!`,
        read: sorted.every((n) => n.read),
        deepLink: 'perfil#amigos-section',
        createdAtMs: latestMs,
        groupedCount: sorted.length,
        rotisserieId: latest.rotisserieId,
      });
    }
  }

  return nonFriendItems.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export const PERSONALITY_META: Record<
  NotificationPersonality,
  { label: string; badge: string; description: string; sample: string }
> = {
  ironico: {
    label: 'Irônico',
    badge: 'Zoeira & cobrança',
    description: 'Provocações leves, sarcasmo saudável e bom humor quando você ameaça faltar.',
    sample: '“O sofá está vencendo essa disputa. Vai deixar mesmo?”',
  },
  equilibrado: {
    label: 'Equilibrado',
    badge: 'Padrão inteligente',
    description: 'Mistura humor, motivação e leve ironia conforme seu momento e sequência.',
    sample: '“Bora movimentar esse esqueleto? Seu foguinho não cai do céu.”',
  },
  motivacional: {
    label: 'Motivacional',
    badge: 'Foco & evolução',
    description: 'Mensagens positivas, encorajadoras e focadas na sua constância diária.',
    sample: '“Você não precisa estar motivado. Só precisa começar.”',
  },
};
