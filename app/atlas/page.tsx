import type { Metadata } from "next";
import { AtlasPage } from "@/components/atlas/AtlasPage";

export const metadata: Metadata = {
  title: "Wind Atlas",
  description: "How the angle, spacing and shape of a wind farm change what its wakes cost.",
};

export default function Page() {
  return <AtlasPage />;
}
