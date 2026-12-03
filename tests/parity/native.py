"""Native side of the parity test: soundcalc in CPython.

Usage: python3 native.py <soundcalc_root> <bridge.py> <edit-cases.json>

<soundcalc_root> holds the `soundcalc` package extracted from the same zip
the app ships. Edits are applied with Python's own TOML tools (tomllib to
read, tomli_w to write), independently of the app's TypeScript TOML code,
so the comparison also checks that code.

Prints one JSON object to stdout: {"cases": {...}, "overview": {...}}.
"""

import json
import sys
import tomllib
from pathlib import Path

import tomli_w

soundcalc_root, bridge_path, cases_path = sys.argv[1:4]
sys.path.insert(0, soundcalc_root)
bridge = {}
exec(Path(bridge_path).read_text(), bridge)


def last_line(error: Exception) -> str:
    return f"{type(error).__name__}: {error}".strip().splitlines()[-1]


def run(text: str) -> dict:
    path = Path(soundcalc_root) / "_parity_scenario.toml"
    path.write_text(text)
    try:
        result = json.loads(bridge["_compute_file"](path))
    except Exception as error:
        return {"error": last_line(error)}
    count = bridge["prepare_worst_case"](text)
    worst = [json.loads(bridge["worst_case_at"](i)) for i in range(count)]
    return {"result": result, "worstCase": worst}


out = {}
for preset in json.loads(bridge["list_presets"]()):
    out[f"preset:{preset['id']}"] = run(bridge["preset_toml"](preset["id"]))

for name, (preset_id, overrides) in json.loads(Path(cases_path).read_text()).items():
    config = tomllib.loads(bridge["preset_toml"](preset_id))
    for circuit_name, fields in overrides.items():
        next(c for c in config["circuits"] if c["name"] == circuit_name).update(fields)
    out[f"edit:{name}"] = run(tomli_w.dumps(config))

print(json.dumps({"cases": out, "overview": json.loads(bridge["overview"]())}))
