// Field metadata: [database field, label, type, optional].
// Admin inputs are written explicitly in react/pages/*Form.jsx.
// Validation is explicit in each *Controller.js; keep metadata/JSX/schema names aligned.
export const craftCategoryFields = [["category_name", "Category name", "text"]];
export const craftProductFields = [
  ["product_name", "Product name", "text"], ["category_id", "Craft category", "category"],
  ["artist_id", "Artist", "artist", true], ["Material", "Material", "text"], ["Size", "Size", "text"],
  ["made_in", "Made in", "text"], ["made_by", "Made by", "text"], ["about", "Description", "textarea"],
  ["stock", "Stock", "integer"], ["sku", "SKU", "text"], ["price", "Price (INR)", "price"],
  ["additional_information", "Additional information (JSON object)", "json", true],
  ["image_one", "Main image", "image"], ["image_two", "Second image", "image"], ["image_three", "Third image", "image"]
];
export const artistProfileFields = [
  ["artist_name", "Artist name", "text"], ["state_name", "State", "text"], ["district_name", "District / city", "text"],
  ["artist_quotes", "Quote", "text"], ["artist_sub_quotes", "Short introduction", "text"],
  ["work_experience", "Experience", "text"], ["work_country", "Country", "text"], ["work_type", "Discipline", "text"],
  ["artForm", "Art form", "text"], ["region", "Region", "text"], ["works", "Number of works", "integer"], ["years", "Years of practice", "integer"],
  ["commissions", "Accept commissions", "boolean"], ["details_status", "Show profile details", "boolean"],
  ["bio", "Biography", "textarea"], ["portrait", "Portrait", "image"], ["cover", "Cover image", "image"],
  ["achievements", "Achievements (JSON array)", "array", true], ["socials", "Social links (JSON object)", "json", true]
];
export const artistStoryFields = [
  ["artist_id", "Artist", "artist"], ["story_title", "Story title", "text"], ["kind", "Story kind", "kind"],
  ["art_form", "Art form", "text"], ["from_date", "Published date", "date"], ["published_name", "Published by", "text"],
  ["film_name", "Film name", "text", true], ["hasVideo", "Has video", "boolean"], ["readTime", "Reading time", "text"],
  ["youtubeId", "YouTube video ID (11 characters)", "youtube", true],
  ["excerpt", "Short excerpt", "textarea"], ["story", "Full story (paragraphs)", "textarea"],
  ["image_one", "Cover image", "image"], ["image_two", "Gallery image 1", "image"], ["image_three", "Gallery image 2", "image"], ["image_four", "Gallery image 3", "image"]
];

export const artCategoryFields = [["category_name", "Category name", "text"]];
export const artProductFields = [
  ["product_name", "Product name", "text"], ["art_category_id", "Art category", "artCategory"],
  ["artist_id", "Artist", "artist", true], ["style", "Style / medium", "text"],
  ["size", "Size", "text"], ["year", "Year", "text"], ["framming", "Framing", "text"],
  ["authenticity", "Authenticity", "text"], ["about", "Description", "textarea"],
  ["stock", "Stock", "integer"], ["sku", "SKU", "text"], ["price", "Price (INR)", "price"],
  ["featured", "Featured on homepage", "boolean"],
  ["additional_information", "Additional information (JSON object)", "json", true],
  ["image_one", "Main image", "image"], ["image_two", "Second image", "image"], ["image_three", "Third image", "image"]
];
