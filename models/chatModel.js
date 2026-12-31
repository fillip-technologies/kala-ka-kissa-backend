import { db } from '../config/db.js';

function previewText(text = '') {
  return String(text || '').trim().replace(/\s+/g, ' ').slice(0, 180);
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export default function chatModel() {
  async function attachUnreadCounts(threads, isUnreadWhere) {
    if (!threads.length) return [];
    const ids = threads.map((t) => t.id);
    const groups = await db.chatMessage.groupBy({
      by: ['threadId'],
      where: {
        threadId: { in: ids },
        isRead: false,
        ...isUnreadWhere,
      },
      _count: { _all: true },
    });
    const map = new Map(groups.map((g) => [g.threadId, g._count._all]));
    return threads.map((t) => ({ ...t, unreadCount: map.get(t.id) || 0 }));
  }

  async function enrichThreadsWithProductMeta(threads) {
    if (!threads.length) return [];
    const paintingIds = [...new Set(threads.filter((t) => t.kind === 'PRODUCT' && t.productType === 'painting' && t.productId).map((t) => t.productId))];
    const craftIds = [...new Set(threads.filter((t) => t.kind === 'PRODUCT' && t.productType === 'craft' && t.productId).map((t) => t.productId))];

    const [paintings, crafts] = await Promise.all([
      paintingIds.length
        ? db.artProduct.findMany({
            where: { id: { in: paintingIds } },
            select: {
              id: true,
              product_name: true,
              price: true,
              size: true,
              style: true,
              year: true,
              framming: true,
              authenticity: true,
              about: true,
              additional_information: true,
              image_one: true,
              stock: true,
              art_category: { select: { category_name: true } },
              artist: { select: { artist_name: true, district_name: true, state_name: true } },
            },
          })
        : [],
      craftIds.length
        ? db.craftProduct.findMany({
            where: { id: { in: craftIds } },
            select: {
              id: true,
              product_name: true,
              price: true,
              Size: true,
              Material: true,
              made_by: true,
              made_in: true,
              about: true,
              additional_information: true,
              image_one: true,
              stock: true,
              category: { select: { category_name: true } },
            },
          })
        : [],
    ]);

    const pMap = new Map(
      paintings.map((p) => [
        p.id,
        {
          type: 'painting',
          id: p.id,
          title: p.product_name,
          image: p.image_one || '',
          price: Number(p.price),
          size: p.size || '',
          medium: p.style || '',
          year: p.year || '',
          framing: p.framming || '',
          authenticity: p.authenticity || '',
          about: p.about || '',
          story: typeof p.additional_information?.story === 'string' ? p.additional_information.story : '',
          category: p.art_category?.category_name || 'Painting',
          artist: p.artist?.artist_name || '',
          origin: [p.artist?.district_name, p.artist?.state_name].filter(Boolean).join(', '),
          stock: p.stock,
          url: `/paintings/${p.id}`,
        },
      ]),
    );
    const cMap = new Map(
      crafts.map((c) => [
        c.id,
        {
          type: 'craft',
          id: c.id,
          title: c.product_name,
          image: c.image_one || '',
          price: Number(c.price),
          size: c.Size || '',
          medium: c.Material || '',
          about: c.about || '',
          category: c.category?.category_name || 'Craft',
          artist: c.made_by || '',
          origin: c.made_in || '',
          care: Array.isArray(c.additional_information?.care) ? c.additional_information.care.slice(0, 3) : [],
          stock: c.stock,
          url: `/crafts/${c.id}`,
        },
      ]),
    );

    return threads.map((t) => {
      if (t.kind !== 'PRODUCT' || !t.productId) return t;
      const meta = t.productType === 'craft' ? cMap.get(t.productId) : pMap.get(t.productId);
      return meta ? { ...t, productMeta: meta, productImage: t.productImage || meta.image } : t;
    });
  }

  return {
    async getOrCreateProductThread(user, { productType, productId }) {
      const type = String(productType || '').toLowerCase() === 'craft' ? 'craft' : 'painting';
      const id = Number(productId);
      if (!Number.isSafeInteger(id) || id <= 0) throw httpError(400, 'Invalid product id');

      const product =
        type === 'craft'
          ? await db.craftProduct.findFirst({ where: { id, status: true } })
          : await db.artProduct.findFirst({ where: { id, status: true } });

      if (!product) throw httpError(404, 'Product not found');

      const sellerAdminId = Number(product.vender_id || 1);
      const seller = await db.admin.findUnique({ where: { id: sellerAdminId }, select: { id: true, username: true } });
      const resolvedSellerId = seller ? seller.id : 1;
      const sellerName = seller ? seller.username : 'Kala Ka Kissa';

      const existing = await db.chatThread.findFirst({
        where: {
          kind: 'PRODUCT',
          productType: type,
          productId: id,
          buyerUserId: user.id,
        },
      });
      if (existing) {
        const [enriched] = await enrichThreadsWithProductMeta([existing]);
        return enriched;
      }

      const created = await db.chatThread.create({
        data: {
          kind: 'PRODUCT',
          productType: type,
          productId: id,
          productTitle: product.product_name,
          productImage: product.image_one || '',
          buyerUserId: user.id,
          buyerName: user.name || user.email || `User #${user.id}`,
          sellerAdminId: resolvedSellerId,
          sellerName,
          lastMessageText: '',
          lastMessageAt: new Date(),
        },
      });
      const [enriched] = await enrichThreadsWithProductMeta([created]);
      return enriched;
    },

    async getOrCreateVendorAdminThread(vendorAccount) {
      if (vendorAccount.id === 1) throw httpError(400, 'Superadmin already oversees all vendor chats.');
      const existing = await db.chatThread.findFirst({
        where: { kind: 'VENDOR_ADMIN', vendorAdminId: vendorAccount.id },
      });
      if (existing) return existing;
      return db.chatThread.create({
        data: {
          kind: 'VENDOR_ADMIN',
          vendorAdminId: vendorAccount.id,
          vendorName: vendorAccount.username || `Vendor #${vendorAccount.id}`,
          sellerAdminId: 1,
          sellerName: 'Superadmin',
          lastMessageText: '',
          lastMessageAt: new Date(),
        },
      });
    },

    async listUserThreads(userId) {
      const threads = await db.chatThread.findMany({
        where: { kind: 'PRODUCT', buyerUserId: userId },
        orderBy: { lastMessageAt: 'desc' },
        take: 100,
      });
      const withUnread = await attachUnreadCounts(threads, { senderType: { not: 'USER' } });
      return enrichThreadsWithProductMeta(withUnread);
    },

    async listAdminThreads(account, filterKind = 'all') {
      const isSuperadmin = account.id === 1;
      const where = {};
      if (isSuperadmin) {
        if (filterKind === 'product') where.kind = 'PRODUCT';
        else if (filterKind === 'vendor_admin') where.kind = 'VENDOR_ADMIN';
      } else {
        if (filterKind === 'vendor_admin') {
          where.kind = 'VENDOR_ADMIN';
          where.vendorAdminId = account.id;
        } else if (filterKind === 'product') {
          where.kind = 'PRODUCT';
          where.sellerAdminId = account.id;
        } else {
          where.OR = [
            { kind: 'PRODUCT', sellerAdminId: account.id },
            { kind: 'VENDOR_ADMIN', vendorAdminId: account.id },
          ];
        }
      }

      const threads = await db.chatThread.findMany({
        where,
        orderBy: { lastMessageAt: 'desc' },
        take: 200,
      });

      const unreadWhere = isSuperadmin
        ? { senderType: { not: 'ADMIN' } }
        : { senderType: { not: 'VENDOR' } };

      const withUnread = await attachUnreadCounts(threads, unreadWhere);
      return enrichThreadsWithProductMeta(withUnread);
    },

    async findThreadForUser(threadId, userId) {
      const id = Number(threadId);
      if (!Number.isSafeInteger(id) || id <= 0) return null;
      const thread = await db.chatThread.findFirst({ where: { id, kind: 'PRODUCT', buyerUserId: userId } });
      if (!thread) return null;
      const [enriched] = await enrichThreadsWithProductMeta([thread]);
      return enriched;
    },

    async findThreadForAdmin(threadId, account) {
      const id = Number(threadId);
      if (!Number.isSafeInteger(id) || id <= 0) return null;
      const thread = await db.chatThread.findUnique({ where: { id } });
      if (!thread) return null;
      if (account.id === 1 || (thread.kind === 'PRODUCT' && thread.sellerAdminId === account.id) || (thread.kind === 'VENDOR_ADMIN' && thread.vendorAdminId === account.id)) {
        const [enriched] = await enrichThreadsWithProductMeta([thread]);
        return enriched;
      }
      return null;
    },

    async getMessages(threadId) {
      return db.chatMessage.findMany({
        where: { threadId: Number(threadId) },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: 500,
      });
    },

    async addMessage(thread, sender, bodyText) {
      const body = String(bodyText || '').trim();
      if (!body) throw httpError(400, 'Message cannot be empty.');
      if (body.length > 4000) throw httpError(400, 'Message is too long (max 4000 characters).');

      const message = await db.$transaction(async (tx) => {
        const created = await tx.chatMessage.create({
          data: {
            threadId: thread.id,
            senderType: sender.type, // 'USER' | 'VENDOR' | 'ADMIN'
            senderId: sender.id,
            senderName: sender.name,
            body,
            isRead: false,
          },
        });
        await tx.chatThread.update({
          where: { id: thread.id },
          data: {
            lastMessageText: previewText(body),
            lastMessageAt: created.createdAt,
          },
        });
        return created;
      });
      return message;
    },

    async markRead(thread, readerType) {
      const unread = await db.chatMessage.findMany({
        where: {
          threadId: thread.id,
          isRead: false,
          senderType: { not: readerType },
        },
        select: { id: true },
      });
      if (!unread.length) return { messageIds: [], readAt: null };
      const messageIds = unread.map((m) => m.id);
      const readAt = new Date();
      await db.chatMessage.updateMany({
        where: { id: { in: messageIds } },
        data: { isRead: true, readAt },
      });
      async function enrichThreadsWithProductMeta(threads) {
    if (!threads.length) return [];
    const paintingIds = [...new Set(threads.filter((t) => t.kind === 'PRODUCT' && t.productType === 'painting' && t.productId).map((t) => t.productId))];
    const craftIds = [...new Set(threads.filter((t) => t.kind === 'PRODUCT' && t.productType === 'craft' && t.productId).map((t) => t.productId))];

    const [paintings, crafts] = await Promise.all([
      paintingIds.length
        ? db.artProduct.findMany({
            where: { id: { in: paintingIds } },
            select: {
              id: true,
              product_name: true,
              price: true,
              size: true,
              style: true,
              year: true,
              framming: true,
              authenticity: true,
              about: true,
              additional_information: true,
              image_one: true,
              stock: true,
              art_category: { select: { category_name: true } },
              artist: { select: { artist_name: true, district_name: true, state_name: true } },
            },
          })
        : [],
      craftIds.length
        ? db.craftProduct.findMany({
            where: { id: { in: craftIds } },
            select: {
              id: true,
              product_name: true,
              price: true,
              Size: true,
              Material: true,
              made_by: true,
              made_in: true,
              about: true,
              additional_information: true,
              image_one: true,
              stock: true,
              category: { select: { category_name: true } },
            },
          })
        : [],
    ]);

    const pMap = new Map(
      paintings.map((p) => [
        p.id,
        {
          type: 'painting',
          id: p.id,
          title: p.product_name,
          image: p.image_one || '',
          price: Number(p.price),
          size: p.size || '',
          medium: p.style || '',
          year: p.year || '',
          framing: p.framming || '',
          authenticity: p.authenticity || '',
          about: p.about || '',
          story: typeof p.additional_information?.story === 'string' ? p.additional_information.story : '',
          category: p.art_category?.category_name || 'Painting',
          artist: p.artist?.artist_name || '',
          origin: [p.artist?.district_name, p.artist?.state_name].filter(Boolean).join(', '),
          stock: p.stock,
          url: `/paintings/${p.id}`,
        },
      ]),
    );
    const cMap = new Map(
      crafts.map((c) => [
        c.id,
        {
          type: 'craft',
          id: c.id,
          title: c.product_name,
          image: c.image_one || '',
          price: Number(c.price),
          size: c.Size || '',
          medium: c.Material || '',
          about: c.about || '',
          category: c.category?.category_name || 'Craft',
          artist: c.made_by || '',
          origin: c.made_in || '',
          care: Array.isArray(c.additional_information?.care) ? c.additional_information.care.slice(0, 3) : [],
          stock: c.stock,
          url: `/crafts/${c.id}`,
        },
      ]),
    );

    return threads.map((t) => {
      if (t.kind !== 'PRODUCT' || !t.productId) return t;
      const meta = t.productType === 'craft' ? cMap.get(t.productId) : pMap.get(t.productId);
      return meta ? { ...t, productMeta: meta, productImage: t.productImage || meta.image } : t;
    });
  }

  return { messageIds, readAt };
    },

    async countUserUnread(userId) {
      return db.chatMessage.count({
        where: {
          isRead: false,
          senderType: { not: 'USER' },
          thread: { kind: 'PRODUCT', buyerUserId: userId },
        },
      });
    },

    async countAdminUnread(account) {
      if (account.id === 1) {
        return db.chatMessage.count({
          where: { isRead: false, senderType: { not: 'ADMIN' } },
        });
      }
      return db.chatMessage.count({
        where: {
          isRead: false,
          senderType: { not: 'VENDOR' },
          thread: {
            OR: [
              { kind: 'PRODUCT', sellerAdminId: account.id },
              { kind: 'VENDOR_ADMIN', vendorAdminId: account.id },
            ],
          },
        },
      });
    },
  };
}
