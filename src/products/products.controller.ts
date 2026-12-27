import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { DomainError } from '../common/domain-error.js';
import { readPageRequest, type Page } from '../common/pagination.js';
import {
  optionalStringFields,
  requireStringFields,
  validationFailed,
} from '../common/validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toProductView, type ProductView } from './product-view.js';
import {
  changeProduct,
  createProduct,
  getProduct,
  isUnit,
  listProducts,
  parseProductId,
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
      throw unknownUnit();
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
    return toProductView(await getProduct(this.prisma, parseProductId(id)));
  }

  @Patch(':id')
  async change(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<ProductView> {
    const { name, sku, unit } = optionalStringFields(body, [
      'name',
      'sku',
      'unit',
    ]);
    if (name === undefined && sku === undefined && unit === undefined) {
      throw validationFailed('Give at least one of "name", "sku" and "unit".');
    }
    if (unit !== undefined && !isUnit(unit)) {
      throw unknownUnit();
    }
    const product = await changeProduct(this.prisma, parseProductId(id), {
      name,
      sku,
      unit,
    });
    return toProductView(product);
  }
}

function unknownUnit(): DomainError {
  return validationFailed('The unit must be "pcs", "pack", "kg", "m" or "l".');
}
