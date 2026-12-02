// Artwork for the profile banner (contour lines) and the welcome screen (a street grid at night in the lagoon
// and route colors, with one lit walk).

function makePaths() {
  const out = [];
  const rings = (cx, cy, count, seed) => {
    for (let r = 1; r <= count; r++) {
      const points = [];
      for (let a = 0; a <= 64; a++) {
        const t = (a / 64) * Math.PI * 2;
        const wobble = 1 + 0.18 * Math.sin(t * 3 + seed + r * 0.6) + 0.08 * Math.sin(t * 5 - seed * 2 + r);
        points.push([cx + Math.cos(t) * r * 34 * wobble * 1.6, cy + Math.sin(t) * r * 34 * wobble]);
      }
      out.push(points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("") + "Z");
    }
  };

  rings(230, 150, 9, 0.4);
  rings(980, 40, 8, 2.1);
  rings(640, 260, 5, 4.2);
  return out;
}

const bannerPaths = makePaths();

export function TopoArt() {
  return <svg className="topo" viewBox="0 0 1200 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    {bannerPaths.map((d, index) => <path key={index} d={d} fill="none"
      stroke={index % 4 === 0 ? "var(--route-glow)" : "var(--accent-line)"}
      strokeOpacity={index % 4 === 0 ? 0.7 : 0.45} strokeWidth="1.4"
      strokeDasharray={index % 7 === 3 ? "5 6" : undefined}/>) }
  </svg>;
}

// Two families of streets at old-Boston angles, slightly uneven like the North End, every fourth one a main street.
function streetGrid() {
  const lines = [];
  const family = (angle, spacing, seed) => {
    const a = (angle * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
    for (let i = -14, offset = -14 * spacing; i <= 14; i++, offset += spacing * (0.55 + 0.9 * Math.abs(Math.sin(i * 1.7 + seed)))) {
      const cx = 600 + nx * offset, cy = 450 + ny * offset;
      lines.push({ d: `M${(cx - dx * 1200).toFixed(1)},${(cy - dy * 1200).toFixed(1)}L${(cx + dx * 1200).toFixed(1)},${(cy + dy * 1200).toFixed(1)}`, main: i % 4 === 0 });
    }
  };
  family(-24, 64, 0.3);
  family(62, 92, 1.9);
  return lines;
}

const streets = streetGrid();
// One walk along the streets (every leg runs at one of the two street angles), across the top where it stays visible above
// the card on a phone and around it on a laptop.
const walk = [[120, 520], [321, 431], [251, 299], [489, 193], [461, 140], [644, 59], [700, 165], [864, 92], [911, 180], [1094, 99]];
const walkPath = walk.map(([x, y], index) => `${index ? "L" : "M"}${x},${y}`).join("");
const lit = [walk[1], walk[3], walk[6], walk[9]];

export function DuskArt() {
  return <svg className="topo" viewBox="0 0 1200 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><filter id="dusk-glow" x="-2" y="-2" width="5" height="5"><feGaussianBlur stdDeviation="7"/></filter></defs>
    {streets.map(({ d, main }, index) => <path key={index} d={d} stroke="var(--accent-line)"
      strokeOpacity={main ? 0.32 : 0.16} strokeWidth={main ? 2 : 1.1}/>)}
    <path d={walkPath} fill="none" stroke="var(--route-glow)" strokeOpacity=".9" strokeWidth="3"
      strokeDasharray="6 7" strokeLinecap="round" strokeLinejoin="round"/>
    {lit.map(([x, y]) => <g key={`${x},${y}`}>
      <circle cx={x} cy={y} r="14" fill="var(--route)" opacity=".75" filter="url(#dusk-glow)"/>
      <circle cx={x} cy={y} r="5" fill="var(--surface)"/>
    </g>)}
  </svg>;
}
