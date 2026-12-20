#!/usr/bin/env python3
"""Checks the skill folder against the Agent Skills format limits.

Run from the repository root: python3 scripts/check_skill.py
"""
import pathlib
import re
import sys

SKILL = pathlib.Path("skills/rinato-guard")
errors = []

text = (SKILL / "SKILL.md").read_text(encoding="utf-8")
match = re.match(r"---\n(.*?)\n---\n", text, re.S)
if not match:
    sys.exit("SKILL.md: no frontmatter block")
front = match.group(1)

name = re.search(r"^name: (.+)$", front, re.M)
if not name or name.group(1).strip() != SKILL.name:
    errors.append("name must equal the folder name")
elif not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", name.group(1).strip()) or len(name.group(1).strip()) > 64:
    errors.append("name must be lowercase letters, digits and single hyphens, at most 64 characters")

desc = re.search(r'^description: "(.*)"$', front, re.M)
if not desc:
    errors.append('description must be one double-quoted line')
elif len(desc.group(1)) > 1024:
    errors.append(f"description is {len(desc.group(1))} characters; the limit is 1024")

body_lines = text[match.end():].count("\n")
if body_lines > 500:
    errors.append(f"SKILL.md body is {body_lines} lines; keep it under 500")

# Every reference file named in SKILL.md exists, and every file is named.
named = set(re.findall(r"`references/([a-z-]+\.md)`", text))
present = {p.name for p in (SKILL / "references").glob("*.md")}
for missing in sorted(named - present):
    errors.append(f"SKILL.md names references/{missing}, which does not exist")
for orphan in sorted(present - named):
    errors.append(f"references/{orphan} is not named in SKILL.md")

# Cross-references between reference files point at files that exist.
for ref in sorted((SKILL / "references").glob("*.md")):
    for target in re.findall(r"`([a-z-]+\.md)`", ref.read_text(encoding="utf-8")):
        if target not in present:
            errors.append(f"{ref.name} points at {target}, which does not exist")

if errors:
    print("\n".join(errors))
    sys.exit(1)
print(f"ok: description {len(desc.group(1))}/1024 characters, {len(present)} reference files")
