-- Equipe com salário mensal (entra como custo na visão geral). Só cria uma tabela nova.
CREATE TABLE "equipe" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "funcao" TEXT,
    "salarioCentavos" INTEGER NOT NULL,
    "observacoes" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "equipe_pkey" PRIMARY KEY ("id")
);
