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

const NEW_PASSWORD = 'N3w!Password';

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

const errorBody = (statusCode: number, code: string) => ({
  statusCode,
  code,
  message: expect.any(String),
});

const postLogin = (login: string, password: string) =>
  request(app.getHttpServer()).post('/auth/login').send({ login, password });

const getMe = (token: string) =>
  request(app.getHttpServer())
    .get('/auth/me')
    .set('Authorization', `Bearer ${token}`);

const postStaff = (body: unknown, token = adminToken) =>
  request(app.getHttpServer())
    .post('/staff')
    .set('Authorization', `Bearer ${token}`)
    .send(body as object);

const setPassword = (id: unknown, body: unknown, token = adminToken) =>
  request(app.getHttpServer())
    .post(`/staff/${String(id)}/password`)
    .set('Authorization', `Bearer ${token}`)
    .send(body as object);

// Creates an Account through the API and returns its id and login.
async function createAccountViaApi(
  role: 'storekeeper' | 'admin' = 'storekeeper',
): Promise<{ id: number; login: string }> {
  const login = uniqueLogin(role);
  const res = await postStaff({
    login,
    displayName: 'Ivan Petrenko',
    password: VALID_PASSWORD,
    role,
  }).expect(201);
  return { id: (res.body as { id: number }).id, login };
}

describe('POST /staff/:id/password (e2e)', () => {
  it('sets a new password: the old one stops working, the new one works, every token gets 401 invalid_token', async () => {
    const { id, login } = await createAccountViaApi();
    const firstDevice = await signIn(app, login);
    const secondDevice = await signIn(app, login);

    await setPassword(id, { password: NEW_PASSWORD }).expect(204);

    for (const token of [firstDevice, secondDevice]) {
      const res = await getMe(token).expect(401);
      expect(res.body).toEqual(errorBody(401, 'invalid_token'));
    }
    const old = await postLogin(login, VALID_PASSWORD).expect(401);
    expect(old.body).toEqual(errorBody(401, 'invalid_credentials'));
    await signIn(app, login, NEW_PASSWORD);
  });
});

describe('POST /staff/:id/password errors (e2e)', () => {
  it('returns 400 password_invalid with the list of broken rules, and keeps the old password and the session', async () => {
    const { id, login } = await createAccountViaApi();
    const token = await signIn(app, login);

    const res = await setPassword(id, { password: 'short' }).expect(400);

    expect(res.body).toEqual({
      ...errorBody(400, 'password_invalid'),
      violations: [
        'password_too_short',
        'password_missing_uppercase',
        'password_missing_digit',
        'password_missing_special',
      ],
    });
    await getMe(token).expect(200);
    await signIn(app, login);
  });

  it.each([
    ['a missing password', {}],
    ['a password that is not a string', { password: 12345678 }],
  ])('returns 400 validation_failed for %s', async (_case, body) => {
    const { id } = await createAccountViaApi();

    const res = await setPassword(id, body).expect(400);

    expect(res.body).toEqual(errorBody(400, 'validation_failed'));
  });

  it.each([
    ['an id with no Account', '999999999'],
    ['an id that is not a number', 'abc'],
  ])('returns 404 not_found for %s', async (_case, id) => {
    const res = await setPassword(id, { password: NEW_PASSWORD }).expect(404);

    expect(res.body).toEqual(errorBody(404, 'not_found'));
  });

  it('returns 403 forbidden to a Storekeeper', async () => {
    const { id, login } = await createAccountViaApi();
    const token = await signIn(app, login);

    const res = await setPassword(id, { password: NEW_PASSWORD }, token).expect(
      403,
    );

    expect(res.body).toEqual(errorBody(403, 'forbidden'));
  });

  it('ends the session of an Admin who sets their own password', async () => {
    const { id, login } = await createAccountViaApi('admin');
    const token = await signIn(app, login);

    await setPassword(id, { password: NEW_PASSWORD }, token).expect(204);

    const res = await getMe(token).expect(401);
    expect(res.body).toEqual(errorBody(401, 'invalid_token'));
    await signIn(app, login, NEW_PASSWORD);
  });
});

const deactivate = (id: unknown, token = adminToken) =>
  request(app.getHttpServer())
    .post(`/staff/${String(id)}/deactivate`)
    .set('Authorization', `Bearer ${token}`);

describe('POST /staff/:id/deactivate (e2e)', () => {
  it('returns the Account with active: false and ends its session at once', async () => {
    const { id, login } = await createAccountViaApi();
    const token = await signIn(app, login);

    const res = await deactivate(id).expect(200);

    expect(res.body).toEqual({
      id,
      login,
      displayName: 'Ivan Petrenko',
      role: 'storekeeper',
      active: false,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    const me = await getMe(token).expect(401);
    expect(me.body).toEqual(errorBody(401, 'invalid_token'));
  });

  it('refuses sign-in with the right password with 401 invalid_credentials', async () => {
    const { id, login } = await createAccountViaApi();
    await deactivate(id).expect(200);

    const res = await postLogin(login, VALID_PASSWORD).expect(401);

    expect(res.body).toEqual(errorBody(401, 'invalid_credentials'));
  });
});

const activate = (id: unknown, token = adminToken) =>
  request(app.getHttpServer())
    .post(`/staff/${String(id)}/activate`)
    .set('Authorization', `Bearer ${token}`);

const getStaff = () =>
  request(app.getHttpServer())
    .get('/staff')
    .set('Authorization', `Bearer ${adminToken}`);

async function findInList(id: number) {
  const list = await getStaff().expect(200);
  return (list.body as { id: number; updatedAt: string }[]).find(
    (account) => account.id === id,
  );
}

describe('sign-in to a Deactivated account (e2e)', () => {
  it('counts as a failed sign-in for the sign-in lock', async () => {
    const { id, login } = await createAccountViaApi();
    await deactivate(id).expect(200);
    for (let i = 0; i < 5; i += 1) {
      await postLogin(login, VALID_PASSWORD).expect(401);
    }
    await activate(id).expect(200);

    const res = await postLogin(login, VALID_PASSWORD).expect(429);

    expect(res.body).toEqual(errorBody(429, 'too_many_attempts'));
  });
});

describe('POST /staff/:id/activate (e2e)', () => {
  it('returns the Account with active: true, and the Staff member can sign in again', async () => {
    const { id, login } = await createAccountViaApi();
    await deactivate(id).expect(200);

    const res = await activate(id).expect(200);

    expect(res.body).toEqual({
      id,
      login,
      displayName: 'Ivan Petrenko',
      role: 'storekeeper',
      active: true,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    await signIn(app, login);
  });
});

describe('repeated deactivation and activation (e2e)', () => {
  it('returns 200 and changes nothing when the Account is already Deactivated', async () => {
    const { id } = await createAccountViaApi();
    await deactivate(id).expect(200);
    const before = await findInList(id);

    const res = await deactivate(id).expect(200);

    expect(res.body).toEqual(before);
    expect(await findInList(id)).toEqual(before);
  });

  it('returns 200 and changes nothing when the Account is already active, and keeps its session', async () => {
    const { id, login } = await createAccountViaApi();
    const token = await signIn(app, login);
    const before = await findInList(id);

    const res = await activate(id).expect(200);

    expect(res.body).toEqual(before);
    expect(await findInList(id)).toEqual(before);
    await getMe(token).expect(200);
  });
});

describe('deactivate and activate errors (e2e)', () => {
  it.each([
    ['deactivate', deactivate],
    ['activate', activate],
  ])('%s returns 404 not_found for an unknown id', async (_case, call) => {
    for (const id of ['999999999', 'abc']) {
      const res = await call(id).expect(404);
      expect(res.body).toEqual(errorBody(404, 'not_found'));
    }
  });

  it.each([
    ['deactivate', deactivate],
    ['activate', activate],
  ])('%s returns 403 forbidden to a Storekeeper', async (_case, call) => {
    const { id, login } = await createAccountViaApi();
    const token = await signIn(app, login);

    const res = await call(id, token).expect(403);

    expect(res.body).toEqual(errorBody(403, 'forbidden'));
  });
});

describe('deactivation and the last active Admin (e2e)', () => {
  it('lets an Admin deactivate themselves when another active Admin exists, which ends their own session', async () => {
    const { id, login } = await createAccountViaApi('admin');
    const token = await signIn(app, login);

    const res = await deactivate(id, token).expect(200);

    expect((res.body as { active: boolean }).active).toBe(false);
    const me = await getMe(token).expect(401);
    expect(me.body).toEqual(errorBody(401, 'invalid_token'));
  });

  // The rule counts every active Admin in the shared e2e database, so this
  // test first deactivates all of them except this file's Admin.
  it('returns 409 last_admin when the last active Admin would be deactivated, and changes nothing', async () => {
    const me = await getMe(adminToken).expect(200);
    const adminId = (me.body as { account: { id: number } }).account.id;
    const list = await getStaff().expect(200);
    const otherAdmins = (
      list.body as { id: number; role: string; active: boolean }[]
    ).filter(
      (account) =>
        account.role === 'admin' && account.active && account.id !== adminId,
    );
    for (const account of otherAdmins) {
      await deactivate(account.id).expect(200);
    }
    const before = await findInList(adminId);

    const res = await deactivate(adminId).expect(409);

    expect(res.body).toEqual(errorBody(409, 'last_admin'));
    await getMe(adminToken).expect(200);
    expect(await findInList(adminId)).toEqual(before);
  });
});
