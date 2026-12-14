"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, LoaderCircle, LockKeyhole, UserRound } from "lucide-react";
import Link from "next/link";
import { apiRequest } from "../lib/api";
import { DashboardToast } from "./DashboardToast";
import { useDashboard } from "./DashboardShell";

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
}

export function DashboardProfile() {
  const { profile, loading, setProfile } = useDashboard();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [notification, setNotification] = useState(null);

  useEffect(() => {
    if (profile) setName(profile.name);
  }, [profile]);

  async function saveProfile(event) {
    event.preventDefault();
    setNotification(null);
    setSaving(true);
    try {
      const result = await apiRequest("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({ name }),
      });
      setProfile(result.user);
      setNotification({ type: "success", message: "Your profile was updated." });
    } catch (error) {
      setNotification({ type: "error", message: error.message });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="dashboard-profile-skeleton" aria-label="Loading profile">
      <div className="dashboard-skeleton-card dashboard-skeleton-wide" />
      <div className="dashboard-skeleton-card dashboard-skeleton-wide" />
    </div>;
  }

  return (
    <section className="dashboard-profile-page">
      <div className="dashboard-section-heading">
        <div><span className="eyebrow">Account settings</span><h2>My profile</h2><p>Keep your account details up to date.</p></div>
      </div>
      <div className="dashboard-profile-layout">
        <form className="dashboard-panel panel dashboard-profile-form" onSubmit={saveProfile}>
          <div className="dashboard-panel-heading">
            <div><span className="eyebrow">Personal details</span><h2>Profile information</h2></div>
            <span className="dashboard-profile-icon"><UserRound size={21} /></span>
          </div>
          <label className="form-field"><span>Full name</span><input value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} autoComplete="name" /></label>
          <label className="form-field"><span>Email address</span><input value={profile?.email || "Not provided"} readOnly aria-describedby="profile-contact-note" /></label>
          <label className="form-field"><span>Mobile number</span><input value={profile?.phone || "Not provided"} readOnly aria-describedby="profile-contact-note" /></label>
          <p className="dashboard-readonly-note" id="profile-contact-note"><LockKeyhole size={14} /> <span>Change email or mobile in <Link href="/dashboard/settings">Settings</Link> after verification.</span></p>
          <DashboardToast notification={notification} onDismiss={() => setNotification(null)} />
          <button className="button button-primary" type="submit" disabled={saving || !name.trim() || name.trim() === profile?.name}>
            {saving ? <><LoaderCircle className="spinner" size={16} /> Saving...</> : "Save changes"}
          </button>
        </form>
        <aside className="dashboard-panel panel dashboard-account-card">
          <span className="eyebrow">Account information</span>
          <div className="dashboard-account-state"><span><CheckCircle2 size={17} /></span><div><strong>Active account</strong><small>Your account is ready to use.</small></div></div>
          <dl>
            <div><dt>Member since</dt><dd>{formatDate(profile?.createdAt)}</dd></div>
            <div><dt>Email verified</dt><dd>{profile?.emailVerified ? "Verified" : profile?.email ? "Not verified" : "Not provided"}</dd></div>
            <div><dt>Mobile verified</dt><dd>{profile?.phoneVerified ? "Verified" : profile?.phone ? "Not verified" : "Not provided"}</dd></div>
            <div><dt>Profile photo</dt><dd>Not available</dd></div>
          </dl>
          <p>Contact details can be changed securely from Settings. Profile photos are not currently supported.</p>
        </aside>
      </div>
    </section>
  );
}
