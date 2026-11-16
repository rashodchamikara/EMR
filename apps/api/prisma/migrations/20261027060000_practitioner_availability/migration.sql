-- CreateTable
CREATE TABLE `availability_calendars` (
    `id` CHAR(36) NOT NULL,
    `organization_id` CHAR(36) NOT NULL,
    `practitioner_id` CHAR(36) NOT NULL,
    `facility_id` CHAR(36) NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `availability_calendars_organization_id_practitioner_id_facil_key`(`organization_id`, `practitioner_id`, `facility_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `availability_entries` (
    `id` CHAR(36) NOT NULL,
    `calendar_id` CHAR(36) NOT NULL,
    `kind` ENUM('AVAILABLE', 'UNAVAILABLE') NOT NULL,
    `starts_at` DATETIME(3) NOT NULL,
    `ends_at` DATETIME(3) NOT NULL,
    `note` VARCHAR(200) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `availability_entries_calendar_id_deleted_at_starts_at_ends_a_idx`(`calendar_id`, `deleted_at`, `starts_at`, `ends_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `availability_events` (
    `id` CHAR(36) NOT NULL,
    `calendar_id` CHAR(36) NOT NULL,
    `version` INTEGER NOT NULL,
    `actor_user_id` CHAR(36) NOT NULL,
    `actor_name` VARCHAR(201) NOT NULL,
    `action` VARCHAR(20) NOT NULL,
    `snapshot` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `availability_events_calendar_id_version_key`(`calendar_id`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `availability_calendars` ADD CONSTRAINT `availability_calendars_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `availability_calendars` ADD CONSTRAINT `availability_calendars_practitioner_id_fkey` FOREIGN KEY (`practitioner_id`) REFERENCES `practitioners`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `availability_calendars` ADD CONSTRAINT `availability_calendars_facility_id_fkey` FOREIGN KEY (`facility_id`) REFERENCES `facilities`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `availability_entries` ADD CONSTRAINT `availability_entries_calendar_id_fkey` FOREIGN KEY (`calendar_id`) REFERENCES `availability_calendars`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `availability_events` ADD CONSTRAINT `availability_events_calendar_id_fkey` FOREIGN KEY (`calendar_id`) REFERENCES `availability_calendars`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
