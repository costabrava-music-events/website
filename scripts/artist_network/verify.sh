#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
export PYTHONDONTWRITEBYTECODE=1
exec python3 -m unittest discover -s scripts/artist_network -p 'test_*.py' -v
