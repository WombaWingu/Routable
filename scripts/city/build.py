"""Boston's public-domain layers, and the state's public records past the city line -> public/city, the drawing under the lights in Your Boston
(docs/architecture/living-city.md): middle.json, the water, parks and streets of the middle of town; the ground round it and every roof, of the city and of ten
towns, in squares, the roofs in three levels of detail. The same input gives the same files.

  python -I scripts/city/build.py <raw folder> [--check]      (pip install duckdb; the raw folder is scripts/places/fetch.py's)

--check writes nothing and fails if the files in the repository aren't the ones this input gives. No network. It reads only layers that
sources.json beside them lists as public domain or public record, with the checksum it says; what it read and what came out is in scripts/city/sources.json.

Everything is in metres round ORIGIN (x east, y south: projector() in lib/replay.mjs), simplified, rounded to STEP metres and written as
text, each point as the way from the one before it (readLines in app/living-city/town.js). middle.json has what lies in MIDDLE, cut at its edge, and all of
the sea; the squares have the rest. They lie in <checksum>/<level>/<i>_<j>.json, so a phone may keep one for good: another build has other names (readRoofs in
town.js, public/_headers).
"""
import collections, gzip, hashlib, json, math, pathlib, sys, tempfile, zipfile
import duckdb

RAW, CHECK = pathlib.Path(sys.argv[1]), "--check" in sys.argv
APP = pathlib.Path(__file__).resolve().parents[2]
RECORD = pathlib.Path(__file__).resolve().parent / "sources.json"
LAYERS = ["outline", "water", "neighborhoods", "open-space", "streets"]
ORIGIN = (42.3550, -71.0700)
STEP = 2  # metres: half a pixel at the closest the map goes
SQUARE = 4000  # metres: how much ground a phone fetches at a time
MIDDLE = (-4000, -4000, 4000, 4000)  # four of those, x0 y0 x1 y1, that come as one file: Central Square to the airport, Charlestown to Roxbury
EDGES = (-11500, -9600, 9800, 15600)
FRAME = f"ST_MakeEnvelope{EDGES}"  # past Davis Square, Revere Beach and Hyde Park: every place on our list lies in it (EDGE in lib/living-city.mjs)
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


def polygon(ring):
    return "ST_GeomFromText('POLYGON((" + ", ".join(f"{x} {y}" for x, y in [*ring, ring[0]]) + "))')"


PLAN = "ST_MakeValid(ST_Affine(ST_Force2D({}), %r, 0, 0, %r, %r, %r))" % (KX, -KY, -KX * ORIGIN[1], KY * ORIGIN[0])
STATE_PLANE = PLAN.format("ST_Transform(geom, 'EPSG:26986', 'EPSG:4326', always_xy := true)")
NEAR = "ST_Intersects(geom, ST_MakeEnvelope(224000, 882000, 248000, 910000))"  # the frame and a little more, in the state's own metres
unpacked = tempfile.TemporaryDirectory()


def shapes(file, name):
    """The one file of that name in a zip, unpacked: the database reads no zips."""
    with zipfile.ZipFile(source(file)) as packed:
        packed.extractall(pathlib.Path(unpacked.name) / file)
    return next((pathlib.Path(unpacked.name) / file).glob(name))


# ---- water: the harbor, the rivers and the ponds; wetlands are land here. By the city as far as it goes, and past that by the state, tidal flats included.
# Past its line the city's layer only closes some of its water off, with straight lines up to 2.8 km long. That isn't a shore, so it's taken out (points in metres):
CLOSED_OFF = [
    [(-357, -3973), (-558, -4516), (-1775, -4828), (-2570, -5968), (-2754, -6717), (-572, -4930), (-292, -7362), (-36, -7064), (-95, -4681), (-182, -4191)],  # the Mystic above Assembly Row, and the Malden
    [(1262, -3850), (1678, -4381), (1796, -4167), (1368, -3776)],  # Island End River
    [(4294, -4758), (4546, -5133), (4668, -5425), (5245, -5188), (4813, -4583), (4700, -4490), (4560, -4560), (4480, -4690)],  # the top of Chelsea Creek
    [(7710, -1773), (8119, -2071), (8315, -1308), (8200, -1160), (8170, -1420), (8060, -1620), (7900, -1740)],  # the corner of Winthrop's basin
    [(7214, 13280), (7000, 15700), (9900, 15700), (9900, 13300), (9200, 13480), (8500, 13600), (7900, 13560), (7480, 13420)],  # the bay at Weymouth
]
db.execute("CREATE TABLE land AS SELECT ST_MakeValid(ST_SimplifyPreserveTopology(ST_Union_Agg(g), 6)) AS g FROM outline")
db.execute(f"CREATE TABLE closed_off AS SELECT ST_Union_Agg(ST_Buffer(g, 3)) AS g FROM (SELECT unnest([{', '.join(map(polygon, CLOSED_OFF))}]) AS g)")
# The state's shore is coarser than the city's: it stops 45 m short of Boston's own land, and the city's water, which is there, closes the gap.
db.execute(f"""CREATE TABLE theirs AS SELECT ST_Difference(ST_Intersection(ST_Union_Agg(ST_Buffer(w.g, 0)), {FRAME}), (SELECT ST_Buffer(g, 45) FROM land)) AS g
  FROM (SELECT POLY_CODE, {STATE_PLANE} AS g FROM ST_Read('{shapes('state-water.zip', 'HYDRO25K_POLY.shp')}') WHERE geom IS NOT NULL AND {NEAR}) w WHERE POLY_CODE IN (1, 6, 7, 8) AND ST_Area(w.g) > 1500""")
db.execute(f"""CREATE TABLE sea AS SELECT ST_Intersection(ST_Buffer(ST_Union_Agg(ST_Buffer(g, 6)), -6), {FRAME}) AS g FROM (
  SELECT ST_Difference(water.g, closed_off.g) AS g FROM water, closed_off WHERE "TYPE" IN ('Shoreline', 'Stream polygon', 'Pond or Lake') AND ST_Area(water.g) > 1500 UNION ALL SELECT g FROM theirs)""")
water = rings("SELECT ST_AsGeoJSON(ST_SimplifyPreserveTopology(g, 5)) FROM sea", 1500)

# No water may be only closed off: two long straight lines with a sharp corner between them, away from the city's own shore and the state's, or from where the drawing ends.
for ring in water:
    for (ax, ay), (bx, by), (cx, cy) in zip(ring[-1:] + ring[:-1], ring, ring[1:] + ring[:1]):
        turn = abs((math.degrees(math.atan2(cy - by, cx - bx) - math.atan2(by - ay, bx - ax)) + 540) % 360 - 180)
        if min(math.hypot(bx - ax, by - ay), math.hypot(cx - bx, cy - by)) > 200 and turn > 60 and min(abs(bx - EDGES[0]), abs(bx - EDGES[2]), abs(by - EDGES[1]), abs(by - EDGES[3])) > 20:
            assert db.execute("SELECT least(ST_Distance(ST_Boundary(land.g), ST_Point(?, ?)), ST_Distance(ST_Boundary(theirs.g), ST_Point(?, ?))) < 60 FROM land, theirs", [bx, by, bx, by]).fetchone()[0], f"no shore: the corner at {bx:.0f}, {by:.0f}. CLOSED_OFF takes such shapes out"

# ---- parks, squares, burying grounds and wild places, joined so no fence between two of them shows. In Boston by the city, round it by the state
db.execute(f"""CREATE TABLE green AS SELECT ST_Intersection(ST_Union_Agg(ST_Buffer(g, 1)), {FRAME}) AS g FROM (
  SELECT g FROM open_space WHERE ACRES > .12 AND TypeLong NOT IN ('Vacant Land', 'Community Gardens') AND SITE_NAME NOT ILIKE '%harborwalk%' AND SITE_NAME NOT ILIKE '%plaza%' UNION ALL
  SELECT ST_Difference(s.g, land.g) FROM (SELECT TOWN_ID, PRIM_PURP, SITE_NAME, {STATE_PLANE} AS g FROM ST_Read('{shapes('state-parks.zip', 'OPENSPACE_POLY.shp')}') WHERE geom IS NOT NULL AND {NEAR}) s, land
  WHERE TOWN_ID <> 35 AND PRIM_PURP <> 'U' AND SITE_NAME NOT ILIKE '%community garden%' AND ST_Area(s.g) > 500)""")  # U: under water
parks = "SELECT unnest(ST_Dump(ST_SimplifyPreserveTopology(g, 4))).geom AS g FROM green"

# ---- streets: H a highway, M a main street, L any other. The city's alleys and paths aren't drawn, nor tunnels, ramps and driveways. Round it by the state: all of
# them in the towns whose houses we have, and further out only the main ones, so the city goes on into the dark and doesn't stop at a line. The state's classes 2 to 4
# are as large a part of its streets inside Boston as the city's own main streets are (a third).
db.execute(f"""CREATE TABLE ways AS SELECT g, coalesce(st_name, '') || ' ' || coalesce(st_type, '') AS name, 'BOSTON' AS town, CASE WHEN trim(cfcc) IN ('A15', 'A30') THEN 'H' WHEN trim(cfcc) IN ('A21', 'A25', 'A31', 'A35') THEN 'M' ELSE 'L' END AS kind
  FROM streets WHERE f_zlev >= 0 AND t_zlev >= 0 AND trim(cfcc) NOT IN ('A63', 'A70', 'A71', 'A72', 'A73', 'A74', 'A75', '') UNION ALL
  SELECT ST_Intersection(g, {FRAME}), coalesce(STREET_NAM, ''), MGIS_TOWN, CASE WHEN CLASS = 1 THEN 'H' WHEN CLASS < 5 THEN 'M' ELSE 'L' END
  FROM (SELECT CLASS, RDTYPE, STREET_NAM, MGIS_TOWN, {STATE_PLANE} AS g FROM ST_Read('{shapes('state-streets.zip', 'EOTROADS_ARC.shp')}') WHERE geom IS NOT NULL AND {NEAR})
  WHERE MGIS_TOWN <> 'BOSTON' AND RDTYPE < 7 AND (CLASS < 5 OR MGIS_TOWN IN ({', '.join(repr(town.upper()) for town in TOWNS.values())})) AND ST_Intersects(g, {FRAME})""")
db.execute("""CREATE TABLE lines AS SELECT kind, ST_SimplifyPreserveTopology(d.geom, 2.5) AS g FROM (
    SELECT kind, town, name, unnest(ST_Dump(ST_LineMerge(ST_Collect(list(g ORDER BY ST_XMin(g), ST_YMin(g)))))) AS d FROM ways WHERE NOT ST_IsEmpty(g) GROUP BY kind, town, name) WHERE ST_Length(d.geom) > 12""")

# ---- the ground, cut into the middle and the squares round it. A pond is whole in each square it touches: cut, its shore would run along the square's edge
box = lambda x0, y0, x1, y1: f"ST_MakeEnvelope({x0}, {y0}, {x1}, {y1})"
grounds = {None: MIDDLE, **{(i, j): (i * SQUARE, j * SQUARE, (i + 1) * SQUARE, (j + 1) * SQUARE) for j in range(math.floor(EDGES[1] / SQUARE), math.ceil(EDGES[3] / SQUARE)) for i in range(math.floor(EDGES[0] / SQUARE), math.ceil(EDGES[2] / SQUARE))
    if not (MIDDLE[0] <= i * SQUARE < MIDDLE[2] and MIDDLE[1] <= j * SQUARE < MIDDLE[3])}}
db.execute(f"CREATE TABLE ponds AS SELECT g, ST_Intersects(g, {box(*MIDDLE)}) OR ST_Area(g) > 4e6 AS near FROM (SELECT unnest(ST_Dump(ST_SimplifyPreserveTopology(g, 5))).geom AS g FROM sea)")  # what's in the middle, and the sea itself, comes with it


def ground(at, within):
    """What lies in one of them: { water, parks, streets: { H, M, L } }, each as text."""
    here = box(*within)
    wet = rings(f"SELECT ST_AsGeoJSON(g) FROM ponds WHERE {'near' if at is None else f'NOT near AND ST_Intersects(g, {here})'}", 1500)
    ways = {}
    for kind, text in db.execute(f"SELECT kind, ST_AsGeoJSON(ST_Intersection(g, {here})) FROM lines WHERE ST_Intersects(g, {here}) ORDER BY kind, ST_XMin(g), ST_YMin(g), ST_Length(g)").fetchall():
        shape = json.loads(text)
        ways.setdefault(kind, []).extend([shape["coordinates"]] if shape["type"] == "LineString" else [part["coordinates"] for part in shape["geometries"] if part["type"] == "LineString"] if "geometries" in shape else shape["coordinates"] if shape["type"] == "MultiLineString" else [])
    text = {"water": write(wet), "parks": write(rings(f"SELECT ST_AsGeoJSON(ST_Intersection(g, {here})) FROM ({parks}) WHERE ST_Intersects(g, {here})", 700, holes=False)), "streets": {kind: write(some) for kind, some in sorted(ways.items())}}
    return {key: value for key, value in text.items() if value}


ground_of = {at: ground(at, within) for at, within in grounds.items()}

# ---- roofs: every house of the city, from its planning department, with its height; and of ten towns round it, from the state, which has none
db.execute(f"""CREATE TABLE roofs AS SELECT 'city' AS who, OGC_FID::BIGINT AS id, IEL_TYPE AS type, BLDG_HGT_2010 * .3048 AS h, {PLAN.format('geom')} AS g FROM ST_Read('{shapes('buildings.zip', '*.geojson')}')
  WHERE geom IS NOT NULL AND coalesce(IEL_TYPE, 'BLDG') NOT IN ('FOUNDATION', 'CONSTRUCT', 'RUIN', 'MOBILE', 'OVHD-WALKWAY')""")
for number in TOWNS:
    db.execute(f"""INSERT INTO roofs SELECT 'town', {number} * 1000000 + OGC_FID, 'BLDG', NULL, {STATE_PLANE} FROM ST_Read('{shapes(f'towns-{number}.zip', '*.shp')}') WHERE geom IS NOT NULL AND TOWN_ID <> 35""")
unpacked.cleanup()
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
def folder(files):
    """{ <level>/<square>.json: what's in it } -> the folder they go in, named by all of it: the ground and the roofs have one each, so a new one of these leaves the other where a phone has it."""
    mark = hashlib.sha256()
    for name, body in sorted(files.items()):
        mark.update(name.encode() + b"\0" + body + b"\0")
    return mark.hexdigest()


packed = lambda what: json.dumps(what, separators=(",", ":")).encode()
tiles = {"roofs": {f"{level}/{i}_{j}.json": packed({"roofs": text}) for level, found in roofs.items() for (i, j), text in found["of"].items()},
    "ground": {f"ground/{at[0]}_{at[1]}.json": packed(text) for at, text in ground_of.items() if at and text}}
marks = {part: folder(files) for part, files in tiles.items()}
middle = packed({"v": 3, "origin": ORIGIN, "step": STEP, "box": MIDDLE, **ground_of[None], "ground": {"at": marks["ground"][:10], "size": SQUARE, "of": " ".join(f"{at[0]},{at[1]}" for at, text in ground_of.items() if at and text)},
    "roofs": {"at": marks["roofs"][:10], **{level: {"size": found["size"], "step": found["step"], "of": " ".join(f"{i},{j}" for i, j in found["of"])} for level, found in roofs.items()}}})
record = {"made with": "scripts/city/build.py", "from": read, "files": {"middle.json": {"sha256": digest(middle), "bytes": len(middle)}}, **{part: {"at": marks[part][:10], "sha256": marks[part], "files": len(files), "bytes": sum(map(len, files.values()))} for part, files in tiles.items()}}
small = lambda body: len(gzip.compress(body, 9, mtime=0))
print(f"water {len(water)} rings, {sum(map(len, water))} points · streets {db.execute('SELECT count(*) FROM lines').fetchone()[0]} · houses {db.execute('SELECT count(*) FROM houses').fetchone()[0]} · middle.json {len(middle) / 1000:.0f} KB, {small(middle) / 1000:.1f} gzipped")
for level in ["ground", *roofs]:
    sizes = sorted(small(body) for files in tiles.values() for name, body in files.items() if name.startswith(level))
    print(f"{level}: {len(sizes)} squares, {sum(sizes) / 1000:.0f} KB gzipped, half of them under {sizes[len(sizes) // 2] / 1000:.1f} KB, the largest {sizes[-1] / 1000:.1f}")

CITY = APP / "public/city"
wanted = {"middle.json": middle, **{f"{marks[part][:10]}/{name}": body for part, files in tiles.items() for name, body in files.items()}}
there = {str(path.relative_to(CITY)): path for path in CITY.rglob("*") if path.is_file() and path.name != ".DS_Store"}
if CHECK:
    assert set(there) == set(wanted) and all(there[name].read_bytes() == body for name, body in wanted.items()), "public/city isn't what this input gives"
    assert json.loads(RECORD.read_text()) == record, "scripts/city/sources.json isn't this input's"
    print("the same files")
else:
    for name in set(there) - set(wanted):
        there[name].unlink()
    for path in sorted((path for path in CITY.rglob("*") if path.is_dir()), reverse=True):
        if not any(path.iterdir()):
            path.rmdir()
    for name, body in wanted.items():
        (CITY / name).parent.mkdir(parents=True, exist_ok=True)
        (CITY / name).write_bytes(body)
    RECORD.write_text(json.dumps(record, indent=1, ensure_ascii=False) + "\n")
