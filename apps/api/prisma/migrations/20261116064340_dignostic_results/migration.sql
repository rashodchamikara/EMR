-- AlterTable
ALTER TABLE `care_structured_results` MODIFY `interpretation` TEXT NOT NULL DEFAULT '',
    MODIFY `review_note` TEXT NOT NULL DEFAULT '';
