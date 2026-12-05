/**
 * Restaurant settings. Change anything here and restart `npm run dev`.
 * After deploying, use the admin screen's "Reset demo data" button to
 * load menu changes from this file into the live database.
 */

export type Category = "Starters" | "Mains" | "Breads and Rice" | "Desserts" | "Drinks";

export interface MenuSeedItem {
  id: string; // short, unique, never shown to guests
  name: string;
  description: string;
  price: number; // whole kroner
  category: Category;
  veg: boolean;
  spice: 0 | 1 | 2 | 3;
  soldOut?: boolean;
  emoji: string;
}

export const restaurant = {
  name: "Saffron Table",
  tagline: "Indian kitchen",
  currency: "kr",
  tables: 12,
  /** Used for "today" in the admin summary. */
  timeZone: "Europe/Oslo",
  /** How often screens check for updates, in milliseconds (3000 to 5000). */
  pollMs: 4000,
  /** A table must wait this long between two orders. Stops double taps and spam. */
  orderCooldownSeconds: 10,
  /** Kitchen cards change colour after this many minutes. */
  amberAfterMinutes: 10,
  redAfterMinutes: 20,
  categories: ["Starters", "Mains", "Breads and Rice", "Desserts", "Drinks"] as Category[],
};

export const menu: MenuSeedItem[] = [
  // Starters
  { id: "paneer-tikka", name: "Paneer Tikka", description: "Cubes of cottage cheese marinated in yoghurt and spices, grilled in the tandoor.", price: 129, category: "Starters", veg: true, spice: 2, emoji: "🧀" },
  { id: "veg-samosa", name: "Vegetable Samosa", description: "Crisp pastry filled with spiced potato and peas, with tamarind chutney.", price: 79, category: "Starters", veg: true, spice: 1, emoji: "🥟" },
  { id: "masala-dosa", name: "Masala Dosa", description: "Thin rice and lentil crepe with spiced potato, sambar and coconut chutney.", price: 139, category: "Starters", veg: true, spice: 1, emoji: "🌯" },
  { id: "chicken-65", name: "Chicken 65", description: "Crispy fried chicken with curry leaves, chilli and garlic.", price: 135, category: "Starters", veg: false, spice: 3, emoji: "🍗" },
  { id: "seekh-kebab", name: "Lamb Seekh Kebab", description: "Minced lamb with herbs and spices, grilled on skewers.", price: 145, category: "Starters", veg: false, spice: 2, emoji: "🥩" },
  { id: "chicken-tikka", name: "Chicken Tikka", description: "Boneless chicken in a spiced yoghurt marinade, charred in the tandoor.", price: 139, category: "Starters", veg: false, spice: 2, emoji: "🍢" },
  { id: "amritsari-fish", name: "Amritsari Fish", description: "Fish fillets in a spiced gram-flour batter, fried until golden.", price: 149, category: "Starters", veg: false, spice: 2, emoji: "🐟" },

  // Mains
  { id: "dal-tadka", name: "Dal Tadka", description: "Yellow lentils tempered with cumin, garlic and ghee.", price: 169, category: "Mains", veg: true, spice: 1, emoji: "🍲" },
  { id: "palak-paneer", name: "Palak Paneer", description: "Cottage cheese in a smooth, gently spiced spinach sauce.", price: 189, category: "Mains", veg: true, spice: 1, emoji: "🥬" },
  { id: "chana-masala", name: "Chana Masala", description: "Chickpeas slow-cooked with tomato, onion and warm spices.", price: 175, category: "Mains", veg: true, spice: 2, emoji: "🫘" },
  { id: "veg-biryani", name: "Vegetable Biryani", description: "Fragrant basmati rice layered with vegetables, saffron and fried onion. Served with raita.", price: 195, category: "Mains", veg: true, spice: 2, emoji: "🍛" },
  { id: "butter-chicken", name: "Butter Chicken", description: "Tandoori chicken in a creamy tomato and butter sauce.", price: 229, category: "Mains", veg: false, spice: 1, emoji: "🍛" },
  { id: "chicken-biryani", name: "Chicken Biryani", description: "Basmati rice slow-cooked with chicken, saffron and whole spices. Served with raita.", price: 235, category: "Mains", veg: false, spice: 2, emoji: "🍚" },
  { id: "lamb-rogan-josh", name: "Lamb Rogan Josh", description: "Tender lamb in a rich Kashmiri chilli and onion sauce.", price: 259, category: "Mains", veg: false, spice: 2, emoji: "🍖" },
  { id: "fish-curry", name: "Goan Fish Curry", description: "White fish in a tangy coconut and tamarind curry.", price: 245, category: "Mains", veg: false, spice: 3, emoji: "🐠" },
  { id: "tandoori-chicken", name: "Tandoori Chicken", description: "Half chicken marinated overnight and roasted in the clay oven.", price: 219, category: "Mains", veg: false, spice: 2, emoji: "🔥" },
  { id: "chicken-korma", name: "Chicken Korma", description: "Chicken in a mild, creamy cashew and cardamom sauce.", price: 225, category: "Mains", veg: false, spice: 0, emoji: "🥘" },
  { id: "prawn-masala", name: "Prawn Masala", description: "King prawns cooked with onion, tomato, ginger and green chilli.", price: 269, category: "Mains", veg: false, spice: 3, emoji: "🦐" },

  // Breads and Rice
  { id: "garlic-naan", name: "Garlic Naan", description: "Soft leavened bread with garlic and coriander, baked in the tandoor.", price: 45, category: "Breads and Rice", veg: true, spice: 0, emoji: "🫓" },
  { id: "butter-naan", name: "Butter Naan", description: "Classic tandoor bread brushed with butter.", price: 39, category: "Breads and Rice", veg: true, spice: 0, emoji: "🫓" },
  { id: "jeera-rice", name: "Jeera Rice", description: "Basmati rice with toasted cumin seeds.", price: 55, category: "Breads and Rice", veg: true, spice: 0, emoji: "🍚" },
  { id: "keema-naan", name: "Keema Naan", description: "Naan stuffed with spiced minced lamb.", price: 69, category: "Breads and Rice", veg: false, spice: 1, emoji: "🥖", soldOut: true },
  { id: "egg-fried-rice", name: "Egg Fried Rice", description: "Basmati rice tossed with egg, spring onion and black pepper.", price: 79, category: "Breads and Rice", veg: false, spice: 1, emoji: "🍳" },

  // Desserts
  { id: "gulab-jamun", name: "Gulab Jamun", description: "Warm milk dumplings in rose and cardamom syrup.", price: 69, category: "Desserts", veg: true, spice: 0, emoji: "🍯" },
  { id: "mango-kulfi", name: "Mango Kulfi", description: "Traditional Indian ice cream with mango and pistachio.", price: 75, category: "Desserts", veg: true, spice: 0, emoji: "🍨" },

  // Drinks
  { id: "mango-lassi", name: "Mango Lassi", description: "Chilled yoghurt drink blended with mango.", price: 59, category: "Drinks", veg: true, spice: 0, emoji: "🥭" },
  { id: "masala-chai", name: "Masala Chai", description: "Black tea brewed with milk, ginger and cardamom.", price: 39, category: "Drinks", veg: true, spice: 0, emoji: "☕" },
  { id: "sweet-lime-soda", name: "Fresh Lime Soda", description: "Sparkling water with fresh lime, sweet or salted.", price: 45, category: "Drinks", veg: true, spice: 0, emoji: "🍋" },
];
