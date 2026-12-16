// Explicit request fields; no arbitrary body JSON is written into the database.
import * as check from './siteValidation.js';
import { paise, rupees } from './commercePricing.js';
import { reportRange } from './commerceDates.js';
import { requestKinds, requestStatuses } from '../config/requestFields.js';
import { validatePhone } from './kycValidation.js';

export function requestTypeInput(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    check.invalid('Enter a valid request type');
  if (typeof body.active !== 'boolean') check.invalid('active must be true or false');
  return {
    code: check.text(check.slug(body.code), 'code', 1, 80),
    name: check.text(body.name, 'name', 2, 120),
    kind: check.choice(body.kind, 'kind', requestKinds),
    description: check.text(body.description || '', 'description', 0, 1000),
    active: body.active,
  };
}

export function requestInput(body, kind, today = reportRange({ period: 'today' }).from) {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    check.invalid('Enter a valid request');
  check.consent(body.consent);
  const categoryKind = check.choice(body.categoryKind, 'categoryKind', [
    'painting',
    'craft',
    'other',
  ]);
  const optionalId = (value) =>
    value === undefined || value === null || value === '' ? null : check.recordId(value);
  const data = {
    title: check.text(body.title, 'title', 3, 191),
    message: check.text(body.message, 'message', 10, 5000),
    categoryKind,
    categoryId: optionalId(body.categoryId),
    artistId: optionalId(body.artistId),
    payload: { consent: true },
  };
  if (categoryKind === 'other' && data.categoryId)
    check.invalid('Other category cannot have a catalog category ID');
  if (['SELL', 'SECOND_HAND'].includes(kind)) {
    if (categoryKind === 'other' || !data.categoryId)
      check.invalid('Choose an active painting/craft category');
    if (data.artistId)
      check.invalid('Artist selection is only for booking/collaboration requests');
    const amount = paise(body.price);
    if (amount <= 0 || amount > 99999999)
      check.invalid('Enter a price between 0.01 and 999999.99');
    const images = body.images;
    if (
      !Array.isArray(images) ||
      images.length < 1 ||
      images.length > 6 ||
      images.some(
        (value) =>
          typeof value !== 'string' ||
          !/^\/uploads\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(value),
      )
    ) {
      check.invalid('Provide 1–6 uploaded artwork image URLs');
    }
    const contactPhone = body.contactPhone ? validatePhone(body.contactPhone, true) : '';
    data.payload = {
      consent: true,
      price: (amount / 100).toFixed(2),
      images,
      quantity: check.integer(body.quantity ?? 1, 'quantity', 1, 1000),
      material: check.text(body.material || '', 'material', 1, 191),
      size: check.text(body.size || '', 'dimensions / size', 2, 191),
      ...(contactPhone ? { contactPhone } : {}),
      condition: check.choice(
        body.condition,
        'condition',
        kind === 'SECOND_HAND' ? ['USED_GOOD', 'USED_FAIR', 'RESTORED'] : ['NEW', 'HANDMADE'],
      ),
    };
    if (kind === 'SECOND_HAND')
      data.payload.ownershipNote = check.text(body.ownershipNote, 'ownershipNote', 10, 2000);
  } else if (kind === 'BOOK_ARTIST') {
    if (!data.artistId) check.invalid('Choose an artist to book');
    const scheduledDate = check.date(body.scheduledDate, 'scheduledDate');
    if (scheduledDate < today)
      check.invalid('Booking date must be today or later (India time)');
    const budget =
      body.price !== undefined && String(body.price).trim() !== ''
        ? rupees(paise(String(body.price).trim()))
        : '';
    data.payload = {
      consent: true,
      scheduledDate,
      location: check.text(body.location, 'location', 2, 500),
      duration: check.text(body.duration, 'duration', 2, 191),
      ...(budget ? { price: budget } : {}),
    };
  } else if (kind === 'COLLABORATION') {
    const budget =
      body.price !== undefined && String(body.price).trim() !== ''
        ? rupees(paise(String(body.price).trim()))
        : '';
    data.payload = {
      consent: true,
      brandName: check.text(body.brandName, 'brandName', 2, 191),
      proposal: check.text(body.proposal, 'proposal', 10, 5000),
      website: body.website ? check.url(body.website, 'website') : '',
      ...(budget ? { price: budget } : {}),
    };
  } else if (kind !== 'OTHER') check.invalid('Unsupported request kind');
  return data;
}

// Default is ALL dates. Explicit date filters use the existing IST date helper.
export function requestFilters(query) {
  const filters = {};
  if (query.typeId) filters.typeId = check.recordId(query.typeId);
  if (query.status) filters.status = check.choice(query.status, 'status', requestStatuses);
  if (query.categoryKind)
    filters.categoryKind = check.choice(query.categoryKind, 'categoryKind', [
      'painting',
      'craft',
      'other',
    ]);
  if (query.categoryId) {
    if (!filters.categoryKind || filters.categoryKind === 'other')
      check.invalid('categoryId requires painting/craft categoryKind');
    filters.categoryId = check.recordId(query.categoryId);
  }
  if (query.from || query.to || query.period) {
    const range = reportRange({ ...query, period: query.period || 'custom' });
    filters.createdAt = { gte: range.start, lt: range.end };
  }
  const page = check.integer(query.page || 1, 'page', 1, 100000);
  return { filters, page, limit: 10 };
}

export function requestListingInput(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    check.invalid('Enter valid price and stock values');
  const amount = paise(body.price);
  if (amount <= 0 || amount > 99999999)
    check.invalid('Enter a price between 0.01 and 999999.99');
  const stock = check.integer(body.stock, 'stock', 0, 1000);
  const data = { price: (amount / 100).toFixed(2), stock };

  if (body.title !== undefined) data.title = check.text(body.title, 'title', 3, 191);
  if (body.about !== undefined) data.about = check.text(body.about, 'about', 10, 5000);
  if (body.size !== undefined) data.size = check.text(body.size || '', 'size', 0, 191);
  if (body.material !== undefined)
    data.material = check.text(body.material || '', 'material', 0, 191);
  if (body.condition !== undefined)
    data.condition = check.choice(body.condition, 'condition', [
      'NEW',
      'HANDMADE',
      'USED_GOOD',
      'USED_FAIR',
      'RESTORED',
    ]);
  if (body.ownershipNote !== undefined)
    data.ownershipNote = check.text(body.ownershipNote, 'ownershipNote', 10, 2000);
  if (body.active !== undefined) {
    if (typeof body.active !== 'boolean') check.invalid('active must be true or false');
    data.active = body.active;
  }
  if (body.images !== undefined) {
    const images = body.images;
    if (
      !Array.isArray(images) ||
      images.length < 1 ||
      images.length > 6 ||
      images.some(
        (value) =>
          typeof value !== 'string' ||
          !/^\/uploads\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(value),
      )
    ) {
      check.invalid('Provide 1–6 uploaded artwork image URLs');
    }
    data.images = images;
  }
  return data;
}
