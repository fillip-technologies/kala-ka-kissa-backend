// Stories of Artists: each action is written out in the same format as myController().
import artistStoryModel from '../models/artistStoryModel.js';
import { artistStoryFields } from '../config/catalogFields.js';
import { paging } from '../utils/adminView.js';
import * as check from '../utils/catalogValidation.js';
import artistProfileModel from '../models/artistProfileModel.js';
import { ownProfile, selectedArtist } from '../utils/artistAccess.js';
import { imageInput, removeNewImages } from '../utils/formImages.js';
export default function artistStoryController() {
  const model = artistStoryModel();
  const artists = artistProfileModel();
  const config = {
    title: "Stories of Artists",
    url: '/admin/artist_stories',
    nameField: 'story_title',
    fields: artistStoryFields
  };
  return {
    async index(req, res, next) {
      try {
        // Read page -> ask model -> return the table data.
        const {
          page: requestedPage,
          take
        } = paging(req);
        const total = await model.countForAccount(req.account.id);
        const pages = Math.max(1, Math.ceil(total / take));
        const page = Math.min(requestedPage, pages);
        const rows = await model.listForAccount(req.account.id, page, take);
        const canCreate = true;
        return res.json({
          title: config.title,
          config,
          rows,
          total,
          page,
          pages,
          take,
          canCreate
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async create(req, res, next) {
      try {
        const options = {
          artist: [],
          category: [],
          artCategory: []
        };
        let artistSelection = null;
        if (req.account.id === 1) {
          options.artist = await artists.allForDropdown();
        } else {
          const profile = ownProfile(await artists.ownProfiles(req.account.id));
          options.artist = profile ? [profile] : [];
          artistSelection = {
            locked: true,
            id: profile?.id || null,
            name: profile?.artist_name || '',
            message: profile ? '' : 'Create your artist profile first.'
          };
        }
        return res.json({
          title: 'Create ' + config.title,
          config,
          row: null,
          options,
          artistSelection
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async store(req, res, next) {
      const uploaded = [];
      try {
        // 1. Read and validate this page's submitted inputs.
        let submittedArtist = req.body.artist_id;
        if (req.account.id !== 1) {
          const profile = ownProfile(await artists.ownProfiles(req.account.id));
          submittedArtist = selectedArtist(req.account, profile, submittedArtist);
        }
        const artistValue = check.text(submittedArtist, 'Artist', true);
        const artistId = check.recordId(artistValue);
        if (artistId && !(await artists.findForDropdown(req.account.id, artistId))) check.invalid('Artist is not available.');
        const data = {
          status: req.account.id === 1 ? check.boolean(req.body.status, 'status') : false,
          artist_id: artistId,
          story_title: check.text(req.body.story_title, "Story title", false),
          kind: check.choice(req.body.kind, 'story kind', ['Journey', 'Process', 'Interview', 'Struggle']),
          art_form: check.text(req.body.art_form, "Art form", false),
          from_date: check.date(req.body.from_date, "Published date"),
          published_name: check.text(req.body.published_name, "Published by", false),
          film_name: check.text(req.body.film_name, "Film name", true),
          hasVideo: check.boolean(req.body.hasVideo, "Has video"),
          readTime: check.text(req.body.readTime, "Reading time", false),
          youtubeId: check.youtube(req.body.youtubeId, "YouTube video ID (11 characters)"),
          excerpt: check.text(req.body.excerpt, "Short excerpt", false, 15000),
          story: check.text(req.body.story, "Full story (paragraphs)", false, 15000),
          body: null // Text edits replace the old imported rich story body.
        };
        data.image_one = await imageInput(req, 'image_one', null, "Cover image", uploaded, true);
        data.image_two = await imageInput(req, 'image_two', null, "Gallery image 1", uploaded, true);
        data.image_three = await imageInput(req, 'image_three', null, "Gallery image 2", uploaded, true);
        data.image_four = await imageInput(req, 'image_four', null, "Gallery image 3", uploaded, true);

        // 2. Save through this page's model. Owner ID comes from the login cookie.
        await model.createForAccount(req.account.id, data);

        // 3. Respond to the React form.
        return res.status(201).json({
          message:
            req.account.id === 1
              ? 'Saved successfully.'
              : 'Saved. Awaiting Superadmin approval before publishing.',
        });
      } catch (error) {
        await removeNewImages(uploaded);
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async edit(req, res, next) {
      try {
        const id = check.recordId(req.params.id);
        const row = await model.findForAccount(req.account.id, id);
        if (!row) return res.status(404).json({
          message: 'Record not found.'
        });
        const options = {
          artist: [],
          category: [],
          artCategory: []
        };
        let artistSelection = null;
        if (req.account.id === 1) {
          options.artist = await artists.allForDropdown();
        } else {
          const profile = ownProfile(await artists.ownProfiles(req.account.id));
          options.artist = profile ? [profile] : [];
          artistSelection = {
            locked: true,
            id: profile?.id || null,
            name: profile?.artist_name || '',
            message: profile ? '' : 'Create your artist profile first.'
          };
        }
        return res.json({
          title: 'Edit ' + config.title,
          config,
          row,
          options,
          artistSelection
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async update(req, res, next) {
      const uploaded = [];
      try {
        // 1. Find this account's record before accepting any update.
        const id = check.recordId(req.params.id);
        const previous = await model.findForAccount(req.account.id, id);
        if (!previous) return res.status(404).json({
          message: 'Record not found.'
        });
        let submittedArtist = req.body.artist_id;
        if (req.account.id !== 1) {
          const profile = ownProfile(await artists.ownProfiles(req.account.id));
          submittedArtist = selectedArtist(req.account, profile, submittedArtist);
        }
        const artistValue = check.text(submittedArtist, 'Artist', true);
        const artistId = check.recordId(artistValue);
        if (artistId && !(await artists.findForDropdown(req.account.id, artistId, previous.artist_id))) check.invalid('Artist is not available.');
        const data = {
          status: req.account.id === 1 ? check.boolean(req.body.status, 'status') : false,
          artist_id: artistId,
          story_title: check.text(req.body.story_title, "Story title", false),
          kind: check.choice(req.body.kind, 'story kind', ['Journey', 'Process', 'Interview', 'Struggle']),
          art_form: check.text(req.body.art_form, "Art form", false),
          from_date: check.date(req.body.from_date, "Published date"),
          published_name: check.text(req.body.published_name, "Published by", false),
          film_name: check.text(req.body.film_name, "Film name", true),
          hasVideo: check.boolean(req.body.hasVideo, "Has video"),
          readTime: check.text(req.body.readTime, "Reading time", false),
          youtubeId: check.youtube(req.body.youtubeId, "YouTube video ID (11 characters)"),
          excerpt: check.text(req.body.excerpt, "Short excerpt", false, 15000),
          story: check.text(req.body.story, "Full story (paragraphs)", false, 15000),
          body: null // Text edits replace the old imported rich story body.
        };
        data.image_one = await imageInput(req, 'image_one', previous, "Cover image", uploaded, true);
        data.image_two = await imageInput(req, 'image_two', previous, "Gallery image 1", uploaded, true);
        data.image_three = await imageInput(req, 'image_three', previous, "Gallery image 2", uploaded, true);
        data.image_four = await imageInput(req, 'image_four', previous, "Gallery image 3", uploaded, true);

        // 2. Save through this page's model. Owner ID comes from the login cookie.
        const result = await model.updateForAccount(req.account.id, id, data);
        if (!result.count) check.invalid('Record not found.');

        // 3. Respond to the React form.
        return res.status(200).json({
          message:
            req.account.id === 1
              ? 'Saved successfully.'
              : 'Saved. Awaiting Superadmin approval before publishing.',
        });
      } catch (error) {
        await removeNewImages(uploaded);
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async status(req, res, next) {
      try {
        const id = check.recordId(req.params.id);
        const row = await model.findForAccount(req.account.id, id);
        if (!row) return res.status(404).json({
          message: 'Record not found.'
        });
        const status = check.boolean(req.body.status, 'status');
        const result = await model.updateForAccount(req.account.id, id, {
          status
        });
        if (!result.count) check.invalid('Record not found.');
        return res.json({
          message: 'Status updated successfully.'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
