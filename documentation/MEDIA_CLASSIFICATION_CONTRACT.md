# Product media classification contract

Shared by the admin media manager (Claude) and the product detail pages (Codex). This file describes the data; it does not change either implementation.

## Data

Each entry of `product.images` is:

```ts
{ url: string; alt: string; position: number; kind?: "product" | "dimensions" }
```

- `kind` is written only when staff overrode the reviewed classification in Admin › Products › edit › media. Absent means "use the review".
- The array is stored product photos first, then dimension images, in staff order (`position` from 1).
- Uploaded files use `/uploads/<sha256>.<jpg|png|webp>` (served by Django, `backend/files/`). They have no entry in the review files.

## Resolution order

`resolve_kind(image)` in `backend/catalog/presentation.py`:

1. `image.kind` when present (staff decision);
2. the reviewed classification, from `backend/catalog/data/image-classifications.json` or `backend/catalog/data/media-review.json` (same key as today: the hash in a `/media/` name, otherwise SHA-256 of the URL);
3. otherwise `"product"`.

The public catalog (`GET /api/storefront/catalog`) already returns every image with its resolved `kind`, so page code can read `image.kind` directly.

## Current state of the product detail pages

`officeGallery()` and `detailGallery()` still read only the review files. Until they adopt the resolution above:

- moving an existing image between sections in the admin does not change the product detail page;
- on office set pages, newly uploaded images (no review entry) are not shown, because `officeGallery()` keeps only reviewed images. Accessory and crystal pages show them as product photos.

Suggested change on the product detail side: use `image.kind` (already resolved in the public product) when present, before the review lookup. Cards, the homepage strip and collection thumbnails already follow the contract.
