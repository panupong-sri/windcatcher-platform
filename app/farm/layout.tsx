import type { Metadata } from "next";

export const metadata: Metadata = { title: "Wind Farm Design — WindCatcher" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
