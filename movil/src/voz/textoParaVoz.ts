export function textoParaVoz(texto: string): string {
  return texto
    .replace(/!\[([^\]]*)\]\([^)]*\)|\[([^\]]+)\]\([^)]*\)/g, '$1$2')
    .replace(/(?:https?:\/\/|www\.)\S+/gi, ' ')
    .replace(/^\s*(?:[-*+>]|\d+[.)])\s+/gm, '')
    .replace(/[*_~\x60#|[\]]/g, '')
    .replace(/[0-9]\uFE0F?\u20E3/gu, ' ')
    .replace(/[\p{S}\p{Extended_Pictographic}\uFE0F\u200D]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ +([.,;:!?])/g, '$1')
    .trim();
}
