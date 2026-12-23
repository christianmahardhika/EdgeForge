"""Hermes adapter for the EdgeForge origin/main plugin.

It exposes the tested EdgeForge session lifecycle through Hermes' plugin API.
The OpenCode hooks remain in index.mjs; this bridge never pretends Hermes has
OpenCode hook semantics.
"""
from __future__ import annotations
import json
import os
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CLI = Path(os.environ.get("EDGEFORGE_ROOT", ROOT)) / "cli.mjs"


def _run(cwd: str | Path, command: str, session_id: str) -> str:
    result = subprocess.run(["node", str(CLI), command, session_id], cwd=str(cwd),
                            capture_output=True, text=True, timeout=10, check=False)
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or f"edgeforge {command} failed")
    return result.stdout.strip()


def _handler(command):
    def handle(args, **kwargs):
        args = args or {}
        sid = str(args.get("session_id") or kwargs.get("session_id") or "")
        cwd = args.get("cwd") or kwargs.get("cwd") or "."
        if not sid:
            return json.dumps({"error": "session_id is required"})
        try:
            return json.dumps({"success": True, "path": _run(cwd, command, sid)})
        except (OSError, RuntimeError, subprocess.TimeoutExpired) as exc:
            return json.dumps({"error": str(exc)})
    return handle


def register(ctx):
    for name, description, command in (
        ("edgeforge_start", "Start an EdgeForge CMP session.", "start"),
        ("edgeforge_status", "Read an EdgeForge CMP session.", "status"),
        ("edgeforge_archive", "Archive an EdgeForge CMP session.", "archive"),
    ):
        ctx.register_tool(
            name=name, toolset="edgeforge", handler=_handler(command), emoji="🧭",
            description=description,
            schema={"name": name, "description": description, "parameters": {
                "type": "object", "properties": {
                    "session_id": {"type": "string"}, "cwd": {"type": "string"}},
                "required": ["session_id"]}},
        )
