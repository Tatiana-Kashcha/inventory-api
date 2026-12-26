import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import {
  VALID_PASSWORD,
  createTestAdmin,
  createTestApp,
  signIn,
  uniqueLogin,
} from './support/app.js';

const DAY_MS = 24 * 60 * 60 * 1000;

let app: INestApplication<App>;

beforeAll(async () => {
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

afterEach(() => {
  vi.useRealTimers();
});

const accountOf = (login: string) => ({
  id: expect.any(Number),
  login,
  displayName: 'Test Admin',
  role: 'admin',
  active: true,
  createdAt: expect.any(String),
  updatedAt: expect.any(String),
});

describe('POST /auth/login (e2e)', () => {
  it('signs in an Admin and returns a token, the expiry and the Account data', async () => {
    const login = uniqueLogin('admin');
    await createTestAdmin(app, login);

    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ login, password: VALID_PASSWORD })
      .expect(200);

    expect(res.body).toEqual({
      token: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      expiresAt: expect.any(String),
      account: accountOf(login),
    });
  });

  it('accepts the login in any letter case', async () => {
    const login = uniqueLogin('case');
    await createTestAdmin(app, login);

    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ login: login.toUpperCase(), password: VALID_PASSWORD })
      .expect(200);

    expect(res.body.account.login).toBe(login);
  });

  it('sets the session expiry 7 days after sign-in by default', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-03-01T10:00:00.000Z'));
    const login = uniqueLogin('ttl');
    await createTestAdmin(app, login);

    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ login, password: VALID_PASSWORD })
      .expect(200);

    expect(res.body.expiresAt).toBe('2027-03-08T10:00:00.000Z');
  });

  it.each([
    ['a wrong password', 'known', 'Wr0ng!Pass'],
    ['an unknown login', 'unknown', VALID_PASSWORD],
  ])(
    'returns 401 invalid_credentials for %s',
    async (_case, kind, password) => {
      const login = uniqueLogin('cred');
      if (kind === 'known') {
        await createTestAdmin(app, login);
      }

      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ login, password })
        .expect(401);

      expect(res.body).toEqual({
        statusCode: 401,
        code: 'invalid_credentials',
        message: expect.any(String),
      });
    },
  );

  it.each([
    ['a missing password', { login: 'someone' }],
    ['a login that is not a string', { login: 42, password: VALID_PASSWORD }],
    ['an array body', [1, 2]],
  ])('returns 400 validation_failed for %s', async (_case, body) => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send(body)
      .expect(400);

    expect(res.body).toEqual({
      statusCode: 400,
      code: 'validation_failed',
      message: expect.any(String),
    });
  });

  it('returns 400 validation_failed for a body that is not valid JSON', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"login": ')
      .expect(400);

    expect(res.body).toEqual({
      statusCode: 400,
      code: 'validation_failed',
      message: expect.any(String),
    });
  });
});

describe('GET /auth/me (e2e)', () => {
  it('returns the expiry and the Account data for a valid token', async () => {
    const login = uniqueLogin('me');
    await createTestAdmin(app, login);
    const signInRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ login, password: VALID_PASSWORD })
      .expect(200);

    const res = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${signInRes.body.token}`)
      .expect(200);

    expect(res.body).toEqual({
      expiresAt: signInRes.body.expiresAt,
      account: accountOf(login),
    });
  });

  it.each([
    ['no Authorization header', undefined],
    ['another scheme', 'Basic dXNlcjpwYXNz'],
    ['a malformed token', 'Bearer not-a-token'],
    ['an unknown token', `Bearer ${'A'.repeat(43)}`],
  ])('returns 401 invalid_token for %s', async (_case, header) => {
    const req = request(app.getHttpServer()).get('/auth/me');
    if (header !== undefined) {
      req.set('Authorization', header);
    }

    const res = await req.expect(401);

    expect(res.body).toEqual({
      statusCode: 401,
      code: 'invalid_token',
      message: expect.any(String),
    });
  });

  it('returns 401 session_expired at and after the session expiry', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2027-04-01T08:00:00.000Z');
    vi.setSystemTime(start);
    const login = uniqueLogin('expiry');
    await createTestAdmin(app, login);
    const token = await signIn(app, login);
    const me = () =>
      request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', `Bearer ${token}`);

    vi.setSystemTime(start.getTime() + 7 * DAY_MS - 1);
    await me().expect(200);

    vi.setSystemTime(start.getTime() + 7 * DAY_MS);
    const atExpiry = await me().expect(401);
    expect(atExpiry.body).toEqual({
      statusCode: 401,
      code: 'session_expired',
      message: expect.any(String),
    });

    vi.setSystemTime(start.getTime() + 30 * DAY_MS);
    const later = await me().expect(401);
    expect(later.body.code).toBe('session_expired');
  });
});

const getMe = (token: string) =>
  request(app.getHttpServer())
    .get('/auth/me')
    .set('Authorization', `Bearer ${token}`);

const postLogout = (token: string) =>
  request(app.getHttpServer())
    .post('/auth/logout')
    .set('Authorization', `Bearer ${token}`);

describe('shared session across devices (e2e)', () => {
  const signInBody = async (login: string) =>
    (
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ login, password: VALID_PASSWORD })
        .expect(200)
    ).body as { token: string; expiresAt: string };

  it('joins the active session on a second sign-in and keeps its original expiry', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2027-05-01T09:00:00.000Z');
    vi.setSystemTime(start);
    const login = uniqueLogin('shared');
    await createTestAdmin(app, login);
    const first = await signInBody(login);

    vi.setSystemTime(start.getTime() + 3 * DAY_MS);
    const second = await signInBody(login);

    expect(second.token).not.toBe(first.token);
    expect(second.expiresAt).toBe('2027-05-08T09:00:00.000Z');
    await getMe(first.token).expect(200);
    const res = await getMe(second.token).expect(200);
    expect(res.body.expiresAt).toBe('2027-05-08T09:00:00.000Z');
  });

  it('expires both tokens of a shared session at the same moment', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2027-05-10T09:00:00.000Z');
    vi.setSystemTime(start);
    const login = uniqueLogin('shared');
    await createTestAdmin(app, login);
    const first = await signInBody(login);
    vi.setSystemTime(start.getTime() + 2 * DAY_MS);
    const second = await signInBody(login);

    vi.setSystemTime(start.getTime() + 7 * DAY_MS - 1);
    await getMe(first.token).expect(200);
    await getMe(second.token).expect(200);

    vi.setSystemTime(start.getTime() + 7 * DAY_MS);
    for (const token of [first.token, second.token]) {
      const res = await getMe(token).expect(401);
      expect(res.body.code).toBe('session_expired');
    }
  });

  it('replaces an expired session with a new one on sign-in', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2027-06-01T09:00:00.000Z');
    vi.setSystemTime(start);
    const login = uniqueLogin('renew');
    await createTestAdmin(app, login);
    const old = await signInBody(login);

    vi.setSystemTime(start.getTime() + 8 * DAY_MS);
    const renewed = await signInBody(login);

    expect(renewed.expiresAt).toBe('2027-06-16T09:00:00.000Z');
    await getMe(renewed.token).expect(200);
    const res = await getMe(old.token).expect(401);
    expect(res.body.code).toBe('invalid_token');
  });
});

describe('POST /auth/logout (e2e)', () => {
  it.each([
    ['the first device', 0],
    ['the second device', 1],
  ])(
    'signing out on %s signs out every device of the Account',
    async (_case, device) => {
      const login = uniqueLogin('logout');
      await createTestAdmin(app, login);
      const tokens = [await signIn(app, login), await signIn(app, login)];

      await postLogout(tokens[device]).expect(204);

      for (const token of tokens) {
        const res = await getMe(token).expect(401);
        expect(res.body).toEqual({
          statusCode: 401,
          code: 'invalid_token',
          message: expect.any(String),
        });
      }
    },
  );

  it('returns 401 session_expired for an expired token and changes nothing', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2027-07-01T09:00:00.000Z');
    vi.setSystemTime(start);
    const login = uniqueLogin('lateout');
    await createTestAdmin(app, login);
    const token = await signIn(app, login);
    vi.setSystemTime(start.getTime() + 7 * DAY_MS);

    const res = await postLogout(token).expect(401);

    expect(res.body).toEqual({
      statusCode: 401,
      code: 'session_expired',
      message: expect.any(String),
    });
    // The session was not ended: the token is still known, only expired.
    const me = await getMe(token).expect(401);
    expect(me.body.code).toBe('session_expired');
  });
});

describe('expired session cleanup on POST /auth/login (e2e)', () => {
  it('deletes every expired session when any Account signs in', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2027-08-01T09:00:00.000Z');
    vi.setSystemTime(start);
    const expiredLogin = uniqueLogin('stale');
    const otherLogin = uniqueLogin('other');
    await createTestAdmin(app, expiredLogin);
    await createTestAdmin(app, otherLogin);
    const staleToken = await signIn(app, expiredLogin);

    vi.setSystemTime(start.getTime() + 7 * DAY_MS);
    expect((await getMe(staleToken).expect(401)).body.code).toBe(
      'session_expired',
    );

    await signIn(app, otherLogin);

    // The expired session is gone, so its token is now unknown.
    expect((await getMe(staleToken).expect(401)).body.code).toBe(
      'invalid_token',
    );
  });
});
