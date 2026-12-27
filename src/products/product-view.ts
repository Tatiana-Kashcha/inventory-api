import type { Product } from '../generated/prisma/client.js';
import { fromThousandths } from './quantity.js';

// Product data as the API returns it.
export interface ProductView {
  id: number;
  name: string;
  sku: string;
  unit: Product['unit'];
  balance: number;
  createdAt: Date;
}

export function toProductView(product: Product): ProductView {
  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    unit: product.unit,
    balance: fromThousandths(product.balanceThousandths),
    createdAt: product.createdAt,
  };
}
