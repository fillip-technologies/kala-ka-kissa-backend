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
  syncVendorKycByUserId: async (userId, status) => ({ linkedUserId: userId, status }),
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
const podcastMock = {
  create: async (data) => ({ id: 12, ...data }),
  findById: async (id) => ({ id, title: 'Sample' }),
};
const artistProfileMock = {
  listPublished: async () => [
    { id: 1, artist_name: 'Published Artist', socials: {}, achievements: [] },
    { id: 99, artist_name: 'Pending Vendor Artist', socials: {}, achievements: [] },
  ],
  ownProfiles: async () => [{ id: 10, vender_id: 2, artist_name: 'Vendor Artist' }],
  findForDropdown: async () => ({ id: 10 }),
};
let artSaveCapture = null;
const artProductMock = {
  findDuplicateSku: async () => null,
  createForAccount: async (_accId, data) => {
    if (artSaveCapture) artSaveCapture(data);
    return { id: 50, ...data };
  },
};
const artCategoryMock = { findForDropdown: async () => ({ id: 1 }) };
mockModel('podcastModel', podcastMock);
mockModel('artistProfileModel', artistProfileMock);
mockModel('artProductModel', artProductMock);
mockModel('artCategoryModel', artCategoryMock);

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

  const kycBody = (images) => ({
    requestedRole: 'organiser',
    fullName: 'Buyer Organiser',
    aadharNumber: '123456789012',
    panNumber: 'ABCDE1234F',
    companyName: 'Jaipur Craft Collective',
    gstNumber: '',
    phone: '9876543210',
    address: '21 Johari Bazaar, Jaipur, Rajasthan',
    note: 'We organise regional folk craft exhibitions in Jaipur.',
    ...images,
  });
  const buyer = { id: 4, name: 'Buyer', email: 'b@test.com', role: 'buyer' };
  const ownImages = {
    aadharImage: '/api/kyc-files/u4_11111111-1111-1111-1111-111111111111.png',
    panImage: '/api/kyc-files/u4_22222222-2222-2222-2222-222222222222.png',
  };
  const originalKyc = workflowMock.getVendorKyc;
  try {
    // Documents uploaded by another account or public /uploads files are refused.
    for (const images of [
      { ...ownImages, aadharImage: '/api/kyc-files/u9_11111111-1111-1111-1111-111111111111.png' },
      { ...ownImages, panImage: '/uploads/22222222-2222-2222-2222-222222222222.png' },
    ]) {
      const res = await invoke(ctrl.requestRoleSwitch, { account: buyer, body: kycBody(images) });
      assert.equal(res.error?.status, 422);
      assert.equal(res.cookies.length, 0);
    }

    // An admin account that merely shares the email is never handed out.
    workflowMock.getVendorKyc = async () => null;
    const takeover = await invoke(ctrl.requestRoleSwitch, { account: buyer, body: kycBody(ownImages) });
    assert.equal(takeover.error?.status, 409);
    assert.equal(takeover.cookies.length, 0);

    // The vendor account previously linked to this same user is reused.
    workflowMock.getVendorKyc = async (id) => (id === 8 ? { adminId: 8, linkedUserId: 4 } : null);
    const okRes = await invoke(ctrl.requestRoleSwitch, { account: buyer, body: kycBody(ownImages) });
    assert.equal(okRes.status, 201);
    assert.equal(okRes.body.request.requestedRole, 'organiser');
    assert.equal(okRes.cookies[0][0], 'kkk_admin');
  } finally {
    workflowMock.getVendorKyc = originalKyc;
  }
});

test('creatorController: blocks buyers with 403 and accepts approved artist/organiser submissions', async () => {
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
  podcastMock.create = async (data) => {
    createdData = data;
    return { id: 12, ...data };
  };
  podcastMock.findById = async (id) => ({ id, title: 'Sample' });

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
  artistProfileMock.listPublished = async () => [
    { id: 1, artist_name: 'Published Artist', socials: {}, achievements: [] },
    { id: 99, artist_name: 'Pending Vendor Artist', socials: {}, achievements: [] },
  ];

  const { default: catalogController } = await import('../../controllers/catalogController.js?artist-filter');
  const ctrl = catalogController();

  const res = await invoke(ctrl.artists, { method: 'GET', account: null });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].name, 'Published Artist');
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
  artSaveCapture = (data) => {
    savedArt = data;
  };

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

test('category commissions resolve dynamic rates, classify products, and calculate service previews', async () => {
  const {
    COMMISSION_CATEGORY_DEFAULTS,
    commissionCategoryRate,
    productCommissionCategory,
    priceBreakdown,
  } = await import('../../utils/commercePricing.js');
  const { vendorPricing } = await import('../../models/commerceSettingsModel.js');

  assert.deepEqual(COMMISSION_CATEGORY_DEFAULTS, {
    originalPainting: 10,
    secondHandPainting: 8,
    handmadeCraft: 10,
    artistBooking: 10,
    paidWorkshop: 10,
    brandCollaboration: 15,
  });

  // Global 0% without configured category overrides preserves existing zero-commission behavior
  assert.equal(commissionCategoryRate({ commissionPercent: 0 }, 'paidWorkshop'), 0);
  // Active store commission enables defaults per category
  assert.equal(commissionCategoryRate({ commissionPercent: 10 }, 'originalPainting'), 10);
  assert.equal(commissionCategoryRate({ commissionPercent: 10 }, 'secondHandPainting'), 8);
  assert.equal(commissionCategoryRate({ commissionPercent: 10 }, 'handmadeCraft'), 10);
  assert.equal(commissionCategoryRate({ commissionPercent: 10 }, 'artistBooking'), 10);
  assert.equal(commissionCategoryRate({ commissionPercent: 10 }, 'paidWorkshop'), 10);
  assert.equal(commissionCategoryRate({ commissionPercent: 10 }, 'brandCollaboration'), 15);

  assert.equal(productCommissionCategory('craft', { product_name: 'Pottery' }), 'handmadeCraft');
  assert.equal(
    productCommissionCategory('art', { authenticity: 'Pre-owned verified submission' }),
    'secondHandPainting',
  );
  assert.equal(
    productCommissionCategory('art', { authenticity: 'Original' }),
    'originalPainting',
  );

  const pricingRules = vendorPricing(
    {
      commissionPercent: 10,
      productGstPercent: 5,
      commissionGstPercent: 10,
      enteredIncludesGst: false,
      taxScope: 'product_and_commission',
      categoryCommissions: {
        ...COMMISSION_CATEGORY_DEFAULTS,
        brandCollaboration: 15,
      },
    },
    1,
    'brandCollaboration',
  );
  assert.equal(pricingRules.commissionPercent, 15);
  const breakdown = priceBreakdown('1000', pricingRules);
  assert.equal(breakdown.commission, 15000);
  assert.equal(breakdown.subtotal, 115000);
  assert.equal(breakdown.vendorPayable, 100000);
});
