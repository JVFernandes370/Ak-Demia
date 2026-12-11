import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import type {
  Rotisserie,
  RotisserieInvitePreview,
  RotisserieMember,
  RotisserieNotification,
  RotisserieReward,
  SelectedLocation,
} from '../types/gym';

export const RODIZIO_TIMEZONE = 'America/Sao_Paulo';
export const RODIZIO_MAX_PARTICIPANTS = 6;
export const RODIZIO_CHECKIN_EARLY_MS = 15 * 60 * 1000;
export const RODIZIO_CHECKIN_LATE_MS = 30 * 60 * 1000;
export const PENDING_INVITE_STORAGE_KEY = 'forjafit_pending_rodizio_invite';

export interface RodizioApiError extends Error {
  code?: string;
  status?: number;
  distanceMeters?: number;
  minutesUntilOpen?: number;
}

async function callRodizioApi<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Faça login para continuar no Rodízio.');
  }
  const rawToken = await user.getIdToken();
  const token = rawToken.trim();

  const resp = await fetch(`/api/rodizio/${encodeURIComponent(action)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const text = await resp.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = {};
  }

  if (!resp.ok) {
    const err = new Error(
      typeof data.error === 'string' && data.error
        ? data.error
        : 'Não foi possível concluir a operação no Rodízio.',
    ) as RodizioApiError;
    err.status = resp.status;
    if (typeof data.code === 'string') err.code = data.code;
    if (typeof data.distanceMeters === 'number') err.distanceMeters = data.distanceMeters;
    if (typeof data.minutesUntilOpen === 'number') err.minutesUntilOpen = data.minutesUntilOpen;
    throw err;
  }

  return data as T;
}

export async function createRodizio(input: {
  title: string;
  scheduledAtMs: number;
  location: SelectedLocation;
  invitedFriendIds: string[];
}): Promise<{
  rotisserieId: string;
  inviteToken: string;
  title: string;
  dateKey: string;
  scheduledAtMs: number;
  invitedCount: number;
}> {
  return callRodizioApi('create', {
    title: input.title,
    scheduledAtMs: input.scheduledAtMs,
    timezone: RODIZIO_TIMEZONE,
    locationName: input.location.locationName,
    address: input.location.address,
    placeId: input.location.placeId,
    latitude: input.location.latitude,
    longitude: input.location.longitude,
    invitedFriendIds: input.invitedFriendIds,
  });
}

export async function updateRodizio(input: {
  rotisserieId: string;
  title?: string;
  scheduledAtMs?: number;
  location?: SelectedLocation;
}): Promise<{ ok: boolean; timeChanged: boolean; locationChanged: boolean }> {
  return callRodizioApi('update', {
    rotisserieId: input.rotisserieId,
    title: input.title,
    scheduledAtMs: input.scheduledAtMs,
    timezone: RODIZIO_TIMEZONE,
    locationName: input.location?.locationName,
    address: input.location?.address,
    placeId: input.location?.placeId,
    latitude: input.location?.latitude,
    longitude: input.location?.longitude,
  });
}

export async function cancelRodizio(rotisserieId: string): Promise<{ ok: boolean }> {
  return callRodizioApi('cancel', { rotisserieId });
}

export async function inviteFriendsToRodizio(
  rotisserieId: string,
  friendIds: string[],
): Promise<{ ok: boolean; invitedCount: number }> {
  return callRodizioApi('invite-friends', { rotisserieId, friendIds });
}

export async function resolveRodizioInviteToken(
  inviteToken: string,
): Promise<RotisserieInvitePreview> {
  const res = await callRodizioApi<{ invite: RotisserieInvitePreview }>('resolve-token', {
    inviteToken,
  });
  return res.invite;
}

export async function respondToRodizio(input: {
  rotisserieId?: string;
  inviteToken?: string;
  decision: 'accept' | 'decline' | 'leave';
}): Promise<{ ok: boolean; rotisserieId: string; confirmedCount?: number }> {
  return callRodizioApi('respond', input);
}

export async function performRodizioCheckin(input: {
  rotisserieId: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  clientTimestampMs: number;
}): Promise<{
  ok: boolean;
  distanceMeters: number;
  validCheckinsCount: number;
  potentialPoints: number;
  message: string;
}> {
  return callRodizioApi('checkin', input);
}

export async function finalizeRodizio(rotisserieId: string): Promise<{
  ok: boolean;
  validCheckinsCount: number;
  pointsPerParticipant: number;
  rewardedUserIds?: string[];
  dailyLimitSkippedUserIds?: string[];
}> {
  return callRodizioApi('finalize', { rotisserieId });
}

export function subscribeToRodizioMembers(
  rotisserieId: string,
  onChange: (members: RotisserieMember[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const q = query(collection(db, 'rotisseries', rotisserieId, 'members'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<RotisserieMember, 'id'>) }) as RotisserieMember,
      );
      items.sort((a, b) => {
        if (a.role === 'creator') return -1;
        if (b.role === 'creator') return 1;
        if (a.checkedIn !== b.checkedIn) return a.checkedIn ? -1 : 1;
        if (a.invitationStatus !== b.invitationStatus) {
          const order = { accepted: 0, pending: 1, declined: 2, left: 3 };
          return order[a.invitationStatus] - order[b.invitationStatus];
        }
        return a.displayName.localeCompare(b.displayName, 'pt-BR');
      });
      onChange(items);
    },
    (err) => onError?.(err),
  );
}

export function subscribeToUserRotisseries(
  uid: string,
  onChange: (items: Rotisserie[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const q = query(
    collection(db, 'rotisseries'),
    where('memberIds', 'array-contains', uid),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<Rotisserie, 'id'>) }) as Rotisserie,
      );
      list.sort((a, b) => a.scheduledAtMs - b.scheduledAtMs);
      onChange(list);
    },
    (err) => onError?.(err),
  );
}

export function subscribeToUserRotisserieRewards(
  uid: string,
  onChange: (rewards: RotisserieReward[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const q = query(
    collection(db, 'rotisserieRewards'),
    where('viewerIds', 'array-contains', uid),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<RotisserieReward, 'id'>) }) as RotisserieReward)
        .filter((r) => r.userId === uid);
      list.sort((a, b) => b.eventDateKey.localeCompare(a.eventDateKey));
      onChange(list);
    },
    (err) => onError?.(err),
  );
}

export function subscribeToRodizioRewardsForEvent(
  rotisserieId: string,
  uid: string,
  onChange: (rewards: RotisserieReward[]) => void,
): () => void {
  const q = query(
    collection(db, 'rotisserieRewards'),
    where('viewerIds', 'array-contains', uid),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<RotisserieReward, 'id'>) }) as RotisserieReward)
        .filter((r) => r.rotisserieId === rotisserieId);
      onChange(list);
    },
    () => onChange([]),
  );
}

export function subscribeToUserNotifications(
  uid: string,
  onChange: (items: RotisserieNotification[]) => void,
): () => void {
  const q = query(
    collection(db, 'users', uid, 'notifications'),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc'),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .slice(0, 30)
        .map((d) => ({ id: d.id, ...(d.data() as Omit<RotisserieNotification, 'id'>) }) as RotisserieNotification);
      onChange(list);
    },
    () => {
      // Fallback without orderBy if composite index isn't built yet
      const fallbackQ = query(
        collection(db, 'users', uid, 'notifications'),
        where('userId', '==', uid),
      );
      onSnapshot(fallbackQ, (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<RotisserieNotification, 'id'>) }) as RotisserieNotification)
          .sort((a, b) => {
            const aMs = a.createdAt?.toMillis?.() ?? 0;
            const bMs = b.createdAt?.toMillis?.() ?? 0;
            return bMs - aMs;
          })
          .slice(0, 30);
        onChange(list);
      });
    },
  );
}

export async function markNotificationAsRead(uid: string, notificationId: string): Promise<void> {
  await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
    read: true,
  });
}

export async function markAllNotificationsAsRead(
  uid: string,
  notifications: RotisserieNotification[],
): Promise<void> {
  const unread = notifications.filter((n) => !n.read);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  for (const item of unread.slice(0, 40)) {
    batch.update(doc(db, 'users', uid, 'notifications', item.id), { read: true });
  }
  await batch.commit();
}

// --- Invite Links & Formatting Helpers ---

export function getInviteShareUrl(inviteToken: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://forjafit.app';
  return `${origin}/?rodizioInvite=${encodeURIComponent(inviteToken)}`;
}

export function getWhatsAppShareUrl(rotisserie: {
  title: string;
  locationName: string;
  scheduledAtMs: number;
  inviteToken: string;
}): string {
  const link = getInviteShareUrl(rotisserie.inviteToken);
  const when = formatRodizioDateTime(rotisserie.scheduledAtMs);
  const text = `🔥 Bora treinar junto no Rodízio do ForjaFit!\n\n🏋️ ${rotisserie.title}\n📅 ${when}\n📍 ${rotisserie.locationName}\n\nConfirme sua vaga pelo link (até 6 atletas, todos ganham pontos de Foguinho!):\n${link}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function formatRodizioDateTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: RODIZIO_TIMEZONE,
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .format(new Date(ms))
      .replace('.', '');
  } catch {
    return new Date(ms).toLocaleString('pt-BR');
  }
}

export function formatRodizioTimeOnly(ms: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: RODIZIO_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export function formatRodizioDateInput(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: RODIZIO_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

export function combineDateAndTimeToMs(dateStr: string, timeStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return NaN;
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
}

export function getCheckinWindowState(
  scheduledAtMs: number,
  nowMs = Date.now(),
): 'too_early' | 'open' | 'closed' {
  const openMs = scheduledAtMs - RODIZIO_CHECKIN_EARLY_MS;
  const closeMs = scheduledAtMs + RODIZIO_CHECKIN_LATE_MS;
  if (nowMs < openMs) return 'too_early';
  if (nowMs > closeMs) return 'closed';
  return 'open';
}

export function canFinalizeRodizio(rotisserie: Rotisserie, nowMs = Date.now()): boolean {
  if (rotisserie.status === 'completed' || rotisserie.status === 'cancelled') return false;
  const windowClosed = nowMs > rotisserie.scheduledAtMs + RODIZIO_CHECKIN_LATE_MS;
  const allPresentAfterStart =
    nowMs >= rotisserie.scheduledAtMs &&
    rotisserie.validCheckinsCount >= 2 &&
    rotisserie.validCheckinsCount === rotisserie.confirmedIds.length;
  return windowClosed || allPresentAfterStart;
}

export function requestBrowserGpsPosition(): Promise<{
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  timestampMs: number;
}> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const err = new Error(
        'Localização indisponível neste dispositivo ou navegador.',
      ) as RodizioApiError;
      err.code = 'LOCATION_UNAVAILABLE';
      reject(err);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: position.coords.accuracy ?? 0,
          timestampMs: position.timestamp || Date.now(),
        });
      },
      (geoErr) => {
        const err = new Error(
          geoErr.code === geoErr.PERMISSION_DENIED
            ? 'Permissão de localização negada. Ative o acesso ao GPS nas configurações do navegador para fazer check-in.'
            : geoErr.code === geoErr.TIMEOUT
              ? 'Tempo esgotado ao buscar seu sinal de GPS. Tente novamente perto de uma janela ou área aberta.'
              : 'Localização indisponível no momento. Verifique se o GPS do dispositivo está ativado.',
        ) as RodizioApiError;
        err.code =
          geoErr.code === geoErr.PERMISSION_DENIED
            ? 'PERMISSION_DENIED'
            : 'LOCATION_UNAVAILABLE';
        reject(err);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      },
    );
  });
}
