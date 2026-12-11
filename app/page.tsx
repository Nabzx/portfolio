import Stage from "@/components/stage";
import EmailLink from "@/components/email-link";
import { LINKS, NAME } from "@/lib/links";

export default function Home() {
  return (
    <>
      <Stage />
      <main>
        {/* the only words on the page; the name is here for crawlers and screen readers */}
        <h1 className="sr">{NAME}</h1>
        <nav aria-label="elsewhere">
          <ul className="links" data-avoid>
            {LINKS.map((link, i) =>
              link.id === "email" ? (
                <li key={link.id}>
                  <EmailLink index={i} />
                </li>
              ) : (
                <li key={link.id}>
                  <a
                    className="link"
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ "--i": i } as React.CSSProperties}
                  >
                    {link.label}
                  </a>
                </li>
              ),
            )}
          </ul>
        </nav>
      </main>
    </>
  );
}
