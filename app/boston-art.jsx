// Boston, drawn for this app: flat cut-paper scenes of its neighborhoods and kinds of places. Original vector work, no
// photos, no outside assets. Colors come only from the --art-* tokens (app/styles.css), so dark mode is the same city
// at dusk with its windows lit. Each scene is 320 x 200 and keeps its subject in the middle 200, so it can be cropped
// square. Decorative: whatever sits beside it names the place.

import { sceneForArea, sceneForPlace } from "../lib/area-art.mjs";

const c = name => `var(--art-${name})`;
const R = ({ x, y, w, h, f, r }) => <rect x={x} y={y} width={w} height={h} rx={r} fill={c(f)}/>;
const P = ({ d, f, o }) => <path d={d} fill={c(f)} opacity={o}/>;
const L = ({ d, f, w = 2, o }) => <path d={d} fill="none" stroke={c(f)} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" opacity={o}/>;
const O = ({ x, y, r, f, o }) => <circle cx={x} cy={y} r={r} fill={c(f)} opacity={o}/>;

/** A grid of windows as one path. */
const Win = ({ x, y, cols, rows, w = 6, h = 9, gx = 6, gy = 8, f = "window" }) => <P f={f} d={Array.from({ length: cols * rows }, (_, i) =>
  `M${x + (i % cols) * (w + gx)} ${y + Math.floor(i / cols) * (h + gy)}h${w}v${h}h${-w}z`).join("")}/>;
const Tree = ({ x, y, s = 1, f = "mint", g = "mint-deep" }) => <g transform={`translate(${x} ${y}) scale(${s})`}>
  <P f="night" d="M-2 0h4l-1-22h-2z"/><O x={0} y={-32} r={17} f={g}/><O x={-5} y={-36} r={12} f={f}/></g>;
const Lamp = ({ x, y, h = 40 }) => <g><R x={x - 1} y={y - h} w={2.5} h={h} f="night"/><P f="night" d={`M${x - 6} ${y - h - 12}h12l-2 13h-8z`}/>
  <R x={x - 3} y={y - h - 10} w={6} h={9} f="window"/><P f="night" d={`M${x - 7} ${y - h - 12}l7 -6l7 6z`}/></g>;
const Sail = ({ x, y, s = 1, f = "cream" }) => <g transform={`translate(${x} ${y}) scale(${s})`}>
  <P f={f} d="M0 -46V-6H-22z"/><P f="rose" d="M4 -38V-6H20z"/><P f="night" d="M-24 -2H24L17 7H-17z"/></g>;
/** Water from `y` down, with a few broken lines of light. */
const Water = ({ y, f = "lagoon", l = "lagoon-soft" }) => <g><R x={0} y={y} w={320} h={200 - y} f={f}/>
  <L f={l} w={2.5} o={0.75} d={`M20 ${y + 12}h34M72 ${y + 12}h10M180 ${y + 10}h44M262 ${y + 16}h30M112 ${y + 24}h40M36 ${y + 32}h22M214 ${y + 30}h34`}/></g>;
/** A three-decker: porches on every floor. */
const Decker = ({ x, f, porch = "cream" }) => <g><R x={x} y={72} w={54} h={92} f={f}/><P f="night" d={`M${x - 4} 66h62v7h-62z`}/>
  {[80, 108, 136].map(y => <g key={y}><R x={x + 6} y={y} w={9} h={14} f="window"/><R x={x + 24} y={y - 2} w={26} h={20} f="shade"/>
    <R x={x + 22} y={y + 16} w={32} h={5} f={porch}/><P f={porch} d={`M${x + 23} ${y - 4}h2.5v22h-2.5zM${x + 50} ${y - 4}h2.5v22h-2.5z`}/></g>)}</g>;
/** A bow-front row house with its stoop. */
const Bow = ({ x, f = "brick", top = 62 }) => <g><R x={x} y={top} w={48} h={166 - top} f={f}/><P f="night" d={`M${x} ${top - 6}h48v7h-48z`}/>
  <path d={`M${x + 4} 166V${top + 10}q12 -7 24 0V166z`} fill={c("brick-deep")}/><Win x={x + 8} y={top + 16} cols={2} rows={3} w={6} h={14} gx={4} gy={12}/>
  <R x={x + 33} y={136} w={10} h={20} f="lagoon-deep"/><Win x={x + 34} y={top + 16} cols={1} rows={2} w={7} h={14} gy={12}/>
  <P f="cream" d={`M${x + 30} 156h16v4h3v4h3v3h-22z`}/></g>;

// name: [sky, the sun or moon's place, the drawing]
const SKY = {
  steeple: "sky-rose", zakim: "sky-lagoon", dome: "sky-amber", brownstones: "sky-ultra", bowfronts: "sky-mint", customhouse: "sky-amber",
  gate: "sky-rose", seaport: "sky-lagoon", beach: "sky-amber", obelisk: "sky-ultra", skyline: "sky-rose", ballpark: "sky-mint",
  palazzo: "sky-amber", spires: "sky-ultra", pond: "sky-mint", standpipe: "sky-lagoon", triples: "sky-amber", trolley: "sky-mint",
  reservoir: "sky-lagoon", greatdome: "sky-ultra", storefronts: "sky-rose", cupola: "sky-mint", castle: "sky-lagoon", tudor: "sky-rose",
  harbor: "sky-lagoon", cup: "sky-amber", table: "sky-rose", glasses: "sky-ultra",
};
const SCENES = {
  // Old North's white steeple over a tight brick street
  steeple: () => <><O x={246} y={50} r={20} f="amber"/>
    <R x={0} y={92} w={66} h={108} f="brick"/><Win x={12} y={104} cols={4} rows={4} f="window"/><R x={66} y={76} w={52} h={124} f="rose"/><Win x={76} y={90} cols={3} rows={5}/>
    <R x={138} y={88} w={46} h={112} f="brick-deep"/><Win x={150} y={132} cols={2} rows={2} w={8} h={16} gx={8}/>
    <R x={144} y={64} w={34} h={26} f="cream"/><R x={149} y={44} w={24} h={22} f="cream"/><P f="shade" d="M156 90V74q5 -8 10 0v16zM157 64V52q4 -6 8 0v12z"/><P f="cream" d="M150 44L161 6L172 44z"/><L f="amber" d="M161 8V-4"/>
    <R x={196} y={84} w={50} h={116} f="amber"/><Win x={206} y={98} cols={3} rows={5}/><R x={246} y={100} w={74} h={100} f="brick"/><Win x={258} y={112} cols={4} rows={4}/>
    <L f="cream" w={1.5} d="M118 112Q158 126 196 110"/><P f="mint" d="M126 114h9v11h-9zM150 119h9v11h-9z"/><P f="ultra" d="M138 117h9v9h-9z"/><P f="cream" d="M170 118h10v12h-10z"/>
    <P f="mint-deep" d="M196 158h50l5 12h-60z"/><P f="cream" d="M206 158h10l1 12h-11zM226 158h10l3 12h-11z"/><R x={0} y={186} w={320} h={14} f="night"/></>,
  // the cable-stayed bridge over the mouth of the Charles
  zakim: () => <><O x={64} y={56} r={18} f="cream"/><R x={0} y={128} w={90} h={30} f="ultra-deep"/><R x={236} y={118} w={84} h={40} f="ultra-deep"/><Win x={246} y={124} cols={6} rows={2}/>
    <L f="cream" w={1.3} o={0.9} d={Array.from({ length: 8 }, (_, i) => `M104 ${40 + i * 5}L${20 + i * 10} 146M104 ${40 + i * 5}L${180 - i * 9} 146M216 ${40 + i * 5}L${140 + i * 9} 146M216 ${40 + i * 5}L${302 - i * 10} 146`).join("")}/>
    <P f="cream" d="M92 162L101 34h6L116 162h-8L104 78L100 162zM204 162L213 34h6L228 162h-8L216 78L212 162z"/><P f="cream" d="M102 34L104 18L106 34zM214 34L216 18L218 34z"/>
    <R x={0} y={144} w={320} h={7} f="night"/><Water y={160}/><Sail x={160} y={184} s={0.6}/></>,
  // the State House's gold dome above brick and gaslight
  dome: () => <><P f="cream" d="M108 98h104v42h-104z"/><P f="shade" d="M116 104h88v4h-88z"/>{[120, 136, 152, 168, 184, 198].map(x => <R key={x} x={x - 2} y={108} w={5} h={32} f="shade"/>)}
    <P f="cream" d="M124 98L160 80L196 98z"/><R x={136} y={72} w={48} h={12} f="cream"/><path d="M132 72a28 30 0 0 1 56 0z" fill={c("amber")}/><path d="M160 42a28 30 0 0 1 28 30h-14q0 -20 -14 -30z" fill={c("amber-deep")}/><R x={156} y={32} w={8} h={12} f="cream"/><P f="amber" d="M156 32L160 20L164 32z"/>
    <P f="mint-deep" d="M0 140Q160 118 320 140V200H0z"/><R x={0} y={108} w={72} h={92} f="brick"/><Win x={10} y={118} cols={5} rows={3} w={6} h={12} gy={12}/><P f="night" d="M0 102h76v7H0z"/><P f="night" d="M8 102v-12h8v12zM52 102v-12h8v12z"/>
    <R x={250} y={100} w={70} h={100} f="brick-deep"/><Win x={260} y={112} cols={5} rows={3} w={6} h={12} gy={12}/><P f="night" d="M246 94h74v7h-74z"/>
    <P f="shade" d="M84 200L132 146h56L240 200z"/><Lamp x={96} y={186}/><Lamp x={226} y={176} h={34}/></>,
  // brownstones and bays, a glass tower catching the sky behind them
  brownstones: () => <><P f="lagoon-soft" d="M176 200V18L214 10V200z"/><P f="lagoon" d="M214 10L230 16V200H214z"/><L f="cream" w={1} o={0.6} d="M176 40L214 33M176 62L214 56M176 84L214 79M176 106L214 102M189 16V160M202 13V160"/>
    {[[0, "brick-deep"], [62, "brick"], [124, "rose"], [186, "brick"], [248, "brick-deep"]].map(([x, f]) => <g key={x}><R x={x} y={88} w={60} h={112} f={f}/><P f="night" d={`M${x} 88L${x + 8} 68h44L${x + 60} 88z`}/><P f={f} d={`M${x + 20} 84V72l9 -8l9 8v12z`}/><R x={x + 25} y={74} w={8} h={9} f="window"/>
      <P f="shade" d={`M${x + 6} 98h28v66h-28z`}/><Win x={x + 10} y={102} cols={3} rows={3} w={5} h={13} gx={3} gy={9}/><Win x={x + 42} y={102} cols={1} rows={2} w={9} h={13} gy={9}/><R x={x + 41} y={146} w={11} h={22} f="lagoon-deep"/><P f="cream" d={`M${x + 38} 168h17v4h3v4h-20z`}/></g>)}
    <R x={0} y={176} w={320} h={24} f="mint-deep"/><Tree x={34} y={186} s={0.9} f="rose" g="brick"/><Tree x={160} y={188} f="rose" g="brick"/><Tree x={286} y={186} s={0.9} f="rose" g="brick"/></>,
  // bow-fronts and stoops around a leafy square
  bowfronts: () => <><O x={270} y={40} r={15} f="amber"/>{[8, 58, 108, 158, 208, 258].map((x, i) => <Bow key={x} x={x} f={i % 3 === 1 ? "rose" : i % 3 ? "brick-deep" : "brick"} top={i % 2 ? 56 : 62}/>)}
    <R x={0} y={166} w={320} h={34} f="mint-deep"/><Tree x={82} y={184} s={1.15}/><Tree x={236} y={184} s={1.15}/><L f="night" d="M0 186h320M10 180v12M30 180v12M50 180v12M110 180v12M130 180v12M150 180v12M170 180v12M190 180v12M210 180v12M262 180v12M282 180v12M302 180v12"/><Lamp x={160} y={190} h={44}/></>,
  // the Custom House clock tower between old brick and new glass
  customhouse: () => <><O x={82} y={42} r={18} f="cream"/><R x={0} y={84} w={54} h={116} f="lagoon"/><Win x={8} y={94} cols={4} rows={6} f="lagoon-soft"/><R x={54} y={112} w={58} h={88} f="brick"/><Win x={64} y={122} cols={4} rows={4}/>
    <R x={134} y={52} w={52} h={148} f="cream"/><P f="shade" d="M172 52h14v148h-14z"/><Win x={141} y={92} cols={4} rows={6} w={5} h={9} gx={5} gy={7} f="lagoon-deep"/><O x={157} y={70} r={12} f="lagoon-deep"/><O x={157} y={70} r={9.5} f="window"/><L f="night" w={1.8} d="M157 70V63M157 70L162 73"/>
    <P f="cream" d="M130 46h60v7h-60z"/><P f="lagoon-deep" d="M136 46L160 10L184 46z"/><L f="amber" d="M160 12V0"/>
    <R x={208} y={96} w={48} h={104} f="brick-deep"/><Win x={217} y={106} cols={3} rows={5}/><R x={256} y={66} w={64} h={134} f="ultra"/><Win x={266} y={78} cols={4} rows={7}/><R x={112} y={158} w={96} h={42} f="rose"/><P f="cream" d="M112 158L160 140L208 158z"/><Win x={122} y={168} cols={6} rows={1} w={8} h={18} gx={6}/><R x={0} y={188} w={320} h={12} f="night"/></>,
  // the gate at Beach Street, lanterns across the way through
  gate: () => <><R x={0} y={70} w={64} h={130} f="brick"/><Win x={10} y={82} cols={4} rows={5}/><R x={256} y={58} w={64} h={142} f="brick-deep"/><Win x={266} y={72} cols={4} rows={6}/>
    <P f="mint-deep" d="M52 72Q76 72 88 56H232Q244 72 268 72L258 84H62z"/><P f="mint" d="M88 56Q98 44 104 34H216Q222 44 232 56z"/><R x={84} y={84} w={152} h={14} f="amber"/><P f="brick-deep" d="M128 82h64v18h-64z"/><L f="amber" w={3} d="M138 91h8M154 91h12M174 91h8"/>
    {[88, 122, 190, 224].map(x => <g key={x}><R x={x - 5} y={98} w={10} h={88} f="brick"/><R x={x - 8} y={178} w={16} h={10} f="cream"/></g>)}
    <L f="night" w={1.2} d="M64 112Q160 146 256 112"/>{[[92, 121], [126, 128], [160, 130], [194, 128], [228, 121]].map(([x, y]) => <g key={x}><ellipse cx={x} cy={y + 8} rx={7} ry={8} fill={c("amber")}/><R x={x - 3} y={y - 1} w={6} h={3} f="brick"/><L f="brick" w={1.5} d={`M${x} ${y + 16}v6`}/></g>)}<R x={0} y={188} w={320} h={12} f="night"/></>,
  // glass and cranes along the Harborwalk
  seaport: () => <><P f="lagoon-soft" d="M20 152V54L70 44V152z"/><P f="lagoon-deep" d="M70 44L84 50V152H70z"/><L f="cream" w={1.2} o={0.7} d="M20 72L70 63M20 90L70 82M20 108L70 101M20 126L70 120"/>
    <P f="cream" d="M104 84h108v20H104z"/><P f="lagoon-soft" d="M110 88h96v12h-96z"/><P f="shade" d="M122 104h70v48h-70z"/><Win x={130} y={112} cols={5} rows={2} w={8} h={12} gx={5}/><P f="ultra" d="M232 152V36h52V152z"/><P f="ultra-deep" d="M268 36h16v116h-16z"/><Win x={239} y={46} cols={2} rows={7} w={8} h={8} gx={4} gy={6}/>
    <L f="amber-deep" w={3} d="M216 152V14M178 22H252M216 14L178 22M216 14L252 22"/><L f="amber-deep" w={1.2} d="M190 22V48"/><R x={184} y={48} w={12} h={8} f="amber"/><R x={0} y={150} w={320} h={7} f="night"/><P f="night" d="M30 156h4v16h-4zM96 156h4v16h-4zM162 156h4v16h-4zM228 156h4v16h-4zM292 156h4v16h-4z"/><Water y={166}/><Sail x={132} y={186} s={0.5}/></>,
  // Castle Island's granite walls and the beach
  beach: () => <><O x={96} y={58} r={24} f="amber"/><Water y={104} f="lagoon"/><P f="mint-deep" d="M150 106Q230 78 320 92V120H150z"/><P f="shade" d="M176 96L190 66H292L306 96z"/><P f="cream" d="M190 66h102v7H187z"/><Win x={204} y={79} cols={7} rows={1} w={5} h={5} gx={8} f="night"/><L f="night" d="M240 66V38"/><P f="rose" d="M241 38l20 6l-20 7z"/>
    <P f="sand" d="M0 158Q90 132 190 150T320 146V200H0z"/><P f="cream" o={0.8} d="M0 156Q90 130 190 148T320 144V148Q250 156 190 152T0 160z"/><P f="brick" d="M92 170a26 22 0 0 1 52 0z"/><P f="cream" d="M109 170Q110 152 118 148Q126 152 127 170z"/><L f="night" w={2.5} d="M118 148V188"/><R x={132} y={184} w={34} h={6} f="ultra" r={2}/><Sail x={52} y={126} s={0.5}/>
    <P f="rose" d="M214 30l12 -9l9 13l-13 9z"/><L f="night" w={1.2} d="M222 43Q206 80 186 122Q180 144 188 166"/></>,
  // the Monument on its hill, masts in the Navy Yard
  obelisk: () => <><O x={82} y={48} r={16} f="cream"/><P f="mint" d="M40 166Q160 96 290 166V200H40z"/><P f="mint-deep" d="M160 118Q230 124 290 166V200H160z"/><P f="cream" d="M150 126L154 30L160 18L166 30L170 126z"/><P f="shade" d="M160 18L166 30L170 126H160z"/><P f="cream" d="M136 126h48v10h-48z"/>
    <R x={0} y={116} w={54} h={84} f="brick"/><Win x={8} y={126} cols={4} rows={4}/><P f="night" d="M0 110h58v7H0z"/><R x={56} y={136} w={40} h={64} f="amber"/><Win x={64} y={146} cols={3} rows={3} w={5}/><P f="night" d="M52 136L76 122L100 136z"/>
    <L f="night" w={3} d="M232 172V60M262 172V48M290 172V66"/><L f="night" w={1.6} d="M216 84h32M218 108h28M244 74h36M247 102h30M276 90h28M278 112h24M206 172L232 62L262 50L290 68L312 172"/><Water y={184} f="lagoon"/><P f="night" d="M202 168H318L308 188H212z"/><R x={210} y={174} w={100} h={4} f="cream"/></>,
  // the whole skyline, from the piers across the harbor
  skyline: () => <><O x={226} y={54} r={26} f="amber"/><P f="ultra-deep" d="M0 142V108h22V92h20v24h16V70h22v36h14V58l10 -8l10 8v54h18V80h24V40l8 -16l8 16v66h16V66h26v44h18V84h22v30h18V98h26v44z"/><Win x={64} y={80} cols={2} rows={5} w={4} h={5} gx={4} gy={6}/><Win x={156} y={88} cols={2} rows={5} w={4} h={5} gx={4} gy={6}/><Win x={206} y={76} cols={3} rows={6} w={3} h={5} gx={4} gy={5}/><Win x={254} y={94} cols={2} rows={4} w={4} h={5} gx={4} gy={6}/>
    <Water y={140}/><Sail x={106} y={174} s={0.85}/><P f="cream" d="M30 40l34 -7l12 -12l6 1l-6 13l18 -3l4 3l-20 7l-14 17l-5 0l4 -14l-20 3z"/><P f="night" d="M196 200v-20h124v20z"/><P f="night" d="M212 166h5v16h-5zM248 166h5v16h-5zM284 166h5v16h-5z"/></>,
  // the ballpark at first pitch
  ballpark: () => <><R x={0} y={98} w={320} h={102} f="mint-deep"/><P f="mint" d="M0 146H320V200H0z"/><P f="sand" d="M160 150L238 200H82z"/><P f="mint" d="M160 166L204 200H116z"/><R x={0} y={74} w={196} h={56} f="mint-deep"/><P f="shade" d="M14 100h112v20H14z"/><Win x={20} y={104} cols={9} rows={1} w={7} h={11} gx={5}/>
    <P f="brick" d="M196 90h124v40H196z"/><L f="cream" w={2} d="M196 98h124M196 108h124M196 118h124"/><L f="night" w={4} d="M58 74V26M252 90V22M150 74V34"/>
    {[[58, 14], [150, 22], [252, 10]].map(([x, y]) => <g key={x}><R x={x - 24} y={y} w={48} h={20} f="night"/><Win x={x - 20} y={y + 3} cols={5} rows={2} w={6} h={5} gx={2} gy={3}/></g>)}<O x={226} y={52} r={6} f="cream"/><L f="brick" w={1.1} d="M222 49q3 3 1 7M230 48q-3 4 0 8"/></>,
  // a Venetian court with a garden in it
  palazzo: () => <><R x={44} y={30} w={232} h={150} f="rose"/><P f="brick" d="M36 24h248v9H36z"/>{[66, 106, 146, 186, 226].map(x => <g key={x}><path d={`M${x} 82V58q0 -10 14 -18q14 8 14 18v24z`} fill={c("cream")}/><path d={`M${x + 4} 82V60q0 -7 10 -13q10 6 10 13v22z`} fill={c("lagoon-deep")}/><R x={x - 2} y={82} w={32} h={5} f="cream"/>
      <path d={`M${x} 158V114a14 14 0 0 1 28 0v44z`} fill={c("cream")}/><path d={`M${x + 4} 158V115a10 10 0 0 1 20 0v43z`} fill={c("shade")}/></g>)}
    <R x={0} y={158} w={320} h={42} f="mint-deep"/><P f="cream" d="M126 172h68v7h-68zM134 179h52v14h-52z"/><Tree x={84} y={176} s={0.9}/><Tree x={240} y={176} s={0.9}/><P f="mint" d="M150 172q-8 -20 10 -26q18 6 10 26z"/><O x={154} y={156} r={4} f="amber"/><O x={166} y={162} r={4} f="amber"/></>,
  // the basilica's two spires over the hill
  spires: () => <><O x={250} y={44} r={17} f="amber"/><P f="mint-deep" d="M0 170Q150 116 320 160V200H0z"/><R x={118} y={82} w={84} h={80} f="shade"/><P f="brick-deep" d="M118 82L160 56L202 82z"/><O x={160} y={104} r={13} f="lagoon-deep"/><O x={160} y={104} r={9} f="rose"/><path d="M148 162V142a12 12 0 0 1 24 0v20z" fill={c("lagoon-deep")}/>
    {[104, 192].map(x => <g key={x}><R x={x} y={60} w={24} h={102} f="cream"/><P f="shade" d={`M${x + 17} 60h7v102h-7z`}/><P f="lagoon-deep" d={`M${x - 3} 60L${x + 12} 8L${x + 27} 60z`}/><path d={`M${x + 6} 92V78a6 6 0 0 1 12 0v14z`} fill={c("lagoon-deep")}/><L f="amber" d={`M${x + 12} 10V0`}/></g>)}
    <R x={16} y={128} w={38} h={60} f="amber"/><Win x={22} y={136} cols={3} rows={3} w={6} h={9} gx={4} gy={8}/><P f="night" d="M12 122h46v7H12z"/><R x={58} y={134} w={34} h={56} f="rose"/><Win x={64} y={142} cols={2} rows={3} w={7} h={8} gx={7} gy={8}/><P f="night" d="M55 128h40v7H55z"/><R x={236} y={132} w={38} h={60} f="brick"/><Win x={242} y={140} cols={3} rows={3} w={6} h={9} gx={4} gy={8}/><P f="night" d="M232 126h46v7h-46z"/><Tree x={300} y={184}/></>,
  // the boathouse on the pond
  pond: () => <><P f="mint-deep" d="M0 118Q50 84 110 104T230 92T320 110V150H0z"/><P f="mint" d="M0 128Q70 104 150 122T320 120V150H0z"/><O x={70} y={48} r={19} f="amber"/><Water y={138}/><R x={176} y={100} w={76} h={42} f="cream"/><P f="brick" d="M166 102L214 72L262 102z"/><R x={206} y={60} w={16} h={16} f="cream"/><P f="brick" d="M202 62L214 48L226 62z"/><Win x={184} y={110} cols={5} rows={1} w={8} h={16} gx={6} f="lagoon-deep"/><R x={160} y={140} w={108} h={6} f="night"/>
    <Tree x={36} y={140} s={1.3}/><Tree x={294} y={142} s={1.15} f="amber" g="amber-deep"/><P f="brick" d="M78 164H134L126 174H86z"/><O x={106} y={150} r={5} f="night"/><P f="cream" d="M100 164q0 -10 6 -10t6 10z"/><L f="night" w={2} d="M112 158L142 172M100 158L70 172"/></>,
  // Fort Hill's white standpipe over the park
  standpipe: () => <><O x={76} y={50} r={18} f="amber"/><P f="mint" d="M0 176Q160 104 320 172V200H0z"/><P f="mint-deep" d="M160 138Q250 140 320 172V200H160z"/><P f="cream" d="M142 142V52h36v90z"/><P f="shade" d="M168 52h10v90h-10z"/><P f="cream" d="M136 142h48v10h-48zM138 46h44v8h-44z"/><P f="lagoon-deep" d="M140 46L160 4L180 46z"/><path d="M154 74V64a6 6 0 0 1 12 0v10zM154 106V96a6 6 0 0 1 12 0v10zM152 142V126a8 8 0 0 1 16 0v16z" fill={c("lagoon-deep")}/><P f="cream" d="M144 46l3 -9l3 9zM170 46l3 -9l3 9z"/>
    <R x={0} y={132} w={48} h={68} f="brick"/><Win x={8} y={142} cols={3} rows={3} w={7} h={10}/><P f="night" d="M0 132L24 114L52 132z"/><R x={262} y={128} w={58} h={72} f="rose"/><Win x={272} y={140} cols={4} rows={3} w={6} h={10}/><P f="night" d="M256 128L290 108L320 126V128z"/><Tree x={86} y={172} s={1.1}/><Tree x={226} y={166} s={1.1}/></>,
  // three-deckers, porch over porch
  triples: () => <><O x={276} y={42} r={18} f="rose"/><R x={0} y={164} w={320} h={36} f="mint-deep"/><Decker x={-6} f="mint"/><Decker x={66} f="ultra"/><Decker x={134} f="amber"/><Decker x={202} f="rose"/><Decker x={270} f="lagoon"/><L f="night" w={1.3} d="M0 40Q80 56 160 44T320 46"/><L f="night" w={3} d="M124 176V34M112 42h24"/><Tree x={62} y={182} s={0.7}/><Tree x={262} y={182} s={0.7}/><R x={0} y={186} w={320} h={14} f="shade"/></>,
  // the Green Line, above ground
  trolley: () => <><O x={62} y={42} r={17} f="amber"/><R x={0} y={74} w={76} h={100} f="brick"/><Win x={10} y={84} cols={5} rows={3} w={7} h={11}/><R x={76} y={92} w={64} h={82} f="amber"/><Win x={86} y={102} cols={4} rows={2} w={7} h={11}/><R x={212} y={82} w={108} h={92} f="rose"/><Win x={222} y={92} cols={8} rows={3} w={6} h={11}/><P f="ultra" d="M76 138h64l4 12H72z"/><P f="night" d="M0 68h76v7H0zM212 76h108v7H212z"/>
    <L f="night" w={1.5} d="M0 92H320M160 110L172 92L184 110"/><R x={66} y={110} w={188} h={62} f="trolley" r={9}/><R x={66} y={146} w={188} h={8} f="cream"/><Win x={78} y={120} cols={7} rows={1} w={17} h={20} gx={6}/><R x={150} y={118} w={20} h={48} f="cream"/><Win x={153} y={122} cols={2} rows={1} w={6} h={40} gx={2} f="lagoon-deep"/><O x={98} y={174} r={8} f="night"/><O x={222} y={174} r={8} f="night"/><R x={0} y={180} w={320} h={20} f="shade"/><L f="night" w={2} d="M0 184h320M0 192h320"/></>,
  // the reservoir path, hills behind
  reservoir: () => <><O x={236} y={52} r={20} f="amber"/><P f="ultra" o={0.55} d="M0 112L70 70L140 104L214 62L320 108V140H0z"/><P f="mint-deep" d="M0 126Q80 100 170 118T320 112V144H0z"/><Water y={134}/><P f="mint" d="M0 172Q120 150 230 176T320 180V200H0z"/><P f="sand" d="M0 190Q120 164 240 192L250 200H0z"/><R x={128} y={98} w={44} h={32} f="shade"/><P f="brick" d="M122 100L150 82L178 100z"/><Win x={135} y={106} cols={3} rows={1} w={7} h={14}/><Tree x={48} y={178} s={1.4}/><Tree x={100} y={176} f="amber" g="amber-deep"/><Tree x={292} y={190} s={1.5}/></>,
  // the Great Dome on the river
  greatdome: () => <><O x={60} y={46} r={16} f="cream"/><P f="lagoon" d="M12 152V70h42v82z"/><Win x={20} y={80} cols={3} rows={4} f="lagoon-soft"/><P f="ultra" d="M266 152V56h40v96z"/><Win x={274} y={66} cols={3} rows={5}/><R x={58} y={104} w={204} h={48} f="cream"/><P f="shade" d="M58 104h204v6H58z"/><Win x={66} y={118} cols={3} rows={2} w={8} h={10} f="lagoon-deep"/><Win x={218} y={118} cols={3} rows={2} w={8} h={10} f="lagoon-deep"/>
    <P f="cream" d="M112 92h96v14h-96z"/><path d="M116 92a44 38 0 0 1 88 0z" fill={c("cream")}/><path d="M160 54a44 38 0 0 1 44 38h-20q-2 -26 -24 -38z" fill={c("shade")}/><R x={152} y={48} w={16} h={8} f="shade"/>{[118, 130, 142, 154, 166, 178, 190, 200].map(x => <R key={x} x={x - 1} y={108} w={4.5} h={42} f="shade"/>)}<R x={0} y={150} w={320} h={14} f="mint-deep"/><Water y={164}/><P f="brick" d="M118 184h84l-5 5h-74z"/><L f="cream" w={1.8} d="M134 184l-14 9M152 184l-14 9M170 184l-14 9M188 184l-14 9"/></>,
  // a run of shops with their awnings out
  storefronts: () => <><O x={270} y={38} r={15} f="amber"/>{[[0, "lagoon", "amber"], [80, "brick", "cream"], [160, "ultra", "rose"], [240, "mint-deep", "amber"]].map(([x, f, a], i) => <g key={x}><R x={x} y={i % 2 ? 60 : 74} w={80} h={140} f={f}/><P f="night" d={`M${x} ${i % 2 ? 54 : 68}h80v7h-80z`}/><Win x={x + 12} y={i % 2 ? 74 : 86} cols={4} rows={1} w={8} h={18} gx={8}/>
      <P f={a} d={`M${x + 5} 116h70l6 18H${x - 1}z`}/><P f="shade" o={0.9} d={`M${x + 19} 116h14l1 18h-16zM${x + 47} 116h14l4 18h-16z`}/><R x={x + 8} y={138} w={38} h={36} f="window"/><R x={x + 52} y={138} w={18} h={48} f="night"/><R x={x + 55} y={142} w={12} h={22} f="window"/></g>)}
    <P f="brick" d="M92 166h6v-12h-6zM100 166h5v-16h-5zM107 166h7v-10h-7z"/><P f="lagoon" d="M116 166h5v-14h-5z"/><O x={24} y={160} r={6} f="rose"/><O x={38} y={162} r={5} f="amber-deep"/><R x={172} y={152} w={14} h={14} f="amber-deep"/><R x={0} y={186} w={320} h={14} f="shade"/></>,
  // red-brick cupola over the river footbridge
  cupola: () => <><O x={262} y={46} r={18} f="amber"/><R x={38} y={96} w={244} h={54} f="brick"/><P f="night" d="M30 96L50 78H270L290 96z"/><Win x={50} y={106} cols={5} rows={2} w={7} h={13} gx={7}/><Win x={206} y={106} cols={5} rows={2} w={7} h={13} gx={7}/><R x={134} y={70} w={52} h={80} f="brick-deep"/><P f="cream" d="M128 72L160 52L192 72z"/><Win x={144} y={82} cols={3} rows={3} w={6} h={13} gx={7}/><R x={148} y={30} w={24} h={24} f="cream"/><P f="shade" d="M153 54V38h4v16zM163 54V38h4v16z"/><path d="M146 30a14 15 0 0 1 28 0z" fill={c("brick")}/><L f="amber" d="M160 15V4"/>
    <R x={0} y={148} w={320} h={10} f="mint-deep"/><Water y={156}/><path d="M36 170Q160 132 284 170V178H262a36 22 0 0 0 -64 0H192a32 24 0 0 0 -64 0H122a36 22 0 0 0 -64 0H36z" fill={c("brick")}/><L f="cream" w={2.5} d="M36 169Q160 131 284 169"/></>,
  // Prospect Hill's little castle
  castle: () => <><O x={82} y={48} r={18} f="amber"/><P f="mint" d="M0 178Q160 100 320 178V200H0z"/><P f="mint-deep" d="M166 138Q250 148 320 178V200H150z"/><P f="shade" d="M128 144V62h64v82z"/><P f="cream" d="M128 62h46v82h-46z"/><P f="cream" d="M124 62V48h12v7h10v-7h12v7h10v-7h12v7h6v-7h10v14z"/><path d="M142 144V122a9 9 0 0 1 18 0v22z" fill={c("night")}/><Win x={138} y={74} cols={3} rows={2} w={5} h={12} gx={8} gy={12} f="night"/><L f="night" d="M160 50V14"/><P f="rose" d="M161 14h26l-6 7l6 7h-26z"/>
    <R x={8} y={142} w={44} h={58} f="ultra"/><Win x={16} y={152} cols={3} rows={2} w={6} h={11}/><P f="night" d="M2 142L30 122L58 142z"/><R x={264} y={138} w={48} h={62} f="amber"/><Win x={272} y={150} cols={3} rows={2} w={7} h={11}/><P f="night" d="M258 138L288 116L318 138z"/><Tree x={84} y={176}/><Tree x={236} y={170}/></>,
  // half-timbered corner and the marquee next door
  tudor: () => <><O x={48} y={44} r={16} f="cream"/><R x={78} y={92} w={120} h={92} f="cream"/><P f="brick-deep" d="M66 94L108 40L150 94z"/><P f="cream" d="M82 92L108 58L134 92z"/><P f="brick-deep" d="M134 94L168 54L206 94z"/><P f="cream" d="M148 92L168 68L190 92z"/><L f="night" w={4} d="M80 92H198M80 128H198M96 92V128M120 92V128M156 92V128M180 92V128M96 128L120 92M156 92L180 128M108 60V90M168 70V90"/><Win x={101} y={100} cols={1} rows={1} w={14} h={20}/><Win x={130} y={100} cols={1} rows={1} w={16} h={20}/>
    <P f="mint-deep" d="M80 132h116l6 12H74z"/><R x={86} y={148} w={42} h={36} f="window"/><R x={142} y={148} w={42} h={36} f="window"/><R x={212} y={70} w={84} h={114} f="ultra"/><R x={246} y={34} w={18} h={74} f="amber"/><Win x={251} y={42} cols={1} rows={5} w={8} h={7} gy={5} f="brick"/><R x={204} y={116} w={100} h={24} f="cream"/><L f="night" w={3} d="M214 124h52M214 132h34"/><Win x={206} y={141} cols={12} rows={1} w={4} h={4} gx={4} f="amber"/><R x={236} y={150} w={36} h={34} f="window"/><R x={0} y={184} w={320} h={16} f="shade"/><Tree x={36} y={188} s={1.3}/></>,
  // the harbor light
  harbor: () => <><O x={74} y={54} r={22} f="amber"/><Water y={118}/><P f="shade" d="M160 150Q210 112 320 128V172H150z"/><P f="mint-deep" d="M186 132Q240 112 320 126V140H180z"/><P f="cream" d="M206 126L212 46h26l6 80z"/><P f="brick" d="M210 72l-1 14h32l-1 -14zM207 100l-1 14h37l-1 -14z"/><R x={208} y={40} w={34} h={7} f="night"/><R x={215} y={24} w={20} h={17} f="window"/><path d="M212 25a13 12 0 0 1 26 0z" fill={c("brick")}/><P f="window" o={0.35} d="M215 30L120 12V52z"/><R x={250} y={104} w={40} h={24} f="cream"/><P f="brick" d="M244 106L270 90L296 106z"/><Sail x={108} y={162} s={1.05}/></>,
  // something warm and something sweet
  cup: () => <><O x={160} y={104} r={78} f="rose"/><P f="cream" d="M92 158h136q-6 14 -24 14H116q-18 0 -24 -14z"/><path d="M188 92h14a19 19 0 0 1 0 40h-12z" fill="none" stroke={c("cream")} strokeWidth={9}/><P f="cream" d="M108 78h86v40q0 36 -34 36h-18q-34 0 -34 -36z"/><P f="shade" d="M176 78h18v40q0 32 -26 36q10 -12 8 -36z"/><ellipse cx={151} cy={79} rx={43} ry={9} fill={c("brick-deep")}/><path d="M151 86c-12 -4 -14 -9 -8 -11s8 3 8 3s3 -5 8 -3s4 7 -8 11z" fill={c("cream")}/><L f="cream" w={4} o={0.85} d="M136 58q-8 -10 0 -20t0 -18M164 60q-8 -10 0 -20t0 -18"/><g transform="rotate(-14 236 156)"><R x={206} y={146} w={58} h={20} f="amber-deep" r={10}/><P f="cream" d="M206 148q-9 8 0 16q8 -8 0 -16zM264 148q9 8 0 16q-8 -8 0 -16z"/><L f="amber" w={2.5} d="M218 150v12M230 150v12M242 150v12M254 150v12"/></g></>,
  // a table laid for you
  table: () => <><R x={0} y={0} w={320} h={200} f="amber"/><P f="cream" o={0.5} d="M0 0h320v14H0zM0 40h320v14H0zM0 80h320v14H0zM0 120h320v14H0zM0 160h320v14H0z"/><O x={160} y={100} r={70} f="shade"/><O x={160} y={98} r={70} f="cream"/><O x={160} y={98} r={52} f="lagoon-soft"/><O x={160} y={98} r={48} f="cream"/><P f="rose" d="M126 98q0 -30 34 -32q36 2 34 34q-4 30 -36 30q-32 -4 -32 -32z"/><L f="amber" w={5} d="M136 92q14 -16 30 -4t22 -2M134 106q16 -12 28 0t26 -4M144 120q12 -8 28 0"/><O x={148} y={84} r={6} f="brick"/><O x={176} y={106} r={6} f="brick"/><P f="mint-deep" d="M158 98q8 -12 16 -4q-4 10 -16 4zM150 112q-10 -6 -4 -12q8 2 4 12z"/>
    <P f="night" d="M66 48h4v20h4V48h4v20h4V48h4v26q0 6 -7 8v70h-7V82q-6 -2 -6 -8zM248 48q12 6 12 34v18h-7v52h-6z"/></>,
  // two glasses and the evening
  glasses: () => <><O x={232} y={56} r={24} f="cream"/><R x={0} y={164} w={320} h={36} f="brick-deep"/><P f="lagoon-soft" o={0.8} d="M96 56h54q0 50 -23 56v42h15v8H104v-8h15v-42q-23 -6 -23 -56z"/><P f="brick" d="M99 76h48q-3 28 -24 30q-21 -2 -24 -30z"/><P f="lagoon-soft" o={0.9} d="M174 78h48l-6 84h-36z"/><P f="amber" d="M176 98h44l-5 60h-34z"/><P f="cream" d="M172 84q4 -12 14 -8q8 -10 18 -2q12 -4 20 6q2 14 -8 14h-34q-12 2 -10 -10z"/><O x={188} y={118} r={2.5} f="cream"/><O x={200} y={134} r={2.5} f="cream"/><O x={194} y={146} r={2} f="cream"/><L f="night" w={1.3} d="M0 26Q80 52 160 30T320 30"/>{[[34, 37], [74, 41], [116, 39], [160, 30], [204, 25], [286, 26]].map(([x, y]) => <O key={x} x={x} y={y + 4} r={4.5} f="amber"/>)}</>,
};

/** One scene, filling its box like a photo with object-fit: cover. */
export function Scene({ name, className = "" }) {
  const draw = SCENES[name] ?? SCENES.harbor;
  return <svg className={`boston-art ${className}`} viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <rect width="320" height="200" fill={c(SKY[name] ?? SKY.harbor)}/>{draw()}</svg>;
}
export const AreaArt = ({ area, className }) => <Scene name={sceneForArea(area)} className={className}/>;
export const PlaceArt = ({ place, className }) => <Scene name={sceneForPlace(place)} className={className}/>;
export const SCENE_NAMES = Object.keys(SCENES);
