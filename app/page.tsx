import Stage from "@/components/stage";
import EmailLink from "@/components/email-link";
import { LINKS, MORE, NAME, type Link } from "@/lib/links";

/** One label: a link, the copy-to-clipboard email, or plain text if it has no url yet. */
function Item({ link, index }: { link: Link; index: number }) {
  if (link.id === "email") return <EmailLink index={index} />;
  const style = { "--i": index } as React.CSSProperties;
  if (link.href === "")
    return (
      <span className="link" aria-disabled="true" style={style}>
        {link.label}
      </span>
    );
  return (
    <a className="link" href={link.href} target="_blank" rel="noopener noreferrer" style={style}>
      {link.label}
    </a>
  );
}

export default function Home() {
  return (
    <>
      <Stage />
      <main>
        {/* the only words on the page */}
        <h1 className="name" data-avoid style={{ "--i": 0 } as React.CSSProperties}>
          {NAME}
        </h1>
        <nav aria-label="elsewhere">
          <ul className="links" data-avoid>
            {LINKS.map((link, i) => (
              <li key={link.id}>
                <Item link={link} index={i + 1} />
              </li>
            ))}
          </ul>
          <ul className="links links-more" data-avoid>
            {MORE.map((link, i) => (
              <li key={link.id}>
                <Item link={link} index={i + 1 + LINKS.length} />
              </li>
            ))}
          </ul>
        </nav>
      </main>
    </>
  );
}
