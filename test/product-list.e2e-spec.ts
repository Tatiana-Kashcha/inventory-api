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

let app: INestApplication<App>;
let adminToken: string;
let storekeeperToken: string;

beforeAll(async () => {
  app = await createTestApp();
  const adminLogin = uniqueLogin('admin');
  await createTestAdmin(app, adminLogin);
  adminToken = await signIn(app, adminLogin);
  const storekeeperLogin = uniqueLogin('keeper');
  await request(app.getHttpServer())
    .post('/staff')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      login: storekeeperLogin,
      displayName: 'Ivan Petrenko',
      password: VALID_PASSWORD,
      role: 'storekeeper',
    })
    .expect(201);
  storekeeperToken = await signIn(app, storekeeperLogin);
});

afterAll(async () => {
  await app.close();
});

const createProduct = async (sku: string, name = 'Кава мелена') => {
  const res = await request(app.getHttpServer())
    .post('/products')
    .set('Authorization', `Bearer ${storekeeperToken}`)
    .send({ name, sku, unit: 'pcs' })
    .expect(201);
  return res.body as { id: number; sku: string };
};

const listProducts = (
  query: Record<string, string | string[]> = {},
  token = storekeeperToken,
) =>
  request(app.getHttpServer())
    .get('/products')
    .query(query)
    .set('Authorization', `Bearer ${token}`);

const skus = (res: request.Response) =>
  (res.body as { items: { sku: string }[] }).items.map((item) => item.sku);

const errorBody = (statusCode: number, code: string) => ({
  statusCode,
  code,
  message: expect.any(String),
});

describe('GET /products (e2e)', () => {
  it.each([
    ['a Storekeeper', () => storekeeperToken],
    ['an Admin', () => adminToken],
  ])(
    'lets %s list Products as GET /products/:id shows them, Balance of 0 included',
    async (_role, token) => {
      const text = uniqueSku('list');
      const created = await createProduct(text);

      const res = await listProducts({ search: text }, token()).expect(200);

      expect(res.body).toEqual({
        items: [created],
        total: 1,
        page: 1,
        limit: 50,
      });
      expect(res.body.items[0]).toMatchObject({ balance: 0 });
    },
  );
});

describe('GET /products order and search (e2e)', () => {
  it('orders Products by SKU without regard to letter case', async () => {
    const text = uniqueSku('order');
    await createProduct(`${text}-c`);
    await createProduct(`${text}-B`);
    await createProduct(`${text}-a`);

    const res = await listProducts({ search: text }).expect(200);

    expect(skus(res)).toEqual([`${text}-a`, `${text}-B`, `${text}-c`]);
  });

  it('finds a Product by a part of its name in any letter case, Ukrainian included', async () => {
    const mark = uniqueSku('Їжак');
    const sku = uniqueSku();
    await createProduct(sku, `Кава мелена ${mark} Ґатунок`);

    for (const search of [
      `кава мелена ${mark.toLowerCase()}`,
      `КАВА МЕЛЕНА ${mark.toUpperCase()}`,
      `${mark} ґат`,
    ]) {
      const res = await listProducts({ search }).expect(200);
      expect(skus(res)).toEqual([sku]);
    }
  });

  it('finds a Product by a part of its SKU in any letter case', async () => {
    const text = uniqueSku('Ab-1');
    const sku = `X${text}Y`;
    await createProduct(sku);

    for (const search of [text, text.toLowerCase(), text.toUpperCase()]) {
      const res = await listProducts({ search }).expect(200);
      expect(skus(res)).toEqual([sku]);
    }
  });

  it.each(['%', '_', '\\'])(
    'treats %s in the search as an ordinary character',
    async (character) => {
      const text = uniqueSku('special');
      const found = `${text}-1`;
      await createProduct(found, `${text} a${character}b`);
      await createProduct(`${text}-2`, `${text} axb`);
      await createProduct(`${text}-3`, `${text} ab`);

      const res = await listProducts({
        search: `${text} a${character}b`,
      }).expect(200);

      expect(res.body.total).toBe(1);
      expect(skus(res)).toEqual([found]);
    },
  );

  it('finds only the SKU with "_" when the search has "_"', async () => {
    const text = uniqueSku('underscore');
    await createProduct(`${text}_1`);
    await createProduct(`${text}-1`);

    const res = await listProducts({ search: `${text}_1` }).expect(200);

    expect(skus(res)).toEqual([`${text}_1`]);
  });

  it('ignores spaces around the search text', async () => {
    const sku = uniqueSku('spaces');
    await createProduct(sku);

    const res = await listProducts({ search: `  ${sku} ` }).expect(200);

    expect(skus(res)).toEqual([sku]);
  });

  it.each([
    ['an empty', ''],
    ['a blank', '   '],
  ])('returns all Products for %s search', async (_case, search) => {
    await createProduct(uniqueSku());

    const all = await listProducts().expect(200);
    const res = await listProducts({ search }).expect(200);

    expect(all.body.total).toBeGreaterThan(0);
    expect(res.body).toEqual(all.body);
  });

  it('returns no items when nothing is found', async () => {
    const res = await listProducts({ search: uniqueSku('none') }).expect(200);

    expect(res.body).toEqual({ items: [], total: 0, page: 1, limit: 50 });
  });

  it('returns 400 validation_failed for a search given twice', async () => {
    const res = await listProducts({ search: ['a', 'b'] }).expect(400);

    expect(res.body).toEqual(errorBody(400, 'validation_failed'));
  });
});

describe('GET /products pages (e2e)', () => {
  const createProducts = async (count: number) => {
    const text = uniqueSku('page');
    for (let i = 1; i <= count; i += 1) {
      await createProduct(`${text}-${i}`);
    }
    return text;
  };

  it('splits the found Products into pages and counts all of them', async () => {
    const text = await createProducts(3);

    const first = await listProducts({ search: text, page: '1', limit: '2' });
    const second = await listProducts({ search: text, page: '2', limit: '2' });

    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ total: 3, page: 1, limit: 2 });
    expect(skus(first)).toEqual([`${text}-1`, `${text}-2`]);
    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({ total: 3, page: 2, limit: 2 });
    expect(skus(second)).toEqual([`${text}-3`]);
  });

  it('returns at most 50 Products of the first page by default', async () => {
    const text = await createProducts(51);

    const res = await listProducts({ search: text }).expect(200);

    expect(res.body).toMatchObject({ total: 51, page: 1, limit: 50 });
    expect(res.body.items).toHaveLength(50);
  });

  it.each(['2', '9007199254740991'])(
    'returns no items and the real total for page %s past the end',
    async (page) => {
      const text = await createProducts(1);

      const res = await listProducts({ search: text, page, limit: '200' });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        items: [],
        total: 1,
        page: Number(page),
        limit: 200,
      });
    },
  );

  it.each(['1', '200'])('accepts a limit of %s', async (limit) => {
    const res = await listProducts({ search: uniqueSku(), limit }).expect(200);

    expect(res.body.limit).toBe(Number(limit));
  });

  it.each([
    ['a zero page', { page: '0' }],
    ['a negative page', { page: '-1' }],
    ['a fractional page', { page: '1.5' }],
    ['a page that is not a number', { page: 'abc' }],
    ['an empty page', { page: '' }],
    ['a page given twice', { page: ['1', '2'] }],
    ['a page too large to be exact', { page: '9007199254740992' }],
    ['a zero limit', { limit: '0' }],
    ['a negative limit', { limit: '-1' }],
    ['a limit of 201', { limit: '201' }],
    ['a fractional limit', { limit: '1.5' }],
    ['a limit that is not a number', { limit: 'abc' }],
    ['an empty limit', { limit: '' }],
  ])('returns 400 validation_failed for %s', async (_case, query) => {
    const res = await listProducts(query).expect(400);

    expect(res.body).toEqual(errorBody(400, 'validation_failed'));
  });
});

describe('Access to GET /products (e2e)', () => {
  it('returns 401 invalid_token without a token', async () => {
    const res = await request(app.getHttpServer()).get('/products').expect(401);

    expect(res.body).toEqual(errorBody(401, 'invalid_token'));
  });
});
