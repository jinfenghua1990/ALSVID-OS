#!/usr/bin/env python3
"""Atomically update the non-secret backup status manifest."""
import argparse
import datetime as dt
import fcntl
import json
import os
import pathlib
import re
import tempfile
from zoneinfo import ZoneInfo

VERSION = re.compile(r"^\d{4}\.\d{4}\.\d{4}$")
STATUS = {"connected", "success", "running", "configured", "unconfigured", "unknown", "failed", "error"}


def now():
    return dt.datetime.now(ZoneInfo("Asia/Shanghai")).isoformat(timespec="seconds")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--state-file", default=os.environ.get("ALSVID_BACKUP_STATE_FILE", "/var/lib/alsvid-backups/state.json"))
    parser.add_argument("--chain", choices=("objects", "database"), required=True)
    parser.add_argument("--node", choices=("r2", "cx23", "neon", "drive"), required=True)
    parser.add_argument("--status", choices=sorted(STATUS), required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--backup-at", default="")
    parser.add_argument("--completed-at", default="")
    parser.add_argument("--bytes", type=int, default=-1)
    parser.add_argument("--items", type=int, default=-1)
    parser.add_argument("--verified", choices=("true", "false", "unknown"), default="unknown")
    parser.add_argument("--message", default="")
    args = parser.parse_args()

    if not VERSION.fullmatch(args.version):
        raise SystemExit("Backup version must use YYYY.MMDD.HHmm.")
    if args.bytes < -1 or args.items < -1:
        raise SystemExit("Backup size and item count must be non-negative.")

    path = pathlib.Path(args.state_file)
    path.parent.mkdir(parents=True, exist_ok=True)
    lock_path = path.with_suffix(path.suffix + ".lock")
    with lock_path.open("a", encoding="utf-8") as lock:
        os.chmod(lock_path, 0o600)
        fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        if path.exists():
            try:
                state = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as error:
                raise SystemExit("Backup status manifest is unreadable or corrupt; refusing to overwrite history.") from error
            if not isinstance(state, dict):
                raise SystemExit("Backup status manifest has an invalid structure; refusing to overwrite history.")
        else:
            state = {}

        chains = state.setdefault("chains", {})
        chain = chains.setdefault(args.chain, {})
        nodes = chain.setdefault("nodes", {})
        previous = nodes.get(args.node, {})
        same_version = isinstance(previous, dict) and previous.get("version") == args.version
        record = {
            "status": args.status,
            "version": args.version,
            "backupAt": args.backup_at or (previous.get("backupAt") if same_version else None) or now(),
            "completedAt": args.completed_at or (now() if args.status == "success" else (previous.get("completedAt") if same_version else None)),
            "bytes": args.bytes if args.bytes >= 0 else (previous.get("bytes") if same_version else None),
            "items": args.items if args.items >= 0 else (previous.get("items") if same_version else None),
            "verified": True if args.verified == "true" else False if args.verified == "false" else (previous.get("verified") if same_version else None),
            "message": args.message[:160] if args.message else None,
        }
        nodes[args.node] = record
        if args.status == "success":
            chain["latestVersion"] = args.version

        history = state.setdefault("history", [])
        item_id = f"{args.chain}:{args.node}:{args.version}"
        history = [item for item in history if not (isinstance(item, dict) and item.get("id") == item_id)]
        history.insert(0, {
            "id": item_id,
            "version": args.version,
            "kind": args.chain,
            "destination": args.node,
            "completedAt": record["completedAt"],
            "bytes": record["bytes"],
            "verified": record["verified"] is True,
            "status": args.status,
        })
        state["history"] = history[:500]
        state["versionFormat"] = "YYYY.MMDD.HHmm"
        state["timeZone"] = "Asia/Shanghai"
        state["updatedAt"] = now()

        fd, temporary = tempfile.mkstemp(prefix=".backup-state-", dir=str(path.parent))
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as output:
                json.dump(state, output, ensure_ascii=False, separators=(",", ":"))
                output.write("\n")
                output.flush()
                os.fsync(output.fileno())
            os.chmod(temporary, 0o644)
            os.replace(temporary, path)
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)


if __name__ == "__main__":
    main()
