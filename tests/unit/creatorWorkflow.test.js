import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { invoke, mockModel, unitDb } from '../helpers/controllerTest.js';

mock.module(new URL('../../utils/formImages.js', import.meta.url), {
  exports: {
    imageInput: async () => '/uploads/11111111-1111-1111-1111-111111111111.png',
    removeNewImages: async () => {},
  },
});

const workflowMock = {
  getUserRoleRequest: async () => null,
  submitRoleRequest: async (user, requestedRole, note) => ({
    userId: user.id,
    requestedRole,
    note,
    status: 'PENDING',
  }),
  listRoleRequests: async () => [{ userId: 5, requestedRole: 'artist', status: 'PENDING' }],
  reviewRoleRequest: async (id, status, adminId, adminNote) => ({
    userId: id,
    status,
    reviewedBy: adminId,
    adminNote,
  }),
  getVendorState: async () => ({
    artistProfiles: [99],
    podcasts: { '12': { ownerId: 2, ownerName: 'Vendor Two', status: 'PENDING' } },
    events: { '22': { ownerId: 2, ownerName: 'Vendor Two', status: 'PENDING' } },
  }),
  getUserPhone: async () => '+919876543210',
  setUserPhone: async (_id, phone) => phone,
  getAllUserPhones: async () => ({ 4: '+919876543210' }),
  getVendorKyc: async () => null,
  getAllVendorKycs: async () => ({}),
  ensurePendingVendorKyc: async (id, seed) => ({ adminId: id, ...seed, status: 'NOT_SUBMITTED' }),
  submitVendorKyc: async (id, kyc) => ({ adminId: id, ...kyc, status: 'PENDING' }),
  listVendorKycs: async () => [],
  reviewVendorKyc: async (id, status) => ({ adminId: id, status }),
  markVendorProfilePending: async () => {},
  clearVendorProfilePending: async () => {},
  trackVendorSiteRecord: async () => {},
  setVendorSiteApproval: async () => {},
  removeVendorSiteRecord: async () => {},
  listCreatorSubmissions: async () => [],
  submitCreatorContent: async (user, kind, title, payload) => ({
    id: 'sub-1',
    userId: user.id,
    kind,
    title,
    payload,
    status: 'PENDING',
  }),
  reviewCreatorSubmission: async (id, status) => ({ id, status }),
};

mockModel('creatorWorkflowModel', workflowMock);
mockModel('userModel', {
  findById: async (id) => ({
    id,
    name: 'Buyer',
    email: 'b@test.com',
    password: 'hashed-password',
    role: 'buyer',
    status: 'APPROVED',
  }),
});
mockModel('adminModel', {
  findByEmail: async () => ({ id: 8, username: 'buyer_vendor', email: 'b@test.com' }),
  findByUsername: async () => null,
});

unitDb.artistProfile = {
  findFirst: async () => ({ id: 1, artist_name: 'Aarav Mehta' }),
  findMany: async () => [{ id: 1, artist_name: 'Aarav Mehta' }, { id: 99, artist_name: 'Pending Vendor Artist' }],
};
unitDb.podcast = { findUnique: async () => null };
unitDb.event = { findUnique: async () => null };

test('authController.savePhone & requestRoleSwitch validate KYC details cleanly', async () => {
  const { default: authController } = await import('../../controllers/authController.js?kyc-check');
  const ctrl = authController();

  const phoneRes = await invoke(ctrl.savePhone, {
    account: { id: 4, role: 'buyer' },
    body: { phone: '+91 9876543210' },
  });
  assert.equal(phoneRes.status, 200);
  assert.equal(phoneRes.body.phone, '+919876543210');

  const shortRes = await invoke(ctrl.requestRoleSwitch, {
    account: { id: 4, name: 'Buyer', email: 'b@test.com', role: 'buyer' },
    body: { requestedRole: 'artist', note: 'short' },
  });
  assert.equal(shortRes.status, 422);

  const okRes = await invoke(ctrl.requestRoleSwitch, {
    account: { id: 4, name: 'Buyer', email: 'b@test.com', role: 'buyer' },
    body: {
      requestedRole: 'organiser',
      fullName: 'Buyer Organiser',
      aadharNumber: '123456789012',
      panNumber: 'ABCDE1234F',
      companyName: 'Jaipur Craft Collective',
      gstNumber: '',
      phone: '9876543210',
      address: '21 Johari Bazaar, Jaipur, Rajasthan',
      aadharImage: '/uploads/11111111-1111-1111-1111-111111111111.png',
      panImage: '/uploads/22222222-2222-2222-2222-222222222222.png',
      note: 'We organise regional folk craft exhibitions in Jaipur.',
    },
  });
  assert.equal(okRes.status, 201);
  assert.equal(okRes.body.request.requestedRole, 'organiser');
});

test('creatorController blocks buyers with 403 and accepts approved artist/organiser submissions', async () => {
  const { default: creatorController } = await import('../../controllers/creatorController.js');
  const ctrl = creatorController();

  const buyerRes = await invoke(ctrl.mine, {
    method: 'GET',
    account: { id: 4, role: 'buyer' },
  });
  assert.equal(buyerRes.error?.status, 403);

  const artistRes = await invoke(ctrl.store, {
    account: { id: 5, name: 'Aarav', email: 'a@test.com', role: 'artist' },
    body: {
      kind: 'podcast',
      payload: {
        title: 'Sounds of Mithila',
        slug: 'sounds-of-mithila',
        number: 13,
        category: 'street',
        description: 'Recorded live with Madhubani painters.',
        guestName: 'Sunita Devi',
        guestDiscipline: 'Madhubani Painter',
        duration: '22 min',
        publishedAt: '2026-12-15',
        youtubeId: '',
        thumbnail: '/uploads/11111111-1111-1111-1111-111111111111.png',
      },
    },
  });
  assert.equal(artistRes.status, 201);
  assert.equal(artistRes.body.row.status, 'PENDING');
});

test('podcastController forces vendor creation inactive and checks ownership on edit', async () => {
  let createdData = null;
  mockModel('podcastModel', {
    create: async (data) => {
      createdData = data;
      return { id: 12, ...data };
    },
    findById: async (id) => ({ id, title: 'Sample' }),
  });

  const { default: podcastController } = await import('../../controllers/podcastController.js?vendor-check');
  const ctrl = podcastController();

  const createRes = await invoke(ctrl.store, {
    account: { id: 2, name: 'Vendor Two', role: 'vendor' },
    body: {
      title: 'Vendor Podcast',
      slug: 'vendor-podcast',
      number: '14',
      category: 'studio',
      description: 'Vendor studio conversation.',
      guestName: 'Meera',
      guestDiscipline: 'Weaver',
      duration: '18 min',
      publishedAt: '2026-12-15',
      youtubeId: '',
      active: 'true',
      sortOrder: '0',
    },
  });
  // Vendor saves are forced active:false regardless of request payload
  assert.equal(createRes.error || createRes.status, 200);
  assert.equal(createdData?.active, false);

  const otherVendorEdit = await invoke(ctrl.edit, {
    method: 'GET',
    account: { id: 9, name: 'Other Vendor', role: 'vendor' },
    params: { id: '12' },
  });
  assert.equal(otherVendorEdit.error?.status, 403);
});

test('catalogController.artists filters out pending vendor artist profiles', async () => {
  mockModel('artistProfileModel', {
    listPublished: async () => [
      { id: 1, artist_name: 'Published Artist', socials: {}, achievements: [] },
      { id: 99, artist_name: 'Pending Vendor Artist', socials: {}, achievements: [] },
    ],
  });

  const { default: catalogController } = await import('../../controllers/catalogController.js?artist-filter');
  const ctrl = catalogController();

  const res = await invoke(ctrl.artists, { method: 'GET', account: null });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].artist_name, 'Published Artist');
});

test('deliveryModel calculates courier rate dynamically and artProduct forces vendor pending status', async () => {
  const { checkDelivery } = await import('../../models/deliveryModel.js');
  const result = checkDelivery('400001', {
    allIndia: false,
    shipping: '80.00',
    shippingGstPercent: 0,
    pincodes: [],
    couriers: {
      shiprocket: { enabled: true, environment: 'sandbox', pickupPincode: '110001', baseRate: '100.00' },
    },
  });
  assert.equal(result.serviceable, true);
  assert.equal(result.shippingPaise > 0, true);
  assert.match(result.courierName, /Shiprocket/);

  let savedArt = null;
  mockModel('artProductModel', {
    findDuplicateSku: async () => null,
    createForAccount: async (_accId, data) => {
      savedArt = data;
      return { id: 50, ...data };
    },
  });
  mockModel('artCategoryModel', { findForDropdown: async () => ({ id: 1 }) });
  mockModel('artistProfileModel', {
    ownProfiles: async () => [{ id: 10, vender_id: 2, artist_name: 'Vendor Artist' }],
    findForDropdown: async () => ({ id: 10 }),
  });

  const { default: artProductController } = await import('../../controllers/artProductController.js?approval-check');
  const artCtrl = artProductController();
  const artRes = await invoke(artCtrl.store, {
    account: { id: 2, name: 'Vendor', role: 'vendor' },
    body: {
      status: '1',
      product_name: 'Handpainted Scroll',
      art_category_id: '1',
      artist_id: '10',
      style: 'Folk',
      size: '24x36 in',
      year: '2026',
      framming: 'Framed',
      authenticity: 'Original',
      about: 'Signed original artwork.',
      stock: '3',
      sku: 'SCROLL-001',
      price: '2500',
      featured: '0',
      contactPhone: '9876543210',
      additional_information: '{}',
    },
  });
  assert.equal(artRes.status, 201);
  assert.equal(savedArt?.status, false);
  assert.equal(savedArt?.additional_information?.contactPhone, '9876543210');
});
