import type { PromptTemplate, SamplePhoto } from "../types";

export const SAMPLE_PHOTOS: SamplePhoto[] = [
  {
    id: "barista",
    title: "Tuangan Kopi Pagi",
    category: "Kafe & Produk",
    src: "/src/assets/images/sample_barista_pour_1797994845872.jpg",
    suggestedDuration: 10,
    defaultPrompt:
      "Slow handheld push-in as velvety steamed milk pours continuously into the ceramic cup, forming delicate latte art while wisps of warm steam drift upward through morning window light. Subtle café ambiance, gentle espresso machine hiss, soft acoustic guitar in the background.",
  },
  {
    id: "coastal",
    title: "Jalan Pesisir Senja",
    category: "Pemandangan",
    src: "/src/assets/images/sample_coastal_road_1797994845552.jpg",
    suggestedDuration: 12,
    defaultPrompt:
      "Smooth aerial drone tilt-forward gliding over the winding coastal cliff road at golden hour as turquoise waves gently break along the rocks and palm fronds sway in the sea breeze. Calm ocean surf audio and soft warm wind.",
  },
  {
    id: "lanterns",
    title: "Lorong Lentera Hujan",
    category: "Suasana Malam",
    src: "/src/assets/images/sample_street_lanterns_1797994847596.jpg",
    suggestedDuration: 10,
    defaultPrompt:
      "Slow dolly forward along the quiet rain-slicked alley as warm amber paper lanterns sway gently in the breeze and reflections shimmer on the wet cobblestones. A pedestrian with an umbrella walks steadily into the distance. Soft evening drizzle and distant city murmur.",
  },
  {
    id: "fashion",
    title: "Potret Linen Senja",
    category: "Fesyen & Potret",
    src: "/src/assets/images/sample_fashion_editorial_1797994847995.jpg",
    suggestedDuration: 8,
    defaultPrompt:
      "Subtle 50mm gimbal arc around the woman standing beneath the stone archway as a warm afternoon breeze lifts the flowing ivory linen dress and her hair moves naturally. She turns slightly toward the sunlight with a calm smile. Natural wind and soft distant birdsong.",
  },
];

export const PROMPT_TEMPLATES: PromptTemplate[] = [
  {
    id: "tpl-product-push",
    title: "Sorotan Produk Sinematik",
    category: "Kafe & Produk",
    duration: 8,
    prompt:
      "Smooth slow push-in toward the subject on the foreground surface while soft natural light shifts subtly across textures. Delicate ambient steam or dust motes drift gently in the air. Quiet studio room tone and soft warm acoustic underscore.",
    tip: "Sesuai untuk video produk TikTok Shop, kopi, wangian atau makanan.",
  },
  {
    id: "tpl-drone-glide",
    title: "Drone Terbang Perlahan",
    category: "Pemandangan",
    duration: 12,
    prompt:
      "Steady aerial drone drift moving slowly forward and slightly upward, revealing sweeping depth across the landscape at golden hour. Leaves and water move organically in the breeze. Natural wind and distant ambient nature sounds.",
    tip: "Paling baik untuk gambar pemandangan luas dengan langit dan ufuk jelas.",
  },
  {
    id: "tpl-street-walk",
    title: "Langkah Kamera Jalanan",
    category: "Suasana Malam",
    duration: 10,
    prompt:
      "Cinematic gimbal tracking shot moving steadily forward through the street scene, warm lantern light shimmering softly across damp surfaces while distant figures continue walking naturally. Light rain ambience and soft muffled footsteps.",
    tip: "Menghidupkan pantulan air, lampu jalan dan suasana malam tanpa herotan.",
  },
  {
    id: "tpl-fashion-breeze",
    title: "Potret Angin Lembut",
    category: "Fesyen & Potret",
    duration: 9,
    prompt:
      "Gentle slow-motion camera arc around the subject as a soft breeze lifts fabric folds and hair naturally. Warm directional sunlight flickers faintly through nearby foliage. Subtle outdoor breeze and warm cinematic music bed.",
    tip: "Elakkan arahkan pergerakan muka drastik supaya identiti subjek kekal konsisten.",
  },
  {
    id: "tpl-dialogue-close",
    title: "Klip Bercakap & Dialog",
    category: "Dialog & Audio",
    duration: 15,
    prompt:
      "Natural medium close-up with slight handheld breathing motion as the subject smiles warmly and says, \"Selamat datang, inilah kisah di sebalik karya kami.\" Clear natural voice, gentle room acoustics, soft ambient background music.",
    tip: "Muse Video 2.0 menyokong dialog terus jika ditulis dalam tanda petik.",
  },
  {
    id: "tpl-unbox-reveal",
    title: "Dedahan Dramatik 15 Saat",
    category: "Kafe & Produk",
    duration: 15,
    prompt:
      "Controlled vertical crane tilt down from moody rim-lit background to reveal the full hero subject in sharp focus. Soft lens shimmer glides along metallic and matte edges before holding steady on the final frame. Deep subtle whoosh and clean ambient finish.",
    tip: "Gunakan 12–15 saat untuk dedahan perlahan yang berakhir dengan bingkai tenang.",
  },
];
