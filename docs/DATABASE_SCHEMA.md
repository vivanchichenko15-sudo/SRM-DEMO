# 📊 Структура базы данных Robotics ERP

**Версия:** 3.6  
**Дата:** 24.12.2026  
**Статус:** Актуально (соответствует `backend/prisma/schema.prisma`)

---

## 🏗️ Общая структура

База данных PostgreSQL `robot_erp_db`, доступ через Prisma ORM.  
В схеме **39 прикладных таблиц** и служебная таблица `_prisma_migrations`.

### Структура продукта
```
Project → ModelGeneration (модель / поколение) → Model (версия) → Node → Subnode (иерархия подсборок) → Item → ItemRevision
Model (версия) → ModelInstance (экземпляр: порядковый номер, серийный номер, статус)
Wave → ModelInstance (партия экземпляров версии в волне)
```
Код проекта буквенный (`AR`), коды модели (`4`), версии (`1`) и экземпляра (`001`, после 999 — `1000`) — цифровые. Серийный номер экземпляра формируется как `AR4.1-001` и может быть изменён вручную.

### Закупочный процесс
```
PartList → PartListLine
PartList → QuoteRequest → QuoteRequestRecipient
PartList → Quotation → QuotationItem
PartList / Quotation → PurchaseOrder → PurchaseOrderItem
PurchaseOrder → DeliveryBatch → BatchItem
```

### Покрытие спецификации
```
Model (версия) → ModelItemExclusion (исключения «не закупать»)
Model (версия) → ModelSpecSnapshot (снимки спецификации при отправке/заказе)
Model (версия) → ModelSpecImport (история выгрузок: файл, автор, снимок строк, изменения added/changed/removed)
Model (версия) → SpecChangeReview (решения «принято/отклонено» по изменениям, комментарий и автор)
Item.uploaded_at / change_type / previous_revision / change_reason / changed_at — дата выгрузки и метаданные изменения позиции
Item.link_manual / is_manual / original_subnode_id / original_path_key — ручные данные и привязка ручных позиций при повторном импорте
DocumentVersion (entity_type, entity_id) — версии Part List, КП и заказов (снимок состава и реквизитов)
ModelInstance — фактические экземпляры версии (потребность считается по ним)
Wave.is_supplementary — дополнительные волны для изменений спецификации
PartListLine.spec_quantity_per_instance — норма на 1 экземпляр на момент включения
PartList → ProcurementDecision (одно выбранное КП, решение КК/УЛ, способ закупки, НМЦД, протокол)
PurchaseOrder → треки статусов и дат (внешний ЦС 01–07, договор, производство, оплата, логистика, приёмка) + SLA-расчёт
PurchaseOrder ↔ AgentBatch (партия агента, многие-ко-многим) → DeliveryBatch
Supplier.country / is_foreign → признак зарубежного производителя и участие агента
```

### Справочники и служебные таблицы
- `agents` — агенты закупок
- `suppliers` — производители
- `waves` — волны закупок
- `procurement_files` — файлы Part List, рассылок, КП и заказов
- `purchase_order_status_history` — история статусов заказов
- `app_settings` — настройки системы (курсы валют, формы таблиц, видимость столбцов)
- `notifications` (с ключом дедупликации `dedupe_key`), `change_log` (с привязкой к модели `model_id`), `spec_change_reviews`, `document_versions`
- `procurement_decisions` — решение КК/УЛ и выбор одного КП на Part List
- `agent_batches`, `agent_batch_orders`, `agent_batch_items` — партии агента и их связь с заказами и позициями
- `suppliers.country`, `suppliers.is_foreign` — страна и признак зарубежного производителя

---

## 📋 Таблицы

### 1. Структура продукта

#### `projects` (Проекты)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| name | VARCHAR(200) | Название проекта |
| code | VARCHAR(50) | Уникальный код |
| description | TEXT | Описание |
| customer | VARCHAR(300) | Заказчик (свободный текст) |
| team | VARCHAR(500) | Команда (свободный текст) |
| status | VARCHAR(50) | `active`, `paused`, `inactive` |
| responsible_user_id | UUID | Ответственный пользователь (`users.id`) |
| start_date | DATE | Дата создания/старта проекта |
| deadline_date | DATE | Дата окончания проекта |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

#### `model_generations` (Модели / поколения)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| project_id | UUID | Проект (`projects.id`, cascade) |
| code | VARCHAR(20) | Цифровой код модели в проекте (например, `4`) |
| name | VARCHAR(200) | Название модели (по умолчанию «Модель AR4») |
| description | TEXT | Описание |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

Уникальность: `[project_id, code]`.

#### `models` (Версии модели)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| project_id | UUID | Проект (`projects.id`, cascade) |
| generation_id | UUID | Модель/поколение (`model_generations.id`, cascade) |
| name | VARCHAR(200) | Название версии |
| code | VARCHAR(100) | Цифровой код версии в модели (например, `1`) |
| description | TEXT | Описание |
| status | VARCHAR(50) | `planning`, `in_development`, `development_completed`, `assembly`, `testing`, `ready` |
| deadline_date | DATE | Дедлайн версии |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

Уникальность: `[generation_id, code]`. Версия — владелец спецификации, волн, Part List, покрытия и экземпляров. Полное обозначение версии формируется как `<проект><модель>.<версия>` (например, `AR4.1`).

#### `model_instances` (Экземпляры версии)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| version_id | UUID | Версия (`models.id`, cascade) |
| wave_id | UUID | Волна, закупающая партию (`waves.id`, set null) |
| code | VARCHAR(20) | Порядковый номер (`001`…`999`, далее `1000`, `1001`, …) |
| name | VARCHAR(200) | Необязательное название экземпляра |
| serial | VARCHAR(100) | Серийный номер, уникальный (например, `AR4.1-001`) |
| serial_is_manual | BOOLEAN | `true` — серийный номер задан вручную и не перегенерируется |
| status | VARCHAR(50) | `planned`, `in_production`, `assembled`, `in_operation`, `decommissioned` |
| notes | TEXT | Примечание |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

Уникальность: `[version_id, code]` и `serial`. При создании регулярной волны недостающие экземпляры создаются автоматически; при изменении количества в волне состав экземпляров синхронизируется.

#### `nodes` (Узлы)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| model_id | UUID | Модель (`models.id`, cascade) |
| name | VARCHAR(200) | Название узла |
| description | TEXT | Описание |
| code | VARCHAR(200) | Обозначение из NX |
| revision | VARCHAR(50) | Ревизия |
| item_type | VARCHAR(100) | Тип элемента |
| material / finish | VARCHAR(300) | Материал / покрытие |
| revision_status | VARCHAR(100) | Статус ревизии элемента |
| revision_applicability | VARCHAR(100) | Применяемость ревизии |
| quantity | INTEGER | Количество |
| unit_mass / assembly_mass | DECIMAL(30,15) | Масса на единицу / на сборку |
| is_composite | BOOLEAN | Составное? |
| overall_length / overall_width / overall_height | DECIMAL(30,15) | Габаритные размеры |
| last_modified_at | TIMESTAMP | Дата последнего изменения в NX |
| level | INTEGER | Уровень вложенности |
| sort_order | INTEGER | Порядок сортировки |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

#### `subnodes` (Подсборки)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| node_id | UUID | Узел (`nodes.id`, cascade) |
| parent_id | UUID | Родительская подсборка (`subnodes.id`, самоссылка, cascade) |
| plm_code | VARCHAR(200) | Обозначение из PLM/NX |
| plm_name | VARCHAR(500) | Название из PLM/NX |
| revision | VARCHAR(50) | Ревизия |
| item_type | VARCHAR(100) | Тип элемента |
| material / finish | VARCHAR(300) | Материал / покрытие |
| revision_status | VARCHAR(100) | Статус ревизии |
| revision_applicability | VARCHAR(100) | Применяемость ревизии |
| quantity | INTEGER | Количество |
| unit_mass / assembly_mass | DECIMAL(30,15) | Массы |
| is_composite | BOOLEAN | Составное? |
| overall_length / overall_width / overall_height | DECIMAL(30,15) | Габариты |
| last_modified_at | TIMESTAMP | Дата последнего изменения |
| level | INTEGER | Уровень вложенности |
| sort_order | INTEGER | Порядок сортировки |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

#### `items` (Элементы / детали)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| subnode_id | UUID | Подсборка (`subnodes.id`, cascade) |
| decimal_number | VARCHAR(100) | Децимальный номер / ID элемента |
| name | VARCHAR(500) | Название / имя ревизии |
| revision | VARCHAR(50) | Ревизия (по умолчанию `00`) |
| material / finish | VARCHAR(300) | Материал / покрытие |
| quantity_per_instance | INTEGER | Количество на экземпляр |
| quantity_per_node | INTEGER | Количество на узел |
| item_type | VARCHAR(100) | Тип элемента |
| status | VARCHAR(100) | Статус ревизии элемента |
| revision_applicability | VARCHAR(100) | Применяемость ревизии |
| unit_mass / assembly_mass | DECIMAL(30,15) | Масса на единицу / на сборку |
| is_composite | BOOLEAN | Составное? |
| overall_length / overall_width / overall_height | DECIMAL(30,15) | Габариты |
| last_modified_at | TIMESTAMP | Дата последнего изменения в NX |
| link | TEXT | Ссылка на элемент в NX |
| comment | TEXT | Комментарий |
| level | INTEGER | Уровень вложенности |
| sort_order | INTEGER | Порядок сортировки |
| uploaded_at | TIMESTAMP | Дата выгрузки: сохраняется от первой выгрузки для неизменённых позиций, обновляется для изменённых/добавленных |
| change_type | VARCHAR(50) | `added`, `changed`, `revision_changed` (при сравнении с предыдущей выгрузкой) |
| previous_revision | VARCHAR(50) | Предыдущая ревизия для отображения `01 → 02` |
| change_reason | VARCHAR(500) | Причина изменения (например, «Обновлена спецификация: v2.xlsx») |
| change_details | JSON | Детали изменения: `fields`, `fieldLabels`, `fileName`, `previousRevision` |
| changed_at | TIMESTAMP | Дата изменения позиции |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

#### `item_revisions` (История ревизий)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| item_id | UUID | Элемент (`items.id`, cascade) |
| old_revision / new_revision | VARCHAR(50) | Старая и новая ревизия |
| change_type | VARCHAR(50) | `changed`, `added`, `removed` |
| changed_at | TIMESTAMP | Дата изменения |
| notes | TEXT | Примечание |

---

### 2. Закупочный процесс

#### `part_lists` (Part List — закупочные листы)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| project_id | UUID | Проект (`projects.id`, cascade) |
| model_id | UUID | Модель (`models.id`, cascade) |
| wave_id | UUID | Волна (`waves.id`, set null) |
| number | VARCHAR(100) | Номер Part List |
| batch_size | INTEGER | Размер партии (число комплектов) |
| status | VARCHAR(50) | `draft`, `sent`, `quotes`, `ordered`, `paused`, `completed`, `cancelled` |
| deadline | DATE | Срок ответа производителей |
| notes | TEXT | Примечания |
| created_by_id | UUID | Автор (`users.id`, set null) |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

#### `part_list_lines` (Строки Part List)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| part_list_id | UUID | Part List (`part_lists.id`, cascade) |
| source_type | VARCHAR(20) | `node`, `subnode`, `item`, `manual` |
| source_id | UUID | ID исходной сущности |
| source_path | VARCHAR(1000) | Путь в спецификации |
| decimal_number | VARCHAR(200) | ID элемента / децимальный номер |
| name | VARCHAR(500) | Наименование |
| revision | VARCHAR(50) | Ревизия |
| item_type | VARCHAR(100) | Тип элемента |
| material / finish | VARCHAR(300) | Материал / покрытие |
| quantity | INTEGER | Количество на партию |
| spec_quantity_per_instance | DECIMAL(15,4) | Норма на 1 комплект модели на момент включения в Part List |
| safety_factor | DECIMAL(10,4) | Коэффициент запаса |
| total_quantity | INTEGER | Итоговое количество (`quantity × safety_factor`) |
| comment | TEXT | Комментарий |
| sort_order | INTEGER | Порядок сортировки |
| selected_quotation_id | UUID | Выбранное КП (`quotations.id`, set null) |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

#### `quote_requests` (Рассылки исполнителям)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| part_list_id | UUID | Part List (`part_lists.id`, cascade) |
| number | VARCHAR(100) | Номер рассылки (например, `RFQ-2026-002`) |
| deadline | DATE | Срок ответа |
| status | VARCHAR(50) | `sent`, `completed`, `cancelled` |
| notes | TEXT | Примечания |
| sent_at | TIMESTAMP | Дата отправки |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

#### `quote_request_recipients` (Получатели рассылки)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| request_id | UUID | Рассылка (`quote_requests.id`, cascade) |
| supplier_id | UUID | Производитель (`suppliers.id`, cascade) |
| quotation_id | UUID | Связанное КП (`quotations.id`, set null) |
| status | VARCHAR(50) | `sent`, `received` («Ответ получен»), `declined` («Отказ») |
| sent_at | TIMESTAMP | Отправлено |
| responded_at | TIMESTAMP | Получен ответ |
| comment | TEXT | Комментарий |
| created_at | TIMESTAMP | Дата создания |

Уникальность: `[request_id, supplier_id]`.

#### `quotations` (Коммерческие предложения)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| supplier_id | UUID | Производитель (`suppliers.id`, cascade) |
| wave_id | UUID | Волна (опционально) |
| part_list_id | UUID | Part List (опционально, set null) |
| quote_request_id | UUID | Рассылка (опционально, set null) |
| quotation_number | VARCHAR(100) | Номер КП |
| quotation_date | DATE | Дата КП |
| valid_until | DATE | Действует до |
| total_amount | DECIMAL(15,2) | Сумма КП |
| currency | VARCHAR(10) | Валюта (по умолчанию `USD`) |
| currency_rate | DECIMAL(15,4) | Курс валюты к RUB на момент создания/смены валюты |
| delivery_days | INTEGER | Срок изготовления, дней |
| status | VARCHAR(50) | `requested`, `received`, `negotiating`, `accepted`, `rejected` |
| file_path | TEXT | Имя/путь основного файла |
| notes | TEXT | Примечания |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

#### `quotation_items` (Позиции КП)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| quotation_id | UUID | КП (`quotations.id`, cascade) |
| item_id | UUID | Элемент (`items.id`, set null) |
| part_list_line_id | UUID | Строка Part List (`part_list_lines.id`, set null) |
| decimal_number | VARCHAR(100) | ID элемента / децимальный номер |
| revision | VARCHAR(50) | Ревизия |
| name | VARCHAR(500) | Наименование |
| process | VARCHAR(200) | Тип изготовления |
| material / finish | VARCHAR(200) | Материал / покрытие |
| unit_cost | DECIMAL(15,2) | Цена за единицу |
| quantity | INTEGER | Количество |
| extended_total | DECIMAL(15,2) | Сумма по строке |
| remarks | TEXT | Примечания |

#### `purchase_orders` (Заказы на закупку)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| wave_id | UUID | Волна (опционально) |
| quotation_id | UUID | КП (опционально) |
| supplier_id | UUID | Производитель (опционально, set null) |
| part_list_id | UUID | Part List (опционально, set null) |
| order_number | VARCHAR(100) | Уникальный номер заказа |
| order_date | DATE | Дата заказа |
| total_amount | DECIMAL(15,2) | Сумма заказа |
| currency | VARCHAR(10) | Валюта (по умолчанию `RUB`) |
| currency_rate | DECIMAL(15,4) | Курс валюты к RUB на момент формирования заказа |
| quotation_total_dismissed | BOOLEAN | Признак отмены предложенной суммы КП |
| customer | VARCHAR(300) | Заказчик (свободный текст) |
| team | VARCHAR(300) | Команда (свободный текст) |
| total_items | INTEGER | Всего позиций |
| received_items | INTEGER | Получено позиций |
| procurement_status | VARCHAR(50) | `initiative`, `preparation`, `quotation_request`, `approval`, `paused`, `launched`, `in_production`, `in_delivery`, `arrived`, `in_stock`, `cancelled` |
| payment_status | VARCHAR(50) | `not_paid`, `partially_paid`, `paid` |
| plan_delivery_date | DATE | Плановая дата поставки |
| fact_delivery_date | DATE | Фактическая дата поставки |
| tracking_number | VARCHAR(200) | Трек-номер |
| procurement_id | VARCHAR(100) | ID закупки |
| procedure_number | VARCHAR(100) | Номер закупочной процедуры |
| agent_id | UUID | Агент (`agents.id`, set null) |
| delivery_term | VARCHAR(200) | Срок доставки (текстом) |
| notes | TEXT | Примечания |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

#### `purchase_order_items` (Позиции заказа)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| purchase_order_id | UUID | Заказ (`purchase_orders.id`, cascade) |
| item_id | UUID | Элемент (`items.id`, set null) |
| part_list_line_id | UUID | Строка Part List (`part_list_lines.id`, set null) |
| decimal_number | VARCHAR(200) | ID элемента |
| name | VARCHAR(500) | Наименование |
| revision | VARCHAR(50) | Ревизия |
| unit_price | DECIMAL(15,2) | Цена за единицу |
| quantity_ordered | INTEGER | Заказано |
| quantity_received | INTEGER | Получено |
| status | VARCHAR(50) | `ordered`, `partial`, `received`, `missing` |

#### `delivery_batches` (Поставки / партии)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| purchase_order_id | UUID | Заказ (`purchase_orders.id`, cascade) |
| delivery_id | UUID | Поставка заказа (`deliveries.id`, cascade) |
| agent_id | UUID | Агент поставки (`agents.id`, set null) |
| agent_batch_id | UUID | Партия агента (`agent_batches.id`, set null) |
| batch_number | INTEGER | Номер партии |
| batch_date | DATE | Дата поставки |
| status | VARCHAR(50) | `not_shipped`, `in_transit`, `received`, `partial` |
| tracking_number | VARCHAR(200) | Трек-номер |
| manual_weight | DECIMAL(20,6) | Общий вес партии, заданный вручную |
| total_items | INTEGER | Всего позиций |
| received_items | INTEGER | Получено позиций |
| notes | TEXT | Примечания |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

Партии агента (`agent_batches`) дополнительно хранят общий вес `manual_weight` (DECIMAL(20,6)); поставки заказа объединяются таблицей `deliveries` (заказ → поставка → партия).

#### `batch_items` (Позиции поставки)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| batch_id | UUID | Партия (`delivery_batches.id`, cascade) |
| item_id | UUID | Элемент (`items.id`, set null) |
| purchase_order_item_id | UUID | Позиция заказа (`purchase_order_items.id`, set null) |
| decimal_number | VARCHAR(200) | ID элемента |
| name | VARCHAR(500) | Наименование |
| quantity_expected | INTEGER | Ожидается |
| quantity_received | INTEGER | Получено |
| status | VARCHAR(50) | `pending`, `received`, `partial`, `missing`, `defective` |
| received_date | DATE | Дата получения |
| notes | TEXT | Примечания |

#### `purchase_order_status_history` (История статусов заказа)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| purchase_order_id | UUID | Заказ (`purchase_orders.id`, cascade) |
| status | VARCHAR(50) | Статус закупки |
| comment | TEXT | Комментарий к смене статуса |
| changed_by_id | UUID | Пользователь, изменивший статус |
| created_at | TIMESTAMP | Дата изменения |

#### `procurement_files` (Файлы закупочного процесса)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| part_list_id | UUID | Part List (опционально, cascade) |
| quote_request_id | UUID | Рассылка (опционально, cascade) |
| quotation_id | UUID | КП (опционально, cascade) |
| purchase_order_id | UUID | Заказ (опционально, cascade) |
| kind | VARCHAR(50) | Назначение файла (`part_list`, `rfq`, `rfq_generated`, `quotation`, `other`) |
| is_active | BOOLEAN | Активна ли версия (для `rfq_generated`) |
| version | INTEGER | Номер версии |
| file_name | VARCHAR(255) | Имя хранения |
| original_name | VARCHAR(500) | Оригинальное имя |
| mime_type | VARCHAR(200) | MIME-тип |
| size | INTEGER | Размер, байт |
| path | VARCHAR(500) | Относительный путь в upload-каталоге |
| uploaded_by_id | UUID | Загрузивший пользователь |
| created_at | TIMESTAMP | Дата создания |

При изменении состава Part List документ рассылки пересоздаётся: новая версия становится активной, прежние получают `is_active = false` и доступны в архиве для просмотра/сравнения.

---

### 3. Справочники

#### `waves` (Волны закупок)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| model_id | UUID | Версия модели (`models.id`, cascade) |
| wave_number | INTEGER | Номер волны |
| instances_count | INTEGER | Для регулярной волны — количество привязанных экземпляров (`model_instances.wave_id = waves.id`); для дополнительной — информационное число комплектов |
| status | VARCHAR(50) | `planned`, `in_progress`, `completed` (меняется вручную) |
| is_supplementary | BOOLEAN | Дополнительная волна (не увеличивает число экземпляров версии; для новых/изменённых позиций) |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

Уникальность: `[model_id, wave_number]`. Регулярная волна закупает партию экземпляров версии: свободные экземпляры привязываются к волне, недостающие создаются автоматически с порядковыми и серийными номерами.

#### `suppliers` (Производители)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| name | VARCHAR(300) | Название |
| contact_person | VARCHAR(200) | Контактное лицо |
| email | VARCHAR(200) | Email |
| phone | VARCHAR(50) | Телефон |
| address | TEXT | Адрес |
| rating | DECIMAL(3,2) | Рейтинг 0.00–5.00 |
| notes | TEXT | Примечания |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

#### `agents` (Агенты)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| name | VARCHAR(300) | Название / ФИО агента |
| contact_person | VARCHAR(200) | Контактное лицо |
| email | VARCHAR(200) | Email |
| phone | VARCHAR(50) | Телефон |
| address | TEXT | Адрес |
| rating | DECIMAL(3,2) | Рейтинг |
| notes | TEXT | Примечания |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

---

### 4. Пользователи и служебные таблицы

#### `users` (Пользователи)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| email | VARCHAR(200) | Уникальный email |
| password | VARCHAR(255) | bcrypt-хэш (12 раундов) |
| first_name / last_name | VARCHAR(100) | Имя / фамилия |
| role | VARCHAR(50) | `admin`, `production_head`, `project_manager`, `procurement_manager`, `procurement_specialist`, `warehouse_head`, `warehouse_worker`, `viewer` |
| is_active | BOOLEAN | Активен |
| is_approved | BOOLEAN | Подтверждён администратором |
| last_login | TIMESTAMP | Последний вход |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

#### `notifications` (Уведомления)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| user_id | UUID | Получатель (`users.id`, cascade) |
| type | VARCHAR(50) | Тип уведомления |
| priority | VARCHAR(20) | `low`, `medium`, `high`, `critical` |
| title | VARCHAR(300) | Заголовок |
| message | TEXT | Текст |
| entity_type | VARCHAR(50) | Тип связанной сущности |
| entity_id | UUID | ID сущности |
| is_read | BOOLEAN | Прочитано |
| created_at | TIMESTAMP | Дата создания |

Индексы: `user_id`, `is_read`, `created_at DESC`.

#### `app_settings` (Настройки системы)
| Поле | Тип | Описание |
|------|-----|----------|
| key | VARCHAR(100) | Первичный ключ, ключ настройки |
| value | JSON | Значение настройки |
| updated_at | TIMESTAMP | Дата обновления |

Используемые ключи:
- `currency-rates` — курсы валют (`rates`, `cbrRates`, `cbrDate`, `fetchedAt`, `lastAttemptAt`, `lastError`, `manualOverrides`);
- `projects.table.projects` — состав/порядок/названия столбцов таблицы проектов;
- `projects.table.spec` — состав/порядок/названия столбцов спецификации;
- `purchase-orders.table.columns.<role>.<userId>` — видимость столбцов таблицы заказов для роли и конкретного пользователя.

#### `model_item_exclusions` (Исключения позиций модели из закупки)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| model_id | UUID | Модель (`models.id`, cascade) |
| decimal_number | VARCHAR(200) | Децимальный номер / ID элемента |
| revision | VARCHAR(50) | Ревизия (по умолчанию `00`) |
| reason | TEXT | Причина исключения |
| created_by_id | UUID | Пользователь, создавший пометку |
| created_at / updated_at | TIMESTAMP | Даты создания и обновления |

Уникальность: `[model_id, decimal_number, revision]`. Пометка действует на все одинаковые элементы во всех узлах модели.

#### `model_spec_snapshots` (Снимки спецификации модели)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| model_id | UUID | Модель (`models.id`, cascade) |
| source | VARCHAR(50) | Событие: `rfq_sent`, `order_created` |
| source_ref | VARCHAR(255) | ID рассылки/заказа/Part List |
| items | JSON | Массив позиций: `decimalNumber`, `revision`, `name`, `itemType`, `material`, `finish`, `quantityPerModel` |
| captured_at | TIMESTAMP | Дата снимка |

Снимок создаётся при отправке рассылки (RFQ) и формировании заказов; используется для подсветки расхождений при изменении состава/ревизий.

#### `model_spec_imports` (История выгрузок спецификации версии)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| model_id | UUID | Версия модели (`models.id`, cascade) |
| imported_by_id | UUID | Автор выгрузки (`users.id`, set null) |
| file_name | VARCHAR(500) | Имя загруженного файла |
| source_sheet | VARCHAR(200) | Лист/источник |
| imported_at | TIMESTAMP | Дата и время выгрузки |
| stats | JSON | Статистика импорта: `baseline`, `added`, `changed`, `removed`, `unchanged`, `preservedManualItems` |
| changes | JSON | Изменения относительно предыдущей выгрузки: `added`, `changed` (включая `revision_changed` с `previousRevision` и `fieldChanges` старых/новых значений), `removed` с прежними полями, причиной и датой; неустранённые удаления переносятся в следующие выгрузки (`carriedOver`) |
| snapshot | JSON | Снимок строк выгрузки `{ rows: [...] }` для сравнения, экспорта и отката; `restoredFromImportId` для восстановленной версии |

Каждая выгрузка создаёт запись; покрытие использует последнюю запись для отображения даты/причины обновления и удалённых позиций. Старые выгрузки без `snapshot` доступны в истории, но не поддерживают сравнение и откат.

#### `spec_change_reviews` (Решения по изменениям спецификации)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| model_id | UUID | Версия модели (`models.id`, cascade) |
| change_key | VARCHAR(300) | Ключ позиции `decimal||revision` |
| change_version | VARCHAR(100) | Версия изменения (ISO-дата изменения или `initial`) |
| decision | VARCHAR(20) | `accepted` / `rejected` |
| comment | TEXT | Комментарий пользователя |
| reviewed_by_id | UUID | Пользователь (`users.id`, set null) |
| reviewed_at | TIMESTAMP | Дата решения |

Уникальность: `[model_id, change_key, change_version]`.

#### `document_versions` (Версии документов закупок)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| entity_type | VARCHAR(30) | `part_list` / `quotation` / `purchase_order` |
| entity_id | UUID | ID документа |
| version | INTEGER | Номер версии (с 1) |
| snapshot | JSON | Снимок документа и состава на момент версии |
| reason | VARCHAR(500) | Причина фиксации версии |
| created_by_id | UUID | Автор (`users.id`, set null) |
| created_at | TIMESTAMP | Дата версии |

Уникальность: `[entity_type, entity_id, version]`.

#### `change_log` (Журнал ручных изменений)
| Поле | Тип | Описание |
|------|-----|----------|
| id | UUID | Первичный ключ |
| user_id | UUID | Пользователь |
| model_id | TEXT | Версия модели (для журнала изменений спецификации) |
| entity_type | VARCHAR(50) | Тип сущности |
| entity_id | UUID | ID сущности |
| action | VARCHAR(50) | `create`, `update`, `delete` |
| field_name | VARCHAR(100) | Поле |
| old_value / new_value | TEXT | Старое / новое значение |
| created_at | TIMESTAMP | Дата изменения |

Индексы: `[entity_type, entity_id]`, `user_id`, `[model_id, created_at]`, `created_at DESC`.

---

## 🔗 Основные связи

```
projects (1) → (N) models → (N) nodes → (N) subnodes → (N) items → (N) item_revisions
subnodes (1) → (N) subnodes (parent_id, иерархия подсборок)

models (1) → (N) model_item_exclusions | model_spec_snapshots | model_spec_imports | spec_change_reviews
projects (1) → (N) part_lists → (N) part_list_lines
part_lists (1) → (N) quote_requests → (N) quote_request_recipients → (0..1) quotations
part_lists (1) → (N) quotations → (N) quotation_items
part_lists (1) → (N) purchase_orders → (N) purchase_order_items
purchase_orders (1) → (N) delivery_batches → (N) batch_items
purchase_orders (1) → (N) purchase_order_status_history | files
quotations (1) → (N) purchase_orders | files | quotation_items
part_list_lines (1) → (N) quotation_items | purchase_order_items
part_list_lines (0..1) → quotations (selected_quotation_id)

waves (N) → (1) models; part_lists / quotations / purchase_orders (N) → (0..1) waves
suppliers (1) → (N) quotations | quote_request_recipients | purchase_orders
agents (1) → (N) purchase_orders
users (1) → (N) projects (responsible) | part_lists (author) | notifications | model_spec_imports (author) | spec_change_reviews (reviewer) | document_versions (author)
document_versions → part_lists | quotations | purchase_orders (полиморфная связь через entity_type/entity_id)
procurement_files → part_lists | quote_requests | quotations | purchase_orders (по одному из полей)
```

---

## 🎯 Ключевые особенности

1. **Иерархия спецификации**: `Subnode.parent_id` позволяет хранить подсборки любой глубины; элементы привязываются к ближайшей подсборке. При импорте NX поле `level` задаёт вложенность.
2. **Part List**: строки хранят источник (`node`/`subnode`/`item`/`manual`), количество, коэффициент запаса и итоговое количество; по строкам выбирается КП производителя.
3. **Рассылки и КП**: рассылка фиксирует получателей и их ответы; при добавлении/загрузке КП связанное КП автоматически подставляется получателю и статус получателя становится `received`.
4. **Версионность документов рассылки**: `procurement_files` с `kind = 'rfq_generated'` хранит все версии XLSX-документа; активная версия одна, остальные доступны в архиве и для сравнения.
5. **Курсы валют**: хранятся в `app_settings`; курс КП фиксируется в `quotations.currency_rate`; при формировании заказа курс фиксируется в `purchase_orders.currency_rate`, сумма в иностранной валюте сопровождается конвертацией в RUB в таблице и форме заказа.
6. **Гибкие таблицы**: настройки отображения столбцов вынесены в `app_settings`, что позволяет менять интерфейс без миграций БД.
7. **Покрытие спецификации**: `model_item_exclusions` хранит постоянные исключения, `model_spec_snapshots` — снимки для контроля изменений после отправки/заказа; `waves.is_supplementary` отделяет дополнительные закупки от регулярных волн; требуемое количество считается по фактически заведённым `model_instances` версии.
8. **Версионность и экземпляры**: каждая версия (`models`) имеет собственную спецификацию; экземпляры (`model_instances`) нумеруются автоматически (`001`…`999`, далее 4 цифры), имеют необязательное название (`name`), серийный номер `AR4.1-001` генерируется по формуле и может быть изменён вручную (`serial_is_manual`). Волна закупает партию экземпляров версии.
9. **Вес и реквизиты заказа**: вес строк Part List рассчитывается по массе единицы из спецификации (`items.unit_mass`); вес партий поставок и партий агента рассчитывается по составу, `delivery_batches.manual_weight` и `agent_batches.manual_weight` позволяют задать вес вручную; `projects.customer/team` и `purchase_orders.customer/team` — свободный текст (в будущих версиях — выбор из справочников).

---

**Версия документа:** 3.6  
**Дата обновления:** 24.12.2026  
**Источник истины:** `backend/prisma/schema.prisma`
