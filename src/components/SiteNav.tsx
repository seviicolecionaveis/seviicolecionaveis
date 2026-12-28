import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Menu } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { PresaleNavButton } from "@/components/PresaleNavButton";

const CARTAS_GROUP = [
  { to: "/cartas", label: "Cartas" },
  { to: "/colecoes", label: "Coleções" },
  { to: "/mais-vendidas", label: "Mais vendidas" },
  { to: "/deck-builder", label: "Deck Builder" },
] as const;

const LINKS = [
  { to: "/encomendas", label: "Encomendas" },
  { to: "/imas", label: "Ímãs" },
  { to: "/acessorios", label: "Acessórios" },
  { to: "/produtos-lacrados", label: "Produtos Lacrados" },
  { to: "/videogames", label: "Videogames" },
  { to: "/sobre", label: "Sobre" },
  { to: "/favoritos", label: "Favoritos" },
] as const;

const FAQ_GROUP = [
  { to: "/faq", label: "Dúvidas (FAQ)" },
  { to: "/tipos-de-carta", label: "Tipos de Carta" },
  { to: "/envios", label: "Envios e Retirada" },
] as const;

export function SiteNav({ className = "", mobileControls = false }: { className?: string; mobileControls?: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [edges, setEdges] = useState({ left: false, right: false });
  const scroller = useRef<HTMLElement>(null);
  const [cartasOpen, setCartasOpen] = useState(false);
  const [faqOpen, setFaqOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const cartasActive = CARTAS_GROUP.some((l) => pathname === l.to);
  const faqActive = FAQ_GROUP.some((l) => pathname === l.to);

  useEffect(() => {
    const el = scroller.current;
    if (!el || !mobileControls || menuOpen) return;
    const update = () => setEdges({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    const active = el.querySelector<HTMLElement>('[aria-current="page"], [data-current="true"]');
    if (active && el.scrollWidth > el.clientWidth) el.scrollLeft = Math.max(0, active.offsetLeft - el.offsetLeft - (el.clientWidth - active.offsetWidth) / 2);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    return () => { observer.disconnect(); el.removeEventListener("scroll", update); };
  }, [pathname, mobileControls, menuOpen]);

  const cartasLinks = CARTAS_GROUP.map((l) => <Link key={l.to} to={l.to} onClick={() => setCartasOpen(false)} className="block rounded-md px-3 py-2 text-sm text-foreground transition hover:bg-secondary" activeProps={{ className: "bg-secondary font-semibold" }}>{l.label}</Link>);

  const faqLinks = FAQ_GROUP.map((l) => <Link key={l.to} to={l.to} onClick={() => setFaqOpen(false)} className="block rounded-md px-3 py-2 text-sm text-foreground transition hover:bg-secondary" activeProps={{ className: "bg-secondary font-semibold" }}>{l.label}</Link>);

  const contents = (<>

      <PresaleNavButton className="mr-1" />
      <Popover open={cartasOpen} onOpenChange={setCartasOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            type="button"
            className={`h-auto [&_svg]:size-3.5 inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition ${
              cartasActive
                ? "!bg-admin-active !text-admin-active-foreground"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
            data-current={cartasActive || undefined}
            aria-haspopup="menu"
            aria-expanded={cartasOpen}
          >
            Cartas
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${cartasOpen ? "rotate-180" : ""}`} />
          </Button>
        </PopoverTrigger>
        {menuOpen ? <div className="mobile-nav-submenu" hidden={!cartasOpen}>{cartasLinks}</div> : <PopoverContent align="start" sideOffset={6} className="w-56 p-1">{cartasLinks}</PopoverContent>}
      </Popover>

      {LINKS.map((l) => (
        <Link
          key={l.to}
          to={l.to}
          className="whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          activeProps={{ className: "!bg-admin-active !text-admin-active-foreground hover:!bg-admin-active hover:!text-admin-active-foreground" }}
        >
          {l.label}
        </Link>
      ))}

      <Popover open={faqOpen} onOpenChange={setFaqOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            type="button"
            className={`h-auto [&_svg]:size-3.5 inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition ${
              faqActive
                ? "!bg-admin-active !text-admin-active-foreground"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
            data-current={faqActive || undefined}
            aria-haspopup="menu"
            aria-expanded={faqOpen}
          >
            Dúvidas (FAQ)
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${faqOpen ? "rotate-180" : ""}`} />
          </Button>
        </PopoverTrigger>
        {menuOpen ? <div className="mobile-nav-submenu" hidden={!faqOpen}>{faqLinks}</div> : <PopoverContent align="start" sideOffset={6} className="w-56 p-1">{faqLinks}</PopoverContent>}
      </Popover>

      <Link
        to="/avisos"
        className="whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
        activeProps={{ className: "!bg-admin-active !text-admin-active-foreground hover:!bg-admin-active hover:!text-admin-active-foreground" }}
      >
        Avisos
      </Link>

      <Link
        to="/comunidade"
        className="whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
        activeProps={{ className: "!bg-admin-active !text-admin-active-foreground hover:!bg-admin-active hover:!text-admin-active-foreground" }}
      >
        Comunidade
      </Link>

      <Link
        to="/sorteios"
        className="whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
        activeProps={{ className: "!bg-admin-active !text-admin-active-foreground hover:!bg-admin-active hover:!text-admin-active-foreground" }}
      >
        Sorteios
      </Link>
    </>);

  if (!mobileControls) return <nav className={`items-center gap-1 ${className}`}>{contents}</nav>;
  const scroll = (direction: number) => scroller.current?.scrollBy({ left: direction * Math.max(140, scroller.current.clientWidth * 0.8), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  return (
    <div className={`mobile-category-menu ${className}`}>
      <Button variant="ghost" size="icon" className="category-arrow" aria-label="Categorias anteriores" disabled={!edges.left} onClick={() => scroll(-1)}><ChevronLeft /></Button>
      <nav ref={scroller} aria-label="Categorias" data-hidden-left={edges.left} data-hidden-right={edges.right} className="category-scroll items-center gap-1">
        {!menuOpen && contents}
      </nav>
      <Button variant="ghost" size="icon" className="category-arrow" aria-label="Próximas categorias" disabled={!edges.right} onClick={() => scroll(1)}><ChevronRight /></Button>
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <Button variant="ghost" size="icon" className="category-menu-trigger" aria-label="Abrir menu completo" onClick={() => setMenuOpen(true)}><Menu /></Button>
        <SheetContent side="left" className="mobile-category-sheet" aria-describedby={undefined}>
          <SheetTitle>Menu</SheetTitle>
          <nav aria-label="Menu completo" className="mobile-category-list" onClick={(event) => { if (event.target instanceof Element && event.target.closest("a")) setMenuOpen(false); }}>{menuOpen && contents}</nav>
        </SheetContent>
      </Sheet>
    </div>
  );
}
