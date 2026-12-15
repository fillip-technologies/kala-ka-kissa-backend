import { db } from '../config/db.js';
const conflict = (message) => Object.assign(new Error(message), { status: 409 });
export default function requestTypeModel() {
  return {
    async list(activeOnly = false) {
      return db.requestType.findMany({
        where: activeOnly ? { active: true } : {},
        orderBy: { id: 'asc' },
      });
    },
    async find(id) {
      return db.requestType.findUnique({ where: { id } });
    },
    async create(data) {
      return db.requestType.create({ data });
    },
    async update(id, data) {
      // Lock against simultaneous submission/type-kind edits. Old requests retain snapshots.
      return db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM RequestType WHERE id = ${id} FOR UPDATE`;
        const previous = await tx.requestType.findUnique({ where: { id } });
        if (!previous)
          throw Object.assign(new Error('Request type not found'), { status: 404 });
        if (previous.code !== data.code)
          throw conflict('Request type code is permanent; create another type');
        if (
          previous.kind !== data.kind &&
          (await tx.userRequest.count({ where: { typeId: id } }))
        )
          throw conflict('Used request type kind cannot change; create another type');
        return tx.requestType.update({ where: { id }, data });
      });
    },
  };
}
