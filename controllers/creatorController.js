// Creator Studio submissions for approved Artist and Organiser website accounts.
import creatorWorkflowModel from '../models/creatorWorkflowModel.js';
import { db } from '../config/db.js';
import * as catalogCheck from '../utils/catalogValidation.js';
import * as siteCheck from '../utils/siteValidation.js';
import { eventBookingFields } from '../utils/eventBooking.js';
import { saveImage } from '../utils/images.js';
import { removeNewImages } from '../utils/formImages.js';

const CREATOR_ROLES = ['artist', 'organiser'];
const VALID_KINDS = ['artist_profile', 'artist_story', 'podcast', 'event'];

function requireCreator(req) {
  if (!CREATOR_ROLES.includes(req.account?.role)) {
    throw Object.assign(
      new Error('Only approved Artist or Organiser accounts can submit content here.'),
      { status: 403 },
    );
  }
}

function uploadPath(value, label) {
  if (typeof value !== 'string' || !/^\/uploads\/[\w-]+\.(png|jpg|webp)$/i.test(value.trim())) {
    siteCheck.invalid(`Upload a valid ${label}`);
  }
  return value.trim();
}

function cleanAchievements(value) {
  const list = Array.isArray(value)
    ? value
    : typeof value === 'string' && value.trim()
      ? catalogCheck.stringArray(value, 'Achievements')
      : [];
  return list
    .map((item) => String(item || '').trim())
    .filter(Boolean)
    .slice(0, 20);
}

function cleanSocials(value) {
  const raw =
    value && typeof value === 'object' && !Array.isArray(value)
      ? value
      : typeof value === 'string' && value.trim()
        ? catalogCheck.jsonObject(value, 'Social links')
        : {};
  const result = {};
  for (const key of ['instagram', 'website', 'youtube']) {
    const val = typeof raw[key] === 'string' ? raw[key].trim() : '';
    if (val) result[key] = val.slice(0, 300);
  }
  return result;
}

async function validatePayload(kind, body) {
  if (kind === 'artist_profile') {
    const payload = {
      artist_name: catalogCheck.text(body.artist_name, 'Artist name', false),
      state_name: catalogCheck.text(body.state_name, 'State', false),
      district_name: catalogCheck.text(body.district_name, 'District / city', false),
      artist_quotes: catalogCheck.text(body.artist_quotes, 'Quote', false),
      artist_sub_quotes: catalogCheck.text(body.artist_sub_quotes, 'Short introduction', false),
      work_experience: catalogCheck.text(body.work_experience, 'Experience', false),
      work_country: catalogCheck.text(body.work_country, 'Country', false),
      work_type: catalogCheck.text(body.work_type, 'Discipline', false),
      artForm: catalogCheck.text(body.artForm, 'Art form', false),
      region: catalogCheck.text(body.region, 'Region', false),
      works: catalogCheck.integer(String(body.works ?? '0'), 'Number of works'),
      years: catalogCheck.integer(String(body.years ?? '0'), 'Years of practice'),
      commissions: body.commissions === true || body.commissions === '1' || body.commissions === 'true',
      bio: catalogCheck.text(body.bio, 'Biography', false, 15000),
      achievements: cleanAchievements(body.achievements),
      socials: cleanSocials(body.socials),
      portrait: uploadPath(body.portrait, 'Portrait image'),
      cover: uploadPath(body.cover, 'Cover image'),
    };
    return { title: payload.artist_name, payload };
  }

  if (kind === 'artist_story') {
    const artistId = catalogCheck.recordId(body.artist_id);
    const artist = await db.artistProfile.findFirst({
      where: { id: artistId, status: true },
      select: { id: true, artist_name: true },
    });
    if (!artist) siteCheck.invalid('Selected artist profile is not active');
    const payload = {
      artist_id: artist.id,
      artistName: artist.artist_name,
      story_title: catalogCheck.text(body.story_title, 'Story title', false),
      kind: catalogCheck.choice(body.kind, 'Story kind', ['Journey', 'Process', 'Interview', 'Struggle']),
      art_form: catalogCheck.text(body.art_form, 'Art form', false),
      from_date: catalogCheck.date(body.from_date, 'Published date'),
      published_name: catalogCheck.text(body.published_name, 'Published by', false),
      film_name: catalogCheck.text(body.film_name || '', 'Film name', true),
      hasVideo: body.hasVideo === true || body.hasVideo === '1' || body.hasVideo === 'true',
      readTime: catalogCheck.text(body.readTime, 'Reading time', false),
      youtubeId: catalogCheck.youtube(body.youtubeId || '', 'YouTube ID'),
      excerpt: catalogCheck.text(body.excerpt, 'Short excerpt', false, 15000),
      story: catalogCheck.text(body.story, 'Full story', false, 15000),
      image_one: uploadPath(body.image_one, 'Cover image'),
      image_two: uploadPath(body.image_two, 'Gallery image 1'),
      image_three: uploadPath(body.image_three, 'Gallery image 2'),
      image_four: uploadPath(body.image_four, 'Gallery image 3'),
    };
    return { title: payload.story_title, payload };
  }

  if (kind === 'podcast') {
    const slug = siteCheck.slug(body.slug);
    const taken = await db.podcast.findUnique({ where: { slug }, select: { id: true } });
    if (taken) siteCheck.invalid(`Podcast slug "${slug}" is already taken`);
    const payload = {
      title: siteCheck.text(body.title || '', 'Title', 1, 191),
      slug,
      number: siteCheck.integer(body.number, 'Episode number', 1, 100000),
      category: siteCheck.choice(body.category, 'Category', ['interview', 'street', 'studio']),
      description: siteCheck.text(body.description || '', 'Description', 1, 10000),
      guestName: siteCheck.text(body.guestName || '', 'Guest name', 1, 191),
      guestDiscipline: siteCheck.text(body.guestDiscipline || '', 'Guest discipline', 1, 191),
      duration: siteCheck.text(body.duration || '', 'Duration', 1, 191),
      publishedAt: siteCheck.date(body.publishedAt, 'Published date'),
      youtubeId: siteCheck.youtube(body.youtubeId || ''),
      thumbnail: uploadPath(body.thumbnail, 'Thumbnail image'),
    };
    return { title: payload.title, payload };
  }

  if (kind === 'event') {
    const slug = siteCheck.slug(body.slug);
    const taken = await db.event.findUnique({ where: { slug }, select: { id: true } });
    if (taken) siteCheck.invalid(`Event slug "${slug}" is already taken`);
    const startDate = siteCheck.date(body.startDate, 'Start date');
    const endDate = body.endDate ? siteCheck.date(body.endDate, 'End date') : null;
    if (endDate && endDate < startDate) siteCheck.invalid('End date must follow start date');
    const payload = {
      title: siteCheck.text(body.title || '', 'Title', 1, 191),
      slug,
      type: siteCheck.choice(body.type, 'Event type', ['exhibition', 'workshop', 'fair', 'competition', 'cultural']),
      description: siteCheck.text(body.description || '', 'Description', 1, 10000),
      startDate,
      endDate,
      time: siteCheck.text(body.time || '', 'Time', 1, 191),
      venue: siteCheck.text(body.venue || '', 'Venue', 1, 191),
      city: siteCheck.text(body.city || '', 'City', 1, 191),
      price: siteCheck.text(body.price || '', 'Display price', 1, 191),
      status: siteCheck.text(body.status || '', 'Status badge', 0, 191),
      cta: siteCheck.choice(body.cta || 'register', 'CTA', ['register', 'enquire']),
      registerUrl: body.registerUrl ? siteCheck.url(body.registerUrl, 'Register URL') : '',
      cover: uploadPath(body.cover, 'Cover image'),
      ...eventBookingFields(body),
    };
    return { title: payload.title, payload };
  }

  siteCheck.invalid('Choose Artist Profile, Artist Story, Street Podcast, or Event');
}

export default function creatorController() {
  const workflow = creatorWorkflowModel();

  return {
    async uploadImages(req, res, next) {
      const uploaded = [];
      try {
        requireCreator(req);
        if (!req.files?.length) siteCheck.invalid('Upload 1–4 PNG, JPEG, or WebP images');
        for (const file of req.files) {
          uploaded.push(await saveImage(file));
        }
        return res.status(201).json({ images: uploaded });
      } catch (error) {
        await removeNewImages(uploaded);
        return next(error);
      }
    },

    async mine(req, res, next) {
      try {
        requireCreator(req);
        const [rows, vendorState, artistRows] = await Promise.all([
          workflow.listCreatorSubmissions({ userId: req.account.id }),
          workflow.getVendorState(),
          db.artistProfile.findMany({
            where: { status: true },
            select: { id: true, artist_name: true },
            orderBy: { artist_name: 'asc' },
          }),
        ]);
        const hiddenIds = new Set((vendorState?.artistProfiles || []).map(Number));
        const artistOptions = artistRows.filter((artist) => !hiddenIds.has(artist.id));
        return res.json({ rows, artistOptions });
      } catch (error) {
        return next(error);
      }
    },

    async store(req, res, next) {
      try {
        requireCreator(req);
        const kind = typeof req.body?.kind === 'string' ? req.body.kind.trim() : '';
        if (!VALID_KINDS.includes(kind)) {
          siteCheck.invalid('Invalid submission type');
        }
        const { title, payload } = await validatePayload(kind, req.body?.payload || {});
        const row = await workflow.submitCreatorContent(req.account, kind, title, payload);
        return res.status(201).json({
          message: 'Submitted for admin approval. It will appear publicly once approved.',
          row,
        });
      } catch (error) {
        return next(error);
      }
    },

    async adminIndex(req, res, next) {
      try {
        const status = ['PENDING', 'APPROVED', 'REJECTED'].includes(req.query.status) ? req.query.status : '';
        const kind = VALID_KINDS.includes(req.query.kind) ? req.query.kind : '';
        const rows = await workflow.listCreatorSubmissions({ status, kind });
        return res.json({ rows });
      } catch (error) {
        return next(error);
      }
    },

    async adminReview(req, res, next) {
      try {
        const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
        const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
        const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 1000) : '';
        const row = await workflow.reviewCreatorSubmission(id, status, req.account.id, adminNote);
        return res.json({
          message: status === 'APPROVED' ? 'Submission approved and published to the website' : 'Submission rejected',
          row,
        });
      } catch (error) {
        return next(error);
      }
    },
  };
}
