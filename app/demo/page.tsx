import type { Metadata } from "next";
import Dashboard from "@/components/Dashboard";
import { buildDemo } from "@/lib/demo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Demo — Job Hunter Agent for Meghashree Tack" };

export default async function DemoPage() {
  return <Dashboard demo={await buildDemo()} />;
}
