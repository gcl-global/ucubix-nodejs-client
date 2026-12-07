import type { Category } from './category.js';
import type { Developer } from './developer.js';
import type { Franchise } from './franchise.js';
import type { Media } from './media.js';
import type { Platform } from './platform.js';
import type { ProductMetadata } from './product-metadata.js';
import type { Publisher } from './publisher.js';
import type { RegionalPricing } from './regional-pricing.js';

export interface Product {
  readonly id: string;
  readonly name: string;
  readonly summary: string | null;
  readonly description: string | null;
  readonly releaseDate: string | null;
  readonly type: string | null;
  readonly createdAt: string | null;
  readonly regionalPricing: RegionalPricing[];
  readonly metadata: ProductMetadata | null;

  // Relationships: only present when requested via `include`
  readonly categories?: Category[];
  readonly publishers?: Publisher[];
  readonly developers?: Developer[];
  readonly franchises?: Franchise[];
  readonly platforms?: Platform[];
  readonly photos?: Media[];
  readonly screenshots?: Media[];
}
