import type { ReactNode } from "react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { LegacyNavigationBoundary } from "@/components/navigation/LegacyNavigationBoundary";

export function SiteChrome({ children }: { children: ReactNode }) {
  return <><LegacyNavigationBoundary /><Header />{children}<Footer /></>;
}
