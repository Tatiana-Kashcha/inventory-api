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
    return await prisma.$transaction((tx) =>
      tx.product.create({
        data: {
          name,
          nameLower: name.toLowerCase(),
          sku,
          skuLower: sku.toLowerCase(),
          unit: input.unit,
        },
      }),
    );
  } catch (error) {
    throw isSkuConflict(error) ? skuTaken() : error;
  }
}

// Changes the given fields of a Product, with the same rules as
// `createProduct`. Throws, in this order: `404 not_found` for an unknown id,
// `409 unit_locked` for another Unit when the Product has any Movement, and
// `409 sku_taken`. A refused change changes nothing.
export async function changeProduct(
  prisma: PrismaClient,
  id: number,
  change: Partial<NewProduct>,
): Promise<Product> {
  const name = change.name === undefined ? undefined : validName(change.name);
  const sku = change.sku === undefined ? undefined : validSku(change.sku);
  try {
    // Transactions of this process run one after another, so no Movement can be
    // recorded between the check of the Unit and the change.
    return await prisma.$transaction(async (tx) => {
      const product = await getProduct(tx, id);
      if (change.unit !== undefined && change.unit !== product.unit) {
        await requireNoMovements(tx, id);
      }
      return tx.product.update({
        where: { id },
        data: {
          name,
          nameLower: name?.toLowerCase(),
          sku,
          skuLower: sku?.toLowerCase(),
          unit: change.unit,
        },
      });
    });
  } catch (error) {
    throw isSkuConflict(error) ? skuTaken() : error;
  }
}

// Throws `409 unit_locked` when the Product has any Movement: another Unit
// would change the meaning of the recorded quantities.
async function requireNoMovements(
  tx: Prisma.TransactionClient,
  productId: number,
): Promise<void> {
  const movement = await tx.movement.findFirst({
    where: { productId },
    select: { id: true },
  });
  if (movement) {
    throw new DomainError(
      409,
      'unit_locked',
      'The Unit of a Product with Movements cannot be changed.',
    );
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

// The SKU is the only unique field of a Product that a request can set.
function isSkuConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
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
