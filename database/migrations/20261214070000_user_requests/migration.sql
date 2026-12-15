-- CreateTable
CREATE TABLE `RequestType` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(80) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `kind` VARCHAR(30) NOT NULL,
    `description` VARCHAR(1000) NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `RequestType_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UserRequest` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reference` VARCHAR(100) NOT NULL,
    `userId` INTEGER NOT NULL,
    `typeId` INTEGER NOT NULL,
    `typeSnapshot` JSON NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `message` TEXT NOT NULL,
    `categoryKind` VARCHAR(15) NOT NULL,
    `categoryId` INTEGER NULL,
    `artistId` INTEGER NULL,
    `payload` JSON NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    `version` INTEGER NOT NULL DEFAULT 0,
    `reviews` JSON NOT NULL,
    `clientKey` VARCHAR(100) NULL,
    `requestHash` VARCHAR(64) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `UserRequest_reference_key`(`reference`),
    INDEX `UserRequest_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `UserRequest_status_typeId_createdAt_idx`(`status`, `typeId`, `createdAt`),
    INDEX `UserRequest_categoryKind_categoryId_createdAt_idx`(`categoryKind`, `categoryId`, `createdAt`),
    UNIQUE INDEX `UserRequest_userId_clientKey_key`(`userId`, `clientKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `UserRequest` ADD CONSTRAINT `UserRequest_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UserRequest` ADD CONSTRAINT `UserRequest_typeId_fkey` FOREIGN KEY (`typeId`) REFERENCES `RequestType`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


-- Starter request types; administrators can create more in the panel.
INSERT INTO RequestType (code, name, kind, description, active, updatedAt) VALUES
('sell-artwork','Sell painting / craft','SELL','Submit one artwork for individual sale approval.',true,CURRENT_TIMESTAMP(3)),
('book-artist','Book an artist','BOOK_ARTIST','Request an artist or craft artist booking.',true,CURRENT_TIMESTAMP(3)),
('second-hand','Sell second-hand artwork','SECOND_HAND','Submit a pre-owned painting or craft for review.',true,CURRENT_TIMESTAMP(3)),
('brand-collaboration','Brand collaboration','COLLABORATION','Propose a brand or creative collaboration.',true,CURRENT_TIMESTAMP(3));
