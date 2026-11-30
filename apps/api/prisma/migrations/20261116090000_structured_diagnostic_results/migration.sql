CREATE TABLE `care_structured_results` (
 `id` CHAR(36) NOT NULL,
 `order_id` CHAR(36) NOT NULL,
 `version` INTEGER NOT NULL DEFAULT 1,
 `status` VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
 `measurements` JSON NOT NULL,
 `interpretation` TEXT NOT NULL,
 `review_note` TEXT NOT NULL,
 `entered_by_id` CHAR(36) NOT NULL,
 `finalized_by_id` CHAR(36) NULL,
 `reviewed_by_id` CHAR(36) NULL,
 `finalized_at` DATETIME(3) NULL,
 `reviewed_at` DATETIME(3) NULL,
 `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 `updated_at` DATETIME(3) NOT NULL,
 UNIQUE INDEX `care_structured_results_order_id_key` (`order_id`),
 PRIMARY KEY (`id`),
 CONSTRAINT `care_structured_results_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `care_orders` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `care_result_events` (
 `id` CHAR(36) NOT NULL,
 `result_id` CHAR(36) NOT NULL,
 `version` INTEGER NOT NULL,
 `action` VARCHAR(30) NOT NULL,
 `actor_user_id` CHAR(36) NOT NULL,
 `actor_name` VARCHAR(201) NOT NULL,
 `snapshot` JSON NOT NULL,
 `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 UNIQUE INDEX `care_result_events_result_id_version_key` (`result_id`,`version`),
 PRIMARY KEY (`id`),
 CONSTRAINT `care_result_events_result_id_fkey` FOREIGN KEY (`result_id`) REFERENCES `care_structured_results` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
