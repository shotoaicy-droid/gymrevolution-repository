/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Request } from 'express';

export const FIREBASE_PROJECT_ID = 'encouraging-dolphin-rw1xt';
export const FIRESTORE_DATABASE_ID = 'ai-studio-gymrevolution-1aa0af49-148c-461b-b01c-3c9496936035';
export const FIRESTORE_API_BASE = 'https://firestore.googleapis.com/v1';
export const FIRESTORE_DB_ROOT = `projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}`;
export const FIRESTORE_DOCS_ROOT = `${FIRESTORE_DB_ROOT}/documents`;

export const SERVER_TIMESTAMP = Symbol('FIRESTORE_SERVER_TIMESTAMP');

export interface FirestoreRawDocument {
  name: string;
  fields?: Record<string, FirestoreRawValue>;
  createTime?: string;
  updateTime?: string;
}

export type FirestoreRawValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { referenceValue: string }
  | { arrayValue: { values?: FirestoreRawValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRawValue> } };

export interface FirestoreDocResult<T = Record<string, any>> {
  id: string;
  path: string;
  data: T;
  createTime?: string;
  updateTime?: string;
}

export interface FirestorePrecondition {
  exists?: boolean;
  updateTime?: string;
}

export interface FirestoreFieldTransform {
  fieldPath: string;
  setToServerValue: 'REQUEST_TIME';
}

export interface FirestoreCommitWrite {
  update?: {
    name: string;
    fields: Record<string, FirestoreRawValue>;
  };
  delete?: string;
  updateMask?: {
    fieldPaths: string[];
  };
  updateTransforms?: FirestoreFieldTransform[];
  currentDocument?: FirestorePrecondition;
}

export class FirestoreRestError extends Error {
  httpStatus: number;
  firestoreStatus: string;

  constructor(httpStatus: number, firestoreStatus: string, message: string) {
    super(message);
    this.name = 'FirestoreRestError';
    this.httpStatus = httpStatus;
    this.firestoreStatus = firestoreStatus;
  }
}

export function isValidFirestoreDocId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(id);
}

export function assertValidDocId(id: string, label = 'document ID'): string {
  const cleaned = typeof id === 'string' ? id.trim() : '';
  if (!isValidFirestoreDocId(cleaned)) {
    throw new FirestoreRestError(400, 'INVALID_ARGUMENT', `Invalid ${label}.`);
  }
  return cleaned;
}

export function buildDocName(collection: string, docId: string): string {
  return `${FIRESTORE_DOCS_ROOT}/${collection}/${assertValidDocId(docId, `${collection} id`)}`;
}

export function extractBearerToken(req?: Request | null): string | undefined {
  if (!req) return undefined;
  const authHeader = (req.headers?.authorization || '').trim();
  if (!authHeader.toLowerCase().startsWith('bearer ')) return undefined;
  const token = authHeader.slice(7).trim();
  return token || undefined;
}

function buildAuthHeaders(idToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (idToken && idToken.trim()) {
    headers.Authorization = `Bearer ${idToken.trim()}`;
  }
  return headers;
}

export function toFirestoreValue(val: unknown): FirestoreRawValue {
  if (val === null) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { nullValue: null };
    if (Number.isInteger(val) && Math.abs(val) <= Number.MAX_SAFE_INTEGER) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (val instanceof Date) return { timestampValue: val.toISOString() };
  if (Array.isArray(val)) {
    const items = val.filter((v) => v !== undefined && v !== SERVER_TIMESTAMP).map((v) => toFirestoreValue(v));
    return { arrayValue: items.length > 0 ? { values: items } : {} };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreRawValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v === undefined || v === SERVER_TIMESTAMP) continue;
      fields[k] = toFirestoreValue(v);
    }
    return { mapValue: Object.keys(fields).length > 0 ? { fields } : {} };
  }
  return { stringValue: String(val) };
}

export function fromFirestoreValue(val?: FirestoreRawValue): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('stringValue' in val) return val.stringValue;
  if ('referenceValue' in val) return val.referenceValue;
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map((item) => fromFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

export function fromFirestoreDoc<T = Record<string, any>>(doc: FirestoreRawDocument): FirestoreDocResult<T> {
  const parts = doc.name.split('/');
  const id = parts[parts.length - 1] || '';
  const data: Record<string, any> = {};
  if (doc.fields) {
    for (const [k, v] of Object.entries(doc.fields)) {
      data[k] = fromFirestoreValue(v);
    }
  }
  return {
    id,
    path: doc.name,
    data: data as T,
    createTime: doc.createTime,
    updateTime: doc.updateTime,
  };
}

/**
 * Splits a plain JS object into encoded Firestore fields plus `updateTransforms`
 * for any nested or top-level `SERVER_TIMESTAMP` symbols.
 */
function encodeFieldsAndTransforms(
  obj: Record<string, unknown>,
  prefix = ''
): {
  fields: Record<string, FirestoreRawValue>;
  transforms: FirestoreFieldTransform[];
  plainKeys: string[];
} {
  const fields: Record<string, FirestoreRawValue> = {};
  const transforms: FirestoreFieldTransform[] = [];
  const plainKeys: string[] = [];

  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined) continue;
    const fieldPath = prefix ? `${prefix}.${key}` : key;
    if (val === SERVER_TIMESTAMP) {
      transforms.push({ fieldPath, setToServerValue: 'REQUEST_TIME' });
      continue;
    }
    if (
      val !== null &&
      typeof val === 'object' &&
      !(val instanceof Date) &&
      !Array.isArray(val)
    ) {
      const nested = encodeFieldsAndTransforms(val as Record<string, unknown>, fieldPath);
      if (Object.keys(nested.fields).length > 0 || nested.transforms.length === 0) {
        fields[key] = {
          mapValue: Object.keys(nested.fields).length > 0 ? { fields: nested.fields } : {},
        };
        if (!prefix) plainKeys.push(key);
      }
      transforms.push(...nested.transforms);
      continue;
    }
    fields[key] = toFirestoreValue(val);
    if (!prefix) plainKeys.push(key);
  }

  return { fields, transforms, plainKeys };
}

/**
 * Creates a full replacement write (`setDoc` semantics) with optional existence precondition.
 */
export function buildSetWrite(
  collection: string,
  docId: string,
  data: Record<string, unknown>,
  currentDocument?: FirestorePrecondition
): FirestoreCommitWrite {
  const { fields, transforms } = encodeFieldsAndTransforms(data);
  const write: FirestoreCommitWrite = {
    update: {
      name: buildDocName(collection, docId),
      fields,
    },
  };
  if (transforms.length > 0) {
    write.updateTransforms = transforms;
  }
  if (currentDocument) {
    write.currentDocument = currentDocument;
  }
  return write;
}

/**
 * Creates a partial merge write (`updateDoc` semantics) touching only keys in `data`.
 */
export function buildUpdateWrite(
  collection: string,
  docId: string,
  data: Record<string, unknown>,
  currentDocument?: FirestorePrecondition,
  deleteFields?: string[]
): FirestoreCommitWrite {
  const { fields, transforms, plainKeys } = encodeFieldsAndTransforms(data);
  const maskPaths = Array.from(
    new Set([
      ...plainKeys,
      ...(Array.isArray(deleteFields)
        ? deleteFields.filter((f) => typeof f === 'string' && f.trim().length > 0 && !fields[f])
        : []),
    ])
  );
  const write: FirestoreCommitWrite = {
    update: {
      name: buildDocName(collection, docId),
      fields,
    },
    updateMask: {
      fieldPaths: maskPaths,
    },
  };
  if (transforms.length > 0) {
    write.updateTransforms = transforms;
  }
  if (currentDocument) {
    write.currentDocument = currentDocument;
  }
  return write;
}

export function buildDeleteWrite(
  collection: string,
  docId: string,
  currentDocument?: FirestorePrecondition
): FirestoreCommitWrite {
  const write: FirestoreCommitWrite = {
    delete: buildDocName(collection, docId),
  };
  if (currentDocument) {
    write.currentDocument = currentDocument;
  }
  return write;
}

async function parseFirestoreError(res: Response): Promise<FirestoreRestError> {
  let rawText = '';
  try {
    rawText = await res.text();
    const parsed = JSON.parse(rawText);
    const errObj = Array.isArray(parsed) ? parsed[0]?.error : parsed?.error;
    if (errObj) {
      const status = typeof errObj.status === 'string' ? errObj.status : 'FIRESTORE_ERROR';
      const message = typeof errObj.message === 'string' ? errObj.message : rawText;
      return new FirestoreRestError(res.status, status, message);
    }
  } catch {
    // fallback below
  }
  const fallbackStatus =
    res.status === 401
      ? 'UNAUTHENTICATED'
      : res.status === 403
      ? 'PERMISSION_DENIED'
      : res.status === 404
      ? 'NOT_FOUND'
      : res.status === 409
      ? 'ABORTED'
      : 'FIRESTORE_ERROR';
  return new FirestoreRestError(res.status, fallbackStatus, rawText || `Firestore HTTP ${res.status}`);
}

export async function fsGetDoc<T = Record<string, any>>(
  collection: string,
  docId: string,
  idToken?: string
): Promise<FirestoreDocResult<T> | null> {
  const url = `${FIRESTORE_API_BASE}/${buildDocName(collection, docId)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: buildAuthHeaders(idToken),
  });
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw await parseFirestoreError(res);
  }
  const raw = (await res.json()) as FirestoreRawDocument;
  return fromFirestoreDoc<T>(raw);
}

export async function fsListCollection<T = Record<string, any>>(
  collection: string,
  idToken?: string,
  options?: { pageSize?: number; maxPages?: number }
): Promise<FirestoreDocResult<T>[]> {
  const pageSize = Math.min(Math.max(options?.pageSize ?? 250, 1), 500);
  const maxPages = Math.min(Math.max(options?.maxPages ?? 8, 1), 25);
  const slashIdx = collection.lastIndexOf('/');
  const parentPath =
    slashIdx >= 0 ? `${FIRESTORE_DOCS_ROOT}/${collection.slice(0, slashIdx)}` : FIRESTORE_DOCS_ROOT;
  const collectionId = slashIdx >= 0 ? collection.slice(slashIdx + 1) : collection;
  const results: FirestoreDocResult<T>[] = [];
  let lastDocPath: string | undefined;

  for (let page = 0; page < maxPages; page += 1) {
    const structuredQuery: Record<string, any> = {
      from: [{ collectionId }],
      orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
      limit: pageSize,
    };
    if (lastDocPath) {
      structuredQuery.startAt = {
        values: [{ referenceValue: lastDocPath }],
        before: false,
      };
    }
    const url = `${FIRESTORE_API_BASE}/${parentPath}:runQuery`;
    const res = await fetch(url, {
      method: 'POST',
      headers: buildAuthHeaders(idToken),
      body: JSON.stringify({ structuredQuery }),
    });
    if (!res.ok) {
      throw await parseFirestoreError(res);
    }
    const rows = (await res.json()) as Array<{ document?: FirestoreRawDocument; readTime?: string }>;
    const pageDocs: FirestoreDocResult<T>[] = [];
    if (Array.isArray(rows)) {
      for (const row of rows) {
        if (row && row.document) {
          pageDocs.push(fromFirestoreDoc<T>(row.document));
        }
      }
    }
    results.push(...pageDocs);
    if (pageDocs.length < pageSize) break;
    lastDocPath = pageDocs[pageDocs.length - 1].path;
  }

  return results;
}

export interface StructuredQueryInput {
  from: Array<{ collectionId: string; allDescendants?: boolean }>;
  where?: Record<string, any>;
  orderBy?: Array<{ field: { fieldPath: string }; direction: 'ASCENDING' | 'DESCENDING' }>;
  limit?: number;
}

export async function fsRunQuery<T = Record<string, any>>(
  structuredQuery: StructuredQueryInput,
  idToken?: string
): Promise<FirestoreDocResult<T>[]> {
  const url = `${FIRESTORE_API_BASE}/${FIRESTORE_DOCS_ROOT}:runQuery`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildAuthHeaders(idToken),
    body: JSON.stringify({ structuredQuery }),
  });
  if (!res.ok) {
    throw await parseFirestoreError(res);
  }
  const rows = (await res.json()) as Array<{ document?: FirestoreRawDocument; readTime?: string }>;
  const docs: FirestoreDocResult<T>[] = [];
  if (Array.isArray(rows)) {
    for (const row of rows) {
      if (row && row.document) {
        docs.push(fromFirestoreDoc<T>(row.document));
      }
    }
  }
  return docs;
}

export async function fsCommit(
  writes: FirestoreCommitWrite[],
  idToken: string
): Promise<{ commitTime?: string }> {
  if (!idToken || !idToken.trim()) {
    throw new FirestoreRestError(401, 'UNAUTHENTICATED', 'Firebase ID token is required for Firestore writes.');
  }
  if (!writes.length) return {};
  const url = `${FIRESTORE_API_BASE}/${FIRESTORE_DOCS_ROOT}:commit`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildAuthHeaders(idToken),
    body: JSON.stringify({ writes }),
  });
  if (!res.ok) {
    throw await parseFirestoreError(res);
  }
  const payload = (await res.json()) as { commitTime?: string };
  return { commitTime: payload.commitTime };
}

export function fsErrorToHttp(err: unknown): {
  statusCode: number;
  errorCode: string;
  error: string;
} {
  if (err instanceof FirestoreRestError) {
    if (err.firestoreStatus === 'PERMISSION_DENIED' || err.httpStatus === 403) {
      return {
        statusCode: 403,
        errorCode: 'FIRESTORE_PERMISSION_DENIED',
        error: err.message || 'Permission denied by Firestore security rules.',
      };
    }
    if (err.firestoreStatus === 'UNAUTHENTICATED' || err.httpStatus === 401) {
      return {
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        error: err.message || 'Valid Firebase ID token required.',
      };
    }
    if (
      err.firestoreStatus === 'ALREADY_EXISTS' ||
      err.firestoreStatus === 'FAILED_PRECONDITION' ||
      err.firestoreStatus === 'ABORTED' ||
      err.httpStatus === 409
    ) {
      return {
        statusCode: 409,
        errorCode: err.firestoreStatus || 'CONFLICT',
        error: err.message || 'Concurrent write conflict or precondition failed.',
      };
    }
    if (err.firestoreStatus === 'NOT_FOUND' || err.httpStatus === 404) {
      return {
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        error: err.message || 'Document not found.',
      };
    }
    return {
      statusCode: err.httpStatus >= 400 && err.httpStatus < 600 ? err.httpStatus : 500,
      errorCode: err.firestoreStatus || 'FIRESTORE_ERROR',
      error: err.message || 'Firestore REST request failed.',
    };
  }
  return {
    statusCode: 500,
    errorCode: 'INTERNAL_ERROR',
    error: err instanceof Error ? err.message : 'Unexpected persistence error.',
  };
}
