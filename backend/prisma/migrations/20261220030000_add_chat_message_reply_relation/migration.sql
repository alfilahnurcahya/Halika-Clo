-- AlterTable
ALTER TABLE "ChatMessage" ADD COLUMN     "replyToMessageId" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "ChatMessage_replyToMessageId_key" ON "ChatMessage"("replyToMessageId");

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_replyToMessageId_fkey" FOREIGN KEY ("replyToMessageId") REFERENCES "ChatMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
