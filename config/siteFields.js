// Content metadata: each field has a name, type and optional choices.
// Admin inputs are written explicitly in EventForm/PodcastForm/OpportunityForm/NewsForm.
// Actual save validation is explicit in each corresponding *Controller.js.
const field = (name, type = 'text', options) => ({
  name,
  type,
  options
});
const common = [field('title'), field('slug', 'slug')];
export const siteModules = {
  events: {
    model: 'event',
    label: 'Exhibitions & Events',
    fields: [...common, field('type', 'select', ['exhibition', 'workshop', 'fair', 'competition', 'cultural']), field('description', 'textarea'), field('startDate', 'date'), field('endDate', 'optionalDate'), field('time'), field('venue'), field('city'), field('price'), field('status', 'optional'), field('cover', 'image'), field('cta', 'select', ['register', 'enquire']), field('registerUrl', 'optionalUrl')]
  },
  podcasts: {
    model: 'podcast',
    label: 'Street Podcasts',
    fields: [...common, field('number', 'integer'), field('category', 'select', ['interview', 'street', 'studio']), field('description', 'textarea'), field('guestName'), field('guestDiscipline'), field('duration'), field('publishedAt', 'date'), field('thumbnail', 'image'), field('youtubeId', 'youtube')]
  },
  opportunities: {
    model: 'opportunity',
    label: 'Artist Opportunities',
    fields: [...common, field('type', 'select', ['open-call', 'audition', 'competition', 'exhibition', 'performance', 'workshop', 'collaboration']), field('disciplines', 'array'), field('description', 'textarea'), field('organiser'), field('eligibility', 'textarea'), field('reward', 'optional'), field('deadline', 'date'), field('mode', 'select', ['On-site', 'Online', 'Hybrid']), field('location'), field('dates', 'optional'), field('cover', 'image'), field('about', 'textarea'), field('whatYouGet', 'array'), field('whoCanApply', 'array'), field('steps', 'array'), field('keepReady', 'array'), field('applyVia', 'select', ['kkk', 'external']), field('applyLink', 'optionalUrl')]
  },
  news: {
    model: 'newsArticle',
    label: 'Art News',
    fields: [...common, field('category', 'select', ['announcement', 'exhibition', 'industry', 'awards', 'policy', 'craft']), field('excerpt', 'textarea'), field('body', 'textarea'), field('cover', 'image'), field('publishedAt', 'date'), field('readTime')]
  }
};
export const disciplines = ['visual', 'music', 'dance', 'theatre', 'writing', 'film', 'craft'];
