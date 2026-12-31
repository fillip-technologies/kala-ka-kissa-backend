import { cropData, galleryViews } from './presentation.js';
import { CONDITION_LABELS, isPreOwned, publicInfo, resolvePaintingOrientation } from './artworkCondition.js';
// Numeric slugs remain stable when a title changes; React routes already accept a slug.
export function artistData(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    slug: String(row.id),
    name: row.artist_name,
    detailsAvailable: row.details_status,
    discipline: row.work_type,
    location: `${row.district_name}, ${row.state_name}`,
    portrait: row.portrait || row.cover || '/admin-assets/defaults/painting.jpg',
    cover: row.cover || row.portrait || '/admin-assets/defaults/painting.jpg',
    artForm: row.artForm || row.work_type,
    region: row.region,
    works: row.works,
    years: row.years,
    commissions: row.commissions,
    quote: row.details_status ? row.artist_quotes : "",
    bio: row.details_status ? row.bio || row.artist_sub_quotes : "",
    achievements: row.details_status ? row.achievements || [] : [],
    socials: row.details_status ? Object.fromEntries(Object.entries(row.socials || {}).filter(([, value]) => typeof value === "string" && /^https?:\/\//i.test(value))) : {},
    work: [row.cover, row.portrait].filter(Boolean),
    portfolio: row.details_status && Array.isArray(row.portfolio) && row.portfolio.length ? row.portfolio.filter(item => item && typeof item.src === 'string' && /^\/(?!\/)|^https?:\/\//.test(item.src)).map(item => ({
      src: item.src,
      ...cropData(item)
    })) : [row.cover, row.portrait].filter(Boolean).map(src => ({
      src,
      position: "50% 50%",
      zoom: 1
    }))
  };
}
// Translate existing Prisma column names into the frontend's product shape.
export function paintingData(row) {
  const artist = artistData(row.artist);
  return {
    id: `p-${row.id}`,
    slug: String(row.id),
    type: "painting",
    title: row.product_name,
    category: row.art_category.category_name,
    artist: artist || {
      id: null,
      slug: "",
      name: "Independent artist",
      location: ""
    },
    medium: row.style,
    size: row.size,
    year: Number(row.year) || row.year,
    price: Number(row.price),
    stock: row.stock,
    image: row.image_one,
    images: [row.image_one, row.image_two, row.image_three],
    imagePosition: cropData({
      position: row.additional_information?.presentation?.imagePosition
    }).position,
    ratio: row.additional_information?.presentation?.ratio || "4 / 5",
    orientation: resolvePaintingOrientation(row),
    featured: row.featured,
    views: galleryViews(row, true),
    description: row.about,
    story: typeof row.additional_information?.story === 'string' ? row.additional_information.story : row.about,
    framed: /^(yes|framed|true|1|wooden frame|metal frame)$/i.test(row.framming),
    authenticity: row.authenticity,
    condition: row.additional_information?.condition || null,
    conditionLabel: CONDITION_LABELS[row.additional_information?.condition] || null,
    secondHand: isPreOwned(row.additional_information?.condition),
    // Seller phone, user id and request references stay private
    additional_information: publicInfo(row.additional_information)
  };
}
export function craftData(row) {
  const artist = artistData(row.artist);
  return {
    id: `c-${row.id}`,
    slug: String(row.id),
    type: "craft",
    title: row.product_name,
    category: row.additional_information?.categoryKey || row.category.category_name.toLowerCase().replace(/\s+/g, "-"),
    categoryLabel: row.category.category_name,
    maker: artist || {
      name: row.made_by,
      location: row.made_in,
      slug: ""
    },
    material: row.Material,
    size: row.Size,
    price: Number(row.price),
    stock: row.stock,
    image: row.image_one,
    images: [row.image_one, row.image_two, row.image_three],
    crop: cropData(row.additional_information?.presentation?.crop),
    description: row.about,
    views: galleryViews(row),
    care: Array.isArray(row.additional_information?.care) ? row.additional_information.care : [],
    condition: row.additional_information?.condition || null,
    secondHand: isPreOwned(row.additional_information?.condition),
    additional_information: publicInfo(row.additional_information)
  };
}
export function storyData(row) {
  const artist = artistData(row.artist);
  const body = row.story.split(/\n+/).filter(Boolean).map(text => ({
    type: "p",
    text
  }));
  const images = [row.image_two, row.image_three, row.image_four].filter(Boolean);
  if (images.length) body.push({
    type: "gallery",
    images: images.map(src => ({
      src,
      caption: ""
    }))
  });
  return {
    id: `s-${row.id}`,
    slug: String(row.id),
    title: row.story_title,
    kind: row.kind,
    excerpt: row.excerpt,
    cover: row.image_one,
    artistId: artist?.id,
    artist,
    artistProfile: artist,
    hasVideo: row.hasVideo,
    readTime: row.readTime,
    publishedAt: row.from_date,
    number: String(row.id).padStart(2, "0"),
    youtubeId: row.youtubeId,
    body: Array.isArray(row.body) ? row.body : body
  };
}
