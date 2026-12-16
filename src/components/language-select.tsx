import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LANGUAGES, getLanguage } from "@/lib/languages";
import { cn } from "@/lib/utils";

type LanguageSelectProps = {
  value: string;
  onChange: (code: string) => void;
  ui: "en" | "ar";
  label: string;
  allowAutoDetect?: boolean;
};

const COPY = {
  en: {
    search: "Search languages…",
    empty: "No language found.",
    dubbing: "Dubbing & Subtitles",
    subtitles: "Subtitles Only",
    auto: "Auto-Detect Language",
  },
  ar: {
    search: "ابحث عن اللغات…",
    empty: "لم يتم العثور على لغة.",
    dubbing: "دبلجة وترجمة",
    subtitles: "ترجمة فقط",
    auto: "تحديد تلقائي للغة",
  },
};

export function LanguageSelect({ value, onChange, ui, label, allowAutoDetect = false }: LanguageSelectProps) {
  const [open, setOpen] = useState(false);
  const t = COPY[ui];
  const selected = getLanguage(value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={label}
          className="w-full justify-between gap-2 font-normal"
        >
          <span className="truncate">{value === "auto" ? t.auto : selected?.[ui] ?? value}</span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-72 max-w-[calc(100vw-2rem)] p-0"
      >
        <Command>
          <CommandInput placeholder={t.search} aria-label={t.search} />
          <CommandList className="max-h-80">
            <CommandEmpty>{t.empty}</CommandEmpty>
            {allowAutoDetect && (
              <CommandItem
                value="auto"
                keywords={["auto", "detect", "language", "تحديد", "تلقائي"]}
                onSelect={() => {
                  onChange("auto");
                  setOpen(false);
                }}
                className="flex items-center justify-between px-3 py-3"
              >
                <span className="font-medium">{t.auto}</span>
                <Check className={cn("size-4", value === "auto" ? "opacity-100" : "opacity-0")} />
              </CommandItem>
            )}
            {LANGUAGES.map((language) => (
              <CommandItem
                key={language.code}
                value={language.code}
                keywords={[language.en, language.ar]}
                onSelect={(code) => {
                  onChange(code);
                  setOpen(false);
                }}
                className="flex-col items-stretch gap-1.5 px-3 py-2.5"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-medium">{language[ui]}</span>
                  <Check className={cn("size-4", value === language.code ? "opacity-100" : "opacity-0")} />
                </span>
                <Badge
                  variant={language.supportsDubbing ? "secondary" : "outline"}
                  className="w-fit px-2 py-0 text-[10px] font-medium"
                >
                  {language.supportsDubbing ? t.dubbing : t.subtitles}
                </Badge>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
