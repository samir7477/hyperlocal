"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Eye, EyeOff, LoaderCircle, LockKeyhole } from "lucide-react";
import { apiRequest } from "../lib/api";

export function ResetPasswordForm() {
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notification, setNotification] = useState(null);
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token") || "");
  }, []);

  async function submit(event) {
    event.preventDefault();
    setNotification(null);
    if (password !== confirmPassword) {
      setNotification({ type: "error", message: "Passwords do not match." });
      return;
    }
    setSubmitting(true);
    try {
      const result = await apiRequest("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      setComplete(true);
      setNotification({ type: "success", message: result.message });
    } catch (error) {
      setNotification({ type: "error", message: error.message });
    } finally {
      setSubmitting(false);
    }
  }

  const passwordType = showPassword ? "text" : "password";
  return (
    <section className="auth-page page-container">
      <div className="auth-panel panel">
        <Link className="back-link" href="/login"><ArrowLeft size={15} /> Back to sign in</Link>
        <span className="auth-mark"><LockKeyhole size={22} /></span>
        <span className="eyebrow">Account recovery</span>
        <h1>Choose a new password.</h1>
        <p className="auth-lede">Use at least 8 characters. Your reset link can only be used once.</p>
        {!token ? (
          <div className="notice notice-warning" role="status">This reset link is missing or still loading. Open the complete link from your email, or <Link href="/forgot-password">request another</Link>.</div>
        ) : complete ? (
          <div className="auth-form">
            {notification && <div className="notice notice-success" role="status">{notification.message}</div>}
            <Link className="button button-primary auth-submit" href="/login">Continue to sign in</Link>
          </div>
        ) : (
          <form className="auth-form" onSubmit={submit}>
            <label className="form-field"><span>New password</span><div className="input-with-icon"><LockKeyhole size={17} /><input className="password-input" type={passwordType} name="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" /><button className="password-visibility" type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></label>
            <label className="form-field"><span>Confirm new password</span><div className="input-with-icon"><LockKeyhole size={17} /><input className="password-input" type={showConfirmation ? "text" : "password"} name="confirmPassword" autoComplete="new-password" required minLength={8} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Enter your new password again" /><button className="password-visibility" type="button" aria-label={showConfirmation ? "Hide confirmation password" : "Show confirmation password"} onClick={() => setShowConfirmation((shown) => !shown)}>{showConfirmation ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></label>
            {notification && <div className="notice notice-error" role="alert">{notification.message}</div>}
            <button type="submit" className="button button-primary auth-submit" disabled={submitting}>{submitting ? <><LoaderCircle className="spinner" size={17} /> Updating...</> : "Reset password"}</button>
          </form>
        )}
      </div>
    </section>
  );
}
