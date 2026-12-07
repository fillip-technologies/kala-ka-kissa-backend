import { db } from '../config/db.js';
import { mergeSections } from '../utils/pageDefinitions.js';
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
