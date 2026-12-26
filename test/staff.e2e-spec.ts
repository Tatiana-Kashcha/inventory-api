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

let app: INestApplication<App>;
let adminToken: string;

beforeAll(async () => {
  app = await createTestApp();
  const login = uniqueLogin('admin');
  await createTestAdmin(app, login);
  adminToken = await signIn(app, login);
});

afterAll(async () => {
  await app.close();
});

const postStaff = (body: unknown, token = adminToken) =>
  request(app.getHttpServer())
    .post('/staff')
    .set('Authorization', `Bearer ${token}`)
    .send(body as object);

const getStaff = (token = adminToken) =>
  request(app.getHttpServer())
    .get('/staff')
    .set('Authorization', `Bearer ${token}`);

const newAccount = (overrides: Record<string, unknown> = {}) => ({
  login: uniqueLogin('staff'),
  displayName: 'Ivan Petrenko',
  password: VALID_PASSWORD,
  role: 'storekeeper',
  ...overrides,
});

describe('POST /staff (e2e)', () => {
  it('creates a Storekeeper and returns the Account data', async () => {
    const body = newAccount();

    const res = await postStaff(body).expect(201);

    expect(res.body).toEqual({
      id: expect.any(Number),
      login: body.login,
      displayName: 'Ivan Petrenko',
      role: 'storekeeper',
      active: true,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
  });
});

describe('Admin-only access to /staff (e2e)', () => {
  const forbidden = {
    statusCode: 403,
    code: 'forbidden',
    message: expect.any(String),
  };

  it('lets a Storekeeper created through POST /staff sign in, and refuses them /staff with 403 forbidden', async () => {
    const body = newAccount();
    await postStaff(body).expect(201);
    const token = await signIn(app, body.login);

    const create = await postStaff(newAccount(), token).expect(403);
    expect(create.body).toEqual(forbidden);

    const list = await getStaff(token).expect(403);
    expect(list.body).toEqual(forbidden);
  });

  it('returns 401 invalid_token on /staff without a token', async () => {
    const res = await request(app.getHttpServer()).get('/staff').expect(401);

    expect(res.body.code).toBe('invalid_token');
  });
});

describe('GET /staff (e2e)', () => {
  it('returns every Account ordered by login, with the Account data and no password hash', async () => {
    const suffix = uniqueLogin('list');
    const later = newAccount({ login: `zz.${suffix}`, displayName: 'Later' });
    const earlier = newAccount({
      login: `aa.${suffix}`,
      displayName: 'Earlier',
      role: 'admin',
    });
    await postStaff(later).expect(201);
    await postStaff(earlier).expect(201);

    const res = await getStaff().expect(200);

    const accounts = res.body as { login: string }[];
    const logins = accounts.map((account) => account.login);
    expect(logins).toEqual([...logins].sort());
    for (const account of accounts) {
      expect(Object.keys(account).sort()).toEqual([
        'active',
        'createdAt',
        'displayName',
        'id',
        'login',
        'role',
        'updatedAt',
      ]);
    }
    const ours = accounts.filter((account) => account.login.endsWith(suffix));
    expect(ours).toEqual([
      {
        id: expect.any(Number),
        login: earlier.login,
        displayName: 'Earlier',
        role: 'admin',
        active: true,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
      {
        id: expect.any(Number),
        login: later.login,
        displayName: 'Later',
        role: 'storekeeper',
        active: true,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    ]);
  });
});

describe('POST /staff errors (e2e)', () => {
  const errorBody = (statusCode: number, code: string) => ({
    statusCode,
    code,
    message: expect.any(String),
  });

  it('creates an Admin when the role is admin', async () => {
    const res = await postStaff(newAccount({ role: 'admin' })).expect(201);

    expect(res.body.role).toBe('admin');
  });

  it('stores the login lowercase', async () => {
    const login = uniqueLogin('mixed');

    const res = await postStaff(
      newAccount({ login: login.toUpperCase() }),
    ).expect(201);

    expect(res.body.login).toBe(login);
    await signIn(app, login);
  });

  it.each([
    ['the same letter case', (login: string) => login],
    ['another letter case', (login: string) => login.toUpperCase()],
  ])(
    'returns 409 login_taken for a taken login in %s',
    async (_case, variant) => {
      const login = uniqueLogin('taken');
      await postStaff(newAccount({ login })).expect(201);

      const res = await postStaff(newAccount({ login: variant(login) })).expect(
        409,
      );

      expect(res.body).toEqual(errorBody(409, 'login_taken'));
    },
  );

  it.each([
    ['too short', 'ab'],
    ['too long', 'a'.repeat(33)],
    ['a space', 'ivan petrenko'],
    ['a letter outside a–z', 'іван'],
    ['an @ sign', 'ivan@shop'],
  ])('returns 400 invalid_login for a login with %s', async (_case, login) => {
    const res = await postStaff(newAccount({ login })).expect(400);

    expect(res.body).toEqual(errorBody(400, 'invalid_login'));
  });

  it('returns 400 password_invalid with the list of broken rules', async () => {
    const res = await postStaff(newAccount({ password: 'short' })).expect(400);

    expect(res.body).toEqual({
      ...errorBody(400, 'password_invalid'),
      violations: [
        'password_too_short',
        'password_missing_uppercase',
        'password_missing_digit',
        'password_missing_special',
      ],
    });
  });

  it.each([
    ['an empty display name', { displayName: '' }],
    ['a display name of 101 characters', { displayName: 'x'.repeat(101) }],
    ['a missing login', { login: undefined }],
    ['a missing display name', { displayName: undefined }],
    ['a missing password', { password: undefined }],
    ['a missing role', { role: undefined }],
    ['an unknown role', { role: 'owner' }],
    ['a role in another letter case', { role: 'Admin' }],
    ['a role that is not a string', { role: 1 }],
  ])('returns 400 validation_failed for %s', async (_case, overrides) => {
    const res = await postStaff(newAccount(overrides)).expect(400);

    expect(res.body).toEqual(errorBody(400, 'validation_failed'));
  });

  it('accepts display names of 1 and 100 characters', async () => {
    await postStaff(newAccount({ displayName: 'x' })).expect(201);
    await postStaff(newAccount({ displayName: 'x'.repeat(100) })).expect(201);
  });

  it('creates no Account when the request fails', async () => {
    const login = uniqueLogin('failed');

    await postStaff(newAccount({ login, role: 'owner' })).expect(400);

    await postStaff(newAccount({ login })).expect(201);
  });
});
