CREATE TABLE `pharmacy_products` (
 `id` CHAR(36) NOT NULL, `organizationId` CHAR(36) NOT NULL, `sku` VARCHAR(80) NOT NULL,
 `name` VARCHAR(200) NOT NULL, `genericName` VARCHAR(200) NOT NULL, `brandName` VARCHAR(200) NOT NULL, `manufacturer` VARCHAR(150) NOT NULL DEFAULT '', `barcode` VARCHAR(100) NOT NULL DEFAULT '',
 `strength` VARCHAR(100) NOT NULL, `form` VARCHAR(100) NOT NULL, `unit` VARCHAR(60) NOT NULL,
 `type` VARCHAR(30) NOT NULL, `active` BOOLEAN NOT NULL DEFAULT true,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), `createdBy` CHAR(36) NOT NULL,
 PRIMARY KEY (`id`), UNIQUE INDEX `pharmacy_products_organizationId_sku_key` (`organizationId`,`sku`),
 INDEX `pharmacy_products_organizationId_name_idx` (`organizationId`,`name`),
 CONSTRAINT `pharmacy_products_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `pharmacy_inventory` (
 `id` CHAR(36) NOT NULL, `facilityId` CHAR(36) NOT NULL, `productId` CHAR(36) NOT NULL, `reorderMilli` INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY (`id`), UNIQUE INDEX `pharmacy_inventory_facilityId_productId_key` (`facilityId`,`productId`),
 CONSTRAINT `pharmacy_inventory_facilityId_fkey` FOREIGN KEY (`facilityId`) REFERENCES `facilities` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT `pharmacy_inventory_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `pharmacy_products` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `pharmacy_batches` (
 `id` CHAR(36) NOT NULL, `inventoryId` CHAR(36) NOT NULL, `lot` VARCHAR(100) NOT NULL, `expiry` DATE NULL,
 `remainingMilli` INTEGER NOT NULL, `status` VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE', `supplier` VARCHAR(200) NOT NULL,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (`id`),
 INDEX `pharmacy_batches_inventoryId_status_expiry_idx` (`inventoryId`,`status`,`expiry`),
 CONSTRAINT `pharmacy_batches_inventoryId_fkey` FOREIGN KEY (`inventoryId`) REFERENCES `pharmacy_inventory` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `pharmacy_movements` (
 `id` CHAR(36) NOT NULL, `batchId` CHAR(36) NOT NULL, `orderId` CHAR(36) NULL, `type` VARCHAR(30) NOT NULL,
 `deltaMilli` INTEGER NOT NULL, `beforeMilli` INTEGER NOT NULL, `afterMilli` INTEGER NOT NULL, `reason` VARCHAR(500) NOT NULL,
 `actorId` CHAR(36) NOT NULL, `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (`id`),
 INDEX `pharmacy_movements_batchId_createdAt_idx` (`batchId`,`createdAt`), INDEX `pharmacy_movements_orderId_idx` (`orderId`),
 CONSTRAINT `pharmacy_movements_batchId_fkey` FOREIGN KEY (`batchId`) REFERENCES `pharmacy_batches` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT `pharmacy_movements_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `care_orders` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `pharmacy_fulfillments` (
 `orderId` CHAR(36) NOT NULL, `productId` CHAR(36) NULL, `issuedMilli` INTEGER NOT NULL DEFAULT 0, `status` VARCHAR(40) NOT NULL DEFAULT 'PENDING',
 `reason` VARCHAR(500) NOT NULL DEFAULT '', `updatedAt` DATETIME(3) NOT NULL, `actorId` CHAR(36) NOT NULL, PRIMARY KEY (`orderId`),
 CONSTRAINT `pharmacy_fulfillments_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `pharmacy_products` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT `pharmacy_fulfillments_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `care_orders` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `pharmacy_operations` (
 `id` CHAR(36) NOT NULL, `organizationId` CHAR(36) NOT NULL, `facilityId` CHAR(36) NOT NULL, `actorId` CHAR(36) NOT NULL,
 `action` VARCHAR(30) NOT NULL, `fingerprint` CHAR(64) NOT NULL, `result` JSON NOT NULL, `input` JSON NOT NULL,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (`id`),
 INDEX `pharmacy_operations_organizationId_facilityId_createdAt_idx` (`organizationId`,`facilityId`,`createdAt`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
