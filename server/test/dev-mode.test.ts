import { createServer, type Server } from 'node:http';
import express from 'express';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDevModeRouter } from '../src/dev-mode.js';

const PASSWORD = 'DevMode123';
let server: Server;
let baseUrl: string;

beforeEach(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/dev-mode', createDevModeRouter());
  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('server did not bind');
  baseUrl = `http://127.0.0.1:${address.port}/api/dev-mode`;
});

afterEach(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

describe('Dev Mode authorization', () => {
  it('rejects the wrong password without issuing an authorization cookie', async () => {
    const response = await fetch(`${baseUrl}/authorize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'wrong' }),
    });

    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(await response.json()).toEqual({ authorized: false });
  });

  it('issues an HttpOnly SameSite cookie after successful authorization', async () => {
    const response = await fetch(`${baseUrl}/authorize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: PASSWORD }),
    });
    const cookie = response.headers.get('set-cookie');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ authorized: true });
    expect(cookie).toMatch(/^__Secure-t42-dev-auth=[A-Za-z0-9_-]+;/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Max-Age=43200');
    expect(cookie).not.toContain(PASSWORD);

    const status = await fetch(`${baseUrl}/status`, {
      headers: { Cookie: cookie!.split(';', 1)[0]! },
    });
    expect(status.status).toBe(200);
    expect(await status.json()).toEqual({ authorized: true });

    const logout = await fetch(`${baseUrl}/logout`, {
      method: 'POST',
      headers: { Cookie: cookie!.split(';', 1)[0]! },
    });
    expect(logout.headers.get('set-cookie')).toContain('Max-Age=0');
    const loggedOut = await fetch(`${baseUrl}/status`, {
      headers: { Cookie: cookie!.split(';', 1)[0]! },
    });
    expect(loggedOut.status).toBe(401);
  });

  it('rejects missing and forged authorization cookies', async () => {
    const missing = await fetch(`${baseUrl}/status`);
    const forged = await fetch(`${baseUrl}/status`, {
      headers: { Cookie: '__Secure-t42-dev-auth=client-chosen-value' },
    });

    expect(missing.status).toBe(401);
    expect(await missing.json()).toEqual({ authorized: false });
    expect(forged.status).toBe(401);
    expect(await forged.json()).toEqual({ authorized: false });
  });
});
