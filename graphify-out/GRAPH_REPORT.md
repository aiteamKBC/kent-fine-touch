# Graph Report - Kent-Fine-Touch  (2026-12-20)

## Corpus Check
- 364 files · ~364,520 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: .woff2 6, (none) 2, .example 1)

## Summary
- 3238 nodes · 7867 edges · 170 communities (130 shown, 40 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 250 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `6790b99f`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- commerce/api.py
- commerce/models.py
- localized
- Admin
- model.ts
- site_url
- account.tsx
- admin-staff.tsx
- store.tsx
- history.py
- admin-orders.tsx
- admin-media.tsx
- frontend/package.json
- backend.ts
- package.json
- .register
- WhatsAppTests
- @playwright/test
- files/tests.py
- Implementation status — 5 December 2026
- presentation.py
- order_item_detail
- saved_bag
- storage_for
- catalog/models.py
- staff_catalog.py
- react
- testing.py
- useSortableGrid
- StaffProfile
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
- StaffManagementTests
- catalog/test_rules.py
- browser_session.py
- api_routes.py
- commerce/tests.py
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
- OfficeGalleryView
- تدقيق ترحيل عملاء وطلبات Shopify — المرحلة الأولى
- rules.py
- google_complete
- RawSourceTests
- StaffAdmin
- isolated.ts
- Browser
- AdminCustomers
- CollectionEditor
- compilerOptions
- sync-media.ts
- media.spec.ts
- django_db
- card_product
- seo.py
- prepare-proposals.ts
- write-review.ts
- settings.py
- Api
- customer_action
- PaymobCheckoutTests
- LocalStorage
- migration-phase1/validation.test.ts
- components/admin.tsx
- compilerOptions
- compilerOptions
- compilerOptions
- compilerOptions
- register
- browser_extra.py
- as_method
- staff_dto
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
- catalog/tests.py
- plain_text
- ContactMessage
- extract-bird.mjs
- CustomerOrderTests
- scripts
- attempt_login
- AdminHomeVideo
- .send
- sourceFingerprint
- Api
- GuestCheckoutTests
- staff
- test_reviews.py
- Phases
- StoreState
- .call
- Kent Fine Touch backend (Django)
- AdminReviews
- Kent Fine Touch
- public_catalog
- main.tsx
- Product media classification contract
- تنفيذ تصميم تفاصيل أطقم المكتب
- office_public_copy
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
- google_complete_reply
- media_index
- google_start
- product_head
- seo-localization.spec.ts
- SitemapViewRules
- OrderCounter
- AdminCatalogTests
- test_guest_checkout.py
- contact.py
- FakeSupabase
- PageTests
- GoogleBrowserTests
- AddressRules
- Props

## God Nodes (most connected - your core abstractions)
1. `Implementation status — 5 December 2026` - 58 edges
2. `Admin()` - 54 edges
3. `Locale` - 50 edges
4. `react` - 49 edges
5. `Link()` - 48 edges
6. `@playwright/test` - 46 edges
7. `base` - 45 edges
8. `Product` - 42 edges
9. `localized()` - 42 edges
10. `money()` - 41 edges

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

## Communities (170 total, 40 thin omitted)

### Community 0 - "commerce/api.py"
Cohesion: 0.11
Nodes (38): address_detail(), address_dto(), addresses(), change_password(), checkout(), checkout_error(), checkout_guest(), checkout_options() (+30 more)

### Community 1 - "commerce/models.py"
Cohesion: 0.07
Nodes (30): Command, Command, Customer, Meta, Order, Meta, PaymentStatus, Status (+22 more)

### Community 2 - "localized"
Cohesion: 0.10
Nodes (37): CardBody(), AccessoryProductDetails(), DetailsProduct, ProductInformation(), Tab, CartPage(), name(), OfficeSetDetails() (+29 more)

### Community 3 - "Admin"
Cohesion: 0.08
Nodes (33): AdminAccountMenu(), close(), onKey(), Admin(), openMessages(), openNewOrder(), persist(), setSection() (+25 more)

### Community 4 - "model.ts"
Cohesion: 0.06
Nodes (40): OrderItem, Group, DraftBase, lineTotal(), OrderDraftLine, OrderItemsEditor(), words, OrderPickerDetails() (+32 more)

### Community 5 - "site_url"
Cohesion: 0.29
Nodes (5): indexing(), robots_txt(), site_url(), DomainRules, SEO and localization integration — 2026-12-05

### Community 6 - "account.tsx"
Cohesion: 0.07
Nodes (52): AccessInput(), AccountArea(), changeAddress(), done(), accountError(), AccountPasswordCard(), Address, AddressFields() (+44 more)

### Community 7 - "admin-staff.tsx"
Cohesion: 0.06
Nodes (59): P1 storefront architecture and performance — 5 December 2026, mayOpen(), startSection(), AdminStaff(), dateText(), Dialog(), fieldText(), Invitation (+51 more)

### Community 8 - "store.tsx"
Cohesion: 0.06
Nodes (56): AccountPage(), AccountShell(), Catalog(), CatalogListing(), StoreToast(), Home(), HomeData, PageTransition() (+48 more)

### Community 9 - "history.py"
Cohesion: 0.19
Nodes (11): iso(), number(), counted_items(), customers(), in_period(), page_slice(), period(), period_days() (+3 more)

### Community 10 - "admin-orders.tsx"
Cohesion: 0.09
Nodes (28): actionLabels, AdminOrders(), archivable(), cancelledLabels, ContactLinks(), CustomerCard(), CustomerRow, customizationLabels (+20 more)

### Community 11 - "admin-media.tsx"
Cohesion: 0.13
Nodes (15): accepted, copy, Copy, heicTypes, Job, JobOverlay(), MediaUpdate, Section() (+7 more)

### Community 12 - "frontend/package.json"
Cohesion: 0.06
Nodes (42): devDependencies, eslint@^10.17.0, @eslint/js@^10.0.1, eslint-plugin-react-hooks@^7.1.1, eslint-plugin-react-refresh@^0.5.8, globals@^17.15.0, tailwindcss@^4.3.5, @tailwindcss/vite@^4.3.5 (+34 more)

### Community 13 - "backend.ts"
Cohesion: 0.09
Nodes (18): AdminCollection, headers, StoredOrders, pendingFor(), stamp, admin(), headers, stamp (+10 more)

### Community 14 - "package.json"
Cohesion: 0.11
Nodes (24): devDependencies, cheerio@^1.2.0, csv-parse@^7.0.3, @playwright/test@^1.57.0, prettier@^3.10.2, sanitize-html@^2.17.0, sharp@^0.35.6, tsx@^4.21.0 (+16 more)

### Community 15 - ".register"
Cohesion: 0.11
Nodes (7): CheckoutTests, CustomerDeletionTests, HistoryTests, SavedBagTests, StaffTests, Deleting a customer — 8 December 2026, Deleting an order — 8 December 2026

### Community 17 - "@playwright/test"
Cohesion: 0.05
Nodes (15): @playwright/test, headers, headers, headers, headers, headers, headers, headers (+7 more)

### Community 18 - "files/tests.py"
Cohesion: 0.15
Nodes (9): _encode(), _fit(), ImageFileError, _open(), _store(), store_logo_noting_new(), store_review_image(), store_upload() (+1 more)

### Community 19 - "Implementation status — 5 December 2026"
Cohesion: 0.04
Nodes (45): Account pages and header highlight — 9 December 2026, Actual source reconciliation, Admin Home and dashboard tidy-up — 7 December 2026, Admin Home redesign — 8 December 2026, Admin order window redesign — 12 December 2026, Admin orders screen redesign — 10 December 2026, Admin orders screen: reference polish — 12 December 2026, Admin › Sales history — 6 December 2026 (+37 more)

### Community 20 - "presentation.py"
Cohesion: 0.17
Nodes (10): apply_order(), by_price_high(), _data(), detail_contents(), detail_copy(), fingerprint(), is_public(), lowest_price() (+2 more)

### Community 21 - "order_item_detail"
Cohesion: 0.15
Nodes (9): available(), localized(), normalize_lookup(), product_label(), cards_by_ids(), catalog(), order_item_detail(), order_items() (+1 more)

### Community 22 - "saved_bag"
Cohesion: 0.15
Nodes (7): clean_cart(), clean_wishlist(), orders_summary(), saved_bag(), SavedBag, Meta, SignedOut

### Community 23 - "storage_for"
Cohesion: 0.13
Nodes (6): store_logo(), delivery_url(), _local_root(), storage_for(), _timestamp(), SupabaseStorageTests

### Community 24 - "catalog/models.py"
Cohesion: 0.05
Nodes (32): ImageInline, VariantInline, Bilingual, collection_detail(), CollectionInput, CustomizationInput, error(), health() (+24 more)

### Community 25 - "staff_catalog.py"
Cohesion: 0.09
Nodes (26): thumbnail_url(), admin_collections(), admin_product(), all_records(), apply_stock_changes(), _backend_error(), _bilingual(), _bool() (+18 more)

### Community 26 - "react"
Cohesion: 0.08
Nodes (30): AboutStory(), Chapter, copy, photos, OrderConfirmation(), ContactForm(), countries, Empty() (+22 more)

### Community 27 - "testing.py"
Cohesion: 0.14
Nodes (4): CustomerServiceTests, HomeVideoTests, SocialLinksTests, staff_client()

### Community 28 - "useSortableGrid"
Cohesion: 0.15
Nodes (13): move(), scrollParent(), SortableDrag, useSortableGrid(), columns(), indexAt(), itemProps(), onKeyDown() (+5 more)

### Community 29 - "StaffProfile"
Cohesion: 0.09
Nodes (8): Command, RequestCount, Meta, StaffProfile, Meta, Role, RoleRules, can()

### Community 30 - "core.ts"
Cohesion: 0.13
Nodes (30): IndexedCustomer, OrderGroup, preparePlan(), add(), count(), currency(), date(), duplicateGroups() (+22 more)

### Community 31 - "commerce/admin.py"
Cohesion: 0.10
Nodes (15): AuditEntryAdmin, CollectionOrderAdmin, ProductAdmin, AddressInline, CustomerAdmin, EventInline, ItemInline, OrderAdmin (+7 more)

### Community 32 - "views.py"
Cohesion: 0.22
Nodes (11): content_type(), imported_public_url(), _bytes(), home_video(), imported(), order_file(), _redirect(), review_image() (+3 more)

### Community 33 - "staff.py"
Cohesion: 0.17
Nodes (24): effective_sections(), accept(), audit(), body(), display_name(), email_taken(), error(), find_invitation() (+16 more)

### Community 34 - "reviews.py"
Cohesion: 0.16
Nodes (16): CustomerReview, Meta, ReviewSettings, audit(), current_settings(), move(), remove_review_image(), review() (+8 more)

### Community 35 - "test_seo_rules.py"
Cohesion: 0.24
Nodes (5): JsonLdRules, locs(), product(), RobotsRules, variant()

### Community 36 - "home_video.py"
Cohesion: 0.13
Nodes (5): is_hevc(), sniff_video(), store_video(), temp_dir(), VideoFileError

### Community 37 - "foundation.test.ts"
Cohesion: 0.20
Nodes (18): LOCALIZATION_REVIEW_STATUS, LocalizationLocale, LocalizedTerm, TermDefinition, TermKind, ar, dictionaries, DICTIONARY_REVIEW_STATUS (+10 more)

### Community 38 - "services.py"
Cohesion: 0.07
Nodes (35): address_snapshot(), amend_order_items(), apply_status(), archive_order(), archived_order_ids(), cancel_deleted_order(), cancelled_by(), change_status() (+27 more)

### Community 39 - "MediaManager"
Cohesion: 0.18
Nodes (13): isAccepted(), Lightbox(), MediaManager(), dropJob(), enqueue(), moveTo(), patchJob(), pump() (+5 more)

### Community 40 - "pages.py"
Cohesion: 0.13
Nodes (16): english(), go(), not_found(), render(), robots(), root(), shell(), signed_in() (+8 more)

### Community 41 - "validation/audit.ts"
Cohesion: 0.13
Nodes (19): numberTokens(), AuditableProduct, auditAndRevise(), categoryEvidence(), plain(), Proposal, ReviewBundle, Row (+11 more)

### Community 42 - "StaffInvitation"
Cohesion: 0.07
Nodes (9): AccessFields, pending_invitation(), sign_in_taken(), StaffChangeForm, StaffCreationForm, Meta, StaffInvitationAdmin, StaffInvitation (+1 more)

### Community 44 - "catalog/test_rules.py"
Cohesion: 0.16
Nodes (6): AuditDiffRules, AuditEntryRules, form(), InputRules, PublicAllowlistRules, SaveRules

### Community 45 - "browser_session.py"
Cohesion: 0.11
Nodes (18): preview(), _clear(), customer_cookie_value(), customer_from_cookie(), _customer_key(), end_preview(), local_request(), preview_allowed() (+10 more)

### Community 46 - "api_routes.py"
Cohesion: 0.05
Nodes (19): current(), payload(), save(), settings(), storefront_payload(), storefront_video(), upload(), HomeVideo (+11 more)

### Community 47 - "commerce/tests.py"
Cohesion: 0.11
Nodes (13): Command, stamp(), diff_records(), _diff_variants(), fingerprint(), _same(), to_record(), product_version() (+5 more)

### Community 48 - "customer_service.py"
Cohesion: 0.13
Nodes (16): current_settings(), display_phone(), settings(), SettingsSerializer, Meta, storefront_contact(), AuditEntry, Entity (+8 more)

### Community 49 - "SupabaseStorage"
Cohesion: 0.21
Nodes (3): StorageError, SupabaseStorage, Media in Supabase Storage

### Community 50 - "parser.ts"
Cohesion: 0.21
Nodes (10): isPublic(), absent, file, { products, report }, root, target, cleanHtml(), normalizeType() (+2 more)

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
Cohesion: 0.15
Nodes (9): box(), FilesTestCase, HomeVideoTests, jpeg_with_location(), mp4(), _named(), OrderFileTests, ReviewImageTests (+1 more)

### Community 57 - "admin-history.tsx"
Cohesion: 0.18
Nodes (16): AdminHistory(), Bilingual, count(), CustomerRow, CustomersTable(), date(), day(), presets (+8 more)

### Community 58 - "run.ts"
Cohesion: 0.14
Nodes (17): FILES, Plan, SourceKind, StageRow, arabicReport(), Integrity, git(), main() (+9 more)

### Community 59 - "role_user"
Cohesion: 0.23
Nodes (4): SessionRules, staff_cookie_value(), ApiTestCase, role_user()

### Community 60 - "Customer"
Cohesion: 0.10
Nodes (14): check_code(), _digest(), is_disposable(), _message(), SendFailed, EmailCode, Meta, Purpose (+6 more)

### Community 61 - "OfficeGalleryView"
Cohesion: 0.12
Nodes (19): Photos, sharing, search snippets and staff invitations — 16–17 December 2026, CardPhoto(), FittedPhoto(), measure(), measured, OfficeGalleryView(), changeSlide(), changeZoom() (+11 more)

### Community 62 - "تدقيق ترحيل عملاء وطلبات Shopify — المرحلة الأولى"
Cohesion: 0.12
Nodes (14): استراتيجية تفعيل الحسابات المرحّلة — تصميم غير مفعّل, الطلبات وبنودها والشحن والإلغاء والاسترداد, العملاء والاتصال والعناوين والموافقات, القضايا غير المحسومة والجاهزية, المعاملات والمقارنات المالية, تدقيق ترحيل عملاء وطلبات Shopify — المرحلة الأولى, تسوية العملاء والطلبات, تسوية بنود الطلبات والكتالوج (+6 more)

### Community 63 - "rules.py"
Cohesion: 0.19
Nodes (6): admin_sections(), check_change(), check_delete(), other_active_super_admins(), StaffRuleError, clean_sections()

### Community 64 - "google_complete"
Cohesion: 0.21
Nodes (7): _clear(), done(), google_complete(), google_pending(), logout(), session(), sign_out_customer()

### Community 65 - "RawSourceTests"
Cohesion: 0.16
Nodes (4): product(), RawSourceTests, StorefrontTests, add_product()

### Community 66 - "StaffAdmin"
Cohesion: 0.13
Nodes (4): StaffAdmin, write_audit(), Principal, has_permission()

### Community 67 - "isolated.ts"
Cohesion: 0.14
Nodes (16): assertIsolated(), backendDatabase, backendEnv(), backendPort, port, protectedDirs, python, realDataDir (+8 more)

### Community 68 - "Browser"
Cohesion: 0.11
Nodes (6): CustomerAddressTests, Browser, WebhookTests, OrderItemTests, SignedInRedirectTests, Guest checkout — 17 December 2026

### Community 69 - "AdminCustomers"
Cohesion: 0.23
Nodes (8): AdminCustomers(), CustomerModal(), CustomerPassword(), suggest(), date(), DeleteCustomer(), fullName(), useModalFocus()

### Community 70 - "CollectionEditor"
Cohesion: 0.21
Nodes (11): CollectionEditor(), columns(), indexAt(), name(), onKeyDown(), onPointerDown(), begin(), finish() (+3 more)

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
Nodes (28): Migration, Migration, Migration, Migration, Migration, Migration, Migration, Migration (+20 more)

### Community 76 - "seo.py"
Cohesion: 0.26
Nodes (9): plain_text(), canonical_url(), localized_path(), _number(), _offer(), product_json_ld(), seo_text(), sitemap_xml() (+1 more)

### Community 77 - "prepare-proposals.ts"
Cohesion: 0.14
Nodes (13): allowed, editorialFile, hashes, importedFile, issues, merged, output, outputArg (+5 more)

### Community 78 - "write-review.ts"
Cohesion: 0.14
Nodes (13): bundle, corrected, editorial, imported, inputFiles, inputs, issues, ledger (+5 more)

### Community 80 - "Api"
Cohesion: 0.09
Nodes (7): HistoryCsvTests, PaymobBrowserTests, OpenOrderCapTests, AccountTests, Api, OrderListQueryTests, queries()

### Community 81 - "customer_action"
Cohesion: 0.29
Nodes (6): customer_action(), history_tab(), json_body(), refused(), revoke_invitation(), save_collection()

### Community 84 - "migration-phase1/validation.test.ts"
Cohesion: 0.13
Nodes (16): CatalogIdentity, decimal(), digest(), readSource(), requiredHeaders, Columns, columns(), globalTables (+8 more)

### Community 85 - "components/admin.tsx"
Cohesion: 0.04
Nodes (60): AdminCollections(), CollectionData, CollectionItem, copy, Drag, ContactSettingsActions(), ContactSettingsPanel(), AdminCustomerService() (+52 more)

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

### Community 90 - "register"
Cohesion: 0.15
Nodes (17): auto_verified(), code_customer(), customer_dto(), forgot_password(), known_provider(), login(), register(), request_locale() (+9 more)

### Community 91 - "browser_extra.py"
Cohesion: 0.13
Nodes (8): cell(), history_csv(), _locale(), paymob_resume(), paymob_return(), paymob_webhook(), _see_other(), _text()

### Community 92 - "as_method"
Cohesion: 0.22
Nodes (4): as_method(), by_method(), view(), no_store()

### Community 93 - "staff_dto"
Cohesion: 0.22
Nodes (7): first_name(), login(), logout(), me(), person_name(), renew_session(), staff_dto()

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
Cohesion: 0.11
Nodes (9): AdminProduct, Category, officeDescription, headers, stamp, address, headers, MyOrder (+1 more)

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
Cohesion: 0.21
Nodes (5): is_heic(), sniff(), ftyp(), SniffRules, SniffTests

### Community 103 - "ref_node_fs"
Cohesion: 0.17
Nodes (14): create(), adminProduct(), defaultCustomization(), fixture(), sandbox(), headers, product(), runtimeDir (+6 more)

### Community 105 - "SEO and localization integration plan"
Cohesion: 0.20
Nodes (9): 1. Confirm the handoff and accepted content, 2. Add an explicit translation approval boundary, 3. Wire display localization without rewriting catalog values, 4. Connect the existing SEO helpers, 5. Shared-file touch list — deferred, 6. Validate before activation, Current integration status — 2026-12-05, Original pre-integration plan (historical) (+1 more)

### Community 106 - "catalog/tests.py"
Cohesion: 0.16
Nodes (4): Api, AuthTests, CollectionTests, ApiCalls

### Community 108 - "ContactMessage"
Cohesion: 0.15
Nodes (9): as_json(), send(), staff_list(), staff_message(), staff_payload(), ContactMessage, Meta, ContactMessageTests (+1 more)

### Community 109 - "extract-bird.mjs"
Cohesion: 0.22
Nodes (7): left, mask, pixels, seed, source, top, visited

### Community 111 - "scripts"
Cohesion: 0.12
Nodes (17): scripts, backend:createstaff, backend:dev, backend:import, backend:migrate, backend:test, build, dev (+9 more)

### Community 112 - "attempt_login"
Cohesion: 0.22
Nodes (4): attempt_login(), dummy_hash(), StaffBackend, Admin sections and one set of staff rules — 9 December 2026

### Community 113 - "AdminHomeVideo"
Cohesion: 0.43
Nodes (6): AdminHomeVideo(), choose(), refuse(), send(), setError(), textOf()

### Community 115 - "sourceFingerprint"
Cohesion: 0.29
Nodes (7): isProposalCurrent(), sourceFingerprint(), Active-product English translation proposals, Isolated checks (from project root, PowerShell), Later review/integration, Prepared bundle, Preparing a future review revision

### Community 116 - "Api"
Cohesion: 0.16
Nodes (4): Api, DjangoAdministrationStaffTests, DjangoAdministrationTests, SectionAccessTests

### Community 118 - "staff"
Cohesion: 0.22
Nodes (3): StaffSessionTests, staff(), StaffLoginTests

### Community 120 - "Phases"
Cohesion: 0.29
Nodes (7): 1. Sign-in and sessions in Django, 2. Files and media in Django, 3. Catalog and admin logic in Django, 4. SEO and page HTML in Django, 5. The React app (Vite + React Router), 6. Tests, deployment and clean-up, Phases

### Community 122 - ".call"
Cohesion: 0.32
Nodes (3): form(), ProductTests, stored()

### Community 124 - "Kent Fine Touch backend (Django)"
Cohesion: 0.33
Nodes (6): Authentication, Configuration, Database, Kent Fine Touch backend (Django), Layout, Setup (Windows)

### Community 125 - "AdminReviews"
Cohesion: 0.53
Nodes (5): AdminReviews(), call(), closeDraft(), json(), submit()

### Community 126 - "Kent Fine Touch"
Cohesion: 0.33
Nodes (6): Commands, Data and media, Kent Fine Touch, Local product management, Structure and direction, Windows quick start

### Community 128 - "main.tsx"
Cohesion: 0.17
Nodes (9): dependencies, lucide-react@^0.468.0, react@^19.3.1, react-dom@^19.3.1, react-router@^8.5.4, router, routes, react-dom (+1 more)

### Community 129 - "Product media classification contract"
Cohesion: 0.40
Nodes (4): Current state of the product detail pages, Data, Product media classification contract, Resolution order

### Community 130 - "تنفيذ تصميم تفاصيل أطقم المكتب"
Cohesion: 0.40
Nodes (4): التحقق ولقطات المراجعة, المراجعة, تعديل التصنيف, تنفيذ تصميم تفاصيل أطقم المكتب

### Community 131 - "office_public_copy"
Cohesion: 0.21
Nodes (10): detail_gallery(), detail_media(), _material_conflict(), office_classifications(), office_public_copy(), office_wood_confirmed(), review_key(), reviewed_kind() (+2 more)

### Community 132 - "admin-home.tsx"
Cohesion: 0.16
Nodes (15): AdminHome(), orderCount(), CoinStack(), Data, day(), lowStockLimit, lowStockProducts(), Metric() (+7 more)

### Community 133 - "Kent Fine Touch shared project rules"
Cohesion: 0.50
Nodes (3): Git workflow — all future development sessions, Isolated browser testing, Kent Fine Touch shared project rules

### Community 134 - "public_product"
Cohesion: 0.29
Nodes (4): public_product(), resolve_kind(), reviewed_public_copy(), with_kinds()

### Community 136 - "Shared instructions"
Cohesion: 0.50
Nodes (3): Git workflow — all future development sessions, Shared instructions, Testing and roles

### Community 137 - "تحديث صفحات تفاصيل الكريستال وإكسسوارات المكتب"
Cohesion: 0.50
Nodes (3): التحقق, تحديث صفحات تفاصيل الكريستال وإكسسوارات المكتب, لقطات قبل وبعد

### Community 139 - "settings"
Cohesion: 0.26
Nodes (7): SocialLinks, clean_link(), current_links(), LinksSerializer, Meta, settings(), storefront_links()

### Community 153 - "admin-messages.tsx"
Cohesion: 0.23
Nodes (9): AdminMessages(), change(), remove(), setRead(), CopyButton(), Message, Payload, useUnreadMessages() (+1 more)

### Community 155 - "google_complete_reply"
Cohesion: 0.20
Nodes (10): google_complete_reply(), google_error(), google_identity_result(), google_pending_reply(), google_signed_in(), mark_google_sign_in(), _key(), pending_token() (+2 more)

### Community 156 - "media_index"
Cohesion: 0.31
Nodes (7): deliver(), deliver_url(), office_gallery(), cards(), product_page(), media_index(), seo_product()

### Community 157 - "google_start"
Cohesion: 0.27
Nodes (7): google_callback(), google_start(), safe_next(), _set(), authorization_url(), configured(), _secure()

### Community 158 - "product_head"
Cohesion: 0.29
Nodes (5): _head(), page_head(), product_head(), public_image_url(), HeadRules

### Community 159 - "seo-localization.spec.ts"
Cohesion: 0.11
Nodes (6): officeDetails, Product, emails, bot, dataDir, plainSeoText()

### Community 160 - "SitemapViewRules"
Cohesion: 0.24
Nodes (4): HiddenProductPageRules, RequestHostTests, SitemapViewRules, stored()

### Community 163 - "test_guest_checkout.py"
Cohesion: 0.31
Nodes (3): CheckoutInputTests, logo(), png()

### Community 164 - "contact.py"
Cohesion: 0.38
Nodes (3): address_values(), egyptian_mobile(), optional_mobile()

## Knowledge Gaps
- **40 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Photos, sharing, search snippets and staff invitations — 16–17 December 2026` connect `OfficeGalleryView` to `catalog/models.py`, `Implementation status — 5 December 2026`, `admin-home.tsx`, `StaffProfile`?**
  _High betweenness centrality (0.373) - this node is a cross-community bridge._
- **Should `commerce/api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.11152882205513784 - nodes in this community are weakly interconnected._
- **Why does `save_record()` connect `catalog/models.py` to `RawSourceTests`, `catalog/tests.py`, `.register`, `commerce/tests.py`, `OfficeGalleryView`?**
  _High betweenness centrality (0.301) - this node is a cross-community bridge._
- **Should `commerce/models.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07259528130671507 - nodes in this community are weakly interconnected._
- **Why does `arabicCount()` connect `admin-home.tsx` to `Admin`, `AdminCustomers`, `account.tsx`, `foundation.test.ts`, `admin-orders.tsx`, `components/admin.tsx`, `OfficeGalleryView`?**
  _High betweenness centrality (0.292) - this node is a cross-community bridge._
- **Should `localized` be split into smaller, more focused modules?**
  _Cohesion score 0.09921355111917725 - nodes in this community are weakly interconnected._
- **Should `Admin` be split into smaller, more focused modules?**
  _Cohesion score 0.07862679955703211 - nodes in this community are weakly interconnected._