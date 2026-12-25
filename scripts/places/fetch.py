# The raw open data the place list and the drawn city are made from. Free: no key, no account, nothing billed, nothing sent.
#   SSL_CERT_FILE=<certifi's cacert.pem> python -I scripts/places/fetch.py <folder outside the repository> [part …]     (pip install duckdb certifi)
# Parts: overture, layers, food, venues, addresses, roofs, land. Without one, the first three at once. sources.json beside the files says what each is, whose, under which
# licence, when it was read and its checksum: the build refuses a file it doesn't name.
# Only sources that state a licence that lets us keep and change them. Left out on purpose: the city's tree-canopy, public-art, mural and
# marker layers (no licence stated), OpenStreetMap (its licence would follow the list), and anything of Google's.
import concurrent.futures as cf, hashlib, json, os, sys, time, urllib.parse, urllib.request
RELEASE = "2026-12-16.0"  # Overture publishes monthly and removes old ones: docs.overturemaps.org/release-calendar
PDDL = "PDDL 1.0 (public domain), as data.boston.gov states for it"
CITY = "https://services.arcgis.com/sFnw0xNflSi8J0uh/arcgis/rest/services"
out, parts = os.path.abspath(sys.argv[1]), sys.argv[2:] or ["overture", "layers", "food"]
os.makedirs(out, exist_ok=True)
AGENT = {"User-Agent": "open-data-build/1.0"}
def get(url, tries=3):
    for left in range(tries - 1, -1, -1):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=120).read()
        except Exception:
            if not left: raise
            time.sleep(2)
def keep(name, body, **about):
    path = os.path.join(out, name)
    if body is not None: open(path, "wb").write(body)
    with open(path, "rb") as f: digest = hashlib.file_digest(f, "sha256").hexdigest()
    print(f"{name}: {about.get('rows')} rows", flush=True)
    return name, {**about, "sha256": digest, "read": time.strftime("%Y-%m-%d", time.gmtime())}

def overture():
    import duckdb
    c = duckdb.connect(); c.execute("install httpfs; load httpfs; install spatial; load spatial; set s3_region='us-west-2'; set http_timeout=60000")
    path = os.path.join(out, "overture-places.parquet")
    c.execute(f"""copy (select id, names.primary as name, cast(taxonomy as json) as taxonomy, confidence, operating_status, websites, cast(addresses as json) as addresses,
        cast(brand as json) as brand, cast(sources as json) as sources, ST_X(geometry) as lng, ST_Y(geometry) as lat
        from read_parquet('s3://overturemaps-us-west-2/release/{RELEASE}/theme=places/type=place/*', hive_partitioning=1)
        where bbox.xmin between -71.20 and -70.92 and bbox.ymin between 42.225 and 42.435 order by id) to '{path}' (format parquet)""")
    # phones and e-mail addresses are never asked for: we don't need them, and some are a person's own
    yield keep("overture-places.parquet", None, rows=c.sql(f"from '{path}'").shape[0], who="Overture Maps Foundation, places", release=RELEASE,
        licence="by record: CDLA-Permissive-2.0, Apache-2.0 or CC0-1.0 (docs.overturemaps.org/attribution)", url="https://docs.overturemaps.org/guides/places/")

# name -> (the city's service, its page on data.boston.gov)
LAYERS = { "neighborhoods": ("BPDA_Neighborhood_Boundaries", "bpda-neighborhood-boundaries"), "open-space": ("OpenSpace", "open-space"),
    "landmarks": ("BLC_Landmarks_Hosted_Approved_Landmarks", "boston-landmarks-commission-blc-landmarks"), "historic-districts": ("BLC_Historic_Districts", "boston-landmarks-commission-blc-historic-districts"),
    "main-streets": ("Main_Streets", "main-street-districts"), "libraries": ("Public_Libraries", "public-libraries"),
    "water": ("Hydrography_Polygon", "hydrography-polygon"), "outline": (None, "city-of-boston-outline-boundary-water-excluded"), "streets": (None, "boston-street-segments-sam-system") }
def layer(name):
    service, page = LAYERS[name]
    about = json.loads(get(f"https://data.boston.gov/api/3/action/package_show?id={page}"))["result"]
    assert "Public Domain" in (about.get("license_title") or ""), f"{page} no longer says it's public domain: {about.get('license_title')}"
    if service is None:  # the portal names the service itself (its file links answer 403 to a script)
        service = next(r["url"] for r in about["resources"] if r["format"] == "ArcGIS GeoServices REST API")
    base = service if service.startswith("http") else f"{CITY}/{service}/FeatureServer"
    if not base.rstrip("/").rsplit("/", 1)[-1].isdigit(): base = f"{base}/{json.loads(get(base + '?f=json'))['layers'][0]['id']}"
    info = json.loads(get(base + "?f=json")); step = min(info.get("maxRecordCount", 1000), 2000)
    count = json.loads(get(base + "/query?where=1%3D1&returnCountOnly=true&f=json"))["count"]
    def page_at(start): return json.loads(get(base + "/query?" + urllib.parse.urlencode({"where": "1=1", "outFields": "*", "outSR": 4326, "f": "geojson",
        "resultOffset": start, "resultRecordCount": step, "orderByFields": info.get("objectIdField", "OBJECTID")})))["features"]
    with cf.ThreadPoolExecutor(4) as pool: found = [f for batch in pool.map(page_at, range(0, count, step)) for f in batch]
    assert len(found) == count, f"{name}: {len(found)} of {count}"
    return keep(f"{name}.geojson", json.dumps({"type": "FeatureCollection", "features": found}).encode(), rows=count, who="City of Boston", licence=PDDL, url=f"https://data.boston.gov/dataset/{page}")
def layers():
    with cf.ThreadPoolExecutor(4) as pool: yield from pool.map(layer, LAYERS)

def food():
    # Every food licence once, with its last inspection. Only the columns we need: the table also names owners, and we never ask for those.
    sql = 'SELECT DISTINCT ON (licenseno) licenseno, businessname, dbaname, address, licstatus, descript, result, resultdttm, expdttm, location FROM "4582bec6-2b4f-4f9e-bc55-cbaa73117f4c" ORDER BY licenseno, resultdttm DESC NULLS LAST'
    rows = json.loads(get("https://data.boston.gov/api/3/action/datastore_search_sql?" + urllib.parse.urlencode({"sql": sql})))["result"]["records"]
    assert len(rows) < 32000, "the city's data store cuts off at 32,000 rows"
    yield keep("inspections.json", json.dumps(rows, ensure_ascii=False).encode(), rows=len(rows), who="City of Boston, Inspectional Services", licence=PDDL, url="https://data.boston.gov/dataset/food-establishment-inspections")
    files = json.loads(get("https://data.boston.gov/api/3/action/package_show?id=active-food-establishment-licenses"))["result"]["resources"]
    sql = f'SELECT businessname, dbaname, licensecat, license_add_dt_tm, latitude, longitude FROM "{next(f["id"] for f in files if f["format"].lower() == "csv")}"'
    rows = json.loads(get("https://data.boston.gov/api/3/action/datastore_search_sql?" + urllib.parse.urlencode({"sql": sql})))["result"]["records"]
    yield keep("food-licences.json", json.dumps(rows, ensure_ascii=False).encode(), rows=len(rows), who="City of Boston, Inspectional Services", licence=PDDL, url="https://data.boston.gov/dataset/active-food-establishment-licenses")

def sql(query):
    return json.loads(get("https://data.boston.gov/api/3/action/datastore_search_sql?" + urllib.parse.urlencode({"sql": query})))["result"]["records"]
def public_domain(dataset):
    about = json.loads(get(f"https://data.boston.gov/api/3/action/package_show?id={dataset}"))["result"]
    assert "Public Domain" in (about.get("license_title") or ""), f"{dataset} no longer says it's public domain: {about.get('license_title')}"
    return f"https://data.boston.gov/dataset/{about['name']}"

def venues():
    # The city's entertainment licences (what a place may put on: a film, a play, live music, games) and the licensing board's
    # (bowling alleys, billiards, members' clubs). A second witness for what isn't food. Never the applicant's or the manager's
    # name, a phone or a comment: only what the place is, where, and until when. Positions are the city's state-plane feet.
    url = public_domain("entertainment-licenses-legacy")
    rows = sql('SELECT license_num, status, license_type, expires, business_name, dba_name, unit_type, address, city, zip, gpsx, gpsy FROM "eb683641-e358-4c2c-95de-c84f32c09147" ORDER BY license_num, unit_type')
    assert len(rows) < 32000, "the city's data store cuts off at 32,000 rows"
    yield keep("entertainment.json", json.dumps(rows, ensure_ascii=False).encode(), rows=len(rows), who="City of Boston, Office of Consumer Affairs and Licensing", licence=PDDL, url=url)
    url = public_domain("licensing-board-licenses")
    rows = sql('SELECT license_num, status, license_category, license_type, expires, business_name, dba_name, opening, closing, address, city, zip, gpsx, gpsy FROM "04dc653b-1789-4374-9669-b07df7233344" ORDER BY license_num')
    assert len(rows) < 32000, "the city's data store cuts off at 32,000 rows"
    yield keep("licensing-board.json", json.dumps(rows, ensure_ascii=False).encode(), rows=len(rows), who="City of Boston, Licensing Board", licence=PDDL, url=url)

SAM = {"street": "St", "st": "St", "avenue": "Ave", "ave": "Ave", "boulevard": "Blvd", "blvd": "Blvd", "square": "Sq", "sq": "Sq", "place": "Pl", "pl": "Pl",
       "drive": "Dr", "dr": "Dr", "road": "Rd", "rd": "Rd", "wharf": "Whf", "way": "Way", "court": "Ct", "terrace": "Ter", "row": "Row", "plaza": "Plz"}
def addresses():
    # The city's own position for each street address our walks' research wrote into a stop ("Mike's Pastry, 300 Hanover St,
    # Boston, MA"), in one query. Only a stop's own words are read: never its position, which came from Google.
    routes = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/routes.json"), encoding="utf-8"))
    wanted = set()
    for walk in routes["plans"]:
        for stop in walk["stops"]:
            for part in stop.get("query", "").split(","):
                words = part.strip().split()
                if len(words) >= 2 and words[0][0].isdigit() and words[-1].lower().strip(".") in SAM:
                    number = words[0].split("-")[0]
                    for n in {number, number.rstrip("ABCDEFGHabcdefgh")}:
                        wanted.add(" ".join([n, *words[1:-1], SAM[words[-1].lower().strip(".")]]))
    listed = ", ".join("'" + a.replace("'", "''") + "'" for a in sorted(wanted))
    url = public_domain("live-street-address-management-sam-addresses")
    rows = sql(f'SELECT full_address, mailing_neighborhood, zip_code, "POINT_X", "POINT_Y" FROM "6d6cfc99-6f26-4974-bbb3-17b5dbad49a9" WHERE full_address IN ({listed}) ORDER BY full_address, "POINT_X", "POINT_Y"')
    yield keep("addresses.json", json.dumps({"asked": sorted(wanted), "found": rows}, ensure_ascii=False).encode(), rows=len(rows), who="City of Boston, Street Address Management", licence=PDDL, url=url)

# Outlines of houses, for the drawn city only: Boston's own with their heights, and the state's for ten towns round it, by the state's number for each.
# The state says of its data that it's a public record anyone may use, and how to credit it: read on its page on 25 December 2026, and no script can read that.
TOWNS = {49: "Cambridge", 274: "Somerville", 46: "Brookline", 248: "Revere", 57: "Chelsea", 93: "Everett", 176: "Medford", 346: "Winthrop", 314: "Watertown", 207: "Newton"}
STATE = "MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts EOTSS"
RECORD, FILES = f"Public record: may be used by anyone for their purposes. Credit: {STATE}", "https://s3.us-east-1.amazonaws.com/download.massgis.digital.mass.gov/shapefiles"
def roofs():
    url = public_domain("boston-buildings-with-roof-breaks")
    files = json.loads(get("https://data.boston.gov/api/3/action/package_show?id=boston-buildings-with-roof-breaks"))["result"]["resources"]
    yield keep("buildings.zip", get(next(f["url"] for f in files if f["format"] == "GeoJSON")), who="City of Boston, Planning Department", licence=PDDL, url=url)
    for number, name in TOWNS.items():
        yield keep(f"towns-{number}.zip", get(f"{FILES}/structures/structures_poly_{number}.zip"), what=f"Building structures of {name}", who=STATE, licence=RECORD, url="https://www.mass.gov/info-details/massgis-data-building-structures-2-d")

# The streets, parks and water round Boston, for the drawn city: three files of the whole state (217 MB), of which scripts/city/build.py keeps what lies on the map.
def land():
    for name, file, what, page in (("state-streets.zip", "MassDOT_Roads_SHP", "MassGIS-MassDOT Roads", "massgis-data-massachusetts-department-of-transportation-massdot-roads"),
            ("state-parks.zip", "openspace", "Protected and Recreational OpenSpace", "massgis-data-protected-and-recreational-openspace"), ("state-water.zip", "hydro25k", "MassDEP Hydrography (1:25,000)", "massgis-data-massdep-hydrography-125000")):
        yield keep(name, get(f"{FILES}/state/{file}.zip"), what=what, who=STATE, licence=RECORD, url=f"https://www.mass.gov/info-details/{page}")

# all parts at once: they wait on different servers, not on this machine
with cf.ThreadPoolExecutor(3) as pool: found = dict(item for part in pool.map(lambda p: list({"overture": overture, "layers": layers, "food": food, "venues": venues, "addresses": addresses, "roofs": roofs, "land": land}[p]()), parts) for item in part)
listing = os.path.join(out, "sources.json")
known = json.load(open(listing)) if os.path.exists(listing) else {}
json.dump({**known, **found}, open(listing, "w"), indent=1, sort_keys=True)
