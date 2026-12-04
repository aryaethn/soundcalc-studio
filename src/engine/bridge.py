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
from soundcalc.report_md import (
    _SUMMARY_EXCLUDE,
    _SUMMARY_MAX_EXPECTED_PROOF_SIZE_KIB,
    _SUMMARY_MIN_SECURITY_BITS,
    _best_security_across_circuits,
    _build_zkvm_report,
    _collect_zkvm_summary,
    _is_shown_in_summary,
)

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
        # Try building it (about 27 ms for all presets together) so the
        # picker can mark presets whose config is incomplete upstream.
        try:
            zkVM.load_from_toml(toml_path)
            problem = None
        except Exception as error:
            problem = f"{type(error).__name__}: {error}"
        presets.append(
            {
                "id": directory.name,
                "name": header["name"],
                "version": header.get("version"),
                "problem": problem,
            }
        )
    return json.dumps(presets)


def overview() -> str:
    """Every preset as one row of soundcalc's summary table (summary.md).

    Run at build time to make the Overview's snapshot. The rows come from
    soundcalc's own summary code (private, like the verdict above), and
    `inSoundcalcSummary` is soundcalc's own filter, so the Overview always
    matches soundcalc's summary.md. Presets that fail to load are listed
    with the error instead.
    """
    zkvms = []
    for preset in json.loads(list_presets()):
        entry = {"id": preset["id"], "name": preset["name"], "version": preset["version"]}
        if preset["problem"] is not None:
            zkvms.append({**entry, "problem": preset["problem"]})
            continue
        s = _collect_zkvm_summary(zkVM.load_from_toml(_preset_path(preset["id"])))
        zkvms.append(
            {
                **entry,
                "problem": None,
                "securityBits": s.security_bits,
                "regime": s.security_regime,
                "expectedProofSizeKib": s.final_expected_proof_size_kib,
                "worstProofSizeKib": s.final_proof_size_kib,
                "proofSystem": s.proof_system,
                "field": s.field,
                "circuitCount": s.num_circuits,
                "inSoundcalcSummary": _is_shown_in_summary(s),
            }
        )
    summary_rule = {
        "minSecurityBits": _SUMMARY_MIN_SECURITY_BITS,
        "maxExpectedProofSizeKib": _SUMMARY_MAX_EXPECTED_PROOF_SIZE_KIB,
        "excluded": sorted(_SUMMARY_EXCLUDE),
    }
    return json.dumps({"summaryRule": summary_rule, "zkvms": zkvms}, allow_nan=False)


def preset_toml(preset_id: str) -> str:
    """The preset's TOML text, untouched. The page applies edits to it."""
    return _preset_path(preset_id).read_text()


SCENARIO_PATH = Path("/tmp/studio_scenario.toml")


def compute_toml(text: str) -> str:
    """Compute from TOML text, through soundcalc's public file loader."""
    SCENARIO_PATH.write_text(text)
    return _compute_file(SCENARIO_PATH)


def compute(preset_id: str) -> str:
    """Compute a preset straight from its file (used by the native parity reference)."""
    return _compute_file(_preset_path(preset_id))


def _compute_file(toml_path: Path) -> str:
    vm = zkVM.load_from_toml(toml_path)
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


# ---- soundcalc's own markdown report ----

REPORT_PATH = Path("/tmp/studio_report.toml")


def report_markdown(text: str) -> str:
    """The report soundcalc's main.py writes to reports/<zkvm>.md, for this
    scenario: same function, same arguments (every circuit inlined when
    there are several). Slow like the worst case: it includes worst-case
    sizes."""
    REPORT_PATH.write_text(text)
    vm = zkVM.load_from_toml(REPORT_PATH)
    return _build_zkvm_report(vm, multi_circuit=len(vm.get_circuits()) > 1)


# ---- Worst-case proof size (slow: up to ~440 ms for all of ZisK) ----
# Run by the second worker one circuit at a time, so the worker can stop
# between circuits when a newer edit makes the job outdated.

WORST_CASE_PATH = Path("/tmp/studio_worst_case.toml")
_worst_case_circuits = []


def prepare_worst_case(text: str) -> int:
    """Load a scenario for worst-case sizing; returns the number of circuits."""
    global _worst_case_circuits
    WORST_CASE_PATH.write_text(text)
    _worst_case_circuits = zkVM.load_from_toml(WORST_CASE_PATH).get_circuits()
    return len(_worst_case_circuits)


def worst_case_at(index: int) -> str:
    """Worst-case proof size (no Merkle path sharing) of one prepared circuit."""
    circuit = _worst_case_circuits[index]
    bits = None if circuit.proof_size_todo else circuit.get_proof_size_bits()
    return json.dumps(
        {
            "name": circuit.get_name(),
            "worstProofSizeBits": bits,
            "worstProofSizeKib": None if bits is None else bits // KIB,
        }
    )


# ---- Sweeps: one circuit's parameters varied over a range ----
# Each circuit is built only from its own TOML section plus the [zkevm]
# header (see soundcalc's zkVM.load_from_toml), so a point that changes one
# circuit needs only that circuit rebuilt. The others are computed once, and
# soundcalc's own verdict code combines them with each new point: the same
# verdict as a full computation, much faster (the parity test checks this).

SWEEP_BASE_PATH = Path("/tmp/studio_sweep_base.toml")
SWEEP_POINT_PATH = Path("/tmp/studio_sweep_point.toml")
_sweep = {}


def _memoize_security(circuit):
    """Compute a circuit's security levels once; later calls return them."""
    levels = circuit.get_security_levels()
    circuit.get_security_levels = lambda: levels
    return levels


def prepare_sweep(text: str, circuit_name: str) -> str:
    """Load the base scenario and precompute every circuit except the swept one."""
    SWEEP_BASE_PATH.write_text(text)
    circuits = zkVM.load_from_toml(SWEEP_BASE_PATH).get_circuits()
    index = [c.get_name() for c in circuits].index(circuit_name)
    for i, circuit in enumerate(circuits):
        if i != index:
            _memoize_security(circuit)
    _sweep.clear()
    _sweep.update(circuits=circuits, index=index)
    return json.dumps({"circuitIndex": index, "isFinal": index == len(circuits) - 1})


def sweep_batch(texts_json: str, worst_case: bool) -> str:
    """Compute several points. Each text is the [zkevm] header plus the swept circuit's section."""
    results = []
    for text in json.loads(texts_json):
        try:
            results.append(_sweep_point(text, worst_case))
        except Exception as error:
            results.append({"error": f"{type(error).__name__}: {error}".strip().splitlines()[-1]})
    return json.dumps(results, allow_nan=False)


def _sweep_point(text: str, worst_case: bool) -> dict:
    SWEEP_POINT_PATH.write_text(text)
    # Through soundcalc's public loader, like every other computation here.
    circuit = zkVM.load_from_toml(SWEEP_POINT_PATH).get_circuits()[0]
    levels = _memoize_security(circuit)
    circuits = list(_sweep["circuits"])
    circuits[_sweep["index"]] = circuit
    best = _best_security_across_circuits(circuits)
    expected = None if circuit.proof_size_todo else circuit.get_expected_proof_size_bits()
    worst = None if circuit.proof_size_todo or not worst_case else circuit.get_proof_size_bits()
    return {
        "verdict": {
            "securityBits": best["security_bits"],
            "regime": best["regime"],
            "weakestCircuit": best["circuit"].get_name() if best["circuit"] else None,
        },
        "circuit": {
            "name": circuit.get_name(),
            "securityLevels": levels,
            "expectedProofSizeKib": None if expected is None else expected // KIB,
            "worstProofSizeKib": None if worst is None else worst // KIB,
        },
    }
