import type { Beat } from "./beats";

const descriptions = new Map<string, string>([
  ["Perreo limpio a 97 BPM en Do menor. El dembow cae justo donde tiene que caer y el bajo sostiene sin invadir. Diseñado para coros directos y verses que fluyen sin pelear con el instrumental.",
    "Clean perreo at 97 BPM in C minor. The dembow lands right on time, with bass that supports the groove without getting in the way. Built for direct hooks and verses that flow over the instrumental."],
  ["Noche cerrada a 92 BPM en Mi mayor. Los sintes abren espacio y la percusión respira lento, dejando hueco para voces que cuentan algo. Ideal para tracks más atmosféricos sin perder el pulso del género.",
    "Late-night vibes at 92 BPM in E major. Open synths and unhurried percussion leave space for storytelling vocals. Ideal for atmospheric tracks that keep the pulse of reggaeton."],
  ["Reggaetón romántico en Fa menor a 90 BPM. Arpegios cálidos sobre un dembow suave que deja la puerta abierta para letras íntimas. Un beat para canciones que mezclan calle y sentimiento.",
    "Romantic reggaeton in F minor at 90 BPM. Warm arpeggios over a gentle dembow leave room for intimate lyrics. Made for songs that mix street energy with feeling."],
  ["Grave y amenazante a 96 BPM en La menor. El 808 empuja desde abajo y las capas atmosféricas generan tensión sin saturar. Para artistas que buscan un sonido callejero con presencia.",
    "Low and ominous at 96 BPM in A minor. The 808 pushes from below while atmospheric layers build tension without crowding the mix. A street sound with real presence."],
  ["A 100 BPM en La menor, este beat corre sin prisa pero sin freno. La percusión tiene groove y el bajo no suelta. Perfecto para tracks con energía constante y hooks que se quedan pegados.",
    "At 100 BPM in A minor, this beat moves steadily with a strong groove and relentless bass. Perfect for tracks with constant energy and catchy hooks."],
  ["Bajo y pausado a 89 BPM en Mi menor. El dembow va implícito, no forzado, y deja aire para que las voces hablen con calma. Un beat para historias que necesitan espacio.",
    "Low and laid-back at 89 BPM in E minor. A subtle dembow gives the vocals room to breathe. A beat for stories that need space."],
  ["Do menor a 93 BPM con un groove que transmite seguridad. Los stabs de teclado marcan el camino y el bajo respeta el silencio. Para artistas que dominan el mic sin levantar la voz.",
    "A confident groove in C minor at 93 BPM. Keyboard stabs lead the way and the bass leaves room for silence. For artists who own the mic without raising their voice."],
  ["Re menor a 97 BPM con textura de calle. El dembow es seco y directo, sin adornos innecesarios. Un beat que se siente como un viernes por la noche en la ciudad.",
    "D minor at 97 BPM with a street feel. A dry, direct dembow with no extra flourishes. Friday night in the city, in a beat."],
  ["A 98 BPM en Do menor, este beat vibra con capas de percusión que se acumulan sin colisionar. El bajo mantiene el pulso y los sintes aportan color. Para tracks que necesitan movimiento.",
    "At 98 BPM in C minor, layers of percussion weave together. The bass keeps the pulse and synths add color. For tracks that need movement."],
  ["Si menor a 95 BPM con una intensidad que no se apaga. El dembow empuja hacia adelante y las capas de sinte mantienen la presión. Un beat para verses que necesitan fondo que no se rinda.",
    "B minor at 95 BPM with sustained intensity. The dembow drives forward and layers of synths keep the pressure on. A relentless backdrop for your verses."],
  ["Sol sostenido menor a 90 BPM con un carácter sombrío. Los pads generan profundidad y el bajo camina lento por debajo. Un instrumental para letras que no necesitan mucha luz.",
    "G-sharp minor at 90 BPM with a dark edge. Deep pads and a slow bassline set the scene for lyrics that work best in low light."],
  ["Trap a doble tiempo, 170 BPM en Fa mayor. Los hi-hats corren sin piedad y el 808 golpea donde duele. Diseñado para flows rápidos y punchlines que necesitan fondo que no dé tregua.",
    "Double-time trap at 170 BPM in F major. The hi-hats race and the 808 hits hard. Built for rapid flows and punchlines that need a relentless backing."],
  ["Tensión sostenida a 140 BPM en Do menor. El hi-hat no para y el bajo crece con cada compás. Un beat para tracks donde cada palabra pesa y el silencio entre versos también cuenta.",
    "Constant tension at 140 BPM in C minor. The hi-hat never stops and the bass builds with every bar. For tracks where every word and every pause matters."],
  ["Re menor a 127 BPM con un ambiente melancólico que contrasta con el pulso del trap. Los pads son lentos y el kick es preciso. Para letras introspectivas que no necesitan gritar para doler.",
    "D minor at 127 BPM. A melancholy atmosphere contrasts with the trap pulse. Slow pads and a precise kick leave space for introspective lyrics."],
  ["Fa menor a 162 BPM, crudo y sin filtros. El hi-hat marca un ritmo irregular y el 808 ocupa todo el espacio grave. Un beat para artistas que no suavizan nada.",
    "Raw, unfiltered F minor at 162 BPM. An irregular hi-hat pattern and a dominant 808 fill the low end. A beat for artists who pull no punches."],
  ["La menor a 130 BPM con capas atmosféricas que construyen un fondo amplio. El trap aquí es más ambiente que percusión. Ideal para tracks narrativos con respiración entre frases.",
    "A minor at 130 BPM with layers of atmosphere. This trap beat leans into ambience, leaving space for storytelling and breath between lines."],
  ["Do menor a 138 BPM con un enfoque directo: kick, snare, hi-hat, nada de relleno. El 808 aparece justo cuando el verso lo necesita. Para flows cortos y contundentes.",
    "C minor at 138 BPM. A direct mix of kick, snare and hi-hat with the 808 arriving just when the verse needs it. Built for short, punchy flows."],
  ["Sol sostenido menor a 136 BPM con un aire fresco que aleja el trap de lo obvio. Los plucks brillan sobre la percusión y el bajo se mueve con soltura. Para tracks con personalidad propia.",
    "G-sharp minor at 136 BPM with a fresh take on trap. Bright plucks rise above the percussion and the bass moves freely. For tracks with a distinct personality."],
  ["Fa menor a 152 BPM con un peso que se siente en el pecho. El 808 no pide permiso y el hi-hat castiga cada silencio. Un beat para artistas que bajan duro desde el primer verso.",
    "F minor at 152 BPM with a weight you can feel in your chest. A forceful 808 and sharp hi-hats fill the pauses. Made for a hard first verse."],
  ["Si menor a 150 BPM con un sombrío que envuelve el trap en niebla. Los sintes generan un fondo denso y el kick aparece sin avisar. Para tracks que se mueven en penumbra.",
    "B minor at 150 BPM, with a dark atmosphere that wraps the trap rhythm in fog. Dense synths and a sudden kick give the track its shadowy feel."],
  ["Do sostenido menor a 60 BPM, minimalista por decisión. Los elementos se recortan y cada golpe tiene propósito. Un beat para letras que ocupan todo el espacio sin competir con el instrumental.",
    "C-sharp minor at 60 BPM. Deliberately minimal, with every hit serving a purpose. For lyrics that fill the space without competing with the beat."],
  ["Audio sintético de cuatro segundos para validar la integración de Gumroad.",
    "Four seconds of synthetic audio for testing the Gumroad integration."],
]);

const moods = new Map<string, string>([
  ["Fiestero", "Party"],
  ["Nocturno", "Late night"],
  ["Romántico", "Romantic"],
  ["Oscuro", "Dark"],
  ["Enérgico", "Energetic"],
  ["Relajado", "Chill"],
  ["Confiado", "Confident"],
  ["Urbano", "Urban"],
  ["Vibrante", "Vibrant"],
  ["Intenso", "Intense"],
  ["Sombrío", "Moody"],
  ["Agresivo", "Aggressive"],
  ["Tenso", "Tense"],
  ["Melancólico", "Melancholic"],
  ["Crudo", "Raw"],
  ["Atmosférico", "Atmospheric"],
  ["Directo", "Direct"],
  ["Fresco", "Fresh"],
  ["Pesado", "Heavy"],
  ["Minimalista", "Minimalist"],
]);

export function beatMood(mood: string, en: boolean) {
  return en ? moods.get(mood) ?? mood : mood;
}

export function beatKey(key: string, en: boolean) {
  return en ? key.replace(/menor/i, "minor").replace(/mayor/i, "major") : key;
}

export function beatDescription(beat: Beat, en: boolean) {
  if (!en) return beat.description;
  const translated = descriptions.get(beat.description);
  if (translated) return translated;
  // The local fallback catalog uses the first sentence of each listing.
  for (const [original, english] of descriptions) {
    if (beat.description && original.startsWith(beat.description)) {
      return english.split(". ").slice(0, beat.description.split(". ").length).join(". ");
    }
  }
  return beat.description;
}
