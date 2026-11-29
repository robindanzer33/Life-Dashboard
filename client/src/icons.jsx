// Alle Symbole der App – einheitlich im Stil der Navigationsleiste (lucide, runde Linien).
import {
  Home, Sparkles, ShoppingBag, Briefcase, Plane, Gift, Heart, Dumbbell, BookOpen, Wrench, PawPrint, Car, Leaf, Star, Music, ListChecks, Apple, Baby,
  Carrot, Milk, Croissant, Package, CupSoda, SprayCan,
  UtensilsCrossed, Soup, Salad, Pizza, Sandwich, Fish, Egg, CakeSlice, CookingPot, Beef, Coffee, Drumstick, Wheat,
} from 'lucide-react';

export const LIST_ICONS = {
  home: Home, sparkles: Sparkles, bag: ShoppingBag, work: Briefcase, plane: Plane, gift: Gift, heart: Heart, sport: Dumbbell,
  book: BookOpen, tools: Wrench, paw: PawPrint, car: Car, leaf: Leaf, star: Star, music: Music, baby: Baby, apple: Apple, list: ListChecks,
};
export function ListIcon({ name, size = 18 }) {
  const C = LIST_ICONS[name] || ListChecks;
  return <C size={size} strokeWidth={2.5} />;
}

export const CAT_ICON = {
  'Obst & Gemüse': Carrot, 'Kühlregal': Milk, 'Brot & Backen': Croissant, 'Vorrat': Package,
  'Gewürze': Leaf, 'Getränke': CupSoda, 'Haushalt': SprayCan, 'Sonstiges': ShoppingBag,
};
export const CAT_ORDER = Object.keys(CAT_ICON);
export function CatIcon({ cat, size = 18 }) {
  const C = CAT_ICON[cat] || ShoppingBag;
  return <span className="cat-ico"><C size={size} strokeWidth={2.5} /></span>;
}

const FOOD_KEYS = [
  [/suppe|eintopf|ramen|udon/i, Soup], [/salat|bowl/i, Salad], [/pizza|flammkuchen/i, Pizza], [/sandwich|toast|brot|wrap/i, Sandwich],
  [/lachs|fisch|thunfisch|garnele|sushi/i, Fish], [/\bei\b|eier|omelett|shakshuka|frühstück/i, Egg], [/kuchen|torte|cake|muffin|dessert/i, CakeSlice],
  [/curry|dal|chili|gulasch|auflauf|pasta|nudel|spaghetti|risotto|gnocchi/i, CookingPot], [/steak|rind|burger|hack/i, Beef],
  [/hähnchen|huhn|chicken|pute/i, Drumstick], [/kaffee|latte/i, Coffee], [/pfannkuchen|pancake|waffel|porridge|müsli/i, Wheat],
];
export const foodIcon = (title = '') => FOOD_KEYS.find(([re]) => re.test(title))?.[1] || UtensilsCrossed;

// Platzhalter-Grafik für Rezepte ohne Foto
export function FoodArt({ title, size = 40 }) {
  const C = foodIcon(title);
  return <span className="food-art"><C size={size} strokeWidth={2} /></span>;
}
