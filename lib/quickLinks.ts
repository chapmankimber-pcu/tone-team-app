// More lists everything; `home: true` items also show in Home's Quick links
// (Kimber 2026-11-28: frequent tools on Home, More is the complete list).
// `jotform` = the form the team uses today, shown until the in-app version is built.
export const QUICK = [
  { slug: "social", home: true, label: "Social media", icon: "camera" },
  { slug: "time-off", label: "Request time off", icon: "cal", jotform: "250696937089071" },
  { slug: "shopping", home: true, label: "Shopping list", icon: "cart" },
  { slug: "extensions", home: true, label: "Extensions order", icon: "hair", jotform: "241137950156051" },
  { slug: "one-on-one", label: "Request a 1:1", icon: "chat" },
  { slug: "duties", home: true, label: "Salon responsibilities", icon: "list" },
  { slug: "needs-fixed", label: "Needs fixed", icon: "wrench" },
  { slug: "huddles", label: "Huddles", icon: "play" },
  { slug: "handbook", label: "Handbook", icon: "book" },
  { slug: "learn", home: true, label: "Learn", icon: "learn" },
  { slug: "drinks", home: true, label: "Winter drinks", icon: "cup" }, // coffee station recipes (Kimber 2026-12-03) // education hub: /more/learn (real page, not the placeholder)
] as const;
