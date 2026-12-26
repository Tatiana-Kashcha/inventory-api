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
const WRONG_PASSWORD = 'Wr0ng!Password';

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

const changePassword = (token: string, body: unknown) =>
  request(app.getHttpServer())
    .post('/auth/password')
    .set('Authorization', `Bearer ${token}`)
    .send(body as object);

// Creates an Account through the API and returns its login.
async function createAccountViaApi(
  role: 'storekeeper' | 'admin' = 'storekeeper',
): Promise<string> {
  const login = uniqueLogin(role);
  await request(app.getHttpServer())
    .post('/staff')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      login,
      displayName: 'Ivan Petrenko',
      password: VALID_PASSWORD,
      role,
    })
    .expect(201);
  return login;
}

describe('POST /auth/password (e2e)', () => {
  it.each(['storekeeper', 'admin'] as const)(
    'lets a %s change their own password: every token gets 401 invalid_token, the old password stops working, the new one works',
    async (role) => {
      const login = await createAccountViaApi(role);
      const firstDevice = await signIn(app, login);
      const secondDevice = await signIn(app, login);

      await changePassword(firstDevice, {
        currentPassword: VALID_PASSWORD,
        newPassword: NEW_PASSWORD,
      }).expect(204);

      for (const token of [firstDevice, secondDevice]) {
        const res = await getMe(token).expect(401);
        expect(res.body).toEqual(errorBody(401, 'invalid_token'));
      }
      const old = await postLogin(login, VALID_PASSWORD).expect(401);
      expect(old.body).toEqual(errorBody(401, 'invalid_credentials'));
      await signIn(app, login, NEW_PASSWORD);
    },
  );
});

describe('POST /auth/password errors (e2e)', () => {
  it('returns 400 current_password_incorrect for a wrong current password, and keeps the password and the session', async () => {
    const login = await createAccountViaApi();
    const token = await signIn(app, login);

    const res = await changePassword(token, {
      currentPassword: WRONG_PASSWORD,
      newPassword: NEW_PASSWORD,
    }).expect(400);

    expect(res.body).toEqual(errorBody(400, 'current_password_incorrect'));
    await getMe(token).expect(200);
    const refused = await postLogin(login, NEW_PASSWORD).expect(401);
    expect(refused.body).toEqual(errorBody(401, 'invalid_credentials'));
    await signIn(app, login);
  });

  it('does not count a wrong current password toward the sign-in lock', async () => {
    const login = await createAccountViaApi();
    const token = await signIn(app, login);

    // 5 failed sign-ins in a row would lock the login.
    for (let i = 0; i < 5; i += 1) {
      await changePassword(token, {
        currentPassword: WRONG_PASSWORD,
        newPassword: NEW_PASSWORD,
      }).expect(400);
    }

    await signIn(app, login);
  });

  it('returns 400 password_invalid with the list of broken rules, and keeps the password and the session', async () => {
    const login = await createAccountViaApi();
    const token = await signIn(app, login);

    const res = await changePassword(token, {
      currentPassword: VALID_PASSWORD,
      newPassword: 'short',
    }).expect(400);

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
    ['a missing currentPassword', { newPassword: NEW_PASSWORD }],
    ['a missing newPassword', { currentPassword: VALID_PASSWORD }],
    [
      'a newPassword that is not a string',
      { currentPassword: VALID_PASSWORD, newPassword: 12345678 },
    ],
  ])('returns 400 validation_failed for %s', async (_case, body) => {
    const login = await createAccountViaApi();
    const token = await signIn(app, login);

    const res = await changePassword(token, body).expect(400);

    expect(res.body).toEqual(errorBody(400, 'validation_failed'));
  });

  it('returns 401 invalid_token without a token', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/password')
      .send({ currentPassword: VALID_PASSWORD, newPassword: NEW_PASSWORD })
      .expect(401);

    expect(res.body).toEqual(errorBody(401, 'invalid_token'));
  });
});
