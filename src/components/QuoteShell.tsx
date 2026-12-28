import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { SiteNav } from "./SiteNav";
import { SiteFooter } from "./SiteFooter";
import logoUrl from "@/assets/logo.webp";
export function QuoteShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen text-foreground">
      <header className="border-b border-border bg-background/95">
        <div className="mx-auto max-w-7xl px-4 py-4">
          <Link to="/">
            <img
              src={logoUrl}
              alt="Sevii Colecionáveis"
              width={224}
              height={56}
              className="h-12 w-auto"
            />
          </Link>
          <SiteNav className="mt-4 hidden md:flex flex-wrap" />
          <SiteNav mobileControls className="md:hidden mt-3" />
        </div>
      </header>
      {children}
      <SiteFooter />
    </div>
  );
}
