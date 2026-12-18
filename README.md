# Swift-Plot

Catalog-first exploration of Observable Plot as a Swift visualization engine.
This repository currently contains a semantic catalog, not a Swift package or a
rendering runtime. All catalog decisions are draft.

## Start here

- [Catalog design](docs/catalog-design.md): data group → family → specimen; semantic selection and split rules.
- [Taxonomy](catalog/taxonomy.yaml): 7 primary data-shape groups and 41 proposed chart families.
- [Official Gallery intake](catalog/sources/plot-gallery.tsv): 221 observed gallery card occurrences, ten sections, provisional family triage.
- [Source registry](catalog/sources/registry.yaml): staged discovery of all identified source collections.
- [Specimens](catalog/specimens/): 17 independently authored, schema-governed first specimens.
- [Rhoe-Graphics alignment](docs/rhoe-alignment.md): prior profile evidence and unresolved boundaries.
- [Discovery plan](docs/discovery-plan.md): systematic source review and completion gates.

Each specimen defines semantic intent, admissible normalized data and context,
constraints, parameter JSON Schema, upstream inspiration links and an original
synthetic example. Plot API sketches are illustrative, not Liquid recipes or
runtime-qualified implementations.

## Verify the catalog

In a Python environment with PyYAML and jsonschema:

```sh
python3 -m pip install -r requirements-catalog.txt
python3 tools/validate_catalog.py
```

With Node available, the validator additionally syntax-checks the fixed
JavaScript snippets without executing Plot. It does not render them or certify
analytical correctness. See the [discovery plan](docs/discovery-plan.md) for
later stages.

The repository uses Apache-2.0. Upstream notebook titles and links are
bibliographic references; no notebooks, upstream data, chart images or example
programs are vendored as part of this catalog.
