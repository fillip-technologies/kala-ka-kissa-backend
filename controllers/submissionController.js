import { randomUUID } from 'node:crypto';
import submissionModel from '../models/submissionModel.js';
import * as check from '../utils/siteValidation.js';
import { saveImage } from '../utils/images.js';
import { removeNewImages } from '../utils/formImages.js';
export default function submissionController() {
  const model = submissionModel();
  return {
    async store(req, res, next) {
      const uploaded = [];
      try {
        // Explicit input names match the public Submit an Opportunity form.
        const data = {
          type: check.choice(req.body.type, 'type', ['open-call', 'audition', 'competition', 'exhibition', 'performance', 'workshop', 'collaboration']),
          title: check.text(req.body.title, 'title', 6, 191),
          description: check.text(req.body.description, 'description', 30, 220),
          organiser: check.text(req.body.organiser, 'organiser'),
          eligibility: check.text(req.body.eligibility, 'eligibility', 5, 10000),
          mode: check.choice(req.body.mode, 'mode', ['On-site', 'Online', 'Hybrid']),
          disciplines: check.array(req.body.disciplines, 'disciplines'),
          deadline: check.date(req.body.deadline, 'deadline'),
          reward: check.text(req.body.reward || '', 'reward', 0),
          dates: check.text(req.body.dates || '', 'dates', 0),
          applyVia: check.choice(req.body.applyVia || 'kkk', 'application method', ['kkk', 'external']),
          applyLink: req.body.applyLink ? check.url(req.body.applyLink, 'application link') : '',
          contact: check.text(req.body.contact, 'contact', 2, 100),
          email: check.email(req.body.email),
          phone: check.phone(req.body.phone),
          website: req.body.website ? check.url(req.body.website, 'website') : '',
          consent: check.consent(req.body.consent)
        };
        if (check.isClosed(data.deadline)) check.invalid('Deadline cannot be in the past');
        data.location = data.mode === 'Online' ? 'Online' : check.text(req.body.location, 'location', 2);
        if (data.applyVia === 'external' && !data.applyLink) check.invalid('Application link is required');
        data.about = data.description;
        data.whatYouGet = data.reward ? [data.reward] : [];
        data.whoCanApply = [data.eligibility];
        data.steps = ['Complete the application form and share your portfolio.'];
        data.keepReady = ['Your contact details', 'A portfolio link'];
        data.cover = req.file ? await saveImage(req.file) : '/admin-assets/defaults/painting.jpg';
        if (req.file) uploaded.push(data.cover);
        const row = await model.create({
          reference: 'KKK-OPP-' + randomUUID(),
          payload: data
        });
        return res.status(201).json({
          message: 'Submitted for admin review',
          reference: row.reference
        });
      } catch (error) {
        await removeNewImages(uploaded);
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async index(req, res, next) {
      try {
        const page = check.integer(req.query.page || 1, 'page', 1, 100000);
        const status = req.query.status
          ? check.choice(req.query.status, 'status', ['PENDING', 'APPROVED', 'REJECTED'])
          : '';
        const q = String(req.query.q || '').trim().slice(0, 100);
        const filters = { status, q };
        const [rows, total, counts] = await Promise.all([
          model.listForAdmin(page, 10, filters),
          model.countForAdmin(filters),
          model.statusCounts(filters)
        ]);
        return res.json({
          rows,
          total,
          page,
          counts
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
        await model.review(id, status);
        return res.json({
          message: 'Review saved'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
