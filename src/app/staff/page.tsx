import { redirect } from "next/navigation";
export default function Page({
  searchParams,
}: {
  searchParams: { role?: string };
}) {
  redirect(searchParams.role === "Biller" ? "/billing" : "/waiter");
}
