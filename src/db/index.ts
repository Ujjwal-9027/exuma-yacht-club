import { Binary, MongoClient, type Collection, type Db, type Document } from "mongodb";
import type {
  Inquiry,
  InquiryNote,
  InquiryStatus,
  OrderActivity,
  Order,
  PirateShipExportBatch,
  Product,
  SiteSettings,
} from "./schema";
import { reserveProductStock } from "./inventory";
import { getOrCreatePromise } from "./single-flight";

const globalForDb = globalThis as typeof globalThis & {
  __exumaMongoClient?: MongoClient;
  __exumaMongoDb?: Db;
  __exumaMongoDbPromise?: Promise<Db>;
};

type ProductImageDocument = Document & {
  _id: string;
  contentType: string;
  data: Binary;
  createdAt: Date;
};

function client(): MongoClient {
  const databaseUrl = process.env.MONGODB_URI;
  if (!databaseUrl) throw new Error("MONGODB_URI is required. Add it to .env.local and restart Next.js.");
  const mongoClient = globalForDb.__exumaMongoClient ?? new MongoClient(databaseUrl);
  globalForDb.__exumaMongoClient = mongoClient;
  return mongoClient;
}

async function connectDatabase(): Promise<Db> {
  const mongoClient = client();
  await mongoClient.connect();
  const database = mongoClient.db(process.env.MONGODB_DB ?? "exuma_yacht_club");
  await Promise.all([
    database.collection("products").createIndex({ slug: 1 }, { unique: true }),
    database.collection("orders").createIndex({ orderNumber: 1 }, { unique: true }),
    database.collection("order_activity").createIndex({ id: 1 }, { unique: true }),
    database.collection("order_activity").createIndex({ orderId: 1, createdAt: 1 }),
    database.collection("pirate_ship_exports").createIndex({ id: 1 }, { unique: true }),
    database.collection("pirate_ship_exports").createIndex({ exportedAt: -1 }),
    database.collection("settings").createIndex({ id: 1 }, { unique: true }),
    database.collection("inquiries").createIndex({ createdAt: -1, type: 1, status: 1 }),
    database.collection("rate_limits").createIndex({ resetAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
  return database;
}

async function database(): Promise<Db> {
  if (globalForDb.__exumaMongoDb) return globalForDb.__exumaMongoDb;
  return getOrCreatePromise(
    () => globalForDb.__exumaMongoDbPromise,
    (promise) => {
      globalForDb.__exumaMongoDbPromise = promise;
    },
    async () => {
      const connectedDatabase = await connectDatabase();
      globalForDb.__exumaMongoDb = connectedDatabase;
      return connectedDatabase;
    },
  );
}

async function collection<T extends Document>(name: string): Promise<Collection<T>> {
  return (await database()).collection<T>(name);
}

function stripMongoId<T>(document: T): T {
  const { _id: _ignored, ...withoutId } = document as T & { _id?: unknown };
  return withoutId as T;
}

async function nextId(name: string): Promise<number> {
  const result = await (await database()).collection<{ _id: string; value: number }>("counters").findOneAndUpdate(
    { _id: name },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: "after" },
  );
  return result!.value;
}

export type InquiryListFilters = {
  type?: string;
  search?: string;
  status?: InquiryStatus;
  from?: Date;
  to?: Date;
  skip?: number;
  limit?: number;
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeInquiry(inquiry: Inquiry): Inquiry {
  return {
    ...inquiry,
    status: inquiry.status ?? "new",
    readAt: inquiry.readAt ?? null,
    internalNotes: inquiry.internalNotes ?? [],
  };
}

function inquiryQuery(filters: InquiryListFilters): Record<string, unknown> {
  const query: Record<string, unknown> = {};
  const conditions: Record<string, unknown>[] = [];
  if (filters.type) query.type = filters.type;
  if (filters.search) {
    const expression = { $regex: escapeRegex(filters.search.slice(0, 120)), $options: "i" };
    conditions.push({ $or: [{ fullName: expression }, { email: expression }] });
  }
  if (filters.status) {
    conditions.push({
      $or: filters.status === "new"
        ? [{ status: "new" }, { status: { $exists: false } }]
        : [{ status: filters.status }],
    });
  }
  if (filters.from || filters.to) {
    query.createdAt = {
      ...(filters.from ? { $gte: filters.from } : {}),
      ...(filters.to ? { $lt: filters.to } : {}),
    };
  }
  if (conditions.length > 0) query.$and = conditions;
  return query;
}

export const db = {
  async ping() { await database(); },
  async getActiveProducts(): Promise<Product[]> {
    return collection<Product>("products").then((c) => c.find({
      active: true,
      status: { $nin: ["draft", "archived"] },
      $or: [
        { trackInventory: { $ne: true } },
        { stockQty: { $gt: 0 } },
        { outOfStockBehavior: "show" },
      ],
    }).sort({ sortOrder: 1, id: 1 }).toArray().then((products) => products.map(stripMongoId)));
  },
  async getProductBySlug(slug: string): Promise<Product | null> {
    return collection<Product>("products").then((c) => c.findOne({ slug }).then((product) => product ? stripMongoId(product) : null));
  },
  async getProductsBySlugs(slugs: string[]): Promise<Product[]> {
    return collection<Product>("products").then((c) => c.find({ slug: { $in: slugs } }).toArray().then((products) => products.map(stripMongoId)));
  },
  async reserveProductStock(slug: string, quantity: number, size?: string | null, color?: string | null): Promise<boolean> {
    return reserveProductStock(
      await collection<Product>("products"),
      slug,
      quantity,
      size,
      color,
    );
  },
  async releaseProductStock(slug: string, quantity: number, size?: string | null, color?: string | null): Promise<void> {
    const products = await collection<Product>("products");
    if (size || color) {
      const variant = await products.updateOne({ slug, variants: { $elemMatch: { size: size ?? null, color: color ?? null } } }, { $inc: { "variants.$.stockQty": quantity }, $set: { updatedAt: new Date() } });
      if (variant.matchedCount > 0) return;
    }
    await products.updateOne({ slug, trackInventory: true }, { $inc: { stockQty: quantity }, $set: { updatedAt: new Date() } });
  },
  async listProducts(search?: string): Promise<Product[]> {
    const normalizedSearch = search?.trim().slice(0, 120) ?? "";
    const filter = normalizedSearch
      ? (() => {
          const escaped = normalizedSearch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const conditions: Record<string, unknown>[] = [
            { name: { $regex: escaped, $options: "i" } },
            { slug: { $regex: escaped, $options: "i" } },
            { sku: { $regex: escaped, $options: "i" } },
          ];
          const priceValue = Number(normalizedSearch.replace(/[$,]/g, ""));
          if (Number.isFinite(priceValue) && priceValue >= 0) {
            const priceCents = Math.round(priceValue * 100);
            conditions.push(
              { priceCents },
              { salePriceCents: priceCents },
              { compareAtPriceCents: priceCents },
            );
          }
          return { $or: conditions };
        })()
      : {};
    return collection<Product>("products").then((c) => c.find(filter).sort({ sortOrder: 1, id: 1 }).toArray().then((products) => products.map(stripMongoId)));
  },
  async getProductById(id: number): Promise<Product | null> {
    return collection<Product>("products").then((c) => c.findOne({ id }).then((product) => product ? stripMongoId(product) : null));
  },
  async createProduct(input: Omit<Product, "id" | "createdAt" | "updatedAt">): Promise<Product> {
    const product = { ...input, id: await nextId("products"), createdAt: new Date(), updatedAt: new Date() };
    await (await collection<Product>("products")).insertOne(product);
    return product;
  },
  async updateProduct(id: number, input: Partial<Omit<Product, "id" | "createdAt">>): Promise<void> {
    await (await collection<Product>("products")).updateOne({ id }, { $set: { ...input, updatedAt: new Date() } });
  },
  async deleteProduct(id: number): Promise<"deleted" | "ordered" | "missing"> {
    const product = await db.getProductById(id);
    if (!product) return "missing";
    const usedByOrder = await (await collection<Order>("orders")).countDocuments({ "items.slug": product.slug });
    if (usedByOrder > 0) return "ordered";
    await (await collection<Product>("products")).deleteOne({ id });
    return "deleted";
  },
  async createInquiry(input: Omit<Inquiry, "id" | "createdAt" | "handled" | "status" | "readAt" | "internalNotes">): Promise<Inquiry> {
    const inquiry = { ...input, id: await nextId("inquiries"), handled: false, createdAt: new Date() };
    await (await collection<Inquiry>("inquiries")).insertOne(inquiry);
    return normalizeInquiry(inquiry);
  },
  async listInquiries(filters: InquiryListFilters = {}): Promise<Inquiry[]> {
    const cursor = await collection<Inquiry>("inquiries");
    return (await cursor
      .find(inquiryQuery(filters))
      .sort({ createdAt: -1 })
      .skip(Math.max(0, filters.skip ?? 0))
      .limit(Math.min(100, Math.max(1, filters.limit ?? 25)))
      .toArray()).map(normalizeInquiry);
  },
  async countInquiries(filters: Omit<InquiryListFilters, "skip" | "limit"> = {}): Promise<number> {
    return (await collection<Inquiry>("inquiries")).countDocuments(inquiryQuery(filters));
  },
  async getInquiryById(id: number): Promise<Inquiry | null> {
    const inquiry = await (await collection<Inquiry>("inquiries")).findOne({ id });
    return inquiry ? normalizeInquiry(inquiry) : null;
  },
  async setInquiryHandled(id: number, handled: boolean) {
    await (await collection<Inquiry>("inquiries")).updateOne(
      { id },
      { $set: { handled, status: handled ? "replied" : "new", updatedAt: new Date() } },
    );
  },
  async updateInquiryStatus(id: number, status: InquiryStatus): Promise<void> {
    const collectionRef = await collection<Inquiry>("inquiries");
    if (status === "new") {
      await collectionRef.updateOne(
        { id },
        {
          $set: {
            status,
            handled: false,
            updatedAt: new Date(),
          },
          $unset: { readAt: "" },
        },
      );
      return;
    }
    await collectionRef.updateOne(
      { id },
      {
        $set: {
          status,
          handled: status === "replied" || status === "archived",
          readAt: new Date(),
          updatedAt: new Date(),
        },
      },
    );
  },
  async markInquiryRead(id: number): Promise<void> {
    const collectionRef = await collection<Inquiry>("inquiries");
    await collectionRef.updateOne(
      { id },
      { $set: { readAt: new Date(), updatedAt: new Date() } },
    );
    await collectionRef.updateOne(
      { id, $or: [{ status: "new" }, { status: { $exists: false } }] },
      { $set: { status: "read" } },
    );
  },
  async addInquiryNote(id: number, note: InquiryNote): Promise<void> {
    await (await collection<Inquiry>("inquiries")).updateOne(
      { id },
      { $push: { internalNotes: note }, $set: { updatedAt: new Date() } },
    );
  },
  async recentInquiries(limit = 5): Promise<Inquiry[]> {
    return db.listInquiries({ limit });
  },
  async createOrder(input: Omit<Order, "id" | "createdAt">): Promise<Order> {
    const order = { ...input, id: await nextId("orders"), createdAt: new Date() };
    await (await collection<Order>("orders")).insertOne(order);
    return order;
  },
  async getOrderByNumber(orderNumber: string): Promise<Order | null> {
    return collection<Order>("orders").then((c) => c.findOne({ orderNumber }));
  },
  async getOrdersByEmail(email: string, limit = 50): Promise<Order[]> {
    const escapedEmail = escapeRegex(email.trim());
    return collection<Order>("orders").then((c) =>
      c
        .find({ email: { $regex: `^${escapedEmail}$`, $options: "i" } })
        .sort({ createdAt: -1 })
        .limit(Math.min(100, Math.max(1, limit)))
        .toArray(),
    );
  },
  async setOrderAccessCode(id: number, codeHash: string, expiresAt: Date): Promise<void> {
    await (await collection<Order>("orders")).updateOne(
      { id },
      {
        $set: {
          customerAccessCodeHash: codeHash,
          customerAccessCodeExpiresAt: expiresAt,
        },
      },
    );
  },
  async consumeOrderAccessCode(
    id: number,
    codeHash: string,
    now: Date,
    accessTokenHash: string,
  ): Promise<boolean> {
    const result = await (await collection<Order>("orders")).updateOne(
      {
        id,
        customerAccessCodeHash: codeHash,
        customerAccessCodeExpiresAt: { $gt: now },
      },
      {
        $set: { customerAccessTokenHash: accessTokenHash, updatedAt: now },
        $unset: {
          customerAccessCodeHash: "",
          customerAccessCodeExpiresAt: "",
        },
      },
    );
    return result.matchedCount > 0;
  },
  async consumeOrderLookupCode(id: number, codeHash: string, now: Date): Promise<boolean> {
    const result = await (await collection<Order>("orders")).updateOne(
      {
        id,
        customerAccessCodeHash: codeHash,
        customerAccessCodeExpiresAt: { $gt: now },
      },
      {
        $unset: {
          customerAccessCodeHash: "",
          customerAccessCodeExpiresAt: "",
        },
        $set: { updatedAt: now },
      },
    );
    return result.matchedCount > 0;
  },
  async listOrders(filters: { q?: string; status?: string; paymentStatus?: string; limit?: number } = {}): Promise<Order[]> {
    const query: Record<string, unknown> = {};
    if (filters.status) query.$or = [{ fulfillmentStatus: filters.status }, { status: filters.status }];
    if (filters.paymentStatus) query.paymentStatus = filters.paymentStatus;
    if (filters.q) {
      query.$and = [{ $or: [{ orderNumber: { $regex: filters.q, $options: "i" } }, { customerName: { $regex: filters.q, $options: "i" } }, { email: { $regex: filters.q, $options: "i" } }] }];
    }
    return collection<Order>("orders").then((c) => c.find(query).sort({ createdAt: -1 }).limit(Math.min(100, Math.max(1, filters.limit ?? 100))).toArray());
  },
  async getOrderById(id: number): Promise<Order | null> {
    return collection<Order>("orders").then((c) => c.findOne({ id }));
  },
  async listSalesReportOrders(start: Date, endExclusive: Date): Promise<Order[]> {
    return collection<Order>("orders").then((c) => c.find({
      paymentStatus: { $in: ["paid", "refunded", "partially_refunded"] },
      paymentDate: { $gte: start, $lt: endExclusive },
    }).sort({ paymentDate: 1, orderNumber: 1 }).toArray());
  },
  async listSalesReportRefunds(start: Date, endExclusive: Date): Promise<Order[]> {
    return collection<Order>("orders").then((c) => c.find({
      refundCents: { $gt: 0 },
      refundedAt: { $gte: start, $lt: endExclusive },
      paymentDate: { $lt: start },
    }).sort({ refundedAt: 1, orderNumber: 1 }).toArray());
  },
  async getOrdersByIds(ids: number[]): Promise<Order[]> {
    return collection<Order>("orders").then((c) =>
      c.find({ id: { $in: ids } }).toArray(),
    );
  },
  async listPirateShipEligibleOrders(): Promise<Order[]> {
    return collection<Order>("orders").then((c) =>
      c.find({
        paymentStatus: "paid",
        fulfillment: "ship",
        shippingMethodId: { $in: ["usps_ground", "usps_priority", "miami_local", "first_class_international"] },
        status: { $nin: ["cancelled", "refunded", "failed", "shipped", "delivered", "fulfilled"] },
        fulfillmentStatus: { $nin: ["cancelled", "refunded", "failed", "shipped", "delivered", "fulfilled"] },
        trackingNumber: { $in: [null, ""] },
      }).sort({ createdAt: 1 }).toArray(),
    );
  },
  async updateOrderShippingAddress(id: number, shippingAddress: Order["shippingAddress"]): Promise<boolean> {
    const result = await (await collection<Order>("orders")).updateOne(
      { id, fulfillment: "ship" },
      { $set: { shippingAddress, updatedAt: new Date() } },
    );
    return result.matchedCount === 1;
  },
  async recordPirateShipExport(
    batch: PirateShipExportBatch,
  ): Promise<void> {
    const orders = await collection<Order>("orders");
    const exportedAt = batch.exportedAt;
    const result = await orders.updateMany(
      { id: { $in: batch.orderIds } },
      {
        $set: { pirateShipLastExportedAt: exportedAt },
        $inc: { pirateShipExportCount: 1 },
      },
    );
    if (result.modifiedCount !== batch.orderIds.length) {
      throw new Error("Could not record Pirate Ship export history for every order.");
    }
    await (await collection<PirateShipExportBatch>("pirate_ship_exports")).insertOne(batch);
  },
  async addOrderActivity(
    activity: Omit<OrderActivity, "createdAt"> & { createdAt?: Date },
  ): Promise<void> {
    const createdAt = activity.createdAt ?? new Date();
    await (await collection<OrderActivity>("order_activity")).updateOne(
      { id: activity.id },
      { $setOnInsert: { ...activity, createdAt } },
      { upsert: true },
    );
  },
  async listOrderActivity(orderId: number): Promise<OrderActivity[]> {
    return (await collection<OrderActivity>("order_activity"))
      .find({ orderId })
      .sort({ createdAt: 1 })
      .toArray()
      .then((events) => events.map(stripMongoId));
  },
  async setOrderStatus(id: number, status: string, fields: Partial<Order> = {}) {
    await (await collection<Order>("orders")).updateOne({ id }, { $set: { status, fulfillmentStatus: status, ...fields, updatedAt: new Date() } });
  },
  async transitionOrderStatus(
    id: number,
    expectedStatus: string,
    expectedFulfillmentStatus: string | undefined,
    status: string,
    fields: Partial<Order> = {},
  ): Promise<boolean> {
    const filter: Document = { id, status: expectedStatus };
    filter.fulfillmentStatus = expectedFulfillmentStatus ?? { $exists: false };
    const result = await (await collection<Order>("orders")).updateOne(
      filter,
      { $set: { status, fulfillmentStatus: status, ...fields, updatedAt: new Date() } },
    );
    return result.modifiedCount === 1;
  },
  async markOrderPaid(orderNumber: string, fields: {
    paymentMethod?: string;
    paymentReference: string;
    amountPaidCents: number;
    paymentDate: Date;
  }): Promise<Order | null> {
    const orders = await collection<Order>("orders");
    const paymentMethod = fields.paymentMethod ?? "stripe";
    await orders.updateOne(
      { orderNumber, paymentStatus: { $ne: "paid" }, paymentMethod },
      { $set: {
        paymentStatus: "paid",
        inventoryReservationStatus: "committed",
        paymentReference: fields.paymentReference,
        amountPaidCents: fields.amountPaidCents,
        outstandingBalanceCents: 0,
        paymentDate: fields.paymentDate,
        updatedAt: new Date(),
      } },
    );
    const order = await orders.findOne({ orderNumber });
    if (!order) return null;
    if (order.paymentStatus !== "paid" || order.paymentMethod !== paymentMethod) {
      return stripMongoId(order);
    }
    await db.addOrderActivity({
      id: `payment-verified:${orderNumber}:${fields.paymentReference}`,
      orderId: order.id,
      orderNumber,
      kind: "payment_verified",
      description: `Payment verified by ${paymentMethod === "paypal" ? "PayPal" : "Stripe"}.`,
      actor: paymentMethod === "paypal" ? "PayPal" : "Stripe",
      createdAt: fields.paymentDate,
    });
    return stripMongoId(order);
  },
  async releaseOrderInventoryForPaymentFailure(
    orderNumber: string,
    paymentReference?: string,
  ): Promise<Order | null> {
    const orders = await collection<Order>("orders");
    const result = await orders.updateOne(
      {
        orderNumber,
        paymentMethod: "stripe",
        paymentStatus: { $ne: "paid" },
        inventoryReservationStatus: { $nin: ["released", "committed"] },
      },
      {
        $set: {
          paymentStatus: "failed",
          inventoryReservationStatus: "released",
          ...(paymentReference ? { paymentReference } : {}),
          updatedAt: new Date(),
        },
      },
    );
    const order = await orders.findOne({ orderNumber });
    if (!order) return null;
    if (result.modifiedCount === 1) {
      for (const item of order.items) {
        await db.releaseProductStock(item.slug, item.qty, item.size, item.color);
      }
      await db.addOrderActivity({
        id: `inventory-released:${orderNumber}`,
        orderId: order.id,
        orderNumber,
        kind: "payment_failed",
        description: "Reserved inventory was released after Stripe checkout was cancelled or expired.",
        actor: "System",
      });
    }
    return stripMongoId(order);
  },
  async restockCancelledOrder(orderNumber: string): Promise<Order | null> {
    const orders = await collection<Order>("orders");
    const result = await orders.updateOne(
      {
        orderNumber,
        fulfillmentStatus: "cancelled",
        inventoryReservationStatus: { $nin: ["released"] },
      },
      { $set: { inventoryReservationStatus: "released", updatedAt: new Date() } },
    );
    const order = await orders.findOne({ orderNumber });
    if (!order) return null;
    if (result.modifiedCount === 1) {
      for (const item of order.items) {
        await db.releaseProductStock(item.slug, item.qty, item.size, item.color);
      }
      await db.addOrderActivity({
        id: `inventory-restocked:${orderNumber}`,
        orderId: order.id,
        orderNumber,
        kind: "fulfillment_updated",
        description: "Inventory was restocked after the order was cancelled.",
        actor: "System",
      });
    }
    return stripMongoId(order);
  },
  async markOrderPaymentFailed(orderNumber: string, fields: {
    paymentMethod?: string;
    paymentReference?: string;
  } = {}): Promise<Order | null> {
    const orders = await collection<Order>("orders");
    const paymentMethod = fields.paymentMethod ?? "stripe";
    await orders.updateOne(
      { orderNumber, paymentStatus: { $nin: ["paid", "failed"] }, paymentMethod },
      { $set: {
        paymentStatus: "failed",
        ...(fields.paymentReference ? { paymentReference: fields.paymentReference } : {}),
        updatedAt: new Date(),
      } },
    );
    const order = await orders.findOne({ orderNumber });
    if (!order) return null;
    if (order.paymentStatus === "failed" && order.paymentMethod === paymentMethod) {
      await db.addOrderActivity({
        id: `payment-failed:${orderNumber}:${fields.paymentReference ?? "unknown"}`,
        orderId: order.id,
        orderNumber,
        kind: "payment_failed",
        description: `Payment was not completed with ${paymentMethod === "paypal" ? "PayPal" : "Stripe"}.`,
        actor: paymentMethod === "paypal" ? "PayPal" : "Stripe",
      });
    }
    return stripMongoId(order);
  },
  async claimCustomerConfirmation(orderNumber: string): Promise<boolean> {
    const now = new Date();
    const staleLease = new Date(now.getTime() - 10 * 60 * 1000);
    const result = await (await collection<Order>("orders")).updateOne(
      {
        orderNumber,
        customerConfirmationEmailSentAt: { $exists: false },
        $or: [
          { customerConfirmationEmailClaimedAt: { $exists: false } },
          { customerConfirmationEmailClaimedAt: { $lt: staleLease } },
        ],
      },
      { $set: { customerConfirmationEmailClaimedAt: now, updatedAt: now } },
    );
    return result.modifiedCount === 1;
  },
  async completeCustomerConfirmation(orderNumber: string): Promise<void> {
    await (await collection<Order>("orders")).updateOne(
      { orderNumber },
      { $set: { customerConfirmationEmailSentAt: new Date(), updatedAt: new Date() }, $unset: { customerConfirmationEmailClaimedAt: "" } },
    );
  },
  async releaseCustomerConfirmation(orderNumber: string): Promise<void> {
    await (await collection<Order>("orders")).updateOne(
      { orderNumber },
      { $unset: { customerConfirmationEmailClaimedAt: "" }, $set: { updatedAt: new Date() } },
    );
  },
  async claimAdminNotification(orderNumber: string): Promise<boolean> {
    const now = new Date();
    const staleLease = new Date(now.getTime() - 10 * 60 * 1000);
    const result = await (await collection<Order>("orders")).updateOne(
      {
        orderNumber,
        adminNotificationEmailSentAt: { $exists: false },
        $or: [
          { adminNotificationEmailClaimedAt: { $exists: false } },
          { adminNotificationEmailClaimedAt: { $lt: staleLease } },
        ],
      },
      { $set: { adminNotificationEmailClaimedAt: now, updatedAt: now } },
    );
    return result.modifiedCount === 1;
  },
  async completeAdminNotification(orderNumber: string): Promise<void> {
    await (await collection<Order>("orders")).updateOne(
      { orderNumber },
      { $set: { adminNotificationEmailSentAt: new Date(), updatedAt: new Date() }, $unset: { adminNotificationEmailClaimedAt: "" } },
    );
  },
  async releaseAdminNotification(orderNumber: string): Promise<void> {
    await (await collection<Order>("orders")).updateOne(
      { orderNumber },
      { $unset: { adminNotificationEmailClaimedAt: "" }, $set: { updatedAt: new Date() } },
    );
  },
  async getSiteSettings(): Promise<SiteSettings | null> {
    return collection<SiteSettings>("settings").then((c) => c.findOne({ id: "site" }));
  },
  async clearLegacyDeliveryLocationSettings(): Promise<void> {
    await (await collection<SiteSettings>("settings")).updateOne(
      { id: "site" },
      {
        $unset: {
          "shipping.localDeliveryOrigin": "",
          "shipping.localDeliveryOriginLat": "",
          "shipping.localDeliveryOriginLng": "",
          "shipping.localDeliveryRadiusMiles": "",
        },
      },
    );
  },
  async setSiteSettings(input: Omit<SiteSettings, "id" | "updatedAt">): Promise<void> {
    await (await collection<SiteSettings>("settings")).replaceOne(
      { id: "site" },
      { id: "site", ...input, updatedAt: new Date() },
      { upsert: true },
    );
  },
  async getAdminPasswordHash(): Promise<string | null> {
    const settings = await (await collection<SiteSettings>("settings")).findOne(
      { id: "site" },
      { projection: { adminPasswordHash: 1 } },
    );
    return settings?.adminPasswordHash ?? null;
  },
  async setAdminPasswordHash(adminPasswordHash: string): Promise<void> {
    await (await collection<SiteSettings>("settings")).updateOne(
      { id: "site" },
      { $set: { adminPasswordHash, updatedAt: new Date() } },
      { upsert: true },
    );
  },
  async dashboardStats() {
    const orders = collection<Order>("orders");
    const products = collection<Product>("products");
    const inquiries = collection<Inquiry>("inquiries");
    const [totalOrders, pendingOrders, readyOrders, paidOrders, cancelledOrders, refundedOrders, productCount, lowStockCount, newInquiries, unreadInquiries, sales] = await Promise.all([
      orders.then((c) => c.countDocuments()),
      orders.then((c) => c.countDocuments({ $or: [{ fulfillmentStatus: "processing" }, { fulfillmentStatus: "pending" }, { status: "pending" }] })),
      orders.then((c) => c.countDocuments({ $or: [{ fulfillmentStatus: "ready" }, { status: "ready" }] })),
      orders.then((c) => c.countDocuments({ paymentStatus: "paid" })),
      orders.then((c) => c.countDocuments({ $or: [{ fulfillmentStatus: "cancelled" }, { status: "cancelled" }] })),
      orders.then((c) => c.countDocuments({ paymentStatus: "refunded" })),
      products.then((c) => c.countDocuments()),
      products.then((c) => c.countDocuments({ trackInventory: true, stockQty: { $lte: 5 } })),
      inquiries.then((c) => c.countDocuments({ $or: [{ status: "new" }, { status: { $exists: false } }] })),
      inquiries.then((c) => c.countDocuments({ readAt: { $exists: false } })),
      orders.then((c) => c.aggregate<{ _id: null; total: number }>([
        { $match: { paymentStatus: "paid" } },
        { $group: { _id: null, total: { $sum: "$totalCents" } } },
      ]).toArray()),
    ]);
    return { totalOrders, pendingOrders, readyOrders, paidOrders, cancelledOrders, refundedOrders, productCount, lowStockCount, newInquiries, unreadInquiries, salesCents: sales[0]?.total ?? 0 };
  },
  async count(collectionName: "products" | "orders" | "inquiries", filter: Record<string, unknown> = {}) {
    return (await collection(collectionName)).countDocuments(filter);
  },
  async saveProductImage(id: string, contentType: string, data: Uint8Array): Promise<void> {
    const images = await collection<ProductImageDocument>("product_images");
    await images.insertOne({
      _id: id,
      contentType,
      data: new Binary(Buffer.from(data)),
      createdAt: new Date(),
    });
  },
  async getProductImage(id: string): Promise<{ contentType: string; data: Uint8Array } | null> {
    const image = await collection<ProductImageDocument>("product_images").then((images) =>
      images.findOne({ _id: id }),
    );
    return image ? { contentType: image.contentType, data: image.data.value() } : null;
  },
  async deleteProductImage(id: string): Promise<boolean> {
    const images = await collection<ProductImageDocument>("product_images");
    const result = await images.deleteOne({ _id: id });
    return result.deletedCount === 1;
  },
  async rateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
    const rates = await collection<{ key: string; count: number; resetAt: Date }>("rate_limits");
    const now = new Date();
    const current = await rates.findOne({ key });
    if (!current || current.resetAt <= now) {
      await rates.replaceOne({ key }, { key, count: 1, resetAt: new Date(Date.now() + windowMs) }, { upsert: true });
      return true;
    }
    if (current.count >= limit) return false;
    await rates.updateOne({ key }, { $inc: { count: 1 } });
    return true;
  },
};
