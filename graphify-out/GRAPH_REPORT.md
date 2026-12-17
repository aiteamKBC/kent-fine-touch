# Graph Report - Kent-Fine-Touch  (2026-12-17)

## Corpus Check
- 362 files · ~359,505 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: .woff2 6, (none) 2, .example 1)

## Summary
- 3182 nodes · 7734 edges · 150 communities (117 shown, 33 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 278 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1c70f068`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- commerce/api.py
- django_db
- localized
- admin-order-alerts.tsx
- order-product-picker.tsx
- Order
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
- AuditEntry
- @playwright/test
- files/tests.py
- Implementation status — 5 December 2026
- presentation.py
- storefront.py
- api_routes.py
- react
- Product
- staff_catalog.py
- Link
- error
- json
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
- components/admin.tsx
- pages.py
- validation/audit.ts
- StaffInvitation
- StaffManagementTests
- catalog/test_rules.py
- browser_session.py
- to_record
- commerce/tests.py
- customer_service.py
- SupabaseStorage
- parser.ts
- download-media.ts
- EmailCodeTests
- GoogleSignInTests
- proposal-builder.ts
- messages.py
- FilesTestCase
- admin-history.tsx
- run.ts
- role_user
- Customer
- useRouter
- تدقيق ترحيل عملاء وطلبات Shopify — المرحلة الأولى
- .send
- admin-collections.tsx
- catalog/tests.py
- StaffAdmin
- permissions.py
- Browser
- accounts/tests.py
- CollectionEditor
- compilerOptions
- sync-media.ts
- media.spec.ts
- json
- scripts
- seo.py
- prepare-proposals.ts
- write-review.ts
- settings.py
- Api
- .call
- PaymobCheckoutTests
- LocalStorage
- postgres.ts
- admin-social-links.tsx
- compilerOptions
- compilerOptions
- compilerOptions
- compilerOptions
- preparePlan
- OfficeGalleryView
- dev.mjs
- attempt_login
- Moving from Next.js to React (Vite) + Django
- Deploying on Hostinger (OpenLiteSpeed): React build + Django
- Kent Fine Touch — approved project brief
- AdminProduct
- account-pages.spec.ts
- account-reliability.spec.ts
- compilerOptions
- django_apps
- staff
- ref_node_fs
- RateLimitTests
- SEO and localization integration plan
- migration-phase1/validation.test.ts
- plain_text
- AdminCatalogTests
- extract-bird.mjs
- CustomerOrderTests
- RawSourceTests
- AdminHomeVideo
- sourceFingerprint
- GuestCheckoutTests
- model.ts
- Phases
- StoreState
- GoogleBrowserTests
- Kent Fine Touch backend (Django)
- admin-reviews.tsx
- Kent Fine Touch
- public_catalog
- upload
- Product media classification contract
- تنفيذ تصميم تفاصيل أطقم المكتب
- home.tsx
- admin-home.tsx
- Kent Fine Touch shared project rules
- resume_paymob
- Shared instructions
- تحديث صفحات تفاصيل الكريستال وإكسسوارات المكتب
- Original Kent Fine Touch logos
- settings
- database/README.md
- MISSING_SPECS.ar.md
- OWNER_DECISIONS.ar.md
- validation/README.md
- admin-messages.tsx

## God Nodes (most connected - your core abstractions)
1. `Implementation status — 5 December 2026` - 56 edges
2. `Admin()` - 53 edges
3. `Locale` - 50 edges
4. `react` - 49 edges
5. `Link()` - 48 edges
6. `Product` - 45 edges
7. `@playwright/test` - 45 edges
8. `base` - 44 edges
9. `AuditEntry` - 43 edges
10. `localized()` - 42 edges

## Surprising Connections (you probably didn't know these)
- `Email codes: account confirmation and forgotten passwords — 13 December 2026` --references--> `EmailCode`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → backend/commerce/models.py
- `P0 hardening — 5 December 2026` --references--> `AdminProduct`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → frontend/src/lib/model.ts
- `P1 storefront architecture and performance — 5 December 2026` --references--> `operationScope()`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → frontend/src/lib/permissions.ts
- `Account required to buy — 8 December 2026 (checkout part replaced on 17 December)` --references--> `CustomerOrderTests`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → backend/commerce/tests.py
- `Deleting a customer — 8 December 2026` --references--> `AuditEntry`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → backend/catalog/models.py

## Import Cycles
- None detected.

## Communities (150 total, 33 thin omitted)

### Community 0 - "commerce/api.py"
Cohesion: 0.10
Nodes (31): auto_verified(), code_customer(), codes_off(), customer_dto(), forgot_password(), google_complete_reply(), google_error(), google_identity_result() (+23 more)

### Community 1 - "django_db"
Cohesion: 0.04
Nodes (25): Migration, Migration, Migration, Migration, Migration, Migration, Migration, Migration (+17 more)

### Community 2 - "localized"
Cohesion: 0.07
Nodes (46): AccessoryProductDetails(), DetailsProduct, ProductInformation(), Tab, Group, OfficeSetDetails(), Product, Tab (+38 more)

### Community 3 - "admin-order-alerts.tsx"
Cohesion: 0.10
Nodes (28): AdminAccountMenu(), close(), onKey(), Admin(), mayOpen(), openMessages(), openNewOrder(), persist() (+20 more)

### Community 4 - "order-product-picker.tsx"
Cohesion: 0.11
Nodes (18): OrderItem, DraftBase, OrderDraftLine, OrderItemsEditor(), words, OrderPickerDetails(), variantDetails(), categories (+10 more)

### Community 5 - "Order"
Cohesion: 0.09
Nodes (25): Command, Command, Order, Meta, PaymentStatus, Status, OrderEvent, Meta (+17 more)

### Community 6 - "account.tsx"
Cohesion: 0.08
Nodes (49): AccessInput(), AccountArea(), changeAddress(), done(), accountError(), AccountPasswordCard(), Address, AddressFields() (+41 more)

### Community 7 - "admin-staff.tsx"
Cohesion: 0.15
Nodes (28): useLiveRefresh(), AdminStaff(), dateText(), Dialog(), fieldText(), Invitation, InvitationRow(), InviteDialog() (+20 more)

### Community 8 - "store.tsx"
Cohesion: 0.07
Nodes (47): InviteState, StaffInvite(), AccountPage(), AccountShell(), Home(), isSupportingPage(), isSupportingSection(), FloatingWhatsApp() (+39 more)

### Community 9 - "history.py"
Cohesion: 0.15
Nodes (15): iso(), number(), customer_row(), item_dto(), counted_items(), customers(), in_period(), page_slice() (+7 more)

### Community 10 - "admin-orders.tsx"
Cohesion: 0.07
Nodes (34): actionLabels, AdminCustomers(), AdminOrders(), archivable(), cancelledLabels, ContactLinks(), CustomerCard(), CustomerModal() (+26 more)

### Community 11 - "admin-media.tsx"
Cohesion: 0.06
Nodes (41): accepted, copy, Copy, heicTypes, isAccepted(), Job, JobOverlay(), Lightbox() (+33 more)

### Community 12 - "frontend/package.json"
Cohesion: 0.07
Nodes (38): devDependencies, eslint@^10.17.0, @eslint/js@^10.0.1, eslint-plugin-react-hooks@^7.1.1, eslint-plugin-react-refresh@^0.5.8, globals@^17.15.0, tailwindcss@^4.3.5, @tailwindcss/vite@^4.3.5 (+30 more)

### Community 13 - "backend.ts"
Cohesion: 0.09
Nodes (19): AdminCollection, headers, StoredOrders, pendingFor(), stamp, admin(), headers, stamp (+11 more)

### Community 14 - "package.json"
Cohesion: 0.09
Nodes (27): officeDescription, devDependencies, cheerio@^1.2.0, csv-parse@^7.0.3, @playwright/test@^1.57.0, prettier@^3.10.2, sanitize-html@^2.17.0, sharp@^0.35.6 (+19 more)

### Community 15 - ".register"
Cohesion: 0.12
Nodes (7): CheckoutTests, CustomerDeletionTests, HistoryTests, SavedBagTests, StaffTests, Deleting a customer — 8 December 2026, Deleting an order — 8 December 2026

### Community 16 - "AuditEntry"
Cohesion: 0.10
Nodes (9): AuditEntry, Entity, Meta, CustomerServiceTests, HomeVideoTests, CustomerReviewTests, screenshot(), WhatsAppTests (+1 more)

### Community 17 - "@playwright/test"
Cohesion: 0.06
Nodes (18): @playwright/test, headers, headers, headers, headers, headers, headers, headers (+10 more)

### Community 18 - "files/tests.py"
Cohesion: 0.10
Nodes (18): _encode(), _fit(), ImageFileError, is_heic(), _open(), sniff(), _store(), store_logo() (+10 more)

### Community 19 - "Implementation status — 5 December 2026"
Cohesion: 0.04
Nodes (45): Account pages and header highlight — 9 December 2026, Actual source reconciliation, Admin Home and dashboard tidy-up — 7 December 2026, Admin Home redesign — 8 December 2026, Admin order window redesign — 12 December 2026, Admin orders screen redesign — 10 December 2026, Admin orders screen: reference polish — 12 December 2026, Admin › Sales history — 6 December 2026 (+37 more)

### Community 20 - "presentation.py"
Cohesion: 0.09
Nodes (29): _data(), deliver(), deliver_url(), detail_contents(), detail_copy(), detail_gallery(), detail_media(), fingerprint() (+21 more)

### Community 21 - "storefront.py"
Cohesion: 0.08
Nodes (19): CollectionOrder, Meta, apply_order(), available(), by_price_high(), card_product(), is_public(), localized() (+11 more)

### Community 22 - "api_routes.py"
Cohesion: 0.07
Nodes (18): clean_cart(), clean_wishlist(), orders_summary(), saved_bag(), SavedBag, Meta, orders_in_staff_list(), as_method() (+10 more)

### Community 23 - "react"
Cohesion: 0.07
Nodes (23): dependencies, lucide-react@^0.468.0, react@^19.3.1, react-dom@^19.3.1, react-router@^8.5.4, Props, AdminSignIn(), copy (+15 more)

### Community 24 - "Product"
Cohesion: 0.08
Nodes (22): Bilingual, collection_detail(), CollectionInput, CustomizationInput, error(), health(), ImageInput, OptionInput (+14 more)

### Community 25 - "staff_catalog.py"
Cohesion: 0.09
Nodes (27): main_image(), thumbnail_url(), admin_collections(), admin_product(), all_records(), apply_stock_changes(), _backend_error(), _bilingual() (+19 more)

### Community 26 - "Link"
Cohesion: 0.10
Nodes (29): AboutStory(), Chapter, copy, photos, OrderConfirmation(), CartPage(), name(), ContactForm() (+21 more)

### Community 27 - "error"
Cohesion: 0.09
Nodes (40): address_detail(), address_dto(), addresses(), change_password(), checkout(), checkout_error(), checkout_guest(), current_customer() (+32 more)

### Community 28 - "json"
Cohesion: 0.09
Nodes (11): Command, read(), diff_records(), _diff_variants(), fingerprint(), _same(), create_intention(), hosted_url() (+3 more)

### Community 29 - "accounts/admin.py"
Cohesion: 0.12
Nodes (4): Command, StaffProfile, Meta, Role

### Community 30 - "core.ts"
Cohesion: 0.19
Nodes (16): CatalogIdentity, IndexedCustomer, OrderGroup, StagedOrder, Decimal, emailHint(), emailShape(), Issue (+8 more)

### Community 31 - "commerce/admin.py"
Cohesion: 0.11
Nodes (15): AuditEntryAdmin, CollectionOrderAdmin, ImageInline, ProductAdmin, VariantInline, AddressInline, CustomerAdmin, EventInline (+7 more)

### Community 32 - "views.py"
Cohesion: 0.10
Nodes (18): content_type(), imported_public_url(), _local_root(), storage_for(), _bytes(), home_video(), imported(), order_file() (+10 more)

### Community 33 - "staff.py"
Cohesion: 0.15
Nodes (26): admin_sections(), effective_sections(), StaffRuleError, write_audit(), accept(), audit(), body(), display_name() (+18 more)

### Community 34 - "reviews.py"
Cohesion: 0.17
Nodes (16): CustomerReview, Meta, ReviewSettings, audit(), current_settings(), move(), remove_review_image(), review() (+8 more)

### Community 35 - "test_seo_rules.py"
Cohesion: 0.22
Nodes (4): HiddenProductPageRules, RequestHostTests, SitemapViewRules, stored()

### Community 36 - "home_video.py"
Cohesion: 0.09
Nodes (15): current(), payload(), save(), settings(), storefront_payload(), storefront_video(), upload(), HomeVideo (+7 more)

### Community 37 - "foundation.test.ts"
Cohesion: 0.20
Nodes (18): LOCALIZATION_REVIEW_STATUS, LocalizationLocale, LocalizedTerm, TermDefinition, TermKind, ar, dictionaries, DICTIONARY_REVIEW_STATUS (+10 more)

### Community 38 - "services.py"
Cohesion: 0.09
Nodes (22): checkout_options(), Source, address_snapshot(), amend_order_items(), archived_order_ids(), cancelled_by(), clean_personalization(), guest_key_digest() (+14 more)

### Community 39 - "components/admin.tsx"
Cohesion: 0.10
Nodes (23): CollectionData, handleFrom(), labels, navIcons, NumberField(), ProductEdit, ProductEditor(), roleNames (+15 more)

### Community 40 - "pages.py"
Cohesion: 0.13
Nodes (16): normalize_lookup(), english(), go(), not_found(), render(), robots(), root(), shell() (+8 more)

### Community 41 - "validation/audit.ts"
Cohesion: 0.13
Nodes (19): numberTokens(), AuditableProduct, auditAndRevise(), categoryEvidence(), plain(), Proposal, ReviewBundle, Row (+11 more)

### Community 42 - "StaffInvitation"
Cohesion: 0.07
Nodes (9): AccessFields, pending_invitation(), sign_in_taken(), StaffChangeForm, StaffCreationForm, Meta, StaffInvitationAdmin, StaffInvitation (+1 more)

### Community 43 - "StaffManagementTests"
Cohesion: 0.19
Nodes (3): signed_in(), StaffLoginTests, StaffManagementTests

### Community 44 - "catalog/test_rules.py"
Cohesion: 0.15
Nodes (7): AuditDiffRules, AuditEntryRules, form(), InputRules, PublicAllowlistRules, SaveRules, ApiTestCase

### Community 45 - "browser_session.py"
Cohesion: 0.09
Nodes (23): login(), logout(), me(), preview(), renew_session(), staff_dto(), _clear(), customer_cookie_value() (+15 more)

### Community 46 - "to_record"
Cohesion: 0.19
Nodes (6): products_queryset(), Command, stamp(), to_record(), ImportTests, stored()

### Community 47 - "commerce/tests.py"
Cohesion: 0.07
Nodes (20): _clear(), google_callback(), done(), google_complete(), google_pending(), google_start(), logout(), safe_next() (+12 more)

### Community 48 - "customer_service.py"
Cohesion: 0.13
Nodes (15): current_settings(), display_phone(), settings(), SettingsSerializer, Meta, storefront_contact(), CustomerServiceSettings, WhatsAppSettings (+7 more)

### Community 49 - "SupabaseStorage"
Cohesion: 0.19
Nodes (4): StorageError, SupabaseStorage, _timestamp(), Media in Supabase Storage

### Community 50 - "parser.ts"
Cohesion: 0.15
Nodes (15): create(), adminProduct(), defaultCustomization(), isPublic(), Product, absent, file, { products, report } (+7 more)

### Community 51 - "download-media.ts"
Cohesion: 0.12
Nodes (16): createJsonCheckpoint(), ReplaceFile, replaceWithRetry(), active, checkpoint, checkpointWarnings, dir, failures (+8 more)

### Community 54 - "proposal-builder.ts"
Cohesion: 0.22
Nodes (17): normalizeTermLookup(), modelTranslations, phraseTranslations, titleTranslations, buildTranslationProposal(), buildTranslationProposals(), descriptionSegments(), labels (+9 more)

### Community 55 - "messages.py"
Cohesion: 0.16
Nodes (10): as_json(), send(), staff_list(), staff_message(), staff_payload(), ContactMessage, Meta, OrderCounter (+2 more)

### Community 56 - "FilesTestCase"
Cohesion: 0.21
Nodes (5): box(), FilesTestCase, HomeVideoTests, mp4(), UploadTests

### Community 57 - "admin-history.tsx"
Cohesion: 0.13
Nodes (22): AdminHistory(), Bilingual, count(), CustomerRow, CustomersTable(), date(), day(), presets (+14 more)

### Community 58 - "run.ts"
Cohesion: 0.16
Nodes (12): FILES, Plan, SourceFile, SourceKind, arabicReport(), Integrity, git(), main() (+4 more)

### Community 59 - "role_user"
Cohesion: 0.28
Nodes (3): SessionRules, staff_cookie_value(), role_user()

### Community 60 - "Customer"
Cohesion: 0.09
Nodes (15): check_code(), _digest(), _message(), send_code(), SendFailed, Customer, Meta, EmailCode (+7 more)

### Community 61 - "useRouter"
Cohesion: 0.20
Nodes (12): CodeInput(), copy, digits(), ForgotPassword(), ask(), post(), Reply, ResendButton() (+4 more)

### Community 62 - "تدقيق ترحيل عملاء وطلبات Shopify — المرحلة الأولى"
Cohesion: 0.12
Nodes (14): استراتيجية تفعيل الحسابات المرحّلة — تصميم غير مفعّل, الطلبات وبنودها والشحن والإلغاء والاسترداد, العملاء والاتصال والعناوين والموافقات, القضايا غير المحسومة والجاهزية, المعاملات والمقارنات المالية, تدقيق ترحيل عملاء وطلبات Shopify — المرحلة الأولى, تسوية العملاء والطلبات, تسوية بنود الطلبات والكتالوج (+6 more)

### Community 64 - "admin-collections.tsx"
Cohesion: 0.16
Nodes (14): AdminCollections(), CardBody(), CollectionEditor(), columns(), name(), onKeyDown(), CollectionItem, copy (+6 more)

### Community 65 - "catalog/tests.py"
Cohesion: 0.12
Nodes (8): product(), StorefrontTests, add_product(), Api, AuthTests, ApiCalls, head(), PageTests

### Community 66 - "StaffAdmin"
Cohesion: 0.12
Nodes (4): StaffAdmin, Principal, has_permission(), SignedOut

### Community 67 - "permissions.py"
Cohesion: 0.16
Nodes (5): check_change(), other_active_super_admins(), RoleRules, can(), clean_sections()

### Community 68 - "Browser"
Cohesion: 0.11
Nodes (6): CustomerAddressTests, Browser, WebhookTests, OrderItemTests, SignedInRedirectTests, Guest checkout — 17 December 2026

### Community 69 - "accounts/tests.py"
Cohesion: 0.16
Nodes (4): Api, DjangoAdministrationStaffTests, DjangoAdministrationTests, SectionAccessTests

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

### Community 74 - "json"
Cohesion: 0.18
Nodes (5): RequestCount, Meta, hit(), limit_for(), RateLimitMiddleware

### Community 75 - "scripts"
Cohesion: 0.12
Nodes (17): scripts, backend:createstaff, backend:dev, backend:import, backend:migrate, backend:test, build, dev (+9 more)

### Community 76 - "seo.py"
Cohesion: 0.06
Nodes (28): plain_text(), canonical_url(), _head(), indexing(), json_ld_script(), localized_path(), _number(), _offer() (+20 more)

### Community 77 - "prepare-proposals.ts"
Cohesion: 0.14
Nodes (13): allowed, editorialFile, hashes, importedFile, issues, merged, output, outputArg (+5 more)

### Community 78 - "write-review.ts"
Cohesion: 0.14
Nodes (13): bundle, corrected, editorial, imported, inputFiles, inputs, issues, ledger (+5 more)

### Community 80 - "Api"
Cohesion: 0.09
Nodes (6): HistoryCsvTests, PaymobBrowserTests, ContactMessageTests, AccountTests, Api, OrderListQueryTests

### Community 81 - ".call"
Cohesion: 0.24
Nodes (3): CollectionTests, form(), ProductTests

### Community 84 - "postgres.ts"
Cohesion: 0.21
Nodes (14): decimal(), digest(), StageRow, Table, Columns, columns(), globalTables, names (+6 more)

### Community 85 - "admin-social-links.tsx"
Cohesion: 0.14
Nodes (13): AdminContactLayout(), ContactSettingsActions(), ContactSettingsPanel(), AdminCustomerService(), copy, FieldErrors, AdminSocialLinks(), copy (+5 more)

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

### Community 90 - "preparePlan"
Cohesion: 0.25
Nodes (13): preparePlan(), add(), count(), currency(), date(), duplicateGroups(), emit(), enumCount() (+5 more)

### Community 91 - "OfficeGalleryView"
Cohesion: 0.12
Nodes (19): Photos, sharing, search snippets and staff invitations — 16–17 December 2026, CardPhoto(), FittedPhoto(), measure(), measured, OfficeGalleryView(), changeSlide(), changeZoom() (+11 more)

### Community 92 - "dev.mjs"
Cohesion: 0.29
Nodes (4): children, python, root, vite

### Community 93 - "attempt_login"
Cohesion: 0.22
Nodes (4): attempt_login(), dummy_hash(), StaffBackend, Admin sections and one set of staff rules — 9 December 2026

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
Cohesion: 0.13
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

### Community 103 - "ref_node_fs"
Cohesion: 0.09
Nodes (23): fixture(), emails, sandbox(), headers, assertIsolated(), dataDir, port, protectedDirs (+15 more)

### Community 105 - "SEO and localization integration plan"
Cohesion: 0.20
Nodes (9): 1. Confirm the handoff and accepted content, 2. Add an explicit translation approval boundary, 3. Wire display localization without rewriting catalog values, 4. Connect the existing SEO helpers, 5. Shared-file touch list — deferred, 6. Validate before activation, Current integration status — 2026-12-05, Original pre-integration plan (historical) (+1 more)

### Community 106 - "migration-phase1/validation.test.ts"
Cohesion: 0.16
Nodes (8): equals(), readSource(), StagingConnection, catalog, csv(), FakeStagingConnection, fixture(), plan()

### Community 109 - "extract-bird.mjs"
Cohesion: 0.22
Nodes (7): left, mask, pixels, seed, source, top, visited

### Community 113 - "AdminHomeVideo"
Cohesion: 0.21
Nodes (10): accepted, AdminHomeVideo(), choose(), refuse(), send(), setError(), copy, Settings (+2 more)

### Community 115 - "sourceFingerprint"
Cohesion: 0.29
Nodes (7): isProposalCurrent(), sourceFingerprint(), Active-product English translation proposals, Isolated checks (from project root, PowerShell), Later review/integration, Prepared bundle, Preparing a future review revision

### Community 118 - "model.ts"
Cohesion: 0.07
Nodes (35): Catalog(), CatalogListing(), isStoreCategory(), storeCategories, StoreCategory, supportingPages, supportingSections, applyOrder() (+27 more)

### Community 120 - "Phases"
Cohesion: 0.29
Nodes (7): 1. Sign-in and sessions in Django, 2. Files and media in Django, 3. Catalog and admin logic in Django, 4. SEO and page HTML in Django, 5. The React app (Vite + React Router), 6. Tests, deployment and clean-up, Phases

### Community 124 - "Kent Fine Touch backend (Django)"
Cohesion: 0.33
Nodes (6): Authentication, Configuration, Database, Kent Fine Touch backend (Django), Layout, Setup (Windows)

### Community 125 - "admin-reviews.tsx"
Cohesion: 0.19
Nodes (10): accepted, AdminReviews(), call(), closeDraft(), json(), submit(), copy, Draft (+2 more)

### Community 126 - "Kent Fine Touch"
Cohesion: 0.33
Nodes (6): Commands, Data and media, Kent Fine Touch, Local product management, Structure and direction, Windows quick start

### Community 129 - "Product media classification contract"
Cohesion: 0.40
Nodes (4): Current state of the product detail pages, Data, Product media classification contract, Resolution order

### Community 130 - "تنفيذ تصميم تفاصيل أطقم المكتب"
Cohesion: 0.40
Nodes (4): التحقق ولقطات المراجعة, المراجعة, تعديل التصنيف, تنفيذ تصميم تفاصيل أطقم المكتب

### Community 131 - "home.tsx"
Cohesion: 0.10
Nodes (16): copy, renderSection(), HomeData, reasonIcons, copy, HomeReviews(), StoreReview, SectionTitle() (+8 more)

### Community 132 - "admin-home.tsx"
Cohesion: 0.17
Nodes (14): AdminHome(), orderCount(), CoinStack(), Data, day(), lowStockLimit, lowStockProducts(), Metric() (+6 more)

### Community 133 - "Kent Fine Touch shared project rules"
Cohesion: 0.50
Nodes (3): Git workflow — all future development sessions, Isolated browser testing, Kent Fine Touch shared project rules

### Community 134 - "resume_paymob"
Cohesion: 0.12
Nodes (8): cell(), history_csv(), _locale(), paymob_resume(), paymob_return(), paymob_webhook(), _see_other(), _text()

### Community 136 - "Shared instructions"
Cohesion: 0.50
Nodes (3): Git workflow — all future development sessions, Shared instructions, Testing and roles

### Community 137 - "تحديث صفحات تفاصيل الكريستال وإكسسوارات المكتب"
Cohesion: 0.50
Nodes (3): التحقق, تحديث صفحات تفاصيل الكريستال وإكسسوارات المكتب, لقطات قبل وبعد

### Community 139 - "settings"
Cohesion: 0.16
Nodes (8): SocialLinks, clean_link(), current_links(), LinksSerializer, Meta, settings(), storefront_links(), SocialLinksTests

### Community 153 - "admin-messages.tsx"
Cohesion: 0.23
Nodes (9): AdminMessages(), change(), remove(), setRead(), CopyButton(), Message, Payload, useUnreadMessages() (+1 more)

## Knowledge Gaps
- **33 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Photos, sharing, search snippets and staff invitations — 16–17 December 2026` connect `OfficeGalleryView` to `Product`, `admin-collections.tsx`, `json`, `Implementation status — 5 December 2026`?**
  _High betweenness centrality (0.399) - this node is a cross-community bridge._
- **Should `commerce/api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.10048309178743961 - nodes in this community are weakly interconnected._
- **Why does `save_record()` connect `Product` to `catalog/tests.py`, `.register`, `commerce/tests.py`, `OfficeGalleryView`, `json`?**
  _High betweenness centrality (0.321) - this node is a cross-community bridge._
- **Should `django_db` be split into smaller, more focused modules?**
  _Cohesion score 0.043740573152337855 - nodes in this community are weakly interconnected._
- **Why does `arabicCount()` connect `admin-collections.tsx` to `admin-order-alerts.tsx`, `admin-home.tsx`, `home.tsx`, `account.tsx`, `components/admin.tsx`, `foundation.test.ts`, `admin-orders.tsx`, `OfficeGalleryView`?**
  _High betweenness centrality (0.314) - this node is a cross-community bridge._
- **Should `localized` be split into smaller, more focused modules?**
  _Cohesion score 0.07042253521126761 - nodes in this community are weakly interconnected._
- **Should `admin-order-alerts.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09682539682539683 - nodes in this community are weakly interconnected._