import { auth } from '@/lib/firebase';

/**
 * fetch() for our own /api routes. Attaches the signed-in user's Firebase ID token so the
 * server can check who is calling.
 */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = await auth.currentUser?.getIdToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(input, { ...init, headers });
}
