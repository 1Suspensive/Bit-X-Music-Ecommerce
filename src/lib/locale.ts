export type Language = "es" | "en";

export function locale(pathname: string) {
  const en = /^\/en(?:\/|$)/.test(pathname);
  const lang: Language = en ? "en" : "es";
  const t = (es: string, english: string) => en ? english : es;
  const href = (path: string) => en ? "/en" + path : path;
  const spanish = en ? pathname.slice(3) || "/" : pathname;
  const english = "/en" + spanish;
  return { en, lang, t, href, spanish, english };
}
