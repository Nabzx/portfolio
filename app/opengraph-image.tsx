import { ImageResponse } from "next/og";
import { LINKS, NAME } from "@/lib/links";
import { hash } from "@/lib/worlds";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = `${NAME} — a row of links on a star field, with a freighter running ahead of three interceptors`;

export default function OpengraphImage() {
  const stars = [];
  for (let i = 0; i < 260; i++) {
    const s = hash(i, 3, 101);
    const big = s > 0.94;
    stars.push(
      <div
        key={i}
        style={{
          position: "absolute",
          left: Math.round(hash(i, 1, 101) * 1200),
          top: Math.round(hash(i, 2, 101) * 630),
          width: big ? 3 : 2,
          height: big ? 3 : 2,
          background: big ? "#ece7db" : "#5e74ad",
          opacity: 0.2 + s * 0.65,
        }}
      />,
    );
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: "#04060e",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {stars}
        {/* an original freighter silhouette, abstracted to blocks */}
        <div style={{ position: "absolute", left: 742, top: 196, width: 150, height: 22, background: "#ece7db" }} />
        <div style={{ position: "absolute", left: 712, top: 203, width: 34, height: 9, background: "#ece7db" }} />
        <div style={{ position: "absolute", left: 806, top: 180, width: 54, height: 13, background: "#ece7db", opacity: 0.8 }} />
        <div style={{ position: "absolute", left: 806, top: 221, width: 54, height: 13, background: "#ece7db", opacity: 0.8 }} />
        {/* three interceptors, strung out behind */}
        <div style={{ position: "absolute", left: 606, top: 258, width: 26, height: 7, background: "#e2674a" }} />
        <div style={{ position: "absolute", left: 540, top: 288, width: 22, height: 6, background: "#e2674a", opacity: 0.85 }} />
        <div style={{ position: "absolute", left: 470, top: 243, width: 18, height: 6, background: "#e2674a", opacity: 0.7 }} />

        <div
          style={{
            display: "flex",
            gap: 34,
            fontSize: 34,
            letterSpacing: 2,
            color: "#8b93b5",
            paddingTop: 30,
          }}
        >
          {LINKS.map((l) => (
            <div key={l.id}>{l.label}</div>
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}
