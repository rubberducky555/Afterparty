/** Appearance: dark by default; light is `data-theme="light"` on <html>, remembered on this device. */
export type Theme = "dark" | "light";

const THEME_KEY = "afterparty-theme";

/** The browser bar colour: the top of the sky in dark, the frosty ground in light. */
export const THEME_COLOR: Record<Theme, string> = { dark: "#0a1226", light: "#f3f6fa" };

function applyThemeColor(theme: Theme): void {
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", THEME_COLOR[theme]));
}

/** Runs inline in the root layout before the first paint, so light mode never flashes dark. */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="light"){document.documentElement.dataset.theme="light";document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content","${THEME_COLOR.light}")})}}catch(e){}`;

const listeners = new Set<() => void>();

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function setTheme(theme: Theme): void {
  if (theme === "light") document.documentElement.dataset.theme = "light";
  else delete document.documentElement.dataset.theme;
  applyThemeColor(theme);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* storage blocked: the choice lasts until the page is reloaded */
  }
  listeners.forEach((l) => l());
}
