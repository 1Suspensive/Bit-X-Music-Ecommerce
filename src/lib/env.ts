const viteEnv = (() => {
  try {
    return import.meta.env as Record<string, string | undefined>;
  } catch {
    return {} as Record<string, string | undefined>;
  }
})();

export function readEnv(key: string): string | undefined {
  const fromVite = viteEnv?.[key];
  if (typeof fromVite === "string" && fromVite.length > 0) return fromVite;
  const fromProcess = process.env[key];
  if (typeof fromProcess === "string" && fromProcess.length > 0) {
    return fromProcess;
  }
  return undefined;
}
