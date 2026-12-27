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

const postMovement = (
  type: 'receipts' | 'issues',
  productId: unknown,
  body?: unknown,
  token = storekeeper.token,
) =>
  request(app.getHttpServer())
    .post(`/products/${String(productId)}/${type}`)
    .set('Authorization', `Bearer ${token}`)
    .send(body as object);

const postReceipt = (productId: unknown, body?: unknown, token?: string) =>
  postMovement('receipts', productId, body, token);

const postIssue = (productId: unknown, body?: unknown, token?: string) =>
  postMovement('issues', productId, body, token);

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

const INVALID_QUANTITIES: [unit: string, quantity: number][] = [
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
];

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

  it.each(INVALID_QUANTITIES)(
    'returns 400 invalid_quantity for %s and a quantity of %d and records nothing',
    async (unit, quantity) => {
      const { id } = await createProduct(unit);

      const res = await postReceipt(id, { quantity }).expect(400);

      expect(res.body).toEqual(errorBody(400, 'invalid_quantity'));
      await expectNothingRecorded(id);
    },
  );
});

const INVALID_BODIES: [name: string, body: unknown][] = [
  ['a missing quantity', {}],
  ['a null quantity', { quantity: null }],
  ['a quantity given as text', { quantity: '10' }],
  ['a note that is not text', { quantity: 1, note: 5 }],
  ['a note of 501 characters', { quantity: 1, note: 'x'.repeat(501) }],
  ['a body that is not an object', [1]],
  ['no body', undefined],
];

describe('Body of a Receipt (e2e)', () => {
  it.each(INVALID_BODIES)(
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

interface RecordedReceipt {
  id: number;
  balanceAfter: number;
}

// A Product with one Receipt of the quantity.
const createStockedProduct = async (quantity: number, unit?: string) => {
  const product = await createProduct(unit);
  const receipt = await postReceipt(product.id, { quantity }).expect(201);
  return { ...product, receipt: receipt.body as RecordedReceipt };
};

describe('POST /products/:id/issues (e2e)', () => {
  it.each([
    ['a Storekeeper', () => storekeeper],
    ['an Admin', () => admin],
  ])('lets %s record an Issue', async (_role, staff) => {
    const { id: productId } = await createStockedProduct(10);

    const res = await postIssue(
      productId,
      { quantity: 4, note: 'sold' },
      staff().token,
    ).expect(201);

    expect(res.body).toEqual({
      id: expect.any(Number),
      productId,
      kind: 'issue',
      direction: 'out',
      quantity: 4,
      balanceAfter: 6,
      author: { id: staff().id, displayName: staff().displayName },
      note: 'sold',
      reversalOf: null,
      reversedBy: null,
      createdAt: expect.any(String),
    });
  });

  it('shows the new Balance in the Product and in the list, and the Issue first in the history', async () => {
    const { id, sku, receipt } = await createStockedProduct(10);
    const issue = await postIssue(id, { quantity: 4 }).expect(201);

    expect(await balanceOf(id)).toBe(6);
    const list = await get(`/products?search=${sku}`).expect(200);
    expect(list.body.items).toMatchObject([{ id, balance: 6 }]);
    const history = await historyOf(id).expect(200);
    expect(history.body).toMatchObject({
      items: [issue.body, receipt],
      total: 2,
    });
  });
});

const expectOnlyReceipt = async (
  productId: number,
  receipt: RecordedReceipt,
) => {
  expect(await balanceOf(productId)).toBe(receipt.balanceAfter);
  const history = await historyOf(productId).expect(200);
  expect(history.body).toMatchObject({ items: [receipt], total: 1 });
};

describe('Issue and the Balance (e2e)', () => {
  it('issues the whole Balance and leaves 0', async () => {
    const { id } = await createStockedProduct(0.3, 'kg');
    await postIssue(id, { quantity: 0.1 }).expect(201);

    const res = await postIssue(id, { quantity: 0.2 }).expect(201);

    expect(res.body.balanceAfter).toBe(0);
    expect(await balanceOf(id)).toBe(0);
  });

  it('returns 409 insufficient_stock for more than the Balance and records nothing', async () => {
    const { id, receipt } = await createStockedProduct(10);

    const res = await postIssue(id, { quantity: 11 }).expect(409);

    expect(res.body).toEqual(errorBody(409, 'insufficient_stock'));
    await expectOnlyReceipt(id, receipt);
  });

  it('returns 409 insufficient_stock for a Product without Movements', async () => {
    const { id } = await createProduct();

    const res = await postIssue(id, { quantity: 1 }).expect(409);

    expect(res.body).toEqual(errorBody(409, 'insufficient_stock'));
    await expectNothingRecorded(id);
  });

  it('records only one of two parallel Issues when the Balance is enough for one', async () => {
    const { id } = await createStockedProduct(10);

    const results = await Promise.all([
      postIssue(id, { quantity: 6 }),
      postIssue(id, { quantity: 6 }),
    ]);

    const recorded = results.find((res) => res.status === 201);
    const refused = results.find((res) => res.status !== 201);
    expect(recorded?.body.balanceAfter).toBe(4);
    expect(refused?.body).toEqual(errorBody(409, 'insufficient_stock'));
    expect(await balanceOf(id)).toBe(4);
    const history = await historyOf(id).expect(200);
    expect(history.body.total).toBe(2);
  });
});

describe('Quantity and note of an Issue (e2e)', () => {
  it.each([
    ['kg', 1.005],
    ['pcs', 1],
  ])('accepts for %s a quantity of %d', async (unit, quantity) => {
    const { id } = await createStockedProduct(10, unit);

    const res = await postIssue(id, { quantity }).expect(201);

    expect(res.body.quantity).toBe(quantity);
  });

  it.each(INVALID_QUANTITIES)(
    'returns 400 invalid_quantity for %s and a quantity of %d and records nothing',
    async (unit, quantity) => {
      const { id, receipt } = await createStockedProduct(10, unit);

      const res = await postIssue(id, { quantity }).expect(400);

      expect(res.body).toEqual(errorBody(400, 'invalid_quantity'));
      await expectOnlyReceipt(id, receipt);
    },
  );

  it.each(INVALID_BODIES)(
    'returns 400 validation_failed for %s and records nothing',
    async (_case, body) => {
      const { id, receipt } = await createStockedProduct(10);

      const res = await postIssue(id, body).expect(400);

      expect(res.body).toEqual(errorBody(400, 'validation_failed'));
      await expectOnlyReceipt(id, receipt);
    },
  );

  it.each([
    ['an absent note as null', undefined, null],
    ['a null note as null', null, null],
    ['a blank note as null', '   ', null],
    ['a note without spaces around it', '  sold ', 'sold'],
    ['a note of 500 characters', 'x'.repeat(500), 'x'.repeat(500)],
  ])('returns %s', async (_case, note, expected) => {
    const { id } = await createStockedProduct(10);

    const res = await postIssue(id, { quantity: 1, note }).expect(201);

    expect(res.body.note).toBe(expected);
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
    'returns 404 not_found from every endpoint for the id %s',
    async (id) => {
      const receipt = await postReceipt(id, { quantity: 1 }).expect(404);
      const issue = await postIssue(id, { quantity: 1 }).expect(404);
      const history = await historyOf(id).expect(404);

      expect(receipt.body).toEqual(errorBody(404, 'not_found'));
      expect(issue.body).toEqual(errorBody(404, 'not_found'));
      expect(history.body).toEqual(errorBody(404, 'not_found'));
    },
  );

  it('returns 401 invalid_token from every endpoint without a token', async () => {
    const { id } = await createProduct();

    const receipt = await request(app.getHttpServer())
      .post(`/products/${id}/receipts`)
      .send({ quantity: 1 })
      .expect(401);
    const issue = await request(app.getHttpServer())
      .post(`/products/${id}/issues`)
      .send({ quantity: 1 })
      .expect(401);
    const history = await request(app.getHttpServer())
      .get(`/products/${id}/movements`)
      .expect(401);

    expect(receipt.body).toEqual(errorBody(401, 'invalid_token'));
    expect(issue.body).toEqual(errorBody(401, 'invalid_token'));
    expect(history.body).toEqual(errorBody(401, 'invalid_token'));
    await expectNothingRecorded(id);
  });
});
