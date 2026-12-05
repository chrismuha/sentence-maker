#!/bin/bash
set -e
script_dir=$(cd "$(dirname "$0")" && pwd)
export PYTHONPATH="$MCR_DMGBUILD_ROOT/python/lib"
exec "$MCR_DMGBUILD_ROOT/python/bin/python3" "$script_dir/macos-dmgbuild.py" "$@"
