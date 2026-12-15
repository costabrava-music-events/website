"""Check the approved reference list in the private-events trifold source."""
from pathlib import Path
import re

source = Path(__file__).with_name("generate_trifold_private_events.swift").read_text()
match = re.search(r'let references = \[(.*?)\n\]', source, re.S)
expected = [
    "FC Barcelona", "Cap Sa Sal", "Can Marc", "Ruïna", "Lincoln",
    "Venteo Platja d'Aro", "Bellport", "El Pirata Palamós", "Ajuntament de Palamós",
]
if not match or re.findall(r'"([^"]+)"', match.group(1)) != expected:
    raise SystemExit("La lista de referencias del tríptico no coincide.")
for name in ("Dani Homs", "Red Fish", "Sea Sea Club", "BCN en las Alturas"):
    if name in source:
        raise SystemExit(f"Referencia retirada presente en el generador: {name}")
print("Referencias del tríptico verificadas.")
