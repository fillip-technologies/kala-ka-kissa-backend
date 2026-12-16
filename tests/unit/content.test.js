import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { mockModel, invoke as invokeController, success, failure } from '../helpers/controllerTest.js';
import { vendorPricing } from '../../models/commerceSettingsModel.js';
import { defaultPricing } from '../../utils/commercePricing.js';

// These are platform content contracts. Vendor ownership/approval has separate tests.
const invoke = (handler, input = {}) => invokeController(handler, {
  account: { id: 1, role: 'superadmin' },
  ...input,
});
mockModel('creatorWorkflowModel', {
  getVendorState: async () => ({ artistProfiles: [], events: {}, podcasts: {} }),
  trackVendorSiteRecord: async () => {},
  setVendorSiteApproval: async () => {},
  removeVendorSiteRecord: async () => {},
});
mockModel('commerceSettingsModel', { get: async () => ({ pricing: defaultPricing }) }, { vendorPricing });

const models = {};
for (const name of [
  'event',
  'podcast',
  'opportunity',
  'news',
  'homeBanner',
  'homeCraft',
  'page',
  'media',
  'dashboard',
  'my',
]) {
  models[name] = {};
  mockModel(name + 'Model', models[name]);
}
const saveImage = mock.fn(async () => '/test/new.jpg');
mock.module(new URL('../../utils/images.js', import.meta.url), {
  exports: { saveImage, uploadDir: '/unused-unit-test' },
});
const removeNewImages = mock.fn(async () => {});
mock.module(new URL('../../utils/formImages.js', import.meta.url), {
  exports: {
    imageInput: async (req, name, previous) => previous?.[name] || '/test/new.jpg',
    removeNewImages,
  },
});
const controllers = {};
models.dashboard.overview = async () => ({});
for (const name of Object.keys(models))
  controllers[name] = (await import('../../controllers/' + name + 'Controller.js')).default;

const bodies = {
  event: {
    title: 'Exhibition',
    slug: 'exhibition',
    type: 'exhibition',
    description: 'Description',
    startDate: '2030-01-01',
    endDate: '2030-01-02',
    time: '10 am',
    venue: 'Gallery',
    city: 'Delhi',
    price: 'Free',
    status: '',
    cta: 'enquire',
    active: true,
  },
  podcast: {
    title: 'Interview',
    slug: 'interview',
    number: 1,
    category: 'interview',
    description: 'Conversation',
    guestName: 'Artist',
    guestDiscipline: 'Painting',
    duration: '20 min',
    publishedAt: '2030-01-01',
    youtubeId: '',
    active: true,
  },
  opportunity: {
    title: 'Open call',
    slug: 'open-call',
    type: 'open-call',
    disciplines: ['visual'],
    description: 'Open call description',
    organiser: 'Gallery',
    eligibility: 'Everyone',
    reward: '',
    deadline: '2030-01-01',
    mode: 'Online',
    location: 'Online',
    dates: '',
    about: 'Description',
    whatYouGet: [],
    whoCanApply: [],
    steps: [],
    keepReady: [],
    applyVia: 'kkk',
    active: true,
  },
  news: {
    title: 'News',
    slug: 'news',
    category: 'exhibition',
    excerpt: 'Excerpt',
    body: 'Story',
    publishedAt: '2030-01-01',
    readTime: '2 min',
    active: true,
  },
};
for (const name of Object.keys(bodies)) {
  test(name + 'Controller: valid create saves named fields and publication flag', async () => {
    models[name].create = mock.fn(async (data) => ({ id: 9, ...data }));
    const body = success(await invoke(controllers[name]().store, { body: bodies[name] }));
    assert.equal(body.row.slug, bodies[name].slug);
    assert.equal(body.row.active, true);
    assert.equal(models[name].create.mock.callCount(), 1);
  });
  test(
    name + 'Controller: malformed slug is rejected before saving; create failure is forwarded',
    async () => {
      models[name].create = mock.fn(async () => ({}));
      failure(
        await invoke(controllers[name]().store, { body: { ...bodies[name], slug: '../bad' } }),
        422,
      );
      assert.equal(models[name].create.mock.callCount(), 0);
      const error = new Error('Database unavailable');
      models[name].create = async () => {
        throw error;
      };
      assert.equal(
        (await invoke(controllers[name]().store, { body: bodies[name] })).error,
        error,
      );
    },
  );
  test(
    name + 'Controller: public list removes publication metadata; missing detail returns 404',
    async () => {
      models[name].listPublished = async () => [
        { id: 9, ...bodies[name], active: true, sortOrder: 4, createdAt: new Date() },
      ];
      models[name].findPublished = async () => null;
      const controller = controllers[name]();
      const row = success(await invoke(controller.publicIndex)).data[0];
      assert.equal(row.id, '9');
      assert.equal(row.active, undefined);
      assert.equal(row.sortOrder, undefined);
      assert.equal(row.createdAt, undefined);
      assert.equal(
        (await invoke(controller.publicShow, { params: { slug: 'draft' } })).status,
        404,
      );
    },
  );
  test(
    name + 'Controller: update retains existing image and toggle reverses publication',
    async () => {
      models[name].findById = async () => ({
        id: 9,
        active: true,
        cover: '/old.jpg',
        thumbnail: '/old.jpg',
      });
      models[name].update = mock.fn(async (id, data) => ({ id, ...data }));
      const controller = controllers[name]();
      success(await invoke(controller.update, { params: { id: '9' }, body: bodies[name] }));
      const saved = models[name].update.mock.calls[0].arguments[1];
      assert.equal(saved[name === 'podcast' ? 'thumbnail' : 'cover'], '/old.jpg');
      success(await invoke(controller.toggle, { params: { id: '9' } }));
      assert.deepEqual(models[name].update.mock.calls[1].arguments, [9, { active: false }]);
    },
  );
}
test('eventController: end before start is rejected', async () => {
  failure(
    await invoke(controllers.event().store, {
      body: { ...bodies.event, endDate: '2029-12-31' },
    }),
    422,
  );
});
test('opportunityController: external application requires a link and Remote edit becomes Online', async () => {
  failure(
    await invoke(controllers.opportunity().store, {
      body: { ...bodies.opportunity, applyVia: 'external' },
    }),
    422,
  );
  models.opportunity.findById = async () => ({ id: 9, mode: 'Remote' });
  assert.equal(
    success(await invoke(controllers.opportunity().edit, { params: { id: '9' } })).row.mode,
    'Online',
  );
});
for (const name of ['homeBanner', 'homeCraft']) {
  const body = {
    tagline: 'Welcome',
    title: 'Crafts',
    accent: 'Art',
    subtitle: 'Made by hand',
    category: 'Pottery',
    active: 'on',
    sortOrder: '2',
  };
  test(name + 'Controller: new listing requires image; update keeps old image', async () => {
    models[name].create = mock.fn(async () => ({}));
    models[name].findById = async () => ({ id: 3, image: '/old.jpg' });
    models[name].update = mock.fn(async () => ({}));
    const controller = controllers[name]();
    failure(await invoke(controller.store, { body }), 400);
    assert.equal(models[name].create.mock.callCount(), 0);
    success(await invoke(controller.store, { body, file: { filename: 'fixture.jpg' } }));
    success(await invoke(controller.update, { params: { id: '3' }, body }));
    assert.equal(models[name].update.mock.calls[0].arguments[1].image, '/old.jpg');
    assert.equal(models[name].update.mock.calls[0].arguments[1].sortOrder, 2);
  });
}
test('pageController: page may update only its own section; private sections stay inaccessible', async () => {
  models.page.saveSection = mock.fn(async () => {});
  models.page.findSection = async () => null;
  const controller = controllers.page();
  failure(
    await invoke(controller.update, {
      params: { page: 'home', key: 'not-on-this-page' },
      body: { content: {} },
    }),
    422,
  );
  assert.equal(models.page.saveSection.mock.callCount(), 0);
  assert.equal(
    (
      await invoke(controller.updateSection, {
        params: { key: 'internal-private' },
        body: { content: {} },
      })
    ).status,
    404,
  );
});
test('pageController: public content is keyed JSON, and upload requires a file', async () => {
  models.page.listSections = async () => [{ key: 'hero', content: { title: 'Welcome' } }];
  assert.deepEqual(success(await invoke(controllers.page().publicIndex)).data, {
    hero: { title: 'Welcome' },
  });
  failure(await invoke(controllers.page().upload, { params: { page: 'home' } }), 422);
});
test('mediaController: lists model-approved images and missing upload returns 422', async () => {
  models.media.listImages = async () => [{ url: '/safe.jpg' }];
  assert.deepEqual(success(await invoke(controllers.media().index)).images, [
    { url: '/safe.jpg' },
  ]);
  failure(await invoke(controllers.media().store), 422);
  assert.equal(
    success(await invoke(controllers.media().store, { file: {} }), 201).url,
    '/test/new.jpg',
  );
});
test('dashboardController: counts use verified account, never query-supplied vendor', async () => {
  models.dashboard.countsForAccount = mock.fn(async () => ({ products: 3 }));
  assert.equal(
    success(await invoke(controllers.dashboard().index, { account: { id: 2, role: 'vendor' }, query: { vendor: '99' } })).products,
    3,
  );
  assert.deepEqual(models.dashboard.countsForAccount.mock.calls[0].arguments, [2]);
});
test('myController: example search validates pagination; GST example returns amount', async () => {
  models.my.listUsers = mock.fn(async () => []);
  models.my.countUsers = async () => 0;
  success(await invoke(controllers.my().index, { query: { q: 'test', page: '2' } }));
  assert.deepEqual(models.my.listUsers.mock.calls[0].arguments, ['test', 2]);
  failure(await invoke(controllers.my().index, { query: { page: 'bad' } }), 422);
  assert.equal(
    success(
      await invoke(controllers.my().gstCalculation, {
        body: { productAmount: 4000, gstPercentage: 18 },
      }),
    ).gstAmount,
    720,
  );
});

for (const name of ['event', 'podcast', 'opportunity', 'news', 'homeBanner', 'homeCraft']) {
  test(
    name +
      'Controller: admin list/create/edit/delete and public list are executable contracts',
    async () => {
      const model = models[name];
      model.countForAdmin = async () => 1;
      model.listForAdmin = async () => [{ id: 3 }];
      model.findById = async () => ({ id: 3, active: true });
      model.delete = mock.fn(async () => {});
      model.listPublished = async () => [{ id: 3, title: 'Published' }];
      model.update = mock.fn(async () => {});
      const controller = controllers[name]();
      assert.equal(success(await invoke(controller.index)).total, 1);
      assert.equal(success(await invoke(controller.create)).row, null);
      assert.equal(success(await invoke(controller.edit, { params: { id: '3' } })).row.id, 3);
      assert.equal(success(await invoke(controller.publicIndex)).data.length, 1);
      success(await invoke(controller.destroy, { params: { id: '3' } }));
      assert.deepEqual(model.delete.mock.calls[0].arguments, [3]);
      if (name.startsWith('home')) {
        success(await invoke(controller.toggle, { params: { id: '3' } }));
        assert.deepEqual(model.update.mock.calls[0].arguments, [3, { active: false }]);
      }
    },
  );
}
test('pageController: valid section update, page reading and image upload follow selected page', async () => {
  const { pageDefinition, sectionDefinition } = await import('../../utils/pageDefinitions.js');
  const page = pageDefinition('home');
  const section = sectionDefinition(page.sectionKeys[0]);
  models.page.listSections = async () => [section];
  models.page.findSection = async () => section;
  models.page.saveSection = mock.fn(async () => {});
  const controller = controllers.page();
  assert.ok(success(await invoke(controller.index)).pages.length > 0);
  assert.equal(
    success(await invoke(controller.show, { params: { page: 'home' } })).sections[0].key,
    section.key,
  );
  success(
    await invoke(controller.update, {
      params: { page: 'home', key: section.key },
      body: { content: section.content },
    }),
  );
  assert.equal(models.page.saveSection.mock.calls[0].arguments[0], section.key);
  success(
    await invoke(controller.updateSection, {
      params: { key: section.key },
      body: { content: section.content },
    }),
  );
  assert.equal(success(await invoke(controller.sections)).rows.length, 1);
  assert.equal(
    success(await invoke(controller.upload, { params: { page: 'home' }, file: {} }), 201).url,
    '/test/new.jpg',
  );
});

for (const name of ['event', 'podcast', 'opportunity', 'news', 'homeBanner', 'homeCraft']) {
  for (const [action, method] of [
    ['index', 'countForAdmin'],
    ['edit', 'findById'],
    ['toggle', 'findById'],
    ['destroy', 'delete'],
    ['publicIndex', 'listPublished'],
  ]) {
    test(name + 'Controller: ' + action + ' read/write outage remains an error', async () => {
      const outage = new Error('Database transport closed');
      models[name][method] = async () => {
        throw outage;
      };
      assert.equal(
        (await invoke(controllers[name]()[action], { params: { id: '3' } })).error,
        outage,
      );
    });
  }
  if (!name.startsWith('home'))
    test(name + 'Controller: detail lookup outage and valid active detail', async () => {
      const outage = new Error('Detail query failed');
      models[name].findPublished = async () => {
        throw outage;
      };
      assert.equal(
        (await invoke(controllers[name]().publicShow, { params: { slug: 'valid-slug' } }))
          .error,
        outage,
      );
      models[name].findPublished = async () => ({
        id: 3,
        active: true,
        sortOrder: 2,
        ...bodies[name],
      });
      assert.equal(
        success(
          await invoke(controllers[name]().publicShow, { params: { slug: 'valid-slug' } }),
        ).data.active,
        undefined,
      );
    });
  test(
    name + 'Controller: upload/write rollback removes only newly staged images',
    async () => {
      const outage = new Error('Write rolled back');
      models[name].create = async () => {
        throw outage;
      };
      models[name].findById = async () => ({
        id: 3,
        image: '/old.jpg',
        cover: '/old.jpg',
        thumbnail: '/old.jpg',
      });
      models[name].update = async () => {
        throw outage;
      };
      const body = name.startsWith('home')
        ? {
            tagline: 'Welcome',
            title: 'Welcome',
            accent: 'Art',
            subtitle: 'Sub',
            category: 'Clay',
            sortOrder: 0,
            active: 'on',
          }
        : bodies[name];
      removeNewImages.mock.resetCalls();
      assert.equal(
        (await invoke(controllers[name]().store, { body, file: {} })).error,
        outage,
      );
      assert.equal(
        (await invoke(controllers[name]().update, { params: { id: '3' }, body, file: {} }))
          .error,
        outage,
      );
      assert.equal(removeNewImages.mock.callCount(), 2);
    },
  );
}
for (const name of ['event', 'podcast', 'opportunity', 'news'])
  test(name + 'Controller: optional values, inactive edit and boundary inputs', async () => {
    models[name].create = async (data) => ({ id: 3, ...data });
    models[name].findById = async () => ({ id: 3, mode: 'On-site' });
    models[name].update = async (id, data) => ({ id, ...data });
    const body = { ...bodies[name], active: 'false', sortOrder: 0 };
    if (name === 'event') {
      body.endDate = '';
      body.registerUrl = 'https://example.test/register';
    }
    if (name === 'podcast') body.youtubeId = 'dQw4w9WgXcQ';
    if (name === 'opportunity') {
      body.applyVia = 'external';
      body.applyLink = 'https://example.test/apply';
    }
    const saved = success(await invoke(controllers[name]().store, { body })).row;
    assert.equal(saved.active, false);
    if (name === 'event') assert.equal(saved.endDate, null);
    if (name === 'podcast') assert.equal(saved.youtubeId, body.youtubeId);
    if (name === 'opportunity') assert.equal(saved.applyLink, body.applyLink);
    success(await invoke(controllers[name]().update, { params: { id: '3' }, body }));
  });
test('page/media/dashboard/my controllers: model/storage failures are forwarded', async () => {
  const outage = new Error('Storage unavailable');
  const { pageDefinition } = await import('../../utils/pageDefinitions.js');
  const firstKey = pageDefinition('home').sectionKeys[0];
  for (const [name, action, method, input] of [
    ['page', 'show', 'listSections', { params: { page: 'home' } }],
    ['page', 'sections', 'listSections', {}],
    ['page', 'publicIndex', 'listSections', {}],
    [
      'page',
      'updateSection',
      'findSection',
      { params: { key: 'hero' }, body: { content: {} } },
    ],
    [
      'page',
      'update',
      'findSection',
      { params: { page: 'home', key: 'hero' }, body: { content: {} } },
    ],
    ['media', 'index', 'listImages', {}],
    ['dashboard', 'index', 'countsForAccount', {}],
    ['my', 'index', 'listUsers', {}],
  ]) {
    models[name][method] = async () => {
      throw outage;
    };
    if (name === 'page' && action === 'update') input.params.key = firstKey;
    const result = await invoke(controllers[name]()[action], input);
    assert.equal(result.error, outage, name + '.' + action);
  }
  saveImage.mock.mockImplementationOnce(async () => {
    throw outage;
  });
  assert.equal((await invoke(controllers.media().store, { file: {} })).error, outage);
  saveImage.mock.mockImplementationOnce(async () => {
    throw outage;
  });
  assert.equal(
    (await invoke(controllers.page().upload, { params: { page: 'home' }, file: {} })).error,
    outage,
  );
});

const requiredFields = {
  event: [
    'title',
    'slug',
    'type',
    'description',
    'startDate',
    'time',
    'venue',
    'city',
    'price',
    'cta',
  ],
  podcast: [
    'title',
    'slug',
    'number',
    'category',
    'description',
    'guestName',
    'guestDiscipline',
    'duration',
    'publishedAt',
  ],
  opportunity: [
    'title',
    'slug',
    'type',
    'disciplines',
    'description',
    'organiser',
    'eligibility',
    'deadline',
    'mode',
    'location',
    'about',
    'whatYouGet',
    'whoCanApply',
    'steps',
    'keepReady',
    'applyVia',
  ],
  news: ['title', 'slug', 'category', 'excerpt', 'body', 'publishedAt', 'readTime'],
};
for (const [name, fields] of Object.entries(requiredFields))
  for (const field of fields)
    test(
      name + 'Controller: missing ' + field + ' rejects create AND update before write',
      async () => {
        models[name].create = mock.fn(async () => ({}));
        models[name].update = mock.fn(async () => ({}));
        models[name].findById = async () => ({ id: 3, ...bodies[name] });
        const body = { ...bodies[name] };
        delete body[field];
        failure(await invoke(controllers[name]().store, { body }), 422);
        failure(await invoke(controllers[name]().update, { params: { id: '3' }, body }), 422);
        assert.equal(models[name].create.mock.callCount(), 0);
        assert.equal(models[name].update.mock.callCount(), 0);
      },
    );
for (const name of ['event', 'podcast', 'opportunity', 'news'])
  test(
    name + 'Controller: explicit true/false strings and optional field fallbacks retained',
    async () => {
      models[name].create = async (data) => ({ id: 3, ...data });
      models[name].update = async (id, data) => ({ id, ...data });
      models[name].findById = async () => ({ id: 3 });
      for (const active of ['true', 'false', undefined]) {
        const body = { ...bodies[name], active };
        if (name === 'opportunity') {
          delete body.reward;
          delete body.dates;
        }
        if (name === 'podcast') delete body.youtubeId;
        if (name === 'event') {
          delete body.status;
          delete body.endDate;
          delete body.registerUrl;
        }
        assert.equal(
          success(await invoke(controllers[name]().store, { body })).row.active,
          active === 'true',
        );
        success(await invoke(controllers[name]().update, { params: { id: '3' }, body }));
      }
    },
  );
