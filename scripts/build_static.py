# -----------------------------------------------------------------------------------------
#   author          : Kutay Coskuner
#   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
#   last update     : 2026-11-29
#   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
#                     Check outputs before relying on them.
# -----------------------------------------------------------------------------------------
"""
Builds vellum as a static site from exactly what git would publish, with the examples as data.

The site is built in a clean copy of the repo's public files (`git ls-files`: tracked plus
untracked-but-not-ignored), so everything gitignored stays out without a list to maintain:
.data/, the (-private) routes, src/lib/-private/, _documentation, .input ... data.example/ is
copied in as /data, so every page shows its example and visitors upload or edit their own
documents in the browser. The result is checked before it counts as done:
- index.html and data/ are there, plus .nojekyll (GitHub Pages hides folders starting with _);
  LICENSE goes next to the site, at the deploy branch's root
- no page of a local-only route was built
- no email address or phone number from your .data/ files appears anywhere in it

Why: a plain `vite build` on this machine prerenders the private CV pages too, and the
production build has no /data at all (the dev server serves it), so every page would fail.

Requires: Python 3.10+ (standard library only), git, Node.js with this repo's node_modules,
and @sveltejs/adapter-static installed (pnpm add -D @sveltejs/adapter-static).

Inputs -> outputs: the repo's public files + data.example/ -> .deploy/docs/ (or --out); a staging
copy in .build-stage/ while it runs, removed afterwards (kept with --keep-stage).

Run: python scripts/build_static.py --help

Gotchas:
- untracked files that aren't ignored ARE published: commit or ignore work in progress first
  (the summary lists them)
- --base must match where the site lives: /vellum for https://<user>.github.io/vellum/,
  nothing for a site at a domain's root
- a site built with --base only works under that path; preview it locally without --base
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# .deploy/ is the deploy branch (an orphan holding only the site) checked out as a worktree;
# GitHub Pages serves its /docs folder
DEFAULTS = {"out": ".deploy/docs", "base": ""}
BRANCH_FILES = ["LICENSE"]  # copied to the deploy branch's root, next to docs/
STAGE = ROOT / ".build-stage"
STAGE_MARK = ".vellum-build-stage"  # only a folder carrying this file is ever deleted
EXAMPLES = "data.example"
PRIVATE_DATA = ROOT / ".data"

# path parts that must never be published; gitignored already, checked again before building
PRIVATE_PARTS = re.compile(r"(^|/)(\.data|_documentation|\.input|\.reports|\.linked_projects|-[^/]*|\(-[^/]*\))(/|$)")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+(\.[\w-]+)+")
PHONE = re.compile(r"\+\d[\d ()/-]{7,}\d")
TEXT_SUFFIXES = {".html", ".js", ".css", ".json", ".md", ".txt", ".svg", ".xml"}

# public in the repo, but not on the site yet: unfinished pages and their examples
NOT_PUBLISHED = re.compile(r"^(src/routes/presentation/|guide/presentation\.md$|data\.example/presentation\.md$|data\.example/images/slide-image-)")


# -----------------------------------------------------------------------------------------
#   cli
# -----------------------------------------------------------------------------------------
def build_parser() -> argparse.ArgumentParser:
    """Defines the CLI; the help text doubles as the bare-run guide."""
    parser = argparse.ArgumentParser(
        prog="python scripts/build_static.py",
        description="Build vellum as a static site from its public files, with data.example/ as /data.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""examples:
  python scripts/build_static.py --run --base /vellum    GitHub Pages: https://<user>.github.io/vellum/ -> .deploy/docs/
  python scripts/build_static.py --run                   site at a domain's root -> .deploy/docs/
  python scripts/build_static.py --run --dry-run         list what would be published, build nothing
  python -m http.server 8080 -d .deploy/docs             preview a build made without --base

see README.md, section "Static site".""",
    )
    parser.add_argument("--run", action="store_true", help="build the site")
    parser.add_argument("--dry-run", action="store_true", help="list the files that would be published, build nothing")
    parser.add_argument("--base", default=None, help=f"sub-path the site lives under, e.g. /vellum (now: '{DEFAULTS['base']}', the root)")
    parser.add_argument("--out", default=None, help=f"output folder, relative to the repo (now: {DEFAULTS['out']})")
    parser.add_argument("--yes", action="store_true", help="replace an existing output folder without asking")
    parser.add_argument("--keep-stage", action="store_true", help=f"keep the staging copy {STAGE.name}/ for inspection")
    return parser


def main(argv: list[str]) -> int:
    """
    Steps:
        1. without --run: print the guide and stop
        2. check git, node and the static adapter
        3. list the public files; stop if any private path is among them
        4. copy them and data.example/ (as static/data) into the staging folder
        5. build there with the base path
        6. move the result to the output folder (asking before replacing one)
        7. check the result: pages, data, no private pages, no personal data
        8. summary
    """
    parser = build_parser()
    args = parser.parse_args(argv)
    if not args.run:
        parser.print_help()
        if argv:
            print("\nNothing run: add --run to start, e.g. python scripts/build_static.py --run " + " ".join(argv))
        return 2 if argv else 0

    base = normalize_base(args.base if args.base is not None else DEFAULTS["base"])
    out = ROOT / (args.out or DEFAULTS["out"])

    # 2. tools: git for the file list; node and the adapter only for a real build
    if not shutil.which("git"):
        print("git not found: install git")
        return 1

    # 3. public files
    files, untracked = public_files()
    leaked = [f for f in files if PRIVATE_PARTS.search(f)]
    if leaked:
        print("Stopped: these private paths are not gitignored and would be published:")
        for f in leaked:
            print(f"  {f}")
        return 1
    examples = sorted(
        p for p in (ROOT / EXAMPLES).rglob("*")
        if p.is_file() and p.name != ".gitkeep" and not NOT_PUBLISHED.match(p.relative_to(ROOT).as_posix())
    )
    print(f"{len(files)} public file(s) from git, {len(examples)} example file(s) as /data, base path '{base or '/'}'")
    if untracked:
        print(f"{len(untracked)} of them are not committed yet and will be published too:")
        for f in untracked:
            print(f"  {f}")
    if args.dry_run:
        print("\nDry run: nothing copied or built.")
        return 0
    problem = check_tools()
    if problem:
        print(problem)
        return 1

    # 4. staging copy
    reset_stage()
    for f in files:
        copy(ROOT / f, STAGE / f)
    for p in examples:
        copy(p, STAGE / "static" / "data" / p.relative_to(ROOT / EXAMPLES))
    print(f"Staged in {STAGE.name}/")

    # 5. build
    print(f"Building (BASE_PATH='{base}') ...")
    env = {**os.environ, "BASE_PATH": base}
    vite = ROOT / "node_modules" / "vite" / "bin" / "vite.js"
    kit = ROOT / "node_modules" / "@sveltejs" / "kit" / "svelte-kit.js"
    # the clean copy has no .svelte-kit/ yet, which tsconfig.json extends
    subprocess.run(["node", str(kit), "sync"], cwd=STAGE, env=env, check=False)
    result = subprocess.run(["node", str(vite), "build"], cwd=STAGE, env=env)
    if result.returncode != 0:
        print(f"\nBuild failed (exit {result.returncode}); the staging copy is kept in {STAGE.name}/ to look into it.")
        return 1

    # 6. output
    if out.exists():
        if not args.yes and not confirm(f"{rel(out)}/ exists. Replace it with the new build?"):
            print(f"Left {rel(out)}/ as it was; the new build is in {STAGE.name}/build/.")
            return 1
        shutil.rmtree(out)
    shutil.move(str(STAGE / "build"), str(out))
    (out / ".nojekyll").touch()  # GitHub Pages would otherwise hide the _app/ folder
    # the deploy branch (out's folder, e.g. .deploy/) carries the license next to the site
    if out.parent != ROOT:
        for name in BRANCH_FILES:
            shutil.copy2(ROOT / name, out.parent / name)
    if not args.keep_stage:
        shutil.rmtree(STAGE)

    # 7. checks
    errors = check_output(out)

    # 8. summary
    pages = sorted(p.relative_to(out).as_posix() for p in out.rglob("*.html"))
    data = [p for p in (out / "data").rglob("*") if p.is_file()] if (out / "data").is_dir() else []
    print(f"\nRESULT  {rel(out)}/")
    print(f"  pages   {', '.join(pages)}")
    print(f"  data    {len(data)} file(s) from {EXAMPLES}/")
    print(f"  base    {base or '/ (domain root)'}")
    if errors:
        print("\nCHECKS FAILED: do not publish this build")
        for e in errors:
            print(f"  {e}")
        return 1
    print("  checks  passed: no private pages, no email or phone from .data/")
    print(f"\nPublish the contents of {rel(out)}/ as the site's root" + (f" at {base}/" if base else "") + ".")
    return 0


# -----------------------------------------------------------------------------------------
#   steps
# -----------------------------------------------------------------------------------------
def normalize_base(value: str) -> str:
    """'vellum', '/vellum/' -> '/vellum'; '' or '/' -> '' (SvelteKit's paths.base format)."""
    value = value.strip().strip("/")
    return f"/{value}" if value else ""


def check_tools() -> str | None:
    """The reason the build can't run, or None."""
    if not shutil.which("node"):
        return "node not found: install Node.js 20+"
    if not (ROOT / "node_modules" / "vite").is_dir():
        return "node_modules missing: run  pnpm install"
    if not (ROOT / "node_modules" / "@sveltejs" / "adapter-static").is_dir():
        return "@sveltejs/adapter-static is not installed: run  pnpm add -D @sveltejs/adapter-static"
    if "adapter-static" not in (ROOT / "svelte.config.js").read_text(encoding="utf-8"):
        return "svelte.config.js doesn't use adapter-static yet"
    return None


def public_files() -> tuple[list[str], list[str]]:
    """Paths git would publish (tracked + untracked not ignored) that exist, and the untracked ones."""
    def git(*args: str) -> list[str]:
        out = subprocess.run(["git", *args, "-z"], cwd=ROOT, capture_output=True, check=True).stdout
        return [p for p in out.decode("utf-8").split("\0") if p]

    tracked = git("ls-files", "--cached")
    untracked = git("ls-files", "--others", "--exclude-standard")
    keep = lambda p: (ROOT / p).is_file() and not NOT_PUBLISHED.match(p)
    return sorted({p for p in tracked + untracked if keep(p)}), sorted(p for p in untracked if keep(p))


def reset_stage() -> None:
    """Empties the staging folder; refuses a folder that isn't one this script made."""
    if STAGE.exists():
        if not (STAGE / STAGE_MARK).exists():
            raise SystemExit(f"{STAGE} exists but wasn't made by this script; move it away first.")
        shutil.rmtree(STAGE)
    STAGE.mkdir()
    (STAGE / STAGE_MARK).touch()


def check_output(out: Path) -> list[str]:
    """What is wrong with the built site; empty when it may be published."""
    errors: list[str] = []
    if not (out / "index.html").is_file():
        errors.append("index.html missing")
    if not (out / "data").is_dir():
        errors.append("data/ missing: pages would find no document")

    # pages of local-only routes, e.g. src/routes/(-private)/cs -> cs.html
    routes = ROOT / "src" / "routes"
    private_routes = {p.name for group in routes.glob("(-*)") for p in group.iterdir() if p.is_dir()}
    for name in sorted(private_routes):
        if (out / f"{name}.html").exists() or (out / name / "index.html").exists():
            errors.append(f"private page built: {name}")

    # your own contact details, as far as they differ from the examples' placeholders
    personal = personal_strings() - example_strings()
    for path in out.rglob("*"):
        if path.is_file() and path.suffix in TEXT_SUFFIXES:
            text = path.read_text(encoding="utf-8", errors="ignore")
            for value in sorted(v for v in personal if v in text):
                errors.append(f"personal data '{value}' in {rel(path)}")
    return errors


def personal_strings() -> set[str]:
    return strings_in(PRIVATE_DATA)


def example_strings() -> set[str]:
    return strings_in(ROOT / EXAMPLES)


def strings_in(folder: Path) -> set[str]:
    """Email addresses and phone numbers in the text files of a folder."""
    found: set[str] = set()
    if not folder.is_dir():
        return found
    for path in folder.rglob("*"):
        if path.is_file() and path.suffix in TEXT_SUFFIXES:
            text = path.read_text(encoding="utf-8", errors="ignore")
            found |= {m.group(0) for m in EMAIL.finditer(text)}
            found |= {m.group(0).strip() for m in PHONE.finditer(text)}
    return found


# -----------------------------------------------------------------------------------------
#   helpers
# -----------------------------------------------------------------------------------------
def copy(src: Path, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)


def confirm(question: str) -> bool:
    if not sys.stdin.isatty():
        print(f"{question} -> no (not asked: no terminal; use --yes)")
        return False
    return input(f"{question} [y/N] ").strip().lower() in ("y", "yes")


def rel(path: Path) -> str:
    try:
        return path.relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
