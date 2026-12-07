// Real HTTP regressions for the new page-wise controllers. Temporary fixtures only.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { db } from '../config/db.js';

export async function checkExplicitModules({
  request,
  status,
  adminCookie,
  vendorCookie,
  vendorId,
  profileId,
  image,
  marker,
}) {
  const rows = [];
  const uploads = new Set();
  function form(values, imageNames = []) {
    const body = new FormData();
    for (const [key, value] of Object.entries(values)) body.set(key, String(value));
    for (const name of imageNames)
      body.set(name, new Blob([image], { type: 'image/jpeg' }), 'fixture.jpg');
    return body;
  }
  function keep(table, row, imageNames = []) {
    rows.push({ table, id: row.id });
    for (const name of imageNames)
      if (row[name]?.startsWith('/uploads/')) uploads.add(row[name]);
    return row;
  }
  async function catalogCreate(section, table, values, imageNames = []) {
    status(
      await request(`/admin/${section}/create`, {
        method: 'POST',
        cookie: vendorCookie,
        body: form(values, imageNames),
      }),
      201,
    );
    const list = status(await request(`/admin/${section}`, { cookie: vendorCookie }), 200);
    const nameField = ['product_name', 'category_name', 'story_title'].find(
      (key) => values[key] !== undefined,
    );
    const row = list.rows.find((item) => item[nameField] === values[nameField]);
    assert.ok(row, section + ': created row appears in owner list');
    return keep(table, row, imageNames);
  }
  try {
    status(
      await request(`/admin/artist_profiles/${profileId}/status`, {
        method: 'POST',
        cookie: vendorCookie,
        body: { status: '1' },
      }),
      200,
    );
    const artCategory = await catalogCreate('art_category', 'artCategory', {
      category_name: marker + ' Art',
      status: '1',
    });
    const craftCategory = await catalogCreate('craft_categories', 'craftCategory', {
      category_name: marker + ' Craft',
      status: '1',
    });
    for (const [section, category] of [
      ['art_category', artCategory],
      ['craft_categories', craftCategory],
    ]) {
      status(
        await request(`/admin/${section}/${category.id}/edit`, { cookie: adminCookie }),
        404,
      );
      status(
        await request(`/admin/${section}/${category.id}/edit`, {
          method: 'POST',
          cookie: vendorCookie,
          body: form({ category_name: marker + ' Edited ' + section, status: '1' }),
        }),
        200,
      );
      const edited = status(
        await request(`/admin/${section}/${category.id}/edit`, { cookie: vendorCookie }),
        200,
      );
      assert.ok(edited.row.category_name.includes('Edited'));
    }
    const shared = {
      status: '1',
      artist_id: profileId,
      about: 'Local integration fixture description',
      stock: '2',
      price: '150.25',
      additional_information: '{"note":"fixture"}',
    };
    const catalog = [
      {
        section: 'art_products',
        table: 'artProduct',
        publicPath: 'paintings',
        title: 'product_name',
        images: ['image_one', 'image_two', 'image_three'],
        values: {
          ...shared,
          product_name: marker + ' Painting',
          art_category_id: artCategory.id,
          style: 'Oil',
          size: '20 x 30',
          year: '2026',
          framming: 'No',
          authenticity: 'Original',
          sku: marker + '-p',
          featured: '0',
        },
      },
      {
        section: 'craft_products',
        table: 'craftProduct',
        publicPath: 'crafts',
        title: 'product_name',
        images: ['image_one', 'image_two', 'image_three'],
        values: {
          ...shared,
          product_name: marker + ' Craft',
          category_id: craftCategory.id,
          Material: 'Clay',
          Size: '10 cm',
          made_in: 'Jaipur',
          made_by: 'Test artist',
          sku: marker + '-c',
        },
      },
      {
        section: 'artist_stories',
        table: 'artistStory',
        publicPath: 'stories',
        title: 'story_title',
        images: ['image_one', 'image_two', 'image_three', 'image_four'],
        values: {
          status: '1',
          artist_id: profileId,
          story_title: marker + ' Story',
          kind: 'Journey',
          art_form: 'Painting',
          from_date: '2026-12-03',
          published_name: 'Test author',
          film_name: '',
          hasVideo: '0',
          readTime: '2 min',
          youtubeId: '',
          excerpt: 'Fixture excerpt',
          story: 'Original fixture paragraph',
        },
      },
    ];
    for (const item of catalog) {
      const row = await catalogCreate(item.section, item.table, item.values, item.images);
      assert.equal(row.vender_id, vendorId);
      assert.equal(row.artist_id, profileId);
      status(await request(`/${item.publicPath}/${row.id}`), 200);
      const changed = { ...item.values, [item.title]: marker + ' Edited ' + item.section };
      status(
        await request(`/admin/${item.section}/${row.id}/edit`, {
          method: 'POST',
          cookie: vendorCookie,
          body: form(changed),
        }),
        200,
      );
      const edit = status(
        await request(`/admin/${item.section}/${row.id}/edit`, { cookie: vendorCookie }),
        200,
      );
      assert.equal(edit.row[item.title], changed[item.title]);
      assert.equal(
        edit.row[item.images[0]],
        row[item.images[0]],
        'edit without upload retains image',
      );
      status(
        await request(`/admin/${item.section}/${row.id}/status`, {
          method: 'POST',
          cookie: vendorCookie,
          body: { status: '0' },
        }),
        200,
      );
      status(await request(`/${item.publicPath}/${row.id}`), 404);
    }
    console.log(
      'PASS explicit category/painting/craft/story create, edit, ownership, retained images and publication',
    );

    const recordCases = [
      [
        'podcasts',
        'podcast',
        'thumbnail',
        {
          number: '99',
          category: 'street',
          description: 'Fixture podcast',
          guestName: 'Test guest',
          guestDiscipline: 'Craft',
          duration: '5 min',
          publishedAt: '2026-12-03',
          youtubeId: '',
        },
      ],
      [
        'opportunities',
        'opportunity',
        'cover',
        {
          type: 'open-call',
          disciplines: '["visual"]',
          description: 'Fixture opportunity',
          organiser: 'Test organiser',
          eligibility: 'Test eligibility',
          reward: '',
          deadline: '2099-01-01',
          mode: 'Online',
          location: 'Online',
          dates: '',
          about: 'Fixture about',
          whatYouGet: '["Fixture"]',
          whoCanApply: '["Artists"]',
          steps: '["Apply"]',
          keepReady: '["Portfolio"]',
          applyVia: 'kkk',
          applyLink: '',
        },
      ],
      [
        'news',
        'newsArticle',
        'cover',
        {
          category: 'announcement',
          excerpt: 'Fixture excerpt',
          body: 'Fixture body',
          publishedAt: '2026-12-03',
          readTime: '1 min',
        },
      ],
    ];
    for (const [section, table, imageName, extra] of recordCases) {
      status(await request(`/admin/site/${section}`, { cookie: vendorCookie }), 403);
      status(await request(`/admin/site/${section}/edit/new`, { cookie: adminCookie }), 200);
      const values = {
        ...extra,
        title: marker + ' ' + section,
        slug: marker + '-' + section,
        active: 'true',
        sortOrder: '0',
      };
      const saved = status(
        await request(`/admin/site/${section}/edit/new`, {
          method: 'POST',
          cookie: adminCookie,
          body: form(values, [imageName]),
        }),
        200,
      );
      const row = keep(table, saved.row, [imageName]);
      status(await request(`/${section}/${values.slug}`), 200);
      const list = status(await request(`/${section}`), 200);
      assert.ok(list.data.some((item) => item.slug === values.slug));
      const updated = status(
        await request(`/admin/site/${section}/edit/${row.id}`, {
          method: 'POST',
          cookie: adminCookie,
          body: form({ ...values, title: marker + ' Updated' }),
        }),
        200,
      );
      assert.equal(updated.row[imageName], row[imageName]);
      status(
        await request(`/admin/site/${section}/${row.id}/toggle`, {
          method: 'POST',
          cookie: adminCookie,
        }),
        200,
      );
      status(await request(`/${section}/${values.slug}`), 404);
      status(
        await request(`/admin/site/${section}/${row.id}/delete`, {
          method: 'POST',
          cookie: adminCookie,
        }),
        200,
      );
    }
    for (const [section, table, extra] of [
      ['banners', 'banner', { tagline: 'Test tagline', accent: 'Test accent' }],
      ['crafts', 'craft', { category: 'Test category' }],
    ]) {
      const values = {
        ...extra,
        title: marker + ' home-' + section,
        subtitle: 'Fixture subtitle',
        active: 'on',
        sortOrder: '0',
      };
      status(
        await request(`/admin/content/${section}/edit/new`, { cookie: adminCookie }),
        200,
      );
      status(
        await request(`/admin/content/${section}/edit/new`, {
          method: 'POST',
          cookie: adminCookie,
          body: form(values, ['image']),
        }),
        200,
      );
      const row = await db[table].findFirstOrThrow({ where: { title: values.title } });
      keep(table, row, ['image']);
      status(
        await request(`/admin/content/${section}/edit/${row.id}`, {
          method: 'POST',
          cookie: adminCookie,
          body: form({ ...values, subtitle: 'Updated subtitle' }),
        }),
        200,
      );
      const edit = status(
        await request(`/admin/content/${section}/edit/${row.id}`, { cookie: adminCookie }),
        200,
      );
      assert.equal(edit.row.image, row.image);
      assert.equal(edit.row.subtitle, 'Updated subtitle');
      const published = status(await request(`/homepage/${section}`), 200);
      assert.ok(published.data.some((item) => item.id === row.id));
      status(
        await request(`/admin/content/${section}/${row.id}/toggle`, {
          method: 'POST',
          cookie: adminCookie,
        }),
        200,
      );
      const hidden = status(await request(`/homepage/${section}`), 200);
      assert.ok(!hidden.data.some((item) => item.id === row.id));
      status(
        await request(`/admin/content/${section}/${row.id}/delete`, {
          method: 'POST',
          cookie: adminCookie,
        }),
        200,
      );
    }
    console.log(
      'PASS podcast/opportunity/news and both homepage controllers, retained uploads, publication and delete',
    );
  } finally {
    for (const { table, id } of rows.toReversed()) {
      if (['artProduct', 'craftProduct'].includes(table))
        await db.commerceEntry.deleteMany({
          where: {
            product_type: table === 'artProduct' ? 'painting' : 'craft',
            product_id: id,
            kind: { in: ['STOCK_OPENING', 'STOCK_ADJUSTED'] },
          },
        });
      await db[table].deleteMany({ where: { id } });
    }
    const uploadDir = new URL('../uploads/', import.meta.url);
    for (const file of uploads)
      await fs.unlink(new URL(path.basename(file), uploadDir)).catch(() => {});
  }
}
