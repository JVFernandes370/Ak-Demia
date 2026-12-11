import crypto from 'crypto';
import {
  buildCreateWrite,
  buildPatchWrite,
  FirestoreRestError,
  fsCommitWrites,
  fsGetDoc,
  fsListCollection,
  fsRunQuery,
  verifyBearerToken,
  type VerifiedCaller,
} from './firestoreRest.ts';
import { selectDynamicTemplate } from './notificationCatalog.ts';

export const REFERRAL_REWARD_POINTS = 1;
export const REFERRAL_REWARD_ORIGIN = 'Indicação de novo usuário';
export const MAX_NEW_ACCOUNT_AGE_MS = 48 * 60 * 60 * 1000; // 48 hours from Firebase Auth creation

const CODE_REGEX = /^[A-Z0-9]{6,12}$/;
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

interface ReferralEngineResponse {
  status: number;
  body: Record<string, unknown>;
}

interface ReferralCodeRecord {
  code: string;
  ownerId: string;
  ownerName: string;
  active: boolean;
}

interface ReferralDocRecord {
  referrerId: string;
  referrerName: string;
  referredUserId: string;
  referredName: string;
  referralCode: string;
  status: string;
}

interface UserProfileDoc {
  displayName?: string;
}

// --- Sliding-window anti-abuse rate limiter ---

const RATE_LIMIT_BUCKETS = new Map<string, number[]>();

export function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number,
  nowMs = Date.now(),
): boolean {
  const existing = RATE_LIMIT_BUCKETS.get(bucketKey) ?? [];
  const fresh = existing.filter((ts) => nowMs - ts < windowMs);
  if (fresh.length >= maxRequests) {
    RATE_LIMIT_BUCKETS.set(bucketKey, fresh);
    return false;
  }
  fresh.push(nowMs);
  RATE_LIMIT_BUCKETS.set(bucketKey, fresh);
  // Prevent unbounded memory growth
  if (RATE_LIMIT_BUCKETS.size > 4000) {
    for (const [key, list] of RATE_LIMIT_BUCKETS.entries()) {
      const stillFresh = list.filter((ts) => nowMs - ts < windowMs);
      if (stillFresh.length === 0) {
        RATE_LIMIT_BUCKETS.delete(key);
      } else {
        RATE_LIMIT_BUCKETS.set(key, stillFresh);
      }
    }
  }
  return true;
}

export function resetRateLimitsForTests(): void {
  RATE_LIMIT_BUCKETS.clear();
}

// --- Pure Validation & Code Helpers (exported for unit tests) ---

export function normalizeReferralCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

export function isValidReferralCodeFormat(code: string): boolean {
  return CODE_REGEX.test(code);
}

/**
 * Deterministic 8-char code matching deriveFriendCode() in src/lib/gymService.ts
 * so every user has one unified, memorable referral & friend code.
 */
export function deriveReferralCode(uid: string): string {
  let h1 = 2166136261;
  let h2 = 16777619;
  for (let i = 0; i < uid.length; i += 1) {
    const c = uid.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ (c + i * 31), 2246822519);
  }
  const unsigned1 = h1 >>> 0;
  const unsigned2 = h2 >>> 0;
  let out = 'FF';
  let seed = unsigned1;
  for (let i = 0; i < 3; i += 1) {
    out += ALPHABET[seed % ALPHABET.length];
    seed = Math.floor(seed / ALPHABET.length);
  }
  seed = unsigned2;
  for (let i = 0; i < 3; i += 1) {
    out += ALPHABET[seed % ALPHABET.length];
    seed = Math.floor(seed / ALPHABET.length);
  }
  return out;
}

function generateFallbackReferralCode(): string {
  const bytes = crypto.randomBytes(6);
  let out = 'FF';
  for (let i = 0; i < 6; i += 1) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

export function isEligibleNewAccount(createdAtMs: number, nowMs = Date.now()): boolean {
  if (!Number.isFinite(createdAtMs) || createdAtMs <= 0) return false;
  const ageMs = nowMs - createdAtMs;
  // Allow slight clock skew up to 5 minutes ahead, cap age at 48h
  return ageMs >= -5 * 60 * 1000 && ageMs <= MAX_NEW_ACCOUNT_AGE_MS;
}

export function isSelfReferral(callerUid: string, ownerId: string): boolean {
  return Boolean(callerUid && ownerId && callerUid === ownerId);
}

function sanitizeDisplayName(value: unknown, fallback: string): string {
  const clean = typeof value === 'string' ? value.trim() : '';
  return (clean || fallback || 'Atleta').slice(0, 40);
}

function resolveDateKeyInTimezone(timezone: unknown, now = new Date()): string {
  const tzCandidate =
    typeof timezone === 'string' && timezone.trim().length >= 3 && timezone.trim().length <= 64
      ? timezone.trim()
      : 'America/Sao_Paulo';
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: tzCandidate,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const formatted = formatter.format(now);
    if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(formatted)) {
      return formatted;
    }
  } catch {
    // Fallback to Sao Paulo timezone below
  }
  const fallbackFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fallbackFormatter.format(now);
}

function sanitizeClientIp(ip: string | undefined): string {
  if (!ip) return 'unknown';
  const first = ip.split(',')[0]?.trim() || 'unknown';
  return first.slice(0, 64);
}

// --- Action 1: Ensure / Sync Exclusive Referral Code ---

async function handleEnsureCode(
  caller: VerifiedCaller,
  rawBody: Record<string, unknown>,
): Promise<ReferralEngineResponse> {
  if (!checkRateLimit(`ref_ensure:${caller.uid}`, 30, 10 * 60 * 1000)) {
    return {
      status: 429,
      body: { error: 'Muitas solicitações em sequência. Aguarde alguns instantes.' },
    };
  }

  const userProfile = await fsGetDoc<UserProfileDoc>(`users/${caller.uid}`, caller.idToken);
  if (!userProfile) {
    return {
      status: 409,
      body: {
        code: 'PROFILE_PENDING',
        error: 'Seu perfil ainda está sendo inicializado. Tente novamente em instantes.',
      },
    };
  }

  const requestedName = typeof rawBody.displayName === 'string' ? rawBody.displayName : '';
  const canonicalName = sanitizeDisplayName(
    userProfile.data.displayName || requestedName || caller.displayName,
    caller.displayName,
  );

  // 1. Check if caller already owns a registered referral code
  const ownedDocs = await fsRunQuery<ReferralCodeRecord>(
    {
      from: [{ collectionId: 'referralCodes' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'ownerId' },
          op: 'EQUAL',
          value: { stringValue: caller.uid },
        },
      },
      limit: 1,
    },
    caller.idToken,
  );

  if (ownedDocs.length > 0) {
    const existing = ownedDocs[0];
    if (existing.data.ownerName !== canonicalName) {
      try {
        await fsCommitWrites(
          [
            buildPatchWrite(
              `referralCodes/${existing.id}`,
              { ownerName: canonicalName },
              ['updatedAt'],
            ),
          ],
          caller.idToken,
        );
      } catch {
        // Non-fatal display name sync error
      }
    }
    return {
      status: 200,
      body: {
        code: existing.data.code || existing.id,
        ownerName: canonicalName,
        created: false,
      },
    };
  }

  // 2. Register deterministic code (with cryptographic fallback on rare collision)
  const candidates = [
    deriveReferralCode(caller.uid),
    generateFallbackReferralCode(),
    generateFallbackReferralCode(),
    generateFallbackReferralCode(),
    generateFallbackReferralCode(),
  ];

  for (const candidate of candidates) {
    if (!isValidReferralCodeFormat(candidate)) continue;
    const existingByCode = await fsGetDoc<ReferralCodeRecord>(
      `referralCodes/${candidate}`,
      caller.idToken,
    );
    if (existingByCode) {
      if (existingByCode.data.ownerId === caller.uid) {
        return {
          status: 200,
          body: {
            code: existingByCode.data.code || candidate,
            ownerName: canonicalName,
            created: false,
          },
        };
      }
      // Taken by someone else; try next fallback
      continue;
    }

    try {
      await fsCommitWrites(
        [
          buildCreateWrite(
            `referralCodes/${candidate}`,
            {
              code: candidate,
              ownerId: caller.uid,
              ownerName: canonicalName,
              active: true,
            },
            ['createdAt', 'updatedAt'],
          ),
        ],
        caller.idToken,
      );
      return {
        status: 201,
        body: {
          code: candidate,
          ownerName: canonicalName,
          created: true,
        },
      };
    } catch (err) {
      if (
        err instanceof FirestoreRestError &&
        (err.firestoreStatus === 'ALREADY_EXISTS' || err.firestoreStatus === 'FAILED_PRECONDITION')
      ) {
        const raced = await fsGetDoc<ReferralCodeRecord>(
          `referralCodes/${candidate}`,
          caller.idToken,
        );
        if (raced && raced.data.ownerId === caller.uid) {
          return {
            status: 200,
            body: {
              code: raced.data.code || candidate,
              ownerName: canonicalName,
              created: false,
            },
          };
        }
        continue;
      }
      throw err;
    }
  }

  return {
    status: 500,
    body: { error: 'Não foi possível gerar seu código de indicação agora. Tente novamente.' },
  };
}

// --- Action 2: Claim Referral & Credit +1 Foguinho Atomically ---

async function handleClaimReferral(
  caller: VerifiedCaller,
  rawBody: Record<string, unknown>,
  clientIp: string,
): Promise<ReferralEngineResponse> {
  if (
    !checkRateLimit(`ref_claim_uid:${caller.uid}`, 10, 10 * 60 * 1000) ||
    !checkRateLimit(`ref_claim_ip:${clientIp}`, 25, 60 * 60 * 1000)
  ) {
    return {
      status: 429,
      body: {
        code: 'RATE_LIMITED',
        error: 'Muitas tentativas de validação de indicação. Aguarde antes de tentar novamente.',
      },
    };
  }

  const code = normalizeReferralCode(rawBody.code);
  if (!isValidReferralCodeFormat(code)) {
    return {
      status: 400,
      body: {
        code: 'INVALID_CODE',
        error: 'Código de indicação inválido.',
      },
    };
  }

  // 1. Idempotency check: each user can only ever be referred ONCE
  const existingReferral = await fsGetDoc<ReferralDocRecord>(
    `referrals/${caller.uid}`,
    caller.idToken,
  );
  if (existingReferral) {
    return {
      status: 200,
      body: {
        status: 'already_claimed',
        referrerName: existingReferral.data.referrerName,
        pointsAwarded: 0,
      },
    };
  }

  // 2. Verify caller profile is bootstrapped (required by Firestore rules hasParentUser)
  const callerProfile = await fsGetDoc<UserProfileDoc>(`users/${caller.uid}`, caller.idToken);
  if (!callerProfile) {
    return {
      status: 409,
      body: {
        code: 'PROFILE_PENDING',
        error: 'Seu perfil ainda está sendo finalizado. Aguarde um instante.',
      },
    };
  }

  // 3. Look up and validate referral code owner
  const codeDoc = await fsGetDoc<ReferralCodeRecord>(`referralCodes/${code}`, caller.idToken);
  if (!codeDoc || !codeDoc.data.active) {
    return {
      status: 404,
      body: {
        code: 'INVALID_CODE',
        error: 'Este link de indicação não foi encontrado ou está inativo.',
      },
    };
  }

  const referrerId = codeDoc.data.ownerId;
  const referrerName = sanitizeDisplayName(codeDoc.data.ownerName, 'Atleta ForjaFit');

  // 4. Strictly forbid self-referral
  if (isSelfReferral(caller.uid, referrerId)) {
    return {
      status: 400,
      body: {
        code: 'SELF_REFERRAL',
        error: 'Autoindicação não é permitida. Compartilhe seu link com novos amigos!',
      },
    };
  }

  // 5. Anti-fraud: ensure account is genuinely a new registration (<= 48h old) with no prior workout history
  if (!isEligibleNewAccount(caller.createdAtMs, Date.now())) {
    return {
      status: 409,
      body: {
        code: 'ACCOUNT_NOT_ELIGIBLE',
        error: 'O programa Indique e Ganhe é válido apenas para novos cadastros.',
      },
    };
  }

  const existingLogs = await fsListCollection(`users/${caller.uid}/workoutLogs`, caller.idToken, 1);
  if (existingLogs.length > 0) {
    return {
      status: 409,
      body: {
        code: 'ACCOUNT_NOT_ELIGIBLE',
        error: 'Esta conta já possui histórico de treinos e não se qualifica como novo cadastro.',
      },
    };
  }

  const referredName = sanitizeDisplayName(
    callerProfile.data.displayName || caller.displayName,
    caller.displayName,
  );
  const dateKey = resolveDateKeyInTimezone(rawBody.timezone);
  const notificationId = `ref_${caller.uid.slice(0, 24)}_${Date.now().toString(36)}`.replace(
    /[^a-zA-Z0-9_\-]/g,
    '',
  );

  const renderedRewardNotif = selectDynamicTemplate({
    eventKey: 'referral_reward',
    personality: 'equilibrado',
    variables: {
      amigo: referredName,
      pontos: REFERRAL_REWARD_POINTS,
    },
  });

  // 6. Atomic all-or-nothing commit: Referral + Immutable +1 Foguinho Reward + Referrer Notification
  try {
    await fsCommitWrites(
      [
        buildCreateWrite(
          `referrals/${caller.uid}`,
          {
            referrerId,
            referrerName,
            referredUserId: caller.uid,
            referredName,
            referralCode: code,
            status: 'completed',
          },
          ['createdAt', 'convertedAt'],
        ),
        buildCreateWrite(
          `referralRewards/${caller.uid}`,
          {
            referralId: caller.uid,
            userId: referrerId,
            referredUserId: caller.uid,
            referredName,
            points: REFERRAL_REWARD_POINTS,
            origin: REFERRAL_REWARD_ORIGIN,
            dateKey,
          },
          ['createdAt'],
        ),
        buildCreateWrite(
          `users/${referrerId}/notifications/${notificationId}`,
          {
            userId: referrerId,
            actorId: caller.uid,
            rotisserieId: `referral_${caller.uid}`,
            type: 'referral_reward',
            category: 'referral',
            eventKey: 'referral_reward',
            tone: renderedRewardNotif?.tone ?? 'divertido',
            templateId: renderedRewardNotif?.templateId ?? 'ref_div_reward',
            dedupeKey: `ref_rw_${caller.uid}`,
            deepLink: 'perfil#indique-e-ganhe-section',
            isTransactional: true,
            deferredUntilMs: 0,
            title: (renderedRewardNotif?.title ?? '+1 Foguinho por indicação!').slice(0, 100),
            body: (
              renderedRewardNotif?.body ??
              `${referredName} concluiu o cadastro pelo seu link. Origem: ${REFERRAL_REWARD_ORIGIN}.`
            ).slice(0, 300),
            read: false,
          },
          ['createdAt'],
        ),
      ],
      caller.idToken,
    );

    return {
      status: 201,
      body: {
        status: 'claimed',
        referrerName,
        pointsAwarded: REFERRAL_REWARD_POINTS,
        origin: REFERRAL_REWARD_ORIGIN,
      },
    };
  } catch (err) {
    // Handle concurrent duplicate claim gracefully with zero duplicate rewards
    if (
      err instanceof FirestoreRestError &&
      (err.firestoreStatus === 'ALREADY_EXISTS' || err.firestoreStatus === 'FAILED_PRECONDITION')
    ) {
      const racedReferral = await fsGetDoc<ReferralDocRecord>(
        `referrals/${caller.uid}`,
        caller.idToken,
      );
      if (racedReferral) {
        return {
          status: 200,
          body: {
            status: 'already_claimed',
            referrerName: racedReferral.data.referrerName,
            pointsAwarded: 0,
          },
        };
      }
    }
    throw err;
  }
}

// --- Public Router Entry Point ---

export async function handleReferralRequest(
  action: string,
  authHeader: string | undefined,
  rawBody: unknown,
  clientIp?: string,
): Promise<ReferralEngineResponse> {
  const caller = await verifyBearerToken(authHeader);
  if (!caller) {
    return {
      status: 401,
      body: { error: 'Sessão inválida ou expirada. Faça login novamente.' },
    };
  }
  if (!caller.emailVerified) {
    return {
      status: 403,
      body: {
        code: 'EMAIL_NOT_VERIFIED',
        error: 'Confirme seu e-mail antes de ativar o programa Indique e Ganhe.',
      },
    };
  }

  const body =
    rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)
      ? (rawBody as Record<string, unknown>)
      : {};
  const safeIp = sanitizeClientIp(clientIp);

  try {
    switch (action) {
      case 'ensure-code':
        return await handleEnsureCode(caller, body);
      case 'claim':
        return await handleClaimReferral(caller, body, safeIp);
      default:
        return {
          status: 404,
          body: { error: 'Ação de indicação não encontrada.' },
        };
    }
  } catch (err) {
    if (err instanceof FirestoreRestError) {
      console.error(`Referral Firestore error [${action}]:`, err.status, err.firestoreStatus, err.message);
      if (err.status === 403) {
        return {
          status: 403,
          body: { error: 'Operação bloqueada pelas regras de segurança.' },
        };
      }
    } else {
      console.error(`Referral engine error [${action}]:`, err);
    }
    return {
      status: 500,
      body: { error: 'Erro interno ao processar a indicação. Tente novamente em instantes.' },
    };
  }
}
