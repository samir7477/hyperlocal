import { ItemBrowser } from "../../components/ItemBrowser";

export const metadata = { title: "Lost Items — Hyer Local" };

export default function LostItemsPage() {
  return <ItemBrowser type="lost" />;
}
