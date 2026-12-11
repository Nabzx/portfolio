import Stage from "@/components/stage";

/** The 404 lives in the same four worlds. */
export default function NotFound() {
  return (
    <>
      <Stage />
      <main>
        <nav aria-label="elsewhere">
          <ul className="links" data-avoid>
            <li>
              <a className="link" href="/" style={{ "--i": 0 } as React.CSSProperties}>
                nothing here — back
              </a>
            </li>
          </ul>
        </nav>
      </main>
    </>
  );
}
