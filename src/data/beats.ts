import type { ImageMetadata } from "astro";
import coverDespues from "../assets/covers/despues-de-las-2.webp";
import coverDistrito from "../assets/covers/distrito-808.webp";
import coverNeon from "../assets/covers/neon-roto.webp";
import coverPolvo from "../assets/covers/polvo-de-vinilo.webp";

export interface DemoBeat {
  title: string;
  genre: string;
  bpm: number;
  musicalKey: string;
  mood: string;
  price: number;
  status: "available" | "sold";
  cover: ImageMetadata;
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
    cover: coverNeon,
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
    cover: coverDespues,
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
    cover: coverDistrito,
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
    cover: coverPolvo,
    accent: "#F59E0B",
  },
];
