-- CreateTable
CREATE TABLE `appointment_number_sequences` (
    `organization_id` CHAR(36) NOT NULL,
    `next_value` INTEGER NOT NULL DEFAULT 1,

    PRIMARY KEY (`organization_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `appointments` (
    `id` CHAR(36) NOT NULL,
    `organization_id` CHAR(36) NOT NULL,
    `facility_id` CHAR(36) NOT NULL,
    `patient_id` CHAR(36) NOT NULL,
    `practitioner_id` CHAR(36) NOT NULL,
    `room_id` CHAR(36) NULL,
    `number` VARCHAR(40) NOT NULL,
    `request_id` CHAR(36) NOT NULL,
    `request_hash` CHAR(64) NOT NULL,
    `starts_at` DATETIME(3) NOT NULL,
    `ends_at` DATETIME(3) NOT NULL,
    `type` ENUM('CONSULTATION', 'FOLLOW_UP', 'PROCEDURE', 'OTHER') NOT NULL DEFAULT 'CONSULTATION',
    `status` ENUM('SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW') NOT NULL DEFAULT 'SCHEDULED',
    `reason` VARCHAR(500) NULL,
    `checked_in_at` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `appointments_organization_id_facility_id_starts_at_idx`(`organization_id`, `facility_id`, `starts_at`),
    INDEX `appointments_organization_id_practitioner_id_starts_at_idx`(`organization_id`, `practitioner_id`, `starts_at`),
    INDEX `appointments_organization_id_patient_id_starts_at_idx`(`organization_id`, `patient_id`, `starts_at`),
    INDEX `appointments_organization_id_room_id_starts_at_idx`(`organization_id`, `room_id`, `starts_at`),
    INDEX `appointments_organization_id_status_checked_in_at_idx`(`organization_id`, `status`, `checked_in_at`),
    UNIQUE INDEX `appointments_organization_id_number_key`(`organization_id`, `number`),
    UNIQUE INDEX `appointments_organization_id_request_id_key`(`organization_id`, `request_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `appointment_events` (
    `id` CHAR(36) NOT NULL,
    `appointment_id` CHAR(36) NOT NULL,
    `actor_user_id` CHAR(36) NOT NULL,
    `actor_name` VARCHAR(201) NOT NULL,
    `action` VARCHAR(40) NOT NULL,
    `snapshot` JSON NOT NULL,
    `note` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `appointment_events_appointment_id_created_at_idx`(`appointment_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `appointment_number_sequences` ADD CONSTRAINT `appointment_number_sequences_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `appointments` ADD CONSTRAINT `appointments_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `appointments` ADD CONSTRAINT `appointments_facility_id_fkey` FOREIGN KEY (`facility_id`) REFERENCES `facilities`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `appointments` ADD CONSTRAINT `appointments_patient_id_fkey` FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `appointments` ADD CONSTRAINT `appointments_practitioner_id_fkey` FOREIGN KEY (`practitioner_id`) REFERENCES `practitioners`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `appointments` ADD CONSTRAINT `appointments_room_id_fkey` FOREIGN KEY (`room_id`) REFERENCES `rooms`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `appointment_events` ADD CONSTRAINT `appointment_events_appointment_id_fkey` FOREIGN KEY (`appointment_id`) REFERENCES `appointments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
