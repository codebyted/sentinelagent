import { BarChart3, BookOpen, Home, Info, LoaderCircle, Menu, MessageCircle, MonitorPlay, ScrollText, X } from "lucide-react";
import { MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import { loadData, type Data } from "./api";
import Intro from "./components/Intro";
import HowItWorks from "./pages/HowItWorks";
import Log from "./pages/Log";
import Results from "./pages/Results";
import Start from "./pages/Start";
import Try from "./pages/Try";
import { ShieldMark } from "./present/kit";
import Present from "./present/Present";
import Presenter from "./present/Presenter";

const MAIN = [
  { id: "start", label: "Start here", icon: Home, Page: Start },
  { id: "try", label: "Your assistant", icon: MessageCircle, Page: Try },
  { id: "results", label: "Test results", icon: BarChart3, Page: Results },
  { id: "how", label: "How it works", icon: BookOpen, Page: HowItWorks },
];
const TECH = [{ id: "log", label: "Activity log", icon: ScrollText, Page: Log }];
const PAGES = [...MAIN, ...TECH];

// Hash routing (#try, #try?example …) works on any static host with no server rewrites.
function usePage() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const route = hash.slice(1).split(/[?/]/)[0];
  return { page: PAGES.find((p) => p.id === route) ?? PAGES[0], hash, route };
}

/** The talk runs full screen, outside the site's frame: #present is the stage, #presenter the speaker's view. */
function TalkScreen({ talk, data, error }: { talk: "present" | "presenter"; data: Data | null; error: string }) {
  if (data) return talk === "present" ? <Present data={data} /> : <Presenter data={data} />;
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-[#0b0507] p-10 text-center text-slate-300">
      {error ? (
        <div role="alert" className="max-w-2xl">
          <p className="text-2xl font-semibold text-white">The talk could not load its data.</p>
          <p className="mt-3 text-slate-400">{error}</p>
          <p className="mt-4">
            Start the SentinelAgent server with <code className="rounded bg-white/10 px-1.5 py-0.5">python -m uvicorn src.api:app --port 8000</code>, then reload.
          </p>
        </div>
      ) : (
        <p className="flex items-center gap-3 text-lg"><LoaderCircle className="size-6 animate-spin" aria-hidden /> Loading the talk…</p>
      )}
    </div>
  );
}

// The welcome screen shows once per browser session; storage can be blocked, so fall back to showing it.
const INTRO_KEY = "sentinelagent-intro-seen";
function introSeen() {
  try { return sessionStorage.getItem(INTRO_KEY) === "1"; } catch { return false; }
}

export default function App() {
  const { page, hash, route } = usePage();
  const talk = route === "present" || route === "presenter" ? route : null;
  const [intro, setIntro] = useState(() => !introSeen());
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [mini, setMini] = useState(false);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    loadData().then(setData, (e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    setDrawer(false);
    window.scrollTo(0, 0);
    document.title = talk === "present" ? "SentinelAgent · The talk" : talk === "presenter" ? "Presenter view · SentinelAgent" : `${page.label} · SentinelAgent`;
  }, [page, talk]);

  function enter(where: "own" | "example" | "start") {
    try { sessionStorage.setItem(INTRO_KEY, "1"); } catch { /* storage blocked: intro just shows again next time */ }
    setIntro(false);
    location.hash = where === "own" ? "try" : where === "example" ? "try?example" : "start";
  }

  const link = ({ id, label, icon: Icon }: (typeof PAGES)[number], compact: boolean) => {
    const active = id === page.id;
    return (
      <a key={id} href={`#${id}`} aria-current={active ? "page" : undefined}
        className={`flex items-center rounded-xl transition focus-visible:outline-2 focus-visible:outline-white ${
          compact ? "flex-col gap-1 px-1 py-3 text-xs" : "gap-4 px-4 py-3 text-base"
        } ${active ? "bg-white/[0.08] font-semibold text-white ring-1 ring-inset ring-white/10" : "text-slate-300 hover:bg-white/5 hover:text-white"}`}>
        <Icon className={`size-5 shrink-0 ${active ? "text-rose-300" : ""}`} aria-hidden />
        <span className={compact ? "text-center leading-tight" : ""}>{label}</span>
      </a>
    );
  };
  const nav = (compact: boolean) => (
    <nav aria-label="Main" className="flex flex-col gap-1 p-3">
      {MAIN.map((p) => link(p, compact))}
      <div className="my-3 border-t border-white/10" />
      {!compact && <p className="px-4 pb-1 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-slate-400">For technical readers</p>}
      {TECH.map((p) => link(p, compact))}
      <button type="button" onClick={() => { setDrawer(false); setIntro(true); }}
        className={`mt-3 flex items-center rounded-xl text-slate-300 transition hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-white ${
          compact ? "flex-col gap-1 px-1 py-3 text-xs" : "gap-4 px-4 py-3 text-base"}`}>
        <Info className="size-5 shrink-0" aria-hidden />
        <span className={compact ? "text-center leading-tight" : ""}>About SentinelAgent</span>
      </button>
      <a href="#present"
        className={`flex items-center rounded-xl text-slate-300 transition hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-white ${
          compact ? "flex-col gap-1 px-1 py-3 text-xs" : "gap-4 px-4 py-3 text-base"}`}>
        <MonitorPlay className="size-5 shrink-0" aria-hidden />
        <span className={compact ? "text-center leading-tight" : ""}>Presentation mode</span>
      </a>
    </nav>
  );

  if (talk) return <TalkScreen talk={talk} data={data} error={error} />;

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen">
      <div aria-hidden className="site-glow pointer-events-none fixed inset-0 -z-10" />
      <div aria-hidden className="stage-grid pointer-events-none fixed inset-0 -z-10 opacity-70" />
      <header className="fixed inset-x-0 top-0 z-30 flex h-16 items-center gap-3 border-b border-white/10 bg-[#0b0507]/75 px-4 text-white backdrop-blur-md">
        <button type="button" aria-label="Show or hide the menu"
          onClick={() => (innerWidth >= 1024 ? setMini(!mini) : setDrawer(true))}
          className="rounded-full p-2 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white">
          <Menu className="size-6" />
        </button>
        <a href="#start" className="flex items-center gap-2.5 rounded-lg text-lg font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-white">
          <ShieldMark size={30} />
          SentinelAgent
        </a>
      </header>

      <aside className={`fixed bottom-0 left-0 top-16 z-20 hidden overflow-y-auto border-r border-white/10 bg-[#0b0507]/60 backdrop-blur-md lg:block ${mini ? "w-24" : "w-64"}`}>
        {nav(mini)}
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close the menu" className="absolute inset-0 bg-black/60" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-white/10 bg-[#120a0c] shadow-2xl">
            <div className="flex h-16 items-center gap-3 px-4 text-lg font-bold text-white">
              <button type="button" aria-label="Close the menu" onClick={() => setDrawer(false)} className="rounded-full p-2 hover:bg-white/10">
                <X className="size-6" />
              </button>
              SentinelAgent
            </div>
            {nav(false)}
          </aside>
        </div>
      )}

      <main className={`px-4 pb-20 pt-24 sm:px-8 ${mini ? "lg:pl-32" : "lg:pl-72"}`}>
        {error ? (
          <div role="alert" className="mx-auto max-w-4xl rounded-2xl bg-rose-500/10 p-6 ring-1 ring-rose-400/40">
            <p className="text-lg font-semibold text-rose-200">The page could not load its data.</p>
            <p className="mt-2 text-slate-300">{error}</p>
            <p className="mt-3 text-slate-300">
              The SentinelAgent server may not be running. Start it with{" "}
              <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-sm">python -m uvicorn src.api:app --port 8000</code>
            </p>
          </div>
        ) : data ? (
          <page.Page key={hash} data={data} />
        ) : (
          <p className="flex items-center gap-2 text-slate-400"><LoaderCircle className="size-5 animate-spin" aria-hidden /> Loading…</p>
        )}
      </main>

      {page.id !== "try" && !intro && (
        <a href="#try" aria-label="Ask your assistant"
          className="fixed bottom-6 right-6 z-30 flex items-center gap-2 rounded-full bg-rose-50 py-3 pl-4 pr-5 font-semibold text-maroon-950 shadow-[0_12px_40px_-8px_rgb(163_36_63/0.9)] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300">
          <MessageCircle className="size-6" aria-hidden />
          <span className="hidden sm:inline">Ask your assistant</span>
        </a>
      )}

      {intro && !error && <Intro data={data} onEnter={enter} />}
    </div>
    </MotionConfig>
  );
}
