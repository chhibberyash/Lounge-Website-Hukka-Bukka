import { redirect } from "next/navigation";
export default function Page({
  searchParams,
}: {
  searchParams: { category?: string };
}) {
  redirect(
    "/" +
      (searchParams.category
        ? "?category=" + encodeURIComponent(searchParams.category)
        : "") +
      "#dining",
  );
}
