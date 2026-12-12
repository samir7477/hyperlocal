"use client";

import { useEffect } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

export function DashboardToast({ notification, onDismiss }) {
  useEffect(() => {
    if (!notification) return undefined;
    const timeout = window.setTimeout(onDismiss, 5000);
    return () => window.clearTimeout(timeout);
  }, [notification, onDismiss]);

  if (!notification) return null;
  const isSuccess = notification.type === "success";
  const Icon = isSuccess ? CheckCircle2 : AlertCircle;

  return (
    <div className={`dashboard-toast ${isSuccess ? "is-success" : "is-error"}`} role={isSuccess ? "status" : "alert"}>
      <Icon size={17} />
      <span>{notification.message}</span>
      <button type="button" aria-label="Dismiss notification" onClick={onDismiss}><X size={15} /></button>
    </div>
  );
}
