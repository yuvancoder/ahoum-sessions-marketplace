import { Bell, Flower2, Moon, Music, Orbit, Sparkles, Sun, Sunrise, Leaf } from "lucide-react";

/** Icon + gradient per category, used for cards without a cover image. */
export const CATEGORY_VISUALS = {
  meditation: { icon: Moon, gradient: "from-plum-500 to-ink", tint: "bg-plum-100 text-plum-700" },
  breathwork: { icon: Sun, gradient: "from-saffron-400 to-saffron-600", tint: "bg-saffron-50 text-saffron-600" },
  sound_healing: { icon: Music, gradient: "from-indigo-500 to-plum-700", tint: "bg-indigo-50 text-indigo-700" },
  yoga: { icon: Leaf, gradient: "from-sage-500 to-sage-700", tint: "bg-sage-50 text-sage-700" },
  astrology: { icon: Orbit, gradient: "from-indigo-700 to-ink", tint: "bg-indigo-50 text-indigo-700" },
  energy_healing: { icon: Sparkles, gradient: "from-amber-400 to-rose-500", tint: "bg-amber-50 text-amber-700" },
  tarot: { icon: Flower2, gradient: "from-plum-700 to-rose-700", tint: "bg-rose-50 text-rose-700" },
  retreat: { icon: Sunrise, gradient: "from-emerald-600 to-sage-700", tint: "bg-emerald-50 text-emerald-700" },
  workshop: { icon: Bell, gradient: "from-ink-soft to-plum-700", tint: "bg-sand-100 text-ink-soft" },
};

export const categoryVisual = (value) => CATEGORY_VISUALS[value] || CATEGORY_VISUALS.workshop;
