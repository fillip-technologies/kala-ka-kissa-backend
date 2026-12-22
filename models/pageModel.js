import { db } from '../config/db.js';
import { mergeSections, sectionDefinition } from '../utils/pageDefinitions.js';
// The About page team lives in two sections: the members and the heading above them.
const TEAM_KEY = 'about-content';
const HEADING_KEY = 'page-about-founder-note';
const contentOf = (row, key) => row?.content || sectionDefinition(key).content;
export default function pageModel() {
  return {
    async listSections() {
      const saved = await db.siteSection.findMany({
        orderBy: {
          key: 'asc'
        }
      });
      return mergeSections(saved);
    },
    async findSection(key) {
      return db.siteSection.findUnique({
        where: {
          key
        }
      });
    },
    async getTeam() {
      const about = contentOf(await db.siteSection.findUnique({ where: { key: TEAM_KEY } }), TEAM_KEY);
      const heading = contentOf(await db.siteSection.findUnique({ where: { key: HEADING_KEY } }), HEADING_KEY);
      return {
        visible: about.teamVisible !== false,
        heading: heading.text07 || '',
        note: heading.text08 || '',
        members: about.team || []
      };
    },
    // Changes only the team fields; the founder letter, story and values are kept.
    async saveTeam({ visible, heading, note, members }) {
      const changes = [
        [TEAM_KEY, { team: members, teamVisible: visible }],
        [HEADING_KEY, { text07: heading, text08: note }]
      ];
      return db.$transaction(async tx => {
        for (const [key, fields] of changes) {
          await tx.$queryRaw`SELECT \`key\` FROM SiteSection WHERE \`key\` = ${key} FOR UPDATE`;
          const row = await tx.siteSection.findUnique({ where: { key } });
          const content = { ...contentOf(row, key), ...fields };
          await tx.siteSection.upsert({
            where: { key },
            update: { content },
            create: { key, label: sectionDefinition(key).label, content }
          });
        }
      });
    },
    async saveSection(key, label, content) {
      return db.siteSection.upsert({
        where: {
          key
        },
        update: {
          content
        },
        create: {
          key,
          label,
          content
        }
      });
    }
  };
}
