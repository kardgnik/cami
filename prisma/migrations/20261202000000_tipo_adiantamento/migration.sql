-- Novo tipo de sessão: adiantamento (sessão feita antes da data prevista).
-- Só acrescenta um valor ao enum; nenhum dado existente muda.
ALTER TYPE "TipoSessao" ADD VALUE 'ADIANTAMENTO' AFTER 'REPOSICAO';
