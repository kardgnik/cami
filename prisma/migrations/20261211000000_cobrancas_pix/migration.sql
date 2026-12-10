-- Cobranças Pix: dados do Pix de recebimento e tabela de cobranças. Só acrescenta (colunas opcionais e uma tabela nova).
-- AlterTable
ALTER TABLE "configuracoes" ADD COLUMN     "mensagemCobranca" TEXT,
ADD COLUMN     "pixChave" TEXT,
ADD COLUMN     "pixCidade" TEXT,
ADD COLUMN     "pixNome" TEXT;

-- CreateTable
CREATE TABLE "cobrancas" (
    "id" SERIAL NOT NULL,
    "assinaturaId" INTEGER NOT NULL,
    "vencimento" DATE NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "cobradoEm" TIMESTAMP(3),
    "pagoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cobrancas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cobrancas_pagoEm_idx" ON "cobrancas"("pagoEm");

-- CreateIndex
CREATE UNIQUE INDEX "cobrancas_assinaturaId_vencimento_key" ON "cobrancas"("assinaturaId", "vencimento");

-- AddForeignKey
ALTER TABLE "cobrancas" ADD CONSTRAINT "cobrancas_assinaturaId_fkey" FOREIGN KEY ("assinaturaId") REFERENCES "assinaturas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

