import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, Check, ImagePlus, Loader2, LockKeyhole, ScanLine, Search, Sparkles, Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useScannerCamera } from "@/hooks/useScannerCamera";
import { invalidateCardsCache } from "@/hooks/useCardsCatalog";
import { scanCard, resolveScannerCard, searchScannerCard, confirmScannerBatch } from "@/lib/card-scanner.functions";
import { CONDITION_LABEL } from "@/data/cards";
import { scannerPrice, scannerBatchSchema, SCANNER_CONDITIONS, SCANNER_FINISHES, SCANNER_MODES, SCANNER_MODE_LABEL, scannerNeedsAi, type ScannerMode, type ScannerRow, type ScannerCandidate, type ScannerDefaults } from "@/lib/card-scanner";
import { cropScannerAreas, readScannerNumber, type ScannerAreas } from "@/lib/scanner-ocr";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/admin/scanner")({
  head: () => ({ meta: [
    { title: "Scanner de cartas — Sevii Colecionáveis" },
    { name: "description", content: "Catalogação de cartas em lote com câmera e revisão de estoque." },
    { property: "og:title", content: "Scanner de cartas — Sevii Colecionáveis" },
    { property: "og:description", content: "Catalogação de cartas em lote com câmera e revisão de estoque." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex,nofollow" },
  ] }), component: ScannerPage,
});
type Entry = ScannerRow & { key: string; candidates: ScannerCandidate[]; priceText: string; priceTouched: boolean; reviewed: boolean; confidence: number; notes: string; source: "local" | "ai"; photo: string | null };
type ScanResult = Awaited<ReturnType<typeof scanCard>>;
const field = "rounded-md border bg-background px-2 py-2 text-sm w-full";
function ScannerPage() {
  const { isAdmin, loading } = useAuth();
  const client = useQueryClient();
  const scan = useServerFn(scanCard), resolve = useServerFn(resolveScannerCard), search = useServerFn(searchScannerCard), confirm = useServerFn(confirmScannerBatch);
  const [defaults, setDefaults] = useState<ScannerDefaults>({ language: "Português", finish: "Normal", condition: "NM", price: null });
  const [price, setPrice] = useState(""); const [locked, setLocked] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]); const [visible, setVisible] = useState(25);
  const [message, setMessage] = useState(""); const [failed, setFailed] = useState(false);
  const [review, setReview] = useState(false); const [uncertain, setUncertain] = useState(false);
  const pendingBatch = useRef<ReturnType<typeof scannerBatchSchema.parse> | null>(null);
  const working = useRef(false); const quantityRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<ScannerMode>("auto"); const [reading, setReading] = useState(false);
  const [usage, setUsage] = useState({ local: 0, ai: 0 });
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const choose = (entry: Entry, c: ScannerCandidate): Entry => ({ ...entry, sourceId: c.id, name: c.name, number: c.card_number, collection: c.collection, image: c.image,
    category: c.category === "Treinador" ? "Treinador" : c.category === "Energia" ? "Energia" : "Pokémon", reviewed: true,
    priceText: entry.defaults.price === null && !entry.priceTouched ? (c.base_price_cents === null ? "" : (c.base_price_cents / 100).toFixed(2)) : entry.priceText,
  });
  const build = (result: ScanResult, snapshot: ScannerDefaults, source: Entry["source"], photo: string | null, base?: Entry): Entry => {
    const ext = result.external, ask = "Use “Ler com IA” ou preencha os dados.";
    let entry: Entry = { key: base?.key ?? crypto.randomUUID(), sourceId: null, name: ext?.name ?? result.reading.name,
      number: ext?.number ?? result.reading.number, collection: ext?.collection ?? result.reading.collection,
      image: ext?.image ?? "", category: ext?.category ?? "Pokémon", quantity: base?.quantity ?? 1, defaults: { ...snapshot },
      candidates: result.candidates, priceText: base?.priceText ?? (snapshot.price === null ? "" : (snapshot.price / 100).toFixed(2)), priceTouched: base?.priceTouched ?? false,
      reviewed: false, confidence: result.reading.confidence, source, photo,
      notes: ext ? "Dados da TCGdex: confira o nome, coleção e categoria antes de confirmar."
        : source === "local" && !result.reading.number ? `A leitura local não encontrou o número da carta. ${ask}`
        : source === "local" && !result.selectedId ? (result.candidates.length ? "Leitura local sem correspondência única. Escolha o cadastro ou use “Ler com IA”." : `Número lido localmente, sem cadastro correspondente. ${ask}`)
        : result.candidates.length ? "" : "Novo cadastro: confira os dados; a TCGdex não encontrou correspondência.",
    };
    const selected = result.candidates.find((c) => c.id === result.selectedId);
    if (selected) entry = choose(entry, selected);
    return entry;
  };
  // Photos are kept only on the latest local readings, for “Ler com IA”.
  const add = (entry: Entry) => setEntries((prev) => [entry, ...prev.map((e, i) => i >= 29 && e.photo ? { ...e, photo: null } : e)]);
  const scanMutation = useMutation({ mutationFn: scan });
  const resolveMutation = useMutation({ mutationFn: resolve });
  const searchMutation = useMutation({ mutationFn: search });
  const saveMutation = useMutation({ mutationFn: confirm, retry: false });
  const busy = reading || scanMutation.isPending || saveMutation.isPending || uncertain || searchMutation.isPending;
  const camera = useScannerCamera((image, areas) => { void analyze(image, areas); }, busy || !locked || entries.length >= 500 || review);
  useEffect(() => { if (entries.length) { quantityRef.current?.focus(); quantityRef.current?.select(); } }, [entries[0]?.key]);
  useEffect(() => {
    if (!entries.length) return;
    const prevent = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", prevent); return () => window.removeEventListener("beforeunload", prevent);
  }, [entries.length]);
  async function readAi(image: string, snapshot: ScannerDefaults) {
    const result = await scanMutation.mutateAsync({ data: { image, defaults: snapshot } });
    setUsage((u) => ({ ...u, ai: u.ai + 1 }));
    // No card in the marked area: add nothing and keep reading at the next change.
    if (result.reading.name.trim() || result.reading.number.trim()) return result;
    setFailed(true); setMessage("Nenhuma carta legível na área marcada. Ajuste a posição ou a luz e troque a carta para ler de novo.");
    return null;
  }
  async function analyze(image: string, areas: ScannerAreas | null) {
    if (working.current || busy || !locked || entries.length >= 500) return;
    working.current = true; setMessage(""); setReading(true);
    const snapshot = { ...defaults };
    try {
      let local: ScanResult | null = null;
      if (mode !== "ai") {
        try {
          const ocr = areas ? await readScannerNumber(areas) : null;
          if (ocr) local = await resolveMutation.mutateAsync({ data: { ...ocr, external: mode === "local", defaults: snapshot } });
        } catch (e) {
          // In Auto, a local reading failure is not a stop: the AI reading takes over.
          if (mode === "local") throw new Error(e instanceof Error && /administradores|consultar/.test(e.message) ? e.message : "Não foi possível carregar a leitura local. Confira a conexão ou use outro modo de leitura.");
        }
      }
      if (scannerNeedsAi(mode, local ? { number: local.reading.number, selectedId: local.selectedId } : null)) {
        const result = await readAi(image, snapshot);
        if (result) add(build(result, snapshot, "ai", null));
      } else {
        setUsage((u) => ({ ...u, local: u.local + 1 }));
        add(build(local ?? { reading: { name: "", number: "", collection: "", confidence: 0 }, candidates: [], selectedId: null, external: null }, snapshot, "local", image));
      }
    }
    catch (e) { camera.setAuto(false); setFailed(true); setMessage(`${e instanceof Error ? e.message : "Não foi possível ler a carta."} A captura automática foi pausada.`); }
    finally { working.current = false; setReading(false); }
  }
  async function readWithAi(entry: Entry) {
    if (!entry.photo || working.current || busy) return;
    working.current = true; setMessage("");
    try {
      const result = await readAi(entry.photo, entry.defaults);
      if (result) setEntries((prev) => prev.map((e) => e.key === entry.key ? build(result, entry.defaults, "ai", null, entry) : e));
    }
    catch (e) { setFailed(true); setMessage(e instanceof Error ? e.message : "Não foi possível ler a carta."); }
    finally { working.current = false; }
  }
  async function upload(file: File) {
    if (!locked || busy) return;
    try {
      const bitmap = await createImageBitmap(file), canvas = document.createElement("canvas");
      const scale = Math.min(1, 1100 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")?.drawImage(bitmap,0,0,canvas.width,canvas.height);
      // A sent photo is read as the whole card: the number is searched in its bottom corners.
      const areas = cropScannerAreas(bitmap, 0, 0, bitmap.width, bitmap.height); bitmap.close();
      await analyze(canvas.toDataURL("image/jpeg", .85), areas);
    } catch { setFailed(true); setMessage("Não foi possível abrir a foto. Use JPG ou PNG."); }
    finally { if (fileRef.current) fileRef.current.value = ""; }
  }
  const update = (key: string, patch: Partial<Entry>) => setEntries((prev) => prev.map((e) => e.key === key ? { ...e, ...patch } : e));
  const ready = entries.length > 0 && entries.every((e) => e.reviewed && e.name.trim() && e.number.trim() && e.collection.trim());
  const buildBatch = () => scannerBatchSchema.parse({ batchId: crypto.randomUUID(), rows: entries.map((e) => ({
    sourceId: e.sourceId, name: e.name, number: e.number, collection: e.collection, category: e.category,
    image: e.image, quantity: e.quantity, defaults: { ...e.defaults, price: e.priceTouched || e.defaults.price !== null ? scannerPrice(e.priceText) : null },
  })) });
  async function save() {
    camera.setAuto(false); setReview(false); setMessage("");
    try {
      if (!pendingBatch.current) pendingBatch.current = buildBatch();
      const result = await saveMutation.mutateAsync({ data: pendingBatch.current });
      setEntries([]); pendingBatch.current = null; setUncertain(false); setFailed(false);
      setMessage(`${result.units} unidade(s) adicionada(s) ao estoque. Lote confirmado.`);
      invalidateCardsCache(); await client.invalidateQueries({ queryKey: ["inventory"] });
    } catch (e) {
      setUncertain(!!pendingBatch.current); setFailed(true);
      setMessage(`${e instanceof Error ? e.message : "Falha ao confirmar."}${pendingBatch.current ? " Confira a conexão e use Repetir confirmação. O mesmo lote não será somado duas vezes." : ""}`);
    }
  }
  async function research(entry: Entry) {
    try {
      const result = await searchMutation.mutateAsync({ data: { name: entry.name, number: entry.number, collection: entry.collection, defaults: entry.defaults } });
      const candidate = result.candidates.find((c) => c.id === result.selectedId);
      update(entry.key, candidate ? choose({ ...entry, candidates: result.candidates },candidate) : { candidates: result.candidates,
        sourceId: null, reviewed: false, ...(result.external ?? {}), notes: result.external ? "Dados preenchidos pela TCGdex. Revise antes de confirmar." : "Selecione o cadastro correto ou revise para criar uma carta nova." });
    } catch (e) { setFailed(true); setMessage(e instanceof Error ? e.message : "Falha na busca."); }
  }
  if (loading || !isAdmin) return null;
  return <div className="space-y-5">
    <header className="flex items-center gap-3"><div className="rounded-xl bg-primary/10 p-3 text-primary"><ScanLine className="h-6 w-6" /></div><div><h1 className="text-2xl font-bold">Scanner de cartas</h1><p className="text-sm text-muted-foreground">Linha de produção · confira o lote antes de atualizar o estoque.</p></div></header>
    <section className="rounded-xl border bg-card p-4 space-y-3" aria-label="Trava de lote">
      <div className="flex items-center justify-between gap-2"><h2 className="flex gap-2 items-center font-semibold"><LockKeyhole className="h-4 w-4" />Trava de lote</h2><span className="text-xs text-muted-foreground">{locked ? "Valores fixados para as próximas leituras" : "Defina os atributos da sua pilha"}</span></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <label className="text-xs space-y-1">Idioma<select aria-label="Idioma do lote" className={field} disabled={locked || busy} value={defaults.language} onChange={(e) => setDefaults({ ...defaults, language: e.target.value as ScannerDefaults["language"] })}>{["Português","Inglês","Japonês"].map((v) => <option key={v}>{v}</option>)}</select></label>
        <label className="text-xs space-y-1">Acabamento<select aria-label="Acabamento do lote" className={field} disabled={locked || busy} value={defaults.finish} onChange={(e) => setDefaults({ ...defaults, finish: e.target.value as ScannerDefaults["finish"] })}>{SCANNER_FINISHES.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
        <label className="text-xs space-y-1">Condição<select aria-label="Condição do lote" className={field} disabled={locked || busy} value={defaults.condition} onChange={(e) => setDefaults({ ...defaults, condition: e.target.value as ScannerDefaults["condition"] })}>{SCANNER_CONDITIONS.map((v) => <option key={v} value={v}>{CONDITION_LABEL[v]}</option>)}</select></label>
        <label className="text-xs space-y-1">Preço padrão (R$)<Input aria-label="Preço padrão (R$)" inputMode="decimal" placeholder="Manter preço atual" disabled={locked || busy} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <Button className="self-end" disabled={busy} onClick={() => { if (locked) { camera.setAuto(false); setLocked(false); return; } try { setDefaults({ ...defaults, price: scannerPrice(price) }); setLocked(true); setMessage(""); } catch (e) { setFailed(true); setMessage(e instanceof Error ? e.message : "Preço inválido."); } }}>{locked ? "Alterar trava" : "Fixar lote"}</Button>
      </div><p className="text-xs text-muted-foreground">Alterar a trava não muda as cartas já lidas. Sem preço padrão, preservamos o preço cadastrado.</p>
    </section>
    {message && <p role={failed ? "alert" : "status"} className={`rounded-lg border p-3 text-sm ${failed ? "text-destructive border-destructive/30" : "text-primary border-primary/30"}`}>{message}</p>}
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(350px,1fr)] items-start">
      <section className="rounded-xl border bg-card p-4 space-y-4 xl:sticky xl:top-4" aria-label="Câmera do scanner">
        <div className="relative overflow-hidden rounded-lg bg-muted" style={{ aspectRatio: camera.geometry.aspect }}><video ref={camera.videoRef} muted playsInline tabIndex={0} className="h-full w-full object-contain" aria-label="Prévia da câmera" />
          {!camera.active && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-muted-foreground"><Camera className="h-10 w-10" /><span className="text-sm">Webcam ou câmera do celular</span></div>}
          {camera.active && <div className="pointer-events-none absolute border-2 border-primary rounded-lg" style={{ left: `${(100-camera.geometry.width)/2}%`, top: `${(100-camera.geometry.height)/2}%`, width: `${camera.geometry.width}%`, height: `${camera.geometry.height}%` }} />}
          {camera.active && !locked && <div className="absolute inset-x-0 bottom-0 bg-background/90 p-3 text-center text-sm font-medium">Clique em “Fixar lote” para começar a ler as cartas.</div>}
          {(reading || scanMutation.isPending) && <div className="absolute inset-0 bg-background/80 flex items-center justify-center gap-2"><Loader2 className="h-5 w-5 animate-spin" />{scanMutation.isPending ? "Lendo carta com IA…" : "Lendo número da carta…"}</div>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={async () => { if (camera.active) camera.stop(); else { await camera.start(); try { setDevices((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput")); } catch {} } }}>{camera.active ? "Desligar câmera" : "Ligar câmera"}</Button>
          <Button disabled={!camera.active || !locked || busy || entries.length >= 500} onClick={camera.capture}><Camera className="h-4 w-4" />Capturar · Espaço</Button>
          <Button variant="outline" disabled={!locked || busy || entries.length >= 500} onClick={() => fileRef.current?.click()}><ImagePlus className="h-4 w-4" />Enviar foto</Button>
          <input aria-label="Foto da carta" ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); }} />
        </div>
        {devices.length > 1 && <label className="text-sm">Câmera<select className={field} aria-label="Selecionar câmera" disabled={busy} onChange={(e) => { void camera.start(e.target.value); }}>{devices.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || "Câmera"}</option>)}</select></label>}
        <label className="block text-sm space-y-1">Modo de leitura<select aria-label="Modo de leitura" className={field} disabled={busy} value={mode} onChange={(e) => setMode(e.target.value as ScannerMode)}>{SCANNER_MODES.map((v) => <option key={v} value={v}>{SCANNER_MODE_LABEL[v]}</option>)}</select></label>
        <p className="text-xs text-muted-foreground">{mode === "auto" ? "Lê o número no próprio aparelho, sem créditos. A IA só entra quando o número não é lido ou não há um único cadastro correspondente." : mode === "local" ? "Nunca usa IA sozinho. Cartas não resolvidas ficam na revisão, com o botão “Ler com IA”." : "Toda captura é enviada para a IA e usa créditos."}</p>
        <p role="status" aria-label="Uso nesta sessão" className="text-xs font-medium">Nesta sessão: {usage.local} leitura(s) local(is) sem crédito · {usage.ai} leitura(s) com IA</p>
        <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={camera.auto} onChange={(e) => camera.setAuto(e.target.checked)} />Captura automática (carta parada por 0,6 segundo)</label>
        <p role="status" className="text-sm text-muted-foreground">{!camera.active ? "Ligue a câmera para começar." : !locked ? "Fixe o lote para liberar a leitura." : !camera.auto ? "Captura automática desligada: use o botão Capturar ou a tecla Espaço." : camera.status}</p>
        {camera.error && <p role="alert" className="text-sm text-destructive">{camera.error}</p>}
        <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground space-y-2"><p>Fixe o lote, ligue a câmera e coloque uma carta inteira dentro da marcação. Com a captura automática marcada, a leitura acontece sozinha quando a carta fica parada.</p><p>O beep confirma a captura. Espere a leitura terminar e troque a carta. Espaço também funciona com pedal USB, inclusive no campo de quantidade.</p><p>A leitura local do número não usa créditos. Só as leituras com IA usam, mesmo quando a carta não é reconhecida: nos testes, entre 0,01 e 0,03 crédito por leitura; o custo varia. Se houver falha, a captura automática pausa. Só as fotos lidas com IA são enviadas para reconhecimento, e nenhuma vira imagem pública do catálogo.</p></div>
      </section>
      <section className="space-y-3 min-w-0" aria-label="Histórico do lote">
        <div className="flex flex-wrap justify-between items-center gap-2"><h2 className="font-semibold">Histórico do lote <span className="text-muted-foreground">({entries.length}/500)</span></h2><span className="text-xs text-muted-foreground">{entries.reduce((n,e) => n+e.quantity,0)} unidade(s)</span></div>
        <p className="text-xs text-muted-foreground">Nada foi salvo ainda. Confirme até 500 leituras por lote e continue. Não saia desta página antes de confirmar.</p>
        {!entries.length && <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground"><ScanLine className="mx-auto h-7 w-7 mb-3" /><p>Nenhuma carta lida ainda.</p><p className="text-xs mt-2">Fixe o lote e capture a primeira carta.</p></div>}
        {entries.slice(0,visible).map((entry,index) => <article key={entry.key} aria-label={`Leitura ${entry.name || "sem nome"}`} className="rounded-xl border bg-card p-3 space-y-3">
          <div className="flex gap-3"><div className="w-14 h-20 shrink-0 rounded bg-muted overflow-hidden">{entry.image ? <img src={entry.image} alt={entry.name} className="h-full w-full object-contain" loading="lazy" onError={(e) => { e.currentTarget.style.visibility="hidden"; }} /> : <ScanLine className="w-6 h-6 m-4 text-muted-foreground" />}</div><div className="min-w-0 flex-1"><h3 className="font-semibold break-words">{entry.name || "Carta não identificada"} <span className="text-xs text-muted-foreground">#{entry.number}</span></h3><p className="text-xs text-muted-foreground break-words">{entry.collection}</p><span className={`inline-flex text-xs rounded-full px-2 py-1 mt-1 ${entry.sourceId ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{entry.sourceId ? "Catálogo existente" : entry.candidates.length ? "Selecionar correspondência" : "Novo Cadastro"}</span></div><Button variant="ghost" size="icon" disabled={busy} aria-label={`Remover ${entry.name || "carta"} do lote`} onClick={() => setEntries((prev) => prev.filter((e) => e.key !== entry.key))}><Trash2 className="h-4 w-4" /></Button></div>
          <p className="text-xs text-muted-foreground">{entry.defaults.language} · {entry.defaults.finish} · {entry.defaults.condition} · {entry.source === "local" ? "Leitura local (sem crédito)" : `Leitura com IA ${Math.round(entry.confidence * 100)}%`}</p>
          <div className="grid grid-cols-2 gap-3"><label className="text-xs space-y-1">Quantidade<Input ref={index===0 ? quantityRef : undefined} aria-label={`Quantidade de ${entry.name || "carta"}`} type="number" min={1} max={10000} disabled={busy} value={entry.quantity} onChange={(e) => update(entry.key,{ quantity: Math.min(10000,Math.max(1,Number(e.target.value)||1)) })} /></label><label className="text-xs space-y-1">Preço (R$)<Input aria-label={`Preço de ${entry.name || "carta"}`} inputMode="decimal" placeholder="Sem preço" disabled={busy} value={entry.priceText} onChange={(e) => update(entry.key,{ priceText: e.target.value, priceTouched: true })} /></label></div>
          {!entry.reviewed && <div className="space-y-2 border-t pt-3">
            <Input aria-label="Nome da carta" value={entry.name} disabled={busy} onChange={(e) => update(entry.key,{ name:e.target.value,sourceId:null })} placeholder="Nome da carta" />
            <div className="grid grid-cols-2 gap-2"><Input aria-label="Número da carta" disabled={busy} value={entry.number} onChange={(e) => update(entry.key,{ number:e.target.value,sourceId:null })} placeholder="045/165" /><Input aria-label="Coleção da carta" disabled={busy} value={entry.collection} onChange={(e) => update(entry.key,{ collection:e.target.value,sourceId:null })} placeholder="Coleção / sigla" /></div>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => { void research(entry); }}><Search className="h-4 w-4" />Buscar no meu catálogo</Button>
          </div>}
          {entry.candidates.length > 0 && <label className="block text-xs space-y-1">Cadastro correspondente<select aria-label={`Cadastro correspondente de ${entry.name || "carta"}`} className={field} disabled={busy} value={entry.sourceId ?? ""} onChange={(e) => { const candidate = entry.candidates.find((c) => c.id===e.target.value); if (candidate) update(entry.key,choose(entry,candidate)); else update(entry.key,{sourceId:null,reviewed:false}); }}><option value="">Revise / escolha um cadastro</option>{entry.candidates.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.collection} · #{c.card_number} · {c.language} · {c.finish} · {c.condition}{c.liga_subcategory ? ` · ${c.liga_subcategory}` : ""} · Estoque {c.stock}</option>)}</select></label>}
          {!entry.sourceId && <><label className="block text-xs">Categoria<select aria-label="Categoria da carta" className={field} disabled={busy} value={entry.category} onChange={(e) => update(entry.key,{category:e.target.value as Entry["category"],reviewed:false})}>{["Pokémon","Treinador","Energia"].map((v) => <option key={v}>{v}</option>)}</select></label><label className="flex gap-2 items-start text-xs"><input type="checkbox" disabled={busy || !entry.name || !entry.number || !entry.collection} checked={entry.reviewed} onChange={(e) => update(entry.key,{reviewed:e.target.checked})} />Revisei os dados e autorizo este novo cadastro.</label></>}
          {entry.notes && <p className="text-xs text-muted-foreground">{entry.notes}</p>}
          {entry.photo && <Button size="sm" variant="outline" disabled={busy} aria-label={`Ler ${entry.name || "carta"} com IA`} onClick={() => { void readWithAi(entry); }}><Sparkles className="h-4 w-4" />Ler com IA</Button>}
          {entry.sourceId && <p className="text-xs text-muted-foreground">A confirmação soma ao estoque da variante travada; se ela não existir, será criada preservando o cadastro original.</p>}
        </article>)}
        {entries.length>visible && <Button variant="outline" disabled={busy} onClick={() => setVisible((n) => n+25)}>Mostrar mais leituras</Button>}
        <div className="sticky bottom-3 rounded-xl border bg-card p-3 shadow-sm space-y-2"><Button className="w-full" disabled={busy && !uncertain || (!ready && !uncertain) || saveMutation.isPending} onClick={() => { if (uncertain) void save(); else { try { buildBatch(); camera.setAuto(false); setReview(true); } catch (e) { setFailed(true);setMessage(e instanceof Error ? e.message : "Revise os valores do lote."); } } }}>{saveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{uncertain ? "Repetir confirmação do mesmo lote" : "Confirmar e Atualizar Estoque"}</Button>{entries.length>0 && !ready && <p className="text-xs text-muted-foreground">Selecione correspondências ou revise os novos cadastros antes de confirmar.</p>}</div>
      </section>
    </div>
    <AlertDialog open={review} onOpenChange={setReview}><AlertDialogContent><AlertDialogTitle>Confirmar atualização de estoque?</AlertDialogTitle><AlertDialogDescription>Adicionar {entries.reduce((n,e) => n+e.quantity,0)} unidade(s) de {entries.length} leitura(s). Os preços informados serão aplicados às variantes do lote. Cadastros originais de outras variantes não mudam.</AlertDialogDescription><AlertDialogFooter><AlertDialogCancel>Voltar à revisão</AlertDialogCancel><AlertDialogAction onClick={() => { void save(); }}>Confirmar lote</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
