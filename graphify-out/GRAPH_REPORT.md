# Graph Report - Kent-Fine-Touch  (2026-12-22)

## Corpus Check
- 370 files · ~366,874 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: .woff2 6, (none) 2, .example 1)

## Summary
- 3260 nodes · 7950 edges · 161 communities (122 shown, 39 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 250 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e6fc2b95`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- api_view
- commerce/models.py
- localized
- admin-order-alerts.tsx
- money
- home.tsx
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
- storefront.py
- @playwright/test
- files/tests.py
- Implementation status — 5 December 2026
- presentation.py
- catalog.tsx
- payment_api.py
- storage_for
- catalog/models.py
- staff_catalog.py
- react
- testing.py
- register
- StaffProfile
- core.ts
- commerce/admin.py
- views.py
- staff.py
- reviews.py
- test_seo_rules.py
- home_video.py
- index.ts
- services.py
- migration-phase1/validation.test.ts
- pages.py
- validation/audit.ts
- StaffInvitation
- StaffManagementTests
- components/admin.tsx
- browser_session.py
- AuditEntry
- commerce/tests.py
- Admin
- SupabaseStorage
- parser.ts
- download-media.ts
- EmailCodeTests
- GoogleSignInTests
- proposal-builder.ts
- useRouter
- money
- vite.config.ts
- run.ts
- page-skeleton.tsx
- Customer
- OfficeGalleryView
- تدقيق ترحيل عملاء وطلبات Shopify — المرحلة الأولى
- rules.py
- scripts
- Api
- StaffAdmin
- isolated.ts
- Browser
- office-set-design.spec.ts
- CollectionEditor
- compilerOptions
- sync-media.ts
- media.spec.ts
- django_db
- email-code.tsx
- seo.py
- prepare-proposals.ts
- write-review.ts
- settings.py
- AccountTests
- customer_action
- PaymobCheckoutTests
- LocalStorage
- postgres.ts
- Locale
- compilerOptions
- compilerOptions
- compilerOptions
- compilerOptions
- StaffInvitation
- browser_extra.py
- integration.test.ts
- accounts/api.py
- Moving from Next.js to React (Vite) + Django
- Deploying on Hostinger (OpenLiteSpeed): React build + Django
- Kent Fine Touch — approved project brief
- AdminProduct
- account-pages.spec.ts
- account-reliability.spec.ts
- compilerOptions
- django_apps
- scripts
- ref_node_fs
- RateLimitTests
- SEO and localization integration plan
- home_video.py
- plain_text
- ContactMessage
- history.spec.ts
- admin-home.tsx
- OfficeGalleryView
- attempt_login
- AdminHomeVideo
- .send
- sourceFingerprint
- Api
- GuestCheckoutTests
- staff
- extract-bird.mjs
- Phases
- StoreState
- .handle
- Kent Fine Touch backend (Django)
- AdminReviews
- Kent Fine Touch
- public_products
- checkout_guest
- Product media classification contract
- تنفيذ تصميم تفاصيل أطقم المكتب
- AdminMessages
- StaffInvitationAdmin
- Kent Fine Touch shared project rules
- RoleRules
- Shared instructions
- تحديث صفحات تفاصيل الكريستال وإكسسوارات المكتب
- Original Kent Fine Touch logos
- settings
- database/README.md
- MISSING_SPECS.ar.md
- OWNER_DECISIONS.ar.md
- validation/README.md
- archived_order_ids
- SearchEngineTests
- commerce/api.py
- seo-localization.spec.ts
- error
- FakeSupabase
- GoogleBrowserTests
- Props

## God Nodes (most connected - your core abstractions)
1. `Implementation status — 5 December 2026` - 59 edges
2. `Admin()` - 54 edges
3. `react` - 51 edges
4. `Locale` - 50 edges
5. `Link()` - 48 edges
6. `@playwright/test` - 47 edges
7. `base` - 46 edges
8. `Product` - 42 edges
9. `localized()` - 42 edges
10. `money()` - 41 edges

## Surprising Connections (you probably didn't know these)
- `P0 hardening — 5 December 2026` --references--> `AdminProduct`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → frontend/src/lib/model.ts
- `P1 storefront architecture and performance — 5 December 2026` --references--> `operationScope()`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → frontend/src/lib/permissions.ts
- `Home page video — 12 December 2026` --references--> `HomeVideo`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → backend/catalog/models.py
- `Contact us form and Admin › Messages — 13 December 2026` --references--> `ContactMessage`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → backend/commerce/models.py
- `Account required to buy — 8 December 2026 (checkout part replaced on 17 December)` --references--> `CustomerOrderTests`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → backend/commerce/tests.py

## Import Cycles
- None detected.

## Communities (161 total, 39 thin omitted)

### Community 0 - "api_view"
Cohesion: 0.19
Nodes (19): checkout(), checkout_error(), checkout_options(), email_codes_status(), google_status(), guest_order_view(), my_order(), my_orders() (+11 more)

### Community 1 - "commerce/models.py"
Cohesion: 0.06
Nodes (31): Command, Command, Address, Meta, Customer, Meta, Order, Meta (+23 more)

### Community 2 - "localized"
Cohesion: 0.08
Nodes (43): AccessoryProductDetails(), DetailsProduct, ProductInformation(), Tab, CartPage(), name(), copy, StoreHeader() (+35 more)

### Community 3 - "admin-order-alerts.tsx"
Cohesion: 0.18
Nodes (16): changed(), context(), copy, NewOrderToast(), notifySystem(), OrderAlertsButton(), Permission, playChime() (+8 more)

### Community 4 - "money"
Cohesion: 0.06
Nodes (36): OrderItem, DraftBase, lineTotal(), OrderDraftLine, OrderItemsEditor(), words, OrderPickerDetails(), variantDetails() (+28 more)

### Community 5 - "home.tsx"
Cohesion: 0.10
Nodes (17): copy, Home(), renderSection(), HomeData, reasonIcons, copy, HomeReviews(), StoreReview (+9 more)

### Community 6 - "account.tsx"
Cohesion: 0.08
Nodes (47): AccessInput(), AccountArea(), changeAddress(), done(), accountError(), AccountPasswordCard(), Address, AddressFields() (+39 more)

### Community 7 - "admin-staff.tsx"
Cohesion: 0.14
Nodes (31): AdminStaff(), dateText(), Dialog(), fieldText(), Invitation, InvitationRow(), InviteDialog(), inviteLink() (+23 more)

### Community 8 - "store.tsx"
Cohesion: 0.05
Nodes (52): dependencies, lucide-react@^0.468.0, react@^19.3.1, react-dom@^19.3.1, react-router@^8.5.4, closed, InviteState, StaffInvite() (+44 more)

### Community 9 - "history.py"
Cohesion: 0.11
Nodes (15): iso(), number(), counted_items(), customers(), in_period(), page_slice(), period(), period_days() (+7 more)

### Community 10 - "admin-orders.tsx"
Cohesion: 0.07
Nodes (34): actionLabels, AdminCustomers(), AdminOrders(), archivable(), cancelledLabels, ContactLinks(), CustomerModal(), CustomerPassword() (+26 more)

### Community 11 - "admin-media.tsx"
Cohesion: 0.05
Nodes (42): ProductThumbnail(), accepted, copy, Copy, heicTypes, isAccepted(), Job, JobOverlay() (+34 more)

### Community 12 - "frontend/package.json"
Cohesion: 0.11
Nodes (25): devDependencies, eslint@^10.17.0, @eslint/js@^10.0.1, eslint-plugin-react-hooks@^7.1.1, eslint-plugin-react-refresh@^0.5.8, globals@^17.15.0, tailwindcss@^4.3.5, @types/react@^19.2.0 (+17 more)

### Community 13 - "backend.ts"
Cohesion: 0.08
Nodes (17): headers, stamp, AdminCollection, headers, StoredOrders, pendingFor(), stamp, headers (+9 more)

### Community 14 - "package.json"
Cohesion: 0.12
Nodes (22): devDependencies, csv-parse@^7.0.3, @playwright/test@^1.57.0, prettier@^3.10.2, sanitize-html@^2.17.0, sharp@^0.35.6, tsx@^4.21.0, @types/node@^22.0.0 (+14 more)

### Community 15 - ".register"
Cohesion: 0.09
Nodes (10): CheckoutTests, CustomerDeletionTests, CustomerOrderTests, HistoryTests, SavedBagTests, StaffTests, Account required to buy — 8 December 2026 (checkout part replaced on 17 December), Customer messages and live Admin orders — 8 December 2026 (+2 more)

### Community 16 - "storefront.py"
Cohesion: 0.16
Nodes (5): cards_by_ids(), catalog(), collection_ids(), home(), product()

### Community 17 - "@playwright/test"
Cohesion: 0.06
Nodes (13): @playwright/test, headers, headers, headers, headers, headers, headers, headers (+5 more)

### Community 18 - "files/tests.py"
Cohesion: 0.06
Nodes (25): _encode(), _fit(), ImageFileError, is_heic(), _open(), sniff(), _store(), store_logo() (+17 more)

### Community 19 - "Implementation status — 5 December 2026"
Cohesion: 0.04
Nodes (45): Account pages and header highlight — 9 December 2026, Actual source reconciliation, Admin Home and dashboard tidy-up — 7 December 2026, Admin Home redesign — 8 December 2026, Admin order window redesign — 12 December 2026, Admin orders screen redesign — 10 December 2026, Admin orders screen: reference polish — 12 December 2026, Admin › Sales history — 6 December 2026 (+37 more)

### Community 20 - "presentation.py"
Cohesion: 0.07
Nodes (39): apply_order(), available(), by_price_high(), card_product(), _data(), deliver(), deliver_url(), detail_contents() (+31 more)

### Community 21 - "catalog.tsx"
Cohesion: 0.09
Nodes (25): Catalog(), CatalogListing(), isStoreCategory(), storeCategories, StoreCategory, supportingPages, supportingSections, applyOrder() (+17 more)

### Community 22 - "payment_api.py"
Cohesion: 0.06
Nodes (18): me(), clean_cart(), clean_wishlist(), orders_summary(), saved_bag(), SavedBag, Meta, signed_transaction() (+10 more)

### Community 23 - "storage_for"
Cohesion: 0.12
Nodes (7): CheckoutInputTests, logo(), OpenOrderCapTests, _local_root(), storage_for(), SupabaseStorageTests, Full review fixes — 20 December 2026

### Community 24 - "catalog/models.py"
Cohesion: 0.06
Nodes (32): Bilingual, collection_detail(), CollectionInput, CustomizationInput, error(), health(), ImageInput, OptionInput (+24 more)

### Community 25 - "staff_catalog.py"
Cohesion: 0.06
Nodes (29): admin_collections(), apply_stock_changes(), _backend_error(), _bilingual(), _bool(), catalog(), check_input(), collections() (+21 more)

### Community 26 - "react"
Cohesion: 0.09
Nodes (29): AdminSignIn(), copy, AboutStory(), Chapter, copy, photos, ContactForm(), countries (+21 more)

### Community 27 - "testing.py"
Cohesion: 0.06
Nodes (14): SessionRules, SocialLinks, WhatsAppSettings, CustomerServiceTests, HomeVideoTests, CustomerReviewTests, screenshot(), SocialLinksTests (+6 more)

### Community 28 - "register"
Cohesion: 0.13
Nodes (19): auto_verified(), code_customer(), codes_off(), customer_dto(), forgot_password(), known_provider(), login(), register() (+11 more)

### Community 29 - "StaffProfile"
Cohesion: 0.13
Nodes (4): Command, StaffProfile, Meta, Role

### Community 30 - "core.ts"
Cohesion: 0.13
Nodes (30): CatalogIdentity, IndexedCustomer, OrderGroup, preparePlan(), add(), count(), currency(), date() (+22 more)

### Community 31 - "commerce/admin.py"
Cohesion: 0.10
Nodes (17): AuditEntryAdmin, CollectionOrderAdmin, ImageInline, ProductAdmin, VariantInline, AddressInline, CustomerAdmin, EventInline (+9 more)

### Community 32 - "views.py"
Cohesion: 0.16
Nodes (15): content_type(), imported_public_url(), _bytes(), home_video(), imported(), order_file(), _redirect(), review_image() (+7 more)

### Community 33 - "staff.py"
Cohesion: 0.17
Nodes (24): effective_sections(), accept(), audit(), body(), display_name(), email_taken(), error(), find_invitation() (+16 more)

### Community 34 - "reviews.py"
Cohesion: 0.17
Nodes (16): CustomerReview, Meta, ReviewSettings, audit(), current_settings(), move(), remove_review_image(), review() (+8 more)

### Community 35 - "test_seo_rules.py"
Cohesion: 0.11
Nodes (10): robots_txt(), site_url(), AddressRules, DomainRules, HiddenProductPageRules, locs(), RequestHostTests, RobotsRules (+2 more)

### Community 36 - "home_video.py"
Cohesion: 0.10
Nodes (6): product_version(), is_hevc(), sniff_video(), store_video(), temp_dir(), VideoFileError

### Community 37 - "index.ts"
Cohesion: 0.37
Nodes (11): LOCALIZATION_REVIEW_STATUS, LocalizationLocale, LocalizedTerm, TermDefinition, TermKind, indexes, localizeAttribute(), localizeTerm() (+3 more)

### Community 38 - "services.py"
Cohesion: 0.08
Nodes (32): address_snapshot(), amend_order_items(), apply_status(), archive_order(), cancel_deleted_order(), cancelled_by(), change_status(), check_open_orders() (+24 more)

### Community 39 - "migration-phase1/validation.test.ts"
Cohesion: 0.24
Nodes (5): readSource(), catalog, csv(), fixture(), plan()

### Community 40 - "pages.py"
Cohesion: 0.15
Nodes (15): public_by_handle(), english(), go(), not_found(), render(), robots(), root(), shell() (+7 more)

### Community 41 - "validation/audit.ts"
Cohesion: 0.13
Nodes (19): numberTokens(), AuditableProduct, auditAndRevise(), categoryEvidence(), plain(), Proposal, ReviewBundle, Row (+11 more)

### Community 42 - "StaffInvitation"
Cohesion: 0.10
Nodes (6): AccessFields, pending_invitation(), sign_in_taken(), StaffChangeForm, StaffCreationForm, Meta

### Community 44 - "components/admin.tsx"
Cohesion: 0.13
Nodes (19): handleFrom(), labels, navIcons, NumberField(), ProductEdit, ProductEditor(), roleNames, OfficeSetCopy (+11 more)

### Community 45 - "browser_session.py"
Cohesion: 0.07
Nodes (28): _clear(), google_callback(), done(), google_complete(), google_pending(), google_start(), logout(), safe_next() (+20 more)

### Community 46 - "AuditEntry"
Cohesion: 0.13
Nodes (18): current_settings(), display_phone(), settings(), SettingsSerializer, Meta, storefront_contact(), AuditEntry, Entity (+10 more)

### Community 47 - "commerce/tests.py"
Cohesion: 0.07
Nodes (12): RequestCount, Meta, Variant, Meta, GoogleError, identity(), _payload(), post_token() (+4 more)

### Community 48 - "Admin"
Cohesion: 0.12
Nodes (17): AdminAccountMenu(), close(), onKey(), Admin(), create(), mayOpen(), openMessages(), openNewOrder() (+9 more)

### Community 49 - "SupabaseStorage"
Cohesion: 0.19
Nodes (4): StorageError, SupabaseStorage, _timestamp(), Media in Supabase Storage

### Community 50 - "parser.ts"
Cohesion: 0.21
Nodes (10): isPublic(), absent, file, { products, report }, root, target, cleanHtml(), normalizeType() (+2 more)

### Community 51 - "download-media.ts"
Cohesion: 0.14
Nodes (13): active, checkpoint, checkpointWarnings, dir, failures, limitArg, manifestPath, { products } (+5 more)

### Community 54 - "proposal-builder.ts"
Cohesion: 0.22
Nodes (17): normalizeTermLookup(), modelTranslations, phraseTranslations, titleTranslations, buildTranslationProposal(), buildTranslationProposals(), descriptionSegments(), labels (+9 more)

### Community 55 - "useRouter"
Cohesion: 0.10
Nodes (16): AdminCollections(), CardBody(), CollectionData, CollectionEditor(), columns(), name(), onKeyDown(), CollectionItem (+8 more)

### Community 56 - "money"
Cohesion: 0.18
Nodes (18): AdminHistory(), Bilingual, count(), CustomerRow, CustomersTable(), date(), day(), presets (+10 more)

### Community 57 - "vite.config.ts"
Cohesion: 0.22
Nodes (7): @tailwindcss/vite@^4.3.5, vite@^8.4.4, @vitejs/plugin-react@^6.3.1, forwarded, @tailwindcss/vite, vite, @vitejs/plugin-react

### Community 58 - "run.ts"
Cohesion: 0.12
Nodes (19): FILES, Plan, SourceFile, SourceKind, StageRow, Table, arabicReport(), Integrity (+11 more)

### Community 59 - "page-skeleton.tsx"
Cohesion: 0.27
Nodes (13): Kind, samePage(), group(), skeletonKind(), useDelayed(), Bone(), CardsGrid(), CatalogSkeleton() (+5 more)

### Community 60 - "Customer"
Cohesion: 0.11
Nodes (14): check_code(), _digest(), _message(), send_code(), SendFailed, EmailCode, Meta, Purpose (+6 more)

### Community 61 - "OfficeGalleryView"
Cohesion: 0.22
Nodes (13): Photos, sharing, search snippets and staff invitations — 16–17 December 2026, CardPhoto(), FittedPhoto(), measure(), measured, offset(), PhotoFit, photoFit() (+5 more)

### Community 62 - "تدقيق ترحيل عملاء وطلبات Shopify — المرحلة الأولى"
Cohesion: 0.12
Nodes (14): استراتيجية تفعيل الحسابات المرحّلة — تصميم غير مفعّل, الطلبات وبنودها والشحن والإلغاء والاسترداد, العملاء والاتصال والعناوين والموافقات, القضايا غير المحسومة والجاهزية, المعاملات والمقارنات المالية, تدقيق ترحيل عملاء وطلبات Shopify — المرحلة الأولى, تسوية العملاء والطلبات, تسوية بنود الطلبات والكتالوج (+6 more)

### Community 63 - "rules.py"
Cohesion: 0.18
Nodes (7): admin_sections(), check_change(), check_delete(), other_active_super_admins(), StaffRuleError, requested_sections(), clean_sections()

### Community 64 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, preview, typecheck

### Community 65 - "Api"
Cohesion: 0.07
Nodes (13): AdminCatalogTests, product(), RawSourceTests, StorefrontTests, add_product(), Api, AuthTests, CollectionTests (+5 more)

### Community 67 - "isolated.ts"
Cohesion: 0.14
Nodes (15): assertIsolated(), backendDatabase, backendEnv(), backendPort, port, protectedDirs, python, realDataDir (+7 more)

### Community 68 - "Browser"
Cohesion: 0.12
Nodes (6): CustomerAddressTests, Browser, WebhookTests, OrderItemTests, SignedInRedirectTests, Guest checkout — 17 December 2026

### Community 69 - "office-set-design.spec.ts"
Cohesion: 0.10
Nodes (7): Product, children, python, root, vite, emails, dataDir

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

### Community 75 - "email-code.tsx"
Cohesion: 0.17
Nodes (15): CodeInput(), copy, digits(), ForgotPassword(), ask(), post(), Reply, ResendButton() (+7 more)

### Community 76 - "seo.py"
Cohesion: 0.10
Nodes (21): plain_text(), sitemap(), canonical_url(), _head(), indexing(), localized_path(), _number(), _offer() (+13 more)

### Community 77 - "prepare-proposals.ts"
Cohesion: 0.15
Nodes (12): allowed, editorialFile, hashes, importedFile, issues, merged, output, outputArg (+4 more)

### Community 78 - "write-review.ts"
Cohesion: 0.14
Nodes (13): bundle, corrected, editorial, imported, inputFiles, inputs, issues, ledger (+5 more)

### Community 81 - "customer_action"
Cohesion: 0.29
Nodes (6): customer_action(), history_tab(), json_body(), refused(), revoke_invitation(), save_collection()

### Community 84 - "postgres.ts"
Cohesion: 0.24
Nodes (9): decimal(), digest(), Columns, columns(), globalTables, names, stagePostgres(), StagingConnection (+1 more)

### Community 85 - "Locale"
Cohesion: 0.07
Nodes (33): ContactSettingsActions(), ContactSettingsPanel(), AdminCustomerService(), copy, FieldErrors, accepted, copy, Settings (+25 more)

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

### Community 91 - "browser_extra.py"
Cohesion: 0.10
Nodes (9): cell(), history_csv(), _locale(), paymob_resume(), paymob_return(), paymob_webhook(), _see_other(), _text() (+1 more)

### Community 92 - "integration.test.ts"
Cohesion: 0.19
Nodes (12): ar, dictionaries, DICTIONARY_REVIEW_STATUS, en, translate(), TranslationKey, keys, reviewedPublicCopy() (+4 more)

### Community 93 - "accounts/api.py"
Cohesion: 0.19
Nodes (8): first_name(), login(), logout(), person_name(), preview(), renew_session(), staff_dto(), sign_out_staff()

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
Nodes (8): AdminProduct, address, headers, MyOrder, headers, admin(), stamp, backendUrl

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

### Community 102 - "scripts"
Cohesion: 0.12
Nodes (17): scripts, backend:createstaff, backend:dev, backend:import, backend:migrate, backend:test, build, dev (+9 more)

### Community 103 - "ref_node_fs"
Cohesion: 0.15
Nodes (15): adminProduct(), createJsonCheckpoint(), ReplaceFile, replaceWithRetry(), fixture(), sandbox(), headers, runtimeDir (+7 more)

### Community 105 - "SEO and localization integration plan"
Cohesion: 0.20
Nodes (9): 1. Confirm the handoff and accepted content, 2. Add an explicit translation approval boundary, 3. Wire display localization without rewriting catalog values, 4. Connect the existing SEO helpers, 5. Shared-file touch list — deferred, 6. Validate before activation, Current integration status — 2026-12-05, Original pre-integration plan (historical) (+1 more)

### Community 106 - "home_video.py"
Cohesion: 0.24
Nodes (10): current(), payload(), save(), settings(), storefront_payload(), storefront_video(), upload(), HomeVideo (+2 more)

### Community 108 - "ContactMessage"
Cohesion: 0.15
Nodes (9): as_json(), send(), staff_list(), staff_message(), staff_payload(), ContactMessage, Meta, ContactMessageTests (+1 more)

### Community 110 - "admin-home.tsx"
Cohesion: 0.18
Nodes (12): AdminHome(), orderCount(), CoinStack(), Data, day(), lowStockLimit, lowStockProducts(), Metric() (+4 more)

### Community 111 - "OfficeGalleryView"
Cohesion: 0.22
Nodes (6): OfficeGalleryView(), changeSlide(), changeZoom(), handleKeys(), preview(), OfficePhotoArrow()

### Community 112 - "attempt_login"
Cohesion: 0.22
Nodes (4): attempt_login(), dummy_hash(), StaffBackend, Admin sections and one set of staff rules — 9 December 2026

### Community 113 - "AdminHomeVideo"
Cohesion: 0.43
Nodes (6): AdminHomeVideo(), choose(), refuse(), send(), setError(), textOf()

### Community 115 - "sourceFingerprint"
Cohesion: 0.16
Nodes (10): isProposalCurrent(), LocalizableProduct, sourceFingerprint(), Active-product English translation proposals, Isolated checks (from project root, PowerShell), Later review/integration, Prepared bundle, Preparing a future review revision (+2 more)

### Community 116 - "Api"
Cohesion: 0.16
Nodes (4): Api, DjangoAdministrationStaffTests, DjangoAdministrationTests, SectionAccessTests

### Community 118 - "staff"
Cohesion: 0.19
Nodes (3): StaffSessionTests, staff(), StaffLoginTests

### Community 119 - "extract-bird.mjs"
Cohesion: 0.25
Nodes (7): left, mask, pixels, seed, source, top, visited

### Community 120 - "Phases"
Cohesion: 0.29
Nodes (7): 1. Sign-in and sessions in Django, 2. Files and media in Django, 3. Catalog and admin logic in Django, 4. SEO and page HTML in Django, 5. The React app (Vite + React Router), 6. Tests, deployment and clean-up, Phases

### Community 124 - "Kent Fine Touch backend (Django)"
Cohesion: 0.33
Nodes (6): Authentication, Configuration, Database, Kent Fine Touch backend (Django), Layout, Setup (Windows)

### Community 125 - "AdminReviews"
Cohesion: 0.53
Nodes (5): AdminReviews(), call(), closeDraft(), json(), submit()

### Community 126 - "Kent Fine Touch"
Cohesion: 0.33
Nodes (6): Commands, Data and media, Kent Fine Touch, Local product management, Structure and direction, Windows quick start

### Community 127 - "public_products"
Cohesion: 0.17
Nodes (6): is_public(), public_product(), reviewed_public_copy(), public_products(), operation(), public_catalog()

### Community 128 - "checkout_guest"
Cohesion: 0.29
Nodes (4): checkout_guest(), remove_unused_logos(), store_logos(), is_disposable()

### Community 129 - "Product media classification contract"
Cohesion: 0.40
Nodes (4): Current state of the product detail pages, Data, Product media classification contract, Resolution order

### Community 130 - "تنفيذ تصميم تفاصيل أطقم المكتب"
Cohesion: 0.40
Nodes (4): التحقق ولقطات المراجعة, المراجعة, تعديل التصنيف, تنفيذ تصميم تفاصيل أطقم المكتب

### Community 131 - "AdminMessages"
Cohesion: 0.38
Nodes (6): AdminMessages(), change(), remove(), setRead(), CopyButton(), whatsappNumber()

### Community 133 - "Kent Fine Touch shared project rules"
Cohesion: 0.50
Nodes (3): Git workflow — all future development sessions, Isolated browser testing, Kent Fine Touch shared project rules

### Community 136 - "Shared instructions"
Cohesion: 0.50
Nodes (3): Git workflow — all future development sessions, Shared instructions, Testing and roles

### Community 137 - "تحديث صفحات تفاصيل الكريستال وإكسسوارات المكتب"
Cohesion: 0.50
Nodes (3): التحقق, تحديث صفحات تفاصيل الكريستال وإكسسوارات المكتب, لقطات قبل وبعد

### Community 139 - "settings"
Cohesion: 0.29
Nodes (6): clean_link(), current_links(), LinksSerializer, Meta, settings(), storefront_links()

### Community 155 - "commerce/api.py"
Cohesion: 0.16
Nodes (14): customer_row(), customer_stats(), google_complete_reply(), google_error(), google_identity_result(), google_pending_reply(), google_signed_in(), item_dto() (+6 more)

### Community 159 - "seo-localization.spec.ts"
Cohesion: 0.32
Nodes (5): officeDescription, cheerio@^1.2.0, cheerio, bot, plainSeoText()

### Community 164 - "error"
Cohesion: 0.21
Nodes (11): address_detail(), address_dto(), addresses(), change_password(), current_customer(), error(), me(), address_values() (+3 more)

## Knowledge Gaps
- **39 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Photos, sharing, search snippets and staff invitations — 16–17 December 2026` connect `OfficeGalleryView` to `catalog/models.py`, `Implementation status — 5 December 2026`, `useRouter`, `commerce/tests.py`?**
  _High betweenness centrality (0.374) - this node is a cross-community bridge._
- **Should `commerce/models.py` be split into smaller, more focused modules?**
  _Cohesion score 0.06352087114337568 - nodes in this community are weakly interconnected._
- **Why does `save_record()` connect `catalog/models.py` to `Api`, `.register`, `commerce/tests.py`, `.handle`, `OfficeGalleryView`?**
  _High betweenness centrality (0.303) - this node is a cross-community bridge._
- **Should `localized` be split into smaller, more focused modules?**
  _Cohesion score 0.08209255533199195 - nodes in this community are weakly interconnected._
- **Why does `arabicCount()` connect `useRouter` to `home.tsx`, `account.tsx`, `admin-orders.tsx`, `components/admin.tsx`, `admin-home.tsx`, `Admin`, `sourceFingerprint`, `money`, `OfficeGalleryView`?**
  _High betweenness centrality (0.291) - this node is a cross-community bridge._
- **Should `money` be split into smaller, more focused modules?**
  _Cohesion score 0.0647342995169082 - nodes in this community are weakly interconnected._
- **Should `home.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10317460317460317 - nodes in this community are weakly interconnected._