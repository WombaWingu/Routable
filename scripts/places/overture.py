# Overture's places in our box as one JSON row each, for scripts/places/build.mjs: the columns the list is made from and no
# others (no phones, no e-mail addresses). Reads a file, asks nobody. Same file in, same rows out, by id.
#   python -I scripts/places/overture.py <overture-places.parquet>      (pip install duckdb)
import json, sys
import duckdb
rows = duckdb.connect().execute("""select id, name, json_extract_string(taxonomy, '$.primary') as kind, json_extract(taxonomy, '$.hierarchy') as path,
    confidence, operating_status, websites[1] as site, json_extract_string(addresses, '$[0].freeform') as street,
    json_extract_string(addresses, '$[0].locality') as town, json_extract_string(addresses, '$[0].postcode') as zip,
    json_extract_string(brand, '$.names.primary') as brand, json_extract(sources, '$[*].dataset') as datasets,
    json_extract(sources, '$[*].license') as licences, lat, lng
  from read_parquet(?) where name is not null order by id""", [sys.argv[1]]).fetchall()
cols = ["id", "name", "kind", "path", "conf", "status", "site", "street", "town", "zip", "brand", "datasets", "licences", "lat", "lng"]
out = sys.stdout
for row in rows:
    item = dict(zip(cols, row))
    for key in ("path", "datasets", "licences"): item[key] = [json.loads(v) if isinstance(v, str) else v for v in item[key]] if isinstance(item[key], list) else json.loads(item[key]) if item[key] else []
    out.write(json.dumps(item, ensure_ascii=False, separators=(",", ":")) + "\n")
