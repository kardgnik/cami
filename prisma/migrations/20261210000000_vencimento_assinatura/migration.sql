-- Data de vencimento da assinatura (cobrança por Pix). Só acrescenta uma coluna opcional.
-- AlterTable
ALTER TABLE "assinaturas" ADD COLUMN     "vencimento" DATE;

