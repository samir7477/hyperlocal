import { ItemBrowser } from "../../components/ItemBrowser";

export const metadata = { title: "Found Items — Hyper Local" };

export default function FoundItemsPage() {
  return <ItemBrowser type="found" />;
}
