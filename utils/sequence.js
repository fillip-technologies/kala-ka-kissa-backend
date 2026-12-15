// Atomic sequential human-readable reference generator stored in SiteSection (zero schema changes).
const SEQ_KEY = 'internal-sequences';
const SEQ_LABEL = 'Internal Reference Sequences';

export async function nextSequence(tx, name, prefix, pad = 4, floor = 0) {
  await tx.$queryRaw`SELECT \`key\` FROM SiteSection WHERE \`key\` = ${SEQ_KEY} FOR UPDATE`;
  const existing = await tx.siteSection.findUnique({ where: { key: SEQ_KEY } });
  const counters =
    existing?.content && typeof existing.content === 'object' && !Array.isArray(existing.content)
      ? { ...existing.content }
      : {};
  const next = Math.max(Number(floor || 0), Number(counters[name] || 0)) + 1;
  counters[name] = next;
  await tx.siteSection.upsert({
    where: { key: SEQ_KEY },
    update: { content: counters },
    create: { key: SEQ_KEY, label: SEQ_LABEL, content: counters },
  });
  return `${prefix}${String(next).padStart(pad, '0')}`;
}
