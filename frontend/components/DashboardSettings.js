"use client";

import { useState } from "react";
import { CheckCircle2, KeyRound, LoaderCircle, LockKeyhole, Mail, Phone } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useDashboard } from "./DashboardShell";
import { DashboardToast } from "./DashboardToast";
import { apiRequest } from "../lib/api";

export function DashboardSettings() {
  const { profile, loading, setProfile } = useDashboard();
  const { replaceSession } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [channel, setChannel] = useState("email");
  const [contactValue, setContactValue] = useState("");
  const [pendingChange, setPendingChange] = useState(null);
  const [otp, setOtp] = useState("");
  const [contactSaving, setContactSaving] = useState(false);
  const [notification, setNotification] = useState(null);

  async function changePassword(event) {
    event.preventDefault();
    setNotification(null);
    if (newPassword !== confirmPassword) {
      setNotification({ type: "error", message: "The new passwords do not match." });
      return;
    }
    setPasswordSaving(true);
    try {
      const session = await apiRequest("/auth/password", {
        method: "PATCH",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      replaceSession(session);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setNotification({ type: "success", message: "Your password was changed. Other sessions have been signed out." });
    } catch (error) {
      setNotification({ type: "error", message: error.message });
    } finally {
      setPasswordSaving(false);
    }
  }

  async function requestCode(event) {
    event.preventDefault();
    setNotification(null);
    setContactSaving(true);
    try {
      await apiRequest("/auth/contact-change", {
        method: "POST",
        body: JSON.stringify({ channel, value: contactValue }),
      });
      setPendingChange({ channel, value: contactValue });
      setOtp("");
      setNotification({
        type: "success",
        message: `A verification code was sent to your new ${channel === "email" ? "email address" : "mobile number"}.`,
      });
    } catch (error) {
      setNotification({ type: "error", message: error.message });
    } finally {
      setContactSaving(false);
    }
  }

  async function verifyCode(event) {
    event.preventDefault();
    if (!pendingChange) return;
    setNotification(null);
    setContactSaving(true);
    try {
      const result = await apiRequest("/auth/contact-change/verify", {
        method: "POST",
        body: JSON.stringify({ channel: pendingChange.channel, otp }),
      });
      setProfile(result.user);
      setPendingChange(null);
      setOtp("");
      setContactValue("");
      setNotification({ type: "success", message: "Your contact details were updated and verified." });
    } catch (error) {
      setNotification({ type: "error", message: error.message });
    } finally {
      setContactSaving(false);
    }
  }

  function chooseChannel(nextChannel) {
    setChannel(nextChannel);
    setContactValue("");
    setNotification(null);
  }

  if (loading) {
    return <div className="dashboard-profile-skeleton" aria-label="Loading settings">
      <div className="dashboard-skeleton-card dashboard-skeleton-wide" />
      <div className="dashboard-skeleton-card dashboard-skeleton-wide" />
    </div>;
  }

  const currentContact = channel === "email" ? profile?.email : profile?.phone;
  const contactLabel = channel === "email" ? "Email address" : "Mobile number";

  return (
    <section className="dashboard-settings-page">
      <div className="dashboard-section-heading">
        <div><span className="eyebrow">Account settings</span><h2>Settings</h2><p>Keep your sign-in and contact details secure.</p></div>
      </div>
      <div className="dashboard-settings-grid">
        <form className="dashboard-panel panel dashboard-settings-panel" onSubmit={changePassword}>
          <div className="dashboard-panel-heading">
            <div><span className="eyebrow">Sign-in security</span><h2>Change password</h2></div>
            <span className="dashboard-profile-icon"><KeyRound size={20} /></span>
          </div>
          <label className="form-field">
            <span>Current password</span>
            <input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required autoComplete="current-password" />
          </label>
          <label className="form-field">
            <span>New password</span>
            <input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required minLength={8} maxLength={128} autoComplete="new-password" />
          </label>
          <label className="form-field">
            <span>Confirm new password</span>
            <input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={8} maxLength={128} autoComplete="new-password" />
          </label>
          <p className="settings-help"><LockKeyhole size={14} /> Passwords must be between 8 and 128 characters. Changing it signs out other sessions.</p>
          <button className="button button-primary" type="submit" disabled={passwordSaving || !currentPassword || newPassword.length < 8 || !confirmPassword}>
            {passwordSaving ? <><LoaderCircle className="spinner" size={16} /> Updating...</> : "Update password"}
          </button>
        </form>

        <div className="dashboard-panel panel dashboard-settings-panel">
          <div className="dashboard-panel-heading">
            <div><span className="eyebrow">Verified contact</span><h2>Update email or mobile</h2></div>
            <span className="dashboard-profile-icon"><CheckCircle2 size={20} /></span>
          </div>
          <div className="settings-current-contact">
            <span>{channel === "email" ? <Mail size={15} /> : <Phone size={15} />}</span>
            <div><small>Current {channel === "email" ? "email" : "mobile"}</small><strong>{currentContact || "Not provided"}</strong></div>
            <span className="settings-verified">{(channel === "email" ? profile?.emailVerified : profile?.phoneVerified) ? "Verified" : "Unverified"}</span>
          </div>
          <div className="settings-channel-tabs" role="group" aria-label="Choose contact to update">
            <button type="button" className={channel === "email" ? "is-active" : ""} disabled={Boolean(pendingChange)} onClick={() => chooseChannel("email")}>Email</button>
            <button type="button" className={channel === "phone" ? "is-active" : ""} disabled={Boolean(pendingChange)} onClick={() => chooseChannel("phone")}>Mobile</button>
          </div>
          {pendingChange ? (
            <form className="settings-contact-form" onSubmit={verifyCode}>
              <p className="settings-pending-copy">Enter the 6-digit code sent to <strong>{pendingChange.value}</strong> to apply this change.</p>
              <label className="form-field">
                <span>Verification code</span>
                <input value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
              </label>
              <div className="settings-contact-actions">
                <button className="button button-primary" type="submit" disabled={contactSaving || otp.length !== 6}>
                  {contactSaving ? <><LoaderCircle className="spinner" size={16} /> Verifying...</> : "Verify and update"}
                </button>
              </div>
            </form>
          ) : (
            <form className="settings-contact-form" onSubmit={requestCode}>
              <label className="form-field">
                <span>New {contactLabel.toLowerCase()}</span>
                <input
                  type={channel === "email" ? "email" : "tel"}
                  value={contactValue}
                  onChange={(event) => setContactValue(event.target.value)}
                  required
                  maxLength={channel === "email" ? 254 : 24}
                  autoComplete={channel === "email" ? "email" : "tel"}
                  placeholder={channel === "email" ? "you@example.com" : "+1 555 123 4567"}
                />
              </label>
              <p className="settings-help"><LockKeyhole size={14} /> This contact is updated only after you enter the verification code.</p>
              <button className="button button-primary" type="submit" disabled={contactSaving || !contactValue.trim()}>
                {contactSaving ? <><LoaderCircle className="spinner" size={16} /> Sending...</> : "Send verification code"}
              </button>
            </form>
          )}
        </div>
      </div>
      <DashboardToast notification={notification} onDismiss={() => setNotification(null)} />
    </section>
  );
}
