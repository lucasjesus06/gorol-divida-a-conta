# Protótipo de movimento do GoRolê

Referência visual e de movimento das telas do GoRolê: login, rolês, painel e envio de comprovante. É **HTML, CSS e JS puros, sem build**, feito só para ver e medir. **Não é código do app**: não importe nada daqui.

## Como abrir

```
python3 -m http.server 5178 --directory docs/prototipo-motion
```

Abra `http://localhost:5178`. Cada celular é uma jornada, com controles embaixo dele.

## O que tem em cada arquivo

| Arquivo | Conteúdo |
|---|---|
| `index.html` | estrutura e textos das quatro telas |
| `style.css` | tokens do GoRolê (os mesmos do `globals.css`), login, órbita, luzes, mergulho, Termos, Início e comprovante |
| `app.js` | física do logo, órbita, estrelas, código de 6 dígitos, mergulho, deslize para enviar e desfechos do comprovante |
| `roles.css` / `roles.js` | chegada de telas, sheets, diálogo, ícone do rolê, elemento compartilhado, participantes, link/QR, pedidos de entrada, botão de despesa e fechar as contas |
| `dashboard.css` / `dashboard.js` | Painel: período, número herói, gráficos, dica, tabela gêmea e cores de gráfico validadas |

## Avisos

- **Os dados são fictícios** e várias coisas são **simuladas com timer**: a agenda, os pedidos de entrada que chegam sozinhos, a leitura do comprovante, os atrasos de rede e os desfechos escolhidos à mão. No app, tudo isso vem do servidor.
- Os textos de regra de negócio que valem são os do app, não os daqui.
- Os `?v=N` nos links do `index.html` só furam o cache do navegador.
- A especificação completa (números, jornadas e critérios de aceite) está no prompt que acompanha este protótipo.
