-- Extend existing catalog tables without removing existing records.
ALTER TABLE `ArtistProfile` ADD COLUMN `portrait` VARCHAR(191) NULL, ADD COLUMN `cover` VARCHAR(191) NULL, ADD COLUMN `bio` TEXT NULL, ADD COLUMN `artForm` VARCHAR(191) NULL, ADD COLUMN `region` VARCHAR(191) NULL, ADD COLUMN `works` INTEGER NOT NULL DEFAULT 0, ADD COLUMN `years` INTEGER NOT NULL DEFAULT 0, ADD COLUMN `commissions` BOOLEAN NOT NULL DEFAULT false, ADD COLUMN `achievements` JSON NULL, ADD COLUMN `socials` JSON NULL, ADD COLUMN `portfolio` JSON NULL;
ALTER TABLE `ArtProduct` MODIFY `about` TEXT NOT NULL;
ALTER TABLE `CraftProduct` MODIFY `about` TEXT NOT NULL;
CREATE TABLE `ArtistStory` (
 `id` INTEGER NOT NULL AUTO_INCREMENT, `vender_id` INTEGER NULL, `status` BOOLEAN NOT NULL DEFAULT false,
 `kind` VARCHAR(191) NOT NULL DEFAULT 'Journey', `excerpt` TEXT NULL, `readTime` VARCHAR(191) NULL, `hasVideo` BOOLEAN NOT NULL DEFAULT false, `body` JSON NULL,
 `artist_id` INTEGER NULL, `art_form` VARCHAR(191) NOT NULL, `from_date` VARCHAR(191) NOT NULL, `film_name` VARCHAR(191) NOT NULL, `published_name` VARCHAR(191) NOT NULL, `story_title` VARCHAR(191) NOT NULL, `story` TEXT NOT NULL, `image_one` VARCHAR(191) NOT NULL, `image_two` VARCHAR(191) NOT NULL, `image_three` VARCHAR(191) NOT NULL, `image_four` VARCHAR(191) NOT NULL, `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), INDEX `ArtistStory_id_idx`(`id`), PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `ArtistStory` ADD CONSTRAINT `ArtistStory_artist_id_fkey` FOREIGN KEY (`artist_id`) REFERENCES `ArtistProfile`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
