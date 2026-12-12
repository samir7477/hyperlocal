"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, Menu, PackageCheck, Search, UserRound, X } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../context/AuthContext";

const navigation = [
  { href: "/", label: "Home" },
  { href: "/lost-items", label: "Lost Items" },
  { href: "/found-items", label: "Found Items" },
];

export function AppShell({ children }) {
  const pathname = usePathname();
  const { user, ready, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <header className="site-header">
        <div className="nav-wrap">
          <Link className="brand" href="/" aria-label="Hyper Local home" onClick={() => setMenuOpen(false)}>
            <span className="brand-mark"><PackageCheck size={22} strokeWidth={2.2} /></span>
            <span>Hyper<span className="brand-local"> Local</span></span>
          </Link>
          <button
            type="button"
            className="mobile-menu-button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
          <nav className={`main-nav ${menuOpen ? "is-open" : ""}`} aria-label="Main navigation">
            {navigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link ${pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href)) ? "active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </Link>
            ))}
            {ready && user && (
              <Link
                href="/messages"
                className={`nav-link ${pathname.startsWith("/messages") ? "active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                Messages
              </Link>
            )}
            {ready && user && (
              <Link
                href="/dashboard"
                className={`nav-link ${pathname.startsWith("/dashboard") ? "active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                Dashboard
              </Link>
            )}
          </nav>
          <div className="nav-actions">
            {ready && user ? (
              <>
                <span className="nav-user"><UserRound size={16} /> {user.name.split(" ")[0]}</span>
                <button className="button button-outline button-small" type="button" onClick={logout}>Sign out</button>
              </>
            ) : (
              <>
                <Link className="nav-login" href="/login">Log in</Link>
                <Link className="button button-primary button-small" href="/register">Sign up</Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="site-main">{children}</main>
      <footer className="site-footer">
        <div className="footer-inner">
          <Link className="brand footer-brand" href="/">
            <span className="brand-mark"><PackageCheck size={19} /></span>
            <span>Hyper<span className="brand-local"> Local</span></span>
          </Link>
          <p>Good neighbors help things find their way home.</p>
          <span className="footer-love">Made for neighbors <Heart size={14} fill="currentColor" /></span>
        </div>
      </footer>
    </>
  );
}
