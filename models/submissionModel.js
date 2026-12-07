import { db } from '../config/db.js';
import { isClosed, invalid } from '../utils/siteValidation.js';
export default function submissionModel() {
  return {
    async create(data) {
      return db.opportunitySubmission.create({
        data
      });
    },
    async countForAdmin() {
      return db.opportunitySubmission.count();
    },
    async listForAdmin(page, limit = 10) {
      return db.opportunitySubmission.findMany({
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
