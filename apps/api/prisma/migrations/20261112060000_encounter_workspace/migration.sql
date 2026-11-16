-- CreateTable
CREATE TABLE `care_orders` (
    `id` CHAR(36) NOT NULL,
    `encounter_id` CHAR(36) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    `version` INTEGER NOT NULL DEFAULT 1,
    `request_id` CHAR(36) NOT NULL,
    `content` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `care_orders_request_id_key`(`request_id`),
    INDEX `care_orders_encounter_id_created_at_idx`(`encounter_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `care_order_events` (
    `id` CHAR(36) NOT NULL,
    `order_id` CHAR(36) NOT NULL,
    `version` INTEGER NOT NULL,
    `action` VARCHAR(40) NOT NULL,
    `actor_user_id` CHAR(36) NOT NULL,
    `actor_name` VARCHAR(201) NOT NULL,
    `snapshot` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `care_order_events_order_id_version_key`(`order_id`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `care_reports` (
    `id` CHAR(36) NOT NULL,
    `order_id` CHAR(36) NOT NULL,
    `request_id` CHAR(36) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `mime` VARCHAR(40) NOT NULL,
    `bytes` MEDIUMBLOB NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `size` INTEGER NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE',
    `uploaded_by` VARCHAR(201) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `care_reports_request_id_key`(`request_id`),
    INDEX `care_reports_order_id_created_at_idx`(`order_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `care_allergy_profiles` (
    `id` CHAR(36) NOT NULL,
    `patient_id` CHAR(36) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN',
    `entries` JSON NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `care_allergy_profiles_patient_id_key`(`patient_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `care_allergy_events` (
    `id` CHAR(36) NOT NULL,
    `profile_id` CHAR(36) NOT NULL,
    `version` INTEGER NOT NULL,
    `actor_user_id` CHAR(36) NOT NULL,
    `actor_name` VARCHAR(201) NOT NULL,
    `snapshot` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `care_allergy_events_profile_id_version_key`(`profile_id`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `care_orders` ADD CONSTRAINT `care_orders_encounter_id_fkey` FOREIGN KEY (`encounter_id`) REFERENCES `encounters`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `care_order_events` ADD CONSTRAINT `care_order_events_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `care_orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `care_reports` ADD CONSTRAINT `care_reports_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `care_orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `care_allergy_profiles` ADD CONSTRAINT `care_allergy_profiles_patient_id_fkey` FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `care_allergy_events` ADD CONSTRAINT `care_allergy_events_profile_id_fkey` FOREIGN KEY (`profile_id`) REFERENCES `care_allergy_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
