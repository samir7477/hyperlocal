"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, LoaderCircle, LockKeyhole, Mail } from "lucide-react";
import { apiRequest } from "../lib/api";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notification, setNotification] = useState(null);

  async function submit(event) {
    event.preventDefault();
    setNotification(null);
    setSubmitting(true);
    try {
      const result = await apiRequest("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setNotification({ type: "success", message: result.message });
    } catch (error) {
      setNotification({ type: "error", message: error.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-page page-container">
      <div className="auth-panel panel">
        <Link className="back-link" href="/login"><ArrowLeft size={15} /> Back to sign in</Link>
        <span className="auth-mark"><LockKeyhole size={22} /></span>
        <span className="eyebrow">Account recovery</span>
        <h1>Forgot your password?</h1>
        <p className="auth-lede">Enter the email address on your account. If it’s registered, we’ll send a short-lived reset link.</p>
        <form className="auth-form" onSubmit={submit}>
          <label className="form-field"><span>Email address</span><div className="input-with-icon"><Mail size={17} /><input type="email" name="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></div></label>
          {notification && <div className={`notice ${notification.type === "success" ? "notice-success" : "notice-error"}`} role={notification.type === "success" ? "status" : "alert"}>{notification.message}</div>}
          <button type="submit" className="button button-primary auth-submit" disabled={submitting}>{submitting ? <><LoaderCircle className="spinner" size={17} /> Sending...</> : "Send reset link"}</button>
        </form>
        <p className="auth-switch">Remembered it? <Link href="/login">Sign in</Link></p>
      </div>
    </section>
  );
}
