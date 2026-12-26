/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Validates that a redirect query target is a safe, same-origin relative path.
 * Blocks protocol-relative URLs (`//...`), backslash tricks (`/\...`), and non-path strings.
 */
export function getSafeRedirectPath(searchOrRaw: string | null | undefined, isRaw = false): string | null {
  try {
    const raw = isRaw
      ? String(searchOrRaw || '')
      : new URLSearchParams(searchOrRaw || '').get('redirect') || '';
    if (!raw || !raw.startsWith('/')) return null;
    if (raw.startsWith('//') || raw.startsWith('/\\')) return null;
    if (/[\u0000-\u001F\u007F]/.test(raw)) return null;
    return raw;
  } catch {
    return null;
  }
}

export function isAttendanceQrRedirect(path: string | null | undefined): boolean {
  if (!path) return false;
  return path.startsWith('/attendance') || path.startsWith('/member/attendance');
}

export function appendRedirectParam(route: string, redirectTarget: string | null): string {
  if (!redirectTarget) return route;
  const separator = route.includes('?') ? '&' : '?';
  return `${route}${separator}redirect=${encodeURIComponent(redirectTarget)}`;
}
