import { db } from '../config/db.js';
import { isClosed, invalid } from '../utils/siteValidation.js';

// Admin inbox filters: status (PENDING | APPROVED | REJECTED) and a free-text search.
// The form values live in the JSON payload, where Prisma's own search is case-sensitive,
// so matching ids are found with SQL first. LOCATE treats % and _ as plain text.
async function adminWhere({ status, q } = {}) {
  const where = {};
  if (status) where.status = status;
  if (q) {
    const matches = await db.$queryRaw`SELECT id FROM OpportunitySubmission
      WHERE LOCATE(LOWER(${q}), LOWER(CONCAT_WS(' ', reference,
        JSON_UNQUOTE(JSON_EXTRACT(payload, '$.title')),
        JSON_UNQUOTE(JSON_EXTRACT(payload, '$.organiser')),
        JSON_UNQUOTE(JSON_EXTRACT(payload, '$.contact')),
        JSON_UNQUOTE(JSON_EXTRACT(payload, '$.email')),
        JSON_UNQUOTE(JSON_EXTRACT(payload, '$.phone')),
        JSON_UNQUOTE(JSON_EXTRACT(payload, '$.location'))))) > 0`;
    where.id = { in: matches.map((match) => match.id) };
  }
  return where;
}

export default function submissionModel() {
  return {
    async create(data) {
      return db.opportunitySubmission.create({
        data
      });
    },
    async countForAdmin(filters = {}) {
      return db.opportunitySubmission.count({ where: await adminWhere(filters) });
    },
    // { PENDING: 3, APPROVED: 1 } for the inbox tabs (keeps the search, ignores the status filter)
    async statusCounts(filters = {}) {
      const groups = await db.opportunitySubmission.groupBy({
        by: ['status'],
        where: await adminWhere({ q: filters.q }),
        _count: { _all: true }
      });
      return Object.fromEntries(groups.map((group) => [group.status, group._count._all]));
    },
    async listForAdmin(page, limit = 10, filters = {}) {
      return db.opportunitySubmission.findMany({
        where: await adminWhere(filters),
        orderBy: {
          id: 'desc'
        },
        skip: (page - 1) * limit,
        take: limit
      });
    },
    async review(id, status) {
      // Lock this submission. Review + publication must succeed/fail together.
      return db.$transaction(async transaction => {
        await transaction.$queryRaw`SELECT id FROM OpportunitySubmission WHERE id = ${id} FOR UPDATE`;
        const submission = await transaction.opportunitySubmission.findUniqueOrThrow({
          where: {
            id
          }
        });
        const data = submission.payload;
        const slug = 'submission-' + id;
        const published = await transaction.opportunity.findUnique({
          where: {
            slug
          }
        });
        if (status === 'APPROVED') {
          if (isClosed(data.deadline)) invalid('Deadline has passed; edit the listing before publishing');
          if (published) {
            await transaction.opportunity.update({
              where: {
                id: published.id
              },
              data: {
                active: true
              }
            });
          } else {
            // These organiser contact fields are private; never copy them to a public listing.
            const publicData = {
              ...data
            };
            delete publicData.email;
            delete publicData.phone;
            delete publicData.website;
            delete publicData.contact;
            delete publicData.consent;
            await transaction.opportunity.create({
              data: {
                ...publicData,
                slug,
                active: true
              }
            });
          }
        } else if (published) {
          await transaction.opportunity.update({
            where: {
              id: published.id
            },
            data: {
              active: false
            }
          });
        }
        return transaction.opportunitySubmission.update({
          where: {
            id
          },
          data: {
            status
          }
        });
      });
    }
  };
}
