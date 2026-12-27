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

interface Product {
  id: number;
  name: string;
  sku: string;
  unit: string;
  balance: number;
  createdAt: string;
}

let app: INestApplication<App>;
let adminToken: string;
let storekeeperToken: string;

beforeAll(async () => {
  app = await createTestApp();
  const adminLogin = uniqueLogin('admin');
  await createTestAdmin(app, adminLogin);
  adminToken = await signIn(app, adminLogin);
  const storekeeperLogin = uniqueLogin('keeper');
  await post(
    '/staff',
    {
      login: storekeeperLogin,
      displayName: 'Ivan Petrenko',
      password: VALID_PASSWORD,
      role: 'storekeeper',
    },
    adminToken,
  ).expect(201);
  storekeeperToken = await signIn(app, storekeeperLogin);
});

afterAll(async () => {
  await app.close();
});

const post = (path: string, body?: object, token = storekeeperToken) =>
  request(app.getHttpServer())
    .post(path)
    .set('Authorization', `Bearer ${token}`)
    .send(body);

const get = (path: string) =>
  request(app.getHttpServer())
    .get(path)
    .set('Authorization', `Bearer ${storekeeperToken}`);

const patchProduct = (id: unknown, body: unknown, token = storekeeperToken) =>
  request(app.getHttpServer())
    .patch(`/products/${String(id)}`)
    .set('Authorization', `Bearer ${token}`)
    .send(body as object);

const createProduct = async (
  overrides: Partial<Pick<Product, 'name' | 'sku' | 'unit'>> = {},
): Promise<Product> => {
  const res = await post('/products', {
    name: 'Кава мелена',
    sku: uniqueSku(),
    unit: 'pcs',
    ...overrides,
  }).expect(201);
  return res.body as Product;
};

const readProduct = async (id: number): Promise<Product> =>
  (await get(`/products/${id}`).expect(200)).body as Product;

const historyOf = async (id: number): Promise<unknown> =>
  (await get(`/products/${id}/movements`).expect(200)).body;

const idsFoundBy = async (search: string): Promise<number[]> => {
  const res = await get(
    `/products?search=${encodeURIComponent(search)}`,
  ).expect(200);
  return (res.body as { items: Product[] }).items.map(({ id }) => id);
};

describe('PATCH /products/:id changes (e2e)', () => {
  it.each([
    ['a Storekeeper', () => storekeeperToken],
    ['an Admin', () => adminToken],
  ])(
    'lets %s change the name, the SKU and the Unit together',
    async (_role, token) => {
      const product = await createProduct();
      const change = { name: 'Чай зелений', sku: uniqueSku('aB'), unit: 'kg' };

      const res = await patchProduct(product.id, change, token()).expect(200);

      expect(res.body).toEqual({ ...product, ...change });
      expect(await readProduct(product.id)).toEqual(res.body);
    },
  );

  it.each([
    ['name', () => ({ name: 'Чай зелений' })],
    ['SKU', () => ({ sku: uniqueSku('aB') })],
    ['Unit', () => ({ unit: 'kg' })],
  ])(
    'keeps the other fields when only the %s is sent',
    async (_field, makeChange) => {
      const product = await createProduct();
      const change = makeChange();

      const res = await patchProduct(product.id, change).expect(200);

      expect(res.body).toEqual({ ...product, ...change });
      expect(await readProduct(product.id)).toEqual(res.body);
    },
  );

  it('makes the Product list find the new name and SKU and not the old ones', async () => {
    const oldName = `Кава ${uniqueSku('СТАРА')}`;
    const newName = `Чай ${uniqueSku('НОВИЙ')}`;
    const newSku = uniqueSku('New');
    const { id, sku: oldSku } = await createProduct({ name: oldName });

    await patchProduct(id, { name: newName, sku: newSku }).expect(200);

    expect(await idsFoundBy(newName.toLowerCase())).toEqual([id]);
    expect(await idsFoundBy(newSku.toLowerCase())).toEqual([id]);
    expect(await idsFoundBy(oldName)).toEqual([]);
    expect(await idsFoundBy(oldSku)).toEqual([]);
  });

  it('keeps the Balance and the history after a SKU change and frees the old SKU', async () => {
    const product = await createProduct();
    await post(`/products/${product.id}/receipts`, { quantity: 10 }).expect(
      201,
    );
    await post(`/products/${product.id}/issues`, { quantity: 3 }).expect(201);
    const history = await historyOf(product.id);
    const sku = uniqueSku();

    await patchProduct(product.id, { sku }).expect(200);

    expect(await readProduct(product.id)).toEqual({
      ...product,
      sku,
      balance: 7,
    });
    expect(history).toMatchObject({ total: 2 });
    expect(await historyOf(product.id)).toEqual(history);
    const other = await createProduct({ sku: product.sku });
    expect(other).toMatchObject({ sku: product.sku, balance: 0 });
    expect(other.id).not.toBe(product.id);
  });

  it('changes only the letter case of the own SKU', async () => {
    const { id, sku } = await createProduct({ sku: uniqueSku('aB') });

    const res = await patchProduct(id, { sku: sku.toUpperCase() }).expect(200);

    expect(res.body.sku).toBe(sku.toUpperCase());
    expect((await readProduct(id)).sku).toBe(sku.toUpperCase());
  });

  it('removes spaces around the name and the SKU', async () => {
    const { id } = await createProduct();
    const sku = uniqueSku();

    const res = await patchProduct(id, {
      name: '  Чай  зелений ',
      sku: ` ${sku} `,
    }).expect(200);

    expect(res.body).toMatchObject({ name: 'Чай  зелений', sku });
  });
});

const errorBody = (statusCode: number, code: string) => ({
  statusCode,
  code,
  message: expect.any(String),
});

describe('PATCH /products/:id SKU of another Product (e2e)', () => {
  it.each([
    ['the same letter case', (sku: string) => sku],
    ['lowercase', (sku: string) => sku.toLowerCase()],
    ['uppercase', (sku: string) => sku.toUpperCase()],
  ])(
    'returns 409 sku_taken for it in %s and changes nothing',
    async (_case, variant) => {
      const other = await createProduct({ sku: uniqueSku('aB') });
      const product = await createProduct();

      const res = await patchProduct(product.id, {
        name: 'Чай зелений',
        sku: variant(other.sku),
        unit: 'kg',
      }).expect(409);

      expect(res.body).toEqual(errorBody(409, 'sku_taken'));
      expect(await readProduct(product.id)).toEqual(product);
      expect(await readProduct(other.id)).toEqual(other);
    },
  );
});

describe('PATCH /products/:id Unit of a Product with Movements (e2e)', () => {
  const createReceivedProduct = async () => {
    const { id } = await createProduct();
    const receipt = await post(`/products/${id}/receipts`, {
      quantity: 10,
    }).expect(201);
    return { id, receiptId: (receipt.body as { id: number }).id };
  };

  it('returns 409 unit_locked and changes nothing', async () => {
    const { id } = await createReceivedProduct();
    const before = await readProduct(id);

    const res = await patchProduct(id, {
      name: 'Чай зелений',
      sku: uniqueSku(),
      unit: 'kg',
    }).expect(409);

    expect(res.body).toEqual(errorBody(409, 'unit_locked'));
    expect(await readProduct(id)).toEqual(before);
  });

  it('returns 409 unit_locked when the SKU is taken too', async () => {
    const other = await createProduct();
    const { id } = await createReceivedProduct();

    const res = await patchProduct(id, { sku: other.sku, unit: 'kg' }).expect(
      409,
    );

    expect(res.body).toEqual(errorBody(409, 'unit_locked'));
  });

  it('returns 409 unit_locked when the only Receipt is reversed', async () => {
    const { id, receiptId } = await createReceivedProduct();
    await post(`/movements/${receiptId}/reversal`).expect(201);

    const res = await patchProduct(id, { unit: 'kg' }).expect(409);

    expect(res.body).toEqual(errorBody(409, 'unit_locked'));
    expect(await readProduct(id)).toMatchObject({ unit: 'pcs', balance: 0 });
  });

  it('accepts the current Unit together with other changes', async () => {
    const { id } = await createReceivedProduct();

    const res = await patchProduct(id, {
      name: 'Чай зелений',
      unit: 'pcs',
    }).expect(200);

    expect(res.body).toMatchObject({
      name: 'Чай зелений',
      unit: 'pcs',
      balance: 10,
    });
  });
});

describe('PATCH /products/:id rules (e2e)', () => {
  it.each([
    // One character cannot be unique: no other test may use this SKU.
    ['1 character', 'x', '-'],
    ['the largest length', 'x'.repeat(200), uniqueSku().padEnd(64, 'x')],
  ])('accepts a name and a SKU of %s', async (_case, name, sku) => {
    const { id } = await createProduct();

    const res = await patchProduct(id, { name, sku }).expect(200);

    expect(res.body).toMatchObject({ name, sku });
  });

  // Each refused field comes with a valid change of another field.
  it.each([
    ['no characters', ''],
    ['only spaces', '   '],
    ['65 characters', 'x'.repeat(65)],
    ['Cyrillic letters', 'АВ-101'],
    ['a space inside', 'AB 101'],
  ])(
    'returns 400 invalid_sku for a SKU with %s and changes nothing',
    async (_case, sku) => {
      const product = await createProduct();

      const res = await patchProduct(product.id, {
        name: 'Чай зелений',
        sku,
      }).expect(400);

      expect(res.body).toEqual(errorBody(400, 'invalid_sku'));
      expect(await readProduct(product.id)).toEqual(product);
    },
  );

  it.each([
    ['an empty name', { name: '', unit: 'kg' }],
    ['a name of only spaces', { name: '   ', unit: 'kg' }],
    ['a name of 201 characters', { name: 'x'.repeat(201), unit: 'kg' }],
    ['a name that is not a string', { name: 5, unit: 'kg' }],
    ['a null name', { name: null, unit: 'kg' }],
    ['a SKU that is not a string', { sku: 101, name: 'Чай' }],
    ['an unknown unit', { unit: 'box', name: 'Чай' }],
    ['a unit in another letter case', { unit: 'KG', name: 'Чай' }],
    ['a unit that is not a string', { unit: null, name: 'Чай' }],
    ['an empty object', {}],
    ['only fields that cannot be changed', { balance: 5 }],
    ['an array', []],
    ['no body', undefined],
  ])(
    'returns 400 validation_failed for %s and changes nothing',
    async (_case, body) => {
      const product = await createProduct();

      const res = await patchProduct(product.id, body).expect(400);

      expect(res.body).toEqual(errorBody(400, 'validation_failed'));
      expect(await readProduct(product.id)).toEqual(product);
    },
  );
});

describe('PATCH /products/:id unknown Product and access (e2e)', () => {
  it.each([
    ['an id with no Product', '999999999'],
    ['an id that is not a number', 'abc'],
    ['a zero id', '0'],
  ])('returns 404 not_found for %s', async (_case, id) => {
    const res = await patchProduct(id, { name: 'Чай', unit: 'kg' }).expect(404);

    expect(res.body).toEqual(errorBody(404, 'not_found'));
  });

  it('returns 401 invalid_token without a token and changes nothing', async () => {
    const product = await createProduct();

    const res = await request(app.getHttpServer())
      .patch(`/products/${product.id}`)
      .send({ name: 'Чай зелений' })
      .expect(401);

    expect(res.body).toEqual(errorBody(401, 'invalid_token'));
    expect(await readProduct(product.id)).toEqual(product);
  });
});
