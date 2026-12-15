Print and design generator scripts live here.

Current generators:
- `generate_business_cards.swift`: main business card export.
- `generate_business_card_variants.swift`: alternate business card concepts.
- `generate_business_cards_qr_tuned.swift`: QR-focused business card variant.
- `generate_dj_booth_panel.swift`: metacrilato / DJ booth panel artwork.
- `generate_vermut_hitster_poster.swift`: reusable Instagram Story poster generator for event promos.

For convenience, the files in `/scripts` keep the original names as symlinks
to these canonical copies, so existing commands still work.

## Tríptico de eventos privados

En macOS, desde la raíz del repositorio:

```sh
CBME_TRIFOLD_OUTPUT_DIR=/ruta/a/revision swift scripts/print/generate_trifold_private_events.swift assets/img/abstract-venue-card.png credentials-review
python3 scripts/print/verify_trifold_credentials.py
```

El directorio opcional evita sobrescribir exportaciones en `assets/print`. Se generan PDF por cara, PDF combinado y vistas PNG. Revisar ambas caras antes de distribuir el material.
