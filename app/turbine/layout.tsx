import type { Metadata } from "next";

export const metadata: Metadata = { title: "Single Turbine — WindCatcher" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
