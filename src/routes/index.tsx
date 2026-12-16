import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Download, FileText, Film, Sparkles, Upload, Video, X } from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { AdminPanel } from "@/components/admin-panel";
import { AppHeader } from "@/components/app-header";
import { InstallApp } from "@/components/install-app";
import { LanguageSelect } from "@/components/language-select";
import { PricingDialog } from "@/components/pricing-dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { useAccount } from "@/hooks/use-account";
import { useUiLanguage } from "@/hooks/use-ui-language";
import { supabase } from "@/integrations/supabase/client";
import { canSpendCredits, creditCostForDuration } from "@/lib/credits";
import { prepareDub, startDub, checkDub, recentDubs, abandonUpload, downloadOutput } from "@/lib/dubbing.functions";
import { MAX_UPLOAD_BYTES, type DubState } from "@/lib/dubbing";
import { muxDubbedVideo } from "@/lib/media-mux";
import { getLanguage } from "@/lib/languages";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BABEL — Every Word Connects Worlds" },
      { name: "description", content: "Translate, subtitle, and dub your videos with BABEL." },
      { property: "og:title", content: "BABEL — Every Word Connects Worlds" },
      { property: "og:description", content: "Translate, subtitle, and dub your videos with BABEL." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

type Mode = "dubbing" | "subtitles";
type View = "workspace" | "admin";

const T = {
  en: {
    tag: "AI video translation & dubbing",
    title: "Every word connects worlds.",
    sub: "Upload a video, choose a language path, and get share-ready subtitles or a dubbed video.",
    drop: "Drag & drop video or audio here",
    or: "or click to browse · Video/audio · Up to 50 MB",
    source: "Source language",
    target: "Target language",
    mode: "Output mode",
    subtitlesMode: "Subtitles Only",
    subtitlesModeD: "Translated SRT with optional burned-in subtitles. No dubbed audio download.",
    dubbingMode: "Full Dubbing + Video",
    dubbingModeD: "Dubbed audio merged into the original video, plus audio and SRT downloads.",
    clone: "Voice Cloning",
    cloneD: "Keep the original speaker's voice",
    lip: "Lip-Sync",
    lipD: "Available when connected to a lip-sync provider",
    burn: "Burn Subtitles",
    burnD: "Render translated captions into the exported video",
    goSubtitles: "Generate Subtitles",
    goDubbing: "Translate & Dub",
    working: "Processing…",
    steps: ["Extracting audio", "Transcribing speech", "Translating", "Generating voice", "Syncing & rendering"],
    preview: "Preview",
    empty: "Your finished video, audio, and subtitles will appear here.",
    video: "Dubbed video",
    sourceVideo: "Source video",
    dlv: "Download dubbed audio",
    dls: "Download SRT",
    dld: "Download video",
    done: "Done!",
    cost: "{seconds} seconds of credit will be used",
    signInHint: "Log in to get 60 free seconds",
    videoOnly: "Please choose a video or audio file (up to 50 MB).",
    durationError: "We could not read this file’s duration. Try another file.",
    creditError: "We could not update your credit balance. Please try again.",
    loadingVideo: "Assembling your share-ready video…",
    videoError: "The browser could not assemble a video file. Your audio and SRT are still ready to download.",
    noAudio: "This mode creates subtitles without a dubbed audio track.",
    recent: "Recent jobs",
    recentError: "Could not load recent jobs.",
    checking: "Checking…",
    footer: "Every Word Connects Worlds",
  },
  ar: {
    tag: "ترجمة ودبلجة الفيديو بالذكاء الاصطناعي",
    title: "كل كلمة تصل بين العوالم.",
    sub: "ارفع فيديو، اختر مسار اللغة، واحصل على ترجمة جاهزة للمشاركة أو فيديو مدبلج.",
    drop: "اسحب الفيديو أو الصوت وأفلته هنا",
    or: "أو انقر للاختيار · فيديو أو صوت · حتى 50 ميغابايت",
    source: "لغة المصدر",
    target: "اللغة المستهدفة",
    mode: "وضع الإخراج",
    subtitlesMode: "ترجمة نصية فقط",
    subtitlesModeD: "ملف SRT مترجم مع خيار دمج الترجمة داخل الفيديو، بدون تحميل صوت مدبلج.",
    dubbingMode: "دبلجة صوتية + فيديو مدمج",
    dubbingModeD: "دمج الصوت المدبلج مع الفيديو الأصلي، مع تحميل الصوت وملف SRT.",
    clone: "استنساخ الصوت",
    cloneD: "الحفاظ على صوت المتحدث الأصلي",
    lip: "مزامنة الشفاه",
    lipD: "متاحة عند الاتصال بمزود مزامنة الشفاه",
    burn: "دمج الترجمة",
    burnD: "عرض الترجمة داخل الفيديو المُصدّر",
    goSubtitles: "إنشاء الترجمة",
    goDubbing: "ترجمة ودبلجة",
    working: "جارٍ المعالجة…",
    steps: ["استخراج الصوت", "تفريغ الكلام", "الترجمة", "توليد الصوت", "المزامنة والتصدير"],
    preview: "المعاينة",
    empty: "سيظهر الفيديو والصوت وملف الترجمة هنا.",
    video: "الفيديو المدبلج",
    sourceVideo: "الفيديو الأصلي",
    dlv: "تحميل الصوت المدبلج",
    dls: "تحميل ملف SRT",
    dld: "تحميل الفيديو",
    done: "تم!",
    cost: "سيتم استخدام {seconds} ثانية من رصيدك",
    signInHint: "سجّل الدخول للحصول على 60 ثانية مجانية",
    videoOnly: "اختر فيديو أو صوتًا بحجم لا يتجاوز 50 ميغابايت.",
    durationError: "تعذر قراءة مدة هذا الملف. جرّب ملفًا آخر.",
    creditError: "تعذر تحديث رصيدك. حاول مرة أخرى.",
    loadingVideo: "جارٍ تجهيز فيديو جاهز للمشاركة…",
    videoError: "تعذر على المتصفح تجهيز ملف فيديو. ما زال بإمكانك تحميل الصوت وملف SRT.",
    noAudio: "ينشئ هذا الوضع ترجمة نصية بدون مسار صوت مدبلج.",
    recent: "الوظائف الأخيرة",
    recentError: "تعذر تحميل الوظائف الأخيرة.",
    checking: "جارٍ التحقق…",
    footer: "كل كلمة تصل بين العوالم",
  },
};

function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      video.load();
    };
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = video.duration;
      cleanup();
      if (Number.isFinite(duration) && duration > 0) resolve(duration);
      else reject(new Error("Invalid media duration"));
    };
    video.onerror = () => {
      cleanup();
      reject(new Error("Could not read media metadata"));
    };
    video.src = url;
  });
}

function isVideoFile(file: File | Blob): boolean {
  return file.type.startsWith("video/");
}

function Index() {
  const navigate = useNavigate();
  const { ui, setUi } = useUiLanguage();
    const [updatingApp, setUpdatingApp] = useState(false);

  const handleUpdateApp = async () => {
    setUpdatingApp(true);
    try {
      if ("serviceWorker" in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const registration of registrations) {
          await registration.update();
          await registration.unregister();
        }
      }
      if ("caches" in window) {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((name) => caches.delete(name)));
      }
      toast.success(ui === "ar" ? "جارٍ تحميل أحدث نسخة من التطبيق..." : "Updating to latest version...");
      setTimeout(() => {
        window.location.reload();
      }, 600);
    } catch {
      window.location.reload();
    }
  };

  const t = T[ui];
  const { user, balanceSeconds, isAdmin, refreshAccount } = useAccount();
  const [view, setView] = useState<View>("workspace");
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<File | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [drag, setDrag] = useState(false);
  const [src, setSrc] = useState("en");
  const [tgt, setTgt] = useState("ar");
  const [mode, setMode] = useState<Mode>("dubbing");
  const [opts, setOpts] = useState({ clone: true, lip: false, burn: false });
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [result, setResult] = useState<DubState | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [jobMessage, setJobMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [videoBuilding, setVideoBuilding] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const builtVideoId = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const prepare = prepareDub;
  const start = startDub;
  const check = checkDub;
  const list = recentDubs;
  const abandon = abandonUpload;
  const jobs = useQuery({ queryKey: ["dubbing-jobs", user?.id], queryFn: () => list(), enabled: !!user });
  const state = useQuery({
    queryKey: ["dubbing-job", activeId],
    queryFn: () => check({ data: { id: activeId! } }),
    enabled: !!user && !!activeId,
    refetchInterval: (query) => ["completed", "failed", "credit_required"].includes(query.state.data?.status ?? "") || query.state.error ? false : 10000,
    retry: false,
  });

  const getOutputBlob = useCallback(async (id: string, type: "source" | "audio") => {
    return downloadOutput(id, type);
  }, []);

  const buildPreviewVideo = useCallback(async (job: DubState) => {
    if (job.status !== "completed") return;
    const source = fileRef.current && activeId === job.id ? fileRef.current : await getOutputBlob(job.id, "source");
    if (!isVideoFile(source)) return;
    if (job.mode === "dubbing" && job.audio) {
      const audio = await getOutputBlob(job.id, "audio");
      const muxed = await muxDubbedVideo({ source, audio, srt: job.srt, burnSubtitles: job.burnSubtitles });
      setResult((current) => current?.id === job.id ? { ...current, video: URL.createObjectURL(muxed.blob), videoExtension: muxed.extension } : current);
    } else if (job.burnSubtitles) {
      const muxed = await muxDubbedVideo({ source, audio: null, srt: job.srt, burnSubtitles: true });
      setResult((current) => current?.id === job.id ? { ...current, video: URL.createObjectURL(muxed.blob), videoExtension: muxed.extension } : current);
    } else {
      setResult((current) => current?.id === job.id ? { ...current, video: URL.createObjectURL(source), videoExtension: null } : current);
    }
  }, [activeId, getOutputBlob]);

  useEffect(() => {
    const job = state.data;
    if (!job) return;
    setJobMessage(job.message ?? job.status);
    setProgress(job.status === "completed" ? 100 : job.status === "processing" ? 75 : job.status === "preparing" ? 45 : 25);
    const finished = ["completed", "failed", "credit_required"].includes(job.status);
    setRunning(!finished);
    if (job.status === "completed") setResult(job);
    if (finished) { void refreshAccount(); void queryClient.invalidateQueries({ queryKey: ["dubbing-jobs"] }); }
    if (job.status === "credit_required") setPricingOpen(true);
  }, [state.data, refreshAccount, queryClient]);

  useEffect(() => {
    if (state.error) {
      setRunning(false);
      setJobMessage("This job could not be checked right now.");
    }
  }, [state.error]);

  useEffect(() => {
    setActiveId(null);
    setResult(null);
    setRunning(false);
    setView("workspace");
  }, [user?.id]);

  useEffect(() => {
    if (!result || result.status !== "completed" || result.video !== null || builtVideoId.current === result.id) return;
    builtVideoId.current = result.id;
    setVideoBuilding(true);
    setVideoError(false);
    void buildPreviewVideo(result).catch((error: unknown) => {
      console.error(error);
      setVideoError(true);
    }).finally(() => setVideoBuilding(false));
  }, [buildPreviewVideo, result]);

  const pick = useCallback((selected?: File | null) => {
    if (!selected || running) return;
    if ((!selected.type.startsWith("video/") && !selected.type.startsWith("audio/")) || selected.size > MAX_UPLOAD_BYTES) {
      toast.error(t.videoOnly);
      return;
    }
    fileRef.current = selected;
    setFile(selected);
    setResult(null);
    builtVideoId.current = null;
    setProgress(0);
    setDuration(null);
    void readVideoDuration(selected).then((seconds) => {
      if (fileRef.current === selected) setDuration(seconds);
    }).catch(() => {
      if (fileRef.current === selected) toast.error(t.durationError);
    });
  }, [running, t.durationError, t.videoOnly]);

  const clearFile = () => {
    fileRef.current = null;
    setFile(null);
    setDuration(null);
    setResult(null);
    builtVideoId.current = null;
    setProgress(0);
  };

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!file || duration === null) throw new Error(t.durationError);
      const prepared = await prepare({ data: { fileName: file.name, source: src, target: tgt, mode, burnSubtitles: opts.burn, clone: opts.clone, estimate: duration } });
      setProgress(10);
      const { error } = await supabase.storage.from("dubbing-sources").upload(prepared.path, file, { contentType: file.type, upsert: false });
      if (error) { await abandon({ data: { id: prepared.id } }); throw new Error("Upload failed. No credits charged."); }
      setProgress(25);
      const started = await start({ data: { id: prepared.id } });
      setActiveId(prepared.id);
      await queryClient.invalidateQueries({ queryKey: ["dubbing-jobs"] });
      return started;
    },
    onError: (error: Error) => { setRunning(false); setJobMessage(error.message); toast.error(error.message); },
  });

  const run = async () => {
    if (!file) return;
    if (!user) { await navigate({ to: "/auth" }); return; }
    if (duration === null) { toast.error(t.durationError); return; }
    const cost = creditCostForDuration(duration, mode === "subtitles" ? 0.5 : 1);
    if (!canSpendCredits(balanceSeconds ?? 0, isAdmin, cost)) { setPricingOpen(true); return; }
    setRunning(true);
    setResult(null);
    builtVideoId.current = null;
    setProgress(0);
    setActiveId(null);
    setJobMessage(ui === "en" ? "Uploading securely…" : "جارٍ رفع الملف بأمان…");
    uploadMutation.mutate();
  };

  const selectJob = async (id: string) => {
    if (running && activeId !== id) return;
    setResult(null);
    builtVideoId.current = null;
    setActiveId(id);
    setJobMessage(t.checking);
    await queryClient.invalidateQueries({ queryKey: ["dubbing-job", id] });
  };

  const download = async (type: "audio" | "srt" | "video") => {
    if (!result) return;
    setDownloading(true);
    try {
      if (type === "video" && result.video) {
        const link = document.createElement("a");
        link.href = result.video;
        link.download = babel-${result.target}.${result.videoExtension ?? "mp4"};
        document.body.appendChild(link);
        link.click();
        link.remove();
        return;
      }
      const blob = await downloadOutput(result.id, type === "video" ? "audio" : type);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = ${type === "srt" ? "subtitles" : "dubbed"}-${result.target}.${type === "srt" ? "srt" : "flac"};
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Download failed.");
    } finally {
      setDownloading(false);
    }
  };

  const step = Math.min(4, Math.floor(progress / 20));
  const creditCost = duration === null ? null : creditCostForDuration(duration, mode === "subtitles" ? 0.5 : 1);
  const targetSupportsDubbing = getLanguage(tgt)?.supportsDubbing === true;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,var(--glow),transparent_60%)]" />
      <AppHeader ui={ui} onUiChange={setUi} onUpgrade={() => setPricingOpen(true)} onAdmin={() => setView("admin")} />

      {view === "admin" && isAdmin ? <main className="relative px-4 pb-16 sm:px-6"><AdminPanel ui={ui} onClose={() => setView("workspace")} /></main> : (
        <main className="relative mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <section className="py-8 text-center sm:py-12">
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground"><Sparkles className="size-3.5 text-primary" />{t.tag}</p>
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-6xl">{t.title}</h1>
            <p className="mx-auto mt-3 max-w-xl text-muted-foreground">{t.sub}</p>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-5 rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
              <div role="button" tabIndex={0} aria-label={file ? file.name : t.drop} onClick={() => inputRef.current?.click()} onKeyDown={(event) => event.key === "Enter" && inputRef.current?.click()} onDragOver={(event) => { event.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(event) => { event.preventDefault(); setDrag(false); pick(event.dataTransfer.files[0]); }} className={flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${drag ? "border-primary bg-accent" : "border-border hover:border-primary/60 hover:bg-muted"}}>
                <input ref={inputRef} type="file" accept="video/,audio/" disabled={running} className="hidden" onChange={(event) => pick(event.target.files?.[0])} />
                {file ? <div className="flex w-full items-center gap-3 text-start"><Film className="size-8 shrink-0 text-primary" /><div className="min-w-0 flex-1"><p className="truncate font-medium">{file.name}</p><p className="text-xs text-muted-foreground">{(file.size / 1048576).toFixed(1)} MB</p></div><button aria-label="Remove" disabled={running} onClick={(event) => { event.stopPropagation(); clearFile(); }} className="rounded-full p-1 hover:bg-muted"><X className="size-4" /></button></div> : <><span className="mb-3 grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary"><Upload className="size-6" /></span><p className="font-semibold">{t.drop}</p><p className="mt-1 text-xs text-muted-foreground">{t.or}</p></>}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-sm font-medium"><span>{t.source}</span><LanguageSelect value={src} onChange={setSrc} ui={ui} label={t.source} allowAutoDetect /></label>
                <label className="space-y-1.5 text-sm font-medium"><span>{t.target}</span><LanguageSelect value={tgt} onChange={setTgt} ui={ui} label={t.target} /></label>
              </div>

              <div className="space-y-2"><p className="text-sm font-semibold">{t.mode}</p><div className="grid gap-3 sm:grid-cols-2">
                {(["subtitles", "dubbing"] as const).map((option) => <button key={option} type="button" onClick={() => setMode(option)} className={rounded-2xl border p-4 text-start transition ${mode === option ? "border-primary bg-primary/10 shadow-sm" : "border-border hover:border-primary/50 hover:bg-muted"}}><span className="flex items-center gap-2 font-semibold"><span className={grid size-4 place-items-center rounded-full border ${mode === option ? "border-primary" : "border-muted-foreground"}}><span className={size-2 rounded-full bg-primary transition-opacity ${mode === option ? "opacity-100" : "opacity-0"}} /></span>{option === "subtitles" ? t.subtitlesMode : t.dubbingMode}</span><span className="mt-2 block text-xs leading-5 text-muted-foreground">{option === "subtitles" ? t.subtitlesModeD : t.dubbingModeD}</span></button>)}
              </div></div>

              <div className="divide-y divide-border rounded-2xl border">
                {(["clone", "lip", "burn"] as const).map((key) => {
                  const copy = key === "clone" ? [t.clone, t.cloneD] : key === "lip" ? [t.lip, t.lipD] : [t.burn, t.burnD];
                  return <div key={key} className="flex items-center justify-between gap-4 p-4"><div className="min-w-0"><p className="font-medium">{copy[0]}</p><p className="text-xs text-muted-foreground">{copy[1]}</p></div><Switch disabled={running || (key === "lip" && true) || (key === "clone" && mode === "subtitles")} aria-label={copy[0]} checked={opts[key]} onCheckedChange={(checked) => setOpts({ ...opts, [key]: checked })} /></div>;
                })}
              </div>

              <p className="text-xs text-muted-foreground">{mode === "subtitles" ? t.noAudio : ui === "en" ? "BABEL verifies the provider audio, subtitles, and source duration before charging credits." : "يتحقق BABEL من الصوت وملف الترجمة ومدة المصدر قبل خصم الرصيد."}</p>
              <label className="flex items-start gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={consent} disabled={running} onChange={(event) => setConsent(event.target.checked)} />{ui === "en" ? "I have permission to upload this media and use its speakers’ voices. It will be sent to ElevenLabs." : "لدي إذن برفع هذا الملف واستخدام أصوات المتحدثين. سيتم إرساله إلى ElevenLabs."}</label>
              <div className="space-y-3"><Button size="lg" className="h-12 w-full text-base" disabled={!file || running || src === tgt || duration === null || !consent || (mode === "dubbing" && !targetSupportsDubbing)} onClick={() => void run()}><Sparkles className="size-4" />{running ? t.working : mode === "subtitles" ? t.goSubtitles : t.goDubbing}</Button><p className="text-center text-xs text-muted-foreground">{creditCost !== null ? t.cost.replace("{seconds}", String(creditCost)) : !user ? t.signInHint : "\u00a0"}</p>{(running || progress > 0) && <div className="space-y-1.5"><Progress value={progress} /><div className="flex justify-between text-xs text-muted-foreground"><span>{progress >= 100 ? t.done : jobMessage || t.steps[step]}</span><span>{progress >= 100 ? "100%" : ui === "en" ? "In progress" : "قيد المعالجة"}</span></div></div>}</div>
            </div>

            <div className="flex flex-col rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
              <h2 className="mb-4 text-lg font-semibold">{t.preview}</h2>
              <div className="relative grid aspect-video place-items-center overflow-hidden rounded-2xl bg-muted">
                {result?.video ? <video aria-label={result.mode === "dubbing" ? t.video : t.sourceVideo} src={result.video} controls playsInline className="h-full w-full object-contain" /> : <div className="p-6 text-center text-sm text-muted-foreground"><Film className="mx-auto mb-2 size-8 opacity-50" />{t.empty}</div>}
                {videoBuilding && <div className="absolute inset-x-4 bottom-4 rounded-xl bg-background/90 px-3 py-2 text-center text-xs font-medium shadow-sm">{t.loadingVideo}</div>}
              </div>
              {result?.audio && <div className="mt-4 rounded-2xl border p-4"><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.dlv}</p><audio aria-label="Dubbed audio preview" src={result.audio} controls className="w-full" /></div>}
              {result && <div className="mt-4 grid gap-3 sm:grid-cols-3">{result.audio && <Button disabled={downloading} onClick={() => void download("audio")}><Download className="size-4" />{t.dlv}</Button>}<Button disabled={downloading} variant="outline" onClick={() => void download("srt")}><FileText className="size-4" />{t.dls}</Button>{result.video && <Button disabled={downloading} variant="outline" onClick={() => void download("video")}><Video className="size-4" />{t.dld}</Button>}</div>}
              {videoError && <p className="mt-3 text-xs text-muted-foreground">{t.videoError}</p>}
              {jobMessage && <p role="status" className="mt-4 text-sm text-muted-foreground">{jobMessage}</p>}
              {activeId && !running && <Button variant="outline" className="mt-3" onClick={() => { setJobMessage(t.checking); void state.refetch(); }}>{t.checking}</Button>}
              {user && <div className="mt-6 space-y-2"><h3 className="font-medium">{t.recent}</h3>{jobs.error && <p className="text-sm text-muted-foreground">{t.recentError}</p>}{jobs.data?.map((job: { id: string; file_name: string; status: string }) => <Button key={job.id} variant="outline" className="h-auto w-full justify-between gap-2 text-start" disabled={running && activeId !== job.id} onClick={() => void selectJob(job.id)}><span className="min-w-0 truncate">{job.file_name}</span><span className="shrink-0 text-xs">{job.status}</span></Button>)}</div>}
            </div>
          </div>
          <InstallApp ui={ui} />
        </main>
      )}

      <footer className="relative border-t px-4 py-6 text-center text-xs text-muted-foreground"><span className="font-semibold tracking-[0.18em] text-foreground">BABEL</span><span className="mx-2">·</span>{t.footer}</footer>
            <div className="mb-6 flex justify-center">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={updatingApp}
          onClick={() => void handleUpdateApp()}
          className="rounded-full text-xs"
        >
          {updatingApp
            ? (ui === "ar" ? "جارٍ التحديث..." : "Updating...")
            : (ui === "ar" ? "🔄 تحديث التطبيق إلى آخر نسخة" : "🔄 Update App")}
        </Button>
      </div>

      <PricingDialog open={pricingOpen} onOpenChange={setPricingOpen} ui={ui} />
    </div>
  );
}