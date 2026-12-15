import { db } from '../config/db.js';
import { createHash } from 'node:crypto';
import { requestInput } from '../utils/requestValidation.js';
import { reportRange } from '../utils/commerceDates.js';
import creatorWorkflowModel from './creatorWorkflowModel.js';
import { nextSequence } from '../utils/sequence.js';

const problem = (status, message) => Object.assign(new Error(message), { status });
const userSelect = { id: true, name: true, email: true, role: true };
const saleKinds = ['SELL', 'SECOND_HAND'];
const baseListingSelect = {
  id: true,
  sku: true,
  product_name: true,
  about: true,
  price: true,
  stock: true,
  reserved_stock: true,
  status: true,
  image_one: true,
  image_two: true,
  image_three: true,
  additional_information: true,
};
const artListingSelect = { ...baseListingSelect, size: true, style: true };
const craftListingSelect = { ...baseListingSelect, Size: true, Material: true };

function toListing(productType, product) {
  if (!product) return null;
  const reservedStock = Number(product.reserved_stock || 0);
  const stock = Number(product.stock || 0);
  const info =
    product.additional_information && typeof product.additional_information === 'object'
      ? product.additional_information
      : {};
  const images =
    Array.isArray(info.images) && info.images.length
      ? info.images
      : [...new Set([product.image_one, product.image_two, product.image_three].filter(Boolean))];
  return {
    productType,
    productId: product.id,
    slug: String(product.id),
    publicPath: (productType === 'painting' ? '/paintings/' : '/crafts/') + product.id,
    title: product.product_name || '',
    about: product.about || '',
    price: product.price.toString(),
    stock,
    reservedStock,
    availableStock: Math.max(0, stock - reservedStock),
    size: productType === 'painting' ? product.size || '' : product.Size || '',
    material: productType === 'painting' ? product.style || '' : product.Material || '',
    condition: info.condition || '',
    ownershipNote: info.ownershipNote || '',
    images,
    active: Boolean(product.status),
  };
}

async function attachListings(rows) {
  const paintingIds = [];
  const craftIds = [];
  for (const row of rows) {
    const productId = Number(row?.payload?.publishedProductId);
    const productType = row?.payload?.publishedProductType;
    if (!productId) continue;
    if (productType === 'painting') paintingIds.push(productId);
    else if (productType === 'craft') craftIds.push(productId);
  }
  const [paintings, crafts] = await Promise.all([
    paintingIds.length
      ? db.artProduct.findMany({ where: { id: { in: paintingIds } }, select: artListingSelect })
      : [],
    craftIds.length
      ? db.craftProduct.findMany({ where: { id: { in: craftIds } }, select: craftListingSelect })
      : [],
  ]);
  const paintingMap = new Map(paintings.map((item) => [item.id, item]));
  const craftMap = new Map(crafts.map((item) => [item.id, item]));
  return rows.map((row) => {
    const productId = Number(row?.payload?.publishedProductId);
    const productType = row?.payload?.publishedProductType;
    const product =
      productType === 'painting'
        ? paintingMap.get(productId)
        : productType === 'craft'
          ? craftMap.get(productId)
          : null;
    return { ...row, listing: toListing(productType, product) };
  });
}

async function publishApprovedSale(tx, row, actorId) {
  const isPainting = row.categoryKind === 'painting';
  if ((!isPainting && row.categoryKind !== 'craft') || !row.categoryId)
    throw problem(409, 'Selected category is no longer available');
  const categoryTable = isPainting ? tx.artCategory : tx.craftCategory;
  const category = await categoryTable.findFirst({
    where: { id: row.categoryId, status: true },
  });
  if (!category) throw problem(409, 'Selected category is no longer available');

  const sku = 'REQ-' + row.id;
  const productTable = isPainting ? tx.artProduct : tx.craftProduct;
  const existingProduct = await productTable.findFirst({
    where: { vender_id: 1, sku },
  });
  if (existingProduct) {
    return { productType: row.categoryKind, product: existingProduct };
  }

  const images = Array.isArray(row.payload?.images) ? row.payload.images : [];
  if (!images.length) throw problem(409, 'Submitted artwork image is missing');

  const seller = await tx.user.findUnique({
    where: { id: row.userId },
    select: { name: true },
  });
  const stock = Number(row.payload?.quantity || 1);
  const additionalInfo = {
    sourceRequestId: row.id,
    sourceReference: row.reference,
    ownerUserId: row.userId,
    contactPhone: row.payload?.contactPhone || '',
    dimensions: row.payload?.size || '',
    condition:
      row.payload?.condition ||
      (row.typeSnapshot?.kind === 'SECOND_HAND' ? 'USED_GOOD' : 'NEW'),
    ...(row.payload?.ownershipNote ? { ownershipNote: row.payload.ownershipNote } : {}),
    images,
    sellerName: seller?.name || '',
  };

  const common = {
    vender_id: 1,
    product_name: row.title,
    artist_id: null,
    about: row.message,
    image_one: images[0],
    image_two: images[1] || images[0],
    image_three: images[2] || images[1] || images[0],
    stock,
    reserved_stock: 0,
    sku,
    price: row.payload.price,
    status: true,
    additional_information: additionalInfo,
  };

  const product = isPainting
    ? await tx.artProduct.create({
        data: {
          ...common,
          art_category_id: row.categoryId,
          style: row.payload?.material || category.category_name || 'Original artwork',
          size: row.payload?.size || 'Standard',
          year: String(new Date().getFullYear()),
          framming: 'Unframed',
          authenticity:
            row.typeSnapshot?.kind === 'SECOND_HAND'
              ? 'Pre-owned verified submission'
              : 'Submitted by seller',
          featured: false,
        },
      })
    : await tx.craftProduct.create({
        data: {
          ...common,
          category_id: row.categoryId,
          Material: row.payload?.material || 'Handcrafted',
          Size: row.payload?.size || 'Standard',
          made_in: 'India',
          made_by: seller?.name || 'Community seller',
        },
      });

  await tx.commerceEntry.create({
    data: {
      kind: 'STOCK_OPENING',
      account_id: 1,
      actor_id: actorId,
      product_type: row.categoryKind,
      product_id: product.id,
      quantity: stock,
      details: {
        before: 0,
        after: stock,
        reason: 'Approved customer request',
        requestId: row.id,
        customerUserId: row.userId,
      },
    },
  });

  return { productType: row.categoryKind, product };
}

export default function userRequestModel() {
  return {
    async options() {
      const [painting, craft, artists, vendorState] = await Promise.all([
        db.artCategory.findMany({
          where: { status: true },
          select: { id: true, category_name: true },
          orderBy: { category_name: 'asc' },
        }),
        db.craftCategory.findMany({
          where: { status: true },
          select: { id: true, category_name: true },
          orderBy: { category_name: 'asc' },
        }),
        db.artistProfile.findMany({
          where: { status: true },
          select: {
            id: true,
            artist_name: true,
            work_type: true,
            artForm: true,
            district_name: true,
            state_name: true,
          },
          orderBy: { artist_name: 'asc' },
        }),
        creatorWorkflowModel().getVendorState(),
      ]);
      const pendingIds = new Set((vendorState?.artistProfiles || []).map(Number));
      return {
        categories: { painting, craft },
        artists: artists.filter((artist) => !pendingIds.has(artist.id)),
      };
    },
    async submit(userId, typeId, body, clientKey) {
      // Only this key represents a retry. A new submission never inherits approval.
      const key = clientKey || null;
      return db.$transaction(async (tx) => {
        // Lock the authenticated user to serialize same-key concurrent retries.
        await tx.$queryRaw`SELECT id FROM User WHERE id = ${userId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM RequestType WHERE id = ${typeId} FOR UPDATE`;
        const type = await tx.requestType.findUnique({ where: { id: typeId } });
        if (!type) throw problem(404, 'Request type not found');
        const input = requestInput(body, type.kind, '0000-01-01');
        if (saleKinds.includes(type.kind)) {
          const savedPhone = await creatorWorkflowModel().getUserPhone(userId);
          const contactPhone = input.payload.contactPhone || savedPhone;
          if (!contactPhone) {
            throw problem(422, 'Enter a valid contact phone number before submitting a product.');
          }
          input.payload.contactPhone = contactPhone;
        }
        const hash = createHash('sha256')
          .update(JSON.stringify({ typeId, ...input }))
          .digest('hex');
        if (key) {
          const existing = await tx.userRequest.findUnique({
            where: { userId_clientKey: { userId, clientKey: key } },
          });
          if (existing) {
            if (existing.requestHash !== hash)
              throw problem(409, 'Idempotency-Key already used with a different request');
            const [withListing] = await attachListings([existing]);
            return { row: withListing, existing: true };
          }
        }
        if (!type.active) throw problem(409, 'This request type is disabled');
        if (
          type.kind === 'BOOK_ARTIST' &&
          input.payload.scheduledDate < reportRange({ period: 'today' }).from
        )
          throw problem(422, 'Booking date must be today or later (India time)');
        let category = null,
          artist = null;
        if (input.categoryId) {
          const table = input.categoryKind === 'painting' ? tx.artCategory : tx.craftCategory;
          category = await table.findFirst({ where: { id: input.categoryId, status: true } });
          if (!category) throw problem(422, 'Choose an active category matching categoryKind');
        }
        if (input.artistId) {
          artist = await tx.artistProfile.findFirst({
            where: { id: input.artistId, status: true },
          });
          if (!artist) throw problem(422, 'Artist is not available');
        }
        const maxReq = await tx.userRequest.aggregate({ _max: { id: true } });
        const reference = await nextSequence(
          tx,
          'userRequest',
          'KKK-REQ-',
          4,
          maxReq._max.id || 0,
        );
        const row = await tx.userRequest.create({
          data: {
            ...input,
            userId,
            typeId,
            reference,
            typeSnapshot: { code: type.code, name: type.name, kind: type.kind },
            payload: {
              ...input.payload,
              categoryName: category?.category_name || '',
              artistName: artist?.artist_name || '',
            },
            status: 'PENDING',
            version: 0,
            reviews: [],
            clientKey: key,
            requestHash: hash,
          },
        });
        return { row: { ...row, listing: null }, existing: false };
      });
    },
    async list(filters, page, limit = 10, userId = null) {
      const where = { ...filters, ...(userId === null ? {} : { userId }) };
      const [rows, total] = await Promise.all([
        db.userRequest.findMany({
          where,
          orderBy: { id: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          ...(userId === null ? { include: { user: { select: userSelect } } } : {}),
        }),
        db.userRequest.count({ where }),
      ]);
      return { rows: await attachListings(rows), total, page, limit };
    },
    async find(id, userId = null) {
      const row = await db.userRequest.findFirst({
        where: { id, ...(userId === null ? {} : { userId }) },
        ...(userId === null ? { include: { user: { select: userSelect } } } : {}),
      });
      if (!row) return null;
      const [withListing] = await attachListings([row]);
      return withListing;
    },
    async decide(id, status, note, version, actorId, userId = null) {
      if (!['APPROVED', 'REJECTED', 'CANCELLED'].includes(status))
        throw problem(422, 'Invalid request decision');
      if (userId === null && status === 'CANCELLED')
        throw problem(422, 'Admin decisions must approve or reject');
      return db.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT id FROM UserRequest WHERE id = ${id} FOR UPDATE`;
          const row = await tx.userRequest.findFirst({
            where: { id, ...(userId === null ? {} : { userId }) },
          });
          if (!row) throw problem(404, 'Request not found');
          if (row.version !== version || row.status !== 'PENDING')
            throw problem(409, 'Request already reviewed/changed; refresh before retrying');
          if (userId !== null && status !== 'CANCELLED')
            throw problem(403, 'Only admin can approve or reject');
          if (userId === null && actorId !== 1) throw problem(403, 'Superadmin access required');
          if (status === 'APPROVED' && row.typeSnapshot.kind === 'BOOK_ARTIST') {
            if (row.payload.scheduledDate < reportRange({ period: 'today' }).from)
              throw problem(409, 'Booking date has passed; request a new date');
            const artist = await tx.artistProfile.findFirst({
              where: { id: row.artistId, status: true },
            });
            if (!artist) throw problem(409, 'Artist is no longer available');
          }
          let published = null;
          if (status === 'APPROVED' && saleKinds.includes(row.typeSnapshot?.kind)) {
            published = await publishApprovedSale(tx, row, actorId);
          }
          const updated = await tx.userRequest.update({
            where: { id },
            data: {
              status,
              version: { increment: 1 },
              ...(published
                ? {
                    payload: {
                      ...(row.payload || {}),
                      publishedProductType: published.productType,
                      publishedProductId: published.product.id,
                    },
                  }
                : {}),
              reviews: [
                ...row.reviews,
                {
                  status,
                  note,
                  actorKind: userId === null ? 'admin' : 'user',
                  actorId,
                  at: new Date().toISOString(),
                },
              ],
            },
          });
          return {
            ...updated,
            listing: published ? toListing(published.productType, published.product) : null,
          };
        },
        { isolationLevel: 'ReadCommitted', timeout: 25000 },
      );
    },
    async updateListing(id, userId, input) {
      return db.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT id FROM UserRequest WHERE id = ${id} FOR UPDATE`;
          let row = await tx.userRequest.findFirst({ where: { id, userId } });
          if (!row) throw problem(404, 'Request not found');
          const kind = row.typeSnapshot?.kind;
          if (!saleKinds.includes(kind))
            throw problem(409, 'Only artwork sale requests can update listing details');
          if (row.status !== 'APPROVED')
            throw problem(409, 'Only approved artwork listings can be updated');

          if (input.condition !== undefined) {
            const allowed =
              kind === 'SECOND_HAND' ? ['USED_GOOD', 'USED_FAIR', 'RESTORED'] : ['NEW', 'HANDMADE'];
            if (!allowed.includes(input.condition))
              throw problem(422, 'Invalid condition for this request type');
          }

          let productType = row.payload?.publishedProductType;
          let productId = Number(row.payload?.publishedProductId || 0);
          if (!productId || !['painting', 'craft'].includes(productType)) {
            const published = await publishApprovedSale(tx, row, userId);
            productType = published.productType;
            productId = published.product.id;
            row = await tx.userRequest.update({
              where: { id: row.id },
              data: {
                payload: {
                  ...(row.payload || {}),
                  publishedProductType: productType,
                  publishedProductId: productId,
                },
              },
            });
          }

          const isPainting = productType === 'painting';
          if (isPainting) {
            await tx.$queryRaw`SELECT id FROM ArtProduct WHERE id = ${productId} FOR UPDATE`;
          } else {
            await tx.$queryRaw`SELECT id FROM CraftProduct WHERE id = ${productId} FOR UPDATE`;
          }
          const table = isPainting ? tx.artProduct : tx.craftProduct;
          const product = await table.findFirst({
            where: { id: productId, vender_id: 1, sku: 'REQ-' + row.id },
          });
          if (!product || Number(product.additional_information?.ownerUserId) !== userId)
            throw problem(404, 'Published listing not found');
          if (input.stock < Number(product.reserved_stock || 0))
            throw problem(
              409,
              `Stock cannot be lower than reserved order units (${product.reserved_stock} reserved)`,
            );

          const existingInfo =
            product.additional_information && typeof product.additional_information === 'object'
              ? product.additional_information
              : {};
          const nextInfo = {
            ...existingInfo,
            sourceRequestId: row.id,
            ownerUserId: userId,
            ...(input.condition !== undefined ? { condition: input.condition } : {}),
            ...(kind === 'SECOND_HAND' && input.ownershipNote !== undefined
              ? { ownershipNote: input.ownershipNote }
              : {}),
            ...(input.images !== undefined ? { images: input.images } : {}),
          };

          const productData = {
            price: input.price,
            stock: input.stock,
            ...(input.title !== undefined ? { product_name: input.title } : {}),
            ...(input.about !== undefined ? { about: input.about } : {}),
            ...(input.active !== undefined ? { status: input.active } : {}),
            ...(input.images !== undefined
              ? {
                  image_one: input.images[0],
                  image_two: input.images[1] || input.images[0],
                  image_three: input.images[2] || input.images[1] || input.images[0],
                }
              : {}),
            ...(isPainting
              ? {
                  ...(input.size !== undefined ? { size: input.size || 'Standard' } : {}),
                  ...(input.material !== undefined
                    ? { style: input.material || 'Original artwork' }
                    : {}),
                }
              : {
                  ...(input.size !== undefined ? { Size: input.size || 'Standard' } : {}),
                  ...(input.material !== undefined
                    ? { Material: input.material || 'Handcrafted' }
                    : {}),
                }),
            additional_information: nextInfo,
          };

          const updatedProduct = await table.update({
            where: { id: product.id },
            data: productData,
          });
          if (input.stock !== Number(product.stock)) {
            await tx.commerceEntry.create({
              data: {
                kind: 'STOCK_ADJUSTED',
                account_id: 1,
                product_type: productType,
                product_id: product.id,
                quantity: input.stock - Number(product.stock),
                details: {
                  before: Number(product.stock),
                  after: input.stock,
                  reason: 'Seller listing update',
                  requestId: row.id,
                  customerUserId: userId,
                },
              },
            });
          }

          return {
            ...row,
            listing: toListing(productType, updatedProduct),
          };
        },
        { isolationLevel: 'ReadCommitted', timeout: 25000 },
      );
    },
  };
}
