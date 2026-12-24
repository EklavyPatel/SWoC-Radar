import json
import os
import tempfile
from pathlib import Path
from datetime import datetime, UTC


def now():
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def age(t, at):
    return (datetime.fromisoformat(at) - datetime.fromisoformat(t)).total_seconds() / 86400 if t else 1e9


def read(path, default=None):
    p = Path(path)
    return json.loads(p.read_text()) if p.exists() else default


def write(path, value):
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=p.parent, delete=False, mode="w") as f:
        json.dump(value, f, sort_keys=True, separators=(",", ":"), allow_nan=False)
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name, p)


settings = read("config/settings.json")
