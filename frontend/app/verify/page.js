"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check, LoaderCircle, LockKeyhole, Mail, Phone, RotateCw } from "lucide-react";
import { apiRequest } from "../../lib/api";

function verificationRequest(token, path, options = {}) {
  return apiRequest(path, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
  });
}

function secondsRemaining(timestamp, now) {
  if (!timestamp) return 0;
  return Math.max(0, Math.ceil((new Date(timestamp).getTime() - now) / 1000));
}

export default function VerificationPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [status, setStatus] = useState(null);
  const [delivery, setDelivery] = useState(null);
  const [selectedChannel, setSelectedChannel] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const storedToken = window.sessionStorage.getItem("hyer-otp-token");
    const storedDelivery = window.sessionStorage.getItem("hyer-otp-delivery");
    setToken(storedToken || "");
    if (storedDelivery) {
      try {
        setDelivery(JSON.parse(storedDelivery));
      } catch {
        setPageError("The saved verification details could not be read. Please register again.");
      }
    }
    if (!storedToken) {
      setLoading(false);
      return;
    }
    verificationRequest(storedToken, "/auth/verification-status")
      .then((result) => {
        setStatus(result);
        setSelectedChannel(result.verificationMethod ||
          (result.email && !result.phone ? "email" : result.phone && !result.email ? "phone" : ""));
      })
      .catch((requestError) => setPageError(requestError.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!status?.complete) return undefined;
    const timer = window.setTimeout(() => {
      window.sessionStorage.removeItem("hyer-otp-token");
      window.sessionStorage.removeItem("hyer-otp-delivery");
      router.replace("/login?verified=1");
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [router, status?.complete]);

  const refreshStatus = useCallback(async () => {
    const result = await verificationRequest(token, "/auth/verification-status");
    setStatus(result);
    if (result.verificationMethod) setSelectedChannel(result.verificationMethod);
    return result;
  }, [token]);

  const selectMethod = useCallback(async () => {
    if (!selectedChannel) {
      setError("Choose email or mobile verification to continue.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await verificationRequest(token, "/auth/send-otp", {
        method: "POST",
        body: JSON.stringify({ channel: selectedChannel }),
      });
      if (typeof result.complete === "boolean") {
        setStatus(result);
      } else {
        setStatus((previous) => ({
          ...previous,
          verificationMethod: result.verificationMethod || selectedChannel,
          resendAfter: { ...previous.resendAfter, [selectedChannel]: result.resendAfter },
        }));
      }
      setDelivery((previous) => ({
        ...previous,
        channels: [{ channel: selectedChannel, delivered: true }],
      }));
    } catch (requestError) {
      setError(requestError.message);
      try {
        await refreshStatus();
      } catch {
        setPageError("Could not refresh verification status. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }, [refreshStatus, selectedChannel, token]);

  const resendCode = useCallback(async () => {
    if (!status?.verificationMethod) return;
    const channel = status.verificationMethod;
    setBusy(true);
    setError("");
    try {
      const result = await verificationRequest(token, "/auth/resend-otp", {
        method: "POST",
        body: JSON.stringify({ channel }),
      });
      setStatus((previous) => ({
        ...previous,
        resendAfter: { ...previous.resendAfter, [channel]: result.resendAfter },
      }));
      setDelivery((previous) => ({
        ...previous,
        channels: [{ channel, delivered: true }],
      }));
    } catch (requestError) {
      setError(requestError.message);
      try {
        await refreshStatus();
      } catch {
        setPageError("Could not refresh verification status. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }, [refreshStatus, status?.verificationMethod, token]);

  const verifyCode = useCallback(async () => {
    const channel = status?.verificationMethod;
    if (!channel || code.length !== 6) return;
    setBusy(true);
    setError("");
    try {
      const result = await verificationRequest(token, "/auth/verify-otp", {
        method: "POST",
        body: JSON.stringify({ channel, otp: code }),
      });
      setStatus(result);
      setCode("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }, [code, status?.verificationMethod, token]);

  function updateCode(value) {
    setCode(value.replace(/\D/g, "").slice(0, 6));
  }

  const channel = status?.verificationMethod ||
    (status?.email && !status?.phone ? "email" : status?.phone && !status?.email ? "phone" : "");
  const address = channel === "email" ? status?.email : status?.phone;
  const channelLabel = channel === "email" ? "Email" : "Mobile";
  const ChannelIcon = channel === "email" ? Mail : Phone;
  const resendCountdown = secondsRemaining(status?.resendAfter?.[channel], now);
  const initialDelivery = delivery?.channels?.find((entry) => entry.channel === channel);
  const needsMethodChoice = !status?.verificationMethod && Boolean(status?.email || status?.phone);

  if (loading) {
    return <section className="auth-page page-container"><div className="auth-panel panel verification-loading"><LoaderCircle className="spinner" size={22} /> Loading verification status...</div></section>;
  }

  if (!token || !status) {
    return (
      <section className="auth-page page-container">
        <div className="auth-panel panel">
          <Link className="back-link" href="/register"><ArrowLeft size={15} /> Back to registration</Link>
          <span className="auth-mark"><LockKeyhole size={22} /></span>
          <span className="eyebrow">Verification session</span>
          <h1>We couldn't open verification.</h1>
          <p className="auth-lede">{pageError || "Your verification session may have expired. Register again with the same details to continue."}</p>
          <Link className="button button-primary verification-register-link" href="/register">Return to registration</Link>
        </div>
      </section>
    );
  }

  return (
    <section className="auth-page page-container">
      <div className="verification-panel panel">
        <Link className="back-link" href="/register"><ArrowLeft size={15} /> Back to registration</Link>
        <span className="auth-mark"><LockKeyhole size={22} /></span>
        <span className="eyebrow">One more step</span>
        <h1>Verify your account.</h1>
        <p className="auth-lede">Verify one contact method to activate your account. If you provided both, choose which one to verify.</p>
        {status.complete ? (
          <div className="verification-success" role="status">
            <span><Check size={20} /></span>
            <div><strong>Account verified</strong><p>Your selected contact method is verified. Taking you to sign in...</p></div>
          </div>
        ) : needsMethodChoice ? (
          <div className="verification-method-panel">
            <h2>Choose how to verify</h2>
            <p>You only need to verify one of these methods.</p>
            <div className="verification-choices">
              {status.email && (
                <label className={`verification-choice ${selectedChannel === "email" ? "is-selected" : ""}`}>
                  <input
                    type="radio"
                    name="verificationMethod"
                    value="email"
                    checked={selectedChannel === "email"}
                    onChange={() => { setSelectedChannel("email"); setError(""); }}
                  />
                  <Mail size={18} />
                  <span><strong>Email OTP</strong><small>{status.email}</small></span>
                </label>
              )}
              {status.phone && (
                <label className={`verification-choice ${selectedChannel === "phone" ? "is-selected" : ""}`}>
                  <input
                    type="radio"
                    name="verificationMethod"
                    value="phone"
                    checked={selectedChannel === "phone"}
                    onChange={() => { setSelectedChannel("phone"); setError(""); }}
                  />
                  <Phone size={18} />
                  <span><strong>Mobile OTP</strong><small>{status.phone}</small></span>
                </label>
              )}
            </div>
            {error && <div className="notice notice-error" role="alert">{error}</div>}
            <button type="button" className="button button-primary verification-continue" disabled={!selectedChannel || busy} onClick={selectMethod}>
              {busy ? <><LoaderCircle className="spinner" size={16} /> Sending code...</> : "Send verification code"}
            </button>
          </div>
        ) : channel ? (
          <section className="verification-channel panel" aria-labelledby="selected-channel-title">
            <div className="verification-channel-heading">
              <span className="verification-channel-icon"><ChannelIcon size={18} /></span>
              <div>
                <h2 id="selected-channel-title">Verify by {channelLabel.toLowerCase()}</h2>
                <p>{address || "Your registered contact"}</p>
              </div>
              <span className="verification-state">Pending</span>
            </div>
            <label className="form-field verification-code-field">
              <span>Six-digit {channelLabel.toLowerCase()} code</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(event) => updateCode(event.target.value)}
                placeholder="Enter 6-digit code"
                aria-label={`${channelLabel} verification code`}
              />
            </label>
            {initialDelivery && !initialDelivery.delivered && (
              <p className="verification-delivery-error" role="alert">
                {initialDelivery.message || "We could not deliver the first code. You can try again below."}
              </p>
            )}
            {error && <div className="notice notice-error" role="alert">{error}</div>}
            {pageError && <div className="notice notice-error" role="alert">{pageError}</div>}
            <div className="verification-actions">
              <button type="button" className="button button-primary" disabled={code.length !== 6 || busy} onClick={verifyCode}>
                {busy ? <><LoaderCircle className="spinner" size={16} /> Verifying...</> : "Verify"}
              </button>
              <button type="button" className="button button-outline" disabled={resendCountdown > 0 || busy} onClick={resendCode}>
                {busy ? <LoaderCircle className="spinner" size={15} /> : <RotateCw size={15} />}
                {resendCountdown > 0 ? `Resend in ${resendCountdown}s` : "Resend code"}
              </button>
            </div>
            <p className="verification-expiry-note">Codes expire after {status.expiresInMinutes || 5} minutes. Never share your code.</p>
          </section>
        ) : (
          <div className="notice notice-error" role="alert">
            {pageError || "No verification contact is available. Register again with an email or mobile number."}
          </div>
        )}
      </div>
    </section>
  );
}
