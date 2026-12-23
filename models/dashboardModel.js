import { db } from '../config/db.js';
import creatorWorkflowModel from './creatorWorkflowModel.js';
import { paise, rupees } from '../utils/commercePricing.js';
import { activityKey, activityPage, activityPageSize, cursorWhere, displayReference } from '../utils/dashboard.js';

const dateValue = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
const indiaDate = value => new Date(Date.parse(value) + 330 * 60000).toISOString().slice(0, 10);
const datedLink = (path, date) => `${path}?period=custom&from=${indiaDate(date)}&to=${indiaDate(date)}`;
const row = (kind, id, date, values) => ({ key: activityKey(kind, id), kind, date: dateValue(date), ...values });
const inRange = (date, range) => date && Date.parse(date) >= range.start.getTime() && Date.parse(date) < range.end.getTime();

export default function dashboardModel() {
  return {
    async countsForAccount(accountId) {
      const where = accountId === 1 ? {} : { vender_id: accountId };
      const [categories, paintings, crafts, artists, activePaintings, activeCrafts] = await Promise.all([
        db.artCategory.count({ where }), db.artProduct.count({ where }), db.craftProduct.count({ where }),
        db.artistProfile.count({ where }), db.artProduct.count({ where: { ...where, status: true } }),
        db.craftProduct.count({ where: { ...where, status: true } }),
      ]);
      return { categories, products: paintings + crafts, paintings, crafts, artists, activeProducts: activePaintings + activeCrafts };
    },

    async overview(account, { range, type, cursor }) {
      const superadmin = account.id === 1;
      const state = await creatorWorkflowModel().dashboardState();
      const ownKyc = state.vendorKyc[String(account.id)];
      const [linkedUser, profiles] = superadmin ? [null, []] : await Promise.all([
        db.user.findFirst({ where: { email: account.email }, select: { id: true } }),
        db.artistProfile.findMany({ where: { vender_id: account.id }, select: { id: true } }),
      ]);
      const userId = linkedUser?.id || ownKyc?.linkedUserId || null;
      const requestScope = superadmin ? {} : { OR: [
        { artistId: { in: profiles.map(profile => profile.id) } }, ...(userId ? [{ userId }] : []),
      ] };
      const orderScope = superadmin ? {} : { items: { some: { vendor_id: account.id } } };
      const vendorScope = superadmin ? { id: { not: 1 } } : { id: account.id };
      const dated = field => ({ [field]: { gte: range.start, lt: range.end } });
      const orderWhere = { ...orderScope, ...dated('order_date') };
      const requestWhere = { ...requestScope, ...dated('createdAt') };
      const vendorWhere = { ...vendorScope, ...dated('createdAt') };
      const kycRows = Object.values(state.vendorKyc).filter(kyc => superadmin || Number(kyc.adminId) === account.id);
      const profileRows = Object.values(state.roleRequests).filter(item => superadmin || (userId && Number(item.userId) === Number(userId)));
      const legacyContent = new Map(state.creatorSubmissions.filter(item => !/^KKK-CRT-\d+$/.test(item.reference || ''))
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id))
        .map((item, index) => [item.id, index + 1]));
      const contentRows = state.creatorSubmissions.map(item => ({ ...item,
        dashboardSerial: /^KKK-CRT-\d+$/.test(item.reference || '') ? Number(item.reference.split('-').at(-1)) : legacyContent.get(item.id),
      }))
        .filter(item => superadmin || (userId && Number(item.userId) === Number(userId)));
      const memoryRows = [
        ...kycRows.filter(kyc => kyc.status !== 'NOT_SUBMITTED').map(kyc => row('kyc', kyc.adminId, kyc.submittedAt || kyc.createdAt, {
          reference: displayReference('KYC', kyc.adminId), title: 'KYC verification', name: kyc.fullName || kyc.username,
          status: kyc.status, note: kyc.companyName || '', updatedAt: kyc.updatedAt,
          url: superadmin ? `/users?tab=kyc&adminId=${kyc.adminId}` : null,
        })),
        ...profileRows.map(item => row('profile', item.userId, item.createdAt, {
          reference: displayReference('ROLE', item.userId), title: `Profile switch to ${item.requestedRole}`,
          name: item.userName, status: item.status, note: item.requestedRole, url: superadmin ? '/users?tab=switches' : null,
        })),
        ...contentRows.map(item => row('content', item.dashboardSerial, item.createdAt, {
          reference: displayReference('CRT', item.dashboardSerial, item.reference), title: item.title,
          name: item.userName, status: item.status, note: String(item.kind || 'Content').replaceAll('_', ' '),
          url: superadmin ? `/creator-submissions?status=${item.status}` : null,
        })),
      ].filter(item => item.date);
      const [orderCount, requestCount, vendorCount, enquiryCount, pendingRequests, unpaidOrders, fulfillment, applications, submissions, orders, requests, vendors, enquiries] = await Promise.all([
        db.order.count({ where: orderWhere }), db.userRequest.count({ where: requestWhere }), db.admin.count({ where: vendorWhere }),
        superadmin ? db.enquiry.count({ where: dated('createdAt') }) : 0,
        db.userRequest.count({ where: { ...requestScope, status: 'PENDING' } }),
        db.order.count({ where: { ...orderScope, order_status: 'PENDING_PAYMENT', payment_status: 'PENDING' } }),
        db.order.count({ where: { payment_status: 'SUCCESS', inventory_state: 'COMMITTED',
          order_status: { in: ['CONFIRMED', 'PROCESSING', 'PARTIALLY_SHIPPED', 'SHIPPED', 'PARTIALLY_DELIVERED'] }, items: { some: {
          ...(!superadmin ? { vendor_id: account.id } : {}), product_type: { not: 'event' }, status: { in: ['CONFIRMED', 'PROCESSING'] },
        } } } }),
        superadmin ? db.opportunityApplication.count({ where: { status: 'PENDING' } }) : 0,
        superadmin ? db.opportunitySubmission.count({ where: { status: 'PENDING' } }) : 0,
        !type || type === 'order' ? db.order.findMany({ where: { AND: [orderWhere, cursorWhere('order', 'order_date', cursor)] },
          orderBy: [{ order_date: 'desc' }, { id: 'desc' }], take: activityPageSize + 1,
          select: { id: true, order_id: true, order_date: true, order_status: true, payment_status: true, total_amount: true,
            user: { select: { name: true } }, items: { where: superadmin ? {} : { vendor_id: account.id },
              select: { title: true, quantity: true, selling_price: true, product_type: true } } },
        }) : [],
        !type || type === 'request' ? db.userRequest.findMany({ where: { AND: [requestWhere, cursorWhere('request', 'createdAt', cursor)] },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: activityPageSize + 1,
          select: { id: true, reference: true, title: true, createdAt: true, status: true, typeSnapshot: true, user: { select: { name: true } } },
        }) : [],
        !type || type === 'vendor' ? db.admin.findMany({ where: { AND: [vendorWhere, cursorWhere('vendor', 'createdAt', cursor)] },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: activityPageSize + 1, select: { id: true, username: true, createdAt: true },
        }) : [],
        superadmin && (!type || type === 'enquiry') ? db.enquiry.findMany({ where: { AND: [dated('createdAt'), cursorWhere('enquiry', 'createdAt', cursor)] },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: activityPageSize + 1,
          select: { id: true, name: true, topic: true, reference: true, status: true, createdAt: true },
        }) : [],
      ]);
      const periodMemory = memoryRows.filter(item => inRange(item.date, range));
      const periodCounts = { order: orderCount, request: requestCount, vendor: vendorCount, enquiry: enquiryCount,
        kyc: periodMemory.filter(item => item.kind === 'kyc').length, profile: periodMemory.filter(item => item.kind === 'profile').length,
        content: periodMemory.filter(item => item.kind === 'content').length };
      const activity = activityPage([
        ...orders.map(order => row('order', order.id, order.order_date, {
          reference: displayReference('ORD', order.id, order.order_id), title: order.items.every(item => item.product_type === 'event') ? 'Event booking' : 'New order',
          name: order.user.name, status: order.order_status, paymentStatus: order.payment_status,
          amount: superadmin ? String(order.total_amount) : rupees(order.items.reduce((sum, item) => sum + paise(item.selling_price) * item.quantity, 0)),
          note: order.items.map(item => `${item.title} × ${item.quantity}`).join(', '),
          url: datedLink('/commerce/orders', order.order_date) + `&order=${order.id}`,
        })),
        ...requests.map(item => row('request', item.id, item.createdAt, {
          reference: displayReference('REQ', item.id, item.reference), title: item.title, name: item.user.name,
          status: item.status, note: item.typeSnapshot?.name || 'Customer request', url: superadmin ? `/requests?requestId=${item.id}&status=ALL` : null,
        })),
        ...vendors.map(vendor => row('vendor', vendor.id, vendor.createdAt, {
          reference: displayReference('VND', vendor.id), title: 'Vendor registration', name: vendor.username,
          status: state.vendorKyc[String(vendor.id)]?.status || 'APPROVED', note: 'Vendor / artist account',
          url: superadmin ? `/users?tab=kyc&adminId=${vendor.id}` : null,
        })),
        ...enquiries.map(item => row('enquiry', item.id, item.createdAt, {
          reference: displayReference('ENQ', item.id, item.reference), title: item.topic || 'New enquiry', name: item.name,
          status: item.status, note: 'Customer enquiry', url: '/site/inbox/enquiries',
        })),
        ...periodMemory.filter(item => !type || item.kind === type),
      ], cursor);
      return {
        scope: superadmin ? 'superadmin' : 'vendor', range: { from: range.from, to: range.to, period: range.period }, periodCounts,
        pending: { requests: pendingRequests, unpaidOrders, fulfillment, applications, submissions,
          kyc: kycRows.filter(item => item.status === 'PENDING').length,
          vendor: kycRows.filter(item => ['PENDING', 'NOT_SUBMITTED'].includes(item.status)).length,
          profile: profileRows.filter(item => item.status === 'PENDING').length, content: contentRows.filter(item => item.status === 'PENDING').length },
        activity: { ...activity, total: type ? periodCounts[type] : Object.values(periodCounts).reduce((sum, count) => sum + count, 0) },
        ownKyc: !superadmin && ownKyc ? { reference: displayReference('KYC', account.id), status: ownKyc.status,
          submittedAt: ownKyc.submittedAt || ownKyc.createdAt, reviewedAt: ownKyc.reviewedAt || null } : null,
        generatedAt: new Date().toISOString(),
      };
    },
  };
}
