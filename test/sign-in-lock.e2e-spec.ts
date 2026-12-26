import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import {
  VALID_PASSWORD,
  createTestAdmin,
  createTestApp,
  uniqueLogin,
} from './support/app.js';

const WRONG_PASSWORD = 'Wr0ng!Pass';
const MINUTE_MS = 60 * 1000;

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

const postLogin = (login: string, password: string) =>
  request(app.getHttpServer()).post('/auth/login').send({ login, password });

async function failSignIn(login: string, times: number): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await postLogin(login, WRONG_PASSWORD).expect(401);
  }
}

describe('sign-in lock on POST /auth/login (e2e)', () => {
  it('refuses the right password with 429 too_many_attempts after 5 failures in a row', async () => {
    const login = uniqueLogin('lock');
    await createTestAdmin(app, login);
    await failSignIn(login, 5);

    const res = await postLogin(login, VALID_PASSWORD).expect(429);

    expect(res.body).toEqual({
      statusCode: 429,
      code: 'too_many_attempts',
      message: expect.any(String),
    });
  });

  it('keeps the lock for 15 minutes from the 5th failure, then accepts the right password', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2027-09-01T10:00:00.000Z');
    vi.setSystemTime(start);
    const login = uniqueLogin('window');
    await createTestAdmin(app, login);
    await failSignIn(login, 4);
    vi.setSystemTime(start.getTime() + 10 * MINUTE_MS);
    await failSignIn(login, 1);
    const fifthFailure = start.getTime() + 10 * MINUTE_MS;

    vi.setSystemTime(fifthFailure + 15 * MINUTE_MS - 1);
    expect((await postLogin(login, VALID_PASSWORD).expect(429)).body.code).toBe(
      'too_many_attempts',
    );

    vi.setSystemTime(fifthFailure + 15 * MINUTE_MS);
    await postLogin(login, VALID_PASSWORD).expect(200);
  });

  it('resets the count after a successful sign-in', async () => {
    const login = uniqueLogin('reset');
    await createTestAdmin(app, login);
    await failSignIn(login, 4);
    await postLogin(login, VALID_PASSWORD).expect(200);

    await failSignIn(login, 4);

    await postLogin(login, VALID_PASSWORD).expect(200);
  });

  it('counts failures in any letter case for the same login and does not lock other logins', async () => {
    const login = uniqueLogin('case');
    const other = uniqueLogin('other');
    await createTestAdmin(app, login);
    await createTestAdmin(app, other);
    await failSignIn(login.toUpperCase(), 3);
    await failSignIn(login, 2);

    await postLogin(login, VALID_PASSWORD).expect(429);
    await postLogin(login.toUpperCase(), VALID_PASSWORD).expect(429);
    await postLogin(other, VALID_PASSWORD).expect(200);
  });

  it('allows at most 5 password checks when sign-ins with one login arrive at the same time', async () => {
    const login = uniqueLogin('burst');
    await createTestAdmin(app, login);

    const responses = await Promise.all(
      Array.from({ length: 10 }, () => postLogin(login, WRONG_PASSWORD)),
    );

    const statuses = responses.map((res) => res.status).sort((a, b) => a - b);
    expect(statuses).toEqual([
      401, 401, 401, 401, 401, 429, 429, 429, 429, 429,
    ]);
    await postLogin(login, VALID_PASSWORD).expect(429);
  });

  it('locks an unknown login after 5 failures in the same way', async () => {
    const login = uniqueLogin('ghost');
    for (let i = 0; i < 5; i += 1) {
      await postLogin(login, VALID_PASSWORD).expect(401);
    }

    const res = await postLogin(login, VALID_PASSWORD).expect(429);

    expect(res.body).toEqual({
      statusCode: 429,
      code: 'too_many_attempts',
      message: expect.any(String),
    });
  });
});
