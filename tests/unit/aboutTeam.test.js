import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { unitDb as db } from '../helpers/controllerTest.js';
import { validateTeam } from '../../utils/teamValidation.js';
const { default: pageModel } = await import('../../models/pageModel.js');

const member = (extra = {}) => ({ id: 'a', name: 'Asha', role: 'Editor', city: '', photo: { image: '/uploads/a.jpg' }, ...extra });
const form = (extra = {}) => ({ visible: true, heading: 'Our team', note: '', members: [member()], ...extra });
const rejects = (body) => assert.throws(() => validateTeam(body), (error) => error.status === 422);

test('team validation: uploads and original cropped portraits can be mixed', () => {
  const crop = { image: 'http://localhost:3000/admin-assets/original/x.png', focus: [0.2, 0.3], zoom: 6.5 };
  const result = validateTeam(form({ members: [member({ extra: 'dropped' }), member({ id: 'b', photo: crop })] }));
  assert.deepEqual(result.members[0], member({ photo: { image: '/uploads/a.jpg', position: '50% 25%' } }));
  assert.deepEqual(result.members[1].photo, { ...crop, image: '/admin-assets/original/x.png' });
});

test('team validation: rejects empty lists, missing fields, duplicates and unsafe images', () => {
  for (const body of [undefined, {}, form({ members: [] }), form({ visible: 'yes' }), form({ heading: ' ' }), form({ members: [null] }),
    form({ members: [member({ name: '' })] }), form({ members: [member(), member()] })]) rejects(body);
  for (const image of ['', 'javascript:alert(1)', '//evil.test/a.jpg', '/uploads/../.env', 'https://evil.test/a.jpg'])
    rejects(form({ members: [member({ photo: { image } })] }));
});

test('team model: saving keeps the rest of the About page', async () => {
  const saved = { 'about-content': { founder: { name: 'Vicky' }, team: [] } };
  db.siteSection = {
    findUnique: async ({ where }) => (saved[where.key] ? { content: saved[where.key] } : null),
    upsert: mock.fn(async ({ where, create }) => { saved[where.key] = create.content; }),
  };
  db.$queryRaw = async () => [];
  db.$transaction = async (work) => work(db);
  const team = validateTeam(form({ visible: false }));
  await pageModel().saveTeam(team);
  assert.equal(saved['about-content'].founder.name, 'Vicky');
  assert.equal(saved['page-about-founder-note'].text02, 'From our founder');
  assert.deepEqual(await pageModel().getTeam(), team);
});
