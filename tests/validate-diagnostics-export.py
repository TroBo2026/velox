"""Validate the published example or supplied local files, without resolving network references."""
import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator

root = Path(__file__).resolve().parents[1]
schema = json.loads((root / "docs/diagnostics-export.schema.json").read_text(encoding="utf-8"))
Draft202012Validator.check_schema(schema)
validator = Draft202012Validator(schema)
paths = list(map(Path, sys.argv[1:])) or [root / "tests/fixtures/diagnostics-synthetic.json"]
for path in paths:
    validator.validate(json.loads(path.read_text(encoding="utf-8")))
print(f"Diagnostics revision 2 schema and {len(paths)} document(s) passed.")
