"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, LayoutDashboard, LogOut, Settings, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getImageUrl } from "../lib/api";

const profileLinks = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/profile", label: "Profile", icon: UserRound },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

export function ProfileMenu({ user, onSignOut }) {
  const pathname = usePathname();
  const containerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const image = user.profileImage || user.profilePicture || user.avatarUrl || user.avatar;

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    function closeOnOutsideClick(event) {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  useEffect(() => setImageFailed(false), [image]);

  function signOut() {
    setOpen(false);
    onSignOut();
  }

  return (
    <div className="profile-menu" ref={containerRef}>
      <button
        type="button"
        className="profile-menu-trigger"
        aria-label="Open profile menu"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="profile-menu-avatar">
          {image && !imageFailed
            ? <img src={getImageUrl(image)} alt="" onError={() => setImageFailed(true)} />
            : <UserRound size={20} aria-hidden="true" />}
        </span>
        <ChevronDown className={open ? "profile-menu-chevron is-open" : "profile-menu-chevron"} size={15} aria-hidden="true" />
      </button>
      <div className={`profile-menu-dropdown ${open ? "is-open" : ""}`} role="menu" aria-label="Profile menu" aria-hidden={!open}>
        {profileLinks.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            className="profile-menu-item"
            href={href}
            role="menuitem"
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
          >
            <Icon size={17} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        ))}
        <div className="profile-menu-divider" />
        <button className="profile-menu-item is-signout" type="button" role="menuitem" tabIndex={open ? 0 : -1} onClick={signOut}>
          <LogOut size={17} aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
}
