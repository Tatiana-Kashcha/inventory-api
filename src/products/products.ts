import { DomainError } from '../common/domain-error.js';
import { parseId } from '../common/id.js';
import { itemsBefore, type PageRequest } from '../common/pagination.js';
import { validationFailed } from '../common/validation.js';
import {
  Prisma,
  type PrismaClient,
  type Product,
  Unit,
} from '../generated/prisma/client.js';

const NAME_MAX_LENGTH = 200;
const SKU_FORMAT = /^[A-Za-z0-9._/-]{1,64}$/;

export function isUnit(value: string): value is Unit {
  return (Object.values(Unit) as string[]).includes(value);
}

export interface NewProduct {
  name: string;
  sku: string;
  unit: Unit;
}

// Creates a Product with a Balance of 0. Spaces around the name and the SKU
// are removed. A SKU of another Product (in any letter case) is refused with
// `409 sku_taken`.
export async function createProduct(
  prisma: PrismaClient,
  input: NewProduct,
): Promise<Product> {
  const name = validName(input.name);
  const sku = validSku(input.sku);
  try {
    return await prisma.product.create({
      data: {
        name,
        nameLower: name.toLowerCase(),
        sku,
        skuLower: sku.toLowerCase(),
        unit: input.unit,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw skuTaken();
    }
    throw error;
  }
}

// Returns the name without spaces around it, or throws `400 validation_failed`.
function validName(input: string): string {
  const name = input.trim();
  if (name.length < 1 || name.length > NAME_MAX_LENGTH) {
    throw validationFailed('A name must have 1–200 characters.');
  }
  return name;
}

// Returns the SKU without spaces around it, or throws `400 invalid_sku`.
function validSku(input: string): string {
  const sku = input.trim();
  if (!SKU_FORMAT.test(sku)) {
    throw new DomainError(
      400,
      'invalid_sku',
      'A SKU must have 1–64 characters: A–Z, a–z, 0–9, ".", "-", "_" or "/".',
    );
  }
  return sku;
}

function skuTaken(): DomainError {
  return new DomainError(409, 'sku_taken', 'Another Product has this SKU.');
}

// Reads a Product id from a path parameter, or throws `404 not_found` when the
// parameter cannot be an id.
export function parseProductId(param: string): number {
  const id = parseId(param);
  if (id === undefined) {
    throw productNotFound();
  }
  return id;
}

// Throws `404 not_found` for an unknown id.
export async function getProduct(
  prisma: Prisma.TransactionClient,
  id: number,
): Promise<Product> {
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) {
    throw productNotFound();
  }
  return product;
}

// Lists one page of the Products whose name or SKU contains the text, ordered
// by SKU. Letter case and spaces around the text do not matter; a blank text
// finds all Products. `total` counts all found Products.
export async function listProducts(
  prisma: PrismaClient,
  search: string,
  pageRequest: PageRequest,
): Promise<{ products: Product[]; total: number }> {
  const text = search.trim().toLowerCase();
  // Raw SQL: Prisma's `contains` becomes LIKE, where "%" and "_" are wildcards.
  // An empty text is found in every Product.
  const fromMatching = Prisma.sql`
    FROM "Product"
    WHERE instr("nameLower", ${text}) > 0 OR instr("skuLower", ${text}) > 0`;
  // One transaction, so that the Products and the total match.
  return prisma.$transaction(async (tx) => {
    const [{ total }] = await tx.$queryRaw<[{ total: bigint }]>`
      SELECT count(*) AS "total" ${fromMatching}`;
    const ids = await tx.$queryRaw<{ id: number }[]>`
      SELECT "id" ${fromMatching} ORDER BY "skuLower"
      LIMIT ${pageRequest.limit} OFFSET ${itemsBefore(pageRequest)}`;
    const products = await tx.product.findMany({
      where: { id: { in: ids.map(({ id }) => id) } },
      orderBy: { skuLower: 'asc' },
    });
    return { products, total: Number(total) };
  });
}

function productNotFound(): DomainError {
  return new DomainError(404, 'not_found', 'No Product has this id.');
}
