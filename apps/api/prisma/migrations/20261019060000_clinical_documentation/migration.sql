-- CreateTable
CREATE TABLE `clinical_documents` (
    `id` CHAR(36) NOT NULL,
    `encounter_id` CHAR(36) NOT NULL,
    `status` ENUM('DRAFT', 'SIGNED', 'AMENDED', 'ENTERED_IN_ERROR') NOT NULL DEFAULT 'DRAFT',
    `version` INTEGER NOT NULL DEFAULT 1,
    `subjective` TEXT NOT NULL,
    `objective` TEXT NOT NULL,
    `assessment` TEXT NOT NULL,
    `plan` TEXT NOT NULL,
    `diagnoses` JSON NOT NULL,
    `signed_by_user_id` CHAR(36) NULL,
    `signed_by_name` VARCHAR(201) NULL,
    `signed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `clinical_documents_encounter_id_key`(`encounter_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `clinical_revisions` (
    `id` CHAR(36) NOT NULL,
    `document_id` CHAR(36) NOT NULL,
    `version` INTEGER NOT NULL,
    `action` VARCHAR(30) NOT NULL,
    `actor_user_id` CHAR(36) NOT NULL,
    `actor_name` VARCHAR(201) NOT NULL,
    `reason` VARCHAR(500) NULL,
    `snapshot` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `clinical_revisions_document_id_version_key`(`document_id`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `clinical_documents` ADD CONSTRAINT `clinical_documents_encounter_id_fkey` FOREIGN KEY (`encounter_id`) REFERENCES `encounters`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clinical_revisions` ADD CONSTRAINT `clinical_revisions_document_id_fkey` FOREIGN KEY (`document_id`) REFERENCES `clinical_documents`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
