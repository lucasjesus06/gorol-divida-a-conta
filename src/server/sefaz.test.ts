import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { fetchNoteFromQr } = await import("./sefaz");

// Chave e página de exemplo no formato da NFC-e; não são de uma nota real.
const KEY = "43200188212113026834650010002731079745877064";
const QR = `https://www.sefaz.rs.gov.br/NFCE/NFCE-COM.aspx?p=${KEY}|2|1|1|HASH`;
const PAGE = `<div class="txtTopo">BAR</div><table id="tabResult"><tr><td><span class="txtTit">PIZZA</span><span class="Rqtd"><strong>Qtde.:</strong>1</span><span class="RUN"><strong>UN: </strong>UN</span><span class="RvlUnit"><strong>Vl. Unit.:</strong> 40</span></td><td><span class="valor">40,00</span></td></tr></table><div><label>Valor a pagar R$:</label><span class="totalNumb txtMax">40,00</span></div>`;

const respond = (body: string, init: ResponseInit = {}) => new Response(body, { status: 200, headers: { "content-type": "text/html; charset=utf-8" }, ...init });

afterEach(() => vi.unstubAllGlobals());

describe("nota pela SEFAZ", () => {
  it("busca a página do QR e devolve os itens", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respond(PAGE));
    vi.stubGlobal("fetch", fetchMock);
    const result = await fetchNoteFromQr(QR);
    expect(result).toMatchObject({ state: "RS", found: true, page: { totalCents: 4000, items: [{ description: "PIZZA" }] } });
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining(`p=${KEY}`), expect.objectContaining({ redirect: "manual" }));
  });

  it("segue redirecionamento só dentro de sites do governo", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://golpe.com/" } })));
    expect(await fetchNoteFromQr(QR)).toEqual({ state: "RS", found: false, reason: "failed" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "/NFCE/nota" } })).mockResolvedValueOnce(respond(PAGE)));
    expect((await fetchNoteFromQr(QR))?.found).toBe(true);
  });

  it("captcha, página desconhecida, erro e nota de teste: devolve o motivo, e a foto é lida", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(`<div class="g-recaptcha"></div>`)));
    expect(await fetchNoteFromQr(QR)).toEqual({ state: "RS", found: false, reason: "captcha" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond("<html>outra coisa</html>")));
    expect(await fetchNoteFromQr(QR)).toEqual({ state: "RS", found: false, reason: "unknown_page" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));
    expect(await fetchNoteFromQr(QR)).toEqual({ state: "RS", found: false, reason: "failed" });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchNoteFromQr(`https://homolog.sefaz.go.gov.br/x?p=52181027887897000173650010000001331000001339|2|2|2|H`)).toEqual({ state: "GO", found: false, reason: "test_note" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("QR com http tenta antes o endereço seguro (https), e o impresso se ele falhar", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("tls")).mockResolvedValueOnce(respond(PAGE));
    vi.stubGlobal("fetch", fetchMock);
    expect((await fetchNoteFromQr(QR.replace("https:", "http:")))?.found).toBe(true);
    expect(fetchMock.mock.calls.map(([address]) => String(address).slice(0, 5))).toEqual(["https", "http:"]);
  });

  it("o que não é QR de NFC-e não é buscado", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchNoteFromQr("https://golpe.com/?p=1")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
