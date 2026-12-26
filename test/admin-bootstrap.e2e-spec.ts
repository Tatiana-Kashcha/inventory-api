import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { checkNewAdmin, createAdmin } from '../src/accounts/admin-bootstrap.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { VALID_PASSWORD, createTestApp, uniqueLogin } from './support/app.js';

describe('Admin bootstrap (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  const create = (
    login: string,
    password = VALID_PASSWORD,
    displayName = 'Olena Koval',
  ) => createAdmin(prisma, { login, displayName, password });

  it('creates an Admin who can then sign in through the API', async () => {
    const login = uniqueLogin('boot');

    await create(login.toUpperCase());

    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ login, password: VALID_PASSWORD })
      .expect(200);
    expect(res.body.account).toMatchObject({
      login,
      displayName: 'Olena Koval',
      role: 'admin',
      active: true,
    });
  });

  it('refuses a taken login in any letter case and keeps the existing Account', async () => {
    const login = uniqueLogin('taken');
    await create(login);

    await expect(
      create(login.toUpperCase(), 'An0ther!Pass'),
    ).rejects.toMatchObject({
      code: 'login_taken',
    });
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ login, password: VALID_PASSWORD })
      .expect(200);
  });

  it.each([
    ['too short', 'ab'],
    ['too long', 'a'.repeat(33)],
    ['with a space', 'olena koval'],
    ['with a character outside a–z, 0–9, ".", "-", "_"', 'olena@shop'],
  ])('refuses a login that is %s', async (_case, login) => {
    await expect(create(login)).rejects.toMatchObject({
      code: 'invalid_login',
    });
  });

  it('refuses an empty display name', async () => {
    await expect(
      create(uniqueLogin('name'), VALID_PASSWORD, ''),
    ).rejects.toMatchObject({
      code: 'validation_failed',
    });
  });

  it.each([
    ['Sh0rt!', ['password_too_short']],
    [`Aa1!${'x'.repeat(125)}`, ['password_too_long']],
    ['Has Space1!', ['password_invalid_characters']],
    ['Пароль1!Aa', ['password_invalid_characters']],
    ['lower0nly!', ['password_missing_uppercase']],
    ['UPPER0NLY!', ['password_missing_lowercase']],
    ['NoDigits!!', ['password_missing_digit']],
    ['NoSpecial01', ['password_missing_special']],
    [
      'abc',
      [
        'password_too_short',
        'password_missing_uppercase',
        'password_missing_digit',
        'password_missing_special',
      ],
    ],
  ])(
    'refuses the password %j with the broken rules',
    async (password, violations) => {
      const login = uniqueLogin('pw');

      await expect(create(login, password)).rejects.toMatchObject({
        code: 'password_invalid',
        violations,
      });
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ login, password })
        .expect(401);
    },
  );

  it('accepts a password of exactly 8 and of exactly 128 characters', async () => {
    await create(uniqueLogin('min'), 'Aa1!aaaa');
    await create(uniqueLogin('max'), `Aa1!${'a'.repeat(124)}`);
  });

  describe('checkNewAdmin, run before the password prompt', () => {
    const check = (login: string, displayName = 'Olena Koval') =>
      checkNewAdmin(prisma, { login, displayName });

    it('accepts a free login and a valid display name', async () => {
      await expect(check(uniqueLogin('free'))).resolves.toBeUndefined();
    });

    it('refuses a taken login in any letter case', async () => {
      const login = uniqueLogin('early');
      await create(login);

      await expect(check(login.toUpperCase())).rejects.toMatchObject({
        code: 'login_taken',
      });
    });

    it('refuses an invalid login', async () => {
      await expect(check('olena@shop')).rejects.toMatchObject({
        code: 'invalid_login',
      });
    });

    it('refuses an empty display name', async () => {
      await expect(check(uniqueLogin('early'), '')).rejects.toMatchObject({
        code: 'validation_failed',
      });
    });
  });
});
