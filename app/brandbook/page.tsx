import type { Metadata } from "next";
import { BrandbookContent } from "./brandbook-content";

export const metadata: Metadata = {
  title: "Guia de Marca — Prumo",
  description: "Como o Prumo pensa, fala e aparece para acompanhar cada etapa do TCC.",
};

export default function BrandbookPage() {
  return <BrandbookContent />;
}