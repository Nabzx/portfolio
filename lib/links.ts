/**
 * The only words on the site.
 *
 * github / instagram / email are confirmed. linkedin and x are still guesses —
 * see the note by each.
 */
export const NAME = "nabil shah";
export const EMAIL = "nabilshahx@gmail.com";

const GITHUB = "Nabzx";
const INSTAGRAM = "n.a6z";
const X = "Nabzx"; // ← guess, matching the github handle
const LINKEDIN = "nabil-shah"; // ← guess; LinkedIn slugs aren't derivable

export type Link = { id: string; label: string; href: string };

export const LINKS: Link[] = [
  { id: "github", label: "github", href: `https://github.com/${GITHUB}` },
  { id: "linkedin", label: "linkedin", href: `https://www.linkedin.com/in/${LINKEDIN}/` },
  { id: "instagram", label: "instagram", href: `https://instagram.com/${INSTAGRAM}` },
  { id: "x", label: "x", href: `https://x.com/${X}` },
  { id: "email", label: "email", href: `mailto:${EMAIL}` },
];
