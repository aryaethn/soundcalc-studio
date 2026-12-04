"""Native side of the parity test: soundcalc in CPython.

Usage: python3 native.py <soundcalc_root> <bridge.py> <edit-cases.json> <sweep-cases.json> <import-cases/>

<soundcalc_root> holds the `soundcalc` package extracted from the same zip
the app ships. Edits are applied with Python's own TOML tools (tomllib to
read, tomli_w to write), independently of the app's TypeScript TOML code,
so the comparison also checks that code.

Sweep points are computed as full scenarios (every circuit, the usual
way), so the comparison checks the app's shortcut of rebuilding only the
swept circuit.

Prints one JSON object to stdout: {"cases": {...}, "overview": {...}, "sweeps": {...}}.
"""

import json
import sys
import tomllib
from pathlib import Path

import tomli_w

sys.path.insert(0, str(Path(__file__).parent))
import contract  # noqa: E402  (tests/parity/contract.py)

soundcalc_root, bridge_path, cases_path, sweeps_path, imports_dir = sys.argv[1:6]
sys.path.insert(0, soundcalc_root)
from soundcalc import report_md  # noqa: E402
from soundcalc.zkvms.zkvm import zkVM  # noqa: E402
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


def apply(config: dict, overrides: dict) -> None:
    """Apply edits in place. Written independently of the app's TypeScript
    (src/state/edits.ts), so the comparison also checks that code:
      "@table" sections are zkVM-wide tables, "lookups/<name>/<field>" keys
      a lookup's field, anything else a circuit's own key."""
    for section, fields in overrides.items():
        for key, value in fields.items():
            if section.startswith("@"):
                config[section[1:]][key] = value
                continue
            circuit = next(c for c in config["circuits"] if c["name"] == section)
            if key.startswith("lookups/"):
                lookup_name, field = key[len("lookups/"):].rsplit("/", 1)
                next(lk for lk in circuit["lookups"] if lk["name"] == lookup_name)[field] = value
            else:
                circuit[key] = value


out = {}
reports = {}


def native_report(text: str) -> str:
    """soundcalc's report, as its main.py builds it, called directly (not
    through the bridge), so the comparison also checks the bridge's path."""
    path = Path(soundcalc_root) / "_parity_report.toml"
    path.write_text(text)
    vm = zkVM.load_from_toml(path)
    return report_md._build_zkvm_report(vm, multi_circuit=len(vm.get_circuits()) > 1)


def run_with_report(key: str, text: str) -> None:
    out[key] = run(text)
    if "error" not in out[key]:
        reports[key] = native_report(text)


def base_text(base_id: str) -> str:
    """A preset's TOML, or for "file:<name>" a file in import-cases/ (a stand-in for a team's own TOML)."""
    if base_id.startswith("file:"):
        return (Path(imports_dir) / f"{base_id[5:]}.toml").read_text()
    return bridge["preset_toml"](base_id)


for preset in json.loads(bridge["list_presets"]()):
    run_with_report(f"preset:{preset['id']}", bridge["preset_toml"](preset["id"]))
for path in sorted(Path(imports_dir).glob("*.toml")):
    run_with_report(f"file:{path.stem}", path.read_text())

for name, (preset_id, overrides) in json.loads(Path(cases_path).read_text()).items():
    config = tomllib.loads(base_text(preset_id))
    apply(config, overrides)
    run_with_report(f"edit:{name}", tomli_w.dumps(config))

def edited(preset_id: str, overrides: dict) -> dict:
    config = tomllib.loads(base_text(preset_id))
    apply(config, overrides)
    return config


def sweep_point(preset_id: str, base: dict, circuit_name: str, values: dict) -> dict:
    config = edited(preset_id, base)
    apply(config, {circuit_name: values})
    text = tomli_w.dumps(config)
    path = Path(soundcalc_root) / "_parity_sweep.toml"
    path.write_text(text)
    try:
        result = json.loads(bridge["_compute_file"](path))
    except Exception as error:
        return {"error": last_line(error)}
    index = next(i for i, c in enumerate(result["circuits"]) if c["name"] == circuit_name)
    bridge["prepare_worst_case"](text)
    worst = json.loads(bridge["worst_case_at"](index))
    circuit = result["circuits"][index]
    return {
        "verdict": result["verdict"],
        "circuit": {
            "name": circuit["name"],
            "securityLevels": circuit["securityLevels"],
            "expectedProofSizeKib": circuit["expectedProofSizeKib"],
            "worstProofSizeKib": worst["worstProofSizeKib"],
        },
    }


sweeps = {}
for name, (preset_id, base, circuit_name, points) in json.loads(Path(sweeps_path).read_text()).items():
    sweeps[name] = [sweep_point(preset_id, base, circuit_name, values) for values in points]

print(
    json.dumps(
        {
            "cases": out,
            "overview": json.loads(bridge["overview"]()),
            "sweeps": sweeps,
            "reports": reports,
            "contract": contract.collect(soundcalc_root),
        }
    )
)
