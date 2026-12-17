"""Keep source-anchored notes in a Git worktree's private metadata directory."""

import argparse
from contextlib import closing
import hashlib
import json
from pathlib import Path
import sqlite3
import subprocess
import sys


def git(repo, *args):
    result = subprocess.run(["git", "-C", str(repo), *args], capture_output=True,
                            text=True, encoding="utf-8", errors="replace")
    if result.returncode:
        raise ValueError(result.stderr.strip() or "Git worktree unavailable")
    return result.stdout.rstrip("\r\n")


def evidence(root, relative):
    path = Path(relative)
    if path.is_absolute() or path.drive or ".." in path.parts or ".git" in (p.lower() for p in path.parts):
        raise ValueError("Use a source path relative to the worktree root")
    source = (root / path).resolve()
    if not source.is_relative_to(root) or ".git" in (p.lower() for p in source.relative_to(root).parts):
        raise ValueError("Evidence must stay in the working tree")
    if not source.is_file():
        raise FileNotFoundError(relative)
    fingerprint = hashlib.sha256()
    with source.open("rb") as stream:
        for block in iter(lambda: stream.read(65536), b""):
            fingerprint.update(block)
    return fingerprint.hexdigest()


def remember(db, root, args):
    checksum = evidence(root, args.path)
    # A fresh, uncommitted repository still has working-tree evidence.
    head = subprocess.run(["git", "-C", str(root), "rev-parse", "--verify", "--quiet", "HEAD"],
                          capture_output=True, text=True)
    if head.returncode not in (0, 1):
        raise ValueError(head.stderr.strip() or "Cannot resolve HEAD")
    with closing(sqlite3.connect(db)) as conn, conn:
        conn.execute("CREATE TABLE IF NOT EXISTS notes "
                     "(key TEXT PRIMARY KEY, note TEXT NOT NULL, path TEXT NOT NULL, "
                     "checksum TEXT NOT NULL, head TEXT)")
        conn.execute("INSERT INTO notes VALUES (?, ?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET "
                     "note=excluded.note, path=excluded.path, checksum=excluded.checksum, head=excluded.head",
                     (args.key, args.note, Path(args.path).as_posix(), checksum, head.stdout.strip() or None))
    return {"saved": args.key}


def recall(db, root, key, after):
    if not db.exists():
        return {"key": key, "status": "unknown"} if key else {"keys": []}
    with closing(sqlite3.connect(db.as_uri() + "?mode=ro", uri=True)) as conn:
        if key is None:
            keys = [r[0] for r in conn.execute("SELECT key FROM notes WHERE key > ? ORDER BY key LIMIT 21", (after,))]
            return {"keys": keys[:20], "more": len(keys) > 20}
        row = conn.execute("SELECT note, path, checksum, head FROM notes WHERE key=?", (key,)).fetchone()
    if row is None:
        return {"key": key, "status": "unknown"}
    note, relative, checksum, head = row
    try:
        status = "anchor-unchanged" if evidence(root, relative) == checksum else "anchor-changed"
    except FileNotFoundError:
        status = "anchor-missing"
    except (OSError, RuntimeError, ValueError):
        status = "anchor-unavailable"
    return {"key": key, "note": note, "path": relative, "recorded_head": head, "status": status}


def short_text(value, limit):
    if not value.strip() or len(value) > limit:
        raise argparse.ArgumentTypeError(f"Provide between 1 and {limit} characters")
    return value.strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, default=Path.cwd(), help="any directory in the worktree")
    commands = parser.add_subparsers(dest="action", required=True)
    save = commands.add_parser("remember", help="save or update one named observation")
    save.add_argument("key", type=lambda s: short_text(s, 100))
    save.add_argument("--path", required=True, help="evidence file relative to the worktree root")
    save.add_argument("--note", required=True, type=lambda s: short_text(s, 800))
    lookup = commands.add_parser("recall", help="check a note or list twenty keys")
    choice = lookup.add_mutually_exclusive_group()
    choice.add_argument("key", nargs="?")
    choice.add_argument("--after", default="", help="list keys following this key")
    commands.add_parser("forget", help="remove one named observation").add_argument("key")
    args = parser.parse_args()
    try:
        root = Path(git(args.repo, "rev-parse", "--show-toplevel")).resolve()
        db = Path(git(root, "rev-parse", "--absolute-git-dir")) / "domain-council-memory.sqlite3"
        if args.action == "remember":
            result = remember(db, root, args)
        elif args.action == "recall":
            result = recall(db, root, args.key, args.after)
        else:
            removed = False
            if db.exists():
                with closing(sqlite3.connect(db.as_uri() + "?mode=rw", uri=True)) as conn, conn:
                    removed = conn.execute("DELETE FROM notes WHERE key=?", (args.key,)).rowcount == 1
            result = {"key": args.key, "removed": removed}
    except (OSError, RuntimeError, ValueError, sqlite3.Error) as error:
        print(str(error), file=sys.stderr)
        return 1
    print(json.dumps(result, ensure_ascii=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
