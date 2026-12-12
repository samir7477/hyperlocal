"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, LoaderCircle, LockKeyhole, Mail, Phone, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export function AuthForm({ mode }) {
  const isRegister = mode === "register";
  const router = useRouter();
  const { login, register } = useAuth();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    const formData = new FormData(event.currentTarget);
    const credentials = Object.fromEntries(formData.entries());
    if (isRegister && !String(credentials.email || "").trim() && !String(credentials.phone || "").trim()) {
      setError("Enter an email address or mobile number to continue.");
      return;
    }
    setSubmitting(true);
    try {
      if (isRegister) {
        await register(credentials);
        router.push("/verify");
      } else {
        await login(credentials);
        const next = new URLSearchParams(window.location.search).get("next");
        router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
      }
    } catch (authError) {
      setError(authError.message);
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-page page-container">
      <div className="auth-panel panel">
        <Link className="back-link" href="/"><ArrowLeft size={15} /> Back to home</Link>
        <span className="auth-mark"><UserRound size={23} /></span>
        <span className="eyebrow">{isRegister ? "A better neighborhood starts here" : "Welcome back, neighbor"}</span>
        <h1>{isRegister ? "Join Hyper Local." : "Good to see you again."}</h1>
        <p className="auth-lede">{isRegister ? "Create your account to report an item or help reunite a neighbor with theirs." : "Sign in to post reports and follow up on ownership claims."}</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          {isRegister && <label className="form-field"><span>Your name</span><div className="input-with-icon"><UserRound size={17} /><input type="text" name="name" autoComplete="name" required maxLength={80} placeholder="Jamie Parker" /></div></label>}
          <label className="form-field"><span>{isRegister ? "Email address (optional)" : "Email or mobile number"}</span><div className="input-with-icon"><Mail size={17} /><input type={isRegister ? "email" : "text"} name={isRegister ? "email" : "identifier"} autoComplete={isRegister ? "email" : "username"} required={!isRegister} maxLength={254} placeholder={isRegister ? "you@example.com" : "you@example.com or +1 555 123 4567"} /></div></label>
          {isRegister && <label className="form-field"><span>Mobile number with country code (optional)</span><div className="input-with-icon"><Phone size={17} /><input type="tel" name="phone" autoComplete="tel" maxLength={20} placeholder="+1 555 123 4567" /></div></label>}
          <label className="form-field"><span>Password</span><div className="input-with-icon"><LockKeyhole size={17} /><input type="password" name="password" autoComplete={isRegister ? "new-password" : "current-password"} required minLength={8} maxLength={128} placeholder="At least 8 characters" /></div></label>
          {isRegister && <label className="form-field"><span>Confirm password</span><div className="input-with-icon"><LockKeyhole size={17} /><input type="password" name="confirmPassword" autoComplete="new-password" required minLength={8} maxLength={128} placeholder="Re-enter your password" /></div></label>}
          {error && <div className="notice notice-error" role="alert">{error}</div>}
          {!isRegister && <Link className="auth-forgot-link" href="/forgot-password">Forgot your password?</Link>}
          <button type="submit" className="button button-primary auth-submit" disabled={submitting}>{submitting ? <><LoaderCircle className="spinner" size={17} /> Please wait...</> : isRegister ? "Create account" : "Sign in"}</button>
        </form>
        <p className="auth-switch">{isRegister ? "Already part of the neighborhood?" : "New to Hyper Local?"} <Link href={isRegister ? "/login" : "/register"}>{isRegister ? "Sign in" : "Create an account"}</Link></p>
        <div className="auth-private"><LockKeyhole size={14} /> Your contact details stay private.</div>
      </div>
    </section>
  );
}
