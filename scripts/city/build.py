"""Boston's public-domain layers -> public/city/middle.json and outer.json, the drawing under the lights in Your Boston
(docs/architecture/living-city.md). The same input gives the same files.

  python -I scripts/city/build.py <raw folder> [--check]      (pip install duckdb; the raw folder is scripts/places/fetch.py's)

--check writes nothing and fails if the files in the repository aren't the ones this input gives. No network. It reads only layers that
sources.json beside them lists as public domain, with the checksum it says; what it read and what came out is in scripts/city/sources.json.

Everything is in metres round ORIGIN (x east, y south: projector() in lib/replay.mjs), simplified, rounded to STEP metres and written as
text, each point as the way from the one before it (readLines in app/living-city/town.js). middle.json has every line that touches MIDDLE and
is whole by itself there; outer.json has the rest, for whoever looks further out.
"""
import gzip, hashlib, json, math, pathlib, re, sys
import duckdb

RAW, CHECK = pathlib.Path(sys.argv[1]), "--check" in sys.argv
APP = pathlib.Path(__file__).resolve().parents[2]
RECORD = pathlib.Path(__file__).resolve().parent / "sources.json"
LAYERS = ["outline", "water", "neighborhoods", "open-space", "streets"]
ORIGIN = (42.3550, -71.0700)
STEP = 2  # metres: half a pixel at the closest the map goes
MIDDLE = (-4100, -3700, 4700, 4300)  # x0 y0 x1 y1 in metres: Fenway to the harbor, Charlestown to Roxbury
FRAME = "ST_MakeEnvelope(-11500, -9600, 9800, 15600)"  # past Davis Square, Revere Beach and Hyde Park: every place on our list lies in it (EDGE in lib/living-city.mjs)
RAD = math.pi / 180
KY = 6371000 * RAD
KX = KY * math.cos(ORIGIN[0] * RAD)

digest = lambda body: hashlib.sha256(body).hexdigest()
named = json.loads((RAW / "sources.json").read_text())
db = duckdb.connect()
db.execute("LOAD spatial; SET threads TO 1")  # with more, shapes are joined in the order the threads finish, and no two runs agree
read = {}
for name in LAYERS:
    file, about = RAW / f"{name}.geojson", named[f"{name}.geojson"]
    assert "PDDL" in about["licence"], f"{name} isn't public domain"
    assert digest(file.read_bytes()) == about["sha256"], f"{name} isn't the file sources.json names"
    read[f"{name}.geojson"] = {key: about[key] for key in ("who", "licence", "url", "read", "sha256")}
    db.execute(f"CREATE TABLE {name.replace('-', '_')} AS SELECT * EXCLUDE geom, ST_MakeValid(ST_Affine(ST_Force2D(geom), {KX}, 0, 0, {-KY}, {-KX * ORIGIN[1]}, {KY * ORIGIN[0]})) AS g "
               f"FROM ST_Read('{file}') WHERE geom IS NOT NULL")


def area(ring):
    return sum(ax * by - bx * ay for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1])) / 2


def rings(sql, least, holes=True):
    """Every ring of every polygon the query gives, the outer one first; none smaller than `least` square metres."""
    out = []
    for (text,) in db.execute(sql).fetchall():
        shape = json.loads(text)
        polygons = shape["coordinates"] if shape["type"] == "MultiPolygon" else [shape["coordinates"]] if shape["type"] == "Polygon" else [p["coordinates"] for p in shape.get("geometries", []) if p["type"] == "Polygon"]
        for polygon in polygons:
            for i, ring in enumerate(polygon):
                if (i and not holes) or abs(area(ring)) < least:
                    if i == 0:
                        break
                    continue
                out.append(ring[:-1])
    return out


def write(lines):
    """[[x, y], ...] lines -> text. Zigzag, five bits a letter; '!' ends a line. No quote, backslash or '<' in the alphabet."""
    letters = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_"
    out, px, py = [], 0, 0
    for line in sorted(lines, key=lambda l: (round(l[0][1] / 400), round(l[0][0] / 400), l[0][0], l[0][1], len(l))):  # near lines follow each other: short ways between them
        points, last = [], None
        for x, y in line:
            at = (round(x / STEP), round(y / STEP))
            if at != last:
                points.append(at)
                last = at
        if len(points) < 2:
            continue
        for x, y in points:
            for d in (x - px, y - py):
                n = d * 2 if d >= 0 else -d * 2 - 1
                while n > 31:
                    out.append(letters[32 + (n & 31)])
                    n >>= 5
                out.append(letters[n])
            px, py = x, y
        out.append("!")
    return "".join(out)


def middle(line):
    """Whether any of a line can be seen in the middle: its box touches it."""
    xs, ys = [x for x, _ in line], [y for _, y in line]
    return max(xs) >= MIDDLE[0] and min(xs) <= MIDDLE[2] and max(ys) >= MIDDLE[1] and min(ys) <= MIDDLE[3]


def soft(line, ring=False):
    """A line drawn by hand, with its corners cut three times over: a shore has none."""
    for _ in range(3):
        cut = [(ax * k + bx * (1 - k), ay * k + by * (1 - k)) for (ax, ay), (bx, by) in zip(line, line[1:] + (line[:1] if ring else [])) for k in (.75, .25)]
        line = cut if ring else [line[0], *cut, line[-1]]
    return line


def polygon(ring):
    return "ST_GeomFromText('POLYGON((" + ", ".join(f"{x} {y}" for x, y in [*ring, ring[0]]) + "))')"


def river(wide, line):
    """The ground a river takes: `wide` metres across where it begins, a third of that where we stop."""
    line = soft(line)
    discs = [f"ST_Buffer(ST_Point({x}, {y}), {wide / 2 * (1 - .67 * i / len(line))})" for i, (x, y) in enumerate(line)]
    return [f"ST_ConvexHull(ST_Union({a}, {b}))" for a, b in zip(discs, discs[1:])]


# ---- water: the harbor, the rivers and the ponds; wetlands are land here. What isn't water and isn't Boston is the land past the city line.
# Past that line the city's layer only closes some of its water off, with straight lines up to 2.8 km long. That isn't a shore, so it's taken out (points in metres):
CLOSED_OFF = [
    [(-357, -3973), (-558, -4516), (-1775, -4828), (-2570, -5968), (-2754, -6717), (-572, -4930), (-292, -7362), (-36, -7064), (-95, -4681), (-182, -4191)],  # the Mystic above Assembly Row, and the Malden
    [(1262, -3850), (1678, -4381), (1796, -4167), (1368, -3776)],  # Island End River
    [(4294, -4758), (4546, -5133), (4668, -5425), (5245, -5188), (4813, -4583), (4700, -4490), (4560, -4560), (4480, -4690)],  # the top of Chelsea Creek
    [(7710, -1773), (8119, -2071), (8315, -1308), (8200, -1160), (8170, -1420), (8060, -1620), (7900, -1740)],  # the corner of Winthrop's basin
    [(7214, 13280), (7000, 15700), (9900, 15700), (9900, 13300), (9200, 13480), (8500, 13600), (7900, 13560), (7480, 13420)],  # the bay at Weymouth
]
# Three rivers go on for a little, drawn by hand: how wide, and the middle of the water. (RIVERS in lib/boston-shape.mjs is for a small map: its Mystic runs through Assembly Row.)
GO_ON = [
    (180, [(-265, -4080), (-450, -4560), (-760, -4850), (-1200, -4950), (-1650, -5110), (-2030, -5390), (-2300, -5720), (-2520, -6120)]),  # the Mystic, to Medford
    (100, [(-8860, -495), (-9250, -720), (-9560, -1020)]),  # the Charles, to Watertown Square
    (120, [(4306, -4450), (4470, -4720), (4700, -4960), (4960, -5120)]),  # Chelsea Creek
]
# The city's sea ends at Winthrop. Off Revere Beach it's ours, drawn by hand for the map in Me.
drawn = json.loads(re.sub(r",\s*]$", "]", re.sub(r"//.*", "", re.search(r"export const OCEAN = (\[.*?\n\]);", (APP / "lib/boston-shape.mjs").read_text(), re.S)[1])))
read["lib/boston-shape.mjs"] = {"who": "ontheway, drawn by hand", "what": "OCEAN, the sea off Winthrop and Revere Beach", "sha256": digest(json.dumps(drawn).encode())}
ours = [polygon(soft([((lng - ORIGIN[1]) * KX, (ORIGIN[0] - lat) * KY) for lat, lng in drawn], ring=True)), *(piece for one in GO_ON for piece in river(*one))]
db.execute(f"CREATE TABLE closed_off AS SELECT ST_Union_Agg(ST_Buffer(g, 3)) AS g FROM (SELECT unnest([{', '.join(map(polygon, CLOSED_OFF))}]) AS g)")
db.execute(f"""CREATE TABLE sea AS SELECT ST_Intersection(ST_Buffer(ST_Union_Agg(ST_Buffer(g, 4)), -4), {FRAME}) AS g FROM (
  SELECT ST_Difference(water.g, closed_off.g) AS g FROM water, closed_off WHERE "TYPE" IN ('Shoreline', 'Stream polygon', 'Pond or Lake') AND ST_Area(water.g) > 1500 UNION ALL SELECT unnest([{', '.join(ours)}]))""")
water = rings("SELECT ST_AsGeoJSON(ST_SimplifyPreserveTopology(g, 5)) FROM sea", 1500)

# ---- the city's own land: the outline, which leaves the water out
db.execute("CREATE TABLE land AS SELECT ST_MakeValid(ST_SimplifyPreserveTopology(ST_Union_Agg(g), 6)) AS g FROM outline")
land = rings("SELECT ST_AsGeoJSON(g) FROM land", 6000)

# ---- parks, squares, burying grounds and wild places, joined so no fence between two of them shows
db.execute(f"""CREATE TABLE green AS SELECT ST_Intersection(ST_Union_Agg(ST_Buffer(g, 1)), {FRAME}) AS g FROM open_space
  WHERE ACRES > .12 AND TypeLong NOT IN ('Vacant Land', 'Community Gardens') AND SITE_NAME NOT ILIKE '%harborwalk%' AND SITE_NAME NOT ILIKE '%plaza%'""")
parks = rings("SELECT ST_AsGeoJSON(ST_SimplifyPreserveTopology(g, 4)) FROM green", 700, holes=False)

# ---- streets. What a neighborhood's houses are like goes with the street, by where its middle is.
STYLE = {  # letter: how its houses stand (STANDS in app/living-city/town.js)
    "Back Bay": "b", "Beacon Hill": "h", "Bay Village": "h", "North End": "n", "South End": "s", "Charlestown": "c", "South Boston": "c", "East Boston": "c",
    "Downtown": "d", "Chinatown": "d", "Leather District": "d", "West End": "d", "South Boston Waterfront": "w", "Fenway": "f", "Longwood": "f", "Mission Hill": "t",
}
# H a highway (no houses on it), M a main street, L a street, S an alley or a path
KIND = "CASE WHEN trim(cfcc) IN ('A15', 'A30') THEN 'H' WHEN trim(cfcc) IN ('A21', 'A25', 'A31', 'A35') THEN 'M' WHEN trim(cfcc) IN ('A73', 'A70', 'A71', 'A72') THEN 'S' ELSE 'L' END"
db.execute(f"""CREATE TABLE ways AS SELECT s.g, coalesce(st_name, '') || ' ' || coalesce(st_type, '') AS name, {KIND} AS kind, coalesce(n.name, '') AS hood
  FROM streets s LEFT JOIN neighborhoods n ON ST_Contains(n.g, ST_LineInterpolatePoint(s.g, .5))
  WHERE f_zlev >= 0 AND t_zlev >= 0 AND trim(cfcc) NOT IN ('A63', 'A74', 'A75', '')""")  # no tunnels, ramps or driveways
streets = {}
for kind, hood, text in db.execute("""SELECT kind, hood, ST_AsGeoJSON(ST_SimplifyPreserveTopology(d.geom, 2.5)) FROM (
    SELECT kind, hood, name, unnest(ST_Dump(ST_LineMerge(ST_Collect(list(g ORDER BY ST_XMin(g), ST_YMin(g)))))) AS d FROM ways GROUP BY kind, hood, name)
    WHERE ST_Length(d.geom) > 12 ORDER BY kind, hood, ST_XMin(d.geom), ST_YMin(d.geom)""").fetchall():
    streets.setdefault((STYLE.get(hood, "t"), kind), []).append(json.loads(text)["coordinates"])

# The city's data ends at the city line, so its bridges end in the middle of the river. They're straight: carried on to the other bank.
db.execute("CREATE TABLE ends (style VARCHAR, kind VARCHAR, x DOUBLE, y DOUBLE, dx DOUBLE, dy DOUBLE)")
tips = {}
for (style, kind), lines in streets.items():
    for line in lines:
        for (x, y), (bx, by) in ((line[0], line[1]), (line[-1], line[-2])):
            tips.setdefault((round(x), round(y)), []).append((style, kind, x, y, bx, by))
for alone in tips.values():
    if len(alone) == 1:
        style, kind, x, y, bx, by = alone[0]
        long = math.hypot(x - bx, y - by) or 1
        db.execute("INSERT INTO ends VALUES (?, ?, ?, ?, ?, ?)", [style, kind, x, y, (x - bx) / long, (y - by) / long])
bridges = 0
for style, kind, x, y, text in db.execute("""SELECT style, kind, x, y, ST_AsGeoJSON(ST_Intersection(sea.g, ST_MakeLine(ST_Point(x, y), ST_Point(x + dx * 700, y + dy * 700))))
    FROM ends, sea WHERE kind IN ('H', 'M') AND ST_Contains(sea.g, ST_Point(x, y)) ORDER BY x, y""").fetchall():
    shape = json.loads(text)
    pieces = [shape["coordinates"]] if shape["type"] == "LineString" else shape["coordinates"]
    end = next((far for near, far in ((piece[0], piece[-1]) for piece in pieces) if math.hypot(near[0] - x, near[1] - y) < 1), None)
    if end and math.hypot(end[0] - x, end[1] - y) < 690:
        streets[style, kind].append([[x, y], [end[0] + (end[0] - x) * .04, end[1] + (end[1] - y) * .04]])
        bridges += 1

# ---- the two files
def part(here, land_too):
    some = lambda lines: write([line for line in lines if middle(line) == here])
    ways = {f"{style}{kind}": some(lines) for (style, kind), lines in sorted(streets.items())}
    return {"v": 1, "origin": ORIGIN, "step": STEP, "box": MIDDLE, "land": write([ring for ring in land if land_too(ring) == here]), **({"water": write(water)} if here else {}),
            "parks": some(parks), "streets": {key: text for key, text in ways.items() if text}}


main = lambda ring: middle(ring) or len(ring) > 60  # the mainland and the large islands are in the first file wherever they lie: the shore is what makes it Boston
made = {"middle.json": part(True, main), "outer.json": part(False, main)}
points = lambda lines: sum(map(len, lines))
print(f"{bridges} bridges carried on to the other bank · water {len(water)} rings, {points(water)} points · land {len(land)}, {points(land)} · parks {len(parks)}, {points(parks)} · "
      f"streets {sum(map(len, streets.values()))}, {sum(map(points, streets.values()))}")
record = {"made with": "scripts/city/build.py", "from": read, "files": {}}
for name, city in made.items():
    body = json.dumps(city, separators=(",", ":")).encode()
    record["files"][name] = {"sha256": digest(body), "bytes": len(body)}
    print(f"{name}: {len(body) / 1000:.0f} KB, {len(gzip.compress(body, 9, mtime=0)) / 1000:.1f} KB gzipped")
    if CHECK:
        assert (APP / "public/city" / name).read_bytes() == body, f"public/city/{name} isn't what this input gives"
    else:
        (APP / "public/city").mkdir(exist_ok=True)
        (APP / "public/city" / name).write_bytes(body)
if CHECK:
    assert json.loads(RECORD.read_text()) == record, "scripts/city/sources.json isn't this input's"
    print("the same files")
else:
    RECORD.write_text(json.dumps(record, indent=1, ensure_ascii=False) + "\n")
