import { randomUUID } from 'node:crypto';
import { db } from '../config/db.js';
import { nextSequence } from '../utils/sequence.js';

const SECTION_KEY = 'internal-creator-workflow';
const SECTION_LABEL = 'Internal Creator & Approval Workflow';

const problem = (status, message) => Object.assign(new Error(message), { status });

function emptyState() {
  return {
    userPhones: {},
    vendorKyc: {},
    roleRequests: {},
    creatorSubmissions: [],
    vendorPending: {
      artistProfiles: [],
      podcasts: {},
      events: {},
    },
  };
}

function normalizeState(raw) {
  const base = emptyState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  return {
    userPhones:
      raw.userPhones && typeof raw.userPhones === 'object' && !Array.isArray(raw.userPhones)
        ? raw.userPhones
        : {},
    vendorKyc:
      raw.vendorKyc && typeof raw.vendorKyc === 'object' && !Array.isArray(raw.vendorKyc)
        ? raw.vendorKyc
        : {},
    roleRequests:
      raw.roleRequests && typeof raw.roleRequests === 'object' && !Array.isArray(raw.roleRequests)
        ? raw.roleRequests
        : {},
    creatorSubmissions: Array.isArray(raw.creatorSubmissions) ? raw.creatorSubmissions : [],
    vendorPending: {
      artistProfiles: Array.isArray(raw.vendorPending?.artistProfiles)
        ? raw.vendorPending.artistProfiles.map(Number).filter(Boolean)
        : [],
      podcasts:
        raw.vendorPending?.podcasts && typeof raw.vendorPending.podcasts === 'object'
          ? raw.vendorPending.podcasts
          : {},
      events:
        raw.vendorPending?.events && typeof raw.vendorPending.events === 'object'
          ? raw.vendorPending.events
          : {},
    },
  };
}

async function readState(client = db) {
  const row = await client.siteSection.findUnique({ where: { key: SECTION_KEY } });
  return normalizeState(row?.content);
}

async function mutateState(updater) {
  return db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT \`key\` FROM SiteSection WHERE \`key\` = ${SECTION_KEY} FOR UPDATE`;
      const existing = await tx.siteSection.findUnique({ where: { key: SECTION_KEY } });
      const state = normalizeState(existing?.content);
      const result = await updater(state, tx);
      await tx.siteSection.upsert({
        where: { key: SECTION_KEY },
        update: { content: state },
        create: { key: SECTION_KEY, label: SECTION_LABEL, content: state },
      });
      return result;
    },
    { isolationLevel: 'ReadCommitted', timeout: 25000 },
  );
}

export default function creatorWorkflowModel() {
  return {
    // Internal model snapshot. Dashboard responses expose summary fields only.
    async dashboardState() {
      return readState();
    },
    async getUserPhone(userId) {
      const state = await readState();
      return state.userPhones[String(userId)] || '';
    },

    async setUserPhone(userId, phone) {
      return mutateState(async (state) => {
        state.userPhones[String(userId)] = phone;
        return phone;
      });
    },

    async getAllUserPhones() {
      const state = await readState();
      return state.userPhones || {};
    },

    async getVendorKyc(adminId) {
      const state = await readState();
      return state.vendorKyc[String(adminId)] || null;
    },

    async getAllVendorKycs() {
      const state = await readState();
      return state.vendorKyc || {};
    },

    async ensurePendingVendorKyc(adminId, seed = {}) {
      return mutateState(async (state) => {
        const key = String(adminId);
        const now = new Date().toISOString();
        const current = state.vendorKyc[key];
        if (current) return current;
        const entry = {
          adminId: Number(adminId),
          username: seed.username || '',
          email: seed.email || '',
          linkedUserId: seed.linkedUserId ? Number(seed.linkedUserId) : null,
          roleRequested: seed.roleRequested || 'vendor',
          fullName: seed.fullName || '',
          aadharNumber: seed.aadharNumber || '',
          panNumber: seed.panNumber || '',
          companyName: seed.companyName || '',
          gstNumber: seed.gstNumber || '',
          phone: seed.phone || '',
          address: seed.address || '',
          aadharImage: seed.aadharImage || '',
          panImage: seed.panImage || '',
          status: seed.status || 'NOT_SUBMITTED',
          adminNote: '',
          createdAt: now,
          updatedAt: now,
        };
        state.vendorKyc[key] = entry;
        return entry;
      });
    },

    async submitVendorKyc(adminId, kycData) {
      return mutateState(async (state) => {
        const key = String(adminId);
        const prev = state.vendorKyc[key] || {};
        const now = new Date().toISOString();
        const next = {
          ...prev,
          adminId: Number(adminId),
          ...kycData,
          status: 'PENDING',
          adminNote: '',
          createdAt: prev.createdAt || now,
          submittedAt: now,
          updatedAt: now,
        };
        state.vendorKyc[key] = next;
        if (next.linkedUserId && next.phone) {
          state.userPhones[String(next.linkedUserId)] = next.phone;
        }
        return next;
      });
    },

    async listVendorKycs() {
      const state = await readState();
      const rows = Object.values(state.vendorKyc || {});
      const order = { PENDING: 0, NOT_SUBMITTED: 1, REJECTED: 2, APPROVED: 3 };
      return rows.sort((a, b) => {
        const diff = (order[a.status] ?? 9) - (order[b.status] ?? 9);
        if (diff !== 0) return diff;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      });
    },

    async reviewVendorKyc(adminId, status, reviewerId, adminNote = '') {
      if (!['APPROVED', 'REJECTED'].includes(status)) {
        throw problem(422, 'Status must be APPROVED or REJECTED');
      }
      return mutateState(async (state, tx) => {
        const key = String(adminId);
        const record = state.vendorKyc[key];
        if (!record) throw problem(404, 'Vendor verification application not found');
        if (record.status !== 'PENDING') {
          throw problem(409, 'This vendor verification request has already been reviewed');
        }
        const now = new Date().toISOString();
        const updated = {
          ...record,
          status,
          adminNote,
          reviewedBy: reviewerId,
          reviewedAt: now,
          updatedAt: now,
        };
        state.vendorKyc[key] = updated;

        if (record.linkedUserId) {
          const user = await tx.user.findUnique({ where: { id: Number(record.linkedUserId) } });
          if (user) {
            if (status === 'APPROVED') {
              await tx.user.update({
                where: { id: user.id },
                data: {
                  status: 'APPROVED',
                  role: ['artist', 'organiser'].includes(record.roleRequested)
                    ? record.roleRequested
                    : user.role,
                },
              });
            }
            const roleReq = state.roleRequests[String(user.id)];
            if (roleReq && roleReq.status === 'PENDING') {
              state.roleRequests[String(user.id)] = {
                ...roleReq,
                status,
                adminNote,
                reviewedBy: reviewerId,
                updatedAt: now,
              };
            }
          }
        }
        return updated;
      });
    },

    async getUserRoleRequest(userId) {
      const state = await readState();
      return state.roleRequests[String(userId)] || null;
    },

    async submitRoleRequest(user, requestedRole, note, kycData = null) {
      if (user.role !== 'buyer') {
        throw problem(409, 'Only Art lover accounts can request a profile switch');
      }
      if (!['artist', 'organiser'].includes(requestedRole)) {
        throw problem(422, 'Choose Artist or Organiser');
      }
      return mutateState(async (state) => {
        const key = String(user.id);
        const now = new Date().toISOString();
        const next = {
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
          currentRole: user.role,
          requestedRole,
          note,
          ...(kycData ? { kyc: kycData } : {}),
          status: 'PENDING',
          adminNote: '',
          createdAt: now,
          updatedAt: now,
        };
        state.roleRequests[key] = next;
        if (kycData?.phone) {
          state.userPhones[key] = kycData.phone;
        }
        if (kycData?.linkedAdminId) {
          state.vendorKyc[String(kycData.linkedAdminId)] = {
            adminId: Number(kycData.linkedAdminId),
            username: kycData.adminUsername || user.email,
            email: user.email,
            linkedUserId: user.id,
            roleRequested: requestedRole,
            ...kycData,
            status: 'PENDING',
            adminNote: '',
            createdAt: now,
            updatedAt: now,
          };
        }
        return next;
      });
    },

    async listRoleRequests() {
      const state = await readState();
      const rows = Object.values(state.roleRequests);
      const order = { PENDING: 0, APPROVED: 1, REJECTED: 2 };
      return rows.sort((a, b) => {
        const diff = (order[a.status] ?? 9) - (order[b.status] ?? 9);
        if (diff !== 0) return diff;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      });
    },

    async reviewRoleRequest(userId, status, adminId, adminNote = '') {
      if (!['APPROVED', 'REJECTED'].includes(status)) {
        throw problem(422, 'Status must be APPROVED or REJECTED');
      }
      return mutateState(async (state, tx) => {
        const key = String(userId);
        const record = state.roleRequests[key];
        if (!record) throw problem(404, 'Role switch request not found');
        if (record.status !== 'PENDING') {
          throw problem(409, 'This role switch request has already been reviewed');
        }
        const user = await tx.user.findUnique({ where: { id: userId } });
        if (!user) throw problem(404, 'User not found');

        if (status === 'APPROVED') {
          await tx.user.update({
            where: { id: userId },
            data: { role: record.requestedRole, status: 'APPROVED' },
          });
        }
        const now = new Date().toISOString();
        const updated = {
          ...record,
          status,
          adminNote,
          reviewedBy: adminId,
          updatedAt: now,
        };
        state.roleRequests[key] = updated;
        const linkedAdminId = record.kyc?.linkedAdminId;
        if (linkedAdminId && state.vendorKyc[String(linkedAdminId)]) {
          state.vendorKyc[String(linkedAdminId)] = {
            ...state.vendorKyc[String(linkedAdminId)],
            status,
            adminNote,
            reviewedBy: adminId,
            updatedAt: now,
          };
        }
        return updated;
      });
    },

    // Vendor approval & ownership helpers (zero SQL schema change)
    async getVendorState() {
      const state = await readState();
      return state.vendorPending;
    },

    async markVendorProfilePending(profileId) {
      return mutateState(async (state) => {
        const id = Number(profileId);
        if (!state.vendorPending.artistProfiles.includes(id)) {
          state.vendorPending.artistProfiles.push(id);
        }
      });
    },

    async clearVendorProfilePending(profileId) {
      return mutateState(async (state) => {
        const id = Number(profileId);
        state.vendorPending.artistProfiles = state.vendorPending.artistProfiles.filter(
          (value) => Number(value) !== id,
        );
      });
    },

    async trackVendorSiteRecord(kind, recordId, ownerId, ownerName = '') {
      return mutateState(async (state) => {
        const bucket = state.vendorPending[kind] || {};
        bucket[String(recordId)] = {
          ownerId: Number(ownerId),
          ownerName,
          status: 'PENDING',
          updatedAt: new Date().toISOString(),
        };
        state.vendorPending[kind] = bucket;
      });
    },

    async setVendorSiteApproval(kind, recordId, active) {
      return mutateState(async (state) => {
        const entry = state.vendorPending[kind]?.[String(recordId)];
        if (entry) {
          entry.status = active ? 'APPROVED' : 'PENDING';
          entry.updatedAt = new Date().toISOString();
        }
      });
    },

    async removeVendorSiteRecord(kind, recordId) {
      return mutateState(async (state) => {
        if (state.vendorPending[kind]) {
          delete state.vendorPending[kind][String(recordId)];
        }
      });
    },

    // Creator content submissions for approved Artist / Organiser website users
    async listCreatorSubmissions({ userId = null, status = '', kind = '' } = {}) {
      const state = await readState();
      return state.creatorSubmissions
        .filter((row) => {
          if (userId !== null && Number(row.userId) !== Number(userId)) return false;
          if (status && row.status !== status) return false;
          if (kind && row.kind !== kind) return false;
          return true;
        })
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    },

    async submitCreatorContent(user, kind, title, payload) {
      return mutateState(async (state, tx) => {
        const now = new Date().toISOString();
        const reference = await nextSequence(
          tx,
          'creatorSubmission',
          'KKK-CRT-',
          4,
          state.creatorSubmissions.length,
        );
        const entry = {
          id: randomUUID(),
          reference,
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
          userRole: user.role,
          kind,
          title,
          payload,
          status: 'PENDING',
          adminNote: '',
          publishedId: null,
          publicPath: null,
          createdAt: now,
          updatedAt: now,
        };
        state.creatorSubmissions.unshift(entry);
        return entry;
      });
    },

    async reviewCreatorSubmission(id, status, adminId, adminNote = '') {
      if (!['APPROVED', 'REJECTED'].includes(status)) {
        throw problem(422, 'Status must be APPROVED or REJECTED');
      }
      return mutateState(async (state, tx) => {
        const idx = state.creatorSubmissions.findIndex((row) => row.id === id);
        if (idx === -1) throw problem(404, 'Submission not found');
        const current = state.creatorSubmissions[idx];
        if (current.status !== 'PENDING') {
          throw problem(409, 'This submission has already been reviewed');
        }

        let publishedId = null;
        let publicPath = null;

        if (status === 'APPROVED') {
          const p = current.payload;
          if (current.kind === 'artist_profile') {
            const created = await tx.artistProfile.create({
              data: {
                vender_id: 1,
                artist_name: p.artist_name,
                state_name: p.state_name,
                district_name: p.district_name,
                artist_quotes: p.artist_quotes,
                artist_sub_quotes: p.artist_sub_quotes,
                work_experience: p.work_experience,
                work_country: p.work_country,
                work_type: p.work_type,
                artForm: p.artForm,
                region: p.region,
                works: Number(p.works || 0),
                years: Number(p.years || 0),
                commissions: Boolean(p.commissions),
                details_status: true,
                status: true,
                bio: p.bio,
                achievements: p.achievements || [],
                socials: p.socials || {},
                portrait: p.portrait,
                cover: p.cover,
              },
            });
            publishedId = created.id;
            publicPath = `/artists/${created.id}`;
          } else if (current.kind === 'artist_story') {
            const artist = await tx.artistProfile.findFirst({
              where: { id: Number(p.artist_id), status: true },
            });
            if (!artist) throw problem(409, 'Selected artist profile is not active');
            const created = await tx.artistStory.create({
              data: {
                vender_id: 1,
                artist_id: artist.id,
                story_title: p.story_title,
                kind: p.kind,
                art_form: p.art_form,
                from_date: p.from_date,
                published_name: p.published_name,
                film_name: p.film_name || '',
                hasVideo: Boolean(p.hasVideo),
                readTime: p.readTime,
                youtubeId: p.youtubeId || '',
                excerpt: p.excerpt,
                story: p.story,
                body: null,
                image_one: p.image_one,
                image_two: p.image_two,
                image_three: p.image_three,
                image_four: p.image_four,
                status: true,
              },
            });
            publishedId = created.id;
            publicPath = `/stories/${created.id}`;
          } else if (current.kind === 'podcast') {
            const existingSlug = await tx.podcast.findUnique({ where: { slug: p.slug } });
            if (existingSlug) throw problem(409, `Podcast slug "${p.slug}" already exists`);
            const created = await tx.podcast.create({
              data: {
                title: p.title,
                slug: p.slug,
                number: Number(p.number),
                category: p.category,
                description: p.description,
                guestName: p.guestName,
                guestDiscipline: p.guestDiscipline,
                duration: p.duration,
                publishedAt: p.publishedAt,
                youtubeId: p.youtubeId || '',
                thumbnail: p.thumbnail,
                active: true,
                sortOrder: 0,
              },
            });
            publishedId = created.id;
            publicPath = `/podcasts/${created.slug}`;
          } else if (current.kind === 'event') {
            const existingSlug = await tx.event.findUnique({ where: { slug: p.slug } });
            if (existingSlug) throw problem(409, `Event slug "${p.slug}" already exists`);
            const created = await tx.event.create({
              data: {
                title: p.title,
                slug: p.slug,
                type: p.type,
                description: p.description,
                startDate: p.startDate,
                endDate: p.endDate || null,
                time: p.time,
                venue: p.venue,
                city: p.city,
                price: p.price,
                status: p.status || '',
                cover: p.cover,
                cta: p.cta || 'register',
                registerUrl: p.registerUrl || '',
                active: true,
                bookingEnabled: Boolean(p.bookingEnabled),
                ticketPrice: p.ticketPrice || '0.00',
                stock: Number(p.stock || 0),
                sortOrder: 0,
              },
            });
            publishedId = created.id;
            publicPath = `/events/${created.slug}`;
          }
        }

        const updated = {
          ...current,
          status,
          adminNote,
          reviewedBy: adminId,
          publishedId,
          publicPath,
          updatedAt: new Date().toISOString(),
        };
        state.creatorSubmissions[idx] = updated;
        return updated;
      });
    },

    // Keep linked vendor KYC & profile-switch state in sync when User Approval changes status
    async syncVendorKycByUserId(userId, status, reviewerId, adminNote = '') {
      if (!['APPROVED', 'REJECTED', 'PENDING'].includes(status)) return null;
      return mutateState(async (state, tx) => {
        const user = await tx.user.findUnique({ where: { id: Number(userId) } });
        const userEmail = String(user?.email || '').trim().toLowerCase();
        const now = new Date().toISOString();
        let synced = null;

        for (const [key, entry] of Object.entries(state.vendorKyc || {})) {
          const matchesId = Number(entry?.linkedUserId) === Number(userId);
          const matchesEmail =
            Boolean(userEmail) && String(entry?.email || '').trim().toLowerCase() === userEmail;
          if (!matchesId && !matchesEmail) continue;

          const nextKyc = {
            ...entry,
            ...(matchesEmail && !entry.linkedUserId ? { linkedUserId: Number(userId) } : {}),
            updatedAt: now,
          };
          // Only overwrite KYC status when KYC has actually been submitted (or re-opened)
          if (status !== 'PENDING' && entry.status && entry.status !== 'NOT_SUBMITTED') {
            nextKyc.status = status;
            nextKyc.adminNote = adminNote || '';
            nextKyc.reviewedBy = reviewerId;
            nextKyc.reviewedAt = now;
          }
          state.vendorKyc[key] = nextKyc;
          synced = nextKyc;
        }

        const roleReq = state.roleRequests?.[String(userId)];
        if (roleReq && status !== 'PENDING' && roleReq.status === 'PENDING') {
          state.roleRequests[String(userId)] = {
            ...roleReq,
            status,
            adminNote: adminNote || '',
            reviewedBy: reviewerId,
            updatedAt: now,
          };
        }
        return synced;
      });
    },
  };
}
