-- CreateTable
CREATE TABLE `encounter_number_sequences` (
    `organization_id` CHAR(36) NOT NULL,
    `next_value` INTEGER NOT NULL DEFAULT 1,

    PRIMARY KEY (`organization_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `encounters` (
    `id` CHAR(36) NOT NULL,
    `organization_id` CHAR(36) NOT NULL,
    `patient_id` CHAR(36) NOT NULL,
    `facility_id` CHAR(36) NOT NULL,
    `practitioner_id` CHAR(36) NOT NULL,
    `department_id` CHAR(36) NULL,
    `appointment_id` CHAR(36) NULL,
    `number` VARCHAR(40) NOT NULL,
    `request_id` CHAR(36) NOT NULL,
    `request_hash` CHAR(64) NOT NULL,
    `type` ENUM('OUTPATIENT', 'FOLLOW_UP', 'PROCEDURE') NOT NULL DEFAULT 'OUTPATIENT',
    `status` ENUM('OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'OPEN',
    `reason` VARCHAR(500) NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `started_at` DATETIME(3) NULL,
    `ended_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `encounters_appointment_id_key`(`appointment_id`),
    INDEX `encounters_organization_id_facility_id_created_at_idx`(`organization_id`, `facility_id`, `created_at`),
    INDEX `encounters_organization_id_patient_id_created_at_idx`(`organization_id`, `patient_id`, `created_at`),
    INDEX `encounters_organization_id_status_created_at_idx`(`organization_id`, `status`, `created_at`),
    UNIQUE INDEX `encounters_organization_id_number_key`(`organization_id`, `number`),
    UNIQUE INDEX `encounters_organization_id_request_id_key`(`organization_id`, `request_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `encounter_participants` (
    `id` CHAR(36) NOT NULL,
    `encounter_id` CHAR(36) NOT NULL,
    `practitioner_id` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `encounter_participants_encounter_id_practitioner_id_key`(`encounter_id`, `practitioner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `encounter_events` (
    `id` CHAR(36) NOT NULL,
    `encounter_id` CHAR(36) NOT NULL,
    `version` INTEGER NOT NULL,
    `actor_user_id` CHAR(36) NOT NULL,
    `actor_name` VARCHAR(201) NOT NULL,
    `action` VARCHAR(40) NOT NULL,
    `snapshot` JSON NOT NULL,
    `note` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `encounter_events_encounter_id_version_key`(`encounter_id`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `encounter_number_sequences` ADD CONSTRAINT `encounter_number_sequences_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `encounters` ADD CONSTRAINT `encounters_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `encounters` ADD CONSTRAINT `encounters_patient_id_fkey` FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `encounters` ADD CONSTRAINT `encounters_facility_id_fkey` FOREIGN KEY (`facility_id`) REFERENCES `facilities`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `encounters` ADD CONSTRAINT `encounters_practitioner_id_fkey` FOREIGN KEY (`practitioner_id`) REFERENCES `practitioners`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `encounters` ADD CONSTRAINT `encounters_department_id_fkey` FOREIGN KEY (`department_id`) REFERENCES `departments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `encounters` ADD CONSTRAINT `encounters_appointment_id_fkey` FOREIGN KEY (`appointment_id`) REFERENCES `appointments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `encounter_participants` ADD CONSTRAINT `encounter_participants_encounter_id_fkey` FOREIGN KEY (`encounter_id`) REFERENCES `encounters`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `encounter_participants` ADD CONSTRAINT `encounter_participants_practitioner_id_fkey` FOREIGN KEY (`practitioner_id`) REFERENCES `practitioners`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `encounter_events` ADD CONSTRAINT `encounter_events_encounter_id_fkey` FOREIGN KEY (`encounter_id`) REFERENCES `encounters`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
