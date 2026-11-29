import type { Metadata } from "next";
import { Barlow_Condensed } from "next/font/google";
import YexxConcept from "@/components/concept/YexxConcept";

const display = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["800", "900"],
  variable: "--font-yx-display",
  display: "block",
});

export const metadata: Metadata = {
  title: "YEXX — The Can Concept",
  description:
    "YEXX energy drink in eight can editions, in real-time 3D. Natural caffeine, B-vitamins, zero sugar.",
};

export default function ConceptPage() {
  return <YexxConcept displayFamily={display.style.fontFamily} displayClass={display.variable} />;
}
