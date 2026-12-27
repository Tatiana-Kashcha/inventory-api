import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentAuth } from '../auth/current-auth.decorator.js';
import type { Authenticated } from '../auth/sessions.service.js';
import { readPageRequest, type Page } from '../common/pagination.js';
import {
  requireNumberField,
  requireObject,
  validationFailed,
} from '../common/validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { parseProductId } from '../products/products.js';
import { toMovementView, type MovementView } from './movement-view.js';
import {
  listMovements,
  parseMovementId,
  recordIssue,
  recordReceipt,
  recordReversal,
  type NewMovement,
} from './movements.js';

// Every route is open to any signed-in Staff member.
@Controller()
export class MovementsController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('products/:id/receipts')
  async recordReceipt(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentAuth() { account }: Authenticated,
  ): Promise<MovementView> {
    const input = readNewMovement(id, body, account.id);
    return toMovementView(await recordReceipt(this.prisma, input));
  }

  @Post('products/:id/issues')
  async recordIssue(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentAuth() { account }: Authenticated,
  ): Promise<MovementView> {
    const input = readNewMovement(id, body, account.id);
    return toMovementView(await recordIssue(this.prisma, input));
  }

  @Post('movements/:id/reversal')
  async recordReversal(
    @Param('id') id: string,
    @Req() request: Request,
    @Body() body: unknown,
    @CurrentAuth() { account }: Authenticated,
  ): Promise<MovementView> {
    const reversal = await recordReversal(this.prisma, {
      movementId: parseMovementId(id),
      authorId: account.id,
      note: hasBody(request) ? readNote(body) : null,
    });
    return toMovementView(reversal);
  }

  @Get('products/:id/movements')
  async list(
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
  ): Promise<Page<MovementView>> {
    const pageRequest = readPageRequest(query);
    const { movements, total } = await listMovements(
      this.prisma,
      parseProductId(id),
      pageRequest,
    );
    return { items: movements.map(toMovementView), total, ...pageRequest };
  }
}

// Reads a Receipt or an Issue from a request. The author is the signed-in
// Account, never a field of the body.
function readNewMovement(
  id: string,
  body: unknown,
  authorId: number,
): NewMovement {
  const quantity = requireNumberField(body, 'quantity');
  return {
    productId: parseProductId(id),
    authorId,
    quantity,
    note: readNote(body),
  };
}

// Tells whether the client sent a body. A body that is not sent as JSON is
// parsed to undefined, the same as no body, but its note must not be lost.
function hasBody({ headers }: Request): boolean {
  return (
    headers['transfer-encoding'] !== undefined ||
    Number(headers['content-length'] ?? 0) > 0
  );
}

// Reads the optional note: text, or null when it is absent or null.
function readNote(body: unknown): string | null {
  const { note = null } = requireObject(body);
  if (note !== null && typeof note !== 'string') {
    throw validationFailed('The field "note" must be a string or null.');
  }
  return note;
}
