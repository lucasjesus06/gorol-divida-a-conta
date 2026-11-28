import { describe, expect, it } from "vitest";
import { catalog } from "./item-catalog-data";
import { findItem, formatItemName, iconFor, normalizeSearch, suggestItems } from "./item-catalog";

describe("catálogo", () => {
  it("cada grafia pertence a um item só, para o ícone nunca depender da ordem", () => {
    const owners = new Map<string, string>();
    const conflicts: string[] = [];
    for (const item of catalog) {
      for (const spelling of [item.name, ...(item.aliases ?? [])]) {
        const key = normalizeSearch(spelling);
        const owner = owners.get(key);
        if (owner && owner !== item.name) conflicts.push(`${spelling}: ${owner} e ${item.name}`);
        owners.set(key, item.name);
      }
    }
    expect(conflicts).toEqual([]);
  });

  it("todo item tem nome, ícone e já está escrito no padrão", () => {
    for (const item of catalog) {
      expect(item.icon).not.toBe("");
      expect(formatItemName(item.name)).toBe(item.name);
    }
  });
});

describe("normalizeSearch", () => {
  it("ignora acento, maiúscula, hífen e espaços sobrando", () => {
    expect(normalizeSearch("  Pão-de   QUEIJO ")).toBe("pao de queijo");
    expect(normalizeSearch("Água de Coco")).toBe("agua de coco");
  });
});

describe("formatItemName", () => {
  it("usa o nome do catálogo quando é um item conhecido, mesmo escrito de outro jeito", () => {
    expect(formatItemName("batatinha")).toBe("Batata Frita");
    expect(formatItemName("PAO DE QUEIJO")).toBe("Pão de Queijo");
    expect(formatItemName("cano pvc")).toBe("Cano PVC");
  });

  it("para o que não está no catálogo: maiúsculas, palavras pequenas em minúscula, siglas e hífen", () => {
    expect(formatItemName("  caixa   de  ferramentas  ")).toBe("Caixa de Ferramentas");
    expect(formatItemName("guarda-chuva grande")).toBe("Guarda-Chuva Grande");
    expect(formatItemName("tinta com solvente pvc")).toBe("Tinta com Solvente PVC");
    expect(formatItemName("de graça")).toBe("De Graça");
    expect(formatItemName("cimento CP-II 50kg")).toBe("Cimento CP-II 50kg");
    expect(formatItemName("")).toBe("");
  });
});

describe("iconFor", () => {
  it("reconhece o item e as palavras que o chamam, e um mesmo ícone serve para vários", () => {
    expect(iconFor("Batata")).toBe("🍟");
    expect(iconFor("picanha")).toBe(iconFor("Carne"));
    expect(iconFor("Pizza de Calabresa Grande")).toBe("🍕");
  });

  it("sem reconhecer, não inventa ícone", () => {
    expect(iconFor("Xyzzy")).toBeNull();
    expect(iconFor("")).toBeNull();
  });

  it("grafias curtas só valem sozinhas", () => {
    expect(iconFor("tv")).toBe("🛋️");
    expect(iconFor("Gol de placa")).toBeNull();
  });
});

describe("findItem", () => {
  it("acha por nome ou apelido", () => {
    expect(findItem("Pão de queijo")?.name).toBe("Pão de Queijo");
    expect(findItem("coca cola")?.name).toBe("Refrigerante");
    expect(findItem("nada")).toBeNull();
  });
});

describe("suggestItems", () => {
  it("não sugere com menos de dois caracteres", () => {
    expect(suggestItems("b")).toEqual([]);
  });

  it("começa pelo que começa com o texto e aceita sem acento", () => {
    const names = suggestItems("bat").map((suggestion) => suggestion.name);
    expect(names[0]).toBe("Batata Frita");
    expect(suggestItems("pao d").map((suggestion) => suggestion.name)).toContain("Pão de Queijo");
  });

  it("o que a pessoa já usou vem antes do catálogo, no padrão de escrita, e sem repetir", () => {
    const result = suggestItems("carne", ["carne de sol", "carne"]);
    expect(result.slice(0, 2)).toEqual([
      { name: "Carne", icon: "🥩", source: "historico" },
      { name: "Carne de Sol", icon: "🥩", source: "historico" },
    ]);
    expect(result.filter((suggestion) => suggestion.name === "Carne")).toHaveLength(1);
  });

  it("respeita o limite", () => {
    expect(suggestItems("ca", [], 3)).toHaveLength(3);
  });
});
