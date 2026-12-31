import { randomBytes } from 'node:crypto';
import { Router, type Request, type Response } from 'express';

const COOKIE_NAME = '__Secure-t42-dev-auth';
const AUTH_TTL_SECONDS = 12 * 60 * 60;
const DEV_MODE_PASSWORD = 'DevMode123';

function cookieValue(request: Request): string | null {
  const cookieHeader = request.headers.cookie;
  if (cookieHeader === undefined) return null;
  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== COOKIE_NAME) continue;
    return part.slice(separator + 1).trim();
  }
  return null;
}

function setAuthCookie(response: Response, token: string): void {
  response.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/api/dev-mode; Max-Age=${AUTH_TTL_SECONDS}`,
  );
}

function clearAuthCookie(response: Response): void {
  response.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Strict; Path=/api/dev-mode; Max-Age=0`,
  );
}

/** Server-only Dev Mode password check and short-lived authorization session. */
export function createDevModeRouter(now: () => number = Date.now): Router {
  const password = DEV_MODE_PASSWORD;
  const router = Router();
  const sessions = new Map<string, number>();

  const isAuthorized = (request: Request): boolean => {
    const token = cookieValue(request);
    if (token === null) return false;
    const expiresAt = sessions.get(token);
    if (expiresAt === undefined) return false;
    if (expiresAt <= now()) {
      sessions.delete(token);
      return false;
    }
    return true;
  };

  router.post('/authorize', (request, response) => {
    const candidate: unknown = request.body?.password;
    if (typeof candidate !== 'string' || candidate !== password) {
      response.status(401).json({ authorized: false });
      return;
    }

    const issuedAt = now();
    for (const [token, expiresAt] of sessions) {
      if (expiresAt <= issuedAt) sessions.delete(token);
    }
    const token = randomBytes(32).toString('base64url');
    sessions.set(token, issuedAt + AUTH_TTL_SECONDS * 1000);
    response.setHeader('Cache-Control', 'no-store');
    setAuthCookie(response, token);
    response.json({ authorized: true });
  });

  router.get('/status', (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    if (!isAuthorized(request)) {
      response.status(401).json({ authorized: false });
      return;
    }
    response.json({ authorized: true });
  });

  router.post('/logout', (request, response) => {
    const token = cookieValue(request);
    if (token !== null) sessions.delete(token);
    clearAuthCookie(response);
    response.json({ authorized: false });
  });

  return router;
}
