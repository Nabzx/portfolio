/**
 * The only words on the site.
 *
 * ── EDIT THIS ──────────────────────────────────────────────────────────────
 * HANDLE is a guess from your email. Set it to your real username and the
 * github / instagram / x links all follow. LinkedIn uses its own slug.
 */
export const HANDLE = "nabilshahx";
export const LINKEDIN_SLUG = "nabilshahx";
export const EMAIL = "nabilshahx@gmail.com";
export const NAME = "nabil shah";

export type Link = { id: string; label: string; href: string };

export const LINKS: Link[] = [
  { id: "github", label: "github", href: `https://github.com/${HANDLE}` },
  { id: "linkedin", label: "linkedin", href: `https://www.linkedin.com/in/${LINKEDIN_SLUG}/` },
  { id: "instagram", label: "instagram", href: `https://instagram.com/${HANDLE}` },
  { id: "x", label: "x", href: `https://x.com/${HANDLE}` },
  { id: "email", label: "email", href: `mailto:${EMAIL}` },
];
