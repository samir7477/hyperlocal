"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ClipboardList, LayoutDashboard, LoaderCircle, Plus, Settings, UserRound } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../lib/api";

const DashboardContext = createContext(null);
const emptyStats = { total: 0, lost: 0, found: 0, active: 0, resolved: 0 };

export function useDashboard() {
  const context = useContext(DashboardContext);
  if (!context) throw new Error("useDashboard must be used inside DashboardShell.");
  return context;
}

export function DashboardShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, ready, updateUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [reports, setReports] = useState([]);
  const [stats, setStats] = useState(emptyStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [profileResult, reportsResult] = await Promise.allSettled([
        apiRequest("/auth/me"),
        apiRequest("/reports/mine"),
      ]);
      if (profileResult.status === "fulfilled") setProfile(profileResult.value.user);
      if (reportsResult.status === "fulfilled") {
        setReports(reportsResult.value.reports);
        setStats(reportsResult.value.stats);
      }
      const failure = profileResult.status === "rejected"
        ? profileResult.reason
        : reportsResult.status === "rejected" ? reportsResult.reason : null;
      if (failure) throw failure;
      return {
        user: profileResult.value.user,
        reports: reportsResult.value.reports,
        stats: reportsResult.value.stats,
      };
    } catch (requestError) {
      setError(requestError.message);
      throw requestError;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname || "/dashboard")}`);
      return;
    }
    refresh().catch(() => {});
  }, [ready, user, pathname, router, refresh]);

  const contextValue = useMemo(() => ({
    profile,
    reports,
    stats,
    loading,
    error,
    refresh,
    setProfile: (nextProfile) => {
      setProfile(nextProfile);
      updateUser({
        name: nextProfile.name,
        email: nextProfile.email,
        phone: nextProfile.phone,
        emailVerified: nextProfile.emailVerified,
        phoneVerified: nextProfile.phoneVerified,
      });
    },
  }), [profile, reports, stats, loading, error, refresh, updateUser]);

  if (!ready || !user) {
    return <div className="dashboard-loading page-container"><LoaderCircle className="spinner" size={21} /> Checking your sign-in...</div>;
  }

  const navigation = [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/dashboard/posts", label: "My posts", icon: ClipboardList },
    { href: "/dashboard/profile", label: "My profile", icon: UserRound },
    { href: "/dashboard/settings", label: "Settings", icon: Settings },
  ];

  return (
    <DashboardContext.Provider value={contextValue}>
      <section className="dashboard-page page-container">
        <div className="dashboard-heading">
          <div>
            <span className="eyebrow">Your neighborhood account</span>
            <h1>Welcome back, {profile?.name || user.name.split(" ")[0]}.</h1>
          </div>
          <div className="dashboard-create-actions">
            <Link className="button button-outline button-small" href="/report/lost"><Plus size={15} /> Report lost</Link>
            <Link className="button button-primary button-small" href="/report/found"><Plus size={15} /> Report found</Link>
          </div>
        </div>
        <div className="dashboard-layout">
          <aside className="dashboard-sidebar panel">
            <span className="dashboard-sidebar-label">Workspace</span>
            <nav aria-label="Dashboard navigation">
              {navigation.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className={`dashboard-nav-link ${pathname === href ? "active" : ""}`}
                  aria-current={pathname === href ? "page" : undefined}
                >
                  <Icon size={17} /> {label}
                </Link>
              ))}
            </nav>
            <div className="dashboard-sidebar-footer">
              <span className="dashboard-avatar"><UserRound size={19} /></span>
              <span><strong>{profile?.name || user.name}</strong><small>{profile?.email || user.email || "Hyper Local member"}</small></span>
            </div>
          </aside>
          <div className="dashboard-content">
            {error && <div className="notice notice-error" role="alert">{error} <button type="button" className="dashboard-retry" onClick={() => refresh().catch(() => {})}>Try again</button></div>}
            {children}
          </div>
        </div>
      </section>
    </DashboardContext.Provider>
  );
}
