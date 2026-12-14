"use client";

import { useState, type ReactNode } from "react";

export type AdminRow = {
  id: string;
  label: string;
  detail: string;
  order: number;
  status: string;
  amount?: number;
  displayAmount?: string;
  actions?: ReactNode;
};

export function StatusBadge({ status }: { status: string }) {
  return <span className="status-badge" data-status={status}>
    {status.replaceAll("_", " ")}
  </span>;
}

const pageSize = 10;

export default function AdminTable({ title, rows, empty }: {
  title: string; rows: AdminRow[]; empty: string;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(0);
  const statuses = [...new Set(rows.map(row => row.status))].sort();
  const filtered = rows.filter(row => (!status || row.status === status) &&
    [row.label, row.detail, row.id].some(value =>
      value.toLowerCase().includes(query.trim().toLowerCase())));
  filtered.sort((a, b) => sort === "name" ? a.label.localeCompare(b.label)
    : sort === "amount" ? (b.amount ?? 0) - (a.amount ?? 0) : b.order - a.order);
  const count = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, count - 1);
  const hasAmount = rows.some(row => row.amount !== undefined);

  return <>
    <div className="admin-filters">
      <label>Search {title.toLowerCase()}
        <input type="search" value={query} onChange={event => {
          setQuery(event.target.value); setPage(0);
        }} />
      </label>
      <label>Status
        <select value={status} onChange={event => { setStatus(event.target.value); setPage(0); }}>
          <option value="">All statuses</option>
          {statuses.map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
        </select>
      </label>
      <label>Sort by
        <select value={sort} onChange={event => { setSort(event.target.value); setPage(0); }}>
          <option value="recent">Default order</option>
          <option value="name">Name</option>
          {hasAmount && <option value="amount">Highest amount</option>}
        </select>
      </label>
    </div>
    {!filtered.length ? <p role="status" className="empty-state">{rows.length
      ? "Nothing matches. Clear the search or choose another status."
      : empty}</p> : <>
      <div className="table-scroll" tabIndex={0} role="region" aria-label={title + " table"}>
        <table className="admin-table">
          <thead><tr><th scope="col">{title}</th><th scope="col">Status</th>
            {hasAmount && <th scope="col" className="numeric">Amount</th>}
            <th scope="col">Actions</th></tr></thead>
          <tbody>{filtered.slice(current * pageSize, (current + 1) * pageSize).map(row => (
            <tr key={row.id}>
              <th scope="row"><strong>{row.label}</strong><small>{row.detail}</small></th>
              <td><StatusBadge status={row.status} /></td>
              {hasAmount && <td className="numeric">{row.displayAmount}</td>}
              <td>{row.actions ? <details className="row-actions">
                <summary aria-label={"Actions for " + row.label}>Actions</summary>
                <div>{row.actions}</div>
              </details> : "—"}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className="table-pagination">
        <span role="status">{current * pageSize + 1}–{Math.min((current + 1) * pageSize, filtered.length)} of {filtered.length}</span>
        <div className="buttons">
          <button className="btn light" disabled={!current} onClick={() => setPage(current - 1)}>Previous</button>
          <button className="btn light" disabled={current + 1 >= count} onClick={() => setPage(current + 1)}>Next</button>
        </div>
      </div>
    </>}
  </>;
}
