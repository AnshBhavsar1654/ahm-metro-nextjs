import { createRoot } from "react-dom/client"
import { I18nProvider } from "@/i18n"
import { LANGUAGE_KEY, pickLanguage } from "@/i18n/languages"
import { ThemeProvider } from "@/lib/theme"
import OfflineMetro from "./OfflineMetro"
import "@/app/globals.css"

let savedLanguage: string | undefined
try {
  savedLanguage = localStorage.getItem(LANGUAGE_KEY) ?? undefined
} catch {
  // The planner can still open when preferences are unavailable.
}

createRoot(document.getElementById("offline-root")!).render(
  <ThemeProvider initialTheme={null}>
    <I18nProvider initialLang={pickLanguage(savedLanguage, navigator.language)}>
      <OfflineMetro />
    </I18nProvider>
  </ThemeProvider>,
)
