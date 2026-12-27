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

const postProduct = (body: unknown, token = storekeeperToken) =>
  request(app.getHttpServer())
    .post('/products')
    .set('Authorization', `Bearer ${token}`)
    .send(body as object);

const getProduct = (id: unknown, token = storekeeperToken) =>
  request(app.getHttpServer())
    .get(`/products/${String(id)}`)
    .set('Authorization', `Bearer ${token}`);

const newProduct = (overrides: Record<string, unknown> = {}) => ({
  name: 'Кава мелена',
  sku: uniqueSku(),
  unit: 'pcs',
  ...overrides,
});

describe('Create and read a Product (e2e)', () => {
  it.each([
    ['a Storekeeper', () => storekeeperToken],
    ['an Admin', () => adminToken],
  ])(
    'lets %s create a Product with a Balance of 0 and read it by its id',
    async (_role, token) => {
      const body = newProduct();

      const created = await postProduct(body, token()).expect(201);

      expect(created.body).toEqual({
        id: expect.any(Number),
        name: 'Кава мелена',
        sku: body.sku,
        unit: 'pcs',
        balance: 0,
        createdAt: expect.any(String),
      });
      const read = await getProduct(created.body.id, token()).expect(200);
      expect(read.body).toEqual(created.body);
    },
  );
});

const errorBody = (statusCode: number, code: string) => ({
  statusCode,
  code,
  message: expect.any(String),
});

describe('GET /products/:id unknown Product (e2e)', () => {
  it.each([
    ['an id with no Product', '999999999'],
    ['an id above the 32-bit range', '99999999999'],
    ['an id that is not a number', 'abc'],
    ['an id that is not an integer', '1.5'],
    ['a zero id', '0'],
    ['a negative id', '-1'],
    ['an id with a leading zero', '01'],
  ])('returns 404 not_found for %s', async (_case, id) => {
    const res = await getProduct(id).expect(404);

    expect(res.body).toEqual(errorBody(404, 'not_found'));
  });
});

describe('POST /products name and SKU (e2e)', () => {
  it('removes spaces around the name and the SKU and keeps the letter case', async () => {
    const sku = uniqueSku('aB');

    const res = await postProduct(
      newProduct({ name: '  Кава  мелена ', sku: `  ${sku} ` }),
    ).expect(201);

    expect(res.body).toMatchObject({ name: 'Кава  мелена', sku });
    const read = await getProduct(res.body.id).expect(200);
    expect(read.body).toMatchObject({ name: 'Кава  мелена', sku });
  });

  it.each([
    ['the same letter case', (sku: string) => sku],
    ['lowercase', (sku: string) => sku.toLowerCase()],
    ['uppercase', (sku: string) => sku.toUpperCase()],
    ['the same letter case with spaces around', (sku: string) => ` ${sku} `],
  ])(
    'returns 409 sku_taken for the SKU of another Product in %s',
    async (_case, variant) => {
      const sku = uniqueSku('aB');
      await postProduct(newProduct({ sku })).expect(201);

      const res = await postProduct(newProduct({ sku: variant(sku) })).expect(
        409,
      );

      expect(res.body).toEqual(errorBody(409, 'sku_taken'));
    },
  );

  it('lets two Products have the same name', async () => {
    const name = 'Чай зелений';
    const first = await postProduct(newProduct({ name })).expect(201);
    const second = await postProduct(newProduct({ name })).expect(201);

    expect(second.body.name).toBe(first.body.name);
    expect(second.body.id).not.toBe(first.body.id);
  });
});

describe('POST /products rules (e2e)', () => {
  it.each([
    // One character cannot be unique: no other test may use this SKU.
    ['1 character', '_'],
    ['64 characters', uniqueSku().padEnd(64, 'x')],
    ['every kind of allowed character', `AZaz09.-_/${uniqueSku()}`],
  ])('accepts a SKU with %s', async (_case, sku) => {
    const res = await postProduct(newProduct({ sku })).expect(201);

    expect(res.body.sku).toBe(sku);
  });

  it.each([
    ['no characters', ''],
    ['only spaces', '   '],
    ['65 characters', 'x'.repeat(65)],
    ['Cyrillic letters', 'АВ-101'],
    ['a space inside', 'AB 101'],
    ['a character that is not allowed', 'AB#101'],
    ['a line break inside', 'AB\n101'],
  ])('returns 400 invalid_sku for a SKU with %s', async (_case, sku) => {
    const res = await postProduct(newProduct({ sku })).expect(400);

    expect(res.body).toEqual(errorBody(400, 'invalid_sku'));
  });

  it('accepts names of 1 and 200 characters, spaces around not counted', async () => {
    await postProduct(newProduct({ name: 'x' })).expect(201);
    await postProduct(newProduct({ name: ` ${'x'.repeat(200)} ` })).expect(201);
  });

  it.each(['pcs', 'pack', 'kg', 'm', 'l'])(
    'accepts the unit %s',
    async (unit) => {
      const res = await postProduct(newProduct({ unit })).expect(201);

      expect(res.body.unit).toBe(unit);
    },
  );

  it.each([
    ['an empty name', { name: '' }],
    ['a name of only spaces', { name: '   ' }],
    ['a name of 201 characters', { name: 'x'.repeat(201) }],
    ['an unknown unit', { unit: 'box' }],
    ['a unit in another letter case', { unit: 'KG' }],
    ['a missing name', { name: undefined }],
    ['a missing SKU', { sku: undefined }],
    ['a missing unit', { unit: undefined }],
    ['a name that is not a string', { name: 5 }],
    ['a SKU that is not a string', { sku: 101 }],
    ['a unit that is not a string', { unit: null }],
  ])('returns 400 validation_failed for %s', async (_case, overrides) => {
    const res = await postProduct(newProduct(overrides)).expect(400);

    expect(res.body).toEqual(errorBody(400, 'validation_failed'));
  });
});

describe('Access to /products (e2e)', () => {
  it('returns 401 invalid_token for both endpoints without a token', async () => {
    const created = await postProduct(newProduct()).expect(201);

    const create = await request(app.getHttpServer())
      .post('/products')
      .send(newProduct())
      .expect(401);
    const read = await request(app.getHttpServer())
      .get(`/products/${String(created.body.id)}`)
      .expect(401);

    expect(create.body).toEqual(errorBody(401, 'invalid_token'));
    expect(read.body).toEqual(errorBody(401, 'invalid_token'));
  });
});
