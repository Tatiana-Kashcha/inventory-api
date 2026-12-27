import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { parseId } from '../common/id.js';
import { requireStringFields, validationFailed } from '../common/validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toProductView, type ProductView } from './product-view.js';
import {
  createProduct,
  getProduct,
  isUnit,
  productNotFound,
} from './products.js';

// Products. Every route is open to any signed-in Staff member.
@Controller('products')
export class ProductsController {
  constructor(private readonly prisma: PrismaService) {}

  @Post()
  async create(@Body() body: unknown): Promise<ProductView> {
    const { name, sku, unit } = requireStringFields(body, [
      'name',
      'sku',
      'unit',
    ]);
    if (!isUnit(unit)) {
      throw validationFailed(
        'The unit must be "pcs", "pack", "kg", "m" or "l".',
      );
    }
    const product = await createProduct(this.prisma, { name, sku, unit });
    return toProductView(product);
  }

  @Get(':id')
  async get(@Param('id') id: string): Promise<ProductView> {
    return toProductView(await getProduct(this.prisma, productId(id)));
  }
}

function productId(param: string): number {
  const id = parseId(param);
  if (id === undefined) {
    throw productNotFound();
  }
  return id;
}
