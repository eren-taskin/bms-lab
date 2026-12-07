#!/usr/bin/env python3
"""Gereksinim-test izlenebilirlik matrisi.

requirements/requirements.yaml dosyasindaki kimlikleri testlerdeki etiketlerle eslestirir:
  C#          [Trait("Req", "SIM-001")]
  TypeScript  test adinda "@REQ-SIM-001"

Kullanim:
  python3 tools/trace.py --release v0.0 [--markdown cikti.md]

Hata (cikis kodu 1):
  * testte gecen ama requirements.yaml'da olmayan kimlik,
  * --release surumune kadar olan, verification: test olan ve hic testi bulunmayan gereksinim.
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
CS_TAG = re.compile(r'\[Trait\(\s*"Req"\s*,\s*"([A-Z]+-\d{3})"\s*\)\]')
TS_TAG = re.compile(r"@REQ-([A-Z]+-\d{3})")


def release_key(release: str) -> tuple[int, ...]:
    return tuple(int(part) for part in release.lstrip("v").split("."))


def collect_tests() -> dict[str, list[str]]:
    found: dict[str, list[str]] = {}
    sources = [(p, CS_TAG) for p in (ROOT / "tests").rglob("*.cs")]
    sources += [
        (p, TS_TAG)
        for p in (ROOT / "web" / "src").rglob("*.test.ts*")
        if "node_modules" not in p.parts
    ]
    for path, pattern in sources:
        for req_id in pattern.findall(path.read_text(encoding="utf-8")):
            found.setdefault(req_id, []).append(str(path.relative_to(ROOT)))
    return found


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--release", required=True, help="ornek: v0.1")
    parser.add_argument("--markdown", help="matrisi bu dosyaya yaz")
    args = parser.parse_args()

    data = yaml.safe_load((ROOT / "requirements" / "requirements.yaml").read_text(encoding="utf-8"))
    requirements = data["requirements"]
    known = {r["id"] for r in requirements}
    tests = collect_tests()
    limit = release_key(args.release)

    errors: list[str] = []
    for req_id in sorted(set(tests) - known):
        errors.append(f"Bilinmeyen gereksinim kimligi {req_id}: {', '.join(sorted(set(tests[req_id])))}")

    rows = []
    for r in requirements:
        files = sorted(set(tests.get(r["id"], [])))
        due = release_key(r["release"]) <= limit
        if files:
            state = "testli"
        elif r["verification"] != "test":
            state = r["verification"]
        elif due:
            state = "EKSIK"
            errors.append(f"{r['id']} ({r['release']}) icin test yok")
        else:
            state = "planli"
        rows.append((r["id"], r["release"], state, r["title"], ", ".join(files)))

    lines = [
        f"# Izlenebilirlik matrisi ({args.release})",
        "",
        "| Kimlik | Surum | Durum | Gereksinim | Testler |",
        "| --- | --- | --- | --- | --- |",
    ]
    lines += [f"| {a} | {b} | {c} | {d} | {e} |" for a, b, c, d, e in rows]
    matrix = "\n".join(lines) + "\n"

    if args.markdown:
        Path(args.markdown).write_text(matrix, encoding="utf-8")
    print(matrix)
    for error in errors:
        print(f"HATA: {error}", file=sys.stderr)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
