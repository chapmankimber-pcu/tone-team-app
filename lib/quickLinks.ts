// `home: true` = used more than once a week -> Quick links on Home. The rest live on More
// (Kimber 2026-11-28: Home and More should not repeat each other).
// `jotform` = the form the team uses today, shown until the in-app version is built.
export const QUICK = [
  { slug: "social", home: true, label: "Social media", icon: "camera" },
  { slug: "time-off", label: "Request time off", icon: "cal", jotform: "250696937089071" },
  { slug: "shopping", home: true, label: "Shopping list", icon: "cart" },
  { slug: "extensions", home: true, label: "Extensions order", icon: "hair", jotform: "241137950156051" },
  { slug: "one-on-one", label: "Request a 1:1", icon: "chat" },
  { slug: "duties", home: true, label: "Opening & closing", icon: "list" },
  { slug: "needs-fixed", label: "Needs fixed", icon: "wrench" },
  { slug: "learn", home: true, label: "Learn", icon: "learn" }, // education hub: /more/learn (real page, not the placeholder)
] as const;
