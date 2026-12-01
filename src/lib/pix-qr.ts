import "server-only";
import QRCode from "qrcode";
import { normalizarChavePix, pixCopiaECola } from "./pix";

export type DadosPix = {
  /** Chave como está no cadastro do mestre (null se não houver). */
  chave: string | null;
  /** Presente só quando a chave foi reconhecida: código copia e cola e QR (data URL). */
  codigo?: string;
  qr?: string;
};

/** Monta o Pix com valor para pagar um mestre: código copia e cola e a imagem do QR. */
export async function dadosPix({
  chavePix,
  valorCentavos,
  nome,
  descricao,
}: {
  chavePix: string | null;
  valorCentavos: number;
  nome: string;
  descricao?: string;
}): Promise<DadosPix> {
  const chave = normalizarChavePix(chavePix);
  if (!chave || valorCentavos <= 0) return { chave: chavePix?.trim() || null };
  const codigo = pixCopiaECola({ chave, valorCentavos, nome, descricao });
  const svg = await QRCode.toString(codigo, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  return { chave: chavePix!.trim(), codigo, qr: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` };
}
