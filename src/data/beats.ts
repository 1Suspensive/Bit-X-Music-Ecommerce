export type BeatStatus =
  | "draft"
  | "available"
  | "reserved"
  | "sold"
  | "archived";

export interface Beat {
  id: number;
  slug: string;
  title: string;
  genre: string;
  genreSlug: string;
  bpm: number;
  musicalKey: string;
  mood: string;
  tags: string[];
  price: number;
  status: BeatStatus;
  cover: string;
  preview: string;
  waveform: string;
  privateWav: string;
  privatePackage: string;
  description: string;
  durationSeconds: number;
  accentColor: string;
  samplesCleared: boolean;
  checkoutConfigured?: boolean;
}

export interface Genre {
  id: number;
  slug: string;
  name: string;
  description: string;
  accentColor: string;
}

type FallbackRow = [
  slug: string,
  title: string,
  genre: "Reggaetón" | "Trap",
  bpm: number,
  key: string,
  mood: string,
  description: string,
];

const fallbackRows: FallbackRow[] = [
  ["beat-reggaeton-01", "BEAT REGGAETON-01", "Reggaetón", 97, "C MINOR", "Fiestero", "Perreo limpio a 97 BPM en Do menor. El dembow cae justo donde tiene que caer y el bajo sostiene sin invadir."],
  ["beat-reggaeton-02", "BEAT REGGAETON-02", "Reggaetón", 92, "E MAJOR", "Nocturno", "Noche cerrada a 92 BPM en Mi mayor. Los sintes abren espacio y la percusión respira lento."],
  ["beat-reggaeton-03", "BEAT REGGAETON-03", "Reggaetón", 90, "F MINOR", "Romántico", "Reggaetón romántico en Fa menor a 90 BPM. Arpegios cálidos sobre un dembow suave."],
  ["beat-reggaeton-04", "BEAT REGGAETON-04", "Reggaetón", 96, "A MINOR", "Oscuro", "Grave y amenazante a 96 BPM en La menor. El 808 empuja desde abajo y las capas atmosféricas generan tensión."],
  ["beat-reggaeton-05", "BEAT REGGAETON-05", "Reggaetón", 100, "A MINOR", "Enérgico", "A 100 BPM en La menor, este beat corre sin prisa pero sin freno. La percusión tiene groove y el bajo no suelta."],
  ["beat-reggaeton-06", "BEAT REGGAETON-06", "Reggaetón", 89, "E MINOR", "Relajado", "Bajo y pausado a 89 BPM en Mi menor. El dembow va implícito, no forzado, y deja aire para las voces."],
  ["beat-reggaeton-07", "BEAT REGGAETON-07", "Reggaetón", 93, "C MINOR", "Confiado", "Do menor a 93 BPM con un groove que transmite seguridad. Los stabs de teclado marcan el camino."],
  ["beat-reggaeton-08", "BEAT REGGAETON-08", "Reggaetón", 97, "D MINOR", "Urbano", "Re menor a 97 BPM con textura de calle. El dembow es seco y directo, sin adornos innecesarios."],
  ["beat-reggaeton-09", "BEAT REGGAETON-09", "Reggaetón", 98, "C MINOR", "Vibrante", "A 98 BPM en Do menor, este beat vibra con capas de percusión que se acumulan sin colisionar."],
  ["beat-reggaeton-010", "BEAT REGGAETON-010", "Reggaetón", 95, "B MINOR", "Intenso", "Si menor a 95 BPM con una intensidad que no se apaga. El dembow empuja hacia adelante."],
  ["beat-reggaeton-011", "BEAT REGGAETON-011", "Reggaetón", 90, "G# MINOR", "Sombrío", "Sol sostenido menor a 90 BPM con un carácter sombrío. Los pads generan profundidad y el bajo camina lento."],
  ["beat-trap-01", "BEAT TRAP-01", "Trap", 170, "F MAJOR", "Agresivo", "Trap a doble tiempo, 170 BPM en Fa mayor. Los hi-hats corren sin piedad y el 808 golpea donde duele."],
  ["beat-trap-02", "BEAT TRAP-02", "Trap", 140, "C MINOR", "Tenso", "Tensión sostenida a 140 BPM en Do menor. El hi-hat no para y el bajo crece con cada compás."],
  ["beat-trap-03", "BEAT TRAP-03", "Trap", 127, "D MINOR", "Melancólico", "Re menor a 127 BPM con un ambiente melancólico que contrasta con el pulso del trap."],
  ["beat-trap-04", "BEAT TRAP-04", "Trap", 162, "F MINOR", "Crudo", "Fa menor a 162 BPM, crudo y sin filtros. El hi-hat marca un ritmo irregular y el 808 ocupa todo el espacio grave."],
  ["beat-trap-05", "BEAT TRAP-05", "Trap", 130, "A MINOR", "Atmosférico", "La menor a 130 BPM con capas atmosféricas que construyen un fondo amplio."],
  ["beat-trap-06", "BEAT TRAP-06", "Trap", 138, "C MINOR", "Directo", "Do menor a 138 BPM con un enfoque directo: kick, snare, hi-hat, nada de relleno."],
  ["beat-trap-07", "BEAT TRAP-07", "Trap", 136, "G# MINOR", "Fresco", "Sol sostenido menor a 136 BPM con un aire fresco que aleja el trap de lo obvio."],
  ["beat-trap-08", "BEAT TRAP-08", "Trap", 152, "F MINOR", "Pesado", "Fa menor a 152 BPM con un peso que se siente en el pecho. El 808 no pide permiso."],
  ["beat-trap-09", "BEAT TRAP-09", "Trap", 150, "B MINOR", "Sombrío", "Si menor a 150 BPM con un sombrío que envuelve el trap en niebla."],
  ["beat-trap-010", "BEAT TRAP-010", "Trap", 60, "C# MINOR", "Minimalista", "Do sostenido menor a 60 BPM, minimalista por decisión. Cada golpe tiene propósito."],
];

const previewFor = (slug: string): string => {
  if (slug.startsWith("beat-trap")) {
    const n = slug.endsWith("01") || slug.endsWith("010") ? "01" : "02";
    return `/previews/beat-trap-${n}.mp3`;
  }
  const n = slug.endsWith("02")
    ? "02"
    : slug.endsWith("04")
      ? "04"
      : slug.endsWith("06")
        ? "06"
        : "01";
  return `/previews/beat-reggaeton-${n}.mp3`;
};

export const beats: Beat[] = fallbackRows.map(
  ([slug, title, genre, bpm, musicalKey, mood, description], index) => ({
    id: index + 1,
    slug,
    title,
    genre,
    genreSlug: getGenreSlug(genre),
    bpm,
    musicalKey,
    mood,
    tags: [],
    price: 60,
    status: "available",
    cover: `/covers/${slug}.webp`,
    preview: previewFor(slug),
    waveform: "",
    privateWav: "",
    privatePackage: "",
    description,
    durationSeconds: 0,
    accentColor: genre === "Trap" ? "#8B5CF6" : "#EC4899",
    samplesCleared: true,
  }),
);

export function getGenreSlug(genre: string): string {
  return genre
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}
