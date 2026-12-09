import { notFound } from "next/navigation";
import { ReportForm } from "../../../components/ReportForm";

export default async function ReportPage({ params }) {
  const { type } = await params;
  if (!["lost", "found"].includes(type)) notFound();
  return <ReportForm type={type} />;
}
