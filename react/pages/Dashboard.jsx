import { ADMIN_ENDPOINTS } from '../../shared/apiEndpoints.js';
import { useData, Loading } from "../components/Common.jsx";
import { Link } from "react-router-dom";

export default function Dashboard() {
  const { data, error, loading } = useData(ADMIN_ENDPOINTS.ROOT);
  if (!data) return <Loading loading={loading} error={error} />;
  const cards = [
    ["My art categories", data.categories, "primary", "/art_category"],
    ["My art products", data.products, "success", "/art_products"],
    ["My artists", data.artists, "info", "/artist_profiles"],
    ["My active products", data.activeProducts, "warning", "/art_products"],
  ];
  return (
    <>
      <h1 className="admin-title mb-3">Dashboard</h1>
      <div className="row g-3">
        {cards.map(([label, count, color, path]) => (
          <div className="col-sm-6 col-xl-3" key={label}>
            <div className={`small-box text-bg-${color}`}>
              <div className="inner">
                <h3>{count}</h3>
                <p>{label}</p>
              </div>
              <Link className="small-box-footer link-light" to={path}>
                View records →
              </Link>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
