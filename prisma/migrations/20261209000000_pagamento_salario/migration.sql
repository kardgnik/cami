-- Pagamento de salário da equipe (Pix). Só acrescenta: uma coluna opcional e uma tabela nova.
-- AlterTable
ALTER TABLE "equipe" ADD COLUMN     "chavePix" TEXT;

-- CreateTable
CREATE TABLE "pagamentos_salario" (
    "id" SERIAL NOT NULL,
    "membroId" INTEGER NOT NULL,
    "mes" DATE NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "pagoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pagamentos_salario_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pagamentos_salario_mes_idx" ON "pagamentos_salario"("mes");

-- CreateIndex
CREATE UNIQUE INDEX "pagamentos_salario_membroId_mes_key" ON "pagamentos_salario"("membroId", "mes");

-- AddForeignKey
ALTER TABLE "pagamentos_salario" ADD CONSTRAINT "pagamentos_salario_membroId_fkey" FOREIGN KEY ("membroId") REFERENCES "equipe"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

