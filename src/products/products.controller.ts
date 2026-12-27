import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { parseId } from '../common/id.js';
import { readPageRequest, type Page } from '../common/pagination.js';
import { requireStringFields, validationFailed } from '../common/validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toProductView, type ProductView } from './product-view.js';
import {
  createProduct,
  getProduct,
  isUnit,
  listProducts,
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

  @Get()
  async list(
    @Query() query: Record<string, unknown>,
  ): Promise<Page<ProductView>> {
    const { search = '' } = query;
    if (typeof search !== 'string') {
      throw validationFailed('The parameter "search" must be given once.');
    }
    const pageRequest = readPageRequest(query);
    const { products, total } = await listProducts(
      this.prisma,
      search,
      pageRequest,
    );
    return { items: products.map(toProductView), total, ...pageRequest };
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
