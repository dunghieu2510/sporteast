"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SITES, type ArticleContent, type ArticleTopicSuggestion } from "@arena/types";
import { adminFetch, uploadArticleImage } from "@/lib/admin-api";
import { AdminGate, Check, Field, inputCls, useSite } from "@/components/admin-ui";
import { RichTextEditor } from "@/components/rich-text-editor";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
/** coverImage is stored relative ("/api/uploads/articles/x.png") — admin fetches skip the public
 * API's absolute-URL rewrite, so prefix it here for the preview to actually load. */
const coverSrc = (coverImage: string) => (coverImage.startsWith("/") ? `${API_URL}${coverImage}` : coverImage);

export default function AdminBlog() {
  return (
    <div className="min-h-screen pt-8">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="mb-8">
          <Link href="/admin/content" className="mb-4 inline-block text-sm text-neon hover:text-white">
            ← Back to Content
          </Link>
          <h1 className="font-display text-3xl font-bold text-white">Blog</h1>
        </div>
        <AdminGate>
          <Manager />
        </AdminGate>
      </div>
    </div>
  );
}

function Manager() {
  const { site } = useSite();
  const [items, setItems] = useState<ArticleContent[]>([]);
  const [tab, setTab] = useState<"DRAFT" | "PUBLISHED">("DRAFT");
  const [selected, setSelected] = useState<ArticleContent | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // New-article flow
  const [topic, setTopic] = useState("");
  const [suggestions, setSuggestions] = useState<ArticleTopicSuggestion[] | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(
    async (selectId?: string) => {
      const list = await adminFetch<ArticleContent[]>(`/articles?site=${site}`);
      setItems(list);
      const found = list.find((a) => a.id === selectId);
      setSelected(found ?? null);
      if (found) setTab(found.status);
    },
    [site],
  );

  useEffect(() => {
    setLoaded(false);
    setMsg(null);
    setSelected(null);
    setSuggestions(null);
    load()
      .then(() => setLoaded(true))
      .catch((e) => {
        setMsg({ ok: false, text: e.message });
        setLoaded(true);
      });
  }, [load]);

  const suggestTopics = async () => {
    setSuggesting(true);
    setMsg(null);
    try {
      setSuggestions(await adminFetch<ArticleTopicSuggestion[]>(`/articles/suggest-topics?site=${site}`, { method: "POST" }));
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setSuggesting(false);
    }
  };

  const generate = async () => {
    if (!topic.trim()) return;
    setGenerating(true);
    setMsg(null);
    try {
      const article = await adminFetch<ArticleContent>(`/articles/generate?site=${site}`, {
        method: "POST",
        body: JSON.stringify({ topic }),
      });
      await load(article.id);
      setTopic("");
      setSuggestions(null);
      setMsg({ ok: true, text: "Draft generated — review it below." });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setGenerating(false);
    }
  };

  const createManual = async () => {
    if (!topic.trim()) return;
    setCreating(true);
    setMsg(null);
    try {
      const article = await adminFetch<ArticleContent>(`/articles/create?site=${site}`, {
        method: "POST",
        body: JSON.stringify({ title: topic }),
      });
      await load(article.id);
      setTopic("");
      setSuggestions(null);
      setMsg({ ok: true, text: "Draft created — write it below." });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setCreating(false);
    }
  };

  if (!loaded) return <p className="text-muted">Loading…</p>;

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <div className="flex flex-col gap-6">
        <div className="glass space-y-3 p-4">
          <h2 className="font-display font-bold text-white">New article</h2>
          <button onClick={suggestTopics} disabled={suggesting} className="pixel-btn w-full px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
            {suggesting ? "Thinking…" : "💡 Suggest topics"}
          </button>
          {suggestions && (
            <div className="flex flex-col gap-2">
              {suggestions.map((s, i) => (
                <button
                  key={i}
                  onClick={() => setTopic(s.title)}
                  className="pixel-row px-3 py-2 text-left text-xs text-white/90 hover:text-neon"
                  title={s.reason}
                >
                  {s.title}
                </button>
              ))}
            </div>
          )}
          <textarea
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Enter a topic to research and write about, or a title to write by hand…"
            rows={3}
            className={inputCls}
          />
          <button
            onClick={generate}
            disabled={generating || creating || !topic.trim()}
            className="w-full bg-neon px-3 py-2 text-xs font-bold text-night-950 hover:brightness-110 disabled:opacity-50"
          >
            {generating ? "Researching & writing…" : "✨ Research & Generate"}
          </button>
          <button
            onClick={createManual}
            disabled={generating || creating || !topic.trim()}
            className="pixel-btn w-full px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            {creating ? "Creating…" : "📝 Write by hand"}
          </button>
        </div>

        <div className="glass h-fit p-4">
          <h2 className="mb-3 font-display font-bold text-white">Articles</h2>
          <div className="mb-3 flex gap-2">
            {(["DRAFT", "PUBLISHED"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex-1 px-3 py-1.5 text-xs font-bold ${tab === t ? "bg-neon text-night-950" : "pixel-btn text-white"}`}
              >
                {t === "DRAFT" ? "Draft" : "Published"} ({items.filter((a) => a.status === t).length})
              </button>
            ))}
          </div>
          {items.filter((a) => a.status === tab).length === 0 && (
            <p className="text-xs text-muted">{tab === "DRAFT" ? "No drafts — create one above." : "Nothing published yet."}</p>
          )}
          <div className="flex flex-col gap-3">
            {items
              .filter((a) => a.status === tab)
              .map((a) => (
                <button
                  key={a.id}
                  onClick={() => setSelected(a)}
                  className={`px-4 py-2.5 text-left text-sm font-semibold ${
                    selected?.id === a.id ? "bg-neon text-night-950" : "pixel-btn text-white"
                  }`}
                >
                  <span className="block truncate">{a.title}</span>
                </button>
              ))}
          </div>
        </div>
      </div>

      <div>
        {msg && (
          <p className={`mb-4 text-sm ${msg.ok ? "text-green-400" : "text-live"}`}>
            {msg.ok ? "✓ " : "✗ "}
            {msg.text}
          </p>
        )}
        {selected ? (
          <Editor key={selected.id} article={selected} onSaved={(a) => load(a.id)} onDeleted={() => load()} />
        ) : (
          <p className="text-muted">Pick an article on the left, or generate a new one.</p>
        )}
      </div>
    </div>
  );
}

function Editor({ article, onSaved, onDeleted }: { article: ArticleContent; onSaved: (a: ArticleContent) => void; onDeleted: () => void }) {
  const [form, setForm] = useState({
    title: article.title,
    excerpt: article.excerpt ?? "",
    content: article.content,
    coverImage: article.coverImage ?? "",
    metaTitle: article.metaTitle ?? "",
    metaDescription: article.metaDescription ?? "",
    schemaJson: article.schemaJson ?? "",
  });
  const [sites, setSites] = useState<string[]>([article.site]);
  const [busy, setBusy] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const toggleSite = (key: string) => setSites((s) => (s.includes(key) ? s.filter((x) => x !== key) : [...s, key]));

  const onCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingCover(true);
    setMsg(null);
    try {
      const { url } = await uploadArticleImage(file);
      set("coverImage", url);
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setUploadingCover(false);
    }
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      const updated = await adminFetch<ArticleContent>(`/articles/${article.id}`, { method: "PUT", body: JSON.stringify(form) });
      onSaved(updated);
      setMsg({ ok: true, text: "Saved." });
    });

  const publish = () =>
    run(async () => {
      // Publish only flips status on whatever's already saved — save the current form first so
      // unsaved edits are never silently discarded (and lost for good on a "Write by hand" draft).
      await adminFetch<ArticleContent>(`/articles/${article.id}`, { method: "PUT", body: JSON.stringify(form) });
      await adminFetch(`/articles/${article.id}/publish`, { method: "POST", body: JSON.stringify({ sites }) });
      onSaved(article);
      setMsg({ ok: true, text: `Saved and published to ${sites.length} site(s).` });
    });

  const remove = () =>
    run(async () => {
      setConfirmDelete(false);
      await adminFetch(`/articles/${article.id}`, { method: "DELETE" });
      onDeleted();
    });

  return (
    <div className="glass space-y-6 p-6 sm:p-8">
      <p className={`text-xs font-bold ${article.status === "PUBLISHED" ? "text-neon" : "text-muted"}`}>
        {article.status === "PUBLISHED" ? "🟢 Published — edits below go live as soon as you save." : "📝 Draft — not visible on the site until you publish."}
      </p>

      <Field label="Cover image">
        {form.coverImage && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={coverSrc(form.coverImage)} alt="" className="mb-3 aspect-[16/9] w-full border-2 border-pixel-ink object-cover" />
        )}
        <input
          ref={coverInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={onCoverFile}
          className="hidden"
        />
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => coverInputRef.current?.click()}
            disabled={uploadingCover}
            className="pixel-btn px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            {uploadingCover ? "Uploading…" : form.coverImage ? "Replace image" : "📷 Upload image"}
          </button>
          {form.coverImage && (
            <button type="button" onClick={() => set("coverImage", "")} className="pixel-btn px-4 py-2 text-xs font-bold text-live">
              Remove
            </button>
          )}
        </div>
      </Field>

      <Field label="Title (H1)">
        <input value={form.title} onChange={(e) => set("title", e.target.value)} className={inputCls} />
      </Field>
      <Field label="Excerpt" hint="Shown on the blog list page.">
        <textarea rows={2} value={form.excerpt} onChange={(e) => set("excerpt", e.target.value)} className={inputCls} />
      </Field>
      <Field label="Content">
        <RichTextEditor value={form.content} onChange={(v) => set("content", v)} rows={16} />
      </Field>

      <div className="grid gap-4 border-t-2 border-white/10 pt-6">
        <h3 className="font-display font-bold text-white">SEO</h3>
        <Field label="Meta title" hint="Empty = title.">
          <input value={form.metaTitle} onChange={(e) => set("metaTitle", e.target.value)} className={inputCls} />
        </Field>
        <Field label="Meta description">
          <textarea rows={2} value={form.metaDescription} onChange={(e) => set("metaDescription", e.target.value)} className={inputCls} />
        </Field>
        <Field label="Schema markup (JSON-LD)" hint="Optional — overrides the auto-generated BlogPosting schema. Leave empty to keep the default. Must be valid JSON.">
          <textarea
            rows={6}
            value={form.schemaJson}
            onChange={(e) => set("schemaJson", e.target.value)}
            placeholder='{"@context": "https://schema.org", "@type": "FAQPage", ...}'
            className={`${inputCls} font-mono text-xs`}
          />
        </Field>
      </div>

      <div className="border-t-2 border-white/10 pt-6">
        <h3 className="mb-3 font-display font-bold text-white">Publish to</h3>
        <div className="flex flex-wrap gap-6">
          {SITES.map((s) => (
            <Check key={s.key} label={s.name} checked={sites.includes(s.key)} onChange={() => toggleSite(s.key)} />
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 border-t-2 border-white/10 pt-6">
        <button onClick={save} disabled={busy} className="pixel-btn px-6 py-2.5 font-bold text-white disabled:opacity-50">
          {article.status === "PUBLISHED" ? "Save changes" : "Save draft"}
        </button>
        <button onClick={publish} disabled={busy || !sites.length} className="bg-neon px-6 py-2.5 font-bold text-night-950 hover:brightness-110 disabled:opacity-50">
          Publish
        </button>
        {confirmDelete ? (
          <span className="flex items-center gap-3 text-sm">
            <span className="text-white/80">Really delete?</span>
            <button onClick={remove} disabled={busy} className="bg-live px-5 py-2.5 font-bold text-white disabled:opacity-50">
              Yes, delete
            </button>
            <button onClick={() => setConfirmDelete(false)} className="pixel-btn px-5 py-2.5 font-bold text-white">
              Cancel
            </button>
          </span>
        ) : (
          <button onClick={() => setConfirmDelete(true)} disabled={busy} className="pixel-btn px-6 py-2.5 font-bold text-live disabled:opacity-50">
            Delete
          </button>
        )}
        {article.status === "PUBLISHED" && (
          <Link href={`/blog/${article.slug}`} target="_blank" className="text-sm text-neon hover:text-white">
            View live ↗
          </Link>
        )}
        {msg && <span className={`text-sm ${msg.ok ? "text-green-400" : "text-live"}`}>{msg.ok ? "✓ " : "✗ "}{msg.text}</span>}
      </div>
    </div>
  );
}
