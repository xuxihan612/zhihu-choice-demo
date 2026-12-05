#!/usr/bin/env python3
"""Build a multi-scenario browser dataset from per-scenario approved exports.

Emits window.SCENARIO_DATA keyed by scenario id, plus the original flat
window.META / KIND_LABEL / SOURCES / DEMO_STATS pointing at the default
scenario so existing consumers keep working unchanged.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "scripts"))

from aiworks_pipeline.common import dump_json, sha256_text  # noqa: E402
from build_demo_data import build, kind_label  # noqa: E402

# scenario id -> (approved export, prepared candidates, scenario config, expected source count)
SCENARIOS: dict[str, tuple[str, str, str, int | None]] = {
    "coffee": (
        "runs/approved-v1/approved-extractions.json",
        "runs/prepared-v1.json",
        "scenarios/coffee.json",
        29,
    ),
    "grad": (
        "runs/grad-v1/approved-v1/approved-extractions.json",
        "runs/grad-v1/prepared.json",
        "scenarios/grad.json",
        None,
    ),
}

TITLES = {"coffee": "家用咖啡机", "grad": "考研还是工作"}


def js(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def main() -> int:
    project_root = ROOT.parent
    parser = argparse.ArgumentParser(description="Build the multi-scenario Demo dataset")
    parser.add_argument("--default", default="coffee", choices=sorted(SCENARIOS))
    parser.add_argument("--outputs", nargs="+", default=[str(project_root / "dist" / "data.js")])
    args = parser.parse_args()

    bundle: dict[str, Any] = {}
    summary: dict[str, Any] = {}
    for sid, (approved, prepared, scenario_path, expect) in SCENARIOS.items():
        meta, sources, stats = build(ROOT / approved, ROOT / prepared,
                                     ROOT / scenario_path, expect_sources=expect)
        labels = kind_label(ROOT / scenario_path)
        bundle[sid] = {
            "id": sid,
            "title": TITLES.get(sid, sid),
            "meta": meta,
            "kindLabel": labels,
            "sources": sources,
            "stats": stats,
        }
        summary[sid] = {"sources": stats["source_count"], "claims": stats["claim_count"]}

    default = args.default
    # 首屏只带默认场景；其余场景拆成 data-<id>.js，由页面在切换时按需加载。
    registry = {sid: {"title": bundle[sid]["title"], "file": f"data-{sid}.js"}
                for sid in bundle if sid != default}
    header = ("/* Generated from per-scenario approved-extractions.json. Reviewed claims only; "
              "AI dual review plus AI adjudication, not human double review. */\n")
    text = (
        header
        + "window.SCENARIO_DATA = " + js({default: bundle[default]}) + ";\n"
        + f"window.SCENARIO_FILES = {js(registry)};\n"
        + f"window.DEFAULT_SCENARIO = {js(default)};\n"
        + "/* Backward-compatible flat views of the default scenario. */\n"
        + f"window.META = window.SCENARIO_DATA[{js(default)}].meta;\n"
        + f"window.KIND_LABEL = window.SCENARIO_DATA[{js(default)}].kindLabel;\n"
        + f"window.SOURCES = window.SCENARIO_DATA[{js(default)}].sources;\n"
        + f"window.DEMO_STATS = window.SCENARIO_DATA[{js(default)}].stats;\n"
    )

    hashes = {}
    extra_bytes = {}
    for output in args.outputs:
        target = Path(output)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding="utf-8", newline="\n")
        hashes[str(target)] = sha256_text(text)
        for sid in registry:
            lazy_text = (header
                         + f"window.SCENARIO_DATA[{js(sid)}] = " + js(bundle[sid]) + ";\n")
            lazy_target = target.parent / registry[sid]["file"]
            lazy_target.write_text(lazy_text, encoding="utf-8", newline="\n")
            hashes[str(lazy_target)] = sha256_text(lazy_text)
            extra_bytes[registry[sid]["file"]] = len(lazy_text.encode("utf-8"))

    report = {
        "default_scenario": default,
        "scenarios": summary,
        "bytes": len(text.encode("utf-8")),
        "lazy_files_bytes": extra_bytes,
        "output_sha256": hashes,
        "human_double_review_completed": False,
    }
    dump_json(ROOT / "runs" / "multi-scenario-manifest.json", report)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
