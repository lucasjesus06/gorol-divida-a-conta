# Modelos do leitor de documentos (PaddleOCR)

Lidos no aparelho da pessoa pelo `ppu-paddle-ocr` com `onnxruntime-web`. São copiados para `public/ocr/paddle`
depois do `npm install` (`scripts/copy-ocr-assets.mjs`), para o deploy não depender de nenhum site externo.

| Arquivo | O que é | Origem | SHA-256 |
| --- | --- | --- | --- |
| `ch_PP-OCRv4_det_infer.onnx` | Detector de texto PP-OCRv4 (acha as linhas) | pacote npm `@gutenye/ocr-models` 1.4.2 | `30a86f5731181461d08021402766601e4302a9b9b9666be8aff402696339cdff` |
| `latin_PP-OCRv5_mobile_rec_infer.onnx` | Reconhecedor PP-OCRv5 para línguas latinas (lê o texto, com acentos e espaços) | Hugging Face `snowfluke/ppu-paddle-ocr-models`, `recognition/multi/latin/v5` | `497dbed20b7fd86334c9deb5082c2958982a316bb16e3589ebc6502cd85cae79` |
| `ppocrv5_latin_dict.txt` | Dicionário de caracteres do reconhecedor latino | o mesmo diretório do Hugging Face | `7274e68c7675355e45dd75c360c83faa0d0624de33a704c799a7da8897662201` |

Os modelos são do PaddleOCR (PaddlePaddle), licença Apache-2.0. A escolha do detector v4 com o reconhecedor latino v5
foi medida em fotos reais de notas (ver `docs/decisoes.md`, "Comprovante de Pix lido no aparelho").
