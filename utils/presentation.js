// Safe display metadata lets imported original crops/frames keep their appearance.
// New uploads without metadata still use the existing simple gallery defaults.
const imageURL = (value) =>
  typeof value === "string" && /^\/(?!\/)|^https?:\/\//i.test(value);
export function cropData(value = {}) {
  if (!value || typeof value !== "object") value = {};
  return {
    position:
      typeof value.position === "string"
        ? value.position.slice(0, 80)
        : "50% 50%",
    origin:
      typeof value.origin === "string" ? value.origin.slice(0, 80) : "50% 50%",
    zoom: Number.isFinite(value.zoom)
      ? Math.min(6, Math.max(0.25, value.zoom))
      : 1,
  };
}
export function galleryViews(row, painting = false) {
  const images = [row.image_one, row.image_two, row.image_three].filter(
    Boolean,
  );
  const saved = row.additional_information?.presentation?.views;
  if (Array.isArray(saved) && saved.length)
    return saved.slice(0, 10).map((item, index) => {
      const view = item && typeof item === "object" ? item : {};
      return {
        ...cropData(view),
        type: painting && view.type === "room" ? "room" : "image",
        label:
          typeof view.label === "string"
            ? view.label.slice(0, 100)
            : `View ${index + 1}`,
        src: imageURL(view.src)
          ? view.src
          : images[Math.min(index, images.length - 1)],
      };
    });
  return images.map((src, index) => ({
    ...cropData(),
    type: "image",
    label: index ? `Detail ${index}` : painting ? "Full view" : "Product",
    src,
  }));
}
