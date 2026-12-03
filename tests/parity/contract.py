"""The keys soundcalc's TOML loader reads, found by reading its source.

The Studio's parameter forms describe these keys by hand (labels, help,
types: src/workbench/params.ts). soundcalc changes often, so a key it starts
or stops reading must not go unnoticed: the parity test compares this list
with the form's metadata and fails, naming the key.

No soundcalc code runs here. Python's `ast` module parses the source into a
syntax tree, and we look for the patterns the loader uses:
    section["key"]                    a required key
    section.get("key", default)       an optional one
    config["swirl"]["key"] via `swirl_config = config["swirl"]`
    lookup_section["key"] / .get(...)  keys of [[circuits.lookups]]
plus helpers a builder calls with the section (cls._field(config, section)).

Usage: collect(soundcalc_root) -> dict (see the end of this file).
"""

import ast
from pathlib import Path


def _string_keys(node: ast.AST, variable: str) -> dict[str, bool]:
    """Keys read from `variable`: name -> required (True for ["key"], False for .get)."""
    keys: dict[str, bool] = {}
    for sub in ast.walk(node):
        if (
            isinstance(sub, ast.Subscript)
            and isinstance(sub.value, ast.Name)
            and sub.value.id == variable
            and isinstance(sub.slice, ast.Constant)
            and isinstance(sub.slice.value, str)
        ):
            keys[sub.slice.value] = True
        if (
            isinstance(sub, ast.Call)
            and isinstance(sub.func, ast.Attribute)
            and sub.func.attr == "get"
            and isinstance(sub.func.value, ast.Name)
            and sub.func.value.id == variable
            and sub.args
            and isinstance(sub.args[0], ast.Constant)
            and isinstance(sub.args[0].value, str)
        ):
            keys.setdefault(sub.args[0].value, False)
    return keys


def _tuple_first_strings(tree: ast.Module, name: str) -> list[str]:
    """First strings of the tuples in a module-level `NAME = ((...), ...)`."""
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == name for t in node.targets):
            return [item.elts[0].value for item in node.value.elts]  # type: ignore[attr-defined]
    raise LookupError(name)


def collect(soundcalc_root: str) -> dict:
    root = Path(soundcalc_root) / "soundcalc"
    tree = ast.parse((root / "zkvms" / "zkvm.py").read_text())
    functions = {node.name: node for node in ast.walk(tree) if isinstance(node, ast.FunctionDef)}

    # protocol_family -> builder, from the if-chain in _build_circuit_from_section.
    families: dict[str, str] = {}
    for node in ast.walk(functions["_build_circuit_from_section"]):
        if isinstance(node, ast.If) and isinstance(node.test, ast.Compare):
            family = node.test.comparators[0].value  # type: ignore[attr-defined]
            call = next(n for n in ast.walk(node.body[0]) if isinstance(n, ast.Call))
            families[family] = call.func.attr  # type: ignore[attr-defined]

    swirl_tree = ast.parse((root / "circuits" / "swirl" / "circuit.py").read_text())
    result: dict = {"families": {}, "zkvmTables": {}}
    for family, builder_name in families.items():
        builder = functions[builder_name]
        keys = _string_keys(builder, "section")
        # Helpers called with the section, e.g. cls._field(config, section).
        for call in ast.walk(builder):
            if (
                isinstance(call, ast.Call)
                and isinstance(call.func, ast.Attribute)
                and call.func.attr in functions
                and any(isinstance(a, ast.Name) and a.id == "section" for a in call.args)
            ):
                for key, required in _string_keys(functions[call.func.attr], "section").items():
                    keys[key] = keys.get(key, False) or required
        # SWIRL reads its proof-shape keys in a loop over PROOF_SHAPE_INPUTS.
        if any(isinstance(n, ast.Name) and n.id == "PROOF_SHAPE_INPUTS" for n in ast.walk(builder)):
            for key in _tuple_first_strings(swirl_tree, "PROOF_SHAPE_INPUTS"):
                keys.setdefault(key, False)
        # A zkVM-wide table, read as `x = config["table"]` then x["key"].
        for assign in ast.walk(builder):
            if (
                isinstance(assign, ast.Assign)
                and isinstance(assign.value, ast.Subscript)
                and isinstance(assign.value.value, ast.Name)
                and assign.value.value.id == "config"
            ):
                table = assign.value.slice.value  # type: ignore[attr-defined]
                variable = assign.targets[0].id  # type: ignore[attr-defined]
                result["zkvmTables"][table] = sorted(_string_keys(builder, variable))
        keys.pop("protocol_family", None)
        result["families"][family] = {
            "required": sorted(k for k, r in keys.items() if r),
            "optional": sorted(k for k, r in keys.items() if not r),
        }

    # The field names soundcalc accepts (FIELD_MAP's keys).
    fields_tree = ast.parse((root / "common" / "fields.py").read_text())
    for node in fields_tree.body:
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == "FIELD_MAP" for t in node.targets):
            result["fields"] = [key.value for key in node.value.keys]  # type: ignore[attr-defined]

    lookup_keys = _string_keys(functions["_parse_lookups_from_toml"], "lookup_section")
    result["lookups"] = {
        "required": sorted(k for k, r in lookup_keys.items() if r),
        "optional": sorted(k for k, r in lookup_keys.items() if not r),
    }
    return result
