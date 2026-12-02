import "server-only";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import { LimiteTentativas } from "./limite-tentativas";
import { criarSessao, type Perfil } from "./session";
import { trocarSenhaSchema, validar, type EstadoForm } from "./validations";

// Quem já está logado só pode errar a senha atual 5 vezes a cada 10 minutos (evita que
// alguém com o computador de outra pessoa aberto descubra a senha por tentativa).
const guardado = globalThis as unknown as { limiteTrocaSenha?: LimiteTentativas };
const limite = (guardado.limiteTrocaSenha ??= new LimiteTentativas(5, 10 * 60 * 1000));

/**
 * A própria pessoa (mestre ou financeiro) troca a senha. As outras sessões dela, abertas
 * com a senha antiga, deixam de valer; esta continua, com um cookie novo.
 */
export async function trocarPropriaSenha(perfil: Exclude<Perfil, "gerente">, id: number, formData: FormData): Promise<EstadoForm> {
  const r = validar(trocarSenhaSchema, formData);
  if (!r.ok) return r.estado;
  const chave = `${perfil}:${id}`;
  const espera = limite.bloqueadoPor(chave);
  if (espera > 0) {
    return { mensagem: `Muitas tentativas com a senha atual errada. Aguarde ${Math.ceil(espera / 60)} minuto(s).` };
  }

  const atual =
    perfil === "mestre"
      ? await prisma.mestre.findUniqueOrThrow({ where: { id }, select: { senhaHash: true } })
      : await prisma.financeiro.findUniqueOrThrow({ where: { id }, select: { senhaHash: true } });
  if (!(await bcrypt.compare(r.dados.senhaAtual, atual.senhaHash))) {
    limite.registrarFalha(chave);
    return { erros: { senhaAtual: ["Senha atual incorreta."] } };
  }
  limite.limpar(chave);

  const senhaHash = await bcrypt.hash(r.dados.novaSenha, 12);
  if (perfil === "mestre") await prisma.mestre.update({ where: { id }, data: { senhaHash } });
  else await prisma.financeiro.update({ where: { id }, data: { senhaHash } });
  await criarSessao(perfil, id, senhaHash);
  return { sucesso: "Senha alterada. Se você estava conectado em outro aparelho, lá será preciso entrar de novo." };
}
