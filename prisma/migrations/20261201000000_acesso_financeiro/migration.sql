-- Acesso do financeiro (visão geral, mestres e pagamentos). Só cria uma tabela nova.
CREATE TABLE "financeiros" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "usuario" TEXT NOT NULL,
    "senhaHash" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "financeiros_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "financeiros_usuario_key" ON "financeiros"("usuario");
