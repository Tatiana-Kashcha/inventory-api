import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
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
import { listMovements, recordReceipt } from './movements.js';

// Movements of one Product. Every route is open to any signed-in Staff member.
@Controller('products/:id')
export class MovementsController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('receipts')
  async recordReceipt(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentAuth() { account }: Authenticated,
  ): Promise<MovementView> {
    const quantity = requireNumberField(body, 'quantity');
    const movement = await recordReceipt(this.prisma, {
      productId: parseProductId(id),
      authorId: account.id,
      quantity,
      note: readNote(body),
    });
    return toMovementView(movement);
  }

  @Get('movements')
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

// Reads the optional note: text, or null when it is absent or null.
function readNote(body: unknown): string | null {
  const { note = null } = requireObject(body);
  if (note !== null && typeof note !== 'string') {
    throw validationFailed('The field "note" must be a string or null.');
  }
  return note;
}
