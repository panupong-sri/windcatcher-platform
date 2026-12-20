import type { Metadata } from "next";
import { AtlasPage } from "@/components/atlas/AtlasPage";

export const metadata: Metadata = {
  title: "WindCatcher — wind atlas, turbine and wind farm simulator, and wiki",
  description:
    "Explore where wind power is cheap, estimate a turbine's yearly energy, design a wind farm with wake losses in 2D and 3D, and learn the physics behind each number.",
};

export default function Page() {
  return <AtlasPage />;
}
