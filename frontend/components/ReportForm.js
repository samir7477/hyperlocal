"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../lib/api";
import { compressImage } from "../lib/images";

const categories = ["Accessories", "Bags", "Clothing", "Electronics", "Keys", "Pets", "Sports", "Wallets", "Other"];
const maximumPhotos = 5;

export function ReportForm({ type }) {
  const isLost = type === "lost";
  const { user, ready } = useAuth();
  const [photos, setPhotos] = useState([]);
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [createdReportId, setCreatedReportId] = useState("");
  const fileInput = useRef(null);
  const photosRef = useRef(photos);
  const today = new Date().toISOString().slice(0, 10);

  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.preview)), []);

  async function handlePhotoSelection(event) {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    if (!selected.length) return;
    if (photos.length + selected.length > maximumPhotos) {
      setError(`You can add up to ${maximumPhotos} photos.`);
      return;
    }

    setError("");
    setCompressing(true);
    const compressed = [];
    try {
      for (const file of selected) {
        const image = await compressImage(file);
        compressed.push({ file: image, preview: URL.createObjectURL(image) });
      }
      setPhotos((current) => [...current, ...compressed]);
    } catch (selectionError) {
      compressed.forEach((photo) => URL.revokeObjectURL(photo.preview));
      setError(selectionError.message);
    } finally {
      setCompressing(false);
    }
  }

  function removePhoto(index) {
    setPhotos((current) => {
      const photo = current[index];
      if (photo) URL.revokeObjectURL(photo.preview);
      return current.filter((_, photoIndex) => photoIndex !== index);
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    if (!user) {
      setError("Please sign in before submitting a report.");
      return;
    }
    if (compressing) {
      setError("Please wait for your photos to finish preparing.");
      return;
    }

    const fields = new FormData(form);
    const payload = new FormData();
    for (const key of ["type", "name", "category", "description", "location", "date", "contact"]) {
      payload.append(key, key === "type" ? type : fields.get(key));
    }
    photos.forEach(({ file }) => payload.append("images", file));

    setSubmitting(true);
    try {
      const result = await apiRequest("/reports", { method: "POST", body: payload });
      setSuccess("Your report is live. Thanks for helping a neighbor.");
      setCreatedReportId(result.report.id);
      setSubmitting(false);
    } catch (requestError) {
      setError(requestError.message);
      setSubmitting(false);
    }
  }

  return (
    <section className="form-page page-container">
      <Link className="back-link" href={isLost ? "/lost-items" : "/found-items"}><ArrowLeft size={16} /> Back to {isLost ? "lost items" : "found items"}</Link>
      <div className="form-layout">
        <div className="form-intro">
          <span className="eyebrow">{isLost ? "Let’s get it back" : "You found something wonderful"}</span>
          <h1>{isLost ? "Tell us what’s missing." : "Help it find its person."}</h1>
          <p>{isLost ? "Share a few details with your neighbors. The more you remember, the easier it is to make a match." : "A few details can help a neighbor recognize what they’ve been missing."}</p>
          <div className="form-aside-note"><span><Check size={16} /></span><p>Your contact details are stored privately and never appear on your public report.</p></div>
        </div>
        <form className="report-form panel" onSubmit={handleSubmit}>
          <div className="form-panel-title"><span className="form-step">01</span><div><h2>Item details</h2><p>Fields marked with <b>*</b> are required.</p></div></div>
          {!ready ? <div className="notice notice-info">Checking your sign-in...</div> : !user ? (
            <div className="notice notice-warning">Please <Link href="/login">sign in</Link> or <Link href="/register">create an account</Link> to publish a report.</div>
          ) : null}
          <div className="form-grid">
            <label className="form-field full-field"><span>Item name <b>*</b></span><input name="name" required maxLength={120} placeholder="e.g. Blue canvas backpack" /></label>
            <label className="form-field"><span>Category <b>*</b></span><select name="category" required defaultValue=""><option value="" disabled>Select a category</option>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
            <label className="form-field"><span>{isLost ? "Date lost" : "Date found"} <b>*</b></span><input name="date" type="date" required max={today} defaultValue={today} /></label>
            <label className="form-field full-field"><span>Description <b>*</b></span><textarea name="description" rows={4} required maxLength={2000} placeholder="Color, brand, distinguishing marks — anything that could help identify it." /></label>
            <label className="form-field full-field"><span>{isLost ? "Where did you last see it?" : "Where did you find it?"} <b>*</b></span><input name="location" required maxLength={200} placeholder="A nearby street, park, or landmark" /></label>
          </div>
          <div className="form-field photo-field">
            <span>Add photos <small>(optional · JPG or PNG · max 100 KB each)</small></span>
            <button type="button" className="upload-zone" onClick={() => fileInput.current?.click()} disabled={compressing || photos.length >= maximumPhotos}>
              {compressing ? <LoaderCircle className="spinner" size={23} /> : <ImagePlus size={23} />}
              <strong>{compressing ? "Preparing your photo..." : "Choose photos"}</strong>
              <span>We’ll automatically resize and compress each photo to 100 KB or less.</span>
            </button>
            <input ref={fileInput} className="visually-hidden" type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" multiple onChange={handlePhotoSelection} />
            {photos.length > 0 && <div className="photo-previews">{photos.map((photo, index) => (
              <div className="photo-preview" key={photo.preview}><img src={photo.preview} alt={`Selected photo ${index + 1}`} /><button type="button" aria-label={`Remove photo ${index + 1}`} onClick={() => removePhoto(index)}><Trash2 size={15} /></button><small>{(photo.file.size / 1024).toFixed(0)} KB</small></div>
            ))}</div>}
          </div>
          <div className="form-divider" />
          <div className="form-panel-title contact-title"><span className="form-step">02</span><div><h2>How can we reach you?</h2><p>Your contact details are stored privately and omitted from the public report.</p></div></div>
          <label className="form-field full-field"><span>Email or phone number <b>*</b></span><input name="contact" autoComplete="email" required maxLength={200} placeholder="Where can we reach you?" /></label>
          {error && <div className="notice notice-error" role="alert">{error}</div>}
          {success && <div className="notice notice-success" role="status">{success} <Link href={`/items/${createdReportId}`}>View your report</Link></div>}
          <button className="button button-primary form-submit" type="submit" disabled={submitting || compressing || !user || Boolean(createdReportId)}>
            {submitting ? <><LoaderCircle className="spinner" size={17} /> Publishing...</> : createdReportId ? <>Report published <Check size={17} /></> : <>Publish report <Check size={17} /></>}
          </button>
          <p className="form-privacy">By posting, you agree to keep your neighbors’ belongings safe and treat everyone with kindness.</p>
        </form>
      </div>
    </section>
  );
}
