"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  ApiError: () => ApiError,
  AuthenticationError: () => AuthenticationError,
  CATEGORY_INCLUDES: () => CATEGORY_INCLUDES,
  DEFAULT_BASE_URL: () => DEFAULT_BASE_URL,
  ORDER_INCLUDES: () => ORDER_INCLUDES,
  ORDER_ITEM_INCLUDES: () => ORDER_ITEM_INCLUDES,
  OrderStatus: () => OrderStatus,
  PRODUCT_INCLUDES: () => PRODUCT_INCLUDES,
  RateLimitError: () => RateLimitError,
  SlidingWindowRateLimiter: () => SlidingWindowRateLimiter,
  UcubixClient: () => UcubixClient,
  VERSION: () => VERSION,
  ValidationError: () => ValidationError,
  getOrderStatus: () => getOrderStatus,
  hasLicenseKey: () => hasLicenseKey,
  hasMorePages: () => hasMorePages
});
module.exports = __toCommonJS(index_exports);

// src/exceptions/api-error.ts
var ApiError = class extends Error {
  constructor(message, statusCode = 0, errorKey = null, errorDetail = null) {
    super(message);
    this.statusCode = statusCode;
    this.errorKey = errorKey;
    this.errorDetail = errorDetail;
    this.name = "ApiError";
  }
  statusCode;
  errorKey;
  errorDetail;
};

// src/exceptions/authentication-error.ts
var AuthenticationError = class extends ApiError {
  constructor(message, statusCode) {
    super(message, statusCode);
    this.name = "AuthenticationError";
  }
};

// src/exceptions/rate-limit-error.ts
var RateLimitError = class extends ApiError {
  constructor(message = "Rate limit exceeded", retryAfter = null) {
    super(message, 429);
    this.retryAfter = retryAfter;
    this.name = "RateLimitError";
  }
  retryAfter;
};

// src/exceptions/validation-error.ts
var ValidationError = class extends ApiError {
  constructor(message = "Validation failed", field = null) {
    super(message, 422, field);
    this.field = field;
    this.name = "ValidationError";
  }
  field;
};

// src/rate-limit/sliding-window-rate-limiter.ts
var SlidingWindowRateLimiter = class {
  constructor(maxRequests = 100, windowSeconds = 60) {
    this.maxRequests = maxRequests;
    this.windowSeconds = windowSeconds;
  }
  maxRequests;
  windowSeconds;
  timestamps = [];
  /** Block until a request slot is available. Returns seconds waited. */
  async waitIfNeeded() {
    const waited = this.getWaitTime();
    if (waited > 0) {
      await new Promise((resolve) => setTimeout(resolve, waited * 1e3));
    }
    this.timestamps.push(Date.now());
    return waited;
  }
  /** Seconds waitIfNeeded() would block right now (0 if a slot is free). */
  getWaitTime() {
    this.pruneExpired();
    const excess = this.timestamps.length - this.maxRequests;
    if (excess < 0) return 0;
    const freesSlotAt = this.timestamps[excess] + this.windowSeconds * 1e3;
    return Math.max(0, freesSlotAt - Date.now() + 50) / 1e3;
  }
  canProceed() {
    this.pruneExpired();
    return this.timestamps.length < this.maxRequests;
  }
  remaining() {
    this.pruneExpired();
    return Math.max(0, this.maxRequests - this.timestamps.length);
  }
  adaptFromServerLimit(serverLimit) {
    if (serverLimit > this.maxRequests) {
      this.maxRequests = serverLimit;
    }
  }
  getMaxRequests() {
    return this.maxRequests;
  }
  setMaxRequests(maxRequests) {
    this.maxRequests = Math.max(1, maxRequests);
  }
  getWindowSeconds() {
    return this.windowSeconds;
  }
  reset() {
    this.timestamps = [];
  }
  pruneExpired() {
    const cutoff = Date.now() - this.windowSeconds * 1e3;
    this.timestamps = this.timestamps.filter((ts) => ts > cutoff);
  }
};

// src/ucubix-client.ts
var VERSION = "1.2.0";
var DEFAULT_BASE_URL = "https://ucubix.com/api/v1/";
var PRODUCT_FILTERS = ["search", "category", "publisher", "developer", "franchise", "platform"];
var ORDER_FILTERS = ["code", "external_reference"];
var PRODUCT_INCLUDES = ["categories", "publishers", "developers", "franchises", "platforms", "photos", "screenshots"];
var ORDER_INCLUDES = ["order-items"];
var ORDER_ITEM_INCLUDES = ["order"];
var CATEGORY_INCLUDES = ["parent", "children"];
function isHttpError(err) {
  return err instanceof Error && "statusCode" in err && typeof err.statusCode === "number";
}
var UcubixClient = class {
  static VERSION = VERSION;
  static DEFAULT_BASE_URL = DEFAULT_BASE_URL;
  static PRODUCT_INCLUDES = PRODUCT_INCLUDES;
  static ORDER_INCLUDES = ORDER_INCLUDES;
  static ORDER_ITEM_INCLUDES = ORDER_ITEM_INCLUDES;
  static CATEGORY_INCLUDES = CATEGORY_INCLUDES;
  apiKey;
  baseUrl;
  rateLimiter;
  httpClient;
  rateLimitRemaining = null;
  rateLimitLimit = null;
  maxRetryOnRateLimit = 3;
  maxRateLimitWait = 20;
  constructor(apiKey, baseUrl = DEFAULT_BASE_URL, httpClient = null) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.endsWith("/") ? baseUrl : baseUrl + "/";
    this.rateLimiter = new SlidingWindowRateLimiter(100, 60);
    this.httpClient = httpClient;
  }
  // =========================================================================
  // General Info
  // =========================================================================
  async getOrganisation() {
    const response = await this.doGet("info");
    const data = response.data;
    return {
      uuid: data.organisation.uuid,
      name: data.organisation.name,
      summary: {
        currencies: Number(data.summary.currencies),
        totalUsdEquivalent: data.summary.total_usd_equivalent
      },
      creditLines: data.credit_lines.map((cl) => ({
        currency: cl.currency,
        balance: cl.balance
      }))
    };
  }
  // =========================================================================
  // Products Catalog
  // =========================================================================
  async getProducts(filters = {}, page = 1, perPage = 15, sort = null, include = []) {
    this.validateFilters(filters, PRODUCT_FILTERS);
    const query = this.buildPaginationQuery(page, perPage, sort);
    this.applyFilters(query, filters);
    this.applyIncludes(query, include, PRODUCT_INCLUDES);
    const response = await this.doGet("products", query);
    const included = this.indexIncluded(response);
    return this.parsePaginatedResponse(response, (item) => this.parseProduct(item, include, included));
  }
  async getProduct(id, include = []) {
    const query = {};
    this.applyIncludes(query, include, PRODUCT_INCLUDES);
    const response = await this.doGet(`products/${id}`, query);
    return this.parseProduct(response.data, include, this.indexIncluded(response));
  }
  async getProductPhotos(id, page = 1, perPage = 15) {
    const query = this.buildPaginationQuery(page, perPage);
    const response = await this.doGet(`products/${id}/photos`, query);
    return this.parsePaginatedResponse(response, (item) => this.parseMedia(item));
  }
  async getProductScreenshots(id, page = 1, perPage = 15) {
    const query = this.buildPaginationQuery(page, perPage);
    const response = await this.doGet(`products/${id}/screenshots`, query);
    return this.parsePaginatedResponse(response, (item) => this.parseMedia(item));
  }
  async getProductCategories(id, page = 1, perPage = 15, include = []) {
    const query = this.buildPaginationQuery(page, perPage);
    this.applyIncludes(query, include, CATEGORY_INCLUDES);
    const response = await this.doGet(`products/${id}/categories`, query);
    const included = this.indexIncluded(response);
    return this.parsePaginatedResponse(response, (item) => this.parseCategory(item, include, included));
  }
  async getProductPublishers(id, page = 1, perPage = 15) {
    const query = this.buildPaginationQuery(page, perPage);
    const response = await this.doGet(`products/${id}/publishers`, query);
    return this.parsePaginatedResponse(response, (item) => this.parsePublisher(item));
  }
  async getProductPlatforms(id, page = 1, perPage = 15) {
    const query = this.buildPaginationQuery(page, perPage);
    const response = await this.doGet(`products/${id}/platforms`, query);
    return this.parsePaginatedResponse(response, (item) => this.parsePlatform(item));
  }
  async getProductFranchises(id, page = 1, perPage = 15) {
    const query = this.buildPaginationQuery(page, perPage);
    const response = await this.doGet(`products/${id}/franchises`, query);
    return this.parsePaginatedResponse(response, (item) => this.parseFranchise(item));
  }
  async getProductDevelopers(id, page = 1, perPage = 15) {
    const query = this.buildPaginationQuery(page, perPage);
    const response = await this.doGet(`products/${id}/developers`, query);
    return this.parsePaginatedResponse(response, (item) => this.parseDeveloper(item));
  }
  // =========================================================================
  // Orders
  // =========================================================================
  async getOrders(filters = {}, page = 1, perPage = 15, sort = "-order_date", include = []) {
    this.validateFilters(filters, ORDER_FILTERS);
    const query = this.buildPaginationQuery(page, perPage, sort);
    this.applyFilters(query, filters);
    this.applyIncludes(query, include, ORDER_INCLUDES);
    const response = await this.doGet("orders", query);
    const included = this.indexIncluded(response);
    return this.parsePaginatedResponse(response, (item) => this.parseOrder(item, include, included));
  }
  async getOrder(id, include = []) {
    const query = {};
    this.applyIncludes(query, include, ORDER_INCLUDES);
    const response = await this.doGet(`orders/${id}`, query);
    return this.parseOrder(response.data, include, this.indexIncluded(response));
  }
  async getOrderItems(orderId, page = 1, perPage = 15, include = []) {
    const query = this.buildPaginationQuery(page, perPage);
    this.applyIncludes(query, include, ORDER_ITEM_INCLUDES);
    const response = await this.doGet(`orders/${orderId}/order-items`, query);
    const included = this.indexIncluded(response);
    return this.parsePaginatedResponse(response, (item) => this.parseOrderItem(item, include, included));
  }
  /**
   * Order items across all orders of the organisation.
   * @param sort id, created_at, updated_at, fulfilled_at (prefix with - for descending)
   */
  async getAllOrderItems(page = 1, perPage = 15, sort = null, include = []) {
    const query = this.buildPaginationQuery(page, perPage, sort);
    this.applyIncludes(query, include, ORDER_ITEM_INCLUDES);
    const response = await this.doGet("order-items", query);
    const included = this.indexIncluded(response);
    return this.parsePaginatedResponse(response, (item) => this.parseOrderItem(item, include, included));
  }
  async getOrderItem(id, include = []) {
    const query = {};
    this.applyIncludes(query, include, ORDER_ITEM_INCLUDES);
    const response = await this.doGet(`order-items/${id}`, query);
    return this.parseOrderItem(response.data, include, this.indexIncluded(response));
  }
  async createOrder(productUuid, quantity, regionCode, countryCode = null, externalReference = null) {
    const body = {
      product_uuid: productUuid,
      quantity,
      region_code: regionCode
    };
    if (countryCode !== null) {
      body.country_code = countryCode;
    }
    if (externalReference !== null) {
      body.external_reference = externalReference;
    }
    const response = await this.doPost("orders", body);
    return this.parseCustomOrderResponse(response.data.order);
  }
  async updateOrder(id, quantity) {
    const response = await this.doPatch(`orders/${id}`, { quantity });
    return this.parseCustomOrderResponse(response.data.order);
  }
  async cancelOrder(id) {
    await this.doDelete(`orders/${id}/cancel`);
    return true;
  }
  // =========================================================================
  // License Keys
  // =========================================================================
  async getLicenseKey(id) {
    const response = await this.doGet(`license-key/${id}`);
    return this.parseLicenseKey(response.data);
  }
  async getBulkLicenseKeys(ids) {
    const response = await this.doPost("license-key", ids);
    return response.data.map((item) => this.parseLicenseKey(item));
  }
  // =========================================================================
  // Catalog Dictionaries
  // =========================================================================
  async getCategories(page = 1, perPage = 15, sort = null, include = []) {
    const query = this.buildPaginationQuery(page, perPage, sort);
    this.applyIncludes(query, include, CATEGORY_INCLUDES);
    const response = await this.doGet("product-categories", query);
    const included = this.indexIncluded(response);
    return this.parsePaginatedResponse(response, (item) => this.parseCategory(item, include, included));
  }
  async getCategory(id, include = []) {
    const query = {};
    this.applyIncludes(query, include, CATEGORY_INCLUDES);
    const response = await this.doGet(`product-categories/${id}`, query);
    return this.parseCategory(response.data, include, this.indexIncluded(response));
  }
  async getPublishers(page = 1, perPage = 15, sort = null) {
    const query = this.buildPaginationQuery(page, perPage, sort);
    const response = await this.doGet("publishers", query);
    return this.parsePaginatedResponse(response, (item) => this.parsePublisher(item));
  }
  async getPlatforms(page = 1, perPage = 15, sort = null) {
    const query = this.buildPaginationQuery(page, perPage, sort);
    const response = await this.doGet("product-platforms", query);
    return this.parsePaginatedResponse(response, (item) => this.parsePlatform(item));
  }
  async getDevelopers(page = 1, perPage = 15, sort = null) {
    const query = this.buildPaginationQuery(page, perPage, sort);
    const response = await this.doGet("developers", query);
    return this.parsePaginatedResponse(response, (item) => this.parseDeveloper(item));
  }
  async getFranchises(page = 1, perPage = 15, sort = null) {
    const query = this.buildPaginationQuery(page, perPage, sort);
    const response = await this.doGet("franchises", query);
    return this.parsePaginatedResponse(response, (item) => this.parseFranchise(item));
  }
  // =========================================================================
  // Configuration
  // =========================================================================
  setMaxRetryOnRateLimit(max) {
    this.maxRetryOnRateLimit = max;
    return this;
  }
  getMaxRetryOnRateLimit() {
    return this.maxRetryOnRateLimit;
  }
  /**
   * Max total seconds to wait per request (client-side throttle + 429 Retry-After sleeps). null = no limit.
   * If the next wait would exceed it, RateLimitError is thrown immediately instead of sleeping.
   */
  setMaxRateLimitWait(seconds) {
    this.maxRateLimitWait = seconds;
    return this;
  }
  getMaxRateLimitWait() {
    return this.maxRateLimitWait;
  }
  getRateLimitRemaining() {
    return this.rateLimitRemaining;
  }
  getRateLimitLimit() {
    return this.rateLimitLimit;
  }
  canMakeRequest() {
    if (this.rateLimitRemaining === null) return true;
    return this.rateLimitRemaining > 0;
  }
  getRequestsPerMinute() {
    return this.rateLimiter.getMaxRequests();
  }
  setRequestsPerMinute(rpm) {
    this.rateLimiter.setMaxRequests(rpm <= 0 ? Number.MAX_SAFE_INTEGER : rpm);
    return this;
  }
  getRateLimiter() {
    return this.rateLimiter;
  }
  getRateLimitState() {
    return { limit: this.rateLimitLimit, remaining: this.rateLimitRemaining };
  }
  setRateLimitState(state) {
    this.rateLimitLimit = state.limit ?? null;
    this.rateLimitRemaining = state.remaining ?? null;
    return this;
  }
  // =========================================================================
  // Response parsers
  // =========================================================================
  parseProduct(data, include = [], included = /* @__PURE__ */ new Map()) {
    const a = data.attributes;
    const pricing = [];
    if (a.regional_pricing) {
      for (const region of a.regional_pricing) {
        pricing.push({
          regionCode: region.region_code,
          resellerWsp: Number(region.reseller_wsp),
          countries: region.countries.map(
            (c) => ({
              countryName: c.country_name,
              countryCode: c.country_code,
              price: c.price !== null ? Number(c.price) : null,
              estimatedCost: c.estimated_cost != null ? Number(c.estimated_cost) : null,
              currencyCode: c.currency_code,
              isPromotion: c.is_promotion,
              originalPrice: c.original_price !== null ? Number(c.original_price) : null,
              promotionName: c.promotion_name,
              promotionEndDate: c.promotion_end_date,
              canBeOrdered: c.can_be_ordered,
              inStock: c.in_stock
            })
          )
        });
      }
    }
    let metadata = null;
    if (a.metadata != null) {
      const sysReq = a.metadata.system_requirements ?? null;
      const steamdb = a.metadata.steamdb ?? null;
      metadata = {
        minimum: sysReq ? (sysReq.minimum ?? []).map((item) => ({ parameter: item.parameter, value: item.value })) : [],
        recommended: sysReq ? (sysReq.recommended ?? []).map((item) => ({ parameter: item.parameter, value: item.value })) : [],
        steamdb: steamdb ? { id: steamdb.id, type: steamdb.type, url: steamdb.url } : null
      };
    }
    const product = {
      id: data.id,
      name: a.name,
      summary: a.summary,
      description: a.description,
      releaseDate: a.release_date,
      type: a.type,
      createdAt: a.created_at,
      regionalPricing: pricing,
      metadata
    };
    return this.attachRelations(product, {
      categories: this.resolveToMany(data, "categories", include, included, (r) => this.parseCategory(r)),
      publishers: this.resolveToMany(data, "publishers", include, included, (r) => this.parsePublisher(r)),
      developers: this.resolveToMany(data, "developers", include, included, (r) => this.parseDeveloper(r)),
      franchises: this.resolveToMany(data, "franchises", include, included, (r) => this.parseFranchise(r)),
      platforms: this.resolveToMany(data, "platforms", include, included, (r) => this.parsePlatform(r)),
      photos: this.resolveToMany(data, "photos", include, included, (r) => this.parseMedia(r)),
      screenshots: this.resolveToMany(data, "screenshots", include, included, (r) => this.parseMedia(r))
    });
  }
  parseOrder(data, include = [], included = /* @__PURE__ */ new Map()) {
    const a = data.attributes;
    const order = {
      id: data.id,
      code: a.code,
      externalReference: a.external_reference,
      externalReferenceAttempt: a.external_reference_attempt,
      status: a.status,
      totalPrice: Number(a.total_price),
      srp: Number(a.srp),
      estimatedCost: a.estimated_cost !== null ? Number(a.estimated_cost) : null,
      itemsCount: Number(a.items_count),
      currencyCode: a.currency_code,
      orderDate: a.order_date,
      approvedAt: a.approved_at,
      rejectedAt: a.rejected_at,
      deliveredAt: a.delivered_at,
      distributionModel: a.distribution_model,
      rejectionNote: a.rejection_note
    };
    return this.attachRelations(order, {
      orderItems: this.resolveToMany(data, "order-items", include, included, (r) => this.parseOrderItem(r))
    });
  }
  parseCustomOrderResponse(o) {
    return {
      id: o.uuid,
      code: o.code ?? "",
      externalReference: o.external_reference ?? null,
      externalReferenceAttempt: o.external_reference_attempt ?? null,
      status: o.status,
      totalPrice: Number(o.total_price),
      srp: Number(o.srp),
      estimatedCost: o.estimated_cost != null ? Number(o.estimated_cost) : null,
      itemsCount: Number(o.items_count ?? o.quantity ?? 0),
      currencyCode: o.currency_code,
      orderDate: o.date ?? o.order_date ?? "",
      approvedAt: o.approved_at ?? null,
      rejectedAt: o.rejected_at ?? null,
      deliveredAt: o.delivered_at ?? null,
      distributionModel: o.distribution_model ?? null,
      rejectionNote: o.rejection_note ?? null
    };
  }
  parseOrderItem(data, include = [], included = /* @__PURE__ */ new Map()) {
    const a = data.attributes;
    const item = {
      id: data.id,
      price: Number(a.price),
      countryCode: a.country_code,
      licenseKeyUuid: a.license_key_uuid,
      fulfilledAt: a.fulfilled_at,
      createdAt: a.created_at,
      updatedAt: a.updated_at
    };
    return this.attachRelations(item, {
      order: this.resolveToOne(data, "order", include, included, (r) => this.parseOrder(r))
    });
  }
  parseLicenseKey(data) {
    const a = data.attributes;
    return { id: data.id, licenseKey: a.license_key, createdAt: a.created_at, updatedAt: a.updated_at };
  }
  parseMedia(data) {
    const a = data.attributes;
    return {
      id: data.id,
      name: a.name,
      fileName: a.file_name,
      collectionName: a.collection_name,
      mimeType: a.mime_type,
      disk: a.disk,
      size: Number(a.size),
      orderColumn: a.order_column !== null ? Number(a.order_column) : null,
      url: a.url,
      createdAt: a.created_at,
      updatedAt: a.updated_at
    };
  }
  parseCategory(data, include = [], included = /* @__PURE__ */ new Map()) {
    const a = data.attributes;
    const category = { id: data.id, name: a.name, parentId: a.parent_id, childIds: a.child_ids };
    return this.attachRelations(category, {
      parent: this.resolveToOne(data, "parent", include, included, (r) => this.parseCategory(r)),
      children: this.resolveToMany(data, "children", include, included, (r) => this.parseCategory(r))
    });
  }
  parsePublisher(data) {
    const a = data.attributes;
    return { id: data.id, name: a.name, website: a.website, about: a.about, createdAt: a.created_at, updatedAt: a.updated_at };
  }
  parseDeveloper(data) {
    const a = data.attributes;
    return { id: data.id, name: a.name, website: a.website, about: a.about, createdAt: a.created_at, updatedAt: a.updated_at };
  }
  parsePlatform(data) {
    const a = data.attributes;
    return { id: data.id, name: a.name, createdAt: a.created_at, updatedAt: a.updated_at };
  }
  parseFranchise(data) {
    const a = data.attributes;
    return { id: data.id, name: a.name, createdAt: a.created_at };
  }
  // =========================================================================
  // Compound documents (?include=)
  // =========================================================================
  /**
   * Index every resource object in the document by "type:id".
   *
   * Primary data is indexed too: per JSON:API, a resource that already appears in
   * `data` is not repeated in `included` (e.g. a category whose parent is on the same page).
   */
  indexIncluded(response) {
    const primary = response.data == null ? [] : Array.isArray(response.data) ? response.data : [response.data];
    const index = /* @__PURE__ */ new Map();
    for (const resource of [...primary, ...response.included ?? []]) {
      if (resource?.type == null || resource?.id == null) continue;
      const key = `${resource.type}:${resource.id}`;
      if (!index.has(key)) index.set(key, resource);
    }
    return index;
  }
  /** Returns undefined when the relationship was not requested. */
  resolveToMany(data, relationship, include, included, parser) {
    if (!include.includes(relationship)) return void 0;
    const identifiers = data.relationships?.[relationship]?.data ?? [];
    const resources = [];
    for (const identifier of identifiers) {
      const resource = included.get(`${identifier.type}:${identifier.id}`);
      if (resource !== void 0) resources.push(parser(resource));
    }
    return resources;
  }
  /** Returns undefined when the relationship was not requested, null when it is empty. */
  resolveToOne(data, relationship, include, included, parser) {
    if (!include.includes(relationship)) return void 0;
    const identifier = data.relationships?.[relationship]?.data ?? null;
    if (identifier === null) return null;
    const resource = included.get(`${identifier.type}:${identifier.id}`);
    return resource !== void 0 ? parser(resource) : null;
  }
  /** Adds only the relations that were requested, so unrequested keys stay absent. */
  attachRelations(target, relations) {
    const result = { ...target };
    for (const [key, value] of Object.entries(relations)) {
      if (value !== void 0) result[key] = value;
    }
    return result;
  }
  parsePaginatedResponse(response, mapper) {
    const meta = response.meta.page;
    const links = response.links;
    return {
      data: response.data.map(mapper),
      currentPage: Number(meta.currentPage),
      perPage: Number(meta.perPage),
      total: Number(meta.total),
      lastPage: Number(meta.lastPage),
      firstPageUrl: links.first,
      lastPageUrl: links.last,
      nextPageUrl: links.next ?? null,
      prevPageUrl: links.prev ?? null
    };
  }
  // =========================================================================
  // HTTP layer
  // =========================================================================
  async doGet(endpoint, query = {}) {
    return this.executeWithRateLimitRetry("GET", endpoint, { query });
  }
  async doPost(endpoint, body = {}) {
    return this.executeWithRateLimitRetry("POST", endpoint, { body });
  }
  async doPatch(endpoint, body = {}) {
    return this.executeWithRateLimitRetry("PATCH", endpoint, { body });
  }
  async doDelete(endpoint) {
    return this.executeWithRateLimitRetry("DELETE", endpoint);
  }
  async executeWithRateLimitRetry(method, endpoint, options = {}) {
    let attempts = 0;
    let waited = 0;
    while (true) {
      const limiterWait = this.rateLimiter.getWaitTime();
      if (this.maxRateLimitWait !== null && waited + limiterWait > this.maxRateLimitWait) {
        throw new RateLimitError(
          `Client-side rate limit wait of ${limiterWait.toFixed(1)}s plus ${waited.toFixed(1)}s already waited exceeds max wait of ${this.maxRateLimitWait}s`,
          Math.ceil(limiterWait)
        );
      }
      waited += await this.rateLimiter.waitIfNeeded();
      try {
        const response = await this.makeRequest(method, endpoint, options);
        this.extractRateLimitHeaders(response.headers);
        if (!response.body || response.body.length === 0) {
          return {};
        }
        return JSON.parse(response.body);
      } catch (err) {
        if (isHttpError(err)) {
          this.extractRateLimitHeaders(err.headers ?? {});
          if (err.statusCode === 429) {
            attempts++;
            if (attempts > this.maxRetryOnRateLimit) {
              const retryAfter2 = this.parseRetryAfter(err.headers ?? {});
              throw new RateLimitError(
                `Rate limit exceeded after ${this.maxRetryOnRateLimit} retries`,
                retryAfter2
              );
            }
            const retryAfter = this.parseRetryAfter(err.headers ?? {}) ?? 1;
            if (this.maxRateLimitWait !== null && waited + retryAfter > this.maxRateLimitWait) {
              throw new RateLimitError(
                `Rate limit exceeded; Retry-After ${retryAfter}s plus ${waited.toFixed(1)}s already waited exceeds max wait of ${this.maxRateLimitWait}s`,
                retryAfter
              );
            }
            await new Promise((resolve) => setTimeout(resolve, retryAfter * 1e3));
            waited += retryAfter;
            continue;
          }
          this.throwApiError(err.statusCode, err.body);
        }
        throw new ApiError(err instanceof Error ? `HTTP request failed: ${err.message}` : "HTTP request failed", 0);
      }
    }
  }
  async makeRequest(method, endpoint, options = {}) {
    if (this.httpClient) {
      return this.httpClient.request(method, endpoint, options);
    }
    const url = new URL(endpoint, this.baseUrl);
    if (options.query) {
      for (const [key, value] of Object.entries(options.query)) {
        url.searchParams.set(key, String(value));
      }
    }
    const headers = {
      Accept: "application/vnd.api+json",
      Authorization: `Bearer ${this.apiKey}`,
      "User-Agent": `UcubixNodeClient/${VERSION}`,
      "Content-Type": "application/json"
    };
    const fetchOptions = {
      method,
      headers,
      signal: AbortSignal.timeout(3e4)
    };
    if (options.body && (method === "POST" || method === "PATCH" || method === "PUT")) {
      fetchOptions.body = JSON.stringify(options.body);
    }
    const res = await fetch(url.toString(), fetchOptions);
    const body = await res.text();
    const responseHeaders = {};
    res.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });
    if (!res.ok) {
      const error = new Error(`HTTP ${res.status}`);
      error.statusCode = res.status;
      error.headers = responseHeaders;
      error.body = body;
      throw error;
    }
    return { statusCode: res.status, headers: responseHeaders, body };
  }
  extractRateLimitHeaders(headers) {
    const limit = headers["x-ratelimit-limit"] ?? headers["X-RateLimit-Limit"];
    const remaining = headers["x-ratelimit-remaining"] ?? headers["X-RateLimit-Remaining"];
    if (limit) {
      this.rateLimitLimit = Number(limit);
      this.rateLimiter.adaptFromServerLimit(this.rateLimitLimit);
    }
    if (remaining) {
      this.rateLimitRemaining = Number(remaining);
    }
  }
  parseRetryAfter(headers) {
    const header = headers["retry-after"] ?? headers["Retry-After"];
    return header ? Number(header) : null;
  }
  throwApiError(statusCode, rawBody) {
    let body;
    try {
      body = JSON.parse(rawBody);
    } catch {
      body = {};
    }
    let message;
    let errorKey = null;
    let errorDetail = null;
    if (body.errors && Array.isArray(body.errors)) {
      const firstError = body.errors[0] ?? {};
      message = firstError.detail ?? firstError.title ?? "API request failed";
      errorKey = firstError.source?.pointer ?? null;
      errorDetail = message;
    } else {
      const error = body.error ?? {};
      if (typeof error === "object" && error !== null) {
        message = error.message ?? body.message ?? "API request failed";
        errorDetail = error.detail ?? null;
      } else {
        message = body.message ?? (typeof error === "string" ? error : "API request failed");
        errorDetail = typeof error === "string" ? error : null;
      }
      errorKey = body.key ?? null;
    }
    switch (statusCode) {
      case 401:
      case 403:
        throw new AuthenticationError(message, statusCode);
      case 422:
        throw new ValidationError(message, errorKey);
      default:
        throw new ApiError(message, statusCode, errorKey, errorDetail);
    }
  }
  validateFilters(filters, allowed) {
    const invalid = Object.keys(filters).filter((k) => !allowed.includes(k));
    if (invalid.length > 0) {
      throw new Error(`Invalid filter(s): ${invalid.join(", ")}. Allowed: ${allowed.join(", ")}`);
    }
  }
  applyIncludes(query, include, allowed) {
    if (include.length === 0) return;
    const invalid = include.filter((i) => !allowed.includes(i));
    if (invalid.length > 0) {
      throw new Error(`Invalid include(s): ${invalid.join(", ")}. Allowed: ${allowed.join(", ")}`);
    }
    query.include = [...new Set(include)].join(",");
  }
  applyFilters(query, filters) {
    for (const [key, value] of Object.entries(filters)) {
      query[`filter[${key}]`] = String(value);
    }
  }
  buildPaginationQuery(page = 1, perPage = 15, sort = null) {
    const query = {
      "page[number]": page,
      "page[size]": perPage
    };
    if (sort !== null) {
      query.sort = sort;
    }
    return query;
  }
};

// src/enums/order-status.ts
var OrderStatus = {
  NEW: "new",
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
  FULFILLED: "fulfilled",
  DELIVERED: "delivered",
  CANCELLED: "cancelled"
};

// src/dto/order.ts
function getOrderStatus(order) {
  const values = Object.values(OrderStatus);
  if (!values.includes(order.status)) {
    throw new Error(`Unknown order status: ${order.status}`);
  }
  return order.status;
}

// src/dto/order-item.ts
function hasLicenseKey(item) {
  return item.licenseKeyUuid !== null;
}

// src/dto/paginated-response.ts
function hasMorePages(response) {
  return response.currentPage < response.lastPage;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ApiError,
  AuthenticationError,
  CATEGORY_INCLUDES,
  DEFAULT_BASE_URL,
  ORDER_INCLUDES,
  ORDER_ITEM_INCLUDES,
  OrderStatus,
  PRODUCT_INCLUDES,
  RateLimitError,
  SlidingWindowRateLimiter,
  UcubixClient,
  VERSION,
  ValidationError,
  getOrderStatus,
  hasLicenseKey,
  hasMorePages
});
//# sourceMappingURL=index.cjs.map