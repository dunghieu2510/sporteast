"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AiProviderConfig, SiteSettings } from "@arena/types";
import { adminFetch } from "@/lib/admin-api";
import { AdminGate, Field, inputCls, useSite } from "@/components/admin-ui";
import { LogoMark } from "@/components/logo";

export default function AdminSettings() {
  return (
    <div className="min-h-screen pt-8">
      <div className="mx-auto w-full max-w-2xl px-4 sm:px-6">
        <div className="mb-8">
          <Link href="/admin" className="mb-4 inline-block text-sm text-neon hover:text-white">
            ← Back to Dashboard
          </Link>
          <h1 className="font-display text-3xl font-bold text-white">Site Settings</h1>
        </div>
        <AdminGate>
          <div className="flex flex-col gap-8">
            <LogoForm />
            <AiProviderForm />
          </div>
        </AdminGate>
      </div>
    </div>
  );
}

function AiProviderForm() {
  const [cfg, setCfg] = useState<AiProviderConfig | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    adminFetch<AiProviderConfig>("/articles/ai-settings")
      .then((c) => {
        setCfg(c);
        setApiKey(c.apiKey);
      })
      .catch((e) => setMsg({ ok: false, text: e.message }));
  }, []);

  const save = async () => {
    if (!cfg) return;
    setBusy(true);
    setMsg(null);
    try {
      const updated = await adminFetch<AiProviderConfig>("/articles/ai-settings", {
        method: "PUT",
        body: JSON.stringify({ provider: cfg.provider, apiKey, model: cfg.model }),
      });
      setCfg(updated);
      setApiKey(updated.apiKey);
      setMsg({ ok: true, text: "Saved." });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  if (!cfg) return null;

  return (
    <section className="glass space-y-6 p-6 sm:p-8">
      <div>
        <h2 className="font-display text-lg font-bold text-white">AI content provider</h2>
        <p className="mt-1 text-sm text-muted">Used by Blog → Research &amp; Generate. Shared across all 3 sites.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Provider">
          <select
            value={cfg.provider}
            onChange={(e) => setCfg({ ...cfg, provider: e.target.value as AiProviderConfig["provider"] })}
            className={inputCls}
          >
            <option value="anthropic">Anthropic (Claude)</option>
            <option value="openai">OpenAI</option>
          </select>
        </Field>
        <Field label="Model" hint="Optional — leave empty for the default.">
          <input
            value={cfg.model ?? ""}
            onChange={(e) => setCfg({ ...cfg, model: e.target.value })}
            placeholder={cfg.provider === "openai" ? "gpt-5" : "claude-sonnet-5-5"}
            className={inputCls}
          />
        </Field>
      </div>

      <Field label="API key" hint={cfg.hasKey ? "Leave as-is to keep the current key, or paste a new one to replace it." : "Paste your API key."}>
        <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} className={inputCls} />
      </Field>

      <div className="flex flex-wrap items-center gap-4 border-t-2 border-white/10 pt-6">
        <button onClick={save} disabled={busy} className="bg-neon px-6 py-2.5 font-bold text-night-950 hover:brightness-110 disabled:opacity-50">
          Save changes
        </button>
        {msg && <span className={`text-sm ${msg.ok ? "text-green-400" : "text-live"}`}>{msg.ok ? "✓ " : "✗ "}{msg.text}</span>}
      </div>
    </section>
  );
}

function LogoForm() {
  const { site } = useSite();
  const [main, setMain] = useState("");
  const [accent, setAccent] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLoaded(false);
    adminFetch<SiteSettings>(`/settings?site=${site}`)
      .then((s) => {
        setMain(s.logoTextMain);
        setAccent(s.logoTextAccent);
        setLoaded(true);
      })
      .catch((e) => setMsg({ ok: false, text: e.message }));
  }, [site]);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await adminFetch(`/settings?site=${site}`, { method: "PUT", body: JSON.stringify({ logoTextMain: main, logoTextAccent: accent }) });
      setMsg({ ok: true, text: "Saved. Reload the site to see the new logo." });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  if (!loaded && !msg) return <p className="text-muted">Loading…</p>;

  return (
    <section className="glass space-y-6 p-6 sm:p-8">
      <h2 className="font-display text-lg font-bold text-white">Logo text</h2>

      <div>
        <p className="mb-2 text-sm text-muted">Preview</p>
        <div className="flex items-center gap-3 bg-night-950 p-4">
          <LogoMark size={40} />
          <span className="font-display text-2xl font-bold tracking-tight text-white">
            {main || "SPORT"}
            {accent && <span className="text-neon">{accent}</span>}
          </span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First part (white)" hint="Required, up to 24 characters.">
          <input value={main} onChange={(e) => setMain(e.target.value.slice(0, 24))} placeholder="SPORT" className={inputCls} />
        </Field>
        <Field label="Second part (yellow)" hint="Optional — leave empty for a single-color logo.">
          <input value={accent} onChange={(e) => setAccent(e.target.value.slice(0, 24))} placeholder="EAST" className={inputCls} />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-4 border-t-2 border-white/10 pt-6">
        <button onClick={save} disabled={busy || !main.trim()} className="bg-neon px-6 py-2.5 font-bold text-night-950 hover:brightness-110 disabled:opacity-50">
          Save changes
        </button>
        {msg && <span className={`text-sm ${msg.ok ? "text-green-400" : "text-live"}`}>{msg.ok ? "✓ " : "✗ "}{msg.text}</span>}
      </div>

      <p className="text-xs text-muted">
        Note: this changes the visible logo wordmark. The SEO brand name in page titles stays separate.
      </p>
    </section>
  );
}
