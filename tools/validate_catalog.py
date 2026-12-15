#!/usr/bin/env python3
"""Verify catalog structure and fixture schema conformance, not rendering."""
import csv
import json
import shutil
import subprocess
import tempfile
from collections import Counter
from pathlib import Path
import yaml
from jsonschema import Draft202012Validator, FormatChecker, ValidationError

ROOT = Path(__file__).resolve().parents[1]
CAT = ROOT / "catalog"

class UniqueKeyLoader(yaml.SafeLoader):
    pass

def strict_mapping(loader, node, deep=False):
    loader.flatten_mapping(node)
    result = {}
    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)
        if key in result:
            raise ValueError(f"duplicate YAML key: {key!r}")
        result[key] = loader.construct_object(value_node, deep=deep)
    return result

UniqueKeyLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, strict_mapping
)

def read_yaml(path):
    return yaml.load(path.read_text(encoding="utf-8"), Loader=UniqueKeyLoader)

def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))

def require(test, message):
    if not test:
        raise ValueError(message)

def schema_validate(schema, instance):
    Draft202012Validator.check_schema(schema)
    Draft202012Validator(schema, format_checker=FormatChecker()).validate(instance)

def expect_rejection(schema, value, label):
    try:
        schema_validate(schema, value)
    except ValidationError:
        return
    raise ValueError(f"negative fixture accepted: {label}")

def main():
    taxonomy = read_yaml(CAT / "taxonomy.yaml")
    catalog_schema = read_json(ROOT / "schema" / "taxonomy-0.1.0.schema.json")
    specimen_schema = read_json(ROOT / "schema" / "specimen-0.1.0.schema.json")
    schema_validate(catalog_schema, taxonomy)
    Draft202012Validator.check_schema(specimen_schema)

    groups = {g["id"]: g for g in taxonomy["groups"]}
    families = {f["id"]: f for f in taxonomy["families"]}
    require(len(groups) == len(taxonomy["groups"]), "duplicate group ID")
    require(len(families) == len(taxonomy["families"]), "duplicate family ID")
    for f in families.values():
        require(f["group"] in groups, f"unknown group on family {f['id']}")
    registry = read_yaml(CAT / "sources" / "registry.yaml")
    require(len({s["id"] for s in registry["sources"]}) == len(registry["sources"]), "duplicate source ID")

    with (CAT / "sources" / "plot-gallery.tsv").open(encoding="utf-8", newline="") as stream:
        gallery = list(csv.DictReader(stream, delimiter="\t"))
    by_id = {e["occurrence_id"]: e for e in gallery}
    require(len(by_id) == len(gallery), "duplicate gallery occurrence ID")
    counts = Counter(e["section"] for e in gallery)
    require(dict(counts) == registry["gallerySectionCounts"], "gallery section counts differ")
    require(sum(counts.values()) == 221, "R0 snapshot must preserve 221 gallery occurrences")
    for index, entry in enumerate(gallery, 1):
        require(entry["occurrence_id"] == f"PG-{index:03}", "gallery IDs must be stable and ordered")
        require(int(entry["ordinal"]) > 0, "gallery ordinal invalid")
        require(entry["candidate_family"] in families or entry["candidate_family"] in {"feature", "specialized"},
                f"unknown family for {entry['occurrence_id']}")
        expected = "https://observablehq.com/@observablehq/plot-gallery#" + entry["section"]
        require(entry["gallery_section_url"] == expected, "gallery link does not match section")
    for section in counts:
        require([int(e["ordinal"]) for e in gallery if e["section"] == section] == list(range(1, counts[section] + 1)),
                f"non-contiguous section ordinals: {section}")

    ids = set()
    observed_refs = {}
    meta_ok = structural_ok = negative_ok = syntax_ok = 0
    node = shutil.which("node")
    for path in sorted((CAT / "specimens").glob("*/*/*.yaml")):
        s = read_yaml(path)
        schema_validate(specimen_schema, s)
        meta_ok += 1
        sid = s["id"]
        require(sid not in ids, f"duplicate specimen: {sid}")
        ids.add(sid)
        require(s["family"] in families, f"unknown family: {sid}")
        require(s["group"] == families[s["family"]]["group"], f"group/family disagreement: {sid}")
        require(path.relative_to(CAT / "specimens").as_posix() == f"{s['group']}/{s['family']}/{sid}.yaml", f"wrong specimen path: {sid}")
        for reference in s["inspiration"]["gallery"]:
            entry = by_id.get(reference["galleryId"])
            require(entry is not None, f"unknown gallery reference: {sid}")
            require(entry["title"] == reference["title"], f"title mismatch: {sid}")
            require(entry["gallery_section_url"] == reference["gallerySectionUrl"], f"section mismatch: {sid}")
            require(entry["candidate_family"] == s["family"], f"family mismatch: {sid}")
            observed_refs.setdefault(reference["galleryId"], set()).add(sid)

        contracts = [
            (s["input"]["dataSchema"], s["example"]["data"]),
            (s["input"]["contextSchema"], s["example"]["context"]),
            (s["parameters"]["schema"], s["example"]["parameters"]),
        ]
        for contract, example in contracts:
            schema_validate(contract, example)
            structural_ok += 1

        data = s["example"]["data"]
        # Assert closed record role contracts at fixture level; not analytical qualification.
        first_missing = dict(data[0])
        first_missing.pop(next(iter(first_missing)))
        expect_rejection(s["input"]["dataSchema"], [first_missing, *data[1:]], sid + "/missing-role")
        expect_rejection(s["input"]["dataSchema"], [{**data[0], "__unexpected": 1}, *data[1:]], sid + "/extra-role")
        expect_rejection(s["parameters"]["schema"], {**s["example"]["parameters"], "__unexpected": 1}, sid + "/extra-param")
        negative_ok += 3

        if node:
            with tempfile.TemporaryDirectory() as temp:
                js = Path(temp) / "example.js"
                js.write_text(s["example"]["plotCode"], encoding="utf-8")
                subprocess.run([node, "--check", str(js)], check=True, capture_output=True, text=True)
            syntax_ok += 1
    for entry in gallery:
        expected = set(filter(None, entry["seed_specimen_refs"].split(",")))
        require(expected == observed_refs.get(entry["occurrence_id"], set()),
                f"gallery/specimen cross-reference disagreement: {entry['occurrence_id']}")
    coverage = read_yaml(CAT / "coverage.yaml")
    require(coverage["taxonomy"]["groups"] == len(groups), "coverage group mismatch")
    require(coverage["taxonomy"]["families"] == len(families), "coverage family mismatch")
    require(coverage["gallery"]["visibleOccurrences"] == len(gallery), "coverage occurrence mismatch")
    require(coverage["gallery"]["distinctTitles"] == len({e["title"] for e in gallery}), "coverage title mismatch")
    require(coverage["specimens"]["draft"] == len(ids), "coverage specimen mismatch")
    require(coverage["specimens"]["runtimeQualified"] == coverage["specimens"]["implemented"] == 0,
            "R0 must not claim runtime qualification")
    print(json.dumps({
        "status": "PASS_CATALOG_STRUCTURE",
        "groups": len(groups), "families": len(families),
        "gallery_occurrences": len(gallery), "gallery_sections": len(counts),
        "distinct_gallery_titles": len({e["title"] for e in gallery}),
        "specimens": len(ids), "metadata_checks": meta_ok,
        "fixture_schema_checks": structural_ok, "negative_fixture_checks": negative_ok,
        "javascript_syntax_checks": syntax_ok,
        "javascript_syntax_status": "checked" if node else "skipped_node_unavailable",
        "semantic_constraint_execution": "NOT_PERFORMED",
        "plot_runtime_execution": "NOT_PERFORMED",
        "liquid_recipe_execution": "NOT_PERFORMED"
    }, indent=2))

if __name__ == "__main__":
    main()
