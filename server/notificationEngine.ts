import crypto from 'node:crypto';
import type {
  NotificationCategory,
  NotificationPersonality,
  NotificationSettings,
  NotificationStyle,
  RotisserieNotificationType,
} from '../src/types/gym';
import {
  buildCreateWrite,
  buildPatchWrite,
  docResourceName,
  FirestoreRestError,
  fsCommitWrites,
  fsGetDoc,
  fsListCollection,
  verifyBearerToken,
  type FirestoreWrite,
  type VerifiedCaller,
} from './firestoreRest';
import {
  DEFAULT_NOTIFICATION_TEMPLATES,
  extractTemplateVariables,
  mergeTemplateCatalog,
  selectDynamicTemplate,
  type InterpolationVariables,
  type NotificationTemplateDef,
} from './notificationCatalog';

export interface NotificationApiResult {
  status: number;
  body: Record<string, unknown>;
}

export const MAX_BEHAVIORAL_NOTIFICATIONS_PER_DAY = 3;

const VALID_PERSONALITIES: NotificationPersonality[] = ['ironico', 'equilibrado', 'motivacional'];
const VALID_STYLES: NotificationStyle[] = ['ironico', 'motivacional', 'divertido'];
const VALID_CATEGORIES: NotificationCategory[] = [
  'workout_reminder',
  'workout_unfinished',
  'inactivity',
  'friend_activity',
  'foguinho_achievement',
  'rodizio',
  'referral',
  'missions',
  'news',
];
const HHMM_REGEX = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const ID_REGEX = /^[a-zA-Z0-9_-]{1,80}$/;

export type StoredNotificationSettings = Omit<NotificationSettings, 'updatedAt'> & {
  updatedAt?: string;
};

export function createDefaultNotificationSettings(
  ownerId: string,
  timezone = 'America/Sao_Paulo',
): StoredNotificationSettings {
  return {
    ownerId,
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
    timezone: normalizeTimezone(timezone),
    recentTemplateIds: [],
    recentDedupeKeys: [],
    dailyBehavioralDateKey: '',
    dailyBehavioralCount: 0,
    lastReturnDateKey: '',
  };
}

export function normalizeTimezone(tz: unknown): string {
  const raw = typeof tz === 'string' ? tz.trim().slice(0, 64) : '';
  if (!raw) return 'America/Sao_Paulo';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: raw }).format(new Date());
    return raw;
  } catch {
    return 'America/Sao_Paulo';
  }
}

export function parseHHMMToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function getLocalClockInTimezone(
  nowDate: Date,
  timezone: string,
): { dateKey: string; weekday: number; minutesOfDay: number } {
  const safeTz = normalizeTimezone(timezone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  }).formatToParts(nowDate);

  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const year = map.year || String(nowDate.getUTCFullYear());
  const month = map.month || String(nowDate.getUTCMonth() + 1).padStart(2, '0');
  const day = map.day || String(nowDate.getUTCDate()).padStart(2, '0');
  let hour = Number(map.hour ?? 0);
  if (hour === 24) hour = 0;
  const minute = Number(map.minute ?? 0);

  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const weekday = weekdayMap[map.weekday ?? ''] ?? nowDate.getUTCDay();

  return {
    dateKey: `${year}-${month}-${day}`,
    weekday,
    minutesOfDay: hour * 60 + minute,
  };
}

export function isWithinQuietHours(
  nowDate: Date,
  startHHMM: string,
  endHHMM: string,
  timezone: string,
): boolean {
  if (!HHMM_REGEX.test(startHHMM) || !HHMM_REGEX.test(endHHMM)) return false;
  if (startHHMM === endHHMM) return false;
  const { minutesOfDay } = getLocalClockInTimezone(nowDate, timezone);
  const startMin = parseHHMMToMinutes(startHHMM);
  const endMin = parseHHMMToMinutes(endHHMM);

  if (startMin > endMin) {
    // Overnight window, e.g., 22:00 -> 07:00
    return minutesOfDay >= startMin || minutesOfDay < endMin;
  }
  // Same-day window, e.g., 13:00 -> 15:00
  return minutesOfDay >= startMin && minutesOfDay < endMin;
}

export function computeQuietHoursEndMs(
  nowDate: Date,
  startHHMM: string,
  endHHMM: string,
  timezone: string,
): number {
  if (!isWithinQuietHours(nowDate, startHHMM, endHHMM, timezone)) {
    return 0;
  }
  const { minutesOfDay } = getLocalClockInTimezone(nowDate, timezone);
  const endMin = parseHHMMToMinutes(endHHMM);
  const deltaMinutes =
    endMin > minutesOfDay ? endMin - minutesOfDay : 1440 - minutesOfDay + endMin;
  return Math.round(nowDate.getTime() + deltaMinutes * 60_000);
}

export function isRestDay(nowDate: Date, restDays: number[], timezone: string): boolean {
  const { weekday } = getLocalClockInTimezone(nowDate, timezone);
  return restDays.includes(weekday);
}

export function isCategoryEnabled(
  settings: StoredNotificationSettings,
  category: NotificationCategory,
): boolean {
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
      return settings.foguinhoAchievementsEnabled;
    case 'missions':
      return settings.missionsChallengesEnabled;
    case 'news':
      return settings.appNewsEnabled;
    case 'referral':
      return settings.foguinhoAchievementsEnabled;
    default:
      return true;
  }
}

export function getEffectiveBehavioralCount(
  settings: StoredNotificationSettings,
  todayDateKey: string,
): number {
  return settings.dailyBehavioralDateKey === todayDateKey ? settings.dailyBehavioralCount : 0;
}

export function canSendBehavioralNotification(
  settings: StoredNotificationSettings,
  todayDateKey: string,
): boolean {
  return getEffectiveBehavioralCount(settings, todayDateKey) < MAX_BEHAVIORAL_NOTIFICATIONS_PER_DAY;
}

function getFirstName(displayName: string): string {
  const trimmed = displayName.trim();
  if (!trimmed) return 'atleta';
  return trimmed.split(/\s+/)[0].slice(0, 24);
}

function normalizeSettingsDoc(
  ownerId: string,
  raw: Record<string, unknown> | null | undefined,
): StoredNotificationSettings {
  const base = createDefaultNotificationSettings(ownerId);
  if (!raw) return base;

  const restDaysRaw = Array.isArray(raw.restDays) ? raw.restDays : base.restDays;
  const restDays = Array.from(
    new Set(
      restDaysRaw
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6),
    ),
  ).slice(0, 7);

  const recentTemplateIds = Array.isArray(raw.recentTemplateIds)
    ? raw.recentTemplateIds
        .map((v) => String(v || '').trim())
        .filter((v) => v.length >= 1 && v.length <= 80)
        .slice(0, 20)
    : [];

  const recentDedupeKeys = Array.isArray(raw.recentDedupeKeys)
    ? raw.recentDedupeKeys
        .map((v) => String(v || '').trim())
        .filter((v) => v.length >= 1 && v.length <= 100)
        .slice(0, 40)
    : [];

  const intervalRaw = Number(raw.unfinishedIntervalMinutes);
  const unfinishedIntervalMinutes =
    Number.isInteger(intervalRaw) && intervalRaw >= 15 && intervalRaw <= 240
      ? intervalRaw
      : base.unfinishedIntervalMinutes;

  const countRaw = Number(raw.dailyBehavioralCount);
  const dailyBehavioralCount =
    Number.isInteger(countRaw) && countRaw >= 0 && countRaw <= 10 ? countRaw : 0;

  return {
    ownerId,
    personality: VALID_PERSONALITIES.includes(raw.personality as NotificationPersonality)
      ? (raw.personality as NotificationPersonality)
      : base.personality,
    workoutRemindersEnabled:
      typeof raw.workoutRemindersEnabled === 'boolean'
        ? raw.workoutRemindersEnabled
        : base.workoutRemindersEnabled,
    friendActivitiesEnabled:
      typeof raw.friendActivitiesEnabled === 'boolean'
        ? raw.friendActivitiesEnabled
        : base.friendActivitiesEnabled,
    rodizioEnabled:
      typeof raw.rodizioEnabled === 'boolean' ? raw.rodizioEnabled : base.rodizioEnabled,
    foguinhoAchievementsEnabled:
      typeof raw.foguinhoAchievementsEnabled === 'boolean'
        ? raw.foguinhoAchievementsEnabled
        : base.foguinhoAchievementsEnabled,
    missionsChallengesEnabled:
      typeof raw.missionsChallengesEnabled === 'boolean'
        ? raw.missionsChallengesEnabled
        : base.missionsChallengesEnabled,
    appNewsEnabled:
      typeof raw.appNewsEnabled === 'boolean' ? raw.appNewsEnabled : base.appNewsEnabled,
    pushEnabled: typeof raw.pushEnabled === 'boolean' ? raw.pushEnabled : base.pushEnabled,
    quietHoursEnabled:
      typeof raw.quietHoursEnabled === 'boolean'
        ? raw.quietHoursEnabled
        : base.quietHoursEnabled,
    quietHoursStart:
      typeof raw.quietHoursStart === 'string' && HHMM_REGEX.test(raw.quietHoursStart)
        ? raw.quietHoursStart
        : base.quietHoursStart,
    quietHoursEnd:
      typeof raw.quietHoursEnd === 'string' && HHMM_REGEX.test(raw.quietHoursEnd)
        ? raw.quietHoursEnd
        : base.quietHoursEnd,
    preferredWorkoutTime:
      typeof raw.preferredWorkoutTime === 'string' && HHMM_REGEX.test(raw.preferredWorkoutTime)
        ? raw.preferredWorkoutTime
        : base.preferredWorkoutTime,
    restDays,
    unfinishedIntervalMinutes,
    timezone: normalizeTimezone(raw.timezone),
    recentTemplateIds,
    recentDedupeKeys,
    dailyBehavioralDateKey:
      typeof raw.dailyBehavioralDateKey === 'string' &&
      /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(raw.dailyBehavioralDateKey)
        ? raw.dailyBehavioralDateKey
        : '',
    dailyBehavioralCount,
    lastReturnDateKey:
      typeof raw.lastReturnDateKey === 'string' &&
      /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(raw.lastReturnDateKey)
        ? raw.lastReturnDateKey
        : '',
  };
}

function buildSettingsPayloadForFirestore(
  settings: StoredNotificationSettings,
): Record<string, unknown> {
  return {
    ownerId: settings.ownerId,
    personality: settings.personality,
    workoutRemindersEnabled: settings.workoutRemindersEnabled,
    friendActivitiesEnabled: settings.friendActivitiesEnabled,
    rodizioEnabled: settings.rodizioEnabled,
    foguinhoAchievementsEnabled: settings.foguinhoAchievementsEnabled,
    missionsChallengesEnabled: settings.missionsChallengesEnabled,
    appNewsEnabled: settings.appNewsEnabled,
    pushEnabled: settings.pushEnabled,
    quietHoursEnabled: settings.quietHoursEnabled,
    quietHoursStart: settings.quietHoursStart,
    quietHoursEnd: settings.quietHoursEnd,
    preferredWorkoutTime: settings.preferredWorkoutTime,
    restDays: settings.restDays,
    unfinishedIntervalMinutes: settings.unfinishedIntervalMinutes,
    timezone: settings.timezone,
    recentTemplateIds: settings.recentTemplateIds.slice(0, 20),
    recentDedupeKeys: settings.recentDedupeKeys.slice(0, 40),
    dailyBehavioralDateKey: settings.dailyBehavioralDateKey,
    dailyBehavioralCount: Math.min(10, Math.max(0, settings.dailyBehavioralCount)),
    lastReturnDateKey: settings.lastReturnDateKey,
  };
}

function buildSettingsWrite(
  uid: string,
  settings: StoredNotificationSettings,
  existed: boolean,
): FirestoreWrite {
  const payload = buildSettingsPayloadForFirestore(settings);
  if (existed) {
    const patchPayload = { ...payload };
    delete patchPayload.ownerId;
    return buildPatchWrite(`users/${uid}/notificationSettings/current`, patchPayload, ['updatedAt']);
  }
  return buildCreateWrite(`users/${uid}/notificationSettings/current`, payload, ['updatedAt']);
}

function buildRichNotificationWrite(params: {
  notificationId?: string;
  userId: string;
  actorId: string;
  rotisserieId: string;
  type: RotisserieNotificationType;
  category: NotificationCategory;
  eventKey: string;
  tone: NotificationStyle;
  templateId: string;
  dedupeKey: string;
  deepLink: string;
  isTransactional: boolean;
  deferredUntilMs: number;
  title: string;
  body: string;
}): FirestoreWrite {
  const id =
    params.notificationId && ID_REGEX.test(params.notificationId)
      ? params.notificationId
      : `ntf_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

  return buildCreateWrite(
    `users/${params.userId}/notifications/${id}`,
    {
      userId: params.userId,
      actorId: params.actorId,
      rotisserieId: params.rotisserieId,
      type: params.type,
      category: params.category,
      eventKey: params.eventKey.slice(0, 60),
      tone: params.tone,
      templateId: params.templateId.slice(0, 80),
      dedupeKey: params.dedupeKey.slice(0, 100),
      deepLink: params.deepLink.slice(0, 140),
      isTransactional: params.isTransactional,
      deferredUntilMs: Math.max(0, Math.round(params.deferredUntilMs)),
      title: params.title.slice(0, 100),
      body: params.body.slice(0, 300),
      read: false,
    },
    ['createdAt'],
  );
}

async function loadUserSettingsAndTemplates(caller: VerifiedCaller): Promise<{
  settings: StoredNotificationSettings;
  settingsExisted: boolean;
  customTemplates: NotificationTemplateDef[];
  mergedTemplates: NotificationTemplateDef[];
}> {
  const [settingsDoc, templateDocs] = await Promise.all([
    fsGetDoc<Record<string, unknown>>(
      `users/${caller.uid}/notificationSettings/current`,
      caller.idToken,
    ),
    fsListCollection<Record<string, unknown>>(
      `users/${caller.uid}/notificationTemplates`,
      caller.idToken,
      100,
    ).catch(() => []),
  ]);

  const settings = normalizeSettingsDoc(caller.uid, settingsDoc?.data);
  const customTemplates: NotificationTemplateDef[] = templateDocs
    .map((doc) => {
      const d = doc.data;
      const category = VALID_CATEGORIES.includes(d.category as NotificationCategory)
        ? (d.category as NotificationCategory)
        : 'workout_reminder';
      const style = VALID_STYLES.includes(d.style as NotificationStyle)
        ? (d.style as NotificationStyle)
        : 'motivacional';
      return {
        templateId: String(d.templateId || doc.id),
        category,
        eventKey: String(d.eventKey || 'workout_reminder'),
        style,
        title: String(d.title || 'ForjaFit'),
        body: String(d.body || ''),
        variables: Array.isArray(d.variables) ? d.variables.map(String) : [],
        active: typeof d.active === 'boolean' ? d.active : true,
        campaignTag: typeof d.campaignTag === 'string' ? d.campaignTag : undefined,
        isCustom: true,
      };
    })
    .filter((t) => t.body.length >= 2);

  return {
    settings,
    settingsExisted: Boolean(settingsDoc),
    customTemplates,
    mergedTemplates: mergeTemplateCatalog(customTemplates),
  };
}

async function handleGetConfig(caller: VerifiedCaller): Promise<NotificationApiResult> {
  const { settings, mergedTemplates } = await loadUserSettingsAndTemplates(caller);
  return {
    status: 200,
    body: {
      ok: true,
      settings,
      templates: mergedTemplates,
    },
  };
}

async function handleSaveSettings(
  caller: VerifiedCaller,
  body: Record<string, unknown>,
): Promise<NotificationApiResult> {
  const { settings: current, settingsExisted } = await loadUserSettingsAndTemplates(caller);

  const next: StoredNotificationSettings = {
    ...current,
    personality: VALID_PERSONALITIES.includes(body.personality as NotificationPersonality)
      ? (body.personality as NotificationPersonality)
      : current.personality,
    workoutRemindersEnabled:
      typeof body.workoutRemindersEnabled === 'boolean'
        ? body.workoutRemindersEnabled
        : current.workoutRemindersEnabled,
    friendActivitiesEnabled:
      typeof body.friendActivitiesEnabled === 'boolean'
        ? body.friendActivitiesEnabled
        : current.friendActivitiesEnabled,
    rodizioEnabled:
      typeof body.rodizioEnabled === 'boolean' ? body.rodizioEnabled : current.rodizioEnabled,
    foguinhoAchievementsEnabled:
      typeof body.foguinhoAchievementsEnabled === 'boolean'
        ? body.foguinhoAchievementsEnabled
        : current.foguinhoAchievementsEnabled,
    missionsChallengesEnabled:
      typeof body.missionsChallengesEnabled === 'boolean'
        ? body.missionsChallengesEnabled
        : current.missionsChallengesEnabled,
    appNewsEnabled:
      typeof body.appNewsEnabled === 'boolean' ? body.appNewsEnabled : current.appNewsEnabled,
    pushEnabled: typeof body.pushEnabled === 'boolean' ? body.pushEnabled : current.pushEnabled,
    quietHoursEnabled:
      typeof body.quietHoursEnabled === 'boolean'
        ? body.quietHoursEnabled
        : current.quietHoursEnabled,
    quietHoursStart:
      typeof body.quietHoursStart === 'string' && HHMM_REGEX.test(body.quietHoursStart)
        ? body.quietHoursStart
        : current.quietHoursStart,
    quietHoursEnd:
      typeof body.quietHoursEnd === 'string' && HHMM_REGEX.test(body.quietHoursEnd)
        ? body.quietHoursEnd
        : current.quietHoursEnd,
    preferredWorkoutTime:
      typeof body.preferredWorkoutTime === 'string' && HHMM_REGEX.test(body.preferredWorkoutTime)
        ? body.preferredWorkoutTime
        : current.preferredWorkoutTime,
    restDays: Array.isArray(body.restDays)
      ? Array.from(
          new Set(
            body.restDays
              .map((n) => Number(n))
              .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6),
          ),
        ).slice(0, 7)
      : current.restDays,
    unfinishedIntervalMinutes:
      Number.isInteger(Number(body.unfinishedIntervalMinutes)) &&
      Number(body.unfinishedIntervalMinutes) >= 15 &&
      Number(body.unfinishedIntervalMinutes) <= 240
        ? Number(body.unfinishedIntervalMinutes)
        : current.unfinishedIntervalMinutes,
    timezone:
      typeof body.timezone === 'string' ? normalizeTimezone(body.timezone) : current.timezone,
  };

  await fsCommitWrites([buildSettingsWrite(caller.uid, next, settingsExisted)], caller.idToken);

  return {
    status: 200,
    body: { ok: true, settings: next },
  };
}

async function handleSaveTemplate(
  caller: VerifiedCaller,
  body: Record<string, unknown>,
): Promise<NotificationApiResult> {
  const rawTemplateId = typeof body.templateId === 'string' ? body.templateId.trim() : '';
  const templateId =
    rawTemplateId && ID_REGEX.test(rawTemplateId)
      ? rawTemplateId
      : `custom_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

  const category = VALID_CATEGORIES.includes(body.category as NotificationCategory)
    ? (body.category as NotificationCategory)
    : null;
  const style = VALID_STYLES.includes(body.style as NotificationStyle)
    ? (body.style as NotificationStyle)
    : null;
  const eventKey = typeof body.eventKey === 'string' ? body.eventKey.trim().slice(0, 60) : '';
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 100) : '';
  const messageBody = typeof body.body === 'string' ? body.body.trim().slice(0, 300) : '';
  const active = typeof body.active === 'boolean' ? body.active : true;
  const campaignTag =
    typeof body.campaignTag === 'string' ? body.campaignTag.trim().slice(0, 40) : '';

  if (!category || !style || eventKey.length < 2 || title.length < 2 || messageBody.length < 2) {
    return {
      status: 400,
      body: { error: 'Preencha categoria, evento, estilo, título e mensagem válidos.' },
    };
  }

  const variables = extractTemplateVariables(title, messageBody);
  const path = `users/${caller.uid}/notificationTemplates/${templateId}`;
  const existingDoc = await fsGetDoc<Record<string, unknown>>(path, caller.idToken);

  const fields: Record<string, unknown> = {
    category,
    eventKey,
    style,
    title,
    body: messageBody,
    variables,
    active,
  };
  if (campaignTag) {
    fields.campaignTag = campaignTag;
  }

  const write = existingDoc
    ? buildPatchWrite(path, fields, ['updatedAt'])
    : buildCreateWrite(
        path,
        {
          ownerId: caller.uid,
          templateId,
          ...fields,
        },
        ['createdAt', 'updatedAt'],
      );

  await fsCommitWrites([write], caller.idToken);

  const isBuiltIn = DEFAULT_NOTIFICATION_TEMPLATES.some((t) => t.templateId === templateId);
  return {
    status: 200,
    body: {
      ok: true,
      template: {
        templateId,
        category,
        eventKey,
        style,
        title,
        body: messageBody,
        variables,
        active,
        campaignTag: campaignTag || undefined,
        isCustom: !isBuiltIn,
      },
    },
  };
}

async function handleDeleteTemplate(
  caller: VerifiedCaller,
  body: Record<string, unknown>,
): Promise<NotificationApiResult> {
  const templateId = typeof body.templateId === 'string' ? body.templateId.trim() : '';
  if (!ID_REGEX.test(templateId)) {
    return { status: 400, body: { error: 'Identificador de mensagem inválido.' } };
  }

  const path = `users/${caller.uid}/notificationTemplates/${templateId}`;
  const existingDoc = await fsGetDoc<Record<string, unknown>>(path, caller.idToken);
  if (existingDoc) {
    await fsCommitWrites([{ delete: docResourceName(path) }], caller.idToken);
  }

  return { status: 200, body: { ok: true, deletedTemplateId: templateId } };
}

interface EvaluateInput {
  trainedToday?: boolean;
  daysSinceLastWorkout?: number | null;
  totalWorkouts?: number;
  foguinhoPoints?: number;
  streakDays?: number;
  activeSession?: {
    status?: 'active' | 'paused';
    workoutTitle?: string;
    startedAtMs?: number;
  } | null;
  upcomingRodizios?: {
    id: string;
    title: string;
    scheduledAtMs: number;
    status: string;
    checkedIn: boolean;
  }[];
  timezone?: string;
}

async function handleEvaluate(
  caller: VerifiedCaller,
  rawBody: Record<string, unknown>,
): Promise<NotificationApiResult> {
  const input = rawBody as EvaluateInput;
  const { settings, settingsExisted, mergedTemplates } =
    await loadUserSettingsAndTemplates(caller);

  if (typeof input.timezone === 'string' && input.timezone.trim()) {
    settings.timezone = normalizeTimezone(input.timezone);
  }

  const now = new Date();
  const { dateKey: todayDateKey, minutesOfDay } = getLocalClockInTimezone(now, settings.timezone);
  const restDayToday = isRestDay(now, settings.restDays, settings.timezone);
  const deferredUntilMs = settings.quietHoursEnabled
    ? computeQuietHoursEndMs(now, settings.quietHoursStart, settings.quietHoursEnd, settings.timezone)
    : 0;

  let behavioralCount = getEffectiveBehavioralCount(settings, todayDateKey);
  const recentTemplateIds = [...settings.recentTemplateIds];
  const recentDedupeKeys = [...settings.recentDedupeKeys];
  const firstName = getFirstName(caller.displayName);

  const writes: FirestoreWrite[] = [];
  const createdNotifications: { id: string; eventKey: string; title: string; body: string }[] = [];

  const enqueue = (params: {
    eventKey: string;
    type: RotisserieNotificationType;
    category: NotificationCategory;
    rotisserieId: string;
    dedupeKey: string;
    deepLink: string;
    isTransactional: boolean;
    variables: InterpolationVariables;
    urgentPush?: boolean;
  }): boolean => {
    if (!isCategoryEnabled(settings, params.category)) return false;
    if (recentDedupeKeys.includes(params.dedupeKey)) return false;
    if (!params.isTransactional && behavioralCount >= MAX_BEHAVIORAL_NOTIFICATIONS_PER_DAY) {
      return false;
    }

    const rendered = selectDynamicTemplate({
      eventKey: params.eventKey,
      personality: settings.personality,
      variables: params.variables,
      recentTemplateIds,
      templates: mergedTemplates,
    });
    if (!rendered) return false;

    const notifId = `ntf_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    writes.push(
      buildRichNotificationWrite({
        notificationId: notifId,
        userId: caller.uid,
        actorId: caller.uid,
        rotisserieId: params.rotisserieId,
        type: params.type,
        category: params.category,
        eventKey: params.eventKey,
        tone: rendered.tone,
        templateId: rendered.templateId,
        dedupeKey: params.dedupeKey,
        deepLink: params.deepLink,
        isTransactional: params.isTransactional,
        deferredUntilMs: params.urgentPush ? 0 : deferredUntilMs,
        title: rendered.title,
        body: rendered.body,
      }),
    );

    recentTemplateIds.unshift(rendered.templateId);
    if (recentTemplateIds.length > 20) recentTemplateIds.length = 20;

    recentDedupeKeys.unshift(params.dedupeKey);
    if (recentDedupeKeys.length > 40) recentDedupeKeys.length = 40;

    if (!params.isTransactional) {
      behavioralCount += 1;
    }

    createdNotifications.push({
      id: notifId,
      eventKey: params.eventKey,
      title: rendered.title,
      body: rendered.body,
    });
    return true;
  };

  // 1. Transactional Rodízio Check-in Open & Upcoming Reminders
  const upcomingRodizios = Array.isArray(input.upcomingRodizios)
    ? input.upcomingRodizios.slice(0, 6)
    : [];
  const nowMs = now.getTime();
  for (const rod of upcomingRodizios) {
    if (!rod?.id || !ID_REGEX.test(rod.id)) continue;
    if (!['scheduled', 'confirmed', 'in_progress'].includes(rod.status)) continue;
    const diffMinutes = (rod.scheduledAtMs - nowMs) / 60_000;
    if (!rod.checkedIn && diffMinutes <= 15 && diffMinutes >= -30) {
      enqueue({
        eventKey: 'rodizio_checkin_open',
        type: 'rodizio_checkin_open',
        category: 'rodizio',
        rotisserieId: rod.id,
        dedupeKey: `rod_chk_${rod.id}`,
        deepLink: `rodizio:${rod.id}`,
        isTransactional: true,
        urgentPush: true,
        variables: { nome: firstName, treino: rod.title || 'Rodízio' },
      });
    } else if (diffMinutes > 15 && diffMinutes <= 60) {
      enqueue({
        eventKey: 'rodizio_reminder',
        type: 'reminder',
        category: 'rodizio',
        rotisserieId: rod.id,
        dedupeKey: `rod_rem_${rod.id}`,
        deepLink: `rodizio:${rod.id}`,
        isTransactional: true,
        variables: { nome: firstName, treino: rod.title || 'Rodízio' },
      });
    }
  }

  // 2. Unfinished Workout (ONLY if strictly 'active', NEVER if 'paused', completed, or cancelled)
  const activeSession = input.activeSession;
  if (
    activeSession &&
    activeSession.status === 'active' &&
    typeof activeSession.startedAtMs === 'number' &&
    activeSession.startedAtMs > 0
  ) {
    const elapsedMinutes = (nowMs - activeSession.startedAtMs) / 60_000;
    if (elapsedMinutes >= settings.unfinishedIntervalMinutes && elapsedMinutes <= 720) {
      enqueue({
        eventKey: 'workout_unfinished',
        type: 'workout_unfinished',
        category: 'workout_unfinished',
        rotisserieId: 'system_unfinished',
        dedupeKey: `unf_${todayDateKey}_${Math.floor(activeSession.startedAtMs / 60_000)}`,
        deepLink: 'treinos',
        isTransactional: false,
        variables: {
          nome: firstName,
          treino: activeSession.workoutTitle || 'de hoje',
        },
      });
    }
  }

  const trainedToday = Boolean(input.trainedToday);
  const hasSessionInFlight = Boolean(
    activeSession && (activeSession.status === 'active' || activeSession.status === 'paused'),
  );
  const daysSinceLast =
    typeof input.daysSinceLastWorkout === 'number' && Number.isFinite(input.daysSinceLastWorkout)
      ? Math.max(0, Math.floor(input.daysSinceLastWorkout))
      : null;

  // 3. Preferred-time Workout Reminder (skipped if trained today, active session, or rest day)
  if (!trainedToday && !hasSessionInFlight && !restDayToday) {
    const preferredMin = parseHHMMToMinutes(settings.preferredWorkoutTime);
    const delta = minutesOfDay - preferredMin;
    if (delta >= -30 && delta <= 120) {
      enqueue({
        eventKey: 'workout_reminder',
        type: 'workout_reminder',
        category: 'workout_reminder',
        rotisserieId: 'system_reminder',
        dedupeKey: `rem_${todayDateKey}`,
        deepLink: 'treinos',
        isTransactional: false,
        variables: {
          nome: firstName,
          pontos: input.foguinhoPoints ?? 0,
          sequencia: input.streakDays ?? 0,
        },
      });
    }
  }

  // 4. Adaptive Inactivity Reminder (never on rest days, never if trained today, never immediately after returning)
  if (
    !trainedToday &&
    !hasSessionInFlight &&
    !restDayToday &&
    settings.lastReturnDateKey !== todayDateKey &&
    daysSinceLast !== null &&
    daysSinceLast >= 1
  ) {
    const eventKey =
      daysSinceLast === 1
        ? 'inactivity_day1'
        : daysSinceLast <= 3
          ? 'inactivity_mid'
          : 'inactivity_long';
    enqueue({
      eventKey,
      type: 'inactivity',
      category: 'inactivity',
      rotisserieId: 'system_inactivity',
      dedupeKey: `ina_${todayDateKey}`,
      deepLink: 'treinos',
      isTransactional: false,
      variables: {
        nome: firstName,
        pontos: input.foguinhoPoints ?? 0,
        sequencia: input.streakDays ?? 0,
      },
    });
  }

  // 5. Gentle Indique e Ganhe Nudge (at most once per week, only for engaged users)
  const totalWorkouts = Number(input.totalWorkouts ?? 0);
  if (totalWorkouts >= 2) {
    const weekNumber = Math.floor(nowMs / (7 * 86_400_000));
    enqueue({
      eventKey: 'referral_nudge',
      type: 'referral_nudge',
      category: 'referral',
      rotisserieId: 'system_referral',
      dedupeKey: `ref_nudge_w${weekNumber}`,
      deepLink: 'perfil#indique-e-ganhe-section',
      isTransactional: false,
      variables: { nome: firstName },
    });
  }

  if (writes.length > 0 || !settingsExisted) {
    const updatedSettings: StoredNotificationSettings = {
      ...settings,
      recentTemplateIds,
      recentDedupeKeys,
      dailyBehavioralDateKey: todayDateKey,
      dailyBehavioralCount: behavioralCount,
    };
    writes.push(buildSettingsWrite(caller.uid, updatedSettings, settingsExisted));
    await fsCommitWrites(writes, caller.idToken);
  }

  return {
    status: 200,
    body: {
      ok: true,
      createdCount: createdNotifications.length,
      created: createdNotifications,
    },
  };
}

async function handleTrigger(
  caller: VerifiedCaller,
  rawBody: Record<string, unknown>,
): Promise<NotificationApiResult> {
  const triggerType = typeof rawBody.triggerType === 'string' ? rawBody.triggerType.trim() : '';
  const { settings, settingsExisted, mergedTemplates } =
    await loadUserSettingsAndTemplates(caller);

  const now = new Date();
  const { dateKey: todayDateKey } = getLocalClockInTimezone(now, settings.timezone);
  const deferredUntilMs = settings.quietHoursEnabled
    ? computeQuietHoursEndMs(now, settings.quietHoursStart, settings.quietHoursEnd, settings.timezone)
    : 0;
  const firstName = getFirstName(caller.displayName);
  const recentTemplateIds = [...settings.recentTemplateIds];
  const recentDedupeKeys = [...settings.recentDedupeKeys];

  if (triggerType === 'test_preview') {
    const eventKey =
      typeof rawBody.eventKey === 'string' && rawBody.eventKey.trim()
        ? rawBody.eventKey.trim()
        : 'workout_reminder';
    const rendered = selectDynamicTemplate({
      eventKey,
      personality: settings.personality,
      variables: {
        nome: firstName,
        amigo: 'Lucas',
        pontos: 14,
        sequencia: 5,
        treino: 'Treino A — Peito e Tríceps',
        conquista: 'Mês de Ferro',
        nivel: 'Atleta Veterano',
      },
      recentTemplateIds,
      templates: mergedTemplates,
    });
    if (!rendered) {
      return { status: 400, body: { error: 'Nenhuma frase ativa encontrada para este teste.' } };
    }

    recentTemplateIds.unshift(rendered.templateId);
    if (recentTemplateIds.length > 20) recentTemplateIds.length = 20;

    const notifId = `ntf_test_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const writes: FirestoreWrite[] = [
      buildRichNotificationWrite({
        notificationId: notifId,
        userId: caller.uid,
        actorId: caller.uid,
        rotisserieId: 'system_preview',
        type: 'workout_reminder',
        category: rendered.category,
        eventKey: rendered.eventKey,
        tone: rendered.tone,
        templateId: rendered.templateId,
        dedupeKey: `test_${Date.now()}`,
        deepLink: 'perfil#notificacoes-section',
        isTransactional: true,
        deferredUntilMs: 0,
        title: rendered.title,
        body: rendered.body,
      }),
      buildSettingsWrite(
        caller.uid,
        {
          ...settings,
          recentTemplateIds,
        },
        settingsExisted,
      ),
    ];

    await fsCommitWrites(writes, caller.idToken);
    return {
      status: 200,
      body: {
        ok: true,
        notification: {
          id: notifId,
          ...rendered,
        },
      },
    };
  }

  if (triggerType === 'workout_completed') {
    const workoutTitle =
      typeof rawBody.workoutTitle === 'string' && rawBody.workoutTitle.trim()
        ? rawBody.workoutTitle.trim().slice(0, 60)
        : 'de hoje';
    const countsForFoguinho = Boolean(rawBody.countsForFoguinho);
    const foguinhoPoints = Math.max(0, Number(rawBody.foguinhoPoints ?? 0) || 0);
    const streakDays = Math.max(0, Number(rawBody.streakDays ?? 0) || 0);
    const leveledUp = Boolean(rawBody.leveledUp);
    const levelName =
      typeof rawBody.levelName === 'string' && rawBody.levelName.trim()
        ? rawBody.levelName.trim().slice(0, 40)
        : '';
    const newAchievementTitle =
      typeof rawBody.newAchievementTitle === 'string' && rawBody.newAchievementTitle.trim()
        ? rawBody.newAchievementTitle.trim().slice(0, 60)
        : '';
    const isPersonalRecord = Boolean(rawBody.isPersonalRecord);
    const returnedAfterAbsence = Boolean(rawBody.returnedAfterAbsence);
    const friendIds = Array.isArray(rawBody.friendIds)
      ? Array.from(
          new Set(
            rawBody.friendIds
              .map((v) => String(v || '').trim())
              .filter((uid) => uid !== caller.uid && ID_REGEX.test(uid)),
          ),
        ).slice(0, 15)
      : [];

    const selfWrites: FirestoreWrite[] = [];

    if (isCategoryEnabled(settings, 'foguinho_achievement')) {
      let eventKey = 'foguinho_earned';
      if (leveledUp && levelName) {
        eventKey = 'level_up';
      } else if (newAchievementTitle) {
        eventKey = 'achievement_unlocked';
      } else if (isPersonalRecord) {
        eventKey = 'personal_record';
      }

      const dedupeKey = `wc_${todayDateKey}_${eventKey}`;
      if (countsForFoguinho || leveledUp || newAchievementTitle || isPersonalRecord) {
        if (!recentDedupeKeys.includes(dedupeKey)) {
          const rendered = selectDynamicTemplate({
            eventKey,
            personality: settings.personality,
            variables: {
              nome: firstName,
              treino: workoutTitle,
              pontos: foguinhoPoints,
              sequencia: streakDays,
              nivel: levelName,
              conquista: newAchievementTitle,
            },
            recentTemplateIds,
            templates: mergedTemplates,
          });
          if (rendered) {
            selfWrites.push(
              buildRichNotificationWrite({
                userId: caller.uid,
                actorId: caller.uid,
                rotisserieId: 'system_foguinho',
                type: 'foguinho_achievement',
                category: 'foguinho_achievement',
                eventKey: rendered.eventKey,
                tone: rendered.tone,
                templateId: rendered.templateId,
                dedupeKey,
                deepLink: 'evolucao',
                isTransactional: true,
                deferredUntilMs,
                title: rendered.title,
                body: rendered.body,
              }),
            );
            recentTemplateIds.unshift(rendered.templateId);
            if (recentTemplateIds.length > 20) recentTemplateIds.length = 20;
            recentDedupeKeys.unshift(dedupeKey);
            if (recentDedupeKeys.length > 40) recentDedupeKeys.length = 40;
          }
        }
      }
    }

    const updatedSettings: StoredNotificationSettings = {
      ...settings,
      recentTemplateIds,
      recentDedupeKeys,
      lastReturnDateKey: returnedAfterAbsence ? todayDateKey : settings.lastReturnDateKey,
    };
    selfWrites.push(buildSettingsWrite(caller.uid, updatedSettings, settingsExisted));
    await fsCommitWrites(selfWrites, caller.idToken);

    // Fan-out friend activity notifications (best-effort per friend so one invalid friendship never blocks others)
    let friendsNotified = 0;
    for (const friendUid of friendIds) {
      const rendered = selectDynamicTemplate({
        eventKey: 'friend_workout',
        personality: 'equilibrado',
        variables: {
          amigo: firstName,
          treino: workoutTitle,
        },
        templates: DEFAULT_NOTIFICATION_TEMPLATES,
      });
      if (!rendered) continue;

      // Deterministic ID per caller+day prevents spamming the same friend twice in one day
      const deterministicId = `fw_${todayDateKey.replace(/-/g, '')}_${caller.uid.slice(0, 16)}`;
      try {
        await fsCommitWrites(
          [
            buildRichNotificationWrite({
              notificationId: deterministicId,
              userId: friendUid,
              actorId: caller.uid,
              rotisserieId: `friend_${caller.uid}`,
              type: 'friend_activity',
              category: 'friend_activity',
              eventKey: 'friend_workout',
              tone: rendered.tone,
              templateId: rendered.templateId,
              dedupeKey: deterministicId,
              deepLink: 'perfil#amigos-section',
              isTransactional: false,
              deferredUntilMs: 0,
              title: rendered.title,
              body: rendered.body,
            }),
          ],
          caller.idToken,
        );
        friendsNotified += 1;
      } catch {
        // Already notified today or friendship not active — silently skip
      }
    }

    return {
      status: 200,
      body: {
        ok: true,
        friendsNotified,
      },
    };
  }

  return { status: 400, body: { error: 'Tipo de gatilho de notificação não suportado.' } };
}

export async function handleNotificationRequest(
  action: string,
  authHeader: string | undefined,
  rawBody: Record<string, unknown>,
): Promise<NotificationApiResult> {
  const caller = await verifyBearerToken(authHeader);
  if (!caller) {
    return { status: 401, body: { error: 'Sessão inválida. Faça login novamente.' } };
  }
  if (!caller.emailVerified) {
    return {
      status: 403,
      body: { error: 'Confirme seu e-mail para personalizar e receber notificações.' },
    };
  }

  try {
    switch (action) {
      case 'get-config':
        return await handleGetConfig(caller);
      case 'save-settings':
        return await handleSaveSettings(caller, rawBody);
      case 'save-template':
        return await handleSaveTemplate(caller, rawBody);
      case 'delete-template':
        return await handleDeleteTemplate(caller, rawBody);
      case 'evaluate':
        return await handleEvaluate(caller, rawBody);
      case 'trigger':
        return await handleTrigger(caller, rawBody);
      default:
        return { status: 404, body: { error: 'Ação de notificação não encontrada.' } };
    }
  } catch (err) {
    if (err instanceof FirestoreRestError) {
      console.error('[NotificationEngine FirestoreRestError]', action, err.status, err.message);
      if (err.status === 403) {
        return { status: 403, body: { error: 'Sem permissão para atualizar notificações.' } };
      }
      return {
        status: 500,
        body: { error: 'Não foi possível processar suas notificações agora. Tente novamente.' },
      };
    }
    console.error('[NotificationEngine Error]', action, err);
    return { status: 500, body: { error: 'Erro interno no sistema de notificações.' } };
  }
}
