export interface DemoBeat {
  title: string;
  genre: string;
  bpm: number;
  musicalKey: string;
  mood: string;
  price: number;
  status: "available" | "sold";
  cover: string;
  accent: string;
}

export const demoBeats: DemoBeat[] = [
  {
    title: "Neón Roto",
    genre: "Trap",
    bpm: 142,
    musicalKey: "F# min",
    mood: "Oscuro",
    price: 60,
    status: "available",
    cover: "/covers/neon-roto.webp",
    accent: "#8B5CF6",
  },
  {
    title: "Después de las 2",
    genre: "Reggaetón",
    bpm: 94,
    musicalKey: "D min",
    mood: "Nocturno",
    price: 60,
    status: "available",
    cover: "/covers/despues-de-las-2.webp",
    accent: "#EC4899",
  },
  {
    title: "Distrito 808",
    genre: "Drill",
    bpm: 145,
    musicalKey: "G min",
    mood: "Tenso",
    price: 60,
    status: "available",
    cover: "/covers/distrito-808.webp",
    accent: "#22D3EE",
  },
  {
    title: "Polvo de Vinilo",
    genre: "Boom bap",
    bpm: 88,
    musicalKey: "C min",
    mood: "Crudo",
    price: 60,
    status: "sold",
    cover: "/covers/polvo-de-vinilo.webp",
    accent: "#F59E0B",
  },
];
