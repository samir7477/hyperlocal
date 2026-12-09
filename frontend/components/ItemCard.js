import Link from "next/link";
import { CalendarDays, MapPin, Search } from "lucide-react";
import { getImageUrl } from "../lib/api";

export function ItemCard({ item }) {
  const image = item.imageUrls?.[0];
  const date = item.date ? new Date(`${item.date}`) : new Date(item.createdAt);
  return (
    <article className="item-card">
      <Link className="item-image-link" href={`/items/${item.id}`} aria-label={`View ${item.name}`}>
        <div className={`item-image ${item.type === "found" ? "found-image" : "lost-image"}`}>
          {image ? (
            <img src={getImageUrl(image)} alt={item.name} />
          ) : (
            <span className="item-image-placeholder"><Search size={34} /></span>
          )}
          <span className={`status-pill status-${item.status || "open"}`}>
            {item.status === "returned" ? "Reunited" : item.status === "claimed" ? "Claim in progress" : item.type === "lost" ? "Lost" : "Found"}
          </span>
        </div>
      </Link>
      <div className="item-card-body">
        <div className="item-card-title-row">
          <h3><Link href={`/items/${item.id}`}>{item.name}</Link></h3>
          <span className="category-chip">{item.category}</span>
        </div>
        <p className="item-description">{item.description}</p>
        <div className="item-meta">
          <span><MapPin size={14} />{item.location}</span>
          <span><CalendarDays size={14} />{Number.isNaN(date.getTime()) ? "Recently" : date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
        </div>
        <Link className="card-details-link" href={`/items/${item.id}`}>View details <span aria-hidden="true">→</span></Link>
      </div>
    </article>
  );
}
