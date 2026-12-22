import pageModel from '../models/pageModel.js';
import { websitePages } from '../config/pageRegistry.js';
import { pageDefinition, sectionDefinition } from '../utils/pageDefinitions.js';
import { validateSection } from '../utils/sectionValidation.js';
import { validateTeam } from '../utils/teamValidation.js';
import { saveImage } from '../utils/images.js';
import { invalid } from '../utils/siteValidation.js';
export default function pageController() {
  const model = pageModel();
  return {
    async index(req, res, next) {
      try {
        return res.json({
          pages: websitePages
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async show(req, res, next) {
      try {
        const page = pageDefinition(req.params.page);
        const all = await model.listSections();
        const sections = page.sectionKeys.map(key => all.find(section => section.key === key)).filter(Boolean);
        return res.json({
          page,
          sections
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async update(req, res, next) {
      try {
        const page = pageDefinition(req.params.page);
        if (!page.sectionKeys.includes(req.params.key)) invalid('This section does not belong to the selected page');
        const stored = await model.findSection(req.params.key);
        const section = stored || sectionDefinition(req.params.key);
        if (!section || section.key.startsWith('internal-')) return res.status(404).json({
          message: 'Website section not found'
        });
        validateSection(req.body.content, section.content);
        await model.saveSection(section.key, section.label, req.body.content);
        return res.json({
          message: 'Section saved'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async upload(req, res, next) {
      try {
        pageDefinition(req.params.page);
        if (!req.file) invalid('Choose an image');
        const url = await saveImage(req.file);
        return res.status(201).json({
          url,
          message: 'Image uploaded. Save the section to use it.'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async team(req, res, next) {
      try {
        return res.json(await model.getTeam());
      } catch (error) {
        return next(error);
      }
    },
    async updateTeam(req, res, next) {
      try {
        await model.saveTeam(validateTeam(req.body));
        return res.json({
          message: 'Team section saved'
        });
      } catch (error) {
        return next(error);
      }
    },
    async sections(req, res, next) {
      try {
        return res.json({
          rows: await model.listSections()
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async updateSection(req, res, next) {
      try {
        const stored = await model.findSection(req.params.key);
        const section = stored || sectionDefinition(req.params.key);
        if (!section || section.key.startsWith('internal-')) return res.status(404).json({
          message: 'Website section not found'
        });
        validateSection(req.body.content, section.content);
        await model.saveSection(section.key, section.label, req.body.content);
        return res.json({
          message: 'Section saved'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async publicIndex(req, res, next) {
      try {
        const rows = await model.listSections();
        return res.json({
          data: Object.fromEntries(rows.map(row => [row.key, row.content]))
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
