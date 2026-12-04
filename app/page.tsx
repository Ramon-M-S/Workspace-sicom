import type { Metadata } from "next";
import { LandingContent } from "@/components/landing/landing-content";

export const metadata: Metadata = {
  title: "Prumo — Um caminho mais leve para o seu TCC",
  description:
    "Transforme a montanha do TCC em passos possíveis. Organize suas etapas, prazos e anotações com clareza.",
};

export default function Home() {
  return <LandingContent />;
}
