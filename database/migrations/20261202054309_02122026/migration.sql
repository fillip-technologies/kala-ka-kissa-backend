-- CreateTable
CREATE TABLE `ArtistProfile` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `vender_id` INTEGER NULL,
    `artist_name` VARCHAR(191) NOT NULL,
    `state_name` VARCHAR(191) NOT NULL,
    `district_name` VARCHAR(191) NOT NULL,
    `artist_quotes` VARCHAR(191) NOT NULL,
    `artist_sub_quotes` VARCHAR(191) NOT NULL,
    `work_experience` VARCHAR(191) NOT NULL,
    `work_country` VARCHAR(191) NOT NULL,
    `work_type` VARCHAR(191) NOT NULL,
    `status` BOOLEAN NOT NULL DEFAULT true,
    `details_status` BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ArtCategory` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `vender_id` INTEGER NULL,
    `category_name` VARCHAR(191) NOT NULL,
    `status` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ArtCategory_id_idx`(`id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ArtProduct` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `vender_id` INTEGER NULL,
    `product_name` VARCHAR(191) NOT NULL,
    `art_category_id` INTEGER NOT NULL,
    `artist_id` INTEGER NULL,
    `style` VARCHAR(191) NOT NULL,
    `size` VARCHAR(191) NOT NULL,
    `year` VARCHAR(191) NOT NULL,
    `framming` VARCHAR(191) NOT NULL,
    `authenticity` VARCHAR(191) NOT NULL,
    `about` VARCHAR(191) NOT NULL,
    `image_one` VARCHAR(191) NOT NULL,
    `image_two` VARCHAR(191) NOT NULL,
    `image_three` VARCHAR(191) NOT NULL,
    `stock` INTEGER NOT NULL,
    `sku` VARCHAR(191) NOT NULL,
    `price` DECIMAL(8, 2) NOT NULL,
    `status` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `additional_information` JSON NOT NULL,

    INDEX `ArtProduct_id_idx`(`id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CraftCategory` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `vender_id` INTEGER NULL,
    `category_name` VARCHAR(191) NOT NULL,
    `status` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CraftProduct` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `vender_id` INTEGER NULL,
    `product_name` VARCHAR(191) NOT NULL,
    `category_id` INTEGER NOT NULL,
    `artist_id` INTEGER NULL,
    `Material` VARCHAR(191) NOT NULL,
    `Size` VARCHAR(191) NOT NULL,
    `made_in` VARCHAR(191) NOT NULL,
    `made_by` VARCHAR(191) NOT NULL,
    `about` VARCHAR(191) NOT NULL,
    `image_one` VARCHAR(191) NOT NULL,
    `image_two` VARCHAR(191) NOT NULL,
    `image_three` VARCHAR(191) NOT NULL,
    `stock` INTEGER NOT NULL,
    `sku` VARCHAR(191) NOT NULL,
    `price` DECIMAL(8, 2) NOT NULL,
    `status` BOOLEAN NOT NULL DEFAULT true,
    `additional_information` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CraftProduct_category_id_idx`(`category_id`),
    INDEX `CraftProduct_artist_id_idx`(`artist_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ArtProduct` ADD CONSTRAINT `ArtProduct_art_category_id_fkey` FOREIGN KEY (`art_category_id`) REFERENCES `ArtCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ArtProduct` ADD CONSTRAINT `ArtProduct_artist_id_fkey` FOREIGN KEY (`artist_id`) REFERENCES `ArtistProfile`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CraftProduct` ADD CONSTRAINT `CraftProduct_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `CraftCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CraftProduct` ADD CONSTRAINT `CraftProduct_artist_id_fkey` FOREIGN KEY (`artist_id`) REFERENCES `ArtistProfile`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
