import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

const PROJECT_ID = firebaseConfig.projectId;
const DATABASE_ID = firebaseConfig.firestoreDatabaseId || '(default)';
const API_KEY = firebaseConfig.apiKey;

export const FIRESTORE_DOC_ROOT = `projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;
const FIRESTORE_BASE_URL = `https://firestore.googleapis.com/v1/${FIRESTORE_DOC_ROOT}`;

export interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  createdAtMs: number;
  idToken: string;
}

export interface FirestoreValue {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  stringValue?: string;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

export interface FirestoreDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
  createTime?: string;
  updateTime?: string;
}

export interface FirestoreFieldTransform {
  fieldPath: string;
  setToServerValue: 'REQUEST_TIME';
}

export interface FirestoreWrite {
  update?: {
    name: string;
    fields: Record<string, FirestoreValue>;
  };
  updateMask?: {
    fieldPaths: string[];
  };
  updateTransforms?: FirestoreFieldTransform[];
  currentDocument?: {
    exists?: boolean;
  };
  delete?: string;
}

export class FirestoreTimestampValue {
  constructor(public readonly isoString: string) {}
}

export class FirestoreDoubleValue {
  constructor(public readonly value: number) {}
}

export class FirestoreRestError extends Error {
  constructor(
    public readonly status: number,
    public readonly firestoreStatus: string,
    message: string,
  ) {
    super(message);
    this.name = 'FirestoreRestError';
  }
}

export function docResourceName(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  return `${FIRESTORE_DOC_ROOT}/${clean}`;
}

export function encodeFirestoreValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) {
    return { nullValue: null };
  }
  if (value instanceof FirestoreTimestampValue) {
    return { timestampValue: value.isoString };
  }
  if (value instanceof FirestoreDoubleValue) {
    return { doubleValue: value.value };
  }
  if (value instanceof Date) {
    return { timestampValue: value.toISOString() };
  }
  if (typeof value === 'boolean') {
    return { booleanValue: value };
  }
  if (typeof value === 'number') {
    if (Number.isInteger(value)) {
      return { integerValue: String(value) };
    }
    return { doubleValue: value };
  }
  if (typeof value === 'string') {
    return { stringValue: value };
  }
  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value.map((item) => encodeFirestoreValue(item)),
      },
    };
  }
  if (typeof value === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

export function encodeFirestoreFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      fields[key] = encodeFirestoreValue(val);
    }
  }
  return fields;
}

export function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return null;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('stringValue' in val) return val.stringValue ?? '';
  if ('arrayValue' in val) {
    return (val.arrayValue?.values ?? []).map((item) => decodeFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue?.fields ?? {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return null;
}

export function decodeFirestoreDoc<T = Record<string, unknown>>(
  doc: FirestoreDocument,
): { id: string; data: T } {
  const parts = doc.name.split('/');
  const id = parts[parts.length - 1] || '';
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields ?? {})) {
    data[k] = decodeFirestoreValue(v);
  }
  return { id, data: data as T };
}

export async function verifyBearerToken(
  authHeader: string | undefined,
): Promise<VerifiedCaller | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096 || !API_KEY) {
    return null;
  }
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!resp.ok) return null;
    const payload = (await resp.json()) as {
      users?: {
        localId?: string;
        emailVerified?: boolean;
        displayName?: string;
        email?: string;
        createdAt?: string;
      }[];
    };
    const user = payload.users?.[0];
    if (!user?.localId) return null;
    const fallbackName = (user.email || 'Atleta').split('@')[0];
    const parsedCreatedAt = Number(user.createdAt);
    return {
      uid: user.localId,
      email: (user.email || '').trim().toLowerCase(),
      emailVerified: Boolean(user.emailVerified),
      displayName: (user.displayName || fallbackName).trim().slice(0, 40) || 'Atleta',
      createdAtMs: Number.isFinite(parsedCreatedAt) && parsedCreatedAt > 0 ? parsedCreatedAt : 0,
      idToken,
    };
  } catch {
    return null;
  }
}

async function parseErrorResponse(resp: Response): Promise<FirestoreRestError> {
  let firestoreStatus = 'UNKNOWN';
  let message = `Firestore HTTP ${resp.status}`;
  try {
    const raw = (await resp.json()) as {
      error?: { status?: string; message?: string };
    };
    if (raw?.error?.status) firestoreStatus = raw.error.status;
    if (raw?.error?.message) message = raw.error.message;
  } catch {
    // Ignore non-JSON error body
  }
  return new FirestoreRestError(resp.status, firestoreStatus, message);
}

export async function fsGetDoc<T = Record<string, unknown>>(
  relativePath: string,
  idToken: string,
): Promise<{ id: string; data: T } | null> {
  const clean = relativePath.replace(/^\/+/, '');
  const resp = await fetch(`${FIRESTORE_BASE_URL}/${clean}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (resp.status === 404) return null;
  if (!resp.ok) {
    throw await parseErrorResponse(resp);
  }
  const doc = (await resp.json()) as FirestoreDocument;
  return decodeFirestoreDoc<T>(doc);
}

export async function fsListCollection<T = Record<string, unknown>>(
  relativeCollectionPath: string,
  idToken: string,
  pageSize = 50,
): Promise<{ id: string; data: T }[]> {
  const clean = relativeCollectionPath.replace(/^\/+/, '');
  const resp = await fetch(`${FIRESTORE_BASE_URL}/${clean}?pageSize=${pageSize}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (resp.status === 404) return [];
  if (!resp.ok) {
    throw await parseErrorResponse(resp);
  }
  const payload = (await resp.json()) as { documents?: FirestoreDocument[] };
  return (payload.documents ?? []).map((doc) => decodeFirestoreDoc<T>(doc));
}

export async function fsRunQuery<T = Record<string, unknown>>(
  structuredQuery: Record<string, unknown>,
  idToken: string,
): Promise<{ id: string; data: T }[]> {
  const resp = await fetch(`${FIRESTORE_BASE_URL}:runQuery`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ structuredQuery }),
  });
  if (!resp.ok) {
    throw await parseErrorResponse(resp);
  }
  const rows = (await resp.json()) as { document?: FirestoreDocument }[];
  return rows
    .filter((row): row is { document: FirestoreDocument } => Boolean(row.document))
    .map((row) => decodeFirestoreDoc<T>(row.document));
}

export async function fsCommitWrites(writes: FirestoreWrite[], idToken: string): Promise<void> {
  if (writes.length === 0) return;
  const resp = await fetch(`${FIRESTORE_BASE_URL}:commit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ writes }),
  });
  if (!resp.ok) {
    throw await parseErrorResponse(resp);
  }
}

export function buildCreateWrite(
  relativePath: string,
  data: Record<string, unknown>,
  serverTimestampFields: string[] = [],
): FirestoreWrite {
  return {
    update: {
      name: docResourceName(relativePath),
      fields: encodeFirestoreFields(data),
    },
    updateTransforms:
      serverTimestampFields.length > 0
        ? serverTimestampFields.map((fieldPath) => ({
            fieldPath,
            setToServerValue: 'REQUEST_TIME',
          }))
        : undefined,
    currentDocument: { exists: false },
  };
}

export function buildPatchWrite(
  relativePath: string,
  data: Record<string, unknown>,
  serverTimestampFields: string[] = [],
): FirestoreWrite {
  const fieldPaths = Object.keys(data);
  return {
    update: {
      name: docResourceName(relativePath),
      fields: encodeFirestoreFields(data),
    },
    updateMask: { fieldPaths },
    updateTransforms:
      serverTimestampFields.length > 0
        ? serverTimestampFields.map((fieldPath) => ({
            fieldPath,
            setToServerValue: 'REQUEST_TIME',
          }))
        : undefined,
    currentDocument: { exists: true },
  };
}
