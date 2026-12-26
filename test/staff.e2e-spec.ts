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
let adminId: number;

beforeAll(async () => {
  app = await createTestApp();
  const login = uniqueLogin('admin');
  adminId = (await createTestAdmin(app, login)).id;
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

const patchStaff = (id: unknown, body: unknown, token = adminToken) =>
  request(app.getHttpServer())
    .patch(`/staff/${String(id)}`)
    .set('Authorization', `Bearer ${token}`)
    .send(body as object);

describe('PATCH /staff/:id (e2e)', () => {
  it('changes the display name and returns the updated Account data', async () => {
    const body = newAccount();
    const created = await postStaff(body).expect(201);

    const res = await patchStaff(created.body.id, {
      displayName: 'Ivan Petrenko-Shevchenko',
    }).expect(200);

    expect(res.body).toEqual({
      id: created.body.id,
      login: body.login,
      displayName: 'Ivan Petrenko-Shevchenko',
      role: 'storekeeper',
      active: true,
      createdAt: created.body.createdAt,
      updatedAt: expect.any(String),
    });
    const list = await getStaff().expect(200);
    expect(
      (list.body as { id: number; displayName: string }[]).find(
        (account) => account.id === created.body.id,
      )?.displayName,
    ).toBe('Ivan Petrenko-Shevchenko');
  });
});

describe('PATCH /staff/:id role change (e2e)', () => {
  it('lets a Storekeeper promoted to Admin use /staff on the next request without signing in again', async () => {
    const body = newAccount();
    const created = await postStaff(body).expect(201);
    const token = await signIn(app, body.login);
    await getStaff(token).expect(403);

    const res = await patchStaff(created.body.id, { role: 'admin' }).expect(
      200,
    );

    expect(res.body.role).toBe('admin');
    await getStaff(token).expect(200);
  });

  it('refuses /staff with 403 forbidden on the next request of an Admin demoted to Storekeeper', async () => {
    const body = newAccount({ role: 'admin' });
    const created = await postStaff(body).expect(201);
    const token = await signIn(app, body.login);
    await getStaff(token).expect(200);

    const res = await patchStaff(created.body.id, {
      role: 'storekeeper',
    }).expect(200);

    expect(res.body.role).toBe('storekeeper');
    const after = await getStaff(token).expect(403);
    expect(after.body.code).toBe('forbidden');
  });

  it('changes the role and the display name in one request', async () => {
    const created = await postStaff(newAccount()).expect(201);

    const res = await patchStaff(created.body.id, {
      role: 'admin',
      displayName: 'Olena',
    }).expect(200);

    expect(res.body).toMatchObject({ role: 'admin', displayName: 'Olena' });
  });
});

describe('PATCH /staff/:id errors (e2e)', () => {
  const errorBody = (statusCode: number, code: string) => ({
    statusCode,
    code,
    message: expect.any(String),
  });

  it.each([
    ['an empty body', {}],
    ['only unknown fields', { login: 'other.login' }],
    ['an empty display name', { displayName: '' }],
    ['a display name of 101 characters', { displayName: 'x'.repeat(101) }],
    ['a display name that is not a string', { displayName: 5 }],
    ['an unknown role', { role: 'owner' }],
    ['a role in another letter case', { role: 'Admin' }],
    ['a role that is not a string', { role: null }],
    [
      'a valid role and an invalid display name',
      { role: 'admin', displayName: '' },
    ],
  ])(
    'returns 400 validation_failed for %s and changes nothing',
    async (_case, body) => {
      const created = await postStaff(newAccount()).expect(201);

      const res = await patchStaff(created.body.id, body).expect(400);

      expect(res.body).toEqual(errorBody(400, 'validation_failed'));
      const list = await getStaff().expect(200);
      expect(
        (list.body as { id: number }[]).find(
          (account) => account.id === created.body.id,
        ),
      ).toMatchObject({ role: 'storekeeper', displayName: 'Ivan Petrenko' });
    },
  );
});

describe('PATCH /staff/:id unknown Account (e2e)', () => {
  it.each([
    ['an id with no Account', '999999999'],
    ['an id that is not a number', 'abc'],
    ['an id that is not an integer', '1.5'],
    ['an id with a leading zero', '01'],
  ])('returns 404 not_found for %s', async (_case, id) => {
    const res = await patchStaff(id, { displayName: 'Nobody' }).expect(404);

    expect(res.body).toEqual({
      statusCode: 404,
      code: 'not_found',
      message: expect.any(String),
    });
  });
});

describe('PATCH /staff/:id last Admin (e2e)', () => {
  it('lets an Admin change their own role when another active Admin exists', async () => {
    const body = newAccount({ role: 'admin' });
    const created = await postStaff(body).expect(201);
    const token = await signIn(app, body.login);

    const res = await patchStaff(
      created.body.id,
      { role: 'storekeeper' },
      token,
    ).expect(200);

    expect(res.body.role).toBe('storekeeper');
    await getStaff(token).expect(403);
  });

  // The rule counts every active Admin in the shared e2e database, so this
  // test first demotes all of them except this file's Admin.
  it('returns 409 last_admin when the last active Admin would become a Storekeeper, and changes nothing', async () => {
    const list = await getStaff().expect(200);
    const otherAdmins = (
      list.body as { id: number; role: string; active: boolean }[]
    ).filter(
      (account) =>
        account.role === 'admin' && account.active && account.id !== adminId,
    );
    for (const account of otherAdmins) {
      await patchStaff(account.id, { role: 'storekeeper' }).expect(200);
    }

    const res = await patchStaff(adminId, {
      role: 'storekeeper',
      displayName: 'Changed',
    }).expect(409);

    expect(res.body).toEqual({
      statusCode: 409,
      code: 'last_admin',
      message: expect.any(String),
    });
    const after = await getStaff().expect(200);
    expect(
      (after.body as { id: number }[]).find(
        (account) => account.id === adminId,
      ),
    ).toMatchObject({ role: 'admin', displayName: 'Test Admin' });
  });
});
