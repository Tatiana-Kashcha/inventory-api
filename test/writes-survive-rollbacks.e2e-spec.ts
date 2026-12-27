import { INestApplication } from '@nestjs/common';
import { setTimeout as sleep } from 'node:timers/promises';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { createAccount } from '../src/accounts/accounts.js';
import { SessionsService } from '../src/auth/sessions.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createProduct } from '../src/products/products.js';
import {
  VALID_PASSWORD,
  createTestAdmin,
  createTestApp,
  signIn,
  uniqueLogin,
  uniqueSku,
} from './support/app.js';

// Long enough for a write that does not wait for the open transaction,
// password hashing included. Must stay below the 2 s that Prisma lets a
// transaction wait for its turn (`maxWait`).
const TRANSACTION_MS = 1000;

let app: INestApplication<App>;
let prisma: PrismaService;

beforeAll(async () => {
  app = await createTestApp();
  prisma = app.get(PrismaService);
});

afterAll(async () => {
  await app.close();
});

// Starts the write while another transaction is open, then rolls that
// transaction back. The tests call the functions directly: today a transaction
// opens and ends before the server handles the next request, so HTTP requests
// cannot overlap like this.
const duringRolledBackTransaction = async <T>(
  write: () => Promise<T>,
): Promise<T> => {
  const refusal = new Error('refused');
  let written: Promise<T> | undefined;
  const transaction = prisma.$transaction(async (tx) => {
    await tx.product.count();
    written = write();
    await Promise.race([written, sleep(TRANSACTION_MS)]);
    throw refusal;
  });
  await expect(transaction).rejects.toBe(refusal);
  return written as Promise<T>;
};

const getWithToken = (path: string, token: string) =>
  request(app.getHttpServer())
    .get(path)
    .set('Authorization', `Bearer ${token}`);

describe('Writes during a transaction that is rolled back (e2e)', () => {
  it('keeps a created Product', async () => {
    const login = uniqueLogin('admin');
    await createTestAdmin(app, login);
    const token = await signIn(app, login);

    const { id } = await duringRolledBackTransaction(() =>
      createProduct(prisma, {
        name: 'Кава мелена',
        sku: uniqueSku(),
        unit: 'pcs',
      }),
    );

    await getWithToken(`/products/${id}`, token).expect(200);
  });

  it('keeps a created Account', async () => {
    const login = uniqueLogin('keeper');

    await duringRolledBackTransaction(() =>
      createAccount(prisma, {
        login,
        displayName: 'Ivan Petrenko',
        password: VALID_PASSWORD,
        role: 'storekeeper',
      }),
    );

    await signIn(app, login);
  });

  it('keeps a sign-out', async () => {
    const login = uniqueLogin('admin');
    const { id } = await createTestAdmin(app, login);
    const token = await signIn(app, login);

    await duringRolledBackTransaction(() =>
      app.get(SessionsService).endSession(id),
    );

    const res = await getWithToken('/auth/me', token).expect(401);
    expect(res.body).toMatchObject({ code: 'invalid_token' });
  });
});
