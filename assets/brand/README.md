# Original Kent Fine Touch logos

These are the supplied original files, preserved byte for byte. The owner requested that original logo assets live here rather than in the project root. Existing destination files were compared by SHA-256 before identical root duplicates were removed; no differing file was overwritten.

| Original asset | Runtime copy | Use |
| --- | --- | --- |
| `_Kent Fine Touch – كتالوج طقم المكتب (1).png` | `frontend/public/brand/logo-light.png` | White/orange logo for dark backgrounds |
| `_Kent Fine Touch – كتالوج طقم المكتب (2).png` | `frontend/public/brand/logo-dark.png` | Black logo for light backgrounds |

Original (1) SHA-256: `609C70B8F1B4056CBD0BE32710EBDF9DDF79E51C8DEB3DC758192A9FB9292826`.

Original (2) SHA-256: `F10E726A16FDA0C218B30A123D10E05770D548F4068D6C25474BE8C06C429B92`.

Next.js serves the runtime copies at `/brand/logo-light.png` and `/brand/logo-dark.png`. Storefront and administration references already use those URLs and do not rely on root assets. Neither the artwork nor its display styling was changed during organization.

## Decorative bird mask

`frontend/public/brand/bird-mask.png` contains only the separate bird from original
(2), the highest-resolution transparent source available (800 × 800). Its 163 × 171
crop preserves all 8,600 nontransparent source pixels, including antialiased edges,
with no tracing, rotation, mirroring or resampling. The lettering is excluded by
connected-component extraction, rather than a rectangular crop that includes the T.
Regenerate with `node assets/brand/extract-bird.mjs`; the script checks the original
SHA-256 before extracting. The shared CSS mask supplies the decorative tint.
