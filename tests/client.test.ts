import { describe, test, expect } from 'vitest';
import {
  UcubixClient,
  ApiError,
  AuthenticationError,
  RateLimitError,
  ValidationError,
  hasLicenseKey,
  PRODUCT_INCLUDES,
} from '../src/index.js';
import { MockHttpClient, jsonResponse, paginatedMeta } from './mock-http-client.js';

function createClient(responses: Parameters<typeof MockHttpClient['prototype']['request']> extends never ? never : ConstructorParameters<typeof MockHttpClient>[0]) {
  const mock = new MockHttpClient(responses);
  return new UcubixClient('test-api-key', 'https://ucubix.com/api/v1/', mock);
}

// =========================================================================
// Organisation
// =========================================================================

describe('Organisation', () => {
  test('getOrganisation', async () => {
    const client = createClient([
      jsonResponse({
        data: {
          organisation: { uuid: 'org-uuid', name: 'My Organisation' },
          summary: { currencies: 2, total_usd_equivalent: '1000.00' },
          credit_lines: [{ currency: 'USD', balance: '500.00' }],
        },
      }),
    ]);

    const org = await client.getOrganisation();

    expect(org.uuid).toBe('org-uuid');
    expect(org.name).toBe('My Organisation');
    expect(org.summary.currencies).toBe(2);
    expect(org.summary.totalUsdEquivalent).toBe('1000.00');
    expect(org.creditLines).toHaveLength(1);
  });
});

// =========================================================================
// Products
// =========================================================================

describe('Products', () => {
  test('getProducts', async () => {
    const client = createClient([
      jsonResponse({
        data: [
          { id: 'p1', type: 'products', attributes: { name: 'Game 1', summary: null, description: null, release_date: null, type: 'Game', created_at: '2024-01-01T00:00:00.000000Z', regional_pricing: [], metadata: null } },
          { id: 'p2', type: 'products', attributes: { name: 'Game 2', summary: null, description: null, release_date: null, type: 'Game', created_at: '2024-01-01T00:00:00.000000Z', regional_pricing: [], metadata: null } },
        ],
        ...paginatedMeta(1, 15, 2),
      }),
    ]);

    const result = await client.getProducts();

    expect(result.data).toHaveLength(2);
    expect(result.data[0]!.name).toBe('Game 1');
    expect(result.total).toBe(2);
  });

  test('getProducts with filters', async () => {
    const client = createClient([
      jsonResponse({
        data: [
          { id: 'p1', type: 'products', attributes: { name: 'Filtered Game', summary: null, description: null, release_date: null, type: 'Game', created_at: '2024-01-01T00:00:00.000000Z', regional_pricing: [], metadata: null } },
        ],
        ...paginatedMeta(1, 10),
      }),
    ]);

    const result = await client.getProducts({ search: 'Game', category: 'cat-uuid' }, 1, 10, 'name');
    expect(result.data).toHaveLength(1);
  });

  test('getProducts invalid filter', async () => {
    const client = createClient([]);

    // @ts-expect-error testing invalid filter
    await expect(() => client.getProducts({ foo: 'bar' })).rejects.toThrow('Invalid filter(s): foo');
  });

  test('getOrders invalid filter', async () => {
    const client = createClient([]);

    // @ts-expect-error testing invalid filter
    await expect(() => client.getOrders({ status: 'new' })).rejects.toThrow('Invalid filter(s): status');
  });

  test('getProduct', async () => {
    const client = createClient([
      jsonResponse({
        data: {
          id: 'prod-uuid',
          type: 'products',
          attributes: {
            name: 'Test Game',
            summary: 'A short summary',
            description: 'A great game',
            release_date: '2024-03-15T00:00:00.000000Z',
            type: 'Game',
            created_at: '2024-01-01T00:00:00.000000Z',
            regional_pricing: [
              {
                region_code: 'NA',
                reseller_wsp: 75,
                countries: [
                  { country_name: 'US', country_code: 'us', price: 49.99, estimated_cost: 37.49, currency_code: 'USD', is_promotion: false, original_price: 49.99, promotion_name: null, promotion_end_date: null, can_be_ordered: true, in_stock: true },
                ],
              },
            ],
            metadata: null,
          },
        },
      }),
    ]);

    const product = await client.getProduct('prod-uuid');

    expect(product.id).toBe('prod-uuid');
    expect(product.regionalPricing).toHaveLength(1);
  });

  test('getProductPhotos', async () => {
    const client = createClient([
      jsonResponse({
        data: [{ id: 'ph1', attributes: { name: 'photo1.jpg', file_name: 'photo1.jpg', collection_name: 'photos', mime_type: 'image/jpeg', disk: 's3', size: 204800, order_column: 1, url: 'https://img.com/1.jpg', created_at: '2024-01-01T00:00:00.000000Z', updated_at: '2024-01-01T00:00:00.000000Z' } }],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getProductPhotos('prod-uuid');
    expect(result.data).toHaveLength(1);
    expect(result.data[0]!.mimeType).toBe('image/jpeg');
  });

  test('getProductScreenshots', async () => {
    const client = createClient([
      jsonResponse({
        data: [{ id: 'ss1', attributes: { name: 'screenshot1.jpg', file_name: 'screenshot1.jpg', collection_name: 'screenshots', mime_type: 'image/jpeg', disk: 's3', size: 512000, order_column: 1, url: 'https://img.com/ss1.jpg', created_at: '2024-01-01T00:00:00.000000Z', updated_at: '2024-01-01T00:00:00.000000Z' } }],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getProductScreenshots('prod-uuid');
    expect(result.data).toHaveLength(1);
  });

  test('getProductCategories', async () => {
    const client = createClient([
      jsonResponse({
        data: [{ id: 'cat1', attributes: { name: 'Action', parent_id: null, child_ids: [] } }],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getProductCategories('prod-uuid');
    expect(result.data).toHaveLength(1);
    expect(result.data[0]!.name).toBe('Action');
  });

  test('getProductPublishers', async () => {
    const client = createClient([
      jsonResponse({
        data: [{ id: 'pub1', attributes: { name: 'Big Publisher', website: 'https://bigpublisher.com', about: 'A major publisher', created_at: '2024-01-01T00:00:00.000000Z', updated_at: '2024-06-01T00:00:00.000000Z' } }],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getProductPublishers('prod-uuid');
    expect(result.data).toHaveLength(1);
    expect(result.data[0]!.name).toBe('Big Publisher');
  });

  test('getProductPlatforms', async () => {
    const client = createClient([
      jsonResponse({
        data: [{ id: 'plat1', attributes: { name: 'Steam', created_at: '2024-01-01T00:00:00.000000Z', updated_at: '2024-06-01T00:00:00.000000Z' } }],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getProductPlatforms('prod-uuid');
    expect(result.data).toHaveLength(1);
    expect(result.data[0]!.name).toBe('Steam');
  });

  test('getProductFranchises', async () => {
    const client = createClient([
      jsonResponse({
        data: [{ id: 'f1', attributes: { name: 'Test Franchise', created_at: '2024-01-01T00:00:00.000000Z' } }],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getProductFranchises('prod-uuid');
    expect(result.data).toHaveLength(1);
  });

  test('getProductDevelopers', async () => {
    const client = createClient([
      jsonResponse({
        data: [{ id: 'd1', attributes: { name: 'Dev Studio', website: 'https://devstudio.com', about: 'An indie studio', created_at: '2024-01-01T00:00:00.000000Z', updated_at: '2024-06-01T00:00:00.000000Z' } }],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getProductDevelopers('prod-uuid');
    expect(result.data).toHaveLength(1);
  });
});

// =========================================================================
// Orders
// =========================================================================

describe('Orders', () => {
  test('getOrders', async () => {
    const client = createClient([
      jsonResponse({
        data: [
          {
            id: 'o1', type: 'orders', attributes: {
              code: 'ORD-001', external_reference: null, external_reference_attempt: null,
              status: 'pending', total_price: 100.00, srp: 100.00, estimated_cost: 80.00,
              items_count: 1, currency_code: 'USD', order_date: '2026-04-06T12:00:00.000000Z',
              approved_at: null, rejected_at: null, delivered_at: null,
              distribution_model: 'sale', rejection_note: null,
            },
          },
        ],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getOrders();
    expect(result.data).toHaveLength(1);
    expect(result.data[0]!.code).toBe('ORD-001');
  });

  test('getOrder', async () => {
    const client = createClient([
      jsonResponse({
        data: {
          id: 'order-uuid',
          type: 'orders',
          attributes: {
            code: 'ORD-002', external_reference: null, external_reference_attempt: null,
            status: 'fulfilled', total_price: 199.90, srp: 199.90, estimated_cost: 150.00,
            items_count: 2, currency_code: 'USD', order_date: '2026-04-05T10:00:00.000000Z',
            approved_at: '2026-04-05T14:00:00.000000Z', rejected_at: null, delivered_at: null,
            distribution_model: 'sale', rejection_note: null,
          },
        },
      }),
    ]);

    const order = await client.getOrder('order-uuid');
    expect(order.id).toBe('order-uuid');
    expect(order.status).toBe('fulfilled');
    expect(order.srp).toBe(199.90);
  });

  test('getOrderItems', async () => {
    const client = createClient([
      jsonResponse({
        data: [
          { id: 'oi1', attributes: { price: 100.00, country_code: 'SG', license_key_uuid: 'lk1', fulfilled_at: '2026-04-07T12:00:00Z', created_at: '2026-04-07T10:00:00.000000Z', updated_at: '2026-04-07T12:00:00.000000Z' } },
          { id: 'oi2', attributes: { price: 99.90, country_code: 'SG', license_key_uuid: null, fulfilled_at: null, created_at: '2026-04-07T10:00:00.000000Z', updated_at: '2026-04-07T10:00:00.000000Z' } },
        ],
        ...paginatedMeta(1, 15, 2),
      }),
    ]);

    const result = await client.getOrderItems('order-uuid');
    expect(result.data).toHaveLength(2);
    expect(hasLicenseKey(result.data[0]!)).toBe(true);
    expect(hasLicenseKey(result.data[1]!)).toBe(false);
    expect(result.data[0]!.countryCode).toBe('SG');
  });

  test('createOrder', async () => {
    const client = createClient([
      jsonResponse({
        data: {
          order: {
            uuid: 'new-order-uuid', quantity: 3, total_price: 59.97, currency_code: 'USD',
            date: '2026-04-08T10:00:00.000000Z', status: 'new', external_reference: null,
            srp: 59.97, estimated_cost: 45.00,
          },
        },
        message: 'Order created successfully',
      }, 201),
    ]);

    const order = await client.createOrder('prod-uuid', 3, 'NA');
    expect(order.id).toBe('new-order-uuid');
    expect(order.status).toBe('new');
  });

  test('updateOrder', async () => {
    const client = createClient([
      jsonResponse({
        data: {
          order: {
            uuid: 'order-uuid', quantity: 100, total_price: 500.00, currency_code: 'USD',
            date: '2026-04-07T10:00:00.000000Z', status: 'new', external_reference: null,
            srp: 500.00, estimated_cost: 400.00,
          },
        },
      }),
    ]);

    const order = await client.updateOrder('order-uuid', 100);
    expect(order.status).toBe('new');
  });

  test('cancelOrder', async () => {
    const client = createClient([jsonResponse(null, 200)]);

    const result = await client.cancelOrder('order-uuid');
    expect(result).toBe(true);
  });
});

// =========================================================================
// License Keys
// =========================================================================

describe('License Keys', () => {
  test('getLicenseKey', async () => {
    const client = createClient([
      jsonResponse({
        data: {
          id: 'lk-uuid', type: 'license-keys',
          attributes: { license_key: 'ABCD-EFGH-IJKL-MNOP', created_at: '2024-01-15T10:30:00.000000Z', updated_at: '2024-01-15T10:30:00.000000Z' },
        },
      }),
    ]);

    const key = await client.getLicenseKey('lk-uuid');
    expect(key.licenseKey).toBe('ABCD-EFGH-IJKL-MNOP');
  });

  test('getBulkLicenseKeys', async () => {
    const client = createClient([
      jsonResponse({
        data: [
          { id: 'lk1', attributes: { license_key: 'KEY-1', created_at: '2024-01-15T10:30:00.000000Z', updated_at: '2024-01-15T10:30:00.000000Z' } },
          { id: 'lk2', attributes: { license_key: 'KEY-2', created_at: '2024-01-15T10:30:00.000000Z', updated_at: '2024-01-15T10:30:00.000000Z' } },
          { id: 'lk3', attributes: { license_key: 'KEY-3', created_at: '2024-01-15T10:30:00.000000Z', updated_at: '2024-01-15T10:30:00.000000Z' } },
        ],
      }),
    ]);

    const keys = await client.getBulkLicenseKeys(['lk1', 'lk2', 'lk3']);
    expect(keys).toHaveLength(3);
    expect(keys[0]!.licenseKey).toBe('KEY-1');
    expect(keys[2]!.licenseKey).toBe('KEY-3');
  });
});

// =========================================================================
// Catalog Dictionaries
// =========================================================================

describe('Catalog Dictionaries', () => {
  test('getCategories', async () => {
    const client = createClient([
      jsonResponse({
        data: [
          { id: 'c1', attributes: { name: 'Action', parent_id: null, child_ids: [] } },
          { id: 'c2', attributes: { name: 'RPG', parent_id: null, child_ids: [] } },
        ],
        ...paginatedMeta(1, 15, 2),
      }),
    ]);

    const result = await client.getCategories();
    expect(result.data).toHaveLength(2);
  });

  test('getPublishers', async () => {
    const client = createClient([
      jsonResponse({
        data: [{ id: 'p1', attributes: { name: 'Publisher 1', website: null, about: null, created_at: '2024-01-01T00:00:00.000000Z', updated_at: '2024-06-01T00:00:00.000000Z' } }],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getPublishers();
    expect(result.data[0]!.name).toBe('Publisher 1');
  });

  test('getPlatforms', async () => {
    const client = createClient([
      jsonResponse({
        data: [{ id: 'pl1', attributes: { name: 'Steam', created_at: '2024-01-01T00:00:00.000000Z', updated_at: '2024-06-01T00:00:00.000000Z' } }],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getPlatforms();
    expect(result.data[0]!.name).toBe('Steam');
  });

  test('getDevelopers', async () => {
    const client = createClient([
      jsonResponse({
        data: [{ id: 'd1', attributes: { name: 'Dev Studio', website: null, about: null, created_at: '2024-01-01T00:00:00.000000Z', updated_at: '2024-06-01T00:00:00.000000Z' } }],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getDevelopers();
    expect(result.data[0]!.name).toBe('Dev Studio');
  });

  test('getFranchises', async () => {
    const client = createClient([
      jsonResponse({
        data: [{ id: 'f1', attributes: { name: 'Test Franchise', created_at: '2024-01-01T00:00:00.000000Z' } }],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getFranchises();
    expect(result.data[0]!.name).toBe('Test Franchise');
  });
});

// =========================================================================
// Includes (compound documents)
// =========================================================================

describe('Includes', () => {
  function createClientWithMock(responses: ConstructorParameters<typeof MockHttpClient>[0]) {
    const mock = new MockHttpClient(responses);
    return { client: new UcubixClient('test-api-key', 'https://ucubix.com/api/v1/', mock), mock };
  }

  const productAttributes = (name: string) => ({
    name, summary: null, description: null, release_date: null, type: 'Game', created_at: null, metadata: null,
  });

  const orderAttributes = (code = 'ORD-001') => ({
    code, external_reference: null, external_reference_attempt: null,
    status: 'pending', total_price: 100, srp: 100, estimated_cost: 80,
    items_count: 1, currency_code: 'USD', order_date: '2026-04-06T12:00:00.000000Z',
    approved_at: null, rejected_at: null, delivered_at: null,
    distribution_model: 'sale', rejection_note: null,
  });

  const orderItemAttributes = () => ({
    price: 100, country_code: 'SG', license_key_uuid: null, fulfilled_at: null,
    created_at: '2026-04-07T10:00:00.000000Z', updated_at: '2026-04-07T10:00:00.000000Z',
  });

  const media = (id: string) => ({
    type: 'media', id,
    attributes: { name: id, file_name: `${id}.jpg`, collection_name: 'photos', mime_type: 'image/jpeg', disk: 's3', size: 1, order_column: 1, url: `https://img/${id}.jpg`, created_at: null, updated_at: null },
  });

  test('getProduct with includes', async () => {
    const { client, mock } = createClientWithMock([
      jsonResponse({
        data: {
          id: 'prod-uuid', type: 'products', attributes: productAttributes('Test Game'),
          relationships: {
            categories: { data: [{ type: 'product-categories', id: 'cat1' }] },
            publishers: { data: [{ type: 'publishers', id: 'pub1' }] },
            photos: { data: [{ type: 'media', id: 'ph1' }, { type: 'media', id: 'ph2' }] },
            screenshots: { data: [] },
          },
        },
        included: [
          { type: 'product-categories', id: 'cat1', attributes: { name: 'Action', parent_id: null, child_ids: [] } },
          { type: 'publishers', id: 'pub1', attributes: { name: 'Pub', website: null, about: null, created_at: null, updated_at: null } },
          media('ph1'),
          media('ph2'),
        ],
      }),
    ]);

    const product = await client.getProduct('prod-uuid', ['categories', 'publishers', 'photos', 'screenshots']);

    expect(mock.requests[0]!.query.include).toBe('categories,publishers,photos,screenshots');
    expect(product.categories).toHaveLength(1);
    expect(product.categories![0]!.name).toBe('Action');
    expect(product.publishers![0]!.name).toBe('Pub');
    expect(product.photos!.map((p) => p.id)).toEqual(['ph1', 'ph2']);
    expect(product.screenshots).toEqual([]);
    // Not requested => key absent
    expect('developers' in product).toBe(false);
    expect(product.platforms).toBeUndefined();
  });

  test('getProduct without includes sends no include param', async () => {
    const { client, mock } = createClientWithMock([
      jsonResponse({ data: { id: 'prod-uuid', type: 'products', attributes: productAttributes('Test Game') } }),
    ]);

    const product = await client.getProduct('prod-uuid');

    expect(mock.requests[0]!.query).not.toHaveProperty('include');
    expect(product).not.toHaveProperty('categories');
  });

  test('getProducts with includes', async () => {
    const { client, mock } = createClientWithMock([
      jsonResponse({
        data: [
          { id: 'p1', type: 'products', attributes: productAttributes('A'), relationships: { platforms: { data: [{ type: 'product-platforms', id: 'pl1' }] } } },
          { id: 'p2', type: 'products', attributes: productAttributes('B'), relationships: { platforms: { data: [{ type: 'product-platforms', id: 'pl1' }] } } },
        ],
        included: [{ type: 'product-platforms', id: 'pl1', attributes: { name: 'Steam', created_at: null, updated_at: null } }],
        ...paginatedMeta(1, 15, 2),
      }),
    ]);

    const result = await client.getProducts({ search: 'x' }, 1, 15, null, ['platforms']);

    expect(mock.requests[0]!.query.include).toBe('platforms');
    expect(mock.requests[0]!.query['filter[search]']).toBe('x');
    expect(result.data[0]!.platforms![0]!.name).toBe('Steam');
    expect(result.data[1]!.platforms![0]!.name).toBe('Steam');
  });

  test('getOrder with order-items include', async () => {
    const { client, mock } = createClientWithMock([
      jsonResponse({
        data: {
          id: 'order-uuid', type: 'orders', attributes: orderAttributes(),
          relationships: { 'order-items': { data: [{ type: 'order-items', id: 'oi1' }, { type: 'order-items', id: 'oi2' }] } },
        },
        included: [
          { type: 'order-items', id: 'oi1', attributes: orderItemAttributes() },
          { type: 'order-items', id: 'oi2', attributes: orderItemAttributes() },
        ],
      }),
    ]);

    const order = await client.getOrder('order-uuid', ['order-items']);

    expect(mock.requests[0]!.query.include).toBe('order-items');
    expect(order.orderItems!.map((i) => i.id)).toEqual(['oi1', 'oi2']);
    expect(order.orderItems![0]).not.toHaveProperty('order');
  });

  test('getOrders with order-items include', async () => {
    const { client, mock } = createClientWithMock([
      jsonResponse({
        data: [
          { id: 'o1', type: 'orders', attributes: orderAttributes(), relationships: { 'order-items': { data: [{ type: 'order-items', id: 'oi1' }] } } },
        ],
        included: [{ type: 'order-items', id: 'oi1', attributes: orderItemAttributes() }],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getOrders({}, 1, 15, '-order_date', ['order-items']);

    expect(mock.requests[0]!.query.include).toBe('order-items');
    expect(result.data[0]!.orderItems![0]!.id).toBe('oi1');
  });

  test('getOrderItems with order include', async () => {
    const { client, mock } = createClientWithMock([
      jsonResponse({
        data: [
          { id: 'oi1', type: 'order-items', attributes: orderItemAttributes(), relationships: { order: { data: { type: 'orders', id: 'order-uuid' } } } },
        ],
        included: [{ type: 'orders', id: 'order-uuid', attributes: orderAttributes('ORD-777') }],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getOrderItems('order-uuid', 1, 15, ['order']);

    expect(mock.requests[0]!.query.include).toBe('order');
    expect(result.data[0]!.order!.code).toBe('ORD-777');
  });

  test('getAllOrderItems', async () => {
    const { client, mock } = createClientWithMock([
      jsonResponse({
        data: [
          { id: 'oi1', type: 'order-items', attributes: orderItemAttributes(), relationships: { order: { data: { type: 'orders', id: 'o1' } } } },
          { id: 'oi2', type: 'order-items', attributes: orderItemAttributes(), relationships: { order: { data: { type: 'orders', id: 'o2' } } } },
        ],
        included: [
          { type: 'orders', id: 'o1', attributes: orderAttributes('ORD-1') },
          { type: 'orders', id: 'o2', attributes: orderAttributes('ORD-2') },
        ],
        ...paginatedMeta(2, 50, 2, 2),
      }),
    ]);

    const result = await client.getAllOrderItems(2, 50, '-created_at', ['order']);

    expect(mock.requests[0]).toMatchObject({
      method: 'GET',
      endpoint: 'order-items',
      query: { 'page[number]': 2, 'page[size]': 50, sort: '-created_at', include: 'order' },
    });
    expect(result.data.map((i) => i.order!.code)).toEqual(['ORD-1', 'ORD-2']);
  });

  test('getOrderItem', async () => {
    const { client, mock } = createClientWithMock([
      jsonResponse({
        data: { id: 'oi1', type: 'order-items', attributes: orderItemAttributes(), relationships: { order: { data: { type: 'orders', id: 'o1' } } } },
        included: [{ type: 'orders', id: 'o1', attributes: orderAttributes('ORD-9') }],
      }),
    ]);

    const item = await client.getOrderItem('oi1', ['order']);

    expect(mock.requests[0]!.endpoint).toBe('order-items/oi1');
    expect(mock.requests[0]!.query.include).toBe('order');
    expect(item.id).toBe('oi1');
    expect(item.order!.code).toBe('ORD-9');
  });

  test('getOrderItem without include', async () => {
    const { client, mock } = createClientWithMock([
      jsonResponse({ data: { id: 'oi1', type: 'order-items', attributes: orderItemAttributes() } }),
    ]);

    const item = await client.getOrderItem('oi1');

    expect(mock.requests[0]!.query).not.toHaveProperty('include');
    expect(item.price).toBe(100);
    expect(item).not.toHaveProperty('order');
  });

  test('getOrderItem with order requested but empty yields null', async () => {
    const { client } = createClientWithMock([
      jsonResponse({ data: { id: 'oi1', type: 'order-items', attributes: orderItemAttributes(), relationships: { order: { data: null } } } }),
    ]);

    const item = await client.getOrderItem('oi1', ['order']);

    expect(item.order).toBeNull();
  });

  test('getCategories with includes resolves from primary data', async () => {
    // Per JSON:API, a resource already in primary data is not repeated in `included`.
    const { client, mock } = createClientWithMock([
      jsonResponse({
        data: [
          {
            id: 'c1', type: 'product-categories', attributes: { name: 'Action', parent_id: null, child_ids: ['c2', 'c3'] },
            relationships: {
              parent: { data: null },
              children: { data: [{ type: 'product-categories', id: 'c2' }, { type: 'product-categories', id: 'c3' }] },
            },
          },
          {
            id: 'c2', type: 'product-categories', attributes: { name: 'Shooter', parent_id: 'c1', child_ids: [] },
            relationships: { parent: { data: { type: 'product-categories', id: 'c1' } }, children: { data: [] } },
          },
        ],
        included: [{ type: 'product-categories', id: 'c3', attributes: { name: 'Platformer', parent_id: 'c1', child_ids: [] } }],
        ...paginatedMeta(1, 15, 2),
      }),
    ]);

    const result = await client.getCategories(1, 15, null, ['parent', 'children']);

    expect(mock.requests[0]!.query.include).toBe('parent,children');
    const [action, shooter] = result.data;
    expect(action!.parent).toBeNull();
    expect(action!.children!.map((c) => c.name)).toEqual(['Shooter', 'Platformer']);
    expect(shooter!.parent!.name).toBe('Action');
    expect(shooter!.children).toEqual([]);
  });

  test('getCategory', async () => {
    const { client, mock } = createClientWithMock([
      jsonResponse({
        data: {
          id: 'c2', type: 'product-categories', attributes: { name: 'Shooter', parent_id: 'c1', child_ids: ['c3'] },
          relationships: {
            parent: { data: { type: 'product-categories', id: 'c1' } },
            children: { data: [{ type: 'product-categories', id: 'c3' }] },
          },
        },
        included: [
          { type: 'product-categories', id: 'c1', attributes: { name: 'Action', parent_id: null, child_ids: ['c2'] } },
          { type: 'product-categories', id: 'c3', attributes: { name: 'Tactical', parent_id: 'c2', child_ids: [] } },
        ],
      }),
    ]);

    const category = await client.getCategory('c2', ['parent', 'children']);

    expect(mock.requests[0]!.endpoint).toBe('product-categories/c2');
    expect(mock.requests[0]!.query.include).toBe('parent,children');
    expect(category.name).toBe('Shooter');
    expect(category.parent!.name).toBe('Action');
    expect(category.children![0]!.name).toBe('Tactical');
  });

  test('getProductCategories with include', async () => {
    const { client, mock } = createClientWithMock([
      jsonResponse({
        data: [
          {
            id: 'c2', type: 'product-categories', attributes: { name: 'Shooter', parent_id: 'c1', child_ids: [] },
            relationships: { parent: { data: { type: 'product-categories', id: 'c1' } } },
          },
        ],
        included: [{ type: 'product-categories', id: 'c1', attributes: { name: 'Action', parent_id: null, child_ids: ['c2'] } }],
        ...paginatedMeta(),
      }),
    ]);

    const result = await client.getProductCategories('prod-uuid', 1, 15, ['parent']);

    expect(mock.requests[0]!.query.include).toBe('parent');
    expect(result.data[0]!.parent!.name).toBe('Action');
    expect(result.data[0]).not.toHaveProperty('children');
  });

  test('invalid include throws before any request', async () => {
    const { client, mock } = createClientWithMock([]);

    // @ts-expect-error 'order' is not a product include
    await expect(client.getProduct('prod-uuid', ['categories', 'order'])).rejects.toThrow('Invalid include(s): order');
    // @ts-expect-error 'products' is not an order include
    await expect(client.getOrders({}, 1, 15, '-order_date', ['products'])).rejects.toThrow('Invalid include(s): products');
    expect(mock.requests).toHaveLength(0);
  });

  test('include constants are exported', () => {
    expect(PRODUCT_INCLUDES).toContain('screenshots');
    expect(UcubixClient.ORDER_INCLUDES).toEqual(['order-items']);
    expect(UcubixClient.ORDER_ITEM_INCLUDES).toEqual(['order']);
    expect(UcubixClient.CATEGORY_INCLUDES).toEqual(['parent', 'children']);
  });
});

// =========================================================================
// Rate Limiting & Error Handling
// =========================================================================

describe('Rate Limiting & Error Handling', () => {
  test('rate limit headers extracted', async () => {
    const client = createClient([
      jsonResponse(
        { data: { organisation: { uuid: 'x', name: 'Test' }, summary: { currencies: 1, total_usd_equivalent: '500.00' }, credit_lines: [{ currency: 'USD', balance: '500.00' }] } },
        200,
        { 'X-RateLimit-Limit': '100', 'X-RateLimit-Remaining': '95' },
      ),
    ]);

    await client.getOrganisation();

    expect(client.getRateLimitLimit()).toBe(100);
    expect(client.getRateLimitRemaining()).toBe(95);
  });

  test('429 retry then success', async () => {
    const client = createClient([
      { statusCode: 429, headers: { 'Retry-After': '0' }, body: { message: 'Rate limited' } },
      jsonResponse({ data: { organisation: { uuid: 'x', name: 'Test' }, summary: { currencies: 1, total_usd_equivalent: '500.00' }, credit_lines: [{ currency: 'USD', balance: '500.00' }] } }),
    ]);

    const org = await client.getOrganisation();
    expect(org.name).toBe('Test');
  });

  test('429 retry exhaustion', async () => {
    const client = createClient([
      { statusCode: 429, headers: { 'Retry-After': '0' }, body: { message: 'Rate limited' } },
      { statusCode: 429, headers: { 'Retry-After': '0' }, body: { message: 'Rate limited' } },
      { statusCode: 429, headers: { 'Retry-After': '0' }, body: { message: 'Rate limited' } },
      { statusCode: 429, headers: { 'Retry-After': '0' }, body: { message: 'Rate limited' } },
    ]);

    await expect(client.getOrganisation()).rejects.toThrow(RateLimitError);
  });

  test('custom max retry', async () => {
    const client = createClient([
      { statusCode: 429, headers: { 'Retry-After': '0' }, body: { message: 'Rate limited' } },
      { statusCode: 429, headers: { 'Retry-After': '0' }, body: { message: 'Rate limited' } },
    ]);

    client.setMaxRetryOnRateLimit(1);
    expect(client.getMaxRetryOnRateLimit()).toBe(1);

    await expect(client.getOrganisation()).rejects.toThrow(RateLimitError);
  });

  test('429 Retry-After exceeding max wait throws without sleeping', async () => {
    const client = createClient([
      { statusCode: 429, headers: { 'Retry-After': '30' }, body: { message: 'Rate limited' } },
    ]);
    client.setMaxRateLimitWait(5);

    const start = Date.now();
    await expect(client.getOrganisation()).rejects.toMatchObject({ name: 'RateLimitError', retryAfter: 30 });
    expect(Date.now() - start).toBeLessThan(1000);
  });

  test('sliding window wait exceeding max wait throws without sleeping', async () => {
    const org = { data: { organisation: { uuid: 'x', name: 'Test' }, summary: { currencies: 1, total_usd_equivalent: '500.00' }, credit_lines: [{ currency: 'USD', balance: '500.00' }] } };
    const client = createClient([jsonResponse(org), jsonResponse(org)]);
    client.setRequestsPerMinute(1).setMaxRateLimitWait(5);

    await client.getOrganisation(); // fills the only slot

    const start = Date.now();
    const err = await client.getOrganisation().catch((e: unknown) => e); // would need ~60s
    expect(err).toBeInstanceOf(RateLimitError);
    expect((err as RateLimitError).retryAfter).toBeGreaterThan(5);
    expect(Date.now() - start).toBeLessThan(1000);
  });

  test('max rate limit wait defaults to 20s', () => {
    expect(createClient([]).getMaxRateLimitWait()).toBe(20);
  });

  test('401 throws AuthenticationError', async () => {
    const client = createClient([
      { statusCode: 401, body: { error: { message: 'Unauthorized' } } },
    ]);

    await expect(client.getOrganisation()).rejects.toThrow(AuthenticationError);
  });

  test('403 throws AuthenticationError', async () => {
    const client = createClient([
      { statusCode: 403, body: { message: 'Forbidden' } },
    ]);

    await expect(client.getOrganisation()).rejects.toThrow(AuthenticationError);
  });

  test('422 throws ValidationError', async () => {
    const client = createClient([
      { statusCode: 422, body: { message: 'Order creation failed', error: 'Pricing information not found', key: 'region' } },
    ]);

    await expect(client.createOrder('prod-uuid', 1, 'INVALID')).rejects.toThrow(ValidationError);
  });

  test('404 throws ApiError', async () => {
    const client = createClient([
      { statusCode: 404, body: { message: 'Not Found' } },
    ]);

    await expect(client.getOrder('non-existent-uuid')).rejects.toThrow(ApiError);
  });

  test('500 throws ApiError', async () => {
    const client = createClient([
      { statusCode: 500, body: { message: 'Internal Server Error' } },
    ]);

    await expect(client.getOrganisation()).rejects.toThrow(ApiError);
  });
});
