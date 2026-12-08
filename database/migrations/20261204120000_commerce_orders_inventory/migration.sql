-- AlterTable
-- Existing pending buyers no longer require approval; rejected accounts stay rejected.
UPDATE `User` SET `status` = 'APPROVED', `version` = `version` + 1 WHERE `role` = 'buyer' AND `status` = 'PENDING';

-- AlterTable
ALTER TABLE `ArtProduct` ADD COLUMN `reserved_stock` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `CraftProduct` ADD COLUMN `reserved_stock` INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `UserAddress` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `full_name` VARCHAR(191) NOT NULL,
    `mobile` VARCHAR(191) NOT NULL,
    `address_line1` VARCHAR(191) NOT NULL,
    `address_line2` VARCHAR(191) NULL,
    `address_type` ENUM('HOME', 'OFFICE', 'OTHER') NOT NULL DEFAULT 'HOME',
    `landmark` VARCHAR(191) NULL,
    `city` VARCHAR(191) NOT NULL,
    `state` VARCHAR(191) NOT NULL,
    `pincode` VARCHAR(191) NOT NULL,
    `country` VARCHAR(191) NOT NULL DEFAULT 'India',
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `UserAddress_user_id_is_default_idx`(`user_id`, `is_default`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Order` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `payment_status` ENUM('SUCCESS', 'FAILED', 'PENDING') NOT NULL DEFAULT 'PENDING',
    `request_key` VARCHAR(100) NULL,
    `request_hash` VARCHAR(64) NULL,
    `inventory_state` VARCHAR(20) NOT NULL DEFAULT 'NONE',
    `expires_at` DATETIME(3) NULL,
    `address_snapshot` JSON NULL,
    `pricing_snapshot` JSON NULL,
    `commission_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `commission_gst` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `vendor_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `order_id` VARCHAR(191) NOT NULL,
    `order_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `order_status` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'PARTIALLY_SHIPPED', 'SHIPPED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'CANCELLED', 'RETURNED', 'EXPIRED', 'PAYMENT_REVIEW') NOT NULL DEFAULT 'PENDING_PAYMENT',
    `payment_id` VARCHAR(191) NULL,
    `payment_date` DATETIME(3) NULL,
    `paymnet_method` VARCHAR(191) NULL,
    `subtotal` DECIMAL(12, 2) NOT NULL,
    `discount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `sgst` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `cgst` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `shipping_charge` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `total_amount` DECIMAL(12, 2) NOT NULL,
    `shipping_address_id` INTEGER NULL,
    `billing_address_id` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Order_request_key_key`(`request_key`),
    UNIQUE INDEX `Order_order_id_key`(`order_id`),
    UNIQUE INDEX `Order_payment_id_key`(`payment_id`),
    INDEX `Order_user_id_order_status_idx`(`user_id`, `order_status`),
    INDEX `Order_payment_status_order_date_idx`(`payment_status`, `order_date`),
    INDEX `Order_inventory_state_expires_at_idx`(`inventory_state`, `expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderItem` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `order_id` INTEGER NOT NULL,
    `vendor_id` INTEGER NOT NULL,
    `product_type` VARCHAR(10) NOT NULL,
    `product_id` INTEGER NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `sku` VARCHAR(191) NOT NULL,
    `image` VARCHAR(191) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `entered_price` DECIMAL(12, 2) NOT NULL,
    `selling_price` DECIMAL(12, 2) NOT NULL,
    `commission` DECIMAL(12, 2) NOT NULL,
    `commission_gst` DECIMAL(12, 2) NOT NULL,
    `vendor_payable` DECIMAL(12, 2) NOT NULL,
    `pricing` JSON NOT NULL,
    `status` VARCHAR(30) NOT NULL DEFAULT 'PENDING_PAYMENT',
    `tracking` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `OrderItem_vendor_id_createdAt_idx`(`vendor_id`, `createdAt`),
    INDEX `OrderItem_order_id_vendor_id_idx`(`order_id`, `vendor_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PaymentAttempt` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `order_id` INTEGER NOT NULL,
    `reference` VARCHAR(100) NOT NULL,
    `gateway` VARCHAR(20) NOT NULL,
    `environment` VARCHAR(12) NOT NULL,
    `status` VARCHAR(25) NOT NULL DEFAULT 'CREATING',
    `amount` DECIMAL(12, 2) NOT NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'INR',
    `provider_order_id` VARCHAR(150) NULL,
    `provider_payment_id` VARCHAR(150) NULL,
    `payment_method` VARCHAR(80) NULL,
    `bank_reference` VARCHAR(150) NULL,
    `credentials_snapshot` LONGTEXT NULL,
    `checkout` JSON NULL,
    `last_response` JSON NULL,
    `last_error` VARCHAR(1000) NULL,
    `verified_at` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PaymentAttempt_reference_key`(`reference`),
    INDEX `PaymentAttempt_order_id_status_idx`(`order_id`, `status`),
    INDEX `PaymentAttempt_status_updatedAt_idx`(`status`, `updatedAt`),
    UNIQUE INDEX `PaymentAttempt_gateway_environment_provider_payment_id_key`(`gateway`, `environment`, `provider_payment_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CommerceEntry` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `event_key` VARCHAR(150) NULL,
    `kind` VARCHAR(40) NOT NULL,
    `account_id` INTEGER NULL,
    `actor_id` INTEGER NULL,
    `order_id` INTEGER NULL,
    `payment_id` INTEGER NULL,
    `product_type` VARCHAR(10) NULL,
    `product_id` INTEGER NULL,
    `quantity` INTEGER NOT NULL DEFAULT 0,
    `amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `reference` VARCHAR(150) NULL,
    `details` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `CommerceEntry_event_key_key`(`event_key`),
    INDEX `CommerceEntry_account_id_kind_createdAt_idx`(`account_id`, `kind`, `createdAt`),
    INDEX `CommerceEntry_order_id_createdAt_idx`(`order_id`, `createdAt`),
    INDEX `CommerceEntry_product_type_product_id_createdAt_idx`(`product_type`, `product_id`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CommerceSettings` (
    `id` INTEGER NOT NULL,
    `pricing` JSON NOT NULL,
    `delivery` JSON NOT NULL,
    `gateways` JSON NOT NULL,
    `updated_by` INTEGER NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SupportTicket` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `order_id` INTEGER NOT NULL,
    `subject` VARCHAR(191) NOT NULL,
    `message` TEXT NOT NULL,
    `screenshot` VARCHAR(1000) NULL,
    `ticket_status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `SupportTicket_order_id_ticket_status_idx`(`order_id`, `ticket_status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `UserAddress` ADD CONSTRAINT `UserAddress_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_shipping_address_id_fkey` FOREIGN KEY (`shipping_address_id`) REFERENCES `UserAddress`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_billing_address_id_fkey` FOREIGN KEY (`billing_address_id`) REFERENCES `UserAddress`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderItem` ADD CONSTRAINT `OrderItem_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PaymentAttempt` ADD CONSTRAINT `PaymentAttempt_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SupportTicket` ADD CONSTRAINT `SupportTicket_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

