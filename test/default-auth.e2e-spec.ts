import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { createTestAdmin, signIn, uniqueLogin } from './support/app.js';

// A route without any marker, as a future inventory endpoint would be.
@Controller('unmarked')
class UnmarkedController {
  @Get()
  get(): { ok: true } {
    return { ok: true };
  }
}

describe('Default auth requirement (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [UnmarkedController],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('refuses a route without a marker when no token is sent', async () => {
    const res = await request(app.getHttpServer()).get('/unmarked').expect(401);

    expect(res.body).toEqual({
      statusCode: 401,
      code: 'invalid_token',
      message: expect.any(String),
    });
  });

  it('allows a route without a marker for a signed-in Staff member', async () => {
    const login = uniqueLogin('unmarked');
    await createTestAdmin(app, login);
    const token = await signIn(app, login);

    await request(app.getHttpServer())
      .get('/unmarked')
      .set('Authorization', `Bearer ${token}`)
      .expect(200, { ok: true });
  });

  it('keeps GET /health public', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);
  });

  it('answers an unknown route in the API error shape', async () => {
    const res = await request(app.getHttpServer())
      .get('/no-such-route')
      .expect(404);

    expect(res.body).toEqual({
      statusCode: 404,
      code: 'not_found',
      message: expect.any(String),
    });
  });
});
