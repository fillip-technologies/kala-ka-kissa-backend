import { db } from '../config/db.js';
export default function dashboardModel() {
  return {
    async countsForAccount(accountId) {
      const where = {
        vender_id: accountId
      };
      const [categories, products, artists, activeProducts] = await Promise.all([db.artCategory.count({
        where
      }), db.artProduct.count({
        where
      }), db.artistProfile.count({
        where
      }), db.artProduct.count({
        where: {
          ...where,
          status: true
        }
      })]);
      return {
        categories,
        products,
        artists,
        activeProducts
      };
    }
  };
}
