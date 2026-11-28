// Quick links on Home and the forms list on More. `jotform` = the form the team uses today,
// shown until the in-app version is built.
export const QUICK = [
  { slug: "time-off", label: "Request time off", icon: "cal", jotform: "250696937089071" },
  { slug: "shopping", label: "Shopping list", icon: "cart" },
  { slug: "extensions", label: "Extensions order", icon: "hair", jotform: "241137950156051" },
  { slug: "one-on-one", label: "Request a 1:1", icon: "chat" },
  { slug: "duties", label: "Opening & closing", icon: "list" },
  { slug: "needs-fixed", label: "Needs fixed", icon: "wrench" },
  { slug: "social", label: "Social media", icon: "camera" },
  { slug: "learn", label: "Learn", icon: "learn" }, // education hub: /more/learn (real page, not the placeholder)
] as const;
