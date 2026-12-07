import { randomUUID } from 'node:crypto';
import applicationModel from '../models/applicationModel.js';
import opportunityModel from '../models/opportunityModel.js';
import * as check from '../utils/siteValidation.js';
import { disciplines } from '../config/siteFields.js';
import { savePrivateSample, removePrivateSample, privateSamplePath } from '../utils/privateSamples.js';
export default function applicationController() {
  const model = applicationModel();
  const opportunities = opportunityModel();
  return {
    async store(req, res, next) {
      let sample = '';
      try {
        const opportunity = await opportunities.findPublished(req.params.slug);
        if (!opportunity) return res.status(404).json({
          message: 'Opportunity not found'
        });
        if (check.isClosed(opportunity.deadline)) check.invalid('Applications are closed');
        if (opportunity.applyVia !== 'kkk') check.invalid('Use the application link provided by the organiser');
        const data = {
          reference: 'KKK-APP-' + randomUUID(),
          opportunityId: opportunity.id,
          name: check.text(req.body.name, 'name', 2, 100),
          email: check.email(req.body.email),
          phone: check.phone(req.body.phone),
          city: check.text(req.body.city, 'city', 2, 191),
          discipline: check.choice(req.body.discipline, 'art form', disciplines),
          portfolio: check.url(req.body.portfolio, 'portfolio'),
          note: check.text(req.body.note, 'note', 20, 500),
          consent: check.consent(req.body.consent)
        };
        if (req.file) {
          sample = await savePrivateSample(req.file);
          data.sample = sample;
        }
        const row = await model.create(data);
        return res.status(201).json({
          message: 'Application received',
          reference: row.reference
        });
      } catch (error) {
        await removePrivateSample(sample);
        return next(error);
      }
    },
    async index(req, res, next) {
      try {
        const page = check.integer(req.query.page || 1, 'page', 1, 100000);
        const [rows, total] = await Promise.all([model.listForAdmin(page), model.countForAdmin()]);
        return res.json({
          rows,
          total,
          page
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async review(req, res, next) {
      try {
        const id = check.recordId(req.params.id);
        const status = check.choice(req.body.status, 'review status', ['PENDING', 'APPROVED', 'REJECTED']);
        await model.changeStatus(id, status);
        return res.json({
          message: 'Review saved'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async download(req, res, next) {
      try {
        const row = await model.findById(check.recordId(req.params.id));
        if (!row.sample) return res.status(404).json({
          message: 'No sample attached'
        });
        return res.download(privateSamplePath(row.sample));
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
