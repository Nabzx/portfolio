"use client";

import { useEffect, useRef, useState } from "react";
import { EMAIL } from "@/lib/links";

/** Copies the address and swaps the label in place. No layout shift, no toast. */
export default function EmailLink({ index }: { index: number }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function copy(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!navigator.clipboard) return; // let the mailto: through instead
    e.preventDefault();
    try {
      await navigator.clipboard.writeText(EMAIL);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      window.location.href = `mailto:${EMAIL}`;
    }
  }

  return (
    <>
      <a
        className="link"
        href={`mailto:${EMAIL}`}
        title={`copy ${EMAIL}`}
        onClick={copy}
        style={{ "--i": index } as React.CSSProperties}
        {...(copied ? { "data-copied": "" } : {})}
      >
        <span className="swap">
          <span className="swap-a">email</span>
          <span className="swap-b" aria-hidden="true">copied</span>
        </span>
      </a>
      <span className="sr" role="status">{copied ? "email address copied" : ""}</span>
    </>
  );
}
