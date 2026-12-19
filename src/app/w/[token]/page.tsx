import type { Metadata } from "next";
import { WrappedShareView } from "@/components/WrappedShareView";

export const metadata: Metadata = {
  title: "Night Wrapped · AfterParty",
  robots: { index: false, follow: false },
};

export default async function WrappedSharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <WrappedShareView token={token} />;
}
