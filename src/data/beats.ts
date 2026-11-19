export interface Beat {
  slug: string;
  title: string;
  genre: "Reggaetón" | "Trap";
  bpm: number;
  musicalKey: string;
  mood: string;
  price: number;
  status: "available" | "sold" | "reserved" | "draft" | "archived";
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
      "Perreo limpio a 97 BPM en Do menor. El dembow cae justo donde tiene que caer y el bajo sostiene sin invadir. Diseñado para coros directos y verses que fluyen sin pelear con el instrumental.",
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
    preview: "/previews/beat-reggaeton-02.mp3",
    description:
      "Noche cerrada a 92 BPM en Mi mayor. Los sintes abren espacio y la percusión respira lento, dejando hueco para voces que cuentan algo. Ideal para tracks más atmosféricos sin perder el pulso del género.",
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
    preview: "/previews/beat-reggaeton-01.mp3",
    description:
      "Reggaetón romántico en Fa menor a 90 BPM. Arpegios cálidos sobre un dembow suave que deja la puerta abierta para letras íntimas. Un beat para canciones que mezclan calle y sentimiento.",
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
      "Grave y amenazante a 96 BPM en La menor. El 808 empuja desde abajo y las capas atmosféricas generan tensión sin saturar. Para artistas que buscan un sonido callejero con presencia.",
    durationSeconds: 0,
  },
  {
    slug: "beat-reggaeton-05",
    title: "BEAT REGGAETON-05",
    genre: "Reggaetón",
    bpm: 100,
    musicalKey: "A MINOR",
    mood: "Enérgico",
    price: 60,
    status: "available",
    cover: "/covers/beat-reggaeton-05.webp",
    preview: "/previews/beat-reggaeton-04.mp3",
    description:
      "A 100 BPM en La menor, este beat corre sin prisa pero sin freno. La percusión tiene groove y el bajo no suelta. Perfecto para tracks con energía constante y hooks que se quedan pegados.",
    durationSeconds: 0,
  },
  {
    slug: "beat-reggaeton-06",
    title: "BEAT REGGAETON-06",
    genre: "Reggaetón",
    bpm: 89,
    musicalKey: "E MINOR",
    mood: "Relajado",
    price: 60,
    status: "available",
    cover: "/covers/beat-reggaeton-06.webp",
    preview: "/previews/beat-reggaeton-06.mp3",
    description:
      "Bajo y pausado a 89 BPM en Mi menor. El dembow va implícito, no forzado, y deja aire para que las voces hablen con calma. Un beat para historias que necesitan espacio.",
    durationSeconds: 0,
  },
  {
    slug: "beat-reggaeton-07",
    title: "BEAT REGGAETON-07",
    genre: "Reggaetón",
    bpm: 93,
    musicalKey: "C MINOR",
    mood: "Confiado",
    price: 60,
    status: "available",
    cover: "/covers/beat-reggaeton-07.webp",
    preview: "/previews/beat-reggaeton-01.mp3",
    description:
      "Do menor a 93 BPM con un groove que transmite seguridad. Los stabs de teclado marcan el camino y el bajo respeta el silencio. Para artistas que dominan el mic sin levantar la voz.",
    durationSeconds: 0,
  },
  {
    slug: "beat-reggaeton-08",
    title: "BEAT REGGAETON-08",
    genre: "Reggaetón",
    bpm: 97,
    musicalKey: "D MINOR",
    mood: "Urbano",
    price: 60,
    status: "available",
    cover: "/covers/beat-reggaeton-08.webp",
    preview: "/previews/beat-reggaeton-06.mp3",
    description:
      "Re menor a 97 BPM con textura de calle. El dembow es seco y directo, sin adornos innecesarios. Un beat que se siente como un viernes por la noche en la ciudad.",
    durationSeconds: 0,
  },
  {
    slug: "beat-reggaeton-09",
    title: "BEAT REGGAETON-09",
    genre: "Reggaetón",
    bpm: 98,
    musicalKey: "C MINOR",
    mood: "Vibrante",
    price: 60,
    status: "available",
    cover: "/covers/beat-reggaeton-09.webp",
    preview: "/previews/beat-reggaeton-01.mp3",
    description:
      "A 98 BPM en Do menor, este beat vibra con capas de percusión que se acumulan sin colisionar. El bajo mantiene el pulso y los sintes aportan color. Para tracks que necesitan movimiento.",
    durationSeconds: 0,
  },
  {
    slug: "beat-reggaeton-010",
    title: "BEAT REGGAETON-010",
    genre: "Reggaetón",
    bpm: 95,
    musicalKey: "B MINOR",
    mood: "Intenso",
    price: 60,
    status: "available",
    cover: "/covers/beat-reggaeton-010.webp",
    preview: "/previews/beat-reggaeton-04.mp3",
    description:
      "Si menor a 95 BPM con una intensidad que no se apaga. El dembow empuja hacia adelante y las capas de sinte mantienen la presión. Un beat para verses que necesitan fondo que no se rinda.",
    durationSeconds: 0,
  },
  {
    slug: "beat-reggaeton-011",
    title: "BEAT REGGAETON-011",
    genre: "Reggaetón",
    bpm: 90,
    musicalKey: "G# MINOR",
    mood: "Sombrío",
    price: 60,
    status: "available",
    cover: "/covers/beat-reggaeton-011.webp",
    preview: "/previews/beat-reggaeton-06.mp3",
    description:
      "Sol sostenido menor a 90 BPM con un carácter sombrío. Los pads generan profundidad y el bajo camina lento por debajo. Un instrumental para letras que no necesitan mucha luz.",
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
      "Trap a doble tiempo, 170 BPM en Fa mayor. Los hi-hats corren sin piedad y el 808 golpea donde duele. Diseñado para flows rápidos y punchlines que necesitan fondo que no dé tregua.",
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
    preview: "/previews/beat-trap-02.mp3",
    description:
      "Tensión sostenida a 140 BPM en Do menor. El hi-hat no para y el bajo crece con cada compás. Un beat para tracks donde cada palabra pesa y el silencio entre versos también cuenta.",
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
    preview: "/previews/beat-trap-02.mp3",
    description:
      "Re menor a 127 BPM con un ambiente melancólico que contrasta con el pulso del trap. Los pads son lentos y el kick es preciso. Para letras introspectivas que no necesitan gritar para doler.",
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
    preview: "/previews/beat-trap-04.mp3",
    description:
      "Fa menor a 162 BPM, crudo y sin filtros. El hi-hat marca un ritmo irregular y el 808 ocupa todo el espacio grave. Un beat para artistas que no suavizan nada.",
    durationSeconds: 0,
  },
  {
    slug: "beat-trap-05",
    title: "BEAT TRAP-05",
    genre: "Trap",
    bpm: 130,
    musicalKey: "A MINOR",
    mood: "Atmosférico",
    price: 60,
    status: "available",
    cover: "/covers/beat-trap-05.webp",
    preview: "/previews/beat-trap-02.mp3",
    description:
      "La menor a 130 BPM con capas atmosféricas que construyen un fondo amplio. El trap aquí es más ambiente que percusión. Ideal para tracks narrativos con respiración entre frases.",
    durationSeconds: 0,
  },
  {
    slug: "beat-trap-06",
    title: "BEAT TRAP-06",
    genre: "Trap",
    bpm: 138,
    musicalKey: "C MINOR",
    mood: "Directo",
    price: 60,
    status: "available",
    cover: "/covers/beat-trap-06.webp",
    preview: "/previews/beat-trap-01.mp3",
    description:
      "Do menor a 138 BPM con un enfoque directo: kick, snare, hi-hat, nada de relleno. El 808 aparece justo cuando el verso lo necesita. Para flows cortos y contundentes.",
    durationSeconds: 0,
  },
  {
    slug: "beat-trap-07",
    title: "BEAT TRAP-07",
    genre: "Trap",
    bpm: 136,
    musicalKey: "G# MINOR",
    mood: "Fresco",
    price: 60,
    status: "available",
    cover: "/covers/beat-trap-07.webp",
    preview: "/previews/beat-trap-02.mp3",
    description:
      "Sol sostenido menor a 136 BPM con un aire fresco que aleja el trap de lo obvio. Los plucks brillan sobre la percusión y el bajo se mueve con soltura. Para tracks con personalidad propia.",
    durationSeconds: 0,
  },
  {
    slug: "beat-trap-08",
    title: "BEAT TRAP-08",
    genre: "Trap",
    bpm: 152,
    musicalKey: "F MINOR",
    mood: "Pesado",
    price: 60,
    status: "available",
    cover: "/covers/beat-trap-08.webp",
    preview: "/previews/beat-trap-04.mp3",
    description:
      "Fa menor a 152 BPM con un peso que se siente en el pecho. El 808 no pide permiso y el hi-hat castiga cada silencio. Un beat para artistas que bajan duro desde el primer verso.",
    durationSeconds: 0,
  },
  {
    slug: "beat-trap-09",
    title: "BEAT TRAP-09",
    genre: "Trap",
    bpm: 150,
    musicalKey: "B MINOR",
    mood: "Sombrío",
    price: 60,
    status: "available",
    cover: "/covers/beat-trap-09.webp",
    preview: "/previews/beat-trap-02.mp3",
    description:
      "Si menor a 150 BPM con un sombrío que envuelve el trap en niebla. Los sintes generan un fondo denso y el kick aparece sin avisar. Para tracks que se mueven en penumbra.",
    durationSeconds: 0,
  },
  {
    slug: "beat-trap-010",
    title: "BEAT TRAP-010",
    genre: "Trap",
    bpm: 60,
    musicalKey: "C# MINOR",
    mood: "Minimalista",
    price: 60,
    status: "available",
    cover: "/covers/beat-trap-010.webp",
    preview: "/previews/beat-trap-01.mp3",
    description:
      "Do sostenido menor a 60 BPM, minimalista por decisión. Los elementos se recortan y cada golpe tiene propósito. Un beat para letras que ocupan todo el espacio sin competir con el instrumental.",
    durationSeconds: 0,
  },
];

export const genres = ["Reggaetón", "Trap"] as const;

export const moods = [
  "Agresivo",
  "Atmosférico",
  "Confiado",
  "Crudo",
  "Directo",
  "Enérgico",
  "Fiestero",
  "Fresco",
  "Intenso",
  "Melancólico",
  "Minimalista",
  "Nocturno",
  "Oscuro",
  "Pesado",
  "Relajado",
  "Romántico",
  "Sombrío",
  "Tenso",
  "Urbano",
  "Vibrante",
];

export function getGenreSlug(genre: string): string {
  return genre
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

export function getBeatBySlug(slug: string): Beat | undefined {
  return beats.find((beat) => beat.slug === slug);
}

export function getBeatsByGenre(genre: string): Beat[] {
  const normalized = getGenreSlug(genre);
  return beats.filter((beat) => getGenreSlug(beat.genre) === normalized);
}
