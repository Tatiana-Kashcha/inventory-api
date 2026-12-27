import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { createAdmin } from '../../src/accounts/admin-bootstrap.js';
import { AppModule } from '../../src/app.module.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';

export const VALID_PASSWORD = 'Str0ng!Pass';

export async function createTestApp(): Promise<INestApplication<App>> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleFixture.createNestApplication<INestApplication<App>>();
  await app.init();
  return app;
}

let counter = 0;

// Every test uses its own logins, so tests do not depend on each other's data.
export function uniqueLogin(prefix = 'staff'): string {
  counter += 1;
  return `${prefix}.${process.pid}.${Date.now().toString(36)}.${counter}`;
}

export async function createTestAdmin(
  app: INestApplication<App>,
  login = uniqueLogin('admin'),
  password = VALID_PASSWORD,
) {
  return createAdmin(app.get(PrismaService), {
    login,
    displayName: 'Test Admin',
    password,
  });
}

export async function signIn(
  app: INestApplication<App>,
  login: string,
  password = VALID_PASSWORD,
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ login, password })
    .expect(200);
  return (res.body as { token: string }).token;
}

// Every test uses its own SKUs: all e2e files share one database.
export function uniqueSku(prefix = 'SKU'): string {
  counter += 1;
  return `${prefix}-${process.pid}-${Date.now().toString(36)}-${counter}`;
}
