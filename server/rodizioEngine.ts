import crypto from 'node:crypto';
import {
  buildCreateWrite,
  buildPatchWrite,
  docResourceName,
  FirestoreDoubleValue,
  FirestoreRestError,
  FirestoreTimestampValue,
  FirestoreWrite,
  fsCommitWrites,
  fsGetDoc,
  fsListCollection,
  fsRunQuery,
  VerifiedCaller,
  verifyBearerToken,
} from './firestoreRest.ts';
import { selectDynamicTemplate } from './notificationCatalog.ts';

export const RODIZIO_MAX_PARTICIPANTS = 6;
export const RODIZIO_MIN_PARTICIPANTS_FOR_POINTS = 2;
export const RODIZIO_CHECKIN_RADIUS_METERS = 100;
export const RODIZIO_CHECKIN_EARLY_MINUTES = 15;
export const RODIZIO_CHECKIN_LATE_MINUTES = 30;
export const RODIZIO_OVERLAP_MINUTES = 90;
export const RODIZIO_DEFAULT_TIMEZONE = 'America/Sao_Paulo';

export interface RodizioResponse {
  status: number;
  body: Record<string, unknown>;
}

interface RawRotisserie {
  creatorId: string;
  creatorName: string;
  title: string;
  locationName: string;
  address: string;
  placeId?: string;
  latitude: number;
  longitude: number;
  scheduledAt: string;
  scheduledAtMs: number;
  dateKey: string;
  timezone: string;
  status: 'scheduled' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';
  inviteToken: string;
  maxParticipants: number;
  memberIds: string[];
  confirmedIds: string[];
  checkedInIds: string[];
  validCheckinsCount: number;
  pointsPerParticipant: number;
  rewardsDistributed: boolean;
}

interface RawRotisserieMember {
  rotisserieId: string;
  userId: string;
  displayName: string;
  avatarUrl: string;
  role: 'creator' | 'guest';
  invitationStatus: 'pending' | 'accepted' | 'declined' | 'left';
  invitedVia: 'app' | 'link';
  checkedIn: boolean;
  checkedInAtMs: number;
  joinedAtMs: number;
}

interface RawRotisserieInvite {
  rotisserieId: string;
  creatorId: string;
  creatorName: string;
  title: string;
  locationName: string;
  address: string;
  latitude: number;
  longitude: number;
  scheduledAtMs: number;
  dateKey: string;
  timezone: string;
  status: 'scheduled' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';
  confirmedCount: number;
  maxParticipants: number;
}

// --- Pure Domain Helpers (Exported for Unit Testing) ---

export function calculateHaversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000; // Earth mean radius in meters
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function validateCheckinWindow(
  nowMs: number,
  scheduledAtMs: number,
): { ok: true } | { ok: false; code: 'TOO_EARLY' | 'WINDOW_CLOSED'; minutesUntilOpen?: number } {
  const openMs = scheduledAtMs - RODIZIO_CHECKIN_EARLY_MINUTES * 60 * 1000;
  const closeMs = scheduledAtMs + RODIZIO_CHECKIN_LATE_MINUTES * 60 * 1000;
  if (nowMs < openMs) {
    return {
      ok: false,
      code: 'TOO_EARLY',
      minutesUntilOpen: Math.ceil((openMs - nowMs) / 60000),
    };
  }
  if (nowMs > closeMs) {
    return {
      ok: false,
      code: 'WINDOW_CLOSED',
    };
  }
  return { ok: true };
}

export function validateAntiSpoofing(input: {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  clientTimestampMs?: number;
  nowMs: number;
}): { ok: true } | { ok: false; code: string; message: string } {
  const { latitude, longitude, accuracyMeters, clientTimestampMs, nowMs } = input;
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180 ||
    (latitude === 0 && longitude === 0)
  ) {
    return {
      ok: false,
      code: 'LOCATION_UNAVAILABLE',
      message: 'Coordenadas de GPS inválidas ou indisponíveis. Ative a localização de alta precisão.',
    };
  }

  if (!Number.isFinite(accuracyMeters) || accuracyMeters < 0) {
    return {
      ok: false,
      code: 'SUSPICIOUS_LOCATION',
      message: 'Leitura de GPS inconsistente. Tente novamente com o GPS do aparelho ativado.',
    };
  }

  if (accuracyMeters > 250) {
    return {
      ok: false,
      code: 'LOW_GPS_ACCURACY',
      message: `Precisão do GPS muito baixa (${Math.round(accuracyMeters)} m). Aguarde o sinal estabilizar perto do local.`,
    };
  }

  // Flag implausible synthetic exact integer coordinates or stale timestamps
  if (clientTimestampMs !== undefined && Number.isFinite(clientTimestampMs)) {
    const driftMs = nowMs - clientTimestampMs;
    if (driftMs > 5 * 60 * 1000 || driftMs < -2 * 60 * 1000) {
      return {
        ok: false,
        code: 'STALE_LOCATION',
        message: 'A localização obtida expirou. Clique novamente em "Fazer check-in" para atualizar o GPS.',
      };
    }
  }

  return { ok: true };
}

export function computeFoguinhoPoints(validCheckinsCount: number): number {
  const count = Math.floor(validCheckinsCount);
  if (count < RODIZIO_MIN_PARTICIPANTS_FOR_POINTS) return 0;
  return Math.min(RODIZIO_MAX_PARTICIPANTS, count);
}

export function toLocalDateKey(ms: number, timezone = RODIZIO_DEFAULT_TIMEZONE): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const formatted = formatter.format(new Date(ms));
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
      return formatted;
    }
  } catch {
    // Fallback to America/Sao_Paulo UTC-3 offset
  }
  const offsetMs = ms - 3 * 60 * 60 * 1000;
  return new Date(offsetMs).toISOString().slice(0, 10);
}

export function hasSimultaneousConflict(
  targetScheduledAtMs: number,
  events: { id: string; scheduledAtMs: number; status: string }[],
  excludeId?: string,
): { id: string; scheduledAtMs: number } | null {
  const overlapMs = RODIZIO_OVERLAP_MINUTES * 60 * 1000;
  for (const ev of events) {
    if (excludeId && ev.id === excludeId) continue;
    if (ev.status === 'cancelled' || ev.status === 'completed') continue;
    if (Math.abs(ev.scheduledAtMs - targetScheduledAtMs) < overlapMs) {
      return ev;
    }
  }
  return null;
}

function isValidId(val: unknown): val is string {
  return typeof val === 'string' && val.length >= 1 && val.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(val);
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function randomId(prefix: string, bytes = 9): string {
  return `${prefix}_${crypto.randomBytes(bytes).toString('base64url')}`;
}

function randomInviteToken(): string {
  return crypto.randomBytes(18).toString('base64url');
}

function buildAuditWrite(rotisserieId: string, actorId: string, action: string, summary: string): FirestoreWrite {
  return buildCreateWrite(
    `rotisserieAuditLogs/${randomId('aud', 10)}`,
    {
      rotisserieId,
      actorId,
      action,
      summary: summary.slice(0, 240),
    },
    ['createdAt'],
  );
}

const RODIZIO_EVENT_KEY_MAP: Record<
  'invite' | 'accepted' | 'declined' | 'time_changed' | 'location_changed' | 'cancelled' | 'reminder' | 'reward',
  string
> = {
  invite: 'rodizio_invite',
  accepted: 'rodizio_accepted',
  declined: 'rodizio_declined',
  time_changed: 'rodizio_updated',
  location_changed: 'rodizio_updated',
  cancelled: 'rodizio_cancelled',
  reminder: 'rodizio_reminder',
  reward: 'rodizio_reward',
};

function buildNotificationWrite(params: {
  userId: string;
  actorId: string;
  rotisserieId: string;
  type:
    | 'invite'
    | 'accepted'
    | 'declined'
    | 'time_changed'
    | 'location_changed'
    | 'cancelled'
    | 'reminder'
    | 'reward';
  title: string;
  body: string;
}): FirestoreWrite {
  const eventKey = RODIZIO_EVENT_KEY_MAP[params.type] || 'rodizio_updated';
  const rendered = selectDynamicTemplate({
    eventKey,
    personality: 'equilibrado',
    variables: { treino: params.title },
  });

  // Preserve exact operational details (address, time, points) while adding ForjaFit personality
  const enrichedBody =
    params.type === 'invite' && !params.body.includes('Sofrer acompanhado')
      ? `${params.body} Sofrer acompanhado é melhor!`
      : params.type === 'reward' && !params.body.includes('foguinho não cai do céu')
        ? `${params.body} O foguinho não cai do céu, mas quase!`
        : params.body;

  return buildCreateWrite(
    `users/${params.userId}/notifications/${randomId('ntf', 10)}`,
    {
      userId: params.userId,
      actorId: params.actorId,
      rotisserieId: params.rotisserieId,
      type: params.type,
      category: 'rodizio',
      eventKey,
      tone: rendered?.tone ?? 'divertido',
      templateId: rendered?.templateId ?? `rod_${params.type}`,
      deepLink: `rodizio:${params.rotisserieId}`,
      isTransactional: true,
      deferredUntilMs: 0,
      title: params.title.slice(0, 100),
      body: enrichedBody.slice(0, 300),
      read: false,
    },
    ['createdAt'],
  );
}

function formatDateTimePtBr(ms: number, timezone = RODIZIO_DEFAULT_TIMEZONE): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: timezone,
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
  }
}

async function getCallerProfileName(caller: VerifiedCaller): Promise<string> {
  try {
    const profile = await fsGetDoc<{ displayName?: string }>(
      `users/${caller.uid}`,
      caller.idToken,
    );
    if (profile?.data?.displayName) {
      return sanitizeText(profile.data.displayName, 40) || caller.displayName;
    }
  } catch {
    // Fallback to auth token displayName
  }
  return caller.displayName;
}

async function getUserRotisseries(uid: string, idToken: string): Promise<{ id: string; data: RawRotisserie }[]> {
  return fsRunQuery<RawRotisserie>(
    {
      from: [{ collectionId: 'rotisseries' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'memberIds' },
          op: 'ARRAY_CONTAINS',
          value: { stringValue: uid },
        },
      },
      limit: 50,
    },
    idToken,
  );
}

async function hasDailyClaim(uid: string, dateKey: string, idToken: string): Promise<boolean> {
  const claim = await fsGetDoc(`rotisserieDailyClaims/${uid}_${dateKey}`, idToken);
  return Boolean(claim);
}

// --- Action Handlers ---

async function handleCreate(caller: VerifiedCaller, body: Record<string, unknown>): Promise<RodizioResponse> {
  const rawTitle = sanitizeText(body.title, 80);
  const locationName = sanitizeText(body.locationName, 120);
  const address = sanitizeText(body.address, 240);
  const placeId = sanitizeText(body.placeId, 180);
  const latitude = Number(body.latitude);
  const longitude = Number(body.longitude);
  const scheduledAtMs = Math.round(Number(body.scheduledAtMs));
  const timezone = sanitizeText(body.timezone, 64) || RODIZIO_DEFAULT_TIMEZONE;
  const rawInvitedIds = Array.isArray(body.invitedFriendIds) ? body.invitedFriendIds : [];

  if (locationName.length < 2 || address.length < 2) {
    return { status: 400, body: { error: 'Selecione um local válido no mapa antes de confirmar.' } };
  }
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180 ||
    (latitude === 0 && longitude === 0)
  ) {
    return { status: 400, body: { error: 'Coordenadas geográficas do local inválidas.' } };
  }
  const nowMs = Date.now();
  if (!Number.isFinite(scheduledAtMs) || scheduledAtMs < nowMs + 60 * 1000) {
    return {
      status: 400,
      body: { error: 'Escolha uma data e horário futuros para agendar o Rodízio.' },
    };
  }
  if (scheduledAtMs > nowMs + 180 * 24 * 60 * 60 * 1000) {
    return {
      status: 400,
      body: { error: 'O Rodízio pode ser agendado com no máximo 180 dias de antecedência.' },
    };
  }

  const invitedFriendIds = Array.from(
    new Set(
      rawInvitedIds
        .filter((id): id is string => isValidId(id) && id !== caller.uid)
        .slice(0, RODIZIO_MAX_PARTICIPANTS - 1),
    ),
  );

  const dateKey = toLocalDateKey(scheduledAtMs, timezone);

  // Enforce daily limit & simultaneous conflict on backend
  const [alreadyClaimed, userEvents, creatorName] = await Promise.all([
    hasDailyClaim(caller.uid, dateKey, caller.idToken),
    getUserRotisseries(caller.uid, caller.idToken),
    getCallerProfileName(caller),
  ]);

  if (alreadyClaimed) {
    return {
      status: 409,
      body: {
        code: 'DAILY_LIMIT_REACHED',
        error: 'Você já recebeu pontos de Rodízio nessa data. Cada atleta pode pontuar em apenas 1 Rodízio por dia.',
      },
    };
  }

  const confirmedEvents = userEvents
    .filter((ev) => ev.data.confirmedIds.includes(caller.uid))
    .map((ev) => ({ id: ev.id, scheduledAtMs: ev.data.scheduledAtMs, status: ev.data.status }));
  const conflict = hasSimultaneousConflict(scheduledAtMs, confirmedEvents);
  if (conflict) {
    return {
      status: 409,
      body: {
        code: 'TIME_CONFLICT',
        error: 'Você já está confirmado em outro Rodízio nesse horário. Escolha um horário com pelo menos 90 minutos de diferença.',
      },
    };
  }

  // Verify invited friends exist and fetch their display names
  const invitedFriends: { uid: string; displayName: string }[] = [];
  for (const friendUid of invitedFriendIds) {
    const pairId = caller.uid < friendUid ? `${caller.uid}_${friendUid}` : `${friendUid}_${caller.uid}`;
    const friendship = await fsGetDoc<{ status?: string; requesterId?: string; requesterName?: string; recipientName?: string }>(
      `friendships/${pairId}`,
      caller.idToken,
    );
    if (!friendship || friendship.data.status !== 'accepted') {
      continue;
    }
    const friendName =
      friendship.data.requesterId === friendUid
        ? sanitizeText(friendship.data.requesterName, 40)
        : sanitizeText(friendship.data.recipientName, 40);
    invitedFriends.push({
      uid: friendUid,
      displayName: friendName || 'Atleta',
    });
  }

  const rotisserieId = randomId('rod', 10);
  const inviteToken = randomInviteToken();
  const title = rawTitle.length >= 2 ? rawTitle : `Rodízio • ${locationName}`.slice(0, 80);
  const memberIds = [caller.uid, ...invitedFriends.map((f) => f.uid)];
  const scheduledIso = new Date(scheduledAtMs).toISOString();

  const writes: FirestoreWrite[] = [];

  writes.push(
    buildCreateWrite(
      `rotisseries/${rotisserieId}`,
      {
        creatorId: caller.uid,
        creatorName,
        title,
        locationName,
        address,
        placeId,
        latitude: new FirestoreDoubleValue(latitude),
        longitude: new FirestoreDoubleValue(longitude),
        scheduledAt: new FirestoreTimestampValue(scheduledIso),
        scheduledAtMs,
        dateKey,
        timezone,
        status: 'scheduled',
        inviteToken,
        maxParticipants: RODIZIO_MAX_PARTICIPANTS,
        memberIds,
        confirmedIds: [caller.uid],
        checkedInIds: [],
        validCheckinsCount: 0,
        pointsPerParticipant: 0,
        rewardsDistributed: false,
      },
      ['createdAt', 'updatedAt'],
    ),
  );

  // Creator member row
  writes.push(
    buildCreateWrite(
      `rotisseries/${rotisserieId}/members/${caller.uid}`,
      {
        rotisserieId,
        userId: caller.uid,
        displayName: creatorName,
        avatarUrl: '',
        role: 'creator',
        invitationStatus: 'accepted',
        invitedVia: 'app',
        checkedIn: false,
        checkedInAtMs: 0,
        joinedAtMs: nowMs,
      },
      ['createdAt', 'updatedAt'],
    ),
  );

  // Invited friends rows & notifications
  const whenLabel = formatDateTimePtBr(scheduledAtMs, timezone);
  for (const friend of invitedFriends) {
    writes.push(
      buildCreateWrite(
        `rotisseries/${rotisserieId}/members/${friend.uid}`,
        {
          rotisserieId,
          userId: friend.uid,
          displayName: friend.displayName,
          avatarUrl: '',
          role: 'guest',
          invitationStatus: 'pending',
          invitedVia: 'app',
          checkedIn: false,
          checkedInAtMs: 0,
          joinedAtMs: 0,
        },
        ['createdAt', 'updatedAt'],
      ),
    );
    writes.push(
      buildNotificationWrite({
        userId: friend.uid,
        actorId: caller.uid,
        rotisserieId,
        type: 'invite',
        title: `Convite para Rodízio: ${title}`,
        body: `${creatorName} convidou você para treinar em ${locationName} (${whenLabel}).`,
      }),
    );
  }

  // Invite link lookup doc
  writes.push(
    buildCreateWrite(
      `rotisserieInvites/${inviteToken}`,
      {
        rotisserieId,
        creatorId: caller.uid,
        creatorName,
        title,
        locationName,
        address,
        latitude: new FirestoreDoubleValue(latitude),
        longitude: new FirestoreDoubleValue(longitude),
        scheduledAtMs,
        dateKey,
        timezone,
        status: 'scheduled',
        confirmedCount: 1,
        maxParticipants: RODIZIO_MAX_PARTICIPANTS,
      },
      ['updatedAt'],
    ),
  );

  writes.push(
    buildAuditWrite(
      rotisserieId,
      caller.uid,
      'create',
      `Rodízio criado em ${locationName} com ${invitedFriends.length} convite(s).`,
    ),
  );

  await fsCommitWrites(writes, caller.idToken);

  return {
    status: 201,
    body: {
      rotisserieId,
      inviteToken,
      title,
      dateKey,
      scheduledAtMs,
      invitedCount: invitedFriends.length,
    },
  };
}

async function handleUpdate(caller: VerifiedCaller, body: Record<string, unknown>): Promise<RodizioResponse> {
  const rotisserieId = body.rotisserieId;
  if (!isValidId(rotisserieId)) {
    return { status: 400, body: { error: 'Identificador do Rodízio inválido.' } };
  }

  const existingDoc = await fsGetDoc<RawRotisserie>(`rotisseries/${rotisserieId}`, caller.idToken);
  if (!existingDoc) {
    return { status: 404, body: { error: 'Rodízio não encontrado.' } };
  }
  const existing = existingDoc.data;

  if (existing.creatorId !== caller.uid) {
    return { status: 403, body: { error: 'Apenas o organizador pode editar este Rodízio.' } };
  }
  if (existing.status !== 'scheduled' && existing.status !== 'confirmed') {
    return { status: 409, body: { error: 'Não é possível editar um Rodízio que já começou ou foi encerrado.' } };
  }
  const nowMs = Date.now();
  if (nowMs >= existing.scheduledAtMs) {
    return { status: 409, body: { error: 'Alterações são bloqueadas após o início do Rodízio.' } };
  }

  const title = sanitizeText(body.title, 80) || existing.title;
  const locationName = sanitizeText(body.locationName, 120) || existing.locationName;
  const address = sanitizeText(body.address, 240) || existing.address;
  const placeId = body.placeId !== undefined ? sanitizeText(body.placeId, 180) : existing.placeId || '';
  const latitude = body.latitude !== undefined ? Number(body.latitude) : existing.latitude;
  const longitude = body.longitude !== undefined ? Number(body.longitude) : existing.longitude;
  const scheduledAtMs =
    body.scheduledAtMs !== undefined ? Math.round(Number(body.scheduledAtMs)) : existing.scheduledAtMs;
  const timezone = sanitizeText(body.timezone, 64) || existing.timezone || RODIZIO_DEFAULT_TIMEZONE;

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180 ||
    (latitude === 0 && longitude === 0)
  ) {
    return { status: 400, body: { error: 'Coordenadas geográficas inválidas.' } };
  }
  if (!Number.isFinite(scheduledAtMs) || scheduledAtMs < nowMs + 60 * 1000) {
    return { status: 400, body: { error: 'Escolha um horário futuro válido.' } };
  }

  const dateKey = toLocalDateKey(scheduledAtMs, timezone);
  const timeChanged = scheduledAtMs !== existing.scheduledAtMs;
  const locationChanged =
    locationName !== existing.locationName ||
    address !== existing.address ||
    Math.abs(latitude - existing.latitude) > 0.0001 ||
    Math.abs(longitude - existing.longitude) > 0.0001;

  if (timeChanged) {
    const [alreadyClaimed, userEvents] = await Promise.all([
      hasDailyClaim(caller.uid, dateKey, caller.idToken),
      getUserRotisseries(caller.uid, caller.idToken),
    ]);
    if (alreadyClaimed) {
      return {
        status: 409,
        body: { error: 'Você já pontuou em outro Rodízio nessa data.' },
      };
    }
    const conflict = hasSimultaneousConflict(
      scheduledAtMs,
      userEvents
        .filter((ev) => ev.data.confirmedIds.includes(caller.uid))
        .map((ev) => ({ id: ev.id, scheduledAtMs: ev.data.scheduledAtMs, status: ev.data.status })),
      rotisserieId,
    );
    if (conflict) {
      return {
        status: 409,
        body: { error: 'O novo horário conflita com outro Rodízio em que você está confirmado.' },
      };
    }
  }

  const writes: FirestoreWrite[] = [
    buildPatchWrite(
      `rotisseries/${rotisserieId}`,
      {
        title,
        locationName,
        address,
        placeId,
        latitude: new FirestoreDoubleValue(latitude),
        longitude: new FirestoreDoubleValue(longitude),
        scheduledAt: new FirestoreTimestampValue(new Date(scheduledAtMs).toISOString()),
        scheduledAtMs,
        dateKey,
        timezone,
      },
      ['updatedAt'],
    ),
    buildPatchWrite(
      `rotisserieInvites/${existing.inviteToken}`,
      {
        title,
        locationName,
        address,
        latitude: new FirestoreDoubleValue(latitude),
        longitude: new FirestoreDoubleValue(longitude),
        scheduledAtMs,
        dateKey,
        timezone,
      },
      ['updatedAt'],
    ),
  ];

  const otherMembers = existing.memberIds.filter((uid) => uid !== caller.uid);
  const whenLabel = formatDateTimePtBr(scheduledAtMs, timezone);
  if (timeChanged || locationChanged) {
    const notifType = timeChanged ? 'time_changed' : 'location_changed';
    const notifTitle = timeChanged
      ? `Horário alterado: ${title}`
      : `Local alterado: ${title}`;
    const notifBody =
      timeChanged && locationChanged
        ? `Novo horário (${whenLabel}) e novo local: ${locationName}.`
        : timeChanged
          ? `O encontro foi remarcado para ${whenLabel}.`
          : `O local do treino mudou para ${locationName}.`;

    for (const memberUid of otherMembers) {
      writes.push(
        buildNotificationWrite({
          userId: memberUid,
          actorId: caller.uid,
          rotisserieId,
          type: notifType,
          title: notifTitle,
          body: notifBody,
        }),
      );
    }
  }

  writes.push(
    buildAuditWrite(
      rotisserieId,
      caller.uid,
      'update',
      `Organizador atualizou o Rodízio (horário=${timeChanged}, local=${locationChanged}).`,
    ),
  );

  await fsCommitWrites(writes, caller.idToken);
  return { status: 200, body: { ok: true, rotisserieId, timeChanged, locationChanged } };
}

async function handleCancel(caller: VerifiedCaller, body: Record<string, unknown>): Promise<RodizioResponse> {
  const rotisserieId = body.rotisserieId;
  if (!isValidId(rotisserieId)) {
    return { status: 400, body: { error: 'Identificador do Rodízio inválido.' } };
  }

  const existingDoc = await fsGetDoc<RawRotisserie>(`rotisseries/${rotisserieId}`, caller.idToken);
  if (!existingDoc) {
    return { status: 404, body: { error: 'Rodízio não encontrado.' } };
  }
  const existing = existingDoc.data;
  if (existing.creatorId !== caller.uid) {
    return { status: 403, body: { error: 'Apenas o organizador pode cancelar este Rodízio.' } };
  }
  if (existing.status === 'completed' || existing.status === 'cancelled') {
    return { status: 409, body: { error: 'Este Rodízio já foi encerrado ou cancelado.' } };
  }

  const writes: FirestoreWrite[] = [
    buildPatchWrite(`rotisseries/${rotisserieId}`, { status: 'cancelled' }, ['updatedAt']),
    buildPatchWrite(`rotisserieInvites/${existing.inviteToken}`, { status: 'cancelled' }, ['updatedAt']),
  ];

  for (const memberUid of existing.memberIds) {
    if (memberUid === caller.uid) continue;
    writes.push(
      buildNotificationWrite({
        userId: memberUid,
        actorId: caller.uid,
        rotisserieId,
        type: 'cancelled',
        title: `Rodízio cancelado: ${existing.title}`,
        body: `${existing.creatorName} cancelou o treino agendado em ${existing.locationName}.`,
      }),
    );
  }

  writes.push(buildAuditWrite(rotisserieId, caller.uid, 'cancel', 'Rodízio cancelado pelo organizador.'));
  await fsCommitWrites(writes, caller.idToken);
  return { status: 200, body: { ok: true, rotisserieId, status: 'cancelled' } };
}

async function handleInviteFriends(caller: VerifiedCaller, body: Record<string, unknown>): Promise<RodizioResponse> {
  const rotisserieId = body.rotisserieId;
  const rawFriendIds = Array.isArray(body.friendIds) ? body.friendIds : [];
  if (!isValidId(rotisserieId)) {
    return { status: 400, body: { error: 'Identificador do Rodízio inválido.' } };
  }

  const existingDoc = await fsGetDoc<RawRotisserie>(`rotisseries/${rotisserieId}`, caller.idToken);
  if (!existingDoc) {
    return { status: 404, body: { error: 'Rodízio não encontrado.' } };
  }
  const existing = existingDoc.data;
  if (existing.creatorId !== caller.uid) {
    return { status: 403, body: { error: 'Apenas o organizador pode enviar novos convites.' } };
  }
  if (existing.status !== 'scheduled' && existing.status !== 'confirmed') {
    return { status: 409, body: { error: 'Não é possível convidar após o início ou encerramento.' } };
  }
  if (Date.now() >= existing.scheduledAtMs) {
    return { status: 409, body: { error: 'O horário de início do Rodízio já chegou.' } };
  }
  if (existing.confirmedIds.length >= RODIZIO_MAX_PARTICIPANTS) {
    return { status: 409, body: { error: 'Todas as 6 vagas deste Rodízio já estão ocupadas.' } };
  }

  const candidateIds = Array.from(
    new Set(
      rawFriendIds.filter(
        (id): id is string =>
          isValidId(id) &&
          id !== caller.uid &&
          !existing.memberIds.includes(id) &&
          !existing.confirmedIds.includes(id),
      ),
    ),
  ).slice(0, Math.max(0, 24 - existing.memberIds.length));

  const newFriends: { uid: string; displayName: string }[] = [];
  for (const friendUid of candidateIds) {
    const pairId = caller.uid < friendUid ? `${caller.uid}_${friendUid}` : `${friendUid}_${caller.uid}`;
    const [friendship, existingMember] = await Promise.all([
      fsGetDoc<{ status?: string; requesterId?: string; requesterName?: string; recipientName?: string }>(
        `friendships/${pairId}`,
        caller.idToken,
      ),
      fsGetDoc<RawRotisserieMember>(
        `rotisseries/${rotisserieId}/members/${friendUid}`,
        caller.idToken,
      ),
    ]);
    if (!friendship || friendship.data.status !== 'accepted' || existingMember) continue;
    const friendName =
      friendship.data.requesterId === friendUid
        ? sanitizeText(friendship.data.requesterName, 40)
        : sanitizeText(friendship.data.recipientName, 40);
    newFriends.push({ uid: friendUid, displayName: friendName || 'Atleta' });
  }

  if (newFriends.length === 0) {
    return { status: 400, body: { error: 'Nenhum amigo elegível selecionado para convite.' } };
  }

  const nextMemberIds = [...existing.memberIds, ...newFriends.map((f) => f.uid)];
  const whenLabel = formatDateTimePtBr(existing.scheduledAtMs, existing.timezone);
  const writes: FirestoreWrite[] = [
    buildPatchWrite(`rotisseries/${rotisserieId}`, { memberIds: nextMemberIds }, ['updatedAt']),
  ];

  for (const friend of newFriends) {
    writes.push(
      buildCreateWrite(
        `rotisseries/${rotisserieId}/members/${friend.uid}`,
        {
          rotisserieId,
          userId: friend.uid,
          displayName: friend.displayName,
          avatarUrl: '',
          role: 'guest',
          invitationStatus: 'pending',
          invitedVia: 'app',
          checkedIn: false,
          checkedInAtMs: 0,
          joinedAtMs: 0,
        },
        ['createdAt', 'updatedAt'],
      ),
    );
    writes.push(
      buildNotificationWrite({
        userId: friend.uid,
        actorId: caller.uid,
        rotisserieId,
        type: 'invite',
        title: `Convite para Rodízio: ${existing.title}`,
        body: `${existing.creatorName} convidou você para treinar em ${existing.locationName} (${whenLabel}).`,
      }),
    );
  }

  writes.push(
    buildAuditWrite(rotisserieId, caller.uid, 'invite', `${newFriends.length} amigo(s) convidado(s).`),
  );

  await fsCommitWrites(writes, caller.idToken);
  return { status: 200, body: { ok: true, invitedCount: newFriends.length } };
}

async function handleResolveToken(caller: VerifiedCaller, body: Record<string, unknown>): Promise<RodizioResponse> {
  const inviteToken = sanitizeText(body.inviteToken, 64);
  if (!isValidId(inviteToken) || inviteToken.length < 16) {
    return { status: 400, body: { error: 'Link de convite inválido.' } };
  }

  const inviteDoc = await fsGetDoc<RawRotisserieInvite>(
    `rotisserieInvites/${inviteToken}`,
    caller.idToken,
  );
  if (!inviteDoc) {
    return { status: 404, body: { error: 'Convite não encontrado ou expirado.' } };
  }
  const inv = inviteDoc.data;

  const [memberDoc, dailyClaimExists] = await Promise.all([
    fsGetDoc<RawRotisserieMember>(
      `rotisseries/${inv.rotisserieId}/members/${caller.uid}`,
      caller.idToken,
    ).catch(() => null),
    hasDailyClaim(caller.uid, inv.dateKey, caller.idToken).catch(() => false),
  ]);

  const slotsAvailable = Math.max(0, inv.maxParticipants - inv.confirmedCount);
  const alreadyConfirmed =
    inv.creatorId === caller.uid || memberDoc?.data?.invitationStatus === 'accepted';

  return {
    status: 200,
    body: {
      invite: {
        inviteToken,
        ...inv,
        slotsAvailable,
        alreadyMember: Boolean(memberDoc) || inv.creatorId === caller.uid,
        alreadyConfirmed,
        hasDailyClaimConflict: dailyClaimExists,
      },
    },
  };
}

async function handleRespond(caller: VerifiedCaller, body: Record<string, unknown>): Promise<RodizioResponse> {
  const decision = body.decision;
  if (decision !== 'accept' && decision !== 'decline' && decision !== 'leave') {
    return { status: 400, body: { error: 'Ação de resposta inválida.' } };
  }

  let rotisserieId = typeof body.rotisserieId === 'string' ? body.rotisserieId : '';
  const inviteToken = typeof body.inviteToken === 'string' ? body.inviteToken.trim() : '';

  if (!rotisserieId && inviteToken) {
    if (!isValidId(inviteToken) || inviteToken.length < 16) {
      return { status: 400, body: { error: 'Token de convite inválido.' } };
    }
    const inviteDoc = await fsGetDoc<RawRotisserieInvite>(
      `rotisserieInvites/${inviteToken}`,
      caller.idToken,
    );
    if (!inviteDoc) {
      return { status: 404, body: { error: 'Convite não encontrado.' } };
    }
    rotisserieId = inviteDoc.data.rotisserieId;
  }

  if (!isValidId(rotisserieId)) {
    return { status: 400, body: { error: 'Identificador do Rodízio inválido.' } };
  }

  // Note: If joining via inviteToken and not yet in memberIds, we read rotisserieInvites first
  let existingDoc: { id: string; data: RawRotisserie } | null = null;
  let inviteDoc: { id: string; data: RawRotisserieInvite } | null = null;

  try {
    existingDoc = await fsGetDoc<RawRotisserie>(`rotisseries/${rotisserieId}`, caller.idToken);
  } catch (err) {
    if (!(err instanceof FirestoreRestError && err.status === 403 && inviteToken)) {
      throw err;
    }
  }

  if (!existingDoc && inviteToken) {
    inviteDoc = await fsGetDoc<RawRotisserieInvite>(
      `rotisserieInvites/${inviteToken}`,
      caller.idToken,
    );
    if (!inviteDoc || inviteDoc.data.rotisserieId !== rotisserieId) {
      return { status: 404, body: { error: 'Convite inválido ou não encontrado.' } };
    }
  }

  if (!existingDoc && !inviteDoc) {
    return { status: 404, body: { error: 'Rodízio não encontrado ou sem permissão de acesso.' } };
  }

  const nowMs = Date.now();
  const callerName = await getCallerProfileName(caller);

  if (existingDoc) {
    const existing = existingDoc.data;
    if (existing.creatorId === caller.uid) {
      return { status: 400, body: { error: 'O organizador já ocupa uma vaga confirmada.' } };
    }

    if (decision === 'accept') {
      if (existing.confirmedIds.includes(caller.uid)) {
        return { status: 409, body: { error: 'Você já está confirmado neste Rodízio.' } };
      }
      if (existing.status !== 'scheduled' && existing.status !== 'confirmed') {
        return { status: 409, body: { error: 'Este Rodízio não está mais aceitando participantes.' } };
      }
      if (nowMs >= existing.scheduledAtMs) {
        return { status: 409, body: { error: 'Este Rodízio já começou e não aceita novas entradas.' } };
      }
      if (existing.confirmedIds.length >= RODIZIO_MAX_PARTICIPANTS) {
        return { status: 409, body: { error: 'Todas as 6 vagas deste Rodízio já estão ocupadas.' } };
      }

      const [alreadyClaimed, userEvents, existingMember] = await Promise.all([
        hasDailyClaim(caller.uid, existing.dateKey, caller.idToken),
        getUserRotisseries(caller.uid, caller.idToken),
        fsGetDoc<RawRotisserieMember>(
          `rotisseries/${rotisserieId}/members/${caller.uid}`,
          caller.idToken,
        ),
      ]);

      if (alreadyClaimed) {
        return {
          status: 409,
          body: {
            code: 'DAILY_LIMIT_REACHED',
            error: 'Você já pontuou em um Rodízio nessa data. Limite de 1 Rodízio pontuado por dia.',
          },
        };
      }

      const conflict = hasSimultaneousConflict(
        existing.scheduledAtMs,
        userEvents
          .filter((ev) => ev.data.confirmedIds.includes(caller.uid))
          .map((ev) => ({ id: ev.id, scheduledAtMs: ev.data.scheduledAtMs, status: ev.data.status })),
        rotisserieId,
      );
      if (conflict) {
        return {
          status: 409,
          body: {
            code: 'TIME_CONFLICT',
            error: 'Você já participa de outro Rodízio nesse mesmo horário.',
          },
        };
      }

      const nextMemberIds = existing.memberIds.includes(caller.uid)
        ? existing.memberIds
        : [...existing.memberIds, caller.uid];
      const nextConfirmedIds = [...existing.confirmedIds, caller.uid];

      const writes: FirestoreWrite[] = [
        buildPatchWrite(
          `rotisseries/${rotisserieId}`,
          {
            memberIds: nextMemberIds,
            confirmedIds: nextConfirmedIds,
            status: 'confirmed',
          },
          ['updatedAt'],
        ),
        existingMember
          ? buildPatchWrite(
              `rotisseries/${rotisserieId}/members/${caller.uid}`,
              {
                invitationStatus: 'accepted',
                displayName: callerName,
                avatarUrl: '',
                joinedAtMs: nowMs,
              },
              ['updatedAt'],
            )
          : buildCreateWrite(
              `rotisseries/${rotisserieId}/members/${caller.uid}`,
              {
                rotisserieId,
                userId: caller.uid,
                displayName: callerName,
                avatarUrl: '',
                role: 'guest',
                invitationStatus: 'accepted',
                invitedVia: inviteToken ? 'link' : 'app',
                checkedIn: false,
                checkedInAtMs: 0,
                joinedAtMs: nowMs,
              },
              ['createdAt', 'updatedAt'],
            ),
        buildPatchWrite(
          `rotisserieInvites/${existing.inviteToken}`,
          {
            status: 'confirmed',
            confirmedCount: nextConfirmedIds.length,
          },
          ['updatedAt'],
        ),
        buildNotificationWrite({
          userId: existing.creatorId,
          actorId: caller.uid,
          rotisserieId,
          type: 'accepted',
          title: `Presença confirmada: ${existing.title}`,
          body: `${callerName} aceitou o convite (${nextConfirmedIds.length}/${RODIZIO_MAX_PARTICIPANTS} vagas ocupadas).`,
        }),
        buildAuditWrite(rotisserieId, caller.uid, 'accept', `${callerName} confirmou presença no Rodízio.`),
      ];

      await fsCommitWrites(writes, caller.idToken);
      return { status: 200, body: { ok: true, rotisserieId, status: 'confirmed', confirmedCount: nextConfirmedIds.length } };
    }

    if (decision === 'decline') {
      if (existing.confirmedIds.includes(caller.uid)) {
        return { status: 400, body: { error: 'Você já confirmou presença. Use a opção sair do Rodízio.' } };
      }
      const nextMemberIds = existing.memberIds.filter((uid) => uid !== caller.uid);
      const writes: FirestoreWrite[] = [
        buildPatchWrite(`rotisseries/${rotisserieId}`, { memberIds: nextMemberIds }, ['updatedAt']),
        buildPatchWrite(
          `rotisseries/${rotisserieId}/members/${caller.uid}`,
          {
            invitationStatus: 'declined',
            displayName: callerName,
            avatarUrl: '',
            joinedAtMs: 0,
          },
          ['updatedAt'],
        ),
        buildNotificationWrite({
          userId: existing.creatorId,
          actorId: caller.uid,
          rotisserieId,
          type: 'declined',
          title: `Convite recusado: ${existing.title}`,
          body: `${callerName} recusou o convite para o Rodízio em ${existing.locationName}.`,
        }),
        buildAuditWrite(rotisserieId, caller.uid, 'decline', `${callerName} recusou o convite.`),
      ];
      await fsCommitWrites(writes, caller.idToken);
      return { status: 200, body: { ok: true, rotisserieId, decision: 'declined' } };
    }

    // decision === 'leave'
    if (!existing.confirmedIds.includes(caller.uid)) {
      return { status: 400, body: { error: 'Você não está confirmado neste Rodízio.' } };
    }
    if (nowMs >= existing.scheduledAtMs || existing.status === 'in_progress' || existing.status === 'completed') {
      return { status: 409, body: { error: 'Não é possível sair após o início do Rodízio.' } };
    }
    const nextConfirmedIds = existing.confirmedIds.filter((uid) => uid !== caller.uid);
    const nextMemberIds = existing.memberIds.filter((uid) => uid !== caller.uid);
    const nextStatus = nextConfirmedIds.length >= 2 ? 'confirmed' : 'scheduled';

    const writes: FirestoreWrite[] = [
      buildPatchWrite(
        `rotisseries/${rotisserieId}`,
        {
          memberIds: nextMemberIds,
          confirmedIds: nextConfirmedIds,
          status: nextStatus,
        },
        ['updatedAt'],
      ),
      buildPatchWrite(
        `rotisseries/${rotisserieId}/members/${caller.uid}`,
        {
          invitationStatus: 'left',
          displayName: callerName,
          avatarUrl: '',
          joinedAtMs: 0,
        },
        ['updatedAt'],
      ),
      buildPatchWrite(
        `rotisserieInvites/${existing.inviteToken}`,
        {
          status: nextStatus,
          confirmedCount: nextConfirmedIds.length,
        },
        ['updatedAt'],
      ),
      buildNotificationWrite({
        userId: existing.creatorId,
        actorId: caller.uid,
        rotisserieId,
        type: 'declined',
        title: `Participante saiu: ${existing.title}`,
        body: `${callerName} saiu do Rodízio. Agora há ${RODIZIO_MAX_PARTICIPANTS - nextConfirmedIds.length} vaga(s) livre(s).`,
      }),
      buildAuditWrite(rotisserieId, caller.uid, 'leave', `${callerName} saiu do Rodízio antes do início.`),
    ];

    await fsCommitWrites(writes, caller.idToken);
    return { status: 200, body: { ok: true, rotisserieId, decision: 'left', confirmedCount: nextConfirmedIds.length } };
  }

  // Case B: User joining for the first time via inviteToken (not yet in memberIds so couldn't read rotisseries directly)
  if (decision !== 'accept' || !inviteDoc) {
    return { status: 403, body: { error: 'Apenas é possível aceitar o convite através deste link.' } };
  }

  const inv = inviteDoc.data;
  if (inv.creatorId === caller.uid) {
    return { status: 400, body: { error: 'Você é o organizador deste Rodízio.' } };
  }
  if (inv.status !== 'scheduled' && inv.status !== 'confirmed') {
    return { status: 409, body: { error: 'Este Rodízio não está mais aceitando participantes.' } };
  }
  if (nowMs >= inv.scheduledAtMs) {
    return { status: 409, body: { error: 'Este Rodízio já começou e não aceita novas entradas.' } };
  }
  if (inv.confirmedCount >= RODIZIO_MAX_PARTICIPANTS) {
    return { status: 409, body: { error: 'Todas as 6 vagas deste Rodízio já estão ocupadas.' } };
  }

  const [alreadyClaimed, userEvents, existingMember] = await Promise.all([
    hasDailyClaim(caller.uid, inv.dateKey, caller.idToken),
    getUserRotisseries(caller.uid, caller.idToken),
    fsGetDoc<RawRotisserieMember>(
      `rotisseries/${rotisserieId}/members/${caller.uid}`,
      caller.idToken,
    ).catch(() => null),
  ]);

  if (alreadyClaimed) {
    return {
      status: 409,
      body: {
        code: 'DAILY_LIMIT_REACHED',
        error: 'Você já pontuou em um Rodízio nessa data. Limite de 1 Rodízio pontuado por dia.',
      },
    };
  }

  const conflict = hasSimultaneousConflict(
    inv.scheduledAtMs,
    userEvents
      .filter((ev) => ev.data.confirmedIds.includes(caller.uid))
      .map((ev) => ({ id: ev.id, scheduledAtMs: ev.data.scheduledAtMs, status: ev.data.status })),
    rotisserieId,
  );
  if (conflict) {
    return {
      status: 409,
      body: {
        code: 'TIME_CONFLICT',
        error: 'Você já está confirmado em outro Rodízio nesse mesmo horário.',
      },
    };
  }

  // Use Firestore arrayUnion transform via REST API so we don't need read access to rotisseries before joining!
  const nextConfirmedCount = Math.min(RODIZIO_MAX_PARTICIPANTS, inv.confirmedCount + 1);
  const joinWrites: FirestoreWrite[] = [
    {
      update: {
        name: docResourceName(`rotisseries/${rotisserieId}`),
        fields: {
          status: { stringValue: 'confirmed' },
        },
      },
      updateMask: { fieldPaths: ['status'] },
      updateTransforms: [
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        {
          fieldPath: 'memberIds',
          appendMissingElements: { values: [{ stringValue: caller.uid }] },
        } as unknown as { fieldPath: string; setToServerValue: 'REQUEST_TIME' },
        {
          fieldPath: 'confirmedIds',
          appendMissingElements: { values: [{ stringValue: caller.uid }] },
        } as unknown as { fieldPath: string; setToServerValue: 'REQUEST_TIME' },
      ],
      currentDocument: { exists: true },
    },
    existingMember
      ? buildPatchWrite(
          `rotisseries/${rotisserieId}/members/${caller.uid}`,
          {
            invitationStatus: 'accepted',
            displayName: callerName,
            avatarUrl: '',
            joinedAtMs: nowMs,
          },
          ['updatedAt'],
        )
      : buildCreateWrite(
          `rotisseries/${rotisserieId}/members/${caller.uid}`,
          {
            rotisserieId,
            userId: caller.uid,
            displayName: callerName,
            avatarUrl: '',
            role: 'guest',
            invitationStatus: 'accepted',
            invitedVia: 'link',
            checkedIn: false,
            checkedInAtMs: 0,
            joinedAtMs: nowMs,
          },
          ['createdAt', 'updatedAt'],
        ),
    buildPatchWrite(
      `rotisserieInvites/${inviteToken}`,
      {
        status: 'confirmed',
        confirmedCount: nextConfirmedCount,
      },
      ['updatedAt'],
    ),
    buildNotificationWrite({
      userId: inv.creatorId,
      actorId: caller.uid,
      rotisserieId,
      type: 'accepted',
      title: `Novo participante via link: ${inv.title}`,
      body: `${callerName} entrou no Rodízio pelo link de convite (${nextConfirmedCount}/${RODIZIO_MAX_PARTICIPANTS}).`,
    }),
    buildAuditWrite(rotisserieId, caller.uid, 'accept', `${callerName} entrou via link de convite.`),
  ];

  await fsCommitWrites(joinWrites, caller.idToken);
  return {
    status: 200,
    body: {
      ok: true,
      rotisserieId,
      status: 'confirmed',
      confirmedCount: nextConfirmedCount,
    },
  };
}

async function handleCheckin(caller: VerifiedCaller, body: Record<string, unknown>): Promise<RodizioResponse> {
  const rotisserieId = body.rotisserieId;
  if (!isValidId(rotisserieId)) {
    return { status: 400, body: { error: 'Identificador do Rodízio inválido.' } };
  }

  const latitude = Number(body.latitude);
  const longitude = Number(body.longitude);
  const accuracyMeters = Number(body.accuracyMeters ?? 0);
  const clientTimestampMs =
    body.clientTimestampMs !== undefined ? Number(body.clientTimestampMs) : undefined;

  const existingDoc = await fsGetDoc<RawRotisserie>(`rotisseries/${rotisserieId}`, caller.idToken);
  if (!existingDoc) {
    return { status: 404, body: { error: 'Rodízio não encontrado.' } };
  }
  const existing = existingDoc.data;

  if (!existing.confirmedIds.includes(caller.uid)) {
    return {
      status: 403,
      body: {
        code: 'NOT_CONFIRMED',
        error: 'Apenas participantes confirmados podem fazer check-in neste Rodízio.',
      },
    };
  }

  if (existing.status === 'cancelled') {
    return { status: 409, body: { code: 'CANCELLED', error: 'Este Rodízio foi cancelado.' } };
  }
  if (existing.status === 'completed') {
    return {
      status: 409,
      body: { code: 'WINDOW_CLOSED', error: 'Prazo de check-in encerrado. Este Rodízio já foi concluído.' },
    };
  }
  if (existing.checkedInIds.includes(caller.uid)) {
    return {
      status: 409,
      body: {
        code: 'ALREADY_CHECKED_IN',
        error: 'Check-in já realizado! Sua presença neste Rodízio já está confirmada.',
      },
    };
  }

  const nowMs = Date.now();
  const windowCheck = validateCheckinWindow(nowMs, existing.scheduledAtMs);
  if (!windowCheck.ok) {
    if (windowCheck.code === 'TOO_EARLY') {
      return {
        status: 400,
        body: {
          code: 'TOO_EARLY',
          minutesUntilOpen: windowCheck.minutesUntilOpen,
          error: `Horário de check-in ainda não iniciado. O check-in abre 15 minutos antes do encontro (em cerca de ${windowCheck.minutesUntilOpen} min).`,
        },
      };
    }
    return {
      status: 400,
      body: {
        code: 'WINDOW_CLOSED',
        error: 'Prazo de check-in encerrado. A tolerância máxima é de 30 minutos após o horário agendado.',
      },
    };
  }

  const spoofCheck = validateAntiSpoofing({
    latitude,
    longitude,
    accuracyMeters,
    clientTimestampMs,
    nowMs,
  });
  if (!spoofCheck.ok) {
    return {
      status: 400,
      body: {
        code: spoofCheck.code,
        error: spoofCheck.message,
      },
    };
  }

  const distanceMeters = calculateHaversineMeters(
    latitude,
    longitude,
    existing.latitude,
    existing.longitude,
  );

  if (distanceMeters > RODIZIO_CHECKIN_RADIUS_METERS) {
    // Log rejected check-in attempt for anti-fraud audit
    fsCommitWrites(
      [
        buildAuditWrite(
          rotisserieId,
          caller.uid,
          'checkin_rejected',
          `Check-in fora do raio permitido (${Math.round(distanceMeters)}m > ${RODIZIO_CHECKIN_RADIUS_METERS}m).`,
        ),
      ],
      caller.idToken,
    ).catch(() => {});

    return {
      status: 400,
      body: {
        code: 'OUT_OF_RANGE',
        distanceMeters: Math.round(distanceMeters),
        allowedRadiusMeters: RODIZIO_CHECKIN_RADIUS_METERS,
        error: `Você está a ${Math.round(distanceMeters)} m do local do treino. Aproxime-se a até ${RODIZIO_CHECKIN_RADIUS_METERS} m para validar o check-in.`,
      },
    };
  }

  const nextCheckedInIds = [...existing.checkedInIds, caller.uid];
  const nextValidCount = nextCheckedInIds.length;

  const writes: FirestoreWrite[] = [
    buildCreateWrite(
      `rotisserieCheckins/${rotisserieId}_${caller.uid}`,
      {
        rotisserieId,
        userId: caller.uid,
        latitude: new FirestoreDoubleValue(latitude),
        longitude: new FirestoreDoubleValue(longitude),
        accuracyMeters: new FirestoreDoubleValue(accuracyMeters),
        distanceFromLocation: new FirestoreDoubleValue(distanceMeters),
        validationStatus: 'approved',
      },
      ['checkedAt'],
    ),
    buildPatchWrite(
      `rotisseries/${rotisserieId}/members/${caller.uid}`,
      {
        checkedIn: true,
        checkedInAtMs: nowMs,
      },
      ['updatedAt'],
    ),
    buildPatchWrite(
      `rotisseries/${rotisserieId}`,
      {
        checkedInIds: nextCheckedInIds,
        validCheckinsCount: nextValidCount,
        status: 'in_progress',
      },
      ['updatedAt'],
    ),
    buildPatchWrite(
      `rotisserieInvites/${existing.inviteToken}`,
      {
        status: 'in_progress',
      },
      ['updatedAt'],
    ),
    buildAuditWrite(
      rotisserieId,
      caller.uid,
      'checkin_approved',
      `Check-in GPS aprovado (${Math.round(distanceMeters)}m, ${nextValidCount} presente(s)).`,
    ),
  ];

  await fsCommitWrites(writes, caller.idToken);

  return {
    status: 200,
    body: {
      ok: true,
      code: 'APPROVED',
      distanceMeters: Math.round(distanceMeters),
      validCheckinsCount: nextValidCount,
      potentialPoints: computeFoguinhoPoints(nextValidCount),
      message: `Check-in aprovado! Você está a ${Math.round(distanceMeters)} m do local (${nextValidCount} confirmado(s) no local).`,
    },
  };
}

async function handleFinalize(caller: VerifiedCaller, body: Record<string, unknown>): Promise<RodizioResponse> {
  const rotisserieId = body.rotisserieId;
  if (!isValidId(rotisserieId)) {
    return { status: 400, body: { error: 'Identificador do Rodízio inválido.' } };
  }

  const existingDoc = await fsGetDoc<RawRotisserie>(`rotisseries/${rotisserieId}`, caller.idToken);
  if (!existingDoc) {
    return { status: 404, body: { error: 'Rodízio não encontrado.' } };
  }
  const existing = existingDoc.data;

  if (!existing.confirmedIds.includes(caller.uid)) {
    return { status: 403, body: { error: 'Apenas participantes confirmados podem finalizar o Rodízio.' } };
  }
  if (existing.status === 'cancelled') {
    return { status: 409, body: { error: 'Este Rodízio foi cancelado.' } };
  }
  if (existing.status === 'completed' && existing.rewardsDistributed) {
    return {
      status: 200,
      body: {
        ok: true,
        alreadyFinalized: true,
        validCheckinsCount: existing.validCheckinsCount,
        pointsPerParticipant: existing.pointsPerParticipant,
      },
    };
  }

  const nowMs = Date.now();
  const windowClosed = nowMs > existing.scheduledAtMs + RODIZIO_CHECKIN_LATE_MINUTES * 60 * 1000;
  const allPresentAndStarted =
    nowMs >= existing.scheduledAtMs &&
    existing.validCheckinsCount >= RODIZIO_MIN_PARTICIPANTS_FOR_POINTS &&
    existing.validCheckinsCount === existing.confirmedIds.length;

  if (!windowClosed && !allPresentAndStarted) {
    return {
      status: 400,
      body: {
        error:
          'O Rodízio será concluído automaticamente após o encerramento da janela de check-in (+30 min) ou assim que todos os confirmados fizerem check-in após o horário marcado.',
      },
    };
  }

  const pointsPerParticipant = computeFoguinhoPoints(existing.validCheckinsCount);

  // Commit 1: Atomically lock the Rotisserie into terminal completed state
  await fsCommitWrites(
    [
      buildPatchWrite(
        `rotisseries/${rotisserieId}`,
        {
          status: 'completed',
          pointsPerParticipant,
          rewardsDistributed: true,
        },
        ['updatedAt'],
      ),
      buildPatchWrite(
        `rotisserieInvites/${existing.inviteToken}`,
        {
          status: 'completed',
        },
        ['updatedAt'],
      ),
      buildAuditWrite(
        rotisserieId,
        caller.uid,
        'finalize',
        `Rodízio concluído: ${existing.validCheckinsCount} check-in(s) válido(s), ${pointsPerParticipant} pt(s) de foguinho por participante.`,
      ),
    ],
    caller.idToken,
  );

  // Commit 2: Distribute transactional per-participant rewards with deterministic daily-limit lock
  const rewardedUserIds: string[] = [];
  const dailyLimitSkippedUserIds: string[] = [];

  if (pointsPerParticipant >= RODIZIO_MIN_PARTICIPANTS_FOR_POINTS) {
    for (const participantUid of existing.checkedInIds) {
      const claimId = `${participantUid}_${existing.dateKey}`;
      const rewardId = `${rotisserieId}_${participantUid}`;
      try {
        await fsCommitWrites(
          [
            buildCreateWrite(
              `rotisserieDailyClaims/${claimId}`,
              {
                userId: participantUid,
                dateKey: existing.dateKey,
                rotisserieId,
              },
              ['createdAt'],
            ),
            buildCreateWrite(
              `rotisserieRewards/${rewardId}`,
              {
                rotisserieId,
                userId: participantUid,
                eventTitle: existing.title,
                eventDateKey: existing.dateKey,
                validParticipantsCount: existing.validCheckinsCount,
                points: pointsPerParticipant,
                viewerIds: existing.memberIds,
              },
              ['createdAt'],
            ),
            buildNotificationWrite({
              userId: participantUid,
              actorId: caller.uid,
              rotisserieId,
              type: 'reward',
              title: `+${pointsPerParticipant} pontos de Foguinho! 🔥`,
              body: `Rodízio "${existing.title}" concluído com ${existing.validCheckinsCount} atletas presentes. Pontos adicionados ao seu perfil!`,
            }),
          ],
          caller.idToken,
        );
        rewardedUserIds.push(participantUid);
      } catch (err) {
        if (err instanceof FirestoreRestError && (err.status === 409 || err.firestoreStatus === 'ALREADY_EXISTS')) {
          dailyLimitSkippedUserIds.push(participantUid);
          // Notify participant about daily limit
          await fsCommitWrites(
            [
              buildNotificationWrite({
                userId: participantUid,
                actorId: caller.uid,
                rotisserieId,
                type: 'reward',
                title: `Limite diário de Rodízio atingido`,
                body: `O Rodízio "${existing.title}" foi concluído, mas você já recebeu pontos de Rodízio em ${existing.dateKey}.`,
              }),
            ],
            caller.idToken,
          ).catch(() => {});
        } else {
          console.error(`Failed to distribute reward for ${participantUid}:`, err);
        }
      }
    }
  } else {
    // Fewer than 2 check-ins -> 0 points notification to confirmed participants
    const noPointWrites: FirestoreWrite[] = existing.confirmedIds.map((uid) =>
      buildNotificationWrite({
        userId: uid,
        actorId: caller.uid,
        rotisserieId,
        type: 'reward',
        title: `Rodízio encerrado sem pontuação`,
        body: `"${existing.title}" teve ${existing.validCheckinsCount} check-in(s) válido(s). São necessários pelo menos 2 presentes para pontuar.`,
      }),
    );
    await fsCommitWrites(noPointWrites, caller.idToken).catch(() => {});
  }

  return {
    status: 200,
    body: {
      ok: true,
      rotisserieId,
      validCheckinsCount: existing.validCheckinsCount,
      pointsPerParticipant,
      rewardedUserIds,
      dailyLimitSkippedUserIds,
    },
  };
}

// --- Public Router Entry Point ---

export async function handleRodizioRequest(
  action: string,
  authHeader: string | undefined,
  rawBody: unknown,
): Promise<RodizioResponse> {
  const caller = await verifyBearerToken(authHeader);
  if (!caller) {
    return {
      status: 401,
      body: { error: 'Sessão expirada ou não autenticada. Faça login novamente.' },
    };
  }
  if (!caller.emailVerified) {
    return {
      status: 403,
      body: { error: 'Verifique seu e-mail antes de participar do Rodízio.' },
    };
  }

  const body =
    rawBody && typeof rawBody === 'object' ? (rawBody as Record<string, unknown>) : {};

  try {
    switch (action) {
      case 'create':
        return await handleCreate(caller, body);
      case 'update':
        return await handleUpdate(caller, body);
      case 'cancel':
        return await handleCancel(caller, body);
      case 'invite-friends':
        return await handleInviteFriends(caller, body);
      case 'resolve-token':
        return await handleResolveToken(caller, body);
      case 'respond':
        return await handleRespond(caller, body);
      case 'checkin':
        return await handleCheckin(caller, body);
      case 'finalize':
        return await handleFinalize(caller, body);
      default:
        return { status: 404, body: { error: 'Ação do Rodízio não encontrada.' } };
    }
  } catch (err) {
    if (err instanceof FirestoreRestError) {
      console.error(`Rodízio [${action}] Firestore error (${err.status} ${err.firestoreStatus}):`, err.message);
      if (err.status === 409 || err.firestoreStatus === 'ALREADY_EXISTS') {
        return {
          status: 409,
          body: { error: 'Esta operação já foi registrada anteriormente.' },
        };
      }
      if (err.status === 403 || err.firestoreStatus === 'PERMISSION_DENIED') {
        return {
          status: 403,
          body: { error: 'Operação não permitida pelas regras de segurança do Rodízio.' },
        };
      }
    }
    console.error(`Rodízio [${action}] unhandled error:`, err);
    return {
      status: 500,
      body: { error: 'Erro ao processar operação do Rodízio. Tente novamente em instantes.' },
    };
  }
}

export { fsListCollection };
