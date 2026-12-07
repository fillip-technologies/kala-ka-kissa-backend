import * as check from './siteValidation.js';
export function validateSection(content, template) {
  if (!content || typeof content !== 'object' || Array.isArray(content)) check.invalid('Content must be a JSON object');
  const validateShape = (value, template) => {
    if (Array.isArray(template)) {
      if (!Array.isArray(value) || value.length > 60) check.invalid('Invalid content list');
      if (template.length && !value.length) check.invalid('Keep at least one item in this section.');
      value.forEach((item, index) => {
        const matching = template.find(row => row && item && typeof row === 'object' && (row.key && row.key === item.key || row.type && row.type === item.type));
        if (template.length) validateShape(item, matching || template[Math.min(index, template.length - 1)]);
      });
    } else if (template && typeof template === 'object') {
      if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !Object.hasOwn(template, key))) check.invalid('Invalid content fields');
      for (const key of Object.keys(template)) {
        if (!Object.hasOwn(value, key)) check.invalid(`Missing content field: ${key}`);
        validateShape(value[key], template[key]);
      }
    } else if (typeof value !== typeof template || typeof value === 'string' && value.length > 10000) check.invalid('Invalid content value');
  };
  validateShape(content, template);
  // Links/images stay same-origin or use http(s), preventing javascript: links.
  const validateLinks = (value, parent = '') => {
    for (const [key, item] of Object.entries(value || {})) {
      if (item && typeof item === 'object') validateLinks(item, key);else if (typeof item === 'string' && (parent === 'images' || /^(to|href|image|src|url|cover|portrait|thumbnail|subscribeUrl)$/i.test(key)) && item && !/^\/(?!\/)|^#|^https?:\/\//i.test(item)) check.invalid(`Invalid link: ${key}`);
    }
  };
  validateLinks(content);
}
