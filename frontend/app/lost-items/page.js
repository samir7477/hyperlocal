import { ItemBrowser } from "../../components/ItemBrowser";

export const metadata = { title: "Lost Items — Hyper Local" };

export default function LostItemsPage() {
  return <ItemBrowser type="lost" />;
}
