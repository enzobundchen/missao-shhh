# 🐒 Missão Shhh!

▶️ **Jogue online:** https://enzobundchen.github.io/missao-shhh/

Jogo em **HTML5 Canvas + JavaScript puro** (sem bibliotecas, sem build).
Ajude o macaquinho a descer pelo rabo e roubar uma banana do gorila **sem acordá-lo**.

## Como jogar

| Ação | Teclado | Celular |
|---|---|---|
| Subir | `↑` ou `W` | botão ▲ (ou toque acima do macaco) |
| Descer | `↓` ou `S` | botão ▼ (ou toque abaixo do macaco) |
| Confirmar botões | `Enter` / `Espaço` | toque no botão |
| Pausar | `P` ou `Esc` | — |

- **Objetivo:** roubar uma banana do gorila sem acordá-lo. Desça pelo rabo e **chegue até o gorila sem encostar em nenhum animal** para vencer a fase.
- Evite **pássaros, abelhas e borboletas**. Se um deles encostar no macaquinho, ele grita "Aaah!", **o gorila acorda** e você **perde uma vida**. O macaquinho volta para o galho e recomeça a descida.
- As vidas são **3 bananas** 🍌🍌🍌. A cada vida perdida, uma banana é **descascada**. Com as **3 bananas descascadas**, é **Game Over**.
- A cada fase os bichos ficam mais rápidos e aparecem com mais frequência.
- Pontos ao vencer a fase: 100 × fase + 50 por banana inteira restante. O recorde fica salvo no navegador.

## Como rodar no navegador

### Opção 1 — abrir direto (mais simples)
1. Descompacte a pasta `missao-shhh`.
2. Dê dois cliques em **`index.html`**. Pronto, abre no navegador padrão (Chrome, Edge ou Firefox).

### Opção 2 — servidor local (recomendado, e necessário para testar no celular)

Com **Python** instalado, no terminal dentro da pasta do jogo:

```bash
cd missao-shhh
python -m http.server 8000
```

Ou com **Node.js**:

```bash
cd missao-shhh
npx serve .
```

Depois abra **http://localhost:8000** (ou a porta mostrada pelo `serve`).

**Para jogar no celular:** deixe o celular na mesma rede Wi-Fi do PC e acesse `http://IP-DO-SEU-PC:8000`
(descubra o IP com `ipconfig` no Windows ou `ip a` no Linux).

### Opção 3 — VS Code
Instale a extensão **Live Server**, clique com o botão direito em `index.html` → **Open with Live Server**.

## Estrutura

```
missao-shhh/
├── index.html          # página do jogo
├── style.css           # centraliza e escala o canvas na tela
├── game.js             # toda a lógica: telas, macaco, bichos, colisão, som
└── assets/
    ├── menu.jpg              # tela inicial (botão JOGAR)
    ├── como-jogar.jpg        # tutorial (botão PRONTO!)
    ├── fundo.jpg             # cenário da fase (sem o macaco e os bichos)
    ├── gorila-bravo.png      # rosto do gorila acordado (sobreposto ao levar susto)
    ├── game-over.jpg         # tela de derrota
    ├── vitoria.jpg           # tela de fase concluída
    ├── macaco-shhh.png       # macaco descendo (sem fundo, 3x a resolução)
    ├── macaco-banana.png     # macaco com a banana (imagem cortada embaixo, a banana é desenhada pelo código)
    ├── macaco-susto.png      # macaco assustado (já com o balão "Aaah!")
    ├── passaro.png / abelha.png / borboleta.png  # bichos que voam (sem fundo, olham para a direita)
    ├── banana.png            # vida
    └── banana-descascada.png # vida perdida
```

## Ajustes rápidos (topo do `game.js`)

- `VELOCIDADE_MACACO` — velocidade de subida/descida.
- `VIDAS_INICIAIS` — quantidade de vidas.
- `ESCALA_SHHH` — tamanho do macaquinho.
- `Y_ZONA_SEGURA` — altura mínima de voo dos bichos (o macaco parado no galho nunca é atingido).
- `VERSAO` — mude ao trocar imagens, para o navegador não usar o cache antigo.
- `intervaloAnimais()` e `criarAnimal()` — dificuldade (frequência e velocidade dos bichos).
- `BOTOES` — áreas clicáveis das telas, caso troque as imagens.

Os sons são gerados pelo próprio navegador (Web Audio), então não há arquivos de áudio.
