import { describe, expect, it } from "vitest";
import { formatCents } from "./money";
import { fixDigits, normalizeAmounts, noteRefusal, readBillDocument } from "./bill-document";

// Textos de exemplo escritos à mão no formato que notas e maquininhas costumam ter; não são documentos reais.
const cupom = `BAR DO ZÉ LTDA
CNPJ 12.345.678/0001-90
RUA DAS FLORES 100 - CENTRO
CUPOM FISCAL
12/11/2026 21:40
PIZZA MARGUERITA 40,00
2 x CERVEJA LONG NECK 10,00 20,00
1 PORCAO BATATA FRITA 28,50
SUBTOTAL 88,50
SERVIÇO 10% 8,85
DESCONTO 5,00
TOTAL R$ 92,35
DINHEIRO 100,00
TROCO 7,65`;

const nfce = `RESTAURANTE SABOR CASEIRO
DANFE NFC-e - Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica
CNPJ: 98.765.432/0001-10
COD DESCRIÇÃO QTD UN VL UNIT VL TOTAL
001 FILE A PARMEGIANA 1 UN 54,90 54,90
002 SUCO DE LARANJA 2 UN 9,00 18,00
003 AGUA SEM GAS 3 UN 5,00 15,00
VALOR TOTAL R$ 87,90
FORMA PAGAMENTO CARTÃO DE CRÉDITO 87,90
CHAVE DE ACESSO 3526 1112 3456 7800 0190 6500 1000 0000 0112 3456 7890
Data de emissão 12/11/2026`;

const maquininha = `LOJA EXEMPLO
COMPROVANTE DE VENDA
VIA CLIENTE
CREDITO A VISTA
VALOR: R$ 120,00
CARTAO ****1234
AUTORIZACAO 123456
NSU 000987
TRANSACAO APROVADA
12/11/2026 22:15`;

const delivery = `Pizzaria do Bairro
Pedido #4821 - 12/11/2026
1x Pizza Calabresa R$ 45,00
2x Refrigerante 2L R$ 9,00
Taxa de entrega R$ 6,00
Total R$ 63,00`;

describe("readBillDocument: nota com itens", () => {
  it("lê o lugar, a data, os itens com quantidade, a taxa, o desconto e o total", () => {
    const draft = readBillDocument(cupom);
    expect(draft.kind).toBe("invoice");
    expect(draft.description).toBe("BAR DO ZÉ LTDA");
    expect(draft.date).toBe("2026-11-12");
    expect(draft.items).toEqual([
      { description: "PIZZA MARGUERITA", totalCents: 4000, quantity: "1" },
      { description: "CERVEJA LONG NECK", totalCents: 2000, quantity: "2" },
      { description: "PORCAO BATATA FRITA", totalCents: 2850, quantity: "1" },
    ]);
    expect(draft.serviceChargeCents).toBe(885);
    expect(draft.discountCents).toBe(500);
    expect(draft.totalCents).toBe(9235);
    expect(draft.warnings).toEqual([]);
  });

  it("lê as colunas de uma NFC-e: código, quantidade, unidade, valor unitário e total", () => {
    const draft = readBillDocument(nfce);
    expect(draft.kind).toBe("invoice");
    expect(draft.description).toBe("RESTAURANTE SABOR CASEIRO");
    expect(draft.items).toEqual([
      { description: "FILE A PARMEGIANA", totalCents: 5490, quantity: "1" },
      { description: "SUCO DE LARANJA", totalCents: 1800, quantity: "2" },
      { description: "AGUA SEM GAS", totalCents: 1500, quantity: "3" },
    ]);
    expect(draft.totalCents).toBe(8790);
    expect(draft.date).toBe("2026-11-12");
    expect(draft.warnings).toEqual([]);
  });

  it("lê um print de pedido de delivery com R$ nos preços", () => {
    const draft = readBillDocument(delivery);
    expect(draft.kind).toBe("invoice");
    expect(draft.description).toBe("Pizzaria do Bairro");
    expect(draft.items.map((item) => [item.description, item.totalCents, item.quantity])).toEqual([
      ["Pizza Calabresa", 4500, "1"],
      ["Refrigerante 2L", 900, "2"],
    ]);
    expect(draft.totalCents).toBe(6300);
  });

  it("avisa quando a soma dos itens não bate com o total", () => {
    const draft = readBillDocument(cupom.replace("PIZZA MARGUERITA 40,00", "PIZZA MARGUERITA 30,00"));
    expect(draft.warnings).toEqual([`A soma dos itens com a taxa (${formatCents(8235)}) não bate com o total da nota (${formatCents(9235)}). Confira os itens.`]);
  });
});

describe("readBillDocument: maquininha e o que não se reconhece", () => {
  it("o comprovante da maquininha traz só o total, sem itens", () => {
    const draft = readBillDocument(maquininha);
    expect(draft).toMatchObject({ kind: "card_slip", items: [], totalCents: 12000, date: "2026-11-12", warnings: [] });
  });

  it("outro documento volta vazio, pedindo para preencher à mão", () => {
    const draft = readBillDocument("foto tremida\nxxxx\n--");
    expect(draft).toMatchObject({ kind: "unknown", items: [], totalCents: null });
    expect(draft.warnings[0]).toContain("Preencha");
  });
});

describe("noteRefusal", () => {
  const check = (text: string) => noteRefusal(text, readBillDocument(text));

  it("aceita nota com itens, NFC-e, pedido de delivery e maquininha", () => {
    expect(check(cupom)).toBeNull();
    expect(check(nfce)).toBeNull();
    expect(check(delivery)).toBeNull();
    expect(check(maquininha)).toBeNull();
  });

  it("aceita a nota paga com Pix", () => {
    expect(check(`${cupom}\nFORMA DE PAGAMENTO PIX 92,35`)).toBeNull();
  });

  it("recusa o que não tem total nem itens, e o arquivo que não deu para ler", () => {
    expect(check("foto tremida\nxxxx\n--")).toContain("não parece uma nota");
    expect(check("")).toContain("não parece uma nota");
  });

  it("recusa o comprovante de Pix, que vai no pagamento", () => {
    const pix = "Comprovante de transferência\n28 NOV 2026\nValor\nR$ 45,00\nPix\nID da transação\nE60701190202611281432AbC9dEf3Gh1";
    expect(check(pix)).toContain("comprovante de Pix");
  });
});

// Saídas típicas do leitor em notas reais, escritas à mão; não são documentos reais.
describe("readBillDocument: o que o leitor erra", () => {
  it("corrige letras lidas no lugar de números só dentro dos valores", () => {
    expect(fixDigits("SUCO DE LARANJA 2 UN 9,OO 1B,OO")).toBe("SUCO DE LARANJA 2 UN 9,00 18,00");
    expect(fixDigits("PAO DE SAL 1 UN l,5O 1,5O")).toBe("PAO DE SAL 1 UN 1,50 1,50");
    expect(fixDigits("BOLO SOS")).toBe("BOLO SOS");
  });

  it("lê só a zona dos produtos: nada do cabeçalho nem do que vem depois do total", () => {
    const draft = readBillDocument(`MERCADO BOM PRECO
CNPJ 12.345.678/0001-90
SALDO ANTERIOR CLIENTE 99,90
ITEM COD DESCRICAO QTD UN VL UNIT VL TOTAL
001 7891234567890 LEITE INT UHT 2 UN 4,50 9,00
002 7899876543210 REFRIG PET 2L 1 UN 8,90 8,90
VALOR TOTAL R$ 17,90
Trib aprox R$ 3,20 Fed 1,10 Est 2,10 Fonte IBPT
NCM 0401 CFOP 5102 2,00
BRINDE PROMOCIONAL 0,01`);
    expect(draft.items).toEqual([
      { description: "LEITE INT UHT", totalCents: 900, quantity: "2" },
      { description: "REFRIG PET 2L", totalCents: 890, quantity: "1" },
    ]);
    expect(draft.totalCents).toBe(1790);
    expect(draft.warnings).toEqual([]);
  });

  it("tira o código de barras mesmo quando os zeros foram lidos como letras", () => {
    const draft = readBillDocument(`MERCADO
003 78900000NPPNA17 AGUA SEM GAS 3 UN 5,00 15,00
TOTAL R$ 15,00`);
    expect(draft.items).toEqual([{ description: "AGUA SEM GAS", totalCents: 1500, quantity: "3" }]);
  });

  it("junta o produto impresso em duas linhas, o nome em cima e a quantidade e os preços embaixo", () => {
    const draft = readBillDocument(`PADARIA CENTRAL
001 PAO FRANCES KG
0,500 KG X 18,00 9,00
002 CAFE COADO GRANDE
2 UN X 6,50 13,00
TOTAL R$ 22,00`);
    expect(draft.items).toEqual([
      { description: "PAO FRANCES KG", totalCents: 900, quantity: "0,5" },
      { description: "CAFE COADO GRANDE", totalCents: 1300, quantity: "2" },
    ]);
    expect(draft.warnings).toEqual([]);
  });

  it("recupera a vírgula perdida no total do item quando a quantidade vezes o preço prova o valor", () => {
    const draft = readBillDocument(`BAR DO ZE
CERVEJA LONG NECK 2 UN 9,00 1800
PORCAO FRITAS 1 UN 28,50 28,50
CAMISETA 350
TOTAL R$ 46,50`);
    expect(draft.items).toEqual([
      { description: "CERVEJA LONG NECK", totalCents: 1800, quantity: "2" },
      { description: "PORCAO FRITAS", totalCents: 2850, quantity: "1" },
    ]);
  });

  it("corrige a quantidade quando o preço unitário e o total concordam em outra", () => {
    const draft = readBillDocument(`BAR DO ZE
AGUA SEM GAS 7 UN 5,00 15,00
TOTAL R$ 15,00`);
    expect(draft.items).toEqual([{ description: "AGUA SEM GAS", totalCents: 1500, quantity: "3" }]);
  });

  it("pela soma da nota, corrige o único item cujo total lido não bate com a própria conta", () => {
    const draft = readBillDocument(`BAR DO ZE
SUCO DE LARANJA 2 UN 9,00 13,00
FILE A PARMEGIANA 1 UN 54,90 54,90
TOTAL R$ 72,90`);
    expect(draft.items.map((item) => item.totalCents)).toEqual([1800, 5490]);
    expect(draft.warnings).toEqual([]);
  });

  it("sem uma correção única que feche a conta, mantém o que leu e avisa", () => {
    const draft = readBillDocument(`BAR DO ZE
SUCO DE LARANJA 2 UN 9,00 13,00
FILE A PARMEGIANA 1 UN 54,90 54,90
TOTAL R$ 99,00`);
    expect(draft.items.map((item) => item.totalCents)).toEqual([1300, 5490]);
    expect(draft.warnings[0]).toContain("não bate com o total");
  });
});

// Linhas como o leitor devolveu de fotos reais de notas (valores e nomes trocados por exemplos).
describe("readBillDocument: o que o leitor devolve em fotos reais", () => {
  it("devolve a vírgula ao valor lido com ponto ou espaço, e tira o que veio depois dele", () => {
    expect(normalizeAmounts("VALOR TOTAL R$ 65.34")).toBe("VALOR TOTAL R$ 65,34");
    expect(normalizeAmounts("Dinheiro 34 BO")).toBe("Dinheiro 34,80");
    expect(normalizeAmounts("VALOR TOTAL R$ 2,00 PESTE Ra")).toBe("VALOR TOTAL R$ 2,00");
    expect(normalizeAmounts("SALADA 1.250.90")).toBe("SALADA 1.250,90");
  });

  it("não mexe no que não é valor no fim da linha", () => {
    expect(normalizeAmounts("001 30 CAIPIRA UNIDADE")).toBe("001 30 CAIPIRA UNIDADE");
    expect(normalizeAmounts("1.000 UN")).toBe("1.000 UN");
    expect(normalizeAmounts("NFC-e 000133 Serie 001 30/10/2018 18:49:26")).toBe("NFC-e 000133 Serie 001 30/10/2018 18:49:26");
  });

  it("tira o código de imposto da impressora fiscal entre o unitário e o total", () => {
    const draft = readBillDocument(`LOJA
ITEM CODIGO DESCRICAO QTD UN VL UNIT ST VL ITEM
001 7891497693324 TOALHA ROSTO
1,000 PC X 9,90 01T18,00% 9,90
TOTAL R$ 9,90`);
    expect(draft.items).toEqual([{ description: "TOALHA ROSTO", totalCents: 990, quantity: "1" }]);
  });

  it("lê o item que só traz quantidade vezes unitário, sem o total da linha", () => {
    const draft = readBillDocument(`RESTAURANTE
# Codigo Descricao Qtde Un Valor unit Valor total
001 188 MARMITEX GRD 1 UN X 15,00
002 243 REFEICAO ENTREGADOR 1 GR X 9,9O
VALOR TOTAL R$ 24,90`);
    expect(draft.items).toEqual([
      { description: "MARMITEX GRD", totalCents: 1500, quantity: "1" },
      { description: "REFEICAO ENTREGADOR", totalCents: 990, quantity: "1" },
    ]);
    expect(draft.warnings).toEqual([]);
  });

  it("lê quantidade com ponto e três casas, valores com ponto e códigos com letras", () => {
    const draft = readBillDocument(`MERCADO
#|COD|DESC|QTDE|UN|VL UN $|VL ITEM $
001 2364 SIRVA-SE UMA VEZ
1.000 UN x 36.99 36.99
AR062021 REF.TISS GUARANA PET 1X2L 12 UND9 3,89 46,68
TOTAL A PAGAR R$ 83.67`);
    expect(draft.items).toEqual([
      { description: "SIRVA-SE UMA VEZ", totalCents: 3699, quantity: "1" },
      { description: "REF.TISS GUARANA PET 1X2L", totalCents: 4668, quantity: "12" },
    ]);
    expect(draft.totalCents).toBe(8367);
  });

  it("aceita quantidade grande quando o unitário e o total a provam", () => {
    const draft = readBillDocument(`DROGARIA
Codigo Descricao Un Qtd Vl.Unit Vl.Total
0000000022034 MASCARA DES UN 100 1,50 150,00
Total R$ 150,00`);
    expect(draft.items).toEqual([{ description: "MASCARA DES UN", totalCents: 15000, quantity: "100" }]);
  });
});

describe("readBillDocument: dígitos trocados no papel térmico", () => {
  it("corrige o 9 lido como 8 num item quando só essa troca fecha a soma da nota", () => {
    const draft = readBillDocument(`LOJA
ITEM CODIGO DESCRICAO TOT ITEM
001 7898279790417 BALA GELATINA DENTADURA PC 4,18
002 7798135738488 BALDE DE PRAIA PC 29,99
VALOR TOTAL R$ 34,18`);
    expect(draft.items.map((item) => item.totalCents)).toEqual([419, 2999]);
    expect(draft.warnings).toEqual([]);
  });

  it("corrige o total lido errado quando cada item é provado pela própria linha", () => {
    const draft = readBillDocument(`MERCADO
001 2364 SIRVA-SE UMA VEZ 1.000 UN x 36.99 36.99
002 4 REFRI LATA 1.000 UND x 8.50 8.50
TOTAL A PAGAR R$ 45.48`);
    expect(draft.totalCents).toBe(4549);
    expect(draft.warnings).toEqual([]);
  });

  it("não mexe no total quando os itens não são provados, e avisa", () => {
    const draft = readBillDocument(`BAR
PIZZA 30,00
CERVEJA 20,00
TOTAL R$ 60,00`);
    expect(draft.items.map((item) => item.totalCents)).toEqual([3000, 2000]);
    expect(draft.totalCents).toBe(6000);
    expect(draft.warnings[0]).toContain("não bate");
  });

  it("não escolhe quando duas correções diferentes fecham a soma", () => {
    const draft = readBillDocument(`BAR
SUCO 8,00
AGUA 8,00
TOTAL R$ 17,00`);
    expect(draft.items.map((item) => item.totalCents)).toEqual([800, 800]);
    expect(draft.warnings[0]).toContain("não bate");
  });
});

describe("readBillDocument: nomes lidos pelo PaddleOCR", () => {
  it("troca o 0 e o 1 lidos dentro de palavras e tira os pedacinhos da grade antes do nome", () => {
    const draft = readBillDocument(`MERCADO
ITEM COD DESCRICAO QTD UN VL UNIT VL TOTAL
002 7899876543210 SUC0 DE LARANJA 2 UN 9,00 18,00
003 7890000000017 7 AGUA SEM GAS 3 UN 5,00 15,00
004 7622300851804 TABLETE D1AMANTE NEGR0 1 UN 6,99 6,99
005 7891200234257 ADES1VO SUPER BONDER 10ML 6X1 1 UN 11,99 11,99
VALOR TOTAL R$ 51,98`);
    expect(draft.items.map((item) => item.description)).toEqual(["SUCO DE LARANJA", "AGUA SEM GAS", "TABLETE DIAMANTE NEGRO", "ADESIVO SUPER BONDER 10ML 6X1"]);
  });
});
