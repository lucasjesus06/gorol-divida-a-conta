/**
 * "Novidades": what changed in the app, told to each person once, in the Início. Every pull request that brings a
 * feature adds an entry at the top: a short title and 3 to 5 lines about what people can do now (not about bugs).
 * The id never changes once published; the date is the day it goes out.
 */
export type ReleaseNote = { id: string; date: string; title: string; items: string[] };

export const releaseNotes: readonly ReleaseNote[] = [
  {
    id: "2026-11-30-sair-e-transferir",
    date: "2026-11-30",
    title: "Contas mais justas no rolê",
    items: [
      "Transferir minha parte: peça para alguém do rolê assumir o que você deve.",
      "Sair do rolê não apaga a dívida: ela continua entre vocês, no Resumo, e dá para pagar depois.",
      "Não participou? Saia dizendo que não reconhece o rolê, e os outros assumem sua parte.",
      "O dono escolhe se tira alguém por engano ou mantendo as contas.",
      "Convites: quem tem conta aceita no app e entra com o próprio nome; o link vem depois de adicionar as pessoas.",
    ],
  },
  {
    id: "2026-11-29-role-em-fluxo",
    date: "2026-11-29",
    title: "O rolê ficou mais simples",
    items: [
      "Tudo do rolê numa tela só: quem está nele e as despesas, sem abas.",
      "Para pagar, toque em quem você deve: aparece o Pix e você já anexa o comprovante.",
      "Ler notinha direto no botão de despesa: o app lê o valor (e os itens) para você conferir.",
      "Voltar leva sempre para a tela de antes, sem modais abertos.",
    ],
  },
];

const SAO_PAULO_OFFSET = "T00:00:00-03:00";

export function releaseNoteById(id: string): ReleaseNote | null {
  return releaseNotes.find((note) => note.id === id) ?? null;
}

/**
 * The newest note, if the person has not closed it yet. Only the newest is shown, never a pile of them. Someone whose
 * account started on or after the day of the note already meets the app as it is, so the note is not news to them.
 */
export function pendingReleaseNote(lastSeen: string | null, accountSince: Date | null, notes: readonly ReleaseNote[] = releaseNotes): ReleaseNote | null {
  const newest = notes[0];
  if (!newest || lastSeen === newest.id) return null;
  if (accountSince && accountSince >= new Date(`${newest.date}${SAO_PAULO_OFFSET}`)) return null;
  return newest;
}
