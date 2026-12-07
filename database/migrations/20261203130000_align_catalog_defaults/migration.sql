-- Align older manually edited defaults with Prisma without changing saved row values.
ALTER TABLE `ArtCategory` MODIFY `status` BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE `ArtistProfile` MODIFY `commissions` BOOLEAN NOT NULL DEFAULT false;
