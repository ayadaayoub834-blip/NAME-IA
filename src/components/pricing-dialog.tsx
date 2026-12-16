import { Check, Crown, Rocket, Sparkles } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { UiLanguage } from "@/hooks/use-ui-language";
import { cn } from "@/lib/utils";

const COPY = {
  en: {
    title: "More time to speak every language",
    description: "Start free, then choose the monthly allowance that fits your videos.",
    monthly: "/ month",
    oneTime: "one-time allowance",
    seconds: "seconds",
    paymentNote: "Plan checkout is not connected yet. No payment will be taken.",
    popular: "Most popular",
    plans: [
      {
        name: "Free Trial",
        price: "$0",
        seconds: "60 seconds",
        features: ["One-time free allowance", "Video preview", "SRT subtitle download"],
      },
      {
        name: "Pro Plan",
        price: "$19",
        seconds: "1,800 seconds monthly",
        features: ["30 minutes every month", "Voice cloning", "Lip-sync and burned subtitles"],
      },
      {
        name: "Business Plan",
        price: "$49",
        seconds: "12,000 seconds monthly",
        features: ["200 minutes every month", "Everything in Pro", "Higher-volume video workflows"],
      },
    ],
  },
  ar: {
    title: "وقت أطول للتحدث بكل اللغات",
    description: "ابدأ مجانًا، ثم اختر الرصيد الشهري المناسب لفيديوهاتك.",
    monthly: "/ شهريًا",
    oneTime: "رصيد لمرة واحدة",
    seconds: "ثانية",
    paymentNote: "الدفع غير متصل بعد. لن يتم تحصيل أي مبلغ.",
    popular: "الأكثر شعبية",
    plans: [
      {
        name: "التجربة المجانية",
        price: "$0",
        seconds: "60 ثانية",
        features: ["رصيد مجاني لمرة واحدة", "معاينة الفيديو", "تحميل ملف الترجمة SRT"],
      },
      {
        name: "الخطة الاحترافية",
        price: "$19",
        seconds: "1,800 ثانية شهريًا",
        features: ["30 دقيقة كل شهر", "استنساخ الصوت", "مزامنة الشفاه ودمج الترجمة"],
      },
      {
        name: "خطة الأعمال",
        price: "$49",
        seconds: "12,000 ثانية شهريًا",
        features: ["200 دقيقة كل شهر", "كل مزايا الخطة الاحترافية", "معالجة فيديوهات بكميات أكبر"],
      },
    ],
  },
} as const;

export function PricingDialog({
  open,
  onOpenChange,
  ui,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ui: UiLanguage;
}) {
  const t = COPY[ui];
  const icons = [Sparkles, Crown, Rocket];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto p-5 sm:max-w-4xl sm:p-7">
        <DialogHeader className="text-center sm:text-center">
          <DialogTitle className="text-2xl font-extrabold tracking-tight">{t.title}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 pt-2 md:grid-cols-3">
          {t.plans.map((plan, index) => {
            const Icon = icons[index] ?? Sparkles;
            const featured = index === 1;
            return (
              <section
                key={plan.name}
                className={cn(
                  "relative flex flex-col rounded-2xl border bg-card p-5",
                  featured && "border-primary shadow-md",
                )}
              >
                {featured && (
                  <span className="absolute -top-3 start-5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
                    {t.popular}
                  </span>
                )}
                <span className="mb-4 grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
                <h3 className="font-semibold">{plan.name}</h3>
                <div className="mt-3 flex items-end gap-1">
                  <span className="text-3xl font-extrabold tracking-tight">{plan.price}</span>
                  {index > 0 && <span className="pb-1 text-xs text-muted-foreground">{t.monthly}</span>}
                </div>
                <p className="mt-1 text-sm font-medium text-primary">{plan.seconds}</p>
                {index === 0 && <p className="text-xs text-muted-foreground">{t.oneTime}</p>}
                <ul className="mt-5 space-y-3 text-sm">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        <p className="text-center text-xs text-muted-foreground">{t.paymentNote}</p>
      </DialogContent>
    </Dialog>
  );
}
