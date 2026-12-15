// Sidebar and page-editor navigation. Page section definitions live in defaults/pages.json.
export const websitePages = [
  ['home','Home Page','/'], ['about','About Us','/about'],
  ['paintings','Shop Paintings','/paintings'], ['crafts','Shop Crafts','/crafts'],
  ['artists','Artist Profiles','/artists'], ['stories','Stories of Artists','/stories'],
  ['events','Exhibitions & Events','/events'], ['podcasts','Street Podcasts','/podcasts'],
  ['opportunities','Artist Opportunities','/opportunities'],
  ['submit-opportunity','Submit an Opportunity','/opportunities/submit'],
  ['collaborate','Collaborate','/collaborate'],
  ['enquire','Enquire','/enquire'], ['login','Login','/login'], ['signup','Signup','/signup'],
  ['navigation','Navbar & Footer','/'],
].map(([key,label,url]) => ({key,label,url}));

export const pageDataLinks = {
  home:[['Hero banners','/content/banners'],['Craft strip','/content/crafts']],
  paintings:[['Painting categories','/art_category'],['Paintings','/art_products']],
  crafts:[['Craft categories','/craft_categories'],['Craft products','/craft_products']],
  artists:[['Artist profiles','/artist_profiles']], stories:[['Artist stories','/artist_stories']],
  events:[['Events','/site/events']], podcasts:[['Podcasts','/site/podcasts']],
  opportunities:[['Opportunities','/site/opportunities']],
  'submit-opportunity':[['Review submissions','/site/inbox/submissions']],
  enquire:[['Enquiries','/site/inbox/enquiries']],
  collaborate:[['Collaboration requests','/requests'],['Enquiries','/site/inbox/enquiries']],
  login:[['Account approval','/users']], signup:[['Account approval','/users']],
};
