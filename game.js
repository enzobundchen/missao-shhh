// =============================================================
//  MISSÃO SHHH! — jogo em HTML5 Canvas + JavaScript puro
//  O macaquinho desce pelo rabo até o gorila e rouba uma banana
//  sem encostar nos bichos. Encostou: ele grita, o gorila acorda,
//  uma banana é descascada e ele volta para o galho. 3 descascadas = fim.
// =============================================================

(() => {
  "use strict";

  // ---------- Configuração básica ----------
  const W = 768;
  const H = 1376;
  const canvas = document.getElementById("jogo");
  const ctx = canvas.getContext("2d");

  const ANCORA = { x: 398, y: 174 };   // nó do rabo no galho
  const MACACO_X = 398;                // o macaco só se move na vertical
  const Y_TOPO = 205;                  // topo do sprite (ponta do rabo) com o macaco no galho
  const Y_BANANAS = 815;               // posição em que as mãos alcançam as bananas
  const VELOCIDADE_MACACO = 320;       // px/s
  const VIDAS_INICIAIS = 3;
  const VERSAO = "2";                  // mude ao trocar imagens (evita cache antigo no navegador)
  const Y_ZONA_SEGURA = 470;           // os bichos nunca voam acima disso: o macaco parado no galho fica livre
  const DENSIDADE = 1.4;               // faixa de voo menor => intervalo maior, mantém a dificuldade de antes
  ctx.imageSmoothingQuality = "high";

  // Macaco (sprite novo, guardado em 3x a resolução original para ficar nítido)
  const ESCALA_SHHH = 1.25;            // tamanho do macaco na tela (1.25x o sprite original)
  const SHHH_RABO = 40;                // coluna do rabo no sprite original (px)
  // Pontos de colisão no sprite original (x, y a partir do canto superior esquerdo, r = raio)
  const HITBOX_MACACO = [
    { x: 14, y: 30,  r: 12 },  // pé esquerdo
    { x: 91, y: 28,  r: 12 },  // pé direito
    { x: 57, y: 56,  r: 22 },  // corpo
    { x: 55, y: 100, r: 38 },  // cabeça
    { x: 30, y: 136, r: 14 },  // mão
  ].map(p => ({ x: (p.x - SHHH_RABO) * ESCALA_SHHH, y: p.y * ESCALA_SHHH, r: p.r * ESCALA_SHHH }));

  // Áreas clicáveis (coordenadas da arte 768x1376)
  const BOTOES = {
    menu:     { jogar:   { x: 235, y: 1168, w: 300, h: 100 } },
    tutorial: { pronto:  { x: 235, y: 1186, w: 300, h: 95 } },
    gameover: { tentar:  { x: 235, y: 1058, w: 300, h: 112 },
                menu:    { x: 245, y: 1218, w: 280, h: 56 } },
    vitoria:  { proxima: { x: 235, y: 1058, w: 300, h: 112 },
                menu:    { x: 245, y: 1218, w: 280, h: 56 } },
  };

  // Botões de toque (celular)
  const TOQUE = {
    subir:  { x: 688, y: 1110, r: 52 },
    descer: { x: 688, y: 1240, r: 52 },
  };

  // ---------- Carregamento das imagens ----------
  const ARQUIVOS = {
    menu: "assets/menu.jpg",
    tutorial: "assets/como-jogar.jpg",
    fundo: "assets/fundo.jpg",
    gorilaBravo: "assets/gorila-bravo.png",
    gameover: "assets/game-over.jpg",
    vitoria: "assets/vitoria.jpg",
    banana: "assets/banana.png",
    descascada: "assets/banana-descascada.png",
    macacoShhh: "assets/macaco-shhh.png",
    macacoBanana: "assets/macaco-banana.png",
    macacoSusto: "assets/macaco-susto.png",
    passaro: "assets/passaro.png",
    abelha: "assets/abelha.png",
    borboleta: "assets/borboleta.png",
  };
  const img = {};

  function carregarImagens() {
    const promessas = Object.entries(ARQUIVOS).map(([nome, src]) =>
      new Promise((ok, erro) => {
        const i = new Image();
        i.onload = () => { img[nome] = i; ok(); };
        i.onerror = () => erro(new Error("Não carregou " + src));
        i.src = src + "?v=" + VERSAO;
      })
    );
    return Promise.all(promessas);
  }

  // ---------- Som (Web Audio, sem arquivos) ----------
  let audio = null;
  function iniciarAudio() {
    if (!audio) {
      try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audio = null; }
    }
    if (audio && audio.state === "suspended") audio.resume();
  }
  function tom(freq, dur, tipo = "sine", vol = 0.15, freqFinal = null, atraso = 0) {
    if (!audio) return;
    const t0 = audio.currentTime + atraso;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(freq, t0);
    if (freqFinal) o.frequency.exponentialRampToValueAtTime(freqFinal, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(audio.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }
  const som = {
    clique: () => tom(660, 0.08, "triangle", 0.12),
    aaah:   () => { tom(900, 0.35, "sawtooth", 0.08, 500); },
    rugido: () => { tom(110, 0.6, "sawtooth", 0.18, 55, 0.15); tom(90, 0.6, "square", 0.06, 45, 0.15); },
    banana: () => { tom(700, 0.1, "triangle", 0.14); tom(1050, 0.15, "triangle", 0.14, null, 0.09); },
    vitoria: () => [523, 659, 784, 1046].forEach((f, i) => tom(f, 0.18, "triangle", 0.14, null, i * 0.12)),
    derrota: () => [392, 330, 262, 196].forEach((f, i) => tom(f, 0.25, "triangle", 0.14, null, i * 0.18)),
  };

  // ---------- Estado do jogo ----------
  const estado = {
    tela: "carregando",   // carregando | menu | tutorial | jogo | gameover | vitoria
    fase: 1,
    pontos: 0,
    recorde: lerRecorde(),
    vidas: VIDAS_INICIAIS,
    macacoY: Y_TOPO,
    temBanana: false,
    recuando: false,      // voltando ao galho depois do susto
    animais: [],
    proximoAnimal: 0,
    tempoSusto: 0,         // macaco assustado ("Aaah!")
    tempoInvencivel: 0,
    tempoGorilaBravo: 0,
    tempoFim: 0,           // atraso antes de abrir tela de fim
    tremor: 0,
    mensagem: "",
    tempoMensagem: 0,
    pausado: false,
    t: 0,
  };

  const teclas = { cima: false, baixo: false };
  const toqueAtivo = { subir: false, descer: false };

  function lerRecorde() {
    try { return parseInt(localStorage.getItem("missaoShhhRecorde") || "0", 10) || 0; } catch (e) { return 0; }
  }
  function salvarRecorde() {
    if (estado.pontos > estado.recorde) {
      estado.recorde = estado.pontos;
      try { localStorage.setItem("missaoShhhRecorde", String(estado.recorde)); } catch (e) { /* sem storage */ }
    }
  }

  // ---------- Fluxo de telas ----------
  function novoJogo() {
    estado.fase = 1;
    estado.pontos = 0;
    estado.vidas = VIDAS_INICIAIS;
    iniciarFase();
  }

  function iniciarFase() {
    estado.tela = "jogo";
    estado.macacoY = Y_TOPO;
    estado.temBanana = false;
    estado.recuando = false;
    estado.animais = [];
    estado.proximoAnimal = 0.6;
    estado.tempoSusto = 0;
    estado.tempoInvencivel = 0;
    estado.tempoGorilaBravo = 0;
    estado.tempoFim = 0;
    estado.tremor = 0;
    estado.pausado = false;
    mostrarMensagem(`Fase ${estado.fase}: desça e roube uma banana!`, 2.8);
  }

  function mostrarMensagem(txt, seg) {
    estado.mensagem = txt;
    estado.tempoMensagem = seg;
  }

  // ---------- Animais ----------
  // Só bichos que voam. As imagens olham para a DIREITA. larg = largura na tela (px).
  const TIPOS = [
    { img: "passaro",   larg: 66, raio: 26, vel: 1.15, ondula: 10, freq: 3 },   // pássaro: rápido
    { img: "abelha",    larg: 42, raio: 20, vel: 1.0,  ondula: 28, freq: 7 },   // abelha: zigue-zague
    { img: "borboleta", larg: 42, raio: 22, vel: 0.75, ondula: 40, freq: 2.5 }, // borboleta: lenta, ondula muito
  ];

  function criarAnimal() {
    const f = estado.fase;
    const tipo = TIPOS[Math.floor(Math.random() * TIPOS.length)];
    const daEsquerda = Math.random() < 0.5;
    const base = 150 + f * 22 + Math.random() * 70;
    // Faixa de voo: começa abaixo do macaco parado no galho (descontada a ondulação do bicho)
    const yMin = Y_ZONA_SEGURA + tipo.ondula;
    estado.animais.push({
      tipo,
      x: daEsquerda ? -40 : W + 40,
      yBase: yMin + Math.random() * (970 - yMin),
      y: 0,
      dir: daEsquerda ? 1 : -1,
      vel: base * tipo.vel,
      fase: Math.random() * Math.PI * 2,
    });
  }

  function intervaloAnimais() {
    return Math.max(0.38, 1.35 - estado.fase * 0.11) * (0.7 + Math.random() * 0.6) * DENSIDADE;
  }

  // ---------- Atualização ----------
  function atualizar(dt) {
    estado.t += dt;
    if (estado.tela !== "jogo" || estado.pausado) return;

    // Timers
    estado.tempoSusto = Math.max(0, estado.tempoSusto - dt);
    estado.tempoInvencivel = Math.max(0, estado.tempoInvencivel - dt);
    estado.tempoGorilaBravo = Math.max(0, estado.tempoGorilaBravo - dt);
    estado.tremor = Math.max(0, estado.tremor - dt);
    estado.tempoMensagem = Math.max(0, estado.tempoMensagem - dt);

    // Fim de jogo com pequeno atraso (para ver o gorila bravo)
    if (estado.tempoFim > 0) {
      estado.tempoFim -= dt;
      if (estado.tempoFim <= 0) {
        if (estado.vidas <= 0) { salvarRecorde(); estado.tela = "gameover"; som.derrota(); }
        else { salvarRecorde(); estado.tela = "vitoria"; som.vitoria(); }
      }
      moverAnimais(dt);
      return;
    }

    // Depois do susto o macaco sobe de volta para o galho e tenta de novo
    if (estado.recuando && estado.tempoSusto <= 0) {
      estado.macacoY -= 750 * dt;
      if (estado.macacoY <= Y_TOPO) { estado.macacoY = Y_TOPO; estado.recuando = false; }
    }

    // Movimento do macaco (travado enquanto está assustado ou voltando)
    if (estado.tempoSusto <= 0 && !estado.recuando) {
      const subir = teclas.cima || toqueAtivo.subir;
      const descer = teclas.baixo || toqueAtivo.descer;
      if (subir) estado.macacoY -= VELOCIDADE_MACACO * dt;
      if (descer) estado.macacoY += VELOCIDADE_MACACO * dt;
      estado.macacoY = Math.max(Y_TOPO, Math.min(Y_BANANAS, estado.macacoY));
    }

    // Chegou no gorila sem encostar em nenhum bicho = roubou a banana e venceu a fase
    if (!estado.temBanana && estado.macacoY >= Y_BANANAS - 1) {
      estado.temBanana = true;
      estado.pontos += 100 * estado.fase + estado.vidas * 50;
      som.banana();
      estado.tempoFim = 1.0;
      mostrarMensagem("Shhh... banana roubada!", 1);
      return;
    }

    // Animais
    estado.proximoAnimal -= dt;
    if (estado.proximoAnimal <= 0) {
      criarAnimal();
      estado.proximoAnimal = intervaloAnimais();
    }
    moverAnimais(dt);

    // Colisão
    if (estado.tempoInvencivel <= 0 && !estado.recuando) {
      const partes = HITBOX_MACACO.map(p => ({ x: MACACO_X + p.x, y: estado.macacoY + p.y, r: p.r }));
      for (const a of estado.animais) {
        if (partes.some(p => Math.hypot(p.x - a.x, p.y - a.y) < p.r + a.tipo.raio * 0.85)) {
          levarSusto();
          break;
        }
      }
    }
  }

  function moverAnimais(dt) {
    for (const a of estado.animais) {
      a.x += a.dir * a.vel * dt;
      a.fase += a.tipo.freq * dt;
      a.y = a.yBase + Math.sin(a.fase) * a.tipo.ondula;
    }
    estado.animais = estado.animais.filter(a => a.x > -80 && a.x < W + 80);
  }

  function levarSusto() {
    estado.vidas -= 1;
    estado.recuando = estado.vidas > 0;   // volta ao galho e recomeça a descida
    estado.tempoSusto = 0.9;
    estado.tempoInvencivel = 1.8;
    estado.tempoGorilaBravo = 1.6;
    estado.tremor = 0.5;
    som.aaah();
    som.rugido();
    if (estado.vidas <= 0) {
      estado.tempoFim = 1.6;
      mostrarMensagem("O gorila acordou!", 1.6);
    } else {
      mostrarMensagem("Aaah! O gorila acordou! Volte e tente de novo", 1.8);
    }
  }

  // ---------- Desenho ----------
  function desenhar() {
    ctx.clearRect(0, 0, W, H);
    switch (estado.tela) {
      case "carregando": desenharCarregando(); break;
      case "menu":       ctx.drawImage(img.menu, 0, 0, W, H); pulsarBotao(BOTOES.menu.jogar); break;
      case "tutorial":   ctx.drawImage(img.tutorial, 0, 0, W, H); pulsarBotao(BOTOES.tutorial.pronto); break;
      case "jogo":       desenharJogo(); break;
      case "gameover":   ctx.drawImage(img.gameover, 0, 0, W, H); desenharPlacarFinal(); break;
      case "vitoria":    desenharVitoria(); break;
    }
  }

  function desenharCarregando() {
    ctx.fillStyle = "#1d4a17";
    ctx.fillRect(0, 0, W, H);
    textoContorno("Carregando...", W / 2, H / 2, 48);
  }

  function pulsarBotao(b) {
    const a = 0.10 + 0.08 * Math.sin(estado.t * 4);
    ctx.save();
    ctx.fillStyle = `rgba(255, 240, 160, ${a})`;
    arredondado(b.x + 6, b.y + 6, b.w - 12, b.h - 12, 22);
    ctx.fill();
    ctx.restore();
  }

  function desenharJogo() {
    ctx.save();
    if (estado.tremor > 0) {
      const k = estado.tremor * 18;
      ctx.translate((Math.random() - 0.5) * k, (Math.random() - 0.5) * k);
    }
    ctx.drawImage(img.fundo, 0, 0, W, H);

    // Gorila bravo por cima do gorila dormindo
    if (estado.tempoGorilaBravo > 0 || estado.recuando) {
      ctx.drawImage(img.gorilaBravo, 480, 935);
    } else {
      // "Zzz" do gorila dormindo
      const z = estado.t % 2.4;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - z / 2.4);
      textoContorno("z", 610 + z * 18, 960 - z * 30, 30 + z * 8, "#c9a6ff", "#3b1c6b");
      ctx.restore();
    }

    // Animais
    for (const a of estado.animais) desenharAnimal(a);

    // Macaco
    const piscando = estado.tempoInvencivel > 0 && estado.tempoSusto <= 0 && Math.floor(estado.t * 12) % 2 === 0;
    if (!piscando) desenharMacaco(MACACO_X, estado.macacoY);
    ctx.restore();

    desenharHUD();
    if (matchMedia("(pointer: coarse)").matches) desenharBotoesToque();
    if (estado.tempoMensagem > 0) desenharMensagem();
    if (estado.pausado) {
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(0, 0, W, H);
      textoContorno("PAUSADO", W / 2, H / 2 - 20, 72);
      textoContorno("Aperte P para continuar", W / 2, H / 2 + 50, 30);
    }
  }

  function desenharAnimal(a) {
    const im = img[a.tipo.img];
    const w = a.tipo.larg, h = w * im.height / im.width;
    ctx.save();
    ctx.translate(a.x, a.y);
    // As imagens olham para a direita; espelha quando o bicho vai para a esquerda
    if (a.dir < 0) ctx.scale(-1, 1);
    ctx.drawImage(im, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  // Macaquinho. Cada pose tem:
  //   rabo = coluna (no sprite) onde fica o centro do rabo, usada para alinhar no nó do galho
  //   esc  = escala de desenho do sprite
  //   fatia (só no "shhh") = pedaço reto do rabo que é esticado do galho até o corpo
  // O sprite "shhh" é novo (3x a resolução original, por isso a escala ESCALA_SHHH / 3).
  // "banana" e "susto" ainda são os recortes antigos.
  const SPRITES_MACACO = {
    shhh:   { img: "macacoShhh",   rabo: SHHH_RABO * 3, esc: ESCALA_SHHH / 3,
              fatia: { x: SHHH_RABO * 3 - 15, y: 6, w: 30, h: 18 } },
    banana: { img: "macacoBanana", rabo: 58,   esc: 1 },
    susto:  { img: "macacoSusto",  rabo: 82.5, esc: 1 },
  };

  function desenharMacaco(x, y) {
    const assustado = estado.tempoSusto > 0;
    const pose = assustado ? SPRITES_MACACO.susto : estado.temBanana ? SPRITES_MACACO.banana : SPRITES_MACACO.shhh;
    const sprite = img[pose.img];
    const balanco = assustado ? Math.sin(estado.t * 40) * 0.06 : Math.sin(estado.t * 2) * 0.03;

    ctx.save();
    // Rabo: estica um pedaço reto do rabo do sprite shhh desde o nó do galho até o corpo
    const rs = SPRITES_MACACO.shhh, f = rs.fatia;
    const comprimento = y + 6 - ANCORA.y;
    if (comprimento > 0) {
      const larg = f.w * rs.esc;
      ctx.drawImage(img[rs.img], f.x, f.y, f.w, f.h, x - larg / 2, ANCORA.y, larg, comprimento);
    }
    // Corpo, balançando levemente a partir da ponta do rabo
    ctx.translate(x, y);
    ctx.rotate(balanco);
    ctx.save();
    ctx.scale(pose.esc, pose.esc);
    ctx.drawImage(sprite, -pose.rabo, 0);
    ctx.restore();

    // Balão "Aaah!"
    if (assustado) {
      const bx = 140, by = 120, CONTORNO = "#3d220e";
      ctx.rotate(-balanco);
      ctx.fillStyle = "#fff"; ctx.strokeStyle = CONTORNO; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(bx, by, 52, 32, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 40, by + 16); ctx.lineTo(bx - 62, by + 36); ctx.lineTo(bx - 26, by + 26); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.fillRect(bx - 42, by + 14, 20, 10);
      ctx.fillStyle = "#2a1608"; ctx.font = "bold 28px 'Comic Sans MS', 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("Aaah!", bx, by + 1);
    }
    ctx.restore();
  }

  function desenharHUD() {
    // Vidas: banana inteira = vida, banana descascada = vida perdida
    for (let i = 0; i < VIDAS_INICIAIS; i++) {
      const sprite = i < estado.vidas ? img.banana : img.descascada;
      const s = 58;
      ctx.drawImage(sprite, 14 + i * 64, 14, s, s * sprite.height / sprite.width);
    }
    // Pontos
    ctx.save();
    ctx.fillStyle = "rgba(20, 40, 15, 0.65)";
    arredondado(W - 150, 16, 134, 56, 16);
    ctx.fill();
    textoContorno(String(estado.pontos), W - 83, 46, 38);
    ctx.restore();
    // Fase
    textoContorno(`Fase ${estado.fase}`, W / 2, 46, 30);
  }

  function desenharBotoesToque() {
    for (const [nome, b] of Object.entries(TOQUE)) {
      ctx.save();
      ctx.globalAlpha = toqueAtivo[nome] ? 0.95 : 0.7;
      ctx.fillStyle = "#8b5a2b"; ctx.strokeStyle = "#3d220e"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#f7d27a";
      ctx.beginPath();
      const d = nome === "subir" ? -1 : 1;
      ctx.moveTo(b.x, b.y + d * 26); ctx.lineTo(b.x - 24, b.y - d * 14); ctx.lineTo(b.x + 24, b.y - d * 14);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  function desenharMensagem() {
    ctx.save();
    ctx.globalAlpha = Math.min(1, estado.tempoMensagem * 2);
    ctx.font = "bold 30px 'Trebuchet MS', sans-serif";
    const w = ctx.measureText(estado.mensagem).width + 50;
    ctx.fillStyle = "rgba(60, 35, 15, 0.85)";
    arredondado(W / 2 - w / 2, 96, w, 56, 18);
    ctx.fill();
    ctx.strokeStyle = "#f7d27a"; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = "#fff4d0"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(estado.mensagem, W / 2, 125);
    ctx.restore();
  }

  function desenharVitoria() {
    ctx.drawImage(img.vitoria, 0, 0, W, H);
    desenharPlacarFinal();
  }

  function desenharPlacarFinal() {
    textoContorno(`Pontos: ${estado.pontos}   •   Recorde: ${estado.recorde}`, W / 2, 1320, 30);
  }

  function textoContorno(txt, x, y, tam, cor = "#fff4d0", contorno = "#3d220e") {
    ctx.save();
    ctx.font = `bold ${tam}px 'Trebuchet MS', 'Arial Rounded MT Bold', sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(4, tam / 6); ctx.strokeStyle = contorno; ctx.lineJoin = "round";
    ctx.strokeText(txt, x, y);
    ctx.fillStyle = cor; ctx.fillText(txt, x, y);
    ctx.restore();
  }

  function arredondado(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---------- Entrada: teclado ----------
  window.addEventListener("keydown", (e) => {
    iniciarAudio();
    const k = e.key;
    if (k === "ArrowUp" || k === "w" || k === "W") { teclas.cima = true; e.preventDefault(); }
    if (k === "ArrowDown" || k === "s" || k === "S") { teclas.baixo = true; e.preventDefault(); }
    if ((k === "p" || k === "P" || k === "Escape") && estado.tela === "jogo") estado.pausado = !estado.pausado;
    if (k === "Enter" || k === " ") {
      e.preventDefault();
      if (estado.tela === "menu") irParaJogo();
      else if (estado.tela === "tutorial") { som.clique(); novoJogo(); }
      else if (estado.tela === "gameover") { som.clique(); novoJogo(); }
      else if (estado.tela === "vitoria") { som.clique(); estado.fase++; iniciarFase(); }
    }
  });
  window.addEventListener("keyup", (e) => {
    const k = e.key;
    if (k === "ArrowUp" || k === "w" || k === "W") teclas.cima = false;
    if (k === "ArrowDown" || k === "s" || k === "S") teclas.baixo = false;
  });
  window.addEventListener("blur", () => {
    teclas.cima = teclas.baixo = false;
    toqueAtivo.subir = toqueAtivo.descer = false;
    if (estado.tela === "jogo") estado.pausado = true;
  });

  // ---------- Entrada: mouse / toque ----------
  function coords(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  }
  const dentro = (p, b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

  // Sempre que o jogador sai do menu com "JOGAR", as instruções aparecem de novo
  // (inclusive depois de "Voltar ao menu"). "Tentar de novo" e "Próxima fase" não passam pelo menu.
  function irParaJogo() {
    som.clique();
    estado.tela = "tutorial";
  }

  const ponteiros = new Map(); // id -> "subir" | "descer"

  canvas.addEventListener("pointerdown", (e) => {
    iniciarAudio();
    const p = coords(e);
    switch (estado.tela) {
      case "menu":
        if (dentro(p, BOTOES.menu.jogar)) irParaJogo();
        break;
      case "tutorial":
        if (dentro(p, BOTOES.tutorial.pronto)) { som.clique(); novoJogo(); }
        break;
      case "gameover":
        if (dentro(p, BOTOES.gameover.tentar)) { som.clique(); novoJogo(); }
        else if (dentro(p, BOTOES.gameover.menu)) { som.clique(); estado.tela = "menu"; }
        break;
      case "vitoria":
        if (dentro(p, BOTOES.vitoria.proxima)) { som.clique(); estado.fase++; iniciarFase(); }
        else if (dentro(p, BOTOES.vitoria.menu)) { som.clique(); estado.tela = "menu"; }
        break;
      case "jogo": {
        if (estado.pausado) { estado.pausado = false; break; }
        // Botões de toque, ou metade de cima/baixo da tela
        let acao = null;
        for (const [nome, b] of Object.entries(TOQUE)) {
          if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 20) acao = nome;
        }
        if (!acao && e.pointerType !== "mouse") acao = p.y < estado.macacoY + 120 ? "subir" : "descer";
        if (acao) {
          ponteiros.set(e.pointerId, acao);
          toqueAtivo[acao] = true;
          canvas.setPointerCapture(e.pointerId);
        }
        break;
      }
    }
  });

  function soltar(e) {
    const acao = ponteiros.get(e.pointerId);
    if (!acao) return;
    ponteiros.delete(e.pointerId);
    toqueAtivo[acao] = [...ponteiros.values()].includes(acao);
  }
  canvas.addEventListener("pointerup", soltar);
  canvas.addEventListener("pointercancel", soltar);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // Cursor de "mãozinha" só em cima dos botões
  canvas.addEventListener("pointermove", (e) => {
    const p = coords(e);
    const bs = BOTOES[estado.tela];
    canvas.style.cursor = bs && Object.values(bs).some(b => dentro(p, b)) ? "pointer" : "default";
  });

  // ---------- Loop principal ----------
  let ultimo = performance.now();
  function loop(agora) {
    const dt = Math.min(0.05, (agora - ultimo) / 1000);
    ultimo = agora;
    atualizar(dt);
    desenhar();
    requestAnimationFrame(loop);
  }

  desenhar();
  carregarImagens()
    .then(() => { estado.tela = "menu"; })
    .catch((err) => {
      estado.tela = "carregando";
      console.error(err);
      alert("Erro ao carregar as imagens. Verifique se a pasta 'assets' está junto do index.html.");
    });
  requestAnimationFrame(loop);
  window.__missaoShhh = estado; // útil para depurar no console
})();
