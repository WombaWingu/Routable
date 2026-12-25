"""Boston's public-domain layers -> public/city, the drawing under the lights in Your Boston (docs/architecture/living-city.md):
middle.json and outer.json, its water, parks and streets; and every roof of the city and of ten towns round it, in squares, in three levels of
detail. The same input gives the same files.

  python -I scripts/city/build.py <raw folder> [--check]      (pip install duckdb; the raw folder is scripts/places/fetch.py's)

--check writes nothing and fails if the files in the repository aren't the ones this input gives. No network. It reads only layers that
sources.json beside them lists as public domain, with the checksum it says; what it read and what came out is in scripts/city/sources.json.

Everything is in metres round ORIGIN (x east, y south: projector() in lib/replay.mjs), simplified, rounded to STEP metres and written as
text, each point as the way from the one before it (readLines in app/living-city/town.js). middle.json has every line that touches MIDDLE and
is whole by itself there; outer.json has the rest, for whoever looks further out. The roofs lie in <checksum>/<level>/<i>_<j>.json, so a phone may
keep a square for good: another build has other names (readRoofs in town.js, public/_headers).
"""
import collections, gzip, hashlib, json, math, pathlib, re, shutil, sys, tempfile, zipfile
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
TOWNS = {49: "Cambridge", 274: "Somerville", 46: "Brookline", 248: "Revere", 57: "Chelsea", 93: "Everett", 176: "Medford", 346: "Winthrop", 314: "Watertown", 207: "Newton"}
FREE = ("PDDL", "Public record")  # whoever wants may use it: the city's word for its layers, and the state's for its own

named = json.loads((RAW / "sources.json").read_text())
db = duckdb.connect()
db.execute("LOAD spatial; SET threads TO 1")  # with more, shapes are joined in the order the threads finish, and no two runs agree
read = {}


def source(file):
    """A raw file, if it's the one sources.json names and anybody may use it."""
    about = named[file]
    assert about["licence"].startswith(FREE), f"{file} isn't free for anyone to use"
    assert digest((RAW / file).read_bytes()) == about["sha256"], f"{file} isn't the file sources.json names"
    read[file] = {key: about[key] for key in ("who", "licence", "url", "read", "sha256")}
    return RAW / file


for name in LAYERS:
    file = source(f"{name}.geojson")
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

# Past the city line no water may be only closed off: two long straight lines with a sharp corner between them, away from the city's own shore.
db.execute("CREATE TABLE land AS SELECT ST_MakeValid(ST_SimplifyPreserveTopology(ST_Union_Agg(g), 6)) AS g FROM outline")
for ring in water:
    for (ax, ay), (bx, by), (cx, cy) in zip(ring[-1:] + ring[:-1], ring, ring[1:] + ring[:1]):
        turn = abs((math.degrees(math.atan2(cy - by, cx - bx) - math.atan2(by - ay, bx - ax)) + 540) % 360 - 180)
        if bx < 9600 and min(math.hypot(bx - ax, by - ay), math.hypot(cx - bx, cy - by)) > 200 and turn > 60:
            assert db.execute("SELECT ST_Distance(ST_Boundary(g), ST_Point(?, ?)) < 60 FROM land", [bx, by]).fetchone()[0], f"no shore: the corner at {bx:.0f}, {by:.0f}. CLOSED_OFF takes such shapes out"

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

# ---- roofs: every house of the city, from its planning department, with its height; and of ten towns round it, from the state, which has none
with tempfile.TemporaryDirectory() as folder:
    def shapes(file, ending):
        """The one file with that ending in a zip, unpacked: the database reads no zips."""
        with zipfile.ZipFile(source(file)) as packed:
            packed.extractall(pathlib.Path(folder) / file)
        return next((pathlib.Path(folder) / file).glob(f"*{ending}"))

    plan = "ST_MakeValid(ST_Affine(ST_Force2D({}), %r, 0, 0, %r, %r, %r))" % (KX, -KY, -KX * ORIGIN[1], KY * ORIGIN[0])
    db.execute(f"""CREATE TABLE roofs AS SELECT 'city' AS who, OGC_FID::BIGINT AS id, IEL_TYPE AS type, BLDG_HGT_2010 * .3048 AS h, {plan.format('geom')} AS g FROM ST_Read('{shapes('buildings.zip', '.geojson')}')
      WHERE geom IS NOT NULL AND coalesce(IEL_TYPE, 'BLDG') NOT IN ('FOUNDATION', 'CONSTRUCT', 'RUIN', 'MOBILE', 'OVHD-WALKWAY')""")
    for number in TOWNS:
        db.execute(f"""INSERT INTO roofs SELECT 'town', {number} * 1000000 + OGC_FID, 'BLDG', NULL, {plan.format("ST_Transform(geom, 'EPSG:26986', 'EPSG:4326', always_xy := true)")}
          FROM ST_Read('{shapes(f'towns-{number}.zip', '.shp')}') WHERE geom IS NOT NULL AND TOWN_ID <> 35""")
db.execute(f"""CREATE TABLE houses AS SELECT who, id, type, h, g, ST_Area(g) AS a, ST_X(ST_Centroid(g)) AS x, ST_Y(ST_Centroid(g)) AS y FROM roofs WHERE ST_Area(g) >= 14;
  DELETE FROM houses WHERE NOT ST_Contains({FRAME}, ST_Point(x, y));
  ALTER TABLE houses ADD COLUMN i INT; ALTER TABLE houses ADD COLUMN j INT; UPDATE houses SET i = floor(x / 1000), j = floor(y / 1000)""")
# a house on the city line is in both: the city's own is kept
db.execute("DELETE FROM houses t WHERE who = 'town' AND EXISTS (SELECT 1 FROM houses c WHERE c.who = 'city' AND c.i BETWEEN t.i - 1 AND t.i + 1 AND c.j BETWEEN t.j - 1 AND t.j + 1 AND ST_Intersects(c.g, ST_Point(t.x, t.y)))")
# Without a height it takes that of the houses of its size round it; in the towns, one by its size. The key says that some are estimated.
db.execute("""UPDATE houses SET h = near.h FROM (SELECT t.id, median(c.h) AS h FROM houses t JOIN houses c ON c.who = 'city' AND c.h > 2 AND abs(c.x - t.x) < 160 AND abs(c.y - t.y) < 160 AND c.a BETWEEN t.a * .4 AND t.a * 2.5
    WHERE t.who = 'city' AND t.h IS NULL AND t.a >= 60 AND t.type IS DISTINCT FROM 'OUTBLDG' GROUP BY t.id HAVING count(*) >= 3) near WHERE houses.id = near.id AND houses.who = 'city';
  UPDATE houses SET h = CASE WHEN type = 'OUTBLDG' OR a < 45 THEN 3.2 WHEN a < 260 THEN 8.5 WHEN a < 700 THEN 10.5 WHEN a < 2500 THEN 13 ELSE 15 END WHERE h IS NULL""")


def tall(h):
    """A height as one letter: (value / 4) squared metres, finer near the ground. 0 is kept for a yard, a hole in the roof before it."""
    return max(1, min(63, round(math.sqrt(max(h, .3)) * 4)))


def write_roofs(shapes, step, ox, oy, yard):
    """[(height, [outer ring, *yards])] -> text: a letter for the height, then the points as in write()."""
    letters = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_"
    out, px, py = [], round(ox / step), round(oy / step)
    for h, polygon in sorted(shapes, key=lambda s: (round(s[1][0][0][1] / 60), s[1][0][0][0], s[1][0][0][1], s[0])):
        for n, ring in enumerate(polygon):
            if n and abs(area(ring[:-1])) < yard:
                continue
            at = [(round(x / step), round(y / step)) for x, y in ring[:-1]]
            points = [p for i, p in enumerate(at) if p != at[i - 1]]
            if len(points) < 3:
                if n:
                    continue
                break
            out.append(letters[0 if n else tall(h)])
            for x, y in points:
                for d in (x - px, y - py):
                    v = d * 2 if d >= 0 else -d * 2 - 1
                    while v > 31:
                        out.append(letters[32 + (v & 31)])
                        v >>= 5
                    out.append(letters[v])
                px, py = x, y
            out.append("!")
    return "".join(out)


def squares(size, step, yard, sql):
    found = collections.defaultdict(list)
    for x, y, h, text in db.execute(sql).fetchall():
        shape = json.loads(text)
        for polygon in shape["coordinates"] if shape["type"] == "MultiPolygon" else [shape["coordinates"]] if shape["type"] == "Polygon" else []:
            found[math.floor(x / size), math.floor(y / size)].append((h, polygon))
    texts = {key: write_roofs(shapes, step, key[0] * size, key[1] * size, yard) for key, shapes in sorted(found.items())}
    return {"size": size, "step": step, "of": {key: text for key, text in texts.items() if text}}


# From far off houses close to each other are one block. Joined square by square and by height, so a tower stays a tower.
db.execute("""CREATE TABLE blocks AS SELECT i, j, CASE WHEN h >= 90 THEN 4 WHEN h >= 48 THEN 3 WHEN h >= 24 THEN 2 WHEN h >= 13 THEN 1 ELSE 0 END AS c, sum(h * a) / sum(a) AS h,
  ST_Buffer(ST_Union_Agg(ST_Buffer(g, 5.5, 1, 'CAP_SQUARE', 'JOIN_MITRE', 2.) ORDER BY who, id), -6, 1, 'CAP_SQUARE', 'JOIN_MITRE', 2.) AS g FROM houses WHERE a >= 55 GROUP BY ALL""")
plain = lambda table, tolerance, where: f"SELECT x, y, h, ST_AsGeoJSON(ST_SimplifyPreserveTopology(g, {tolerance})) FROM {table} WHERE {where} ORDER BY y, x, h"
roofs = {
    "blocks": squares(2000, 3, 700, "SELECT ST_X(ST_Centroid(g)), ST_Y(ST_Centroid(g)), h, ST_AsGeoJSON(ST_SimplifyPreserveTopology(g, 6)) FROM (SELECT i, j, c, h, unnest(ST_Dump(g)).geom AS g FROM blocks) "
              "WHERE ST_Area(g) >= CASE WHEN h >= 48 THEN 350 ELSE 700 END ORDER BY i, j, c, ST_Y(ST_Centroid(g)), ST_X(ST_Centroid(g))"),
    "houses": squares(1000, 1, 60, plain("houses", 1.3, "a >= 30")),
    # The state's outlines are no finer than the level above, so past the city line that one does. But a square the city's roofs reach into has to have
    # all of its houses here: a phone fetches one grade of a square, and nearer must never show fewer.
    "roofs": squares(1000, .5, 12, plain("houses", .55, "who = 'city' OR (i, j) IN (SELECT i, j FROM houses WHERE who = 'city')")),
}

# ---- the files
def part(here):
    some = lambda lines: write([line for line in lines if middle(line) == here])
    ways = {f"{style}{kind}": some(lines) for (style, kind), lines in sorted(streets.items())}
    return {"v": 2, "origin": ORIGIN, "step": STEP, "box": MIDDLE, **({"water": write(water)} if here else {}), "parks": some(parks), "streets": {key: text for key, text in ways.items() if text}}


tiles = {f"{level}/{i}_{j}.json": json.dumps({"roofs": text}, separators=(",", ":")).encode() for level, found in roofs.items() for (i, j), text in found["of"].items()}
mark = hashlib.sha256()
for name, body in sorted(tiles.items()):
    mark.update(name.encode() + b"\0" + body + b"\0")
mark = mark.hexdigest()
made = {"middle.json": {**part(True), "roofs": {"at": mark[:10], **{level: {"size": found["size"], "step": found["step"], "of": " ".join(f"{i},{j}" for i, j in found["of"])} for level, found in roofs.items()}}}, "outer.json": part(False)}
points = lambda lines: sum(map(len, lines))
print(f"{bridges} bridges carried on to the other bank · water {len(water)} rings, {points(water)} points · parks {len(parks)}, {points(parks)} · "
      f"streets {sum(map(len, streets.values()))}, {sum(map(points, streets.values()))} · houses {db.execute('SELECT count(*) FROM houses').fetchone()[0]}")
record = {"made with": "scripts/city/build.py", "from": read, "files": {}, "roofs": {"at": mark[:10], "sha256": mark, "files": len(tiles), "bytes": sum(map(len, tiles.values()))}}
CITY = APP / "public/city"
for name, city in made.items():
    body = json.dumps(city, separators=(",", ":")).encode()
    record["files"][name] = {"sha256": digest(body), "bytes": len(body)}
    print(f"{name}: {len(body) / 1000:.0f} KB, {len(gzip.compress(body, 9, mtime=0)) / 1000:.1f} KB gzipped")
    if CHECK:
        assert (CITY / name).read_bytes() == body, f"public/city/{name} isn't what this input gives"
    else:
        CITY.mkdir(exist_ok=True)
        (CITY / name).write_bytes(body)
for level in roofs:
    sizes = sorted(len(gzip.compress(body, 9, mtime=0)) for name, body in tiles.items() if name.startswith(level))
    print(f"{level}: {len(sizes)} squares, {sum(sizes) / 1000:.0f} KB gzipped, half of them under {sizes[len(sizes) // 2] / 1000:.1f} KB, the largest {sizes[-1] / 1000:.1f}")
if CHECK:
    assert {str(path.relative_to(CITY / mark[:10])): path.read_bytes() for path in (CITY / mark[:10]).rglob("*.json")} == tiles, "the roofs aren't the ones this input gives"
else:
    for old in CITY.iterdir():
        if old.is_dir():
            shutil.rmtree(old)
    for name, body in tiles.items():
        (CITY / mark[:10] / name).parent.mkdir(parents=True, exist_ok=True)
        (CITY / mark[:10] / name).write_bytes(body)
if CHECK:
    assert json.loads(RECORD.read_text()) == record, "scripts/city/sources.json isn't this input's"
    print("the same files")
else:
    RECORD.write_text(json.dumps(record, indent=1, ensure_ascii=False) + "\n")
