"use client";

import Link from "next/link";
import { ArrowRight, CalendarDays, CheckCircle2, ClipboardList, MapPin, Search, UserRound } from "lucide-react";
import { useDashboard } from "./DashboardShell";

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Recently"
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function DashboardOverview() {
  const { profile, reports, stats, loading } = useDashboard();

  if (loading) {
    return <div className="dashboard-overview-skeleton" aria-label="Loading dashboard">
      <div className="dashboard-stat-grid">{[1, 2, 3, 4].map((item) => <div className="dashboard-skeleton-card" key={item} />)}</div>
      <div className="dashboard-skeleton-card dashboard-skeleton-wide" />
    </div>;
  }

  const cards = [
    { label: "Lost posts", value: stats.lost, icon: Search, tone: "blue" },
    { label: "Found posts", value: stats.found, icon: CheckCircle2, tone: "green" },
    { label: "Active posts", value: stats.active, icon: ClipboardList, tone: "gold" },
    { label: "Resolved posts", value: stats.resolved, icon: CheckCircle2, tone: "purple" },
  ];

  return (
    <div className="dashboard-overview">
      <div className="dashboard-stat-grid">
        {cards.map(({ label, value, icon: Icon, tone }) => (
          <article className="dashboard-stat-card panel" key={label}>
            <span className={`dashboard-stat-icon tone-${tone}`}><Icon size={18} /></span>
            <span className="dashboard-stat-value">{value}</span>
            <span className="dashboard-stat-label">{label}</span>
          </article>
        ))}
      </div>
      <div className="dashboard-overview-grid">
        <section className="dashboard-panel panel">
          <div className="dashboard-panel-heading">
            <div><span className="eyebrow">Account</span><h2>Your profile</h2></div>
            <Link href="/dashboard/profile" aria-label="Manage your profile"><ArrowRight size={17} /></Link>
          </div>
          <div className="dashboard-profile-summary">
            <span className="dashboard-profile-icon"><UserRound size={22} /></span>
            <div><strong>{profile?.name || "Neighbor"}</strong><span>{profile?.email || "No email address added"}</span></div>
          </div>
          <div className="dashboard-profile-facts">
            <span><small>Mobile</small><strong>{profile?.phone || "Not provided"}</strong></span>
            <span><small>Account</small><strong className="dashboard-account-active">Active</strong></span>
          </div>
        </section>
        <section className="dashboard-panel panel">
          <div className="dashboard-panel-heading">
            <div><span className="eyebrow">Your activity</span><h2>Recent posts</h2></div>
            <Link href="/dashboard/posts" aria-label="View all posts"><ArrowRight size={17} /></Link>
          </div>
          {reports.length ? (
            <ul className="dashboard-recent-list">
              {reports.slice(0, 5).map((report) => (
                <li key={report.id}>
                  <span className={`dashboard-recent-type ${report.type}`}>{report.type === "lost" ? "Lost" : "Found"}</span>
                  <span className="dashboard-recent-copy"><Link href={`/items/${report.id}`}>{report.name}</Link><small><CalendarDays size={12} /> {formatDate(report.createdAt)}</small></span>
                  <span className={`dashboard-status status-${report.status}`}>{report.status === "returned" ? "Resolved" : report.status === "closed" ? "Closed" : report.status === "claimed" ? "Claim in progress" : "Active"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="dashboard-empty-inline"><ClipboardList size={23} /><strong>No posts yet</strong><span>Your reports will appear here.</span><Link href="/report/lost">Create your first post <ArrowRight size={13} /></Link></div>
          )}
        </section>
      </div>
      <section className="dashboard-activity-note">
        <MapPin size={17} /><span>Your posts help neighbors reconnect with their belongings. <Link href="/dashboard/posts">Manage your posts</Link></span>
      </section>
    </div>
  );
}
