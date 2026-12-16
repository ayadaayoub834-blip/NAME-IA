import { useEffect, useState } from "react";

export type UiLanguage = "en" | "ar";

export function useUiLanguage() {
  const [ui, setUi] = useState<UiLanguage>("en");

  useEffect(() => {
    if (document.documentElement.lang === "ar") setUi("ar");
  }, []);

  useEffect(() => {
    document.documentElement.dir = ui === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = ui;
  }, [ui]);

  return { ui, setUi };
}
