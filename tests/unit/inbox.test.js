import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { mockModel, invoke, success, failure } from '../helpers/controllerTest.js';

const enquiries = {},
  feedback = {},
  submissions = {},
  applications = {},
  opportunities = {};
mockModel('enquiryModel', enquiries);
enquiries.statusCounts = async () => ({ NEW: 0, READ: 0, RESOLVED: 0 });
mockModel('feedbackModel', feedback);
mockModel('submissionModel', submissions);
submissions.statusCounts = async () => ({ PENDING: 0 });
mockModel('applicationModel', applications);
applications.statusCounts = async () => ({ PENDING: 0 });
mockModel('opportunityModel', opportunities);
mock.module(new URL('../../utils/images.js', import.meta.url), {
  exports: { saveImage: async () => '/test.jpg', uploadDir: '/unused' },
});
mock.module(new URL('../../utils/formImages.js', import.meta.url), {
  exports: { removeNewImages: async () => {} },
});
mock.module(new URL('../../utils/privateSamples.js', import.meta.url), {
  exports: {
    savePrivateSample: async () => 'private-sample.jpg',
    removePrivateSample: mock.fn(async () => {}),
    privateSamplePath: (name) => '/private-test/' + name,
  },
});
const { default: enquiryController } = await import('../../controllers/enquiryController.js');
const { default: feedbackController } = await import('../../controllers/feedbackController.js');
const { default: submissionController } =
  await import('../../controllers/submissionController.js');
const { default: applicationController } =
  await import('../../controllers/applicationController.js');

test('enquiryController: consent required; response exposes reference without private message/email', async () => {
  enquiries.create = mock.fn(async (data) => data);
  const body = {
    name: 'Buyer',
    email: 'buyer@example.test',
    role: 'Art lover / Buyer',
    topic: 'Buying artwork',
    phone: '',
    message: 'I would like to buy this painting.',
    consent: true,
  };
  failure(await invoke(enquiryController().store, { body: { ...body, consent: false } }), 422);
  assert.equal(enquiries.create.mock.callCount(), 0);
  const saved = success(await invoke(enquiryController().store, { body }), 201);
  assert.match(saved.reference, /^KKK-ENQ-/);
  assert.equal(saved.email, undefined);
  assert.equal(saved.message, 'Enquiry received');
});
test('enquiryController: review accepts only NEW/READ/RESOLVED', async () => {
  enquiries.changeStatus = mock.fn(async () => {});
  failure(
    await invoke(enquiryController().review, {
      params: { id: '4' },
      body: { status: 'DELETED' },
    }),
    422,
  );
  success(
    await invoke(enquiryController().review, {
      params: { id: '4' },
      body: { status: 'READ' },
    }),
  );
  assert.deepEqual(enquiries.changeStatus.mock.calls[0].arguments, [4, 'READ']);
});
test('feedbackController: consent and valid rating required; optional rating defaults to 0', async () => {
  feedback.create = mock.fn(async (data) => data);
  const body = {
    name: 'Visitor',
    email: 'visitor@example.test',
    role: 'Artist',
    rating: 4,
    message: 'The gallery pages load nicely.',
    page: '/gallery',
    consent: true,
  };
  failure(await invoke(feedbackController().store, { body: { ...body, consent: false } }), 422);
  failure(await invoke(feedbackController().store, { body: { ...body, rating: 6 } }), 422);
  failure(await invoke(feedbackController().store, { body: { ...body, role: 'Hacker' } }), 422);
  assert.equal(feedback.create.mock.callCount(), 0);
  const saved = success(await invoke(feedbackController().store, { body }), 201);
  assert.match(saved.reference, /^KKK-FDB-/);
  assert.equal(saved.email, undefined);
  assert.equal(saved.message, 'Feedback received');
  const stored = feedback.create.mock.calls[0].arguments[0];
  assert.equal(stored.rating, 4);
  assert.equal(stored.page, '/gallery');
  success(await invoke(feedbackController().store, { body: { ...body, rating: undefined } }), 201);
  assert.equal(feedback.create.mock.calls[1].arguments[0].rating, 0);
});
test('feedbackController: admin list filters by rating and returns the rating summary', async () => {
  const summary = { rated: 2, average: 4.5, breakdown: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 } };
  feedback.listForAdmin = mock.fn(async () => [{ id: 9 }]);
  feedback.countForAdmin = async () => 1;
  feedback.statusCounts = async () => ({ NEW: 1 });
  feedback.ratingSummary = async () => summary;
  const result = success(await invoke(feedbackController().index, { query: { page: '1', rating: '5', status: 'NEW' } }));
  assert.deepEqual(result.summary, summary);
  assert.deepEqual(feedback.listForAdmin.mock.calls[0].arguments, [1, 10, { status: 'NEW', rating: 5, q: '' }]);
  failure(await invoke(feedbackController().index, { query: { rating: '9' } }), 422);
});
test('feedbackController: review accepts only NEW/READ/RESOLVED', async () => {
  feedback.changeStatus = mock.fn(async () => {});
  failure(await invoke(feedbackController().review, { params: { id: '3' }, body: { status: 'APPROVED' } }), 422);
  success(await invoke(feedbackController().review, { params: { id: '3' }, body: { status: 'RESOLVED' } }));
  assert.deepEqual(feedback.changeStatus.mock.calls[0].arguments, [3, 'RESOLVED']);
});
const submission = {
  type: 'open-call',
  title: 'Artists open call',
  description: 'A sufficiently detailed description for the opportunity submission.',
  organiser: 'Gallery',
  eligibility: 'All artists',
  mode: 'Online',
  disciplines: ['visual'],
  deadline: '2099-12-31',
  contact: 'Organiser',
  email: 'org@example.test',
  consent: true,
};
test('submissionController: public submit stays in review and cannot submit APPROVED status', async () => {
  submissions.create = mock.fn(async (data) => data);
  const result = success(
    await invoke(submissionController().store, {
      body: { ...submission, status: 'APPROVED' },
    }),
    201,
  );
  const saved = submissions.create.mock.calls[0].arguments[0];
  assert.equal(saved.status, undefined);
  assert.equal(saved.payload.location, 'Online');
  assert.match(result.reference, /^KKK-OPP-/);
});
test('submissionController: past deadlines and missing external links are rejected', async () => {
  submissions.create = mock.fn(async (data) => data);
  failure(
    await invoke(submissionController().store, {
      body: { ...submission, deadline: '2000-01-01' },
    }),
    422,
  );
  failure(
    await invoke(submissionController().store, {
      body: { ...submission, applyVia: 'external' },
    }),
    422,
  );
  assert.equal(submissions.create.mock.callCount(), 0);
});
test('applicationController: unavailable/closed/external opportunities cannot accept applications', async () => {
  applications.create = mock.fn(async (data) => data);
  opportunities.findPublished = async () => null;
  assert.equal(
    (await invoke(applicationController().store, { params: { slug: 'hidden' } })).status,
    404,
  );
  opportunities.findPublished = async () => ({ deadline: '2000-01-01', applyVia: 'kkk' });
  failure(await invoke(applicationController().store), 422);
  opportunities.findPublished = async () => ({ deadline: '2099-12-31', applyVia: 'external' });
  failure(await invoke(applicationController().store), 422);
  assert.equal(applications.create.mock.callCount(), 0);
});
test('applicationController: accepted application stores opportunity ID and private sample', async () => {
  opportunities.findPublished = async () => ({
    id: 6,
    deadline: '2099-12-31',
    applyVia: 'kkk',
  });
  applications.create = mock.fn(async (data) => data);
  const body = {
    name: 'Artist',
    email: 'artist@example.test',
    phone: '',
    city: 'Delhi',
    discipline: 'visual',
    portfolio: 'https://example.test/portfolio',
    note: 'My original paintings explore everyday life.',
    consent: true,
  };
  const result = success(await invoke(applicationController().store, { body, file: {} }), 201);
  assert.match(result.reference, /^KKK-APP-/);
  assert.equal(result.sample, undefined);
  assert.equal(applications.create.mock.calls[0].arguments[0].opportunityId, 6);
  assert.equal(applications.create.mock.calls[0].arguments[0].sample, 'private-sample.jpg');
  applications.findById = async () => ({ sample: null });
  assert.equal(
    (await invoke(applicationController().download, { params: { id: '6' } })).status,
    404,
  );
});

for (const [name, factory, model] of [
  ['enquiryController', enquiryController, enquiries],
  ['submissionController', submissionController, submissions],
  ['applicationController', applicationController, applications],
]) {
  test(
    name + ': admin inbox pagination and review update use validated record/status',
    async () => {
      model.listForAdmin = mock.fn(async () => [{ id: 4 }]);
      model.countForAdmin = async () => 1;
      model.changeStatus = mock.fn(async () => {});
      model.review = mock.fn(async () => {});
      const controller = factory();
      assert.equal(success(await invoke(controller.index, { query: { page: '2' } })).page, 2);
      const status = name === 'enquiryController' ? 'RESOLVED' : 'APPROVED';
      success(await invoke(controller.review, { params: { id: '4' }, body: { status } }));
      const called = name === 'submissionController' ? model.review : model.changeStatus;
      assert.deepEqual(called.mock.calls[0].arguments, [4, status]);
    },
  );
}

for (const [name, factory, model] of [
  ['enquiry', enquiryController, enquiries],
  ['submission', submissionController, submissions],
  ['application', applicationController, applications],
]) {
  for (const [action, method, input] of [
    ['index', 'countForAdmin', {}],
    [
      'review',
      name === 'submission' ? 'review' : 'changeStatus',
      { params: { id: '4' }, body: { status: name === 'enquiry' ? 'READ' : 'APPROVED' } },
    ],
  ])
    test(name + 'Controller: ' + action + ' database failure propagates', async () => {
      const error = new Error('DB disconnected');
      model[method] = async () => {
        throw error;
      };
      assert.equal((await invoke(factory()[action], input)).error, error);
    });
}
test('submissionController: on-site external submission stores optional contact/image fields without leaking response', async () => {
  submissions.create = mock.fn(async (data) => data);
  const result = success(
    await invoke(submissionController().store, {
      body: {
        ...submission,
        mode: 'On-site',
        location: 'Delhi',
        applyVia: 'external',
        applyLink: 'https://example.test/apply',
        website: 'https://example.test',
        reward: 'Award',
        dates: 'January',
      },
      file: {},
    }),
    201,
  );
  const data = submissions.create.mock.calls[0].arguments[0].payload;
  assert.equal(data.location, 'Delhi');
  assert.equal(data.cover, '/test.jpg');
  assert.deepEqual(data.whatYouGet, ['Award']);
  assert.equal(result.payload, undefined);
});
test('applicationController: inbox passes status/search filters and rejects an unknown status', async () => {
  applications.listForAdmin = mock.fn(async () => []);
  applications.countForAdmin = mock.fn(async () => 0);
  const result = success(
    await invoke(applicationController().index, { query: { status: 'PENDING', q: ' Asha ' } }),
  );
  assert.deepEqual(applications.listForAdmin.mock.calls[0].arguments, [1, 10, { status: 'PENDING', q: 'Asha' }]);
  assert.deepEqual(result.counts, { PENDING: 0 });
  failure(await invoke(applicationController().index, { query: { status: 'NEW' } }), 422);
});
test('submissionController: inbox passes status/search filters and rejects an unknown status', async () => {
  submissions.listForAdmin = mock.fn(async () => []);
  submissions.countForAdmin = mock.fn(async () => 0);
  success(await invoke(submissionController().index, { query: { status: 'PENDING', q: ' Mural ' } }));
  assert.deepEqual(submissions.listForAdmin.mock.calls[0].arguments, [1, 10, { status: 'PENDING', q: 'Mural' }]);
  failure(await invoke(submissionController().index, { query: { status: 'NEW' } }), 422);
});
test('applicationController: Excel export holds only the chosen opportunity and readable values', async () => {
  opportunities.findById = async (id) => ({ id, slug: 'mural-call' });
  applications.listForOpportunity = mock.fn(async () => [{ name: 'Asha', email: 'a@example.test', phone: '', city: 'Patna', discipline: 'visual', portfolio: 'https://example.test', note: 'Hello', status: 'PENDING', createdAt: new Date('2026-12-22T20:00:00Z'), reference: 'KKK-APP-1' }]);
  const result = await invoke(applicationController().exportForOpportunity, { params: { id: '6' } });
  const text = success(result).toString('utf8');
  assert.deepEqual(applications.listForOpportunity.mock.calls[0].arguments, [6]);
  assert.equal(result.attachment, 'mural-call-applications.xlsx');
  for (const value of ['Asha', 'Visual Arts', 'Pending', '23 Dec 2026']) assert.ok(text.includes('>' + value + '<'), value);
});
test('applicationController: no sample is allowed; download lookup outage forwarded; private sample path returned only on protected download', async () => {
  opportunities.findPublished = async () => ({
    id: 6,
    deadline: '2099-12-31',
    applyVia: 'kkk',
  });
  applications.create = mock.fn(async (data) => data);
  success(
    await invoke(applicationController().store, {
      body: {
        name: 'Artist',
        email: 'a@example.test',
        city: 'Delhi',
        discipline: 'visual',
        portfolio: 'https://example.test',
        note: 'I work on original artwork every day.',
        consent: true,
      },
    }),
    201,
  );
  assert.equal(applications.create.mock.calls[0].arguments[0].sample, undefined);
  applications.findById = async () => ({ sample: 'private-sample.jpg' });
  assert.equal(
    (await invoke(applicationController().download, { params: { id: '6' } })).download,
    '/private-test/private-sample.jpg',
  );
  const error = new Error('Download lookup failed');
  applications.findById = async () => {
    throw error;
  };
  assert.equal(
    (await invoke(applicationController().download, { params: { id: '6' } })).error,
    error,
  );
});
