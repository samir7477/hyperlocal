"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownUp, MapPin, Search } from "lucide-react";
import { fetchReports } from "../lib/api";
import { demoReports } from "../lib/demo-data";
import { ItemCard } from "./ItemCard";

export function ItemBrowser({ type }) {
  const [items, setItems] = useState([]);
  const [isDemo, setIsDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");

  useEffect(() => {
    let active = true;
    fetchReports({ type })
      .then((reports) => {
        if (!active) return;
        setItems(reports);
      })
      .catch(() => {
        if (!active) return;
        setItems(demoReports.filter((item) => item.type === type));
        setIsDemo(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [type]);

  const categories = useMemo(() => [...new Set(items.map((item) => item.category).filter(Boolean))].sort(), [items]);
  const locations = useMemo(() => [...new Set(items.map((item) => item.location).filter(Boolean))].sort(), [items]);
  const visibleItems = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return [...items]
      .filter((item) => !category || item.category === category)
      .filter((item) => !location || item.location === location)
      .filter((item) => !normalizedSearch || `${item.name} ${item.description}`.toLowerCase().includes(normalizedSearch))
      .sort((a, b) => new Date(b.createdAt || b.date) - new Date(a.createdAt || a.date));
  }, [items, search, category, location]);

  const isLost = type === "lost";
  return (
    <section className="listing-page page-container">
      <div className="listing-heading">
        <div>
          <span className="eyebrow"><MapPin size={14} /> Neighbors helping neighbors</span>
          <h1>{isLost ? "Lost items" : "Found items"} <span className="heading-period">.</span></h1>
          <p>{isLost ? "Let's help your missing belongings find their way home." : "A small act of kindness can mean the world to someone."}</p>
        </div>
        <Link className="button button-primary" href={`/report/${type}`}>
          Report {isLost ? "a lost item" : "a found item"} <span aria-hidden="true">→</span>
        </Link>
      </div>
      {isDemo && <div className="notice notice-info">You’re viewing example reports. Connect the API to see live community posts.</div>}
      <div className="filter-bar">
        <label className="search-field">
          <Search size={18} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search items..." aria-label="Search items by name" />
        </label>
        <label className="filter-select">
          <span>Category</span>
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {categories.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="filter-select location-filter">
          <span>Location</span>
          <select value={location} onChange={(event) => setLocation(event.target.value)}>
            <option value="">All locations</option>
            {locations.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <span className="sort-label"><ArrowDownUp size={15} /> Newest first</span>
      </div>
      {loading ? (
        <div className="empty-state"><span className="loading-dot" /> Loading community reports...</div>
      ) : visibleItems.length ? (
        <>
          <p className="results-count">{visibleItems.length} {visibleItems.length === 1 ? "report" : "reports"}</p>
          <div className="item-grid">{visibleItems.map((item) => <ItemCard item={item} key={item.id} />)}</div>
        </>
      ) : (
        <div className="empty-state">
          <span className="empty-icon"><Search size={25} /></span>
          <h2>No matches just yet</h2>
          <p>Try changing your search or filters, or be the first to share a report.</p>
          <Link className="button button-primary" href={`/report/${type}`}>Create a report</Link>
        </div>
      )}
    </section>
  );
}
