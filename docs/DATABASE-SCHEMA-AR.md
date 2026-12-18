# مخطط قاعدة بيانات شَيْن — Database Schema (AR)
**الإصدار:** 0.1 — **الحالة:** مسودة تصميمية للمراجعة، وليست ترحيلاً معتمداً أو مطبقاً على الإنتاج.

## 1. نطاق المخطط ومبدأ التصميم

يصف هذا المستند نموذج البيانات المستهدف لمنصة شَيْن بوحداتها الخمس: Jobs وProjects وServices وMarket وTrust. ينطلق التصميم من PostgreSQL ومخطط قاعدة البيانات `shayn` المستخدم في المستودع. وهو يفصل بين:
- الهوية الشخصية للمستخدم.
- الأدوار المهنية المتعددة للمستخدم.
- عضوية المستخدم وصلاحياته داخل مؤسسة.
- المحتوى التشغيلي لكل وحدة.
- السجلات المالية والتدقيقية والثقة.

**قاعدة أساسية:** لا يُستنتج دور المستخدم من نوع الإعلان، ولا تمنح عضوية المؤسسة صلاحيات خارج نطاقها. يجب فرض التفويض في الخادم، لا في الواجهة فقط.

## 2. ما هو موجود فعلياً في المستودع

بحسب مراجعة `schema.sql` و`migrations/006_orders.sql` و`migrations/007_identity_organizations.sql` و`prisma/schema.prisma` على فرع `feat/identity-organization-api-v2`:
- الجداول الأساسية: users, listings, applications, messages, reviews, reports.
- التجارة الأساسية: orders, order_items.
- الأدوار المهنية: user_roles.
- المؤسسات: organizations, organization_memberships, organization_invitations, organization_audit_logs.
- الترحيل 007 يضيف أساس الأدوار والمؤسسات بصورة إضافية ولا يحوّل البيانات القديمة تلقائياً إلى أدوار مهنية.
- توجد نمذجة Prisma لهذه الجداول، بينما يذكر PR #5 صراحة أن تشغيل API الحالي يعتمد `pg` وليس Prisma Client runtime.

هذا جرد لملفات وفرع تطوير؛ لا يثبت أن الترحيل 007 مطبق على قاعدة الإنتاج أو أن هذه الفروع مدمجة في main.

## 3. قواعد البيانات العامة

### 3.1 الهوية والحساب

| الجدول | الغرض | أهم الحقول/القيود |
|---|---|---|
| users | الحساب الشخصي الموحد | id, name, email, password_hash, role الإداري, is_active, timestamps |
| user_roles | الأدوار المهنية المتعددة | user_id + role مفتاح مركب؛ أمثلة: job_seeker, employer, freelancer, service_provider, seller, buyer |
| sessions / refresh_tokens | جلسات الدخول | **مقترح لاحق**؛ لا يفترض وجوده قبل مراجعة آلية المصادقة الحالية |

يجب إبقاء `users.role` الإداري منفصلاً عن `user_roles.role` المهنية. لا تستخدم الأدوار المهنية لتعيين صلاحية مشرف المنصة.

### 3.2 المؤسسات والعضويات

| الجدول | الغرض | أهم الحقول/القيود |
|---|---|---|
| organizations | كيان الشركة/الجمعية/الجهة/المتجر/الفريق | name, slug, kind, country_code, owner_user_id, status |
| organization_memberships | ربط المستخدم بالمؤسسة | organization_id + user_id مفتاح مركب؛ role وstatus |
| organization_invitations | دعوات العضوية | email, role, token_hash, expires_at, status |
| organization_audit_logs | سجل إجراءات المؤسسة | actor_user_id, target_user_id, action, details JSONB, created_at |

الأدوار الموجودة في ترحيل 007: owner, admin, recruiter, project_manager, commerce_manager, member. دور الدعوة لا يتضمن owner. يجب عدم إضافة صلاحيات تفصيلية قبل إعداد مصفوفة صلاحيات مستقلة.

### 3.3 المحتوى الموحد الحالي

| الجدول | الغرض | الملاحظات |
|---|---|---|
| listings | إعلان موحد بأنواع job/project/service/market | يحتوي user_id وtype وtitle وdescription وcategory وprice وcurrency وlocation وstatus |
| applications | التقديم على إعلان | unique(listing_id,user_id)؛ مناسب مبدئياً لتقديم الوظائف، ويحتاج تمييز تدفقات المشاريع |
| messages | رسائل بين المستخدمين مرتبطة بإعلان اختيارياً | يحتاج لاحقاً محادثات ومشاركين وسياسات احتفاظ |
| reviews | تقييم مستخدم | يجب ربط أهلية التقييم بمعاملة/تفاعل مكتمل قبل توسيعه |
| reports | بلاغ على مستخدم أو إعلان | ليس نظام نزاعات كاملاً |

## 4. المجالات المستهدفة لكل وحدة

هذه الكيانات **مقترحة للتوسع** وليست كلها موجودة في قاعدة البيانات الحالية.

### SHAYN Jobs
- job_details: listing_id PK/FK, employment_type, workplace_mode, seniority, salary_min/max (nullable), salary_currency, closing_at.
- job_applications: application_id PK/FK, applicant_user_id, resume_file_id nullable, answers JSONB, stage, submitted_at.
- application_events: application_id, actor_user_id, from_stage, to_stage, note, created_at.

### SHAYN Projects
- project_details: listing_id PK/FK, scope, budget_min/max nullable, currency, delivery_deadline nullable.
- project_proposals: project_id, freelancer_user_id, cover_letter, proposed_amount, currency, estimated_days, status.
- project_milestones: project_id, title, description, amount nullable, due_at nullable, status.
- project_deliverables: milestone_id, file_id, submitted_by, submitted_at, review_status.

يجب عدم مساواة عرض السعر بعقد نافذ أو دفعة محصلة. لا تُنشأ سجلات مالية فعلية قبل اعتماد نموذج الدفع والتعاقد.

### SHAYN Services
- service_details: listing_id PK/FK, delivery_mode, service_area, duration_minutes nullable, booking_required.
- service_requests: service_id, requester_user_id, requested_at nullable, description, status.
- service_request_events: request_id, actor_user_id, status, note, created_at.

### SHAYN Market
- stores: organization_id أو owner_user_id (واحد فقط بحسب قرار الملكية النهائي), display_name, slug, status.
- products: store_id, listing_id nullable للانتقال التدريجي, sku nullable, stock_tracking, status.
- product_variants: product_id, option_values JSONB, sku nullable, price_override nullable.
- carts / cart_items: buyer_user_id, currency, product_id, quantity, price_snapshot.
- orders / order_items: الجداول الحالية موجودة بصيغة طلب مرتبط بمشترٍ وبائع واحد؛ يلزم تصميم parent order + seller suborders إذا اعتمدت سلة متعددة البائعين.
- inventory_movements: product_id, quantity_delta, reason, reference_type/id, actor_user_id, created_at.

لا تعتمد حالياً مخزوناً متعدد المستودعات أو شحن شركات أو تسوية مالية آلية دون متطلبات تشغيلية مؤكدة.

### SHAYN Trust
- verification_cases: subject_type, subject_id, requested_scope, status, submitted_at, reviewed_by, decision_at.
- verification_documents: case_id, storage_key, document_type, checksum, uploaded_by, retention_state.
- trust_badges: subject_type, subject_id, scope, issued_at, expires_at nullable, revoked_at nullable.
- disputes: opened_by, respondent_type/id, related_order_or_project_id nullable, reason, status, resolution.
- dispute_events: dispute_id, actor_user_id, event_type, details JSONB, created_at.
- moderation_actions: target_type/id, action, reason, actor_user_id, created_at.

رفع وثيقة لا يعني التوثيق. لا تخزن محتوى الوثيقة في JSON أو في سجل عام؛ يخزن الملف في مساحة خاصة مع صلاحيات وصول وسجل تدقيق. فترات الاحتفاظ ومتطلبات التحقق القانوني غير محسومة.

## 5. الكيانات المشتركة المساندة

| الكيان المقترح | الغرض |
|---|---|
| categories | شجرة تصنيفات موحدة مع module, parent_id, slug, status |
| locations | دولة/منطقة/مدينة بمعرفات معيارية قابلة للتوسع |
| media_files | بيانات الملفات ومالكها ونطاق الوصول دون جعل التخزين عاماً |
| conversations / conversation_members | محادثات متعددة المشاركين |
| notifications | إشعارات داخلية وحالة القراءة |
| favorites | قوائم حفظ المستخدم |
| audit_logs | سجل تدقيق عام للأحداث الحساسة |
| idempotency_keys | منع تكرار العمليات الحساسة عند إعادة الطلب |

يجب أن تكون قيم الدولة والعملات مخزنة برموز معيارية، وألا يُفترض أن العملة الافتراضية USD مناسبة لكل سوق.

## 6. علاقات وقيود لا بد منها

1. كل سجل محتوى له مالك واضح: مستخدم أو مؤسسة؛ لا يُسمح بوجود مالكين معاً في السجل نفسه.
2. عند إنشاء إعلان نيابة عن مؤسسة، تحفظ `organization_id` و`created_by_user_id` منفصلين.
3. كل طلب كتابة باسم مؤسسة يتحقق من عضوية نشطة وصلاحية الإجراء على الخادم.
4. كل انتقال حالة مهم يسجل في جدول أحداث غير قابل للتعديل الاعتيادي.
5. المبالغ تحفظ NUMERIC بدقة مناسبة مع رمز العملة؛ لا تستخدم floating point.
6. تستخدم مفاتيح أجنبية وفهارس على مفاتيح البحث والحالة والوقت، وتحدد سياسات الحذف وفق طبيعة السجل.
7. لا تحذف سجلات الطلبات والنزاعات والتدقيق لمجرد حذف حساب مستخدم؛ تستخدم سياسة تعطيل/إخفاء وهوية مرجعية وفق سياسة احتفاظ معتمدة.
8. لا يمنح التقييم إلا بعد تحقق النظام من تفاعل مؤهل ومكتمل.

## 7. حالات البيانات المقترحة

- المحتوى: draft, pending_review, active, paused, closed, rejected, archived.
- المؤسسة: pending, active, suspended, rejected.
- العضوية: invited, active, suspended, removed.
- التوثيق: draft, submitted, in_review, approved, rejected, expired, revoked.
- النزاع: open, evidence_requested, under_review, resolved, dismissed, appealed.
- الطلب التجاري: pending, confirmed, preparing, shipped, completed, cancelled, disputed.

الحالات أعلاه مقترح موحد؛ يجب مواءمتها مع الحالات الموجودة في التطبيق قبل أي ترحيل.

## 8. استراتيجية الترحيل

- الحفاظ على الجداول الحالية وعدم إعادة إنشاء users/listings/orders.
- التعامل مع الترحيل 007 بوصفه ترحيلاً منفصلاً يحتاج مراجعة الاعتمادات السابقة الخاصة بإعدادات المدير.
- عدم ملء user_roles تلقائياً من users.role؛ يحتاج قراراً وقاعدة ترحيل قابلة للمراجعة.
- إضافة الجداول الجديدة على دفعات صغيرة مع اختبارات رجوع ونسخ احتياطي.
- لا تشغّل ترحيلاً على الإنتاج من CI أو عند بدء التطبيق تلقائياً.
- أي تغيير على طلبات أو مدفوعات يجب أن يمر باختبارات التزامن والتكرار والملكية والصلاحيات.

## 9. أسئلة اعتماد قبل تثبيت المخطط

| القرار | الحالة |
|---|---|
| هل الإعلان ملك للمستخدم أم المؤسسة أم كلاهما اختيارياً؟ | اعتماد مطلوب |
| هل المتجر كيان مستقل أم نوع مؤسسة؟ | اعتماد مطلوب |
| هل نحتفظ بجدول listings الموحد أم نفصل جداول كل وحدة تدريجياً؟ | قرار معماري مطلوب |
| هل السلة متعددة البائعين ضمن الإصدار الأول؟ | غير محسوم |
| هل المشاريع تتضمن تعاقداً ومراحل ومدفوعات داخلية؟ | غير محسوم |
| ما نطاق التوثيق: هوية شخصية، نشاط تجاري، وثائق مؤسسة، أم جميعها؟ | غير محسوم |
| ما سياسة الاحتفاظ بالوثائق والبيانات والحذف؟ | مراجعة قانونية وتشغيلية مطلوبة |
| ما نموذج العملات والتسوية؟ | غير محسوم |

## 10. معايير قبول الوثيقة

- كل جدول مصنف: موجود فعلياً، موجود في فرع غير مدمج، أو مقترح.
- كل علاقة ملكية وصلاحية موضحة.
- لا توجد رسوم أو عملات أو مدد احتفاظ أو التزامات قانونية مثبتة دون تحقق.
- تتوافق النسخة النهائية مع migrations الفعلية وواجهات API بعد مراجعتها.
- تُرفق ERD مرئية واختبارات سلامة مرجعية قبل اعتماد التنفيذ.

**تنبيه:** هذا المستند يصف مخططاً مستهدفاً ومقترحات توسعة، ولا يمثل SQL جاهزاً للتطبيق. يجب أن تسبق أي migration مراجعة الكود الحالي، واعتماد القرارات المفتوحة، واختبارها على قاعدة منفصلة.
