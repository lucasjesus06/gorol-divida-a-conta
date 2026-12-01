import { describe, expect, it } from "vitest";
import { asksForCaptcha, draftFromNfce, parseNfcePage, parseNfceQr } from "./nfce";

// Chaves e páginas de exemplo no formato da NFC-e; não são notas reais.
const KEY_RS = "43200188212113026834650010002731079745877064";
const KEY_GO = "52181027887897000173650010000001331000001339";

describe("parseNfceQr", () => {
  it("lê o QR da versão 2 e da versão 1, com e sem o começo do endereço", () => {
    expect(parseNfceQr(`https://www.sefaz.rs.gov.br/NFCE/NFCE-COM.aspx?p=${KEY_RS}|2|1|30|49.78|abc|1|HASH`)).toMatchObject({ accessKey: KEY_RS, state: "RS", test: false });
    expect(parseNfceQr(`www.dfeportal.fazenda.pr.gov.br/dfe-portal/rest/servico/consultaNFCe?chNFe=41141115375991001055650030000000011000000016&nVersao=100&tpAmb=1`)).toMatchObject({ state: "PR", test: false });
  });

  it("reconhece a nota de teste (homologação), que não existe na SEFAZ de verdade", () => {
    expect(parseNfceQr(`http://homolog.sefaz.go.gov.br/nfeweb/sites/nfce/danfeNFCe?p=${KEY_GO}|2|2|2|HASH`)).toMatchObject({ state: "GO", test: true });
  });

  it("recusa o que não é QR de NFC-e de um site do governo", () => {
    expect(parseNfceQr(`https://golpe.com/consulta?p=${KEY_RS}|2|1|1|HASH`)).toBeNull();
    expect(parseNfceQr(`https://www.sefaz.rs.gov.br.golpe.com/?p=${KEY_RS}|2|1`)).toBeNull();
    expect(parseNfceQr(`https://www.sefaz.rs.gov.br:8080/?p=${KEY_RS}|2|1`)).toBeNull();
    expect(parseNfceQr("https://www.sefaz.rs.gov.br/?p=123|2|1")).toBeNull();
    expect(parseNfceQr(`https://www.sefaz.rs.gov.br/?p=${KEY_RS.slice(0, 20)}55${KEY_RS.slice(22)}|2|1`)).toBeNull();
    expect(parseNfceQr("Texto qualquer")).toBeNull();
  });
});

const page = `<div id="u20" class="txtTopo">BAR DO ZE LTDA</div>
<table id="tabResult" cellspacing="0"><tbody>
<tr id="Item + 1"><td valign="top"><span class="txtTit">CERVEJA LONG NECK</span><span class="RCod">(Código: 121)</span><br /><span class="Rqtd"><strong>Qtde.:</strong>6</span><span class="RUN"><strong>UN: </strong>UN</span><span class="RvlUnit"><strong>Vl. Unit.:</strong> 9</span></td><td class="txtTit noWrap"> Vl. Total <br /><span class="valor">54,00</span></td></tr>
<tr id="Item + 2"><td valign="top"><span class="txtTit">PICANHA &amp; FRITAS</span><span class="RCod">(Código: 7)</span><p style="margin: 0;"><span class="Rqtd"><strong>Qtde.: </strong>0.5</span><span class="RUN"><strong>UN: </strong>KG</span><span class="RvlUnit"><strong>Vl. Unit.: </strong>120,5</span></p></td><td class="txtTit noWrap">Vl. Total<p style="margin: 0;"><span class="valor">60,25</span></p></td></tr>
</tbody></table>
<div id="totalNota" class="txtRight"><div id="linhaTotal"><label>Qtd. total de itens:</label><span class="totalNumb">2</span></div>
<div id="linhaTotal"><label>Valor total R$:</label><span class="totalNumb">114,25</span></div>
<div id="linhaTotal"><label>Descontos R$:</label><span class="totalNumb">4,25</span></div>
<div id="linhaTotal" class="linhaShade"><label>Valor a pagar R$:</label><span class="totalNumb txtMax">110,00</span></div></div>
<li><strong>Número: </strong>1<strong> Série: </strong>1<strong> Emissão: </strong>30/01/2020 12:34:55 - Via Consumidor</li>`;

describe("parseNfcePage", () => {
  it("lê o lugar, a data, os itens com quantidade, unidade e valores, o desconto e o valor a pagar", () => {
    expect(parseNfcePage(page)).toEqual({
      place: "BAR DO ZE LTDA",
      date: "2020-01-30",
      items: [
        { description: "CERVEJA LONG NECK", quantity: "6", unit: "UN", unitCents: 900, totalCents: 5400 },
        { description: "PICANHA & FRITAS", quantity: "0,5", unit: "KG", unitCents: 12050, totalCents: 6025 },
      ],
      discountCents: 425,
      totalCents: 11000,
    });
  });

  it("outra página (captcha, erro ou leiaute desconhecido) volta vazia, e a nota é lida da foto", () => {
    const captcha = `<form><div class="g-recaptcha" data-sitekey="x"></div> Consulta de NFC-e por QRCode</form>`;
    expect(parseNfcePage(captcha)).toBeNull();
    expect(asksForCaptcha(captcha)).toBe(true);
    expect(asksForCaptcha(page)).toBe(false);
    expect(parseNfcePage(page.replace(/<span class="valor">54,00<\/span>/, ""))).toBeNull();
    expect(parseNfcePage("<html>Erro</html>")).toBeNull();
  });
});

describe("draftFromNfce", () => {
  it("vira o rascunho da despesa, com os itens, o desconto e o total exatos, sem avisos", () => {
    const draft = draftFromNfce(parseNfcePage(page)!);
    expect(draft).toMatchObject({ kind: "invoice", description: "BAR DO ZE LTDA", date: "2020-01-30", discountCents: 425, totalCents: 11000, warnings: [] });
    expect(draft.items).toEqual([
      { description: "CERVEJA LONG NECK", totalCents: 5400, quantity: "6" },
      { description: "PICANHA & FRITAS", totalCents: 6025, quantity: "0,5" },
    ]);
  });
});
