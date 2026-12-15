-- Existing events keep their enquiry/external registration behavior until enabled by admin.
ALTER TABLE `Event`
  ADD COLUMN `bookingEnabled` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `ticketPrice` DECIMAL(8,2) NOT NULL DEFAULT 0,
  ADD COLUMN `stock` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `reserved_stock` INTEGER NOT NULL DEFAULT 0;
