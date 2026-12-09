// Reduz a logo no navegador antes de enviar: no máximo 256 px no lado maior, em WebP.
// O servidor aceita só imagens assim reduzidas.
// Foto de rosto: recorte quadrado central, 240 px, em WebP (fica leve para listar muitos médicos).
export async function reduzirFoto(arquivo: File, lado = 240): Promise<string> {
  if (!arquivo.type.startsWith("image/")) throw new Error("Use PNG, JPG ou WebP.");
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error();
    const corte = Math.min(w, h);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.min(lado, corte);
    // rosto costuma ficar no terço de cima: em fotos em pé, o recorte sobe um pouco
    const y = h > w ? Math.round((h - corte) * 0.3) : Math.round((h - corte) / 2);
    canvas.getContext("2d")!.drawImage(img, Math.round((w - corte) / 2), y, corte, corte, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/webp", 0.82);
  } catch {
    throw new Error("Não foi possível ler essa imagem.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function reduzirImagem(arquivo: File, max = 256): Promise<string> {
  if (!arquivo.type.startsWith("image/")) throw new Error("Use PNG, JPG, SVG ou WebP.");
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // SVG sem tamanho declarado chega com 0 × 0
    const w = img.naturalWidth || max;
    const h = img.naturalHeight || max;
    const k = Math.min(1, max / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/webp", 0.85);
  } catch {
    throw new Error("Não foi possível ler essa imagem.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
