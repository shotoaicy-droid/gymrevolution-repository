/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { auth } from './firebase';

export interface ApiFetchResult<T = Record<string, any>> {
  ok: boolean;
  status: number;
  data: T;
  networkError: boolean;
  timedOut: boolean;
  errorMessage?: string;
}

export function generateIdempotencyKey(prefix = 'op'): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${Date.now().toString(36)}_${hex}`;
}

export async function getAuthHeaders(extraHeaders?: Record<string, string>): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(extraHeaders || {}),
  };
  try {
    const user = auth.currentUser;
    if (user) {
      const token = await user.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch {
    // Continue gracefully if offline/token fetch fails temporarily
  }
  return headers;
}

export async function fetchWithTimeout<T = Record<string, any>>(
  url: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<ApiFetchResult<T>> {
  const { timeoutMs = 10000, headers: customHeaders, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const baseHeaders = await getAuthHeaders(
      customHeaders && typeof customHeaders === 'object' && !(customHeaders instanceof Headers)
        ? (customHeaders as Record<string, string>)
        : undefined
    );
    const res = await fetch(url, {
      ...rest,
      headers: baseHeaders,
      signal: controller.signal,
    });
    const parsed = (await res.json().catch(() => ({}))) as T & { error?: string };
    return {
      ok: res.ok,
      status: res.status,
      data: parsed,
      networkError: false,
      timedOut: false,
      errorMessage: !res.ok ? parsed?.error || `HTTP ${res.status}` : undefined,
    };
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError' || String(err?.message || '').toLowerCase().includes('abort');
    return {
      ok: false,
      status: 0,
      data: {} as T,
      networkError: true,
      timedOut: isAbort,
      errorMessage: isAbort
        ? 'Request timed out. Please retry — your request can be safely retried.'
        : 'Network connection interrupted. Please check your connection and retry.',
    };
  } finally {
    clearTimeout(timer);
  }
}
