/**
 * The only words on the site.
 *
 * An empty href renders as plain text rather than a link — for slots that
 * don't have a destination yet.
 */
export const NAME = "nabil shah";
export const EMAIL = "nabilshahx@gmail.com";

export type Link = { id: string; label: string; href: string };

/** The main row. */
export const LINKS: Link[] = [
  { id: "github", label: "github", href: "https://github.com/Nabzx" },
  { id: "linkedin", label: "linkedin", href: "https://www.linkedin.com/in/nabilshah/" },
  { id: "instagram", label: "instagram", href: "https://instagram.com/n.a6z" },
  { id: "x", label: "x", href: "" }, // ← no handle yet
  { id: "email", label: "email", href: `mailto:${EMAIL}` },
];

/** The second row, beneath. */
export const MORE: Link[] = [
  { id: "youtube", label: "youtube", href: "" }, // ← no channel url yet
  { id: "blogs", label: "blogs", href: "" }, // ← no url yet
  { id: "research", label: "research", href: "" }, // ← no url yet
];
