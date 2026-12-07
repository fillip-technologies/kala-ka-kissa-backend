// Date filters share only filter controls; product form inputs remain in their own files.
export default function CommerceFilter({ filter, setFilter, refresh }) {
  return (
    <div className="commerce-filter">
      <label>
        Period
        <select
          className="form-select"
          value={filter.period}
          onChange={(e) => setFilter({ ...filter, period: e.target.value, page: 1 })}
        >
          <option value="today">Today</option>
          <option value="week">Last 7 days</option>
          <option value="15days">Last 15 days</option>
          <option value="month">This month</option>
          <option value="custom">Custom dates</option>
        </select>
      </label>
      {filter.period === 'custom' && (
        <>
          <label>
            From
            <input
              type="date"
              className="form-control"
              value={filter.from}
              onChange={(e) => setFilter({ ...filter, from: e.target.value, page: 1 })}
            />
          </label>
          <label>
            To
            <input
              type="date"
              className="form-control"
              value={filter.to}
              onChange={(e) => setFilter({ ...filter, to: e.target.value, page: 1 })}
            />
          </label>
        </>
      )}
      <span className="text-secondary small">India time · newest first</span>
      <button className="btn btn-outline-secondary" onClick={refresh}>
        Refresh
      </button>
    </div>
  );
}
