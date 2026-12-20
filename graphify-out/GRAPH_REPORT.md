# Graph Report - Kent-Fine-Touch  (2026-12-20)

## Corpus Check
- 363 files · ~361,696 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: .woff2 6, (none) 2, .example 1)

## Summary
- 3203 nodes · 7777 edges · 162 communities (125 shown, 37 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 264 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `460c3044`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- commerce/api.py
- commerce/models.py
- localized
- catalog/api.py
- model.ts
- site_url
- account.tsx
- admin-staff.tsx
- store.tsx
- api_routes.py
- admin-orders.tsx
- admin-media.tsx
- frontend/package.json
- backend.ts
- scripts
- .register
- WhatsAppTests
- @playwright/test
- files/tests.py
- Implementation status — 5 December 2026
- presentation.py
- storefront.py
- api_routes.py
- footer.tsx
- Product
- staff_catalog.py
- react
- checkout_guest
- useSortableGrid
- accounts/admin.py
- core.ts
- commerce/admin.py
- views.py
- staff.py
- reviews.py
- test_seo_rules.py
- home_video.py
- foundation.test.ts
- services.py
- MediaManager
- pages.py
- validation/audit.ts
- StaffInvitation
- staff
- catalog/test_rules.py
- browser_session.py
- home_video.py
- google.py
- customer_service.py
- SupabaseStorage
- parser.ts
- download-media.ts
- EmailCodeTests
- GoogleSignInTests
- proposal-builder.ts
- useRouter
- FilesTestCase
- admin-history.tsx
- run.ts
- role_user
- Customer
- card-photo.tsx
- تدقيق ترحيل عملاء وطلبات Shopify — المرحلة الأولى
- rules.py
- browser.py
- Api
- StaffAdmin
- isolated.ts
- guest_key_for
- AdminCustomers
- CollectionEditor
- compilerOptions
- sync-media.ts
- media.spec.ts
- django_db
- admin_collections
- seo.py
- prepare-proposals.ts
- write-review.ts
- settings.py
- commerce/tests.py
- customer_action
- PaymobCheckoutTests
- LocalStorage
- postgres.ts
- components/admin.tsx
- compilerOptions
- compilerOptions
- compilerOptions
- compilerOptions
- .authenticate
- OfficeGalleryView
- as_method
- accounts/api.py
- Moving from Next.js to React (Vite) + Django
- Deploying on Hostinger (OpenLiteSpeed): React build + Django
- Kent Fine Touch — approved project brief
- AdminProduct
- account-pages.spec.ts
- account-reliability.spec.ts
- compilerOptions
- django_apps
- is_heic
- ref_node_fs
- RateLimitTests
- SEO and localization integration plan
- migration-phase1/validation.test.ts
- plain_text
- OpenOrderCapTests
- staging.ts
- CustomerOrderTests
- HomeVideoTests
- attempt_login
- AdminHomeVideo
- accounts/models.py
- sourceFingerprint
- StaffInvitationAdmin
- GuestCheckoutTests
- admin-collections.tsx
- test_reviews.py
- Phases
- StoreState
- throttle.py
- Kent Fine Touch backend (Django)
- AdminReviews
- Kent Fine Touch
- public_catalog
- upload
- Product media classification contract
- تنفيذ تصميم تفاصيل أطقم المكتب
- home.tsx
- admin-home.tsx
- Kent Fine Touch shared project rules
- public_product
- Shared instructions
- تحديث صفحات تفاصيل الكريستال وإكسسوارات المكتب
- Original Kent Fine Touch logos
- settings
- database/README.md
- MISSING_SPECS.ar.md
- OWNER_DECISIONS.ar.md
- validation/README.md
- admin-messages.tsx
- SearchEngineTests
- item_dto
- seo-localization.spec.ts
- staff_orders
- HeadRules
- email-codes.spec.ts
- AccountTests
- OrderCounter

## God Nodes (most connected - your core abstractions)
1. `Implementation status — 5 December 2026` - 58 edges
2. `Admin()` - 53 edges
3. `Locale` - 50 edges
4. `react` - 49 edges
5. `Link()` - 48 edges
6. `@playwright/test` - 46 edges
7. `base` - 45 edges
8. `Product` - 44 edges
9. `AuditEntry` - 42 edges
10. `localized()` - 42 edges

## Surprising Connections (you probably didn't know these)
- `P0 hardening — 5 December 2026` --references--> `AdminProduct`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → frontend/src/lib/model.ts
- `Home page video — 12 December 2026` --references--> `HomeVideo`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → backend/catalog/models.py
- `P1 storefront architecture and performance — 5 December 2026` --references--> `operationScope()`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → frontend/src/lib/permissions.ts
- `Sign in with Google — 7 December 2026` --references--> `GoogleSignInTests`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → backend/commerce/tests.py
- `Guest checkout — 17 December 2026` --references--> `claim_guest_orders()`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → backend/commerce/services.py

## Import Cycles
- None detected.

## Communities (162 total, 37 thin omitted)

### Community 0 - "commerce/api.py"
Cohesion: 0.08
Nodes (48): address_detail(), address_dto(), addresses(), auto_verified(), change_password(), checkout_options(), code_customer(), codes_off() (+40 more)

### Community 1 - "commerce/models.py"
Cohesion: 0.08
Nodes (26): Command, Command, Customer, Meta, Order, Meta, PaymentStatus, Status (+18 more)

### Community 2 - "localized"
Cohesion: 0.08
Nodes (46): AccessoryProductDetails(), DetailsProduct, ProductInformation(), Tab, Catalog(), CatalogListing(), copy, StoreHeader() (+38 more)

### Community 3 - "catalog/api.py"
Cohesion: 0.12
Nodes (12): Bilingual, collection_detail(), CollectionInput, CustomizationInput, error(), health(), ImageInput, OptionInput (+4 more)

### Community 4 - "model.ts"
Cohesion: 0.07
Nodes (39): Group, OrderPickerDetails(), variantDetails(), words, categories, emptyPage, Filter, firstFilter (+31 more)

### Community 5 - "site_url"
Cohesion: 0.21
Nodes (7): indexing(), robots_txt(), site_url(), sitemap_xml(), DomainRules, RobotsRules, SEO and localization integration — 2026-12-05

### Community 6 - "account.tsx"
Cohesion: 0.06
Nodes (56): AccessInput(), AccountArea(), changeAddress(), done(), accountError(), AccountPasswordCard(), Address, AddressFields() (+48 more)

### Community 7 - "admin-staff.tsx"
Cohesion: 0.06
Nodes (57): P1 storefront architecture and performance — 5 December 2026, mayOpen(), startSection(), AdminStaff(), dateText(), Dialog(), fieldText(), Invitation (+49 more)

### Community 8 - "store.tsx"
Cohesion: 0.06
Nodes (45): closed, InviteState, StaffInvite(), PasswordField(), AccountPage(), AccountShell(), isSupportingPage(), isSupportingSection() (+37 more)

### Community 9 - "api_routes.py"
Cohesion: 0.07
Nodes (17): iso(), number(), history_csv(), _locale(), paymob_resume(), paymob_return(), paymob_webhook(), _see_other() (+9 more)

### Community 10 - "admin-orders.tsx"
Cohesion: 0.09
Nodes (25): actionLabels, AdminOrders(), archivable(), cancelledLabels, ContactLinks(), CustomerRow, customizationLabels, deletable() (+17 more)

### Community 11 - "admin-media.tsx"
Cohesion: 0.13
Nodes (16): ProductThumbnail(), accepted, copy, Copy, heicTypes, Job, JobOverlay(), MediaUpdate (+8 more)

### Community 12 - "frontend/package.json"
Cohesion: 0.05
Nodes (46): dependencies, lucide-react@^0.468.0, react@^19.3.1, react-dom@^19.3.1, react-router@^8.5.4, devDependencies, eslint@^10.17.0, @eslint/js@^10.0.1 (+38 more)

### Community 13 - "backend.ts"
Cohesion: 0.07
Nodes (22): children, python, root, vite, AdminCollection, headers, StoredOrders, pendingFor() (+14 more)

### Community 14 - "scripts"
Cohesion: 0.05
Nodes (46): left, mask, pixels, seed, source, top, visited, devDependencies (+38 more)

### Community 15 - ".register"
Cohesion: 0.11
Nodes (8): CheckoutTests, CustomerDeletionTests, HistoryTests, SavedBagTests, StaffTests, Customer messages and live Admin orders — 8 December 2026, Deleting a customer — 8 December 2026, Deleting an order — 8 December 2026

### Community 17 - "@playwright/test"
Cohesion: 0.05
Nodes (15): @playwright/test, headers, headers, headers, headers, headers, headers, headers (+7 more)

### Community 18 - "files/tests.py"
Cohesion: 0.20
Nodes (10): _encode(), _fit(), ImageFileError, _open(), sniff(), _store(), store_logo(), store_logo_noting_new() (+2 more)

### Community 19 - "Implementation status — 5 December 2026"
Cohesion: 0.05
Nodes (44): Account pages and header highlight — 9 December 2026, Actual source reconciliation, Admin Home and dashboard tidy-up — 7 December 2026, Admin Home redesign — 8 December 2026, Admin order window redesign — 12 December 2026, Admin orders screen redesign — 10 December 2026, Admin orders screen: reference polish — 12 December 2026, Admin › Sales history — 6 December 2026 (+36 more)

### Community 20 - "presentation.py"
Cohesion: 0.08
Nodes (32): apply_order(), available(), by_price_high(), _data(), deliver_url(), detail_contents(), detail_copy(), detail_gallery() (+24 more)

### Community 21 - "storefront.py"
Cohesion: 0.12
Nodes (12): storefront_payload(), CollectionOrder, Meta, cards(), cards_by_ids(), catalog(), collection_ids(), home() (+4 more)

### Community 22 - "api_routes.py"
Cohesion: 0.09
Nodes (18): clean_cart(), clean_wishlist(), orders_summary(), saved_bag(), as_json(), send(), staff_list(), staff_message() (+10 more)

### Community 23 - "footer.tsx"
Cohesion: 0.17
Nodes (9): copy, FooterContact(), copy, StoreFooter(), isStoreCategory(), storeCategories, supportingPages, supportingSections (+1 more)

### Community 24 - "Product"
Cohesion: 0.05
Nodes (32): CustomerAddressTests, Browser, WebhookTests, products_queryset(), Command, stamp(), AuditEntry, Entity (+24 more)

### Community 25 - "staff_catalog.py"
Cohesion: 0.15
Nodes (18): apply_stock_changes(), _backend_error(), _bilingual(), _bool(), check_input(), _customization(), _dict(), error() (+10 more)

### Community 26 - "react"
Cohesion: 0.11
Nodes (26): AdminSignIn(), copy, AboutStory(), Chapter, copy, photos, OrderConfirmation(), CartPage() (+18 more)

### Community 27 - "checkout_guest"
Cohesion: 0.33
Nodes (4): checkout(), checkout_guest(), remove_unused_logos(), store_logos()

### Community 28 - "useSortableGrid"
Cohesion: 0.15
Nodes (13): move(), scrollParent(), SortableDrag, useSortableGrid(), columns(), indexAt(), itemProps(), onKeyDown() (+5 more)

### Community 29 - "accounts/admin.py"
Cohesion: 0.13
Nodes (4): Command, StaffProfile, Meta, Role

### Community 30 - "core.ts"
Cohesion: 0.14
Nodes (27): CatalogIdentity, IndexedCustomer, OrderGroup, preparePlan(), add(), count(), currency(), date() (+19 more)

### Community 31 - "commerce/admin.py"
Cohesion: 0.10
Nodes (17): AuditEntryAdmin, CollectionOrderAdmin, ImageInline, ProductAdmin, VariantInline, AddressInline, CustomerAdmin, EventInline (+9 more)

### Community 32 - "views.py"
Cohesion: 0.15
Nodes (16): content_type(), imported_public_url(), _local_root(), storage_for(), _bytes(), home_video(), imported(), order_file() (+8 more)

### Community 33 - "staff.py"
Cohesion: 0.23
Nodes (20): accept(), audit(), body(), display_name(), email_taken(), error(), find_invitation(), invitation() (+12 more)

### Community 34 - "reviews.py"
Cohesion: 0.17
Nodes (16): CustomerReview, Meta, ReviewSettings, audit(), current_settings(), move(), remove_review_image(), review() (+8 more)

### Community 35 - "test_seo_rules.py"
Cohesion: 0.16
Nodes (8): HiddenProductPageRules, JsonLdRules, locs(), product(), RequestHostTests, SitemapViewRules, stored(), variant()

### Community 36 - "home_video.py"
Cohesion: 0.13
Nodes (5): is_hevc(), sniff_video(), store_video(), temp_dir(), VideoFileError

### Community 37 - "foundation.test.ts"
Cohesion: 0.20
Nodes (18): LOCALIZATION_REVIEW_STATUS, LocalizationLocale, LocalizedTerm, TermDefinition, TermKind, ar, dictionaries, DICTIONARY_REVIEW_STATUS (+10 more)

### Community 38 - "services.py"
Cohesion: 0.07
Nodes (39): checkout_error(), my_order(), order_dto(), orders_queryset(), staff_order_archive(), staff_order_delete(), staff_order_paid(), staff_order_status() (+31 more)

### Community 39 - "MediaManager"
Cohesion: 0.18
Nodes (13): isAccepted(), Lightbox(), MediaManager(), dropJob(), enqueue(), moveTo(), patchJob(), pump() (+5 more)

### Community 40 - "pages.py"
Cohesion: 0.17
Nodes (16): english(), go(), not_found(), render(), robots(), root(), shell(), signed_in() (+8 more)

### Community 41 - "validation/audit.ts"
Cohesion: 0.13
Nodes (19): numberTokens(), AuditableProduct, auditAndRevise(), categoryEvidence(), plain(), Proposal, ReviewBundle, Row (+11 more)

### Community 42 - "StaffInvitation"
Cohesion: 0.10
Nodes (6): AccessFields, pending_invitation(), sign_in_taken(), StaffChangeForm, StaffCreationForm, Meta

### Community 43 - "staff"
Cohesion: 0.06
Nodes (12): StaffAddressTests, CustomerSessionTests, GoogleBrowserTests, StaffSessionTests, Api, DjangoAdministrationStaffTests, DjangoAdministrationTests, SectionAccessTests (+4 more)

### Community 44 - "catalog/test_rules.py"
Cohesion: 0.24
Nodes (3): form(), InputRules, SaveRules

### Community 45 - "browser_session.py"
Cohesion: 0.15
Nodes (16): _clear(), customer_cookie_value(), customer_from_cookie(), _customer_key(), end_preview(), local_request(), preview_allowed(), _secure() (+8 more)

### Community 46 - "home_video.py"
Cohesion: 0.14
Nodes (11): current(), payload(), save(), settings(), storefront_video(), upload(), Command, read() (+3 more)

### Community 47 - "google.py"
Cohesion: 0.16
Nodes (9): google_identity_result(), GoogleError, identity(), _key(), _payload(), pending_token(), post_token(), read_pending() (+1 more)

### Community 48 - "customer_service.py"
Cohesion: 0.11
Nodes (15): current_settings(), display_phone(), settings(), SettingsSerializer, Meta, storefront_contact(), CustomerServiceSettings, WhatsAppSettings (+7 more)

### Community 49 - "SupabaseStorage"
Cohesion: 0.19
Nodes (4): StorageError, SupabaseStorage, _timestamp(), Media in Supabase Storage

### Community 50 - "parser.ts"
Cohesion: 0.16
Nodes (15): create(), adminProduct(), defaultCustomization(), isPublic(), Product, absent, file, { products, report } (+7 more)

### Community 51 - "download-media.ts"
Cohesion: 0.12
Nodes (16): createJsonCheckpoint(), ReplaceFile, replaceWithRetry(), active, checkpoint, checkpointWarnings, dir, failures (+8 more)

### Community 54 - "proposal-builder.ts"
Cohesion: 0.22
Nodes (17): normalizeTermLookup(), modelTranslations, phraseTranslations, titleTranslations, buildTranslationProposal(), buildTranslationProposals(), descriptionSegments(), labels (+9 more)

### Community 55 - "useRouter"
Cohesion: 0.20
Nodes (12): CodeInput(), copy, digits(), ForgotPassword(), ask(), post(), Reply, ResendButton() (+4 more)

### Community 56 - "FilesTestCase"
Cohesion: 0.20
Nodes (7): logo(), FilesTestCase, _named(), OrderFileTests, png(), ReviewImageTests, UploadTests

### Community 57 - "admin-history.tsx"
Cohesion: 0.19
Nodes (17): AdminHistory(), Bilingual, count(), CustomerRow, CustomersTable(), date(), day(), presets (+9 more)

### Community 58 - "run.ts"
Cohesion: 0.18
Nodes (14): emit(), digest(), FILES, localKey(), readSource(), SourceFile, SourceKind, arabicReport() (+6 more)

### Community 59 - "role_user"
Cohesion: 0.17
Nodes (5): RoleRules, SessionRules, staff_cookie_value(), can(), role_user()

### Community 60 - "Customer"
Cohesion: 0.10
Nodes (15): check_code(), _digest(), is_disposable(), _message(), SendFailed, EmailCode, Meta, Purpose (+7 more)

### Community 61 - "card-photo.tsx"
Cohesion: 0.27
Nodes (10): measure(), measured, offset(), PhotoFit, photoFit(), PhotoShape, photoShape(), whitenCurve() (+2 more)

### Community 62 - "تدقيق ترحيل عملاء وطلبات Shopify — المرحلة الأولى"
Cohesion: 0.12
Nodes (14): استراتيجية تفعيل الحسابات المرحّلة — تصميم غير مفعّل, الطلبات وبنودها والشحن والإلغاء والاسترداد, العملاء والاتصال والعناوين والموافقات, القضايا غير المحسومة والجاهزية, المعاملات والمقارنات المالية, تدقيق ترحيل عملاء وطلبات Shopify — المرحلة الأولى, تسوية العملاء والطلبات, تسوية بنود الطلبات والكتالوج (+6 more)

### Community 63 - "rules.py"
Cohesion: 0.20
Nodes (6): admin_sections(), check_change(), other_active_super_admins(), StaffRuleError, requested_sections(), clean_sections()

### Community 64 - "browser.py"
Cohesion: 0.13
Nodes (12): _clear(), google_callback(), done(), google_complete(), google_pending(), google_start(), logout(), safe_next() (+4 more)

### Community 65 - "Api"
Cohesion: 0.07
Nodes (14): AdminCatalogTests, OrderItemTests, product(), RawSourceTests, StorefrontTests, add_product(), Api, AuthTests (+6 more)

### Community 66 - "StaffAdmin"
Cohesion: 0.16
Nodes (3): StaffAdmin, effective_sections(), write_audit()

### Community 67 - "isolated.ts"
Cohesion: 0.11
Nodes (14): assertIsolated(), backendDatabase, backendEnv(), backendPort, dataDir, port, python, realDataDir (+6 more)

### Community 68 - "guest_key_for"
Cohesion: 0.18
Nodes (5): guest_key_digest(), guest_key_for(), guest_order(), SignedInRedirectTests, Guest checkout — 17 December 2026

### Community 69 - "AdminCustomers"
Cohesion: 0.23
Nodes (8): AdminCustomers(), CustomerModal(), CustomerPassword(), suggest(), date(), DeleteCustomer(), fullName(), useModalFocus()

### Community 70 - "CollectionEditor"
Cohesion: 0.36
Nodes (6): indexAt(), onPointerDown(), begin(), finish(), moveTo(), onMove()

### Community 71 - "compilerOptions"
Cohesion: 0.13
Nodes (14): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, paths (+6 more)

### Community 72 - "sync-media.ts"
Cohesion: 0.13
Nodes (10): auth, base, checkOnly, env, envFile, Group, groups, indexFile (+2 more)

### Community 73 - "media.spec.ts"
Cohesion: 0.15
Nodes (5): cards(), headers, section(), uploadsDir, urls()

### Community 74 - "django_db"
Cohesion: 0.04
Nodes (25): Migration, Migration, Migration, Migration, Migration, Migration, Migration, Migration (+17 more)

### Community 75 - "admin_collections"
Cohesion: 0.12
Nodes (10): card_product(), main_image(), resolve_kind(), thumbnail_url(), with_kinds(), admin_collections(), admin_product(), catalog() (+2 more)

### Community 76 - "seo.py"
Cohesion: 0.19
Nodes (12): canonical_url(), _head(), localized_path(), _number(), _offer(), page_head(), product_head(), product_json_ld() (+4 more)

### Community 77 - "prepare-proposals.ts"
Cohesion: 0.14
Nodes (13): allowed, editorialFile, hashes, importedFile, issues, merged, output, outputArg (+5 more)

### Community 78 - "write-review.ts"
Cohesion: 0.14
Nodes (13): bundle, corrected, editorial, imported, inputFiles, inputs, issues, ledger (+5 more)

### Community 80 - "commerce/tests.py"
Cohesion: 0.08
Nodes (11): cell(), _text(), Address, Meta, HistoryCsvTests, PaymobBrowserTests, CheckoutInputTests, ContactMessageTests (+3 more)

### Community 81 - "customer_action"
Cohesion: 0.29
Nodes (6): customer_action(), history_tab(), json_body(), refused(), revoke_invitation(), save_collection()

### Community 84 - "postgres.ts"
Cohesion: 0.21
Nodes (10): Decimal, decimal(), StageRow, Columns, columns(), globalTables, names, stagePostgres() (+2 more)

### Community 85 - "components/admin.tsx"
Cohesion: 0.04
Nodes (66): AdminAccountMenu(), close(), onKey(), Admin(), openMessages(), openNewOrder(), persist(), setSection() (+58 more)

### Community 86 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, incremental, lib, module, moduleResolution, noEmit, skipLibCheck (+4 more)

### Community 87 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, incremental, lib, module, moduleResolution, noEmit, skipLibCheck (+4 more)

### Community 88 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, incremental, lib, module, moduleResolution, noEmit, skipLibCheck (+4 more)

### Community 89 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, incremental, lib, module, moduleResolution, noEmit, skipLibCheck (+4 more)

### Community 90 - ".authenticate"
Cohesion: 0.20
Nodes (4): Principal, preview_role(), same_origin(), staff_from_cookie()

### Community 91 - "OfficeGalleryView"
Cohesion: 0.17
Nodes (9): Photos, sharing, search snippets and staff invitations — 16–17 December 2026, CardPhoto(), FittedPhoto(), OfficeGalleryView(), changeSlide(), changeZoom(), handleKeys(), preview() (+1 more)

### Community 92 - "as_method"
Cohesion: 0.22
Nodes (4): as_method(), by_method(), view(), no_store()

### Community 93 - "accounts/api.py"
Cohesion: 0.21
Nodes (7): login(), logout(), me(), preview(), renew_session(), staff_dto(), permissions_for()

### Community 94 - "Moving from Next.js to React (Vite) + Django"
Cohesion: 0.18
Nodes (8): Closed, Live server layout, Moving from Next.js to React (Vite) + Django, Phase 2: what Django now provides, Phase 3: what Django now provides, Phase 4: what Django now provides, Phase 5: the React app (`frontend/`), Progress

### Community 95 - "Deploying on Hostinger (OpenLiteSpeed): React build + Django"
Cohesion: 0.18
Nodes (11): 1. Files on the server, 2. Python and Django, 3. The React build, 4. OpenLiteSpeed virtual host, 5. Check the live site, Deploying on Hostinger (OpenLiteSpeed): React build + Django, Photos, files and the video, Unpaid card orders (+3 more)

### Community 96 - "Kent Fine Touch — approved project brief"
Cohesion: 0.18
Nodes (11): Acceptance, Accounts and customization, Business and platform, CMS and later integrations, Design and localization, Foundation, Import rules, Kent Fine Touch — approved project brief (+3 more)

### Community 97 - "AdminProduct"
Cohesion: 0.12
Nodes (7): AdminProduct, headers, stamp, address, headers, MyOrder, headers

### Community 98 - "account-pages.spec.ts"
Cohesion: 0.20
Nodes (6): Address, createAccountWithAddresses(), headers, Order, pendingAddressAction(), savedAddresses()

### Community 99 - "account-reliability.spec.ts"
Cohesion: 0.18
Nodes (4): Customer, headers, Order, rejectRequest()

### Community 100 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, esModuleInterop, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+2 more)

### Community 101 - "django_apps"
Cohesion: 0.20
Nodes (3): AccountsConfig, CatalogConfig, CommerceConfig

### Community 102 - "is_heic"
Cohesion: 0.20
Nodes (4): is_heic(), ftyp(), SniffRules, SniffTests

### Community 103 - "ref_node_fs"
Cohesion: 0.19
Nodes (13): fixture(), sandbox(), headers, protectedDirs, runtimeDir, runtimeEntries, remove(), assertRemovable() (+5 more)

### Community 105 - "SEO and localization integration plan"
Cohesion: 0.20
Nodes (9): 1. Confirm the handoff and accepted content, 2. Add an explicit translation approval boundary, 3. Wire display localization without rewriting catalog values, 4. Connect the existing SEO helpers, 5. Shared-file touch list — deferred, 6. Validate before activation, Current integration status — 2026-12-05, Original pre-integration plan (historical) (+1 more)

### Community 106 - "migration-phase1/validation.test.ts"
Cohesion: 0.24
Nodes (4): catalog, csv(), fixture(), plan()

### Community 109 - "staging.ts"
Cohesion: 0.21
Nodes (8): Plan, Table, aad, decryptPlan(), encryptPlan(), MemoryStagingStore, tables, validatePlan()

### Community 111 - "HomeVideoTests"
Cohesion: 0.29
Nodes (4): box(), HomeVideoTests, jpeg_with_location(), mp4()

### Community 112 - "attempt_login"
Cohesion: 0.22
Nodes (4): attempt_login(), dummy_hash(), StaffBackend, Admin sections and one set of staff rules — 9 December 2026

### Community 113 - "AdminHomeVideo"
Cohesion: 0.43
Nodes (6): AdminHomeVideo(), choose(), refuse(), send(), setError(), textOf()

### Community 114 - "accounts/models.py"
Cohesion: 0.20
Nodes (4): RequestCount, Meta, StaffInvitation, Meta

### Community 115 - "sourceFingerprint"
Cohesion: 0.29
Nodes (7): isProposalCurrent(), sourceFingerprint(), Active-product English translation proposals, Isolated checks (from project root, PowerShell), Later review/integration, Prepared bundle, Preparing a future review revision

### Community 118 - "admin-collections.tsx"
Cohesion: 0.14
Nodes (15): AdminCollections(), CardBody(), CollectionData, CollectionEditor(), columns(), name(), onKeyDown(), CollectionItem (+7 more)

### Community 120 - "Phases"
Cohesion: 0.29
Nodes (7): 1. Sign-in and sessions in Django, 2. Files and media in Django, 3. Catalog and admin logic in Django, 4. SEO and page HTML in Django, 5. The React app (Vite + React Router), 6. Tests, deployment and clean-up, Phases

### Community 122 - "throttle.py"
Cohesion: 0.27
Nodes (3): hit(), limit_for(), RateLimitMiddleware

### Community 124 - "Kent Fine Touch backend (Django)"
Cohesion: 0.33
Nodes (6): Authentication, Configuration, Database, Kent Fine Touch backend (Django), Layout, Setup (Windows)

### Community 125 - "AdminReviews"
Cohesion: 0.28
Nodes (6): Props, AdminReviews(), call(), closeDraft(), json(), submit()

### Community 126 - "Kent Fine Touch"
Cohesion: 0.33
Nodes (6): Commands, Data and media, Kent Fine Touch, Local product management, Structure and direction, Windows quick start

### Community 127 - "public_catalog"
Cohesion: 0.24
Nodes (4): deliver(), media_index(), operation(), public_catalog()

### Community 129 - "Product media classification contract"
Cohesion: 0.40
Nodes (4): Current state of the product detail pages, Data, Product media classification contract, Resolution order

### Community 130 - "تنفيذ تصميم تفاصيل أطقم المكتب"
Cohesion: 0.40
Nodes (4): التحقق ولقطات المراجعة, المراجعة, تعديل التصنيف, تنفيذ تصميم تفاصيل أطقم المكتب

### Community 131 - "home.tsx"
Cohesion: 0.10
Nodes (17): copy, Home(), renderSection(), HomeData, reasonIcons, copy, HomeReviews(), StoreReview (+9 more)

### Community 132 - "admin-home.tsx"
Cohesion: 0.17
Nodes (13): AdminHome(), orderCount(), CoinStack(), Data, day(), lowStockLimit, lowStockProducts(), Metric() (+5 more)

### Community 133 - "Kent Fine Touch shared project rules"
Cohesion: 0.50
Nodes (3): Git workflow — all future development sessions, Isolated browser testing, Kent Fine Touch shared project rules

### Community 134 - "public_product"
Cohesion: 0.22
Nodes (4): public_product(), reviewed_public_copy(), AuditDiffRules, PublicAllowlistRules

### Community 136 - "Shared instructions"
Cohesion: 0.50
Nodes (3): Git workflow — all future development sessions, Shared instructions, Testing and roles

### Community 137 - "تحديث صفحات تفاصيل الكريستال وإكسسوارات المكتب"
Cohesion: 0.50
Nodes (3): التحقق, تحديث صفحات تفاصيل الكريستال وإكسسوارات المكتب, لقطات قبل وبعد

### Community 139 - "settings"
Cohesion: 0.18
Nodes (8): SocialLinks, clean_link(), current_links(), LinksSerializer, Meta, settings(), storefront_links(), SocialLinksTests

### Community 153 - "admin-messages.tsx"
Cohesion: 0.23
Nodes (9): AdminMessages(), change(), remove(), setRead(), CopyButton(), Message, Payload, useUnreadMessages() (+1 more)

### Community 156 - "seo-localization.spec.ts"
Cohesion: 0.32
Nodes (5): officeDescription, cheerio@^1.2.0, cheerio, bot, plainSeoText()

### Community 157 - "staff_orders"
Cohesion: 0.40
Nodes (4): staff_orders(), archived_order_ids(), _last_archive_kind(), orders_in_staff_list()

## Knowledge Gaps
- **37 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Photos, sharing, search snippets and staff invitations — 16–17 December 2026` connect `OfficeGalleryView` to `Product`, `accounts/models.py`, `Implementation status — 5 December 2026`, `admin-collections.tsx`?**
  _High betweenness centrality (0.380) - this node is a cross-community bridge._
- **Should `commerce/api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.08322981366459627 - nodes in this community are weakly interconnected._
- **Why does `arabicCount()` connect `admin-collections.tsx` to `home.tsx`, `admin-home.tsx`, `AdminCustomers`, `account.tsx`, `foundation.test.ts`, `admin-orders.tsx`, `components/admin.tsx`, `OfficeGalleryView`?**
  _High betweenness centrality (0.309) - this node is a cross-community bridge._
- **Should `commerce/models.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07644110275689223 - nodes in this community are weakly interconnected._
- **Why does `save_record()` connect `Product` to `Api`, `catalog/api.py`, `home_video.py`, `.register`, `commerce/tests.py`, `OfficeGalleryView`?**
  _High betweenness centrality (0.296) - this node is a cross-community bridge._
- **Should `localized` be split into smaller, more focused modules?**
  _Cohesion score 0.07543859649122807 - nodes in this community are weakly interconnected._
- **Should `catalog/api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.1225296442687747 - nodes in this community are weakly interconnected._