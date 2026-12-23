import { randomUUID } from 'node:crypto';
import applicationModel from '../models/applicationModel.js';
import opportunityModel from '../models/opportunityModel.js';
import * as check from '../utils/siteValidation.js';
import { disciplines } from '../config/siteFields.js';
import { createXlsx } from '../utils/xlsx.js';
import { savePrivateSample, removePrivateSample, privateSamplePath } from '../utils/privateSamples.js';

const artForms = { visual: 'Visual Arts', music: 'Music', dance: 'Dance', theatre: 'Theatre & Acting', writing: 'Writing & Poetry', film: 'Film & Photography', craft: 'Crafts' };
const statusNames = { PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected' };
const indiaDate = value => value.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' });
const exportColumns = [
  { label: 'Name', width: 24, value: row => row.name },
  { label: 'Email', width: 30, value: row => row.email },
  { label: 'Phone', width: 17, value: row => row.phone },
  { label: 'City', width: 16, value: row => row.city },
  { label: 'Art form', width: 20, value: row => artForms[row.discipline] || row.discipline },
  { label: 'Portfolio', width: 36, value: row => row.portfolio },
  { label: 'Why they are applying', width: 60, value: row => row.note },
  { label: 'Status', width: 12, value: row => statusNames[row.status] || row.status },
  { label: 'Applied on', width: 14, value: row => indiaDate(row.createdAt) },
  { label: 'Reference', width: 48, value: row => row.reference }
];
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
        await model.changeStatus(id, status);
        return res.json({
          message: 'Review saved'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async exportForOpportunity(req, res, next) {
      try {
        const opportunity = await opportunities.findById(check.recordId(req.params.id));
        const rows = await model.listForOpportunity(opportunity.id);
        const file = createXlsx('Applications', exportColumns, rows.map(row => exportColumns.map(column => column.value(row))));
        return res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').attachment(opportunity.slug + '-applications.xlsx').send(file);
      } catch (error) {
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
