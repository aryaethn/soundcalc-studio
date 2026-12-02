"""Glue between the Studio's engine worker and soundcalc.

No math lives here: every number is computed by soundcalc itself. This file
only finds presets, calls soundcalc's public API and turns the results into
JSON for the worker.
"""

import json
import tomllib
from pathlib import Path

import soundcalc
from soundcalc.common.utils import KIB
from soundcalc.zkvms.zkvm import zkVM

# Private in soundcalc (leading underscore), so a refactor may rename it.
# We still call it rather than copy its logic: the verdict must be exactly
# the one soundcalc's own reports show. The parity check catches a rename.
from soundcalc.report_md import _best_security_across_circuits

ZKVMS_DIR = Path(soundcalc.__file__).parent / "zkvms"


def _preset_path(preset_id: str) -> Path:
    # Every preset lives at zkvms/<id>/<id>.toml.
    return ZKVMS_DIR / preset_id / f"{preset_id}.toml"


def list_presets() -> str:
    presets = []
    for directory in sorted(ZKVMS_DIR.iterdir()):
        toml_path = _preset_path(directory.name)
        if not toml_path.is_file():
            continue
        with open(toml_path, "rb") as f:
            header = tomllib.load(f)["zkevm"]
        presets.append(
            {"id": directory.name, "name": header["name"], "version": header.get("version")}
        )
    return json.dumps(presets)


def compute(preset_id: str) -> str:
    vm = zkVM.load_from_toml(_preset_path(preset_id))
    circuits = []
    for circuit in vm.get_circuits():
        if circuit.proof_size_todo:
            expected_bits = None
        else:
            expected_bits = circuit.get_expected_proof_size_bits()
        circuits.append(
            {
                "name": circuit.get_name(),
                "securityLevels": circuit.get_security_levels(),
                "expectedProofSizeBits": expected_bits,
                "expectedProofSizeKib": None if expected_bits is None else expected_bits // KIB,
            }
        )
    best = _best_security_across_circuits(vm.get_circuits())
    verdict = {
        "securityBits": best["security_bits"],
        "regime": best["regime"],  # "UDR", "JBR", ..., "mixed" or "N/A"
        "weakestCircuit": best["circuit"].get_name() if best["circuit"] else None,
    }
    # allow_nan=False: fail loudly instead of emitting Infinity/NaN, which
    # JavaScript's JSON.parse cannot read.
    return json.dumps(
        {"name": vm.get_name(), "version": vm.version, "verdict": verdict, "circuits": circuits},
        allow_nan=False,
    )
