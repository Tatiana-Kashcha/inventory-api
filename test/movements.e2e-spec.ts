import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import {
  VALID_PASSWORD,
  createTestAdmin,
  createTestApp,
  signIn,
  uniqueLogin,
  uniqueSku,
} from './support/app.js';

interface Staff {
  id: number;
  displayName: string;
  token: string;
}

let app: INestApplication<App>;
let admin: Staff;
let storekeeper: Staff;

beforeAll(async () => {
  app = await createTestApp();
  const login = uniqueLogin('admin');
  const { id, displayName } = await createTestAdmin(app, login);
  admin = { id, displayName, token: await signIn(app, login) };
  storekeeper = await createStorekeeper('Ivan Petrenko');
});

afterAll(async () => {
  await app.close();
});

const createStorekeeper = async (displayName: string): Promise<Staff> => {
  const login = uniqueLogin('keeper');
  const res = await request(app.getHttpServer())
    .post('/staff')
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ login, displayName, password: VALID_PASSWORD, role: 'storekeeper' })
    .expect(201);
  const { id } = res.body as { id: number };
  return { id, displayName, token: await signIn(app, login) };
};

const createProduct = async (unit = 'pcs') => {
  const res = await request(app.getHttpServer())
    .post('/products')
    .set('Authorization', `Bearer ${storekeeper.token}`)
    .send({ name: 'Кава мелена', sku: uniqueSku(), unit })
    .expect(201);
  return res.body as { id: number; sku: string };
};

const postReceipt = (
  productId: unknown,
  body?: unknown,
  token = storekeeper.token,
) =>
  request(app.getHttpServer())
    .post(`/products/${String(productId)}/receipts`)
    .set('Authorization', `Bearer ${token}`)
    .send(body as object);

const get = (path: string, token = storekeeper.token) =>
  request(app.getHttpServer())
    .get(path)
    .set('Authorization', `Bearer ${token}`);

const balanceOf = async (productId: number) => {
  const res = await get(`/products/${productId}`).expect(200);
  return (res.body as { balance: number }).balance;
};

describe('POST /products/:id/receipts (e2e)', () => {
  it.each([
    ['a Storekeeper', () => storekeeper],
    ['an Admin', () => admin],
  ])('lets %s record a Receipt', async (_role, staff) => {
    const { id: productId } = await createProduct();

    const res = await postReceipt(
      productId,
      { quantity: 10, note: 'delivery note 123' },
      staff().token,
    ).expect(201);

    expect(res.body).toEqual({
      id: expect.any(Number),
      productId,
      kind: 'receipt',
      direction: 'in',
      quantity: 10,
      balanceAfter: 10,
      author: { id: staff().id, displayName: staff().displayName },
      note: 'delivery note 123',
      reversalOf: null,
      reversedBy: null,
      createdAt: expect.any(String),
    });
  });

  it('shows the new Balance in the Product and in the Product list', async () => {
    const { id, sku } = await createProduct();
    await postReceipt(id, { quantity: 10 }).expect(201);
    const second = await postReceipt(id, { quantity: 5 }).expect(201);

    expect(second.body.balanceAfter).toBe(15);
    expect(await balanceOf(id)).toBe(15);
    const list = await get(`/products?search=${sku}`).expect(200);
    expect(list.body.items).toMatchObject([{ id, balance: 15 }]);
  });
});

const errorBody = (statusCode: number, code: string) => ({
  statusCode,
  code,
  message: expect.any(String),
});

const historyOf = (productId: unknown, query = '', token?: string) =>
  get(`/products/${String(productId)}/movements${query}`, token);

const expectNothingRecorded = async (productId: number) => {
  expect(await balanceOf(productId)).toBe(0);
  const history = await historyOf(productId).expect(200);
  expect(history.body).toMatchObject({ items: [], total: 0 });
};

describe('Quantity of a Receipt (e2e)', () => {
  it.each([
    ['kg', 1.005],
    ['m', 0.001],
    ['l', 2.125],
    ['kg', 999999.999],
    ['pcs', 1],
    ['pack', 1_000_000],
  ])('accepts for %s a quantity of %d', async (unit, quantity) => {
    const { id } = await createProduct(unit);

    const res = await postReceipt(id, { quantity }).expect(201);

    expect(res.body).toMatchObject({ quantity, balanceAfter: quantity });
    expect(await balanceOf(id)).toBe(quantity);
  });

  it('adds up 0.1 and 0.2 to exactly 0.3', async () => {
    const { id } = await createProduct('kg');
    await postReceipt(id, { quantity: 0.1 }).expect(201);
    const second = await postReceipt(id, { quantity: 0.2 }).expect(201);

    expect(second.body.balanceAfter).toBe(0.3);
    expect(await balanceOf(id)).toBe(0.3);
  });

  it('keeps a Balance above 2,147,483.647 exact', async () => {
    const { id } = await createProduct('kg');
    await postReceipt(id, { quantity: 1_000_000 }).expect(201);
    await postReceipt(id, { quantity: 1_000_000 }).expect(201);
    const third = await postReceipt(id, { quantity: 999_999.999 }).expect(201);

    expect(third.body.balanceAfter).toBe(2_999_999.999);
    expect(await balanceOf(id)).toBe(2_999_999.999);
    const history = await historyOf(id).expect(200);
    expect(history.body.items[0].balanceAfter).toBe(2_999_999.999);
  });

  it.each([
    ['pcs', 0],
    ['kg', 0],
    ['pcs', -1],
    ['kg', -0.5],
    ['pcs', 1_000_001],
    ['kg', 1_000_000.001],
    ['pcs', 0.5],
    ['pack', 0.5],
    ['kg', 1.2345],
    ['m', 0.0001],
    ['l', 1.0005],
  ])(
    'returns 400 invalid_quantity for %s and a quantity of %d and records nothing',
    async (unit, quantity) => {
      const { id } = await createProduct(unit);

      const res = await postReceipt(id, { quantity }).expect(400);

      expect(res.body).toEqual(errorBody(400, 'invalid_quantity'));
      await expectNothingRecorded(id);
    },
  );
});

describe('Body of a Receipt (e2e)', () => {
  it.each([
    ['a missing quantity', {}],
    ['a null quantity', { quantity: null }],
    ['a quantity given as text', { quantity: '10' }],
    ['a note that is not text', { quantity: 1, note: 5 }],
    ['a note of 501 characters', { quantity: 1, note: 'x'.repeat(501) }],
    ['a body that is not an object', [1]],
    ['no body', undefined],
  ])(
    'returns 400 validation_failed for %s and records nothing',
    async (_case, body) => {
      const { id } = await createProduct();

      const res = await postReceipt(id, body).expect(400);

      expect(res.body).toEqual(errorBody(400, 'validation_failed'));
      await expectNothingRecorded(id);
    },
  );

  it.each([
    ['an absent', undefined],
    ['a null', null],
    ['an empty', ''],
    ['a blank', '   '],
  ])('returns %s note as null', async (_case, note) => {
    const { id } = await createProduct();

    const res = await postReceipt(id, { quantity: 1, note }).expect(201);

    expect(res.body.note).toBeNull();
  });

  it('accepts a note of 500 characters and removes spaces around it', async () => {
    const { id } = await createProduct();
    const note = 'x'.repeat(500);

    const res = await postReceipt(id, { quantity: 1, note: `  ${note} ` });

    expect(res.status).toBe(201);
    expect(res.body.note).toBe(note);
  });

  it('ignores an author and a time in the body', async () => {
    const { id } = await createProduct();

    const res = await postReceipt(id, {
      quantity: 1,
      author: admin.id,
      authorId: admin.id,
      createdAt: '2001-01-01T00:00:00.000Z',
    }).expect(201);

    expect(res.body.author.id).toBe(storekeeper.id);
    const age = Date.now() - Date.parse(res.body.createdAt as string);
    expect(Math.abs(age)).toBeLessThan(60_000);
  });
});

describe('GET /products/:id/movements (e2e)', () => {
  it.each([
    ['a Storekeeper', () => storekeeper],
    ['an Admin', () => admin],
  ])('shows %s the Movements, newest first', async (_role, staff) => {
    const { id } = await createProduct();
    const first = await postReceipt(id, { quantity: 10, note: 'first' });
    const second = await postReceipt(id, { quantity: 5 }, admin.token);

    const res = await historyOf(id, '', staff().token).expect(200);

    expect(res.body).toEqual({
      items: [second.body, first.body],
      total: 2,
      page: 1,
      limit: 50,
    });
  });

  it('returns an empty history for a Product without Movements', async () => {
    const { id } = await createProduct();

    const res = await historyOf(id).expect(200);

    expect(res.body).toEqual({ items: [], total: 0, page: 1, limit: 50 });
  });

  it('does not show Movements of another Product', async () => {
    const one = await createProduct();
    const other = await createProduct();
    await postReceipt(other.id, { quantity: 1 }).expect(201);

    const res = await historyOf(one.id).expect(200);

    expect(res.body.total).toBe(0);
  });

  it('splits the history into pages and counts all Movements', async () => {
    const { id } = await createProduct();
    for (const quantity of [1, 2, 3]) {
      await postReceipt(id, { quantity }).expect(201);
    }
    const quantities = (res: request.Response) =>
      (res.body as { items: { quantity: number }[] }).items.map(
        (item) => item.quantity,
      );

    const first = await historyOf(id, '?page=1&limit=2').expect(200);
    const second = await historyOf(id, '?page=2&limit=2').expect(200);
    const past = await historyOf(id, '?page=9007199254740991').expect(200);

    expect(first.body).toMatchObject({ total: 3, page: 1, limit: 2 });
    expect(quantities(first)).toEqual([3, 2]);
    expect(second.body).toMatchObject({ total: 3, page: 2, limit: 2 });
    expect(quantities(second)).toEqual([1]);
    expect(past.body).toMatchObject({ items: [], total: 3 });
  });

  it('accepts a limit of 200', async () => {
    const { id } = await createProduct();

    const res = await historyOf(id, '?limit=200').expect(200);

    expect(res.body.limit).toBe(200);
  });

  it.each(['page=0', 'page=abc', 'limit=0', 'limit=201', 'limit=1.5'])(
    'returns 400 validation_failed for %s',
    async (query) => {
      const { id } = await createProduct();

      const res = await historyOf(id, `?${query}`).expect(400);

      expect(res.body).toEqual(errorBody(400, 'validation_failed'));
    },
  );

  it('keeps the author after deactivation and shows the current display name', async () => {
    const leaver = await createStorekeeper('Old Name');
    const { id } = await createProduct();
    await postReceipt(id, { quantity: 1 }, leaver.token).expect(201);
    const asAdmin = { Authorization: `Bearer ${admin.token}` };
    await request(app.getHttpServer())
      .patch(`/staff/${leaver.id}`)
      .set(asAdmin)
      .send({ displayName: 'New Name' })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/staff/${leaver.id}/deactivate`)
      .set(asAdmin)
      .expect(200);

    const res = await historyOf(id).expect(200);

    expect(res.body.items[0].author).toEqual({
      id: leaver.id,
      displayName: 'New Name',
    });
  });
});

describe('Unknown Product and access to Movements (e2e)', () => {
  it.each(['999999999', '99999999999', 'abc', '1.5', '0', '-1', '01'])(
    'returns 404 not_found from both endpoints for the id %s',
    async (id) => {
      const receipt = await postReceipt(id, { quantity: 1 }).expect(404);
      const history = await historyOf(id).expect(404);

      expect(receipt.body).toEqual(errorBody(404, 'not_found'));
      expect(history.body).toEqual(errorBody(404, 'not_found'));
    },
  );

  it('returns 401 invalid_token from both endpoints without a token', async () => {
    const { id } = await createProduct();

    const receipt = await request(app.getHttpServer())
      .post(`/products/${id}/receipts`)
      .send({ quantity: 1 })
      .expect(401);
    const history = await request(app.getHttpServer())
      .get(`/products/${id}/movements`)
      .expect(401);

    expect(receipt.body).toEqual(errorBody(401, 'invalid_token'));
    expect(history.body).toEqual(errorBody(401, 'invalid_token'));
    await expectNothingRecorded(id);
  });
});
