"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, CalendarDays, CheckCircle2, LoaderCircle, MapPin, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { apiRequest, getImageUrl } from "../lib/api";
import { demoReports } from "../lib/demo-data";

export function ItemDetails() {
  const { id } = useParams();
  const { user, ready } = useAuth();
  const [item, setItem] = useState(null);
  const [isDemo, setIsDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [claimDetails, setClaimDetails] = useState("");
  const [claimError, setClaimError] = useState("");
  const [claimSent, setClaimSent] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest(`/reports/${id}`)
      .then(({ report }) => { if (active) setItem(report); })
      .catch(() => {
        const demo = demoReports.find((report) => report.id === id);
        if (active && demo) {
          setItem(demo);
          setIsDemo(true);
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  async function submitClaim(event) {
    event.preventDefault();
    setClaimError("");
    if (!claimDetails.trim()) {
      setClaimError("Share a detail that helps identify this item.");
      return;
    }
    setSending(true);
    try {
      await apiRequest(`/reports/${id}/claims`, {
        method: "POST",
        body: JSON.stringify({ details: claimDetails }),
      });
      setClaimSent(true);
    } catch (error) {
      setClaimError(error.message);
    } finally {
      setSending(false);
    }
  }

  if (loading) return <div className="page-container details-loading"><LoaderCircle className="spinner" size={22} /> Loading report...</div>;
  if (!item) {
    return <section className="page-container empty-state details-not-found"><h1>We couldn’t find that report.</h1><p>It may have been removed or the link may be incorrect.</p><Link className="button button-primary" href="/">Back home</Link></section>;
  }

  const date = new Date(item.date);
  const isLost = item.type === "lost";
  return (
    <section className="page-container details-page">
      <Link className="back-link" href={isLost ? "/lost-items" : "/found-items"}><ArrowLeft size={16} /> Back to {isLost ? "lost items" : "found items"}</Link>
      {isDemo && <div className="notice notice-info">This is an example report. Connect the API to view live item details and submit claims.</div>}
      <div className="details-layout">
        <div className="details-photo-column">
          <div className={`details-photo ${isLost ? "lost-image" : "found-image"}`}>
            {item.imageUrls?.[0] ? <img src={getImageUrl(item.imageUrls[0])} alt={item.name} /> : <span className="item-image-placeholder">No photo provided</span>}
            <span className={`status-pill status-${item.status || "open"}`}>{item.status === "returned" ? "Reunited" : isLost ? "Lost item" : "Found item"}</span>
          </div>
          {item.imageUrls?.length > 1 && <div className="details-thumbnails">{item.imageUrls.slice(1).map((image) => <img src={getImageUrl(image)} alt={`${item.name} additional view`} key={image} />)}</div>}
          <div className="details-safety"><ShieldCheck size={19} /><p><strong>Keep it neighborly.</strong> Arrange a public handoff and make sure the right person can identify the item.</p></div>
        </div>
        <div className="details-copy">
          <span className="eyebrow">{isLost ? "A neighbor is looking for this" : "A neighbor found this"}</span>
          <h1>{item.name}</h1>
          <span className="category-chip details-category">{item.category}</span>
          <p className="details-description">{item.description}</p>
          <div className="details-facts">
            <div><span className="fact-icon"><MapPin size={17} /></span><span><small>{isLost ? "Last seen around" : "Found around"}</small><strong>{item.location}</strong></span></div>
            <div><span className="fact-icon"><CalendarDays size={17} /></span><span><small>{isLost ? "Date lost" : "Date found"}</small><strong>{Number.isNaN(date.getTime()) ? "Recently" : date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</strong></span></div>
          </div>
          {isLost && item.status === "open" && (
            <div className="claim-panel">
              <span className="eyebrow">Think this could be yours?</span>
              <h2>Make an ownership claim</h2>
              {claimSent ? (
                <div className="claim-success"><CheckCircle2 size={20} /><span><strong>Your claim is on its way.</strong><small>The reporter will be able to review your identifying details.</small></span></div>
              ) : !ready || !user ? (
                <div className="claim-signin"><p>Sign in to share how you can identify this item.</p><Link className="button button-primary button-small" href={`/login?next=/items/${item.id}`}>Sign in to claim</Link></div>
              ) : isDemo ? (
                <p className="muted-copy">Claims are available when connected to the live community board.</p>
              ) : (
                <form onSubmit={submitClaim}>
                  <label className="form-field"><span>What detail could identify it as yours?</span><textarea rows={4} maxLength={1500} value={claimDetails} onChange={(event) => setClaimDetails(event.target.value)} placeholder="A distinctive mark, what's inside, or another detail only its owner would know..." required /></label>
                  {claimError && <div className="notice notice-error" role="alert">{claimError}</div>}
                  <button className="button button-primary claim-submit" type="submit" disabled={sending}>{sending ? <><LoaderCircle size={16} className="spinner" /> Sending...</> : "Send claim"}</button>
                </form>
              )}
            </div>
          )}
          {!isLost && <div className="claim-panel found-panel"><span className="eyebrow">Know who it belongs to?</span><h2>Help it get home</h2><p>Share this report with someone who may be looking for it, or let your neighbors know you’ve seen it.</p><Link className="button button-primary" href="/lost-items">Check lost reports</Link></div>}
        </div>
      </div>
    </section>
  );
}
