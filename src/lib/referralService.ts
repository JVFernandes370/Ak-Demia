import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import type { ReferralRecord, ReferralReward, ReferralStats } from '../types/gym';

const PENDING_REFERRAL_STORAGE_KEY = 'forjafit_pending_referral_v1';
const PENDING_REFERRAL_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const CODE_REGEX = /^[A-Z0-9]{6,12}$/;

interface StoredReferralPayload {
  code: string;
  capturedAtMs: number;
}

export function normalizeReferralCode(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

export function isValidReferralCode(code: string | null | undefined): boolean {
  if (!code) return false;
  return CODE_REGEX.test(code);
}

function persistPendingReferral(code: string): void {
  const payload: StoredReferralPayload = {
    code,
    capturedAtMs: Date.now(),
  };
  const serialized = JSON.stringify(payload);
  try {
    window.localStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, serialized);
  } catch {
    // Ignore storage quota / private-mode restrictions
  }
  try {
    window.sessionStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, serialized);
  } catch {
    // Ignore storage restrictions
  }
}

function readStoredReferral(storage: Storage): string | null {
  try {
    const raw = storage.getItem(PENDING_REFERRAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredReferralPayload>;
    const clean = normalizeReferralCode(parsed.code);
    const ts = Number(parsed.capturedAtMs || 0);
    if (!isValidReferralCode(clean)) {
      storage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
      return null;
    }
    if (ts > 0 && Date.now() - ts > PENDING_REFERRAL_TTL_MS) {
      storage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
      return null;
    }
    return clean;
  } catch {
    return null;
  }
}

/**
 * Reads ?ref=<CODE> or ?indicacao=<CODE> from the current URL, persists it across
 * refreshes/redirects/verification tabs, and returns the active pending referral code.
 */
export function captureReferralCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    const paramRaw = url.searchParams.get('ref') || url.searchParams.get('indicacao');
    const clean = normalizeReferralCode(paramRaw);
    if (isValidReferralCode(clean)) {
      persistPendingReferral(clean);
      url.searchParams.delete('ref');
      url.searchParams.delete('indicacao');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      return clean;
    }
  } catch {
    // Fallback to stored value
  }
  return getPendingReferralCode();
}

export function getPendingReferralCode(): string | null {
  if (typeof window === 'undefined') return null;
  const fromLocal = readStoredReferral(window.localStorage);
  if (fromLocal) {
    // Keep sessionStorage mirrored
    persistPendingReferral(fromLocal);
    return fromLocal;
  }
  const fromSession = readStoredReferral(window.sessionStorage);
  if (fromSession) {
    persistPendingReferral(fromSession);
    return fromSession;
  }
  return null;
}

export function clearPendingReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
  } catch {
    // Ignore
  }
  try {
    window.sessionStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function getReferralShareUrl(code: string): string {
  const clean = normalizeReferralCode(code);
  if (typeof window === 'undefined') return `/?ref=${encodeURIComponent(clean)}`;
  return `${window.location.origin}/?ref=${encodeURIComponent(clean)}`;
}

export function getReferralWhatsAppUrl(code: string, referrerName?: string): string {
  const link = getReferralShareUrl(code);
  const firstName = (referrerName || '').trim().split(/\s+/)[0];
  const greeting = firstName
    ? `Oi! ${firstName} te convidou para treinar no ForjaFit 🔥`
    : 'Te convidei para treinar no ForjaFit 🔥';
  const text = `${greeting}\nMonte seus treinos com IA, acompanhe sua evolução e entre no nosso ranking.\nCadastre-se pelo meu link: ${link}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function shareReferralLink(
  code: string,
  referrerName?: string,
): Promise<'shared' | 'copied' | 'cancelled'> {
  const url = getReferralShareUrl(code);
  const firstName = (referrerName || '').trim().split(/\s+/)[0];
  const text = firstName
    ? `${firstName} te convidou para treinar no ForjaFit! Cadastre-se pelo link:`
    : 'Venha treinar comigo no ForjaFit! Cadastre-se pelo meu link de indicação:';

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: 'Convite ForjaFit — Indique e Ganhe 🔥',
        text,
        url,
      });
      return 'shared';
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to clipboard copy
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(url);
    return 'copied';
  }
  throw new Error('Não foi possível copiar o link neste dispositivo.');
}

async function callReferralApi<T>(
  action: 'ensure-code' | 'claim',
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; data: T & { code?: string; error?: string } }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Faça login para continuar.');
  }
  const idToken = (await user.getIdToken()).trim();
  const response = await fetch(`/api/referrals/${encodeURIComponent(action)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  let data = {} as T & { code?: string; error?: string };
  try {
    data = (await response.json()) as T & { code?: string; error?: string };
  } catch {
    // Non-JSON response fallback
  }
  return { ok: response.ok, status: response.status, data };
}

export async function ensureMyReferralCode(displayName?: string): Promise<string | null> {
  const res = await callReferralApi<{ code?: string }>('ensure-code', {
    displayName: displayName || '',
  });
  if (!res.ok) return null;
  const clean = normalizeReferralCode(res.data.code);
  return isValidReferralCode(clean) ? clean : null;
}

export interface ClaimReferralOutcome {
  outcome:
    | 'claimed'
    | 'already_claimed'
    | 'self_referral'
    | 'not_eligible'
    | 'invalid_code'
    | 'profile_pending'
    | 'rate_limited'
    | 'error';
  referrerName?: string;
  message?: string;
}

export async function claimPendingReferral(code: string): Promise<ClaimReferralOutcome> {
  const clean = normalizeReferralCode(code);
  if (!isValidReferralCode(clean)) {
    return { outcome: 'invalid_code', message: 'Código de indicação inválido.' };
  }

  let timezone = 'America/Sao_Paulo';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  } catch {
    // Fallback timezone
  }

  const res = await callReferralApi<{
    status?: string;
    referrerName?: string;
    pointsAwarded?: number;
  }>('claim', {
    code: clean,
    timezone,
  });

  if (res.ok) {
    if (res.data.status === 'claimed') {
      return {
        outcome: 'claimed',
        referrerName: res.data.referrerName,
        message: res.data.referrerName
          ? `Indicação de ${res.data.referrerName} confirmada! +1 Foguinho creditado.`
          : 'Indicação confirmada com sucesso!',
      };
    }
    return {
      outcome: 'already_claimed',
      referrerName: res.data.referrerName,
    };
  }

  const errCode = res.data.code;
  if (errCode === 'SELF_REFERRAL') {
    return { outcome: 'self_referral', message: res.data.error };
  }
  if (errCode === 'ACCOUNT_NOT_ELIGIBLE') {
    return { outcome: 'not_eligible', message: res.data.error };
  }
  if (errCode === 'INVALID_CODE') {
    return { outcome: 'invalid_code', message: res.data.error };
  }
  if (errCode === 'PROFILE_PENDING') {
    return { outcome: 'profile_pending', message: res.data.error };
  }
  if (errCode === 'RATE_LIMITED' || res.status === 429) {
    return { outcome: 'rate_limited', message: res.data.error };
  }
  return { outcome: 'error', message: res.data.error || 'Erro ao validar indicação.' };
}

export function subscribeToMyReferrals(
  uid: string,
  onChange: (referrals: ReferralRecord[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'referrals'),
    where('referrerId', '==', uid),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ReferralRecord, 'id'>) }))
        .sort((a, b) => (b.convertedAt?.seconds ?? b.createdAt?.seconds ?? 0) - (a.convertedAt?.seconds ?? a.createdAt?.seconds ?? 0));
      onChange(items);
    },
    (err) => {
      console.error('Error listening to referrals:', err);
    },
  );
}

export function subscribeToMyReferralRewards(
  uid: string,
  onChange: (rewards: ReferralReward[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'referralRewards'),
    where('userId', '==', uid),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ReferralReward, 'id'>) }))
        .sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      onChange(items);
    },
    (err) => {
      console.error('Error listening to referral rewards:', err);
    },
  );
}

export function computeReferralStats(
  referrals: ReferralRecord[],
  rewards: ReferralReward[],
): ReferralStats {
  const totalReferrals = referrals.length;
  const validReferrals = referrals.filter((r) => r.status === 'completed').length;
  const totalPoints = rewards.reduce((sum, r) => sum + (Number.isFinite(r.points) ? r.points : 0), 0);
  return {
    totalReferrals,
    validReferrals,
    totalPoints,
  };
}
