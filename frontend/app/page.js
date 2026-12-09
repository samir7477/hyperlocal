"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, HeartHandshake, PackageCheck, PackageSearch, ShieldCheck, Sparkles } from "lucide-react";
import { ItemCard } from "../components/ItemCard";
import { fetchReports } from "../lib/api";
import { demoReports } from "../lib/demo-data";

export default function HomePage() {
  const [items, setItems] = useState([]);
  const [isDemo, setIsDemo] = useState(false);

  useEffect(() => {
    let active = true;
    fetchReports()
      .then((reports) => { if (active) setItems(reports.slice(0, 3)); })
      .catch(() => {
        if (!active) return;
        setItems(demoReports.slice(0, 3));
        setIsDemo(true);
      });
    return () => { active = false; };
  }, []);

  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <div className="hero-copy">
            <span className="eyebrow"><Sparkles size={14} /> A little help goes a long way</span>
            <h1>Lost Something?<br />Found Something<span className="heading-period">?</span></h1>
            <p>Help your community reconnect lost belongings with their owners.</p>
            <div className="hero-actions">
              <Link className="button button-primary button-large" href="/lost-items">Browse lost items <ArrowRight size={17} /></Link>
              <Link className="hero-text-link" href="/found-items">See what’s been found</Link>
            </div>
            <div className="hero-trust"><span className="trust-avatars"><i>J</i><i>M</i><i>A</i></span><span>Neighbors making good things happen</span></div>
          </div>
          <div className="hero-art-wrap">
            <img className="hero-art" src="/lost-found-hero.svg" alt="Illustration of a neighbor helping reunite a lost item with its owner" />
            <div className="hero-note"><span className="hero-note-icon"><HeartHandshake size={18} /></span><span><strong>Found together</strong><small>One community. Many kind hearts.</small></span></div>
          </div>
        </div>
        <div className="hero-bottom-line" />
      </section>

      <section className="report-section page-container" aria-labelledby="report-heading">
        <div className="section-heading centered-heading">
          <span className="eyebrow">Make a difference today</span>
          <h2 id="report-heading">How can we help?</h2>
          <p>Whether something went missing or you found a treasure, you’re in the right place.</p>
        </div>
        <div className="report-cards">
          <article className="report-card lost-report">
            <div className="report-icon"><PackageSearch size={26} /></div>
            <div className="report-card-copy"><span className="card-kicker">Looking for something?</span><h3>I Lost Something</h3><p>Tell your neighbors what’s missing. A familiar face might have seen it.</p></div>
            <Link className="button button-primary report-card-button" href="/report/lost">Report Lost <ArrowRight size={16} /></Link>
            <div className="report-decoration decoration-lost" aria-hidden="true">?</div>
          </article>
          <article className="report-card found-report">
            <div className="report-icon found-icon"><PackageCheck size={26} /></div>
            <div className="report-card-copy"><span className="card-kicker">Found something on your way?</span><h3>I Found Something</h3><p>Post a quick description so it can find its way back to its person.</p></div>
            <Link className="button button-dark report-card-button" href="/report/found">Report Found <ArrowRight size={16} /></Link>
            <div className="report-decoration decoration-found" aria-hidden="true"><HeartHandshake size={50} /></div>
          </article>
        </div>
      </section>

      <section className="recent-section">
        <div className="page-container">
          <div className="section-heading recent-heading">
            <div><span className="eyebrow">The neighborhood board</span><h2>Recently reported</h2><p>Every post is a chance to bring something home.</p></div>
            <div className="recent-links"><Link href="/lost-items">All lost items <ArrowRight size={15} /></Link><Link href="/found-items">All found items <ArrowRight size={15} /></Link></div>
          </div>
          {isDemo && <div className="notice notice-info">These are sample reports. Live community posts will appear when the API is connected.</div>}
          <div className="item-grid recent-grid">
            {items.length ? items.map((item) => <ItemCard item={item} key={item.id} />) : (
              <div className="empty-inline"><PackageSearch size={22} /> No reports yet. Be the first to help a neighbor.</div>
            )}
          </div>
        </div>
      </section>

      <section className="kindness-strip page-container">
        <div className="kindness-icon"><ShieldCheck size={23} /></div>
        <div><h2>A community built on trust</h2><p>Your contact information stays private. Connect through a thoughtful claim, then arrange a safe handoff.</p></div>
        <span className="kindness-stamp">NEIGHBORS<br />FIRST</span>
      </section>
    </>
  );
}
