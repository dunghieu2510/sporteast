-- CreateTable
CREATE TABLE `MatchRedirect` (
    `id` VARCHAR(191) NOT NULL,
    `fromSlug` VARCHAR(191) NOT NULL,
    `toPath` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `MatchRedirect_fromSlug_key`(`fromSlug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
