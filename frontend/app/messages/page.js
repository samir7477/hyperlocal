import { Suspense } from "react";
import { MessagesClient } from "../../components/MessagesClient";

export const metadata = { title: "Messages — Hyper Local" };

export default function MessagesPage() {
  return (
    <Suspense fallback={<div className="page-container messages-loading">Loading messages...</div>}>
      <MessagesClient />
    </Suspense>
  );
}
