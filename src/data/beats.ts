export interface Beat {
  slug: string;
  title: string;
  genre: "Reggaetón" | "Trap";
  bpm: number;
  musicalKey: string;
  mood: string;
  price: number;
  status: "available" | "sold" | "reserved";
  cover: string;
  preview: string;
  description: string;
  durationSeconds: number;
}

export const beats: Beat[] = [
  {
    slug: "beat-reggaeton-01",
    title: "BEAT REGGAETON-01",
    genre: "Reggaetón",
    bpm: 97,
    musicalKey: "C MINOR",
    mood: "Fiestero",
    price: 60,
    status: "available",
    cover: "/covers/beat-reggaeton-01.webp",
    preview: "/previews/beat-reggaeton-01.mp3",
    description:
      "Groove de reggaetón con bass profundo y percusión marcada. Ideal para coros pegajosos y flow directo.",
    durationSeconds: 0,
  },
  {
    slug: "beat-reggaeton-02",
    title: "BEAT REGGAETON-02",
    genre: "Reggaetón",
    bpm: 92,
    musicalKey: "E MAJOR",
    mood: "Nocturno",
    price: 60,
    status: "available",
    cover: "/covers/beat-reggaeton-02.webp",
    preview: "/previews/beat-reggaeton-01.mp3",
    description:
      "Ambiente nocturno con sintes suaves y tambores secos. Perfecto para melodías cantadas y-hooks memorables.",
    durationSeconds: 0,
  },
  {
    slug: "beat-reggaeton-03",
    title: "BEAT REGGAETON-03",
    genre: "Reggaetón",
    bpm: 90,
    musicalKey: "F MINOR",
    mood: "Romántico",
    price: 60,
    status: "available",
    cover: "/covers/beat-reggaeton-03.webp",
    preview: "/previews/beat-reggaeton-04.mp3",
    description:
      "Romántico y urbano, con arpegios cálidos y un bajo envolvente. Diseñado para baladas urbanas.",
    durationSeconds: 0,
  },
  {
    slug: "beat-reggaeton-04",
    title: "BEAT REGGAETON-04",
    genre: "Reggaetón",
    bpm: 96,
    musicalKey: "A MINOR",
    mood: "Oscuro",
    price: 60,
    status: "available",
    cover: "/covers/beat-reggaeton-04.webp",
    preview: "/previews/beat-reggaeton-04.mp3",
    description:
      "Oscuro y envolvente, con un bombo pesado y capas atmosféricas. Ideal para narrativas urbanas intensas.",
    durationSeconds: 0,
  },
  {
    slug: "beat-trap-01",
    title: "BEAT TRAP-01",
    genre: "Trap",
    bpm: 170,
    musicalKey: "F MAJOR",
    mood: "Agresivo",
    price: 60,
    status: "available",
    cover: "/covers/beat-trap-01.webp",
    preview: "/previews/beat-trap-01.mp3",
    description:
      "Trap agresivo con hi-hats rápidos y 808 profundos. Ideal para versos rápidos y flow marcado.",
    durationSeconds: 0,
  },
  {
    slug: "beat-trap-02",
    title: "BEAT TRAP-02",
    genre: "Trap",
    bpm: 140,
    musicalKey: "C MINOR",
    mood: "Tenso",
    price: 60,
    status: "available",
    cover: "/covers/beat-trap-02.webp",
    preview: "/previews/beat-trap-01.mp3",
    description:
      "Tensión constante con percusión sincopada y un bajo que empuja. Perfecto para punchlines.",
    durationSeconds: 0,
  },
  {
    slug: "beat-trap-03",
    title: "BEAT TRAP-03",
    genre: "Trap",
    bpm: 127,
    musicalKey: "D MINOR",
    mood: "Melancólico",
    price: 60,
    status: "available",
    cover: "/covers/beat-trap-03.webp",
    preview: "/previews/beat-trap-01.mp3",
    description:
      "Melancólico con pads suaves y un pulso firme. Ideal para letras introspectivas con punch.",
    durationSeconds: 0,
  },
  {
    slug: "beat-trap-04",
    title: "BEAT TRAP-04",
    genre: "Trap",
    bpm: 162,
    musicalKey: "F MINOR",
    mood: "Crudo",
    price: 60,
    status: "available",
    cover: "/covers/beat-trap-04.webp",
    preview: "/previews/beat-trap-01.mp3",
    description:
      "Crudo, directo y con energía constante. Un beat diseñado paraflows rápidos y agresivos.",
    durationSeconds: 0,
  },
];

export const genres = ["Reggaetón", "Trap"] as const;

export const moods = [
  "Fiestero",
  "Nocturno",
  "Romántico",
  "Oscuro",
  "Agresivo",
  "Tenso",
  "Melancólico",
  "Crudo",
];

export function getBeatBySlug(slug: string): Beat | undefined {
  return beats.find((beat) => beat.slug === slug);
}

export function getBeatsByGenre(genre: string): Beat[] {
  return beats.filter(
    (beat) => beat.genre.toLowerCase() === genre.toLowerCase(),
  );
}
