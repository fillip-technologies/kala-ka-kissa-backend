// Validates the About page team form and returns only the known fields.
import { invalid, text } from './siteValidation.js';

const POSITIONS = ['50% 0%', '50% 25%', '50% 50%', '50% 100%'];
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;

function photo(value, name) {
  if (typeof value?.image !== 'string' || !value.image) invalid(`${name}: add a photo`);
  // The admin may send the full backend URL; store the path so it works on every host.
  const image = value.image.replace(/^https?:\/\/[^/]+/i, '');
  if (image.length > 500 || !/^\/(uploads|admin-assets)\/[\w./-]+$/.test(image) || image.includes('..')) invalid(`${name}: upload the photo again`);
  // Original artwork portraits are cropped by focus + zoom; uploads use a simple position.
  const { focus, zoom } = value;
  if (Array.isArray(focus) && focus.length === 2 && focus.every(n => inRange(n, 0, 1)) && inRange(zoom, 1.01, 20)) return { image, focus, zoom };
  return { image, position: POSITIONS.includes(value.position) ? value.position : '50% 25%' };
}

export function validateTeam(body) {
  const { visible, members } = body || {};
  if (typeof visible !== 'boolean') invalid('Choose whether the section is shown');
  if (!Array.isArray(members) || !members.length || members.length > 24) invalid('Add 1–24 team members, or hide the section');
  const ids = new Set();
  return {
    visible,
    heading: text(body.heading, 'Heading', 1, 80),
    note: text(body.note, 'Small text', 0, 120),
    members: members.map((member, index) => {
      const label = `Member ${index + 1}`;
      const id = text(member?.id, `${label} id`, 1, 80);
      if (ids.has(id)) invalid(`${label}: duplicate id`);
      ids.add(id);
      const name = text(member.name, `${label} name`, 1, 80);
      return {
        id,
        name,
        role: text(member.role, `${name} role`, 1, 80),
        city: text(member.city, `${name} city`, 0, 80),
        photo: photo(member.photo, name)
      };
    })
  };
}
