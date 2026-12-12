"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, LoaderCircle, MapPin, Search, Trash2 } from "lucide-react";
import { apiRequest, getImageUrl } from "../lib/api";
import { DashboardToast } from "./DashboardToast";
import { useDashboard } from "./DashboardShell";

const filters = [
  { value: "all", label: "All posts" },
  { value: "lost", label: "Lost items" },
  { value: "found", label: "Found items" },
  { value: "active", label: "Active" },
  { value: "resolved", label: "Resolved" },
];

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Recently"
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function isResolved(report) {
  return ["returned", "closed"].includes(report.status);
}

export function DashboardPosts() {
  const { reports, loading, refresh } = useDashboard();
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [postToDelete, setPostToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [notification, setNotification] = useState(null);
  const cancelButtonRef = useRef(null);

  useEffect(() => {
    if (!postToDelete) return undefined;
    cancelButtonRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !deleting) setPostToDelete(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [postToDelete, deleting]);

  const visibleReports = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return reports.filter((report) => {
      const matchesFilter = filter === "all" ||
        filter === report.type ||
        (filter === "active" && !isResolved(report)) ||
        (filter === "resolved" && isResolved(report));
      return matchesFilter && (!normalizedSearch || report.name.toLowerCase().includes(normalizedSearch));
    });
  }, [reports, filter, search]);

  async function deletePost() {
    if (!postToDelete) return;
    setDeleting(true);
    setNotification(null);
    try {
      const result = await apiRequest(`/reports/${postToDelete.id}`, { method: "DELETE" });
      setPostToDelete(null);
      try {
        await refresh();
        setNotification({
          type: result.cleanupWarning ? "error" : "success",
          message: result.cleanupWarning || result.message,
        });
      } catch {
        setNotification({
          type: "error",
          message: `${result.cleanupWarning || result.message} The dashboard could not refresh; reload the page to see the latest totals.`,
        });
      }
    } catch (error) {
      setNotification({ type: "error", message: error.message });
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return <div className="dashboard-post-skeleton" aria-label="Loading posts">
      {[1, 2, 3].map((item) => <div className="dashboard-skeleton-card dashboard-skeleton-post" key={item} />)}
    </div>;
  }

  return (
    <section className="dashboard-posts">
      <div className="dashboard-section-heading">
        <div><span className="eyebrow">Your reports</span><h2>My posts</h2><p>Manage the lost and found items you’ve shared.</p></div>
        <div className="dashboard-create-actions">
          <Link className="button button-outline button-small" href="/report/lost">Report lost</Link>
          <Link className="button button-primary button-small" href="/report/found">Report found</Link>
        </div>
      </div>
      <div className="dashboard-post-toolbar panel">
        <label className="dashboard-search"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your posts by title" aria-label="Search your posts by title" /></label>
        <div className="dashboard-filter-tabs" role="group" aria-label="Filter posts">
          {filters.map(({ value, label }) => <button key={value} type="button" className={filter === value ? "active" : ""} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
        </div>
      </div>
      <DashboardToast notification={notification} onDismiss={() => setNotification(null)} />
      {visibleReports.length ? (
        <div className="dashboard-post-list">
          {visibleReports.map((report) => (
            <article className="dashboard-post-card panel" key={report.id}>
              <div className={`dashboard-post-image ${report.type}`}>
                {report.imageUrls?.[0] ? <img src={getImageUrl(report.imageUrls[0])} alt={report.name} /> : <span>{report.type === "lost" ? "Lost item" : "Found item"}</span>}
              </div>
              <div className="dashboard-post-copy">
                <div className="dashboard-post-title-row">
                  <span className={`dashboard-post-type ${report.type}`}>{report.type === "lost" ? "Lost item" : "Found item"}</span>
                  <span className="dashboard-item-category">{report.category}</span>
                  <span className={`dashboard-status status-${report.status}`}>{report.status === "returned" ? "Resolved" : report.status === "closed" ? "Closed" : report.status === "claimed" ? "Claim in progress" : "Active"}</span>
                </div>
                <h3>{report.name}</h3>
                <p>{report.description}</p>
                <div className="dashboard-post-meta"><span><MapPin size={13} />{report.location}</span><span><CalendarDays size={13} />Posted {formatDate(report.createdAt)}</span></div>
                <div className="dashboard-post-actions">
                  <Link className="button button-outline button-small" href={`/items/${report.id}`}>View details</Link>
                  <button className="button button-danger button-small" type="button" onClick={() => setPostToDelete(report)}><Trash2 size={14} /> Delete</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="dashboard-empty panel">
          <span className="dashboard-empty-icon"><Search size={23} /></span>
          <h3>{reports.length ? "No posts match your filters" : "You haven’t shared a post yet"}</h3>
          <p>{reports.length ? "Try a different title or filter." : "Create a lost or found report to help your neighbors."}</p>
          {!reports.length && <Link className="button button-primary button-small" href="/report/lost">Create your first post</Link>}
        </div>
      )}
      {postToDelete && (
        <div className="dashboard-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleting) setPostToDelete(null); }}>
          <section className="dashboard-confirm-modal panel" role="alertdialog" aria-modal="true" aria-labelledby="delete-post-title" aria-describedby="delete-post-description">
            <span className="dashboard-modal-icon"><Trash2 size={20} /></span>
            <h2 id="delete-post-title">Delete this post?</h2>
            <p id="delete-post-description"><strong>{postToDelete.name}</strong> and its associated conversations and claims will be permanently removed.</p>
            <div className="dashboard-modal-actions">
              <button ref={cancelButtonRef} className="button button-outline" type="button" disabled={deleting} onClick={() => setPostToDelete(null)}>Cancel</button>
              <button className="button button-danger" type="button" disabled={deleting} onClick={deletePost}>{deleting ? <><LoaderCircle className="spinner" size={16} /> Deleting...</> : "Delete post"}</button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
