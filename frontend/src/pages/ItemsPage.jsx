import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDownWideNarrow, Download, FileUp, LoaderCircle, Plus, Search, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import EmptyState from "../components/EmptyState.jsx";
import ItemCard from "../components/ItemCard.jsx";
import ItemForm from "../components/ItemForm.jsx";
import MessageBanner from "../components/MessageBanner.jsx";
import { Button } from "../components/ui/button.jsx";
import { Input } from "../components/ui/input.jsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select.jsx";
import { useNotebookFilters } from "../components/AppShell.jsx";

const prefersReducedMotion = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

function FilterDate({ label, value, onChange, min, max }) {
  const id = `date-${label.replaceAll(" ", "-").toLowerCase()}`;
  return (
    <label htmlFor={id} className="flex min-w-0 flex-col gap-1.5">
      <span className="font-mono text-[9px] uppercase tracking-[.13em] text-[#58675d]">{label}</span>
      <Input id={id} type="date" value={value} min={min} max={max} onChange={(event) => onChange(event.target.value)} className="h-9 w-full rounded-lg border-[#e0e4db] bg-white px-2 text-[11px] text-[#57665b] shadow-none" />
    </label>
  );
}

export default function ItemsPage() {
  const navigate = useNavigate();
  const { filtersOpen, setFiltersActive } = useNotebookFilters();
  const importInput = useRef(null);
  const filterSection = useRef(null);
  const [categories, setCategories] = useState([]);
  const [categoryError, setCategoryError] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [itemsError, setItemsError] = useState("");
  const [tags, setTags] = useState([]);
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState(null);

  const notifyError = (text) => setNotice({ type: "error", text });
  const listRef = useRef(null);
  const pendingMove = useRef(null);

  // Animate rows from their previous position (FLIP) after a move reorders the list.
  useLayoutEffect(() => {
    const snapshot = pendingMove.current;
    pendingMove.current = null;
    if (!snapshot || !listRef.current || prefersReducedMotion()) return;
    listRef.current.querySelectorAll("[data-item-id]").forEach((el) => {
      const before = snapshot.rects.get(el.dataset.itemId);
      if (!before) return;
      const dy = before.top - el.getBoundingClientRect().top;
      if (Math.abs(dy) >= 1) {
        el.animate(
          [{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }],
          { duration: 360, easing: "cubic-bezier(.2,.7,.2,1)" },
        );
      }
      if (el.dataset.itemId === snapshot.movedId) {
        el.animate(
          [{ backgroundColor: "rgba(241,91,34,.16)" }, { backgroundColor: "rgba(241,91,34,0)" }],
          { duration: 900, easing: "ease-out" },
        );
      }
    });
  }, [items]);

  const moveItem = async (item, direction) => {
    const rects = new Map();
    listRef.current?.querySelectorAll("[data-item-id]").forEach((el) => rects.set(el.dataset.itemId, el.getBoundingClientRect()));
    pendingMove.current = { rects, movedId: item.id };
    try {
      await api.post(`/items/${item.id}/move`, undefined, { direction });
      await reload();
    } catch (error) {
      pendingMove.current = null;
      notifyError(error.message || "That change could not be saved.");
    }
  };

  const loadCategories = useCallback(async () => {
    setReady(false);
    setCategoryError("");
    const [categoriesResult, recentResult] = await Promise.allSettled([
      api.get("/categories"),
      api.get("/categories/recent"),
    ]);
    if (categoriesResult.status === "fulfilled") {
      setCategories(categoriesResult.value);
    } else {
      setCategoryError(categoriesResult.reason.message || "Collections could not be loaded.");
    }
    if (recentResult.status === "fulfilled") setCategoryId(recentResult.value.categoryId || "");
    setReady(true);
  }, []);

  useEffect(() => { loadCategories(); }, [loadCategories]);

  const reload = useCallback(async () => {
    setLoading(true);
    setItemsError("");
    try {
      const list = await api.get("/items", {
        q: search,
        category_id: categoryId,
        date_from: dateFrom ? `${dateFrom}T00:00:00Z` : undefined,
        date_to: dateTo ? `${dateTo}T23:59:59.999999Z` : undefined,
      });
      setItems(list);
      api.get("/tags", { category_id: categoryId }).then(setTags).catch(() => setTags([]));
    } catch (error) {
      setItemsError(error.message || "Notes could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, dateFrom, dateTo]);

  useEffect(() => {
    if (!ready) return undefined;
    const timer = setTimeout(reload, 220);
    return () => clearTimeout(timer);
  }, [ready, reload]);

  const selectCategory = (id) => {
    const value = id === "all" ? "" : id;
    setCategoryId(value);
    api.put("/categories/recent", { categoryId: value || null }).catch(() => {});
  };

  const createItem = async (payload) => {
    await api.post("/items", payload);
    setAdding(false);
    await reload();
  };

  const sortByTags = async () => {
    try {
      await api.post(`/items/sort-by-tags/${categoryId}`);
      setNotice({ type: "success", text: "Collection sorted by tags." });
      await reload();
    } catch (error) {
      notifyError(error.message);
    }
  };

  const importCsv = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const result = await api.upload("/items/import", file);
      const summary = `Imported ${result.imported} ${result.imported === 1 ? "note" : "notes"}.`;
      setNotice({
        type: result.errors.length ? "info" : "success",
        text: result.errors.length ? `${summary} ${result.errors.slice(0, 2).join(" · ")}${result.errors.length > 2 ? ` · and ${result.errors.length - 2} more row errors` : ""}` : summary,
      });
      await reload();
    } catch (error) {
      notifyError(error.message);
    }
    event.target.value = "";
  };

  const exportCsv = () => api.download("/items/export", "listjj-export.csv").catch((error) => notifyError(error.message));
  const resetFilters = () => { setSearch(""); selectCategory(""); setDateFrom(""); setDateTo(""); };
  const activeCount = items.filter((item) => item.active).length;
  const selectedCategoryName = categoryId ? categories.find((category) => category.id === categoryId)?.name || "Selected collection" : "All your notes";
  const filtersActive = Boolean(search || categoryId || dateFrom || dateTo);
  const newNoteAction = categoryError ? null : categories.length ? <Button onClick={() => setAdding((value) => !value)} className="h-10 w-auto gap-1 rounded-xl bg-[#244b3d] px-1.5 text-[11px] text-white hover:bg-[#1c3c30] max-[360px]:w-full sm:h-9 sm:px-2 sm:text-xs"><Plus size={14} className="size-3.5" aria-hidden="true" />{adding ? "Close note" : "New note"}</Button> : <Button asChild className="h-10 w-auto rounded-xl bg-[#244b3d] px-1.5 text-[11px] text-white hover:bg-[#1c3c30] max-[360px]:w-full sm:h-9 sm:px-2 sm:text-xs"><Link to="/categories"><span className="sm:hidden">New collection</span><span className="hidden sm:inline">Create a collection</span></Link></Button>;

  useEffect(() => {
    setFiltersActive(filtersActive);
    return () => setFiltersActive(false);
  }, [filtersActive, setFiltersActive]);

  useEffect(() => {
    if (filtersOpen) filterSection.current?.querySelector("#item-search")?.focus();
  }, [filtersOpen]);

  return (
    <section aria-labelledby="notebook-title">
      <header data-testid="notebook-top-row" className="mb-3 flex min-w-0 flex-wrap items-center gap-x-1 gap-y-2 sm:gap-x-4">
        <h1 id="notebook-title" data-page-title tabIndex={-1} className="sr-only min-w-0 font-serif leading-none tracking-tight text-[#20382d] sm:not-sr-only sm:shrink-0 sm:text-[1.75rem]">The notebook.</h1>
        <div data-testid="notebook-stats" role="group" aria-label="Notebook statistics" className="flex flex-auto items-stretch sm:flex-none sm:shrink-0">
          <div className="flex min-w-0 flex-auto items-baseline gap-0.5 whitespace-nowrap sm:flex-none"><span className="font-mono text-[8px] uppercase leading-none tracking-normal text-[#58675d] sm:text-[9px]">In view</span><span className="font-serif text-base leading-none text-[#294638]">{items.length}<span className="sr-only"> notes</span></span></div>
          <div className="flex min-w-0 flex-auto items-baseline gap-0.5 whitespace-nowrap border-l border-[#e4e7df] px-0.5 sm:flex-none sm:px-2"><span className="font-mono text-[8px] uppercase leading-none tracking-normal text-[#58675d] sm:text-[9px]">In progress</span><span className="font-serif text-base leading-none text-[#294638]">{activeCount}<span className="sr-only"> active</span></span></div>
          <div className="flex min-w-0 flex-auto items-baseline gap-0.5 whitespace-nowrap border-l border-[#e4e7df] pl-0.5 sm:flex-none sm:pl-2"><span className="font-mono text-[8px] uppercase leading-none tracking-normal text-[#58675d] sm:text-[9px]">Collected in</span><span className="font-serif text-base leading-none text-[#294638]">{categories.length}<span className="sr-only"> lists</span></span></div>
        </div>
        {newNoteAction && <div className="flex flex-auto justify-end max-[360px]:basis-full sm:ml-auto sm:flex-none">{newNoteAction}</div>}
      </header>

      {categoryError && <MessageBanner className="mb-3 mt-0" title="Collections unavailable">{categoryError}<Button type="button" variant="outline" size="sm" onClick={loadCategories} className="ml-2 h-7 rounded-lg">Retry</Button></MessageBanner>}

      <section ref={filterSection} id="notebook-filters" hidden={!filtersOpen} className="rounded-2xl border border-[#e0e4db] bg-[#fffefa] p-3 sm:p-4" aria-label="Filter notebook">
        <div className="grid gap-3 xl:grid-cols-[minmax(180px,1.5fr)_minmax(150px,.9fr)_minmax(125px,.7fr)_minmax(125px,.7fr)_auto] xl:items-end">
          <label htmlFor="item-search" className="flex min-w-0 flex-col gap-1.5">
            <span className="font-mono text-[9px] uppercase tracking-[.13em] text-[#58675d]">Find something</span>
            <span className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#58675d]" aria-hidden="true" />
              <Input id="item-search" type="search" placeholder="Words, tags, or !to exclude" value={search} onChange={(event) => setSearch(event.target.value)} className="scroll-mt-20 h-10 rounded-xl border-[#e0e4db] bg-[#fbfbf7] pl-9 pr-9 text-[12px] shadow-none placeholder:text-[#68766c]" />
              {search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")} className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-[#58675d] hover:bg-[#edf0e8]"><X size={14} /></button>}
            </span>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="font-mono text-[9px] uppercase tracking-[.13em] text-[#58675d]">Collection</span>
            <Select value={categoryId || "all"} onValueChange={selectCategory}>
              <SelectTrigger className="h-10 w-full rounded-xl border-[#e0e4db] bg-[#fbfbf7] text-[12px] shadow-none"><SelectValue placeholder="All collections" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All collections</SelectItem>
                {categories.map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>

          <FilterDate label="Changed after" value={dateFrom} max={dateTo || undefined} onChange={setDateFrom} />
          <FilterDate label="Changed before" value={dateTo} min={dateFrom || undefined} onChange={setDateTo} />

          <div className="flex flex-wrap items-center gap-2 xl:justify-end">
            {categoryId && <Button type="button" variant="outline" size="sm" onClick={sortByTags} className="h-10 rounded-xl border-[#dfe4da] bg-white px-3 text-[11px] text-[#53685a]"><ArrowDownWideNarrow size={14} />Sort tags</Button>}
            {(dateFrom || dateTo || search || categoryId) && <Button type="button" variant="ghost" size="sm" onClick={resetFilters} className="h-10 rounded-xl px-2.5 text-[11px] text-[#58675d]">Clear</Button>}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#eceee8] pt-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="size-1.5 shrink-0 rounded-full bg-[#9cba69]" />
            <span className="min-w-0 truncate text-[10px] text-[#58675d]" title={selectedCategoryName}>{selectedCategoryName}</span>
            {loading && <span className="inline-flex items-center gap-1.5 text-[10px] text-[#58675d]" role="status"><LoaderCircle size={12} className="animate-spin" /> Updating</span>}
          </div>
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="ghost" size="sm" onClick={exportCsv} className="h-8 gap-1.5 rounded-lg px-2.5 text-[10px] text-[#56695c]"><Download size={13} />Export</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => importInput.current?.click()} className="h-8 gap-1.5 rounded-lg px-2.5 text-[10px] text-[#56695c]"><FileUp size={13} aria-hidden="true" />Import</Button>
            <input ref={importInput} type="file" accept=".csv,text/csv" tabIndex={-1} aria-hidden="true" className="sr-only" onChange={importCsv} />
          </div>
        </div>
      </section>

      {notice && <MessageBanner type={notice.type} className="mt-4" title={notice.type === "error" ? "Something needs attention" : notice.type === "success" ? "All set" : "Import finished"}>{notice.text}<button type="button" onClick={() => setNotice(null)} className="ml-2 underline underline-offset-2">Dismiss</button></MessageBanner>}

      {adding && <section className="my-5 rounded-2xl border border-[#dfe5da] bg-[#fffefa] p-4 sm:p-6"><ItemForm categories={categories} tags={tags} defaultCategoryId={categoryId} submitLabel="Add to notebook" onSubmit={createItem} onCancel={() => setAdding(false)} /></section>}

      {itemsError ? (
        <EmptyState icon={FileUp} eyebrow="A temporary pause" title="Notes could not be loaded." description={itemsError} action="Try again" onAction={reload} />
      ) : categoryError ? null : categories.length === 0 && ready ? (
        <EmptyState icon={FileUp} eyebrow="Start with a collection" title="Give your thoughts a home." description="Create a collection first, then add notes, lists and plans to it." action="Create a collection" onAction={() => navigate("/categories")} />
      ) : loading && items.length === 0 ? (
        <div className="mt-3 space-y-3" aria-label="Loading notes" role="status">{[0, 1, 2].map((row) => <div key={row} className="flex gap-4 border-b border-[#e6e8e0] py-5"><div className="size-[18px] animate-pulse rounded-md bg-[#e5e9e1]" /><div className="flex-1 space-y-3"><div className="h-4 w-2/5 animate-pulse rounded bg-[#e5e9e1]" /><div className="h-3 w-4/5 animate-pulse rounded bg-[#eceee8]" /></div></div>)}</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={FileUp}
          eyebrow={search || dateFrom || dateTo ? "No match this time" : "A fresh page"}
          title={search || dateFrom || dateTo ? "Nothing in this slice." : "Leave yourself a note."}
          description={search || dateFrom || dateTo ? "Try another phrase, collection or date range." : "Start with one small thought. You can shape it into a task or let it simply be."}
          action={search || dateFrom || dateTo ? "Clear filters" : "Write a first note"}
          onAction={search || dateFrom || dateTo ? resetFilters : () => setAdding(true)}
        />
      ) : (
        <section ref={listRef} className="mt-3" aria-label="Notes">
          <div className="mb-1 flex items-center justify-between border-b border-[#dfe4da] pb-2.5">
            <h2 className="m-0 font-mono text-[9px] uppercase tracking-[.16em] text-[#58675d]">Recent notes</h2>
            <span className="text-[10px] text-[#58675d]">{items.length} {items.length === 1 ? "entry" : "entries"}</span>
          </div>
          {items.map((item) => <ItemCard key={item.id} item={item} categories={categories} tags={tags} canMove={Boolean(categoryId)} onChanged={reload} onError={notifyError} onMove={moveItem} />)}
        </section>
      )}
    </section>
  );
}
