import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { mockModel, invoke, success, failure } from '../helpers/controllerTest.js';
import { defaultPricing } from '../../utils/commercePricing.js';

const models = {};
for (const name of [
  'artCategory',
  'craftCategory',
  'artProduct',
  'craftProduct',
  'artistProfile',
  'artistStory',
]) {
  models[name] = {};
  mockModel(name + 'Model', models[name]);
}
const { vendorPricing } = await import('../../models/commerceSettingsModel.js');
mockModel(
  'commerceSettingsModel',
  { get: async () => ({ pricing: { ...defaultPricing, commissionPercent: 10 } }) },
  { vendorPricing },
);
mockModel('creatorWorkflowModel', {
  getAllVendorKycs: async () => ({}),
  getVendorKyc: async () => null,
  getVendorState: async () => ({ artistProfiles: [], podcasts: {}, events: {} }),
  markVendorProfilePending: async () => {},
  clearVendorProfilePending: async () => {},
});
const images = {
  imageInput: mock.fn(
    async (req, name, previous) => previous?.[name] || '/test/' + name + '.jpg',
  ),
  removeNewImages: mock.fn(async () => {}),
  portfolioInput: mock.fn(async () => []),
  removeDroppedPortfolio: mock.fn(async () => {}),
};
mock.module(new URL('../../utils/formImages.js', import.meta.url), { exports: images });
const controllers = {};
for (const name of Object.keys(models))
  controllers[name] = (await import('../../controllers/' + name + 'Controller.js')).default;
const { default: catalogController } = await import('../../controllers/catalogController.js');

for (const name of [
  'artCategory',
  'craftCategory',
  'artProduct',
  'craftProduct',
  'artistStory',
]) {
  test(
    name + 'Controller: vendor list is scoped to verified account and pagination is clamped',
    async () => {
      const model = models[name];
      model.countForAccount = mock.fn(async () => 1);
      model.listForAccount = mock.fn(async () => [{ id: 9 }]);
      const body = success(
        await invoke(controllers[name]().index, { query: { page: '999', vender_id: '88' } }),
      );
      assert.equal(body.page, 1);
      assert.deepEqual(model.listForAccount.mock.calls[0].arguments, [2, 1, 10]);
    },
  );
  test(
    name + 'Controller: editing another account record returns 404 without writing',
    async () => {
      models[name].findForAccount = mock.fn(async () => null);
      models[name].updateForAccount = mock.fn(async () => ({ count: 1 }));
      assert.equal(
        (await invoke(controllers[name]().update, { params: { id: '9' } })).status,
        404,
      );
      assert.equal(models[name].updateForAccount.mock.callCount(), 0);
      assert.deepEqual(models[name].findForAccount.mock.calls[0].arguments, [2, 9]);
    },
  );
}
for (const name of ['artCategory', 'craftCategory']) {
  test(
    name + 'Controller: create ignores supplied owner; invalid status prevents persistence',
    async () => {
      models[name].createForAccount = mock.fn(async () => ({}));
      success(
        await invoke(controllers[name]().store, {
          body: { category_name: 'Paintings', status: '1', vender_id: 99 },
        }),
        201,
      );
      assert.deepEqual(models[name].createForAccount.mock.calls[0].arguments, [
        2,
        { category_name: 'Paintings', status: true },
      ]);
      failure(
        await invoke(controllers[name]().store, {
          body: { category_name: 'Paintings', status: 'maybe' },
        }),
        400,
      );
      assert.equal(models[name].createForAccount.mock.callCount(), 1);
    },
  );
}
test('artistProfileController: vendor has one profile; superadmin can create additional profiles', async () => {
  models.artistProfile.countForAccount = async () => 1;
  models.artistProfile.listForAccount = async () => [{ id: 7, artist_name: 'Own artist' }];
  const controller = controllers.artistProfile();
  assert.equal(success(await invoke(controller.index)).canCreate, false);
  failure(await invoke(controller.create), 409);
  assert.equal(
    success(await invoke(controller.index, { account: { id: 1 } })).canCreate,
    true,
  );
  assert.equal(success(await invoke(controller.create, { account: { id: 1 } })).row, null);
});
for (const name of ['artProduct', 'craftProduct', 'artistStory']) {
  test(
    name +
      'Controller: own artist is preselected; forged artist is rejected before product save',
    async () => {
      const profile = { id: 7, artist_name: 'Own artist' };
      models.artistProfile.ownProfiles = mock.fn(async () => [profile]);
      models.artistProfile.allForDropdown = async () => [
        profile,
        { id: 8, artist_name: 'Other artist' },
      ];
      models.artCategory.listForDropdown = async () => [];
      models.craftCategory.listForDropdown = async () => [];
      models.artCategory.findForDropdown = async () => ({ id: 3 });
      models.craftCategory.findForDropdown = async () => ({ id: 3 });
      models[name].createForAccount = mock.fn(async () => ({}));
      const controller = controllers[name]();
      const create = success(await invoke(controller.create));
      assert.equal(create.artistSelection.id, 7);
      assert.equal(create.artistSelection.locked, true);
      assert.equal(create.options.artist.length, 1);
      assert.equal(
        success(await invoke(controller.create, { account: { id: 1 } })).options.artist.length,
        2,
      );
      failure(
        await invoke(controller.store, {
          body: { artist_id: '8', art_category_id: '3', category_id: '3' },
        }),
        403,
      );
      assert.equal(models[name].createForAccount.mock.callCount(), 0);
    },
  );
}
test('artProductController: duplicate SKU is rejected before images or database writes', async () => {
  models.artistProfile.ownProfiles = async () => [{ id: 7 }];
  models.artistProfile.findForDropdown = async () => ({ id: 7 });
  models.artCategory.findForDropdown = async () => ({ id: 3 });
  models.artProduct.findDuplicateSku = async () => ({ id: 9 });
  models.artProduct.createForAccount = mock.fn(async () => ({}));
  const body = {
    artist_id: '7',
    art_category_id: '3',
    status: '1',
    product_name: 'Painting',
    style: 'Acrylic',
    size: '10x10',
    year: '2026',
    framming: 'yes',
    authenticity: 'Original',
    about: 'Original artwork',
    stock: '2',
    featured: '0',
    sku: 'DUPLICATE',
    price: '4000',
    additional_information: '{}',
  };
  const result = await invoke(controllers.artProduct().store, { body });
  assert.match(failure(result, 400).message, /SKU/);
  assert.equal(models.artProduct.createForAccount.mock.callCount(), 0);
});
test('catalogController: public selling price adds commission and stock excludes reservations', async () => {
  models.artProduct.listPublished = async () => [
    {
      id: 5,
      vender_id: 2,
      price: '4000',
      stock: 3,
      reserved_stock: 1,
      art_category: { category_name: 'Acrylic' },
      artist: null,
      additional_information: {},
      image_one: '/painting.jpg',
    },
  ];
  const row = success(await invoke(catalogController().paintings)).data[0];
  assert.equal(row.price, 4400);
  assert.equal(row.stock, 2);
  assert.equal(row.vender_id, undefined);
  assert.equal(row.reserved_stock, undefined);
});
test('catalogController: unpublished or malformed detail IDs return 404', async () => {
  models.artProduct.findPublished = mock.fn(async () => null);
  const controller = catalogController();
  assert.equal(
    (await invoke(controller.paintingDetail, { params: { slug: 'bad' } })).status,
    404,
  );
  assert.equal(models.artProduct.findPublished.mock.callCount(), 0);
  assert.equal(
    (await invoke(controller.paintingDetail, { params: { slug: '5' } })).status,
    404,
  );
});

// Complete CRUD controller contracts with explicit module fixtures (database is mocked).
const profileBody = {
  status: '1',
  artist_name: 'Artist',
  state_name: 'Delhi',
  district_name: 'Delhi',
  artist_quotes: 'Art matters',
  artist_sub_quotes: 'Original work',
  work_experience: 'Five years',
  work_country: 'India',
  work_type: 'Painting',
  artForm: 'Acrylic',
  region: 'North',
  works: '10',
  years: '5',
  commissions: '1',
  details_status: '1',
  bio: 'Artist biography',
  achievements: '[]',
  socials: '{}',
};
const productBody = {
  status: '1',
  artist_id: '7',
  product_name: 'Painting',
  about: 'Original artwork',
  stock: '2',
  sku: 'NEW-SKU',
  price: '4000',
  additional_information: '{}',
};
const bodies = {
  artCategory: { category_name: 'Acrylic', status: '1' },
  craftCategory: { category_name: 'Pottery', status: '1' },
  artistProfile: profileBody,
  artProduct: {
    ...productBody,
    art_category_id: '3',
    style: 'Acrylic',
    size: '10x10',
    year: '2026',
    framming: 'No',
    authenticity: 'Original',
    featured: '0',
  },
  craftProduct: {
    ...productBody,
    category_id: '3',
    Material: 'Clay',
    Size: '10 cm',
    made_in: 'Delhi',
    made_by: 'Artist',
  },
  artistStory: {
    status: '1',
    artist_id: '7',
    story_title: 'My process',
    kind: 'Process',
    art_form: 'Painting',
    from_date: '2030-01-01',
    published_name: 'Artist',
    film_name: '',
    hasVideo: '0',
    readTime: '3 min',
    youtubeId: '',
    excerpt: 'An artist process',
    story: 'I create original paintings.',
  },
};
for (const [name, body] of Object.entries(bodies)) {
  test(
    name + 'Controller: create → edit → update → deactivate keeps owner and existing images',
    async () => {
      let row;
      const model = models[name];
      model.createForAccount = mock.fn(async (owner, data) => {
        row = { id: 9, vender_id: owner, ...data };
        return row;
      });
      model.findForAccount = mock.fn(async () => row);
      model.updateForAccount = mock.fn(async (owner, id, data) => {
        row = { ...row, ...data };
        return { count: 1 };
      });
      model.findDuplicateSku = async () => null;
      models.artistProfile.ownProfiles = async () => [{ id: 7, artist_name: 'Own artist' }];
      models.artistProfile.findForDropdown = async () => ({ id: 7 });
      models.artCategory.findForDropdown = async () => ({ id: 3 });
      models.craftCategory.findForDropdown = async () => ({ id: 3 });
      const controller = controllers[name]();
      success(await invoke(controller.store, { body }), 201);
      assert.equal(model.createForAccount.mock.calls[0].arguments[0], 2);
      const previousImage = row.image_one || row.portrait;
      const edited = success(await invoke(controller.edit, { params: { id: '9' } }));
      assert.equal(edited.row.vender_id, 2);
      success(
        await invoke(controller.update, {
          params: { id: '9' },
          body: { ...body, vender_id: 99 },
        }),
      );
      assert.equal(model.updateForAccount.mock.calls[0].arguments[0], 2);
      if (previousImage) assert.equal(row.image_one || row.portrait, previousImage);
      success(await invoke(controller.status, { params: { id: '9' }, body: { status: '0' } }));
      assert.equal(row.status, false);
    },
  );
}
test('catalogController: crafts/artists/stories collections and details retain public field contracts', async () => {
  const artist = { id: 7, artist_name: 'Artist', details_status: false };
  const craft = {
    id: 4,
    vender_id: 2,
    price: '4000',
    stock: 2,
    reserved_stock: 1,
    category: { category_name: 'Pottery' },
    artist: null,
    additional_information: {},
    made_by: 'Artist',
    made_in: 'Delhi',
  };
  const story = {
    id: 6,
    story_title: 'Process',
    story: 'Original story paragraph',
    artist: null,
    from_date: '2030-01-01',
  };
  models.craftProduct.listPublished = async () => [craft];
  models.craftProduct.findPublished = async () => craft;
  models.artistProfile.listPublished = async () => [artist];
  models.artistProfile.findPublished = async () => artist;
  models.artistStory.listPublished = async () => [story];
  models.artistStory.findPublished = async () => story;
  const controller = catalogController();
  assert.equal(success(await invoke(controller.crafts)).data[0].price, 4400);
  assert.equal(
    success(await invoke(controller.craftDetail, { params: { slug: '4' } })).data.stock,
    1,
  );
  assert.equal(success(await invoke(controller.artists)).data[0].name, 'Artist');
  assert.equal(
    success(await invoke(controller.artistDetail, { params: { slug: '7' } })).data.bio,
    '',
  );
  assert.equal(success(await invoke(controller.stories)).data[0].title, 'Process');
  assert.equal(
    success(await invoke(controller.storyDetail, { params: { slug: '6' } })).data.body[0].text,
    story.story,
  );
});

// Failures caused by outages, stale pages and deleted/disabled related records.
for (const [name, body] of Object.entries(bodies)) {
  for (const action of ['index', 'edit', 'store', 'update', 'status']) {
    test(
      name + 'Controller: ' + action + ' database outage forwards exact error without success',
      async () => {
        const outage = Object.assign(new Error('Connection lost during ' + action), {
          code: 'P1001',
        });
        const model = models[name];
        model.countForAccount = async () => 1;
        model.listForAccount = async () => [];
        model.findForAccount = async () => ({ id: 9, ...body });
        model.createForAccount = async () => ({});
        model.updateForAccount = async () => ({ count: 1 });
        model.findDuplicateSku = async () => null;
        models.artistProfile.ownProfiles = async () => [{ id: 7 }];
        models.artistProfile.findForDropdown = async () => ({ id: 7 });
        models.artCategory.findForDropdown = async () => ({ id: 3 });
        models.craftCategory.findForDropdown = async () => ({ id: 3 });
        const method = {
          index: 'countForAccount',
          edit: 'findForAccount',
          store: 'createForAccount',
          update: 'updateForAccount',
          status: 'updateForAccount',
        }[action];
        model[method] = async () => {
          throw outage;
        };
        const result = await invoke(controllers[name]()[action], {
          params: { id: '9' },
          body,
        });
        assert.equal(result.error, outage);
        assert.equal(result.body, null);
      },
    );
  }
  test(
    name + 'Controller: missing edit/status and zero-row update never report saved',
    async () => {
      const model = models[name];
      model.findForAccount = async () => null;
      assert.equal(
        (await invoke(controllers[name]().edit, { params: { id: '9' } })).status,
        404,
      );
      assert.equal(
        (await invoke(controllers[name]().status, { params: { id: '9' }, body })).status,
        404,
      );
      model.findForAccount = async () => ({ id: 9, ...body });
      model.findDuplicateSku = async () => null;
      model.updateForAccount = async () => ({ count: 0 });
      models.artistProfile.ownProfiles = async () => [{ id: 7 }];
      models.artistProfile.findForDropdown = async () => ({ id: 7 });
      models.artCategory.findForDropdown = async () => ({ id: 3 });
      models.craftCategory.findForDropdown = async () => ({ id: 3 });
      failure(await invoke(controllers[name]().update, { params: { id: '9' }, body }), 400);
      failure(await invoke(controllers[name]().status, { params: { id: '9' }, body }), 400);
    },
  );
}
for (const name of ['artCategory', 'craftCategory'])
  test(name + 'Controller: empty create form is readable', async () => {
    assert.equal(success(await invoke(controllers[name]().create)).row, null);
  });
for (const name of ['artProduct', 'craftProduct', 'artistStory']) {
  test(
    name + 'Controller: no artist blocks saving, duplicated older profiles require review',
    async () => {
      models.artistProfile.ownProfiles = async () => [];
      models.artCategory.findForDropdown = async () => ({ id: 3 });
      models.craftCategory.findForDropdown = async () => ({ id: 3 });
      const controller = controllers[name]();
      models.artCategory.listForDropdown = async () => [];
      models.craftCategory.listForDropdown = async () => [];
      assert.match(
        success(await invoke(controller.create)).artistSelection.message,
        /profile/i,
      );
      failure(await invoke(controller.store, { body: bodies[name] }), 422);
      models.artistProfile.ownProfiles = async () => [{ id: 7 }, { id: 8 }];
      failure(await invoke(controller.create), 409);
    },
  );
  test(
    name +
      'Controller: superadmin optional artist and invalid foreign category/artist branches',
    async () => {
      const model = models[name];
      model.createForAccount = async () => ({});
      model.findDuplicateSku = async () => null;
      models.artistProfile.findForDropdown = async () => null;
      models.artCategory.findForDropdown = async () => null;
      models.craftCategory.findForDropdown = async () => null;
      failure(
        await invoke(controllers[name]().store, { account: { id: 1 }, body: bodies[name] }),
        400,
      );
      models.artCategory.findForDropdown = async () => ({ id: 3 });
      models.craftCategory.findForDropdown = async () => ({ id: 3 });
      failure(
        await invoke(controllers[name]().store, { account: { id: 1 }, body: bodies[name] }),
        400,
      );
      if (name !== 'artistStory')
        success(
          await invoke(controllers[name]().store, {
            account: { id: 1 },
            body: { ...bodies[name], artist_id: '' },
          }),
          201,
        );
    },
  );
}
for (const [action, modelName] of [
  ['paintings', 'artProduct'],
  ['crafts', 'craftProduct'],
  ['artists', 'artistProfile'],
  ['stories', 'artistStory'],
]) {
  test(
    'catalogController: ' + action + ' missing/detail lookup and outage cases',
    async () => {
      const outage = new Error('Catalog read unavailable');
      const model = models[modelName];
      model.listPublished = async () => {
        throw outage;
      };
      assert.equal((await invoke(catalogController()[action])).error, outage);
      const detail = {
        paintings: 'paintingDetail',
        crafts: 'craftDetail',
        artists: 'artistDetail',
        stories: 'storyDetail',
      }[action];
      model.findPublished = async () => null;
      for (const slug of ['-1', '0', '1.2', '999999999999', 'NaN', '4'])
        assert.equal(
          (await invoke(catalogController()[detail], { params: { slug } })).status,
          404,
        );
      model.findPublished = async () => {
        throw outage;
      };
      assert.equal(
        (await invoke(catalogController()[detail], { params: { slug: '4' } })).error,
        outage,
      );
    },
  );
}
