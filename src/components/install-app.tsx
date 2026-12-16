import type { UiLanguage } from "@/hooks/use-ui-language";
import { Smartphone } from "lucide-react";

export function InstallApp({ ui }: { ui: UiLanguage }) {
  return <section className="mt-6 rounded-2xl border bg-card p-5 text-sm"><h2 className="mb-2 flex items-center gap-2 font-semibold"><Smartphone className="size-4" />{ui === "en" ? "Install BABEL on your phone" : "ثبّت BABEL على هاتفك"}</h2><p className="text-muted-foreground">{ui === "en" ? "Open BABEL in your phone’s browser. Android: Chrome menu → Install app or Add to Home screen. iPhone: Safari → Share → Add to Home Screen → Open as Web App. Dubbing requires an internet connection." : "افتح BABEL في متصفح هاتفك. أندرويد: قائمة Chrome ← تثبيت التطبيق أو إضافة إلى الشاشة الرئيسية. آيفون: Safari ← مشاركة ← إضافة إلى الشاشة الرئيسية ← فتح كتطبيق ويب. تتطلب الدبلجة اتصالاً بالإنترنت."}</p></section>;
}
