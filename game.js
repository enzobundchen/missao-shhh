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
  const Y_TOPO = 215;                  // posição do quadril no galho
  const Y_BANANAS = 905;               // posição em que alcança as bananas
  const VELOCIDADE_MACACO = 320;       // px/s
  const VIDAS_INICIAIS = 3;
  const ESCALA = 1.3;                  // tamanho do macaco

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
  };
  const img = {};

  function carregarImagens() {
    const promessas = Object.entries(ARQUIVOS).map(([nome, src]) =>
      new Promise((ok, erro) => {
        const i = new Image();
        i.onload = () => { img[nome] = i; ok(); };
        i.onerror = () => erro(new Error("Não carregou " + src));
        i.src = src;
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
    viuTutorial: false,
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
  const TIPOS = [
    { emoji: "🐦", raio: 26, vel: 1.15, ondula: 10, freq: 3 },   // pássaro: rápido
    { emoji: "🐝", raio: 20, vel: 1.0,  ondula: 28, freq: 7 },   // abelha: zigue-zague
    { emoji: "🦋", raio: 22, vel: 0.75, ondula: 40, freq: 2.5 }, // borboleta: lenta, ondula muito
    { emoji: "🐛", raio: 20, vel: 0.55, ondula: 4,  freq: 4 },   // lagarta (pendurada no fio)
  ];

  function criarAnimal() {
    const f = estado.fase;
    const tipo = TIPOS[Math.floor(Math.random() * (f >= 2 ? 4 : 3))];
    const daEsquerda = Math.random() < 0.5;
    const base = 150 + f * 22 + Math.random() * 70;
    estado.animais.push({
      tipo,
      x: daEsquerda ? -40 : W + 40,
      yBase: 270 + Math.random() * 700,
      y: 0,
      dir: daEsquerda ? 1 : -1,
      vel: base * tipo.vel,
      fase: Math.random() * Math.PI * 2,
    });
  }

  function intervaloAnimais() {
    return Math.max(0.38, 1.35 - estado.fase * 0.11) * (0.7 + Math.random() * 0.6);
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
      const partes = [
        { x: MACACO_X, y: estado.macacoY + 30 * ESCALA, r: 22 * ESCALA },  // corpo
        { x: MACACO_X, y: estado.macacoY + 82 * ESCALA, r: 30 * ESCALA },  // cabeça
        { x: MACACO_X, y: estado.macacoY - 4 * ESCALA,  r: 18 * ESCALA },  // pés
      ];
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
    ctx.save();
    ctx.translate(a.x, a.y);
    // Os emojis olham para a esquerda; espelha quando vai para a direita
    if (a.dir > 0) ctx.scale(-1, 1);
    if (a.tipo.emoji === "🐛") {
      // fiozinho de seda da lagarta
      ctx.strokeStyle = "rgba(255,255,255,0.6)";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(0, -60); ctx.stroke();
    }
    ctx.font = `${a.tipo.raio * 2.3}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(a.tipo.emoji, 0, 0);
    ctx.restore();
  }

  // Macaquinho desenhado com formas (pendurado de cabeça para baixo pelo rabo)
  function desenharMacaco(x, y) {
    const PELO = "#8a5528", CONTORNO = "#3d220e", ROSTO = "#f3c99c", BOCHECHA = "#f19a8a";
    const assustado = estado.tempoSusto > 0;
    const balanço = assustado ? Math.sin(estado.t * 40) * 6 : Math.sin(estado.t * 2) * 3;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Rabo
    const meioY = (ANCORA.y + y) / 2;
    ctx.beginPath();
    ctx.moveTo(ANCORA.x, ANCORA.y);
    ctx.quadraticCurveTo(ANCORA.x + balanço * 2, meioY, x + balanço, y);
    ctx.strokeStyle = CONTORNO; ctx.lineWidth = 11; ctx.stroke();
    ctx.strokeStyle = PELO; ctx.lineWidth = 6; ctx.stroke();

    ctx.translate(balanço, 0);
    // desenha o corpo 30% maior, a partir do ponto onde o rabo se prende
    ctx.translate(x, y); ctx.scale(ESCALA, ESCALA); ctx.translate(-x, -y);

    // Pernas para cima
    for (const s of [-1, 1]) {
      membro(x + s * 8, y + 8, x + s * 28, y - 10, x + s * 26, y - 16, PELO, CONTORNO);
      elipse(x + s * 27, y - 18, 10, 7, ROSTO, CONTORNO);
    }

    // Corpo
    elipse(x, y + 32, 21, 28, PELO, CONTORNO);
    elipse(x, y + 36, 12, 16, ROSTO, null);

    // Braços
    if (assustado) {
      for (const s of [-1, 1]) {
        membro(x + s * 14, y + 50, x + s * 50, y + 80, x + s * 58, y + 112, PELO, CONTORNO);
        elipse(x + s * 58, y + 114, 8, 8, ROSTO, CONTORNO);
      }
    } else if (estado.temBanana) {
      for (const s of [-1, 1]) {
        membro(x + s * 14, y + 50, x + s * 34, y + 100, x + s * 16, y + 124, PELO, CONTORNO);
      }
    } else {
      membro(x + 14, y + 50, x + 40, y + 90, x + 34, y + 116, PELO, CONTORNO);
      elipse(x + 34, y + 118, 8, 8, ROSTO, CONTORNO);
    }

    // Cabeça
    for (const s of [-1, 1]) {
      elipse(x + s * 32, y + 80, 12, 12, PELO, CONTORNO);
      elipse(x + s * 32, y + 80, 7, 7, ROSTO, null);
    }
    elipse(x, y + 82, 31, 30, PELO, CONTORNO);
    elipse(x - 10, y + 77, 12, 12, ROSTO, null);
    elipse(x + 10, y + 77, 12, 12, ROSTO, null);
    elipse(x, y + 94, 20, 14, ROSTO, null);

    // Olhos
    const ro = assustado ? 8 : 6;
    for (const s of [-1, 1]) {
      elipse(x + s * 10, y + 76, ro, ro + 1, "#fff", CONTORNO, 1.5);
      elipse(x + s * 10, y + 78, 3.5, 4, "#1b0f06", null);
      elipse(x + s * 10 + 1.2, y + 76.5, 1.2, 1.2, "#fff", null);
    }
    // Bochechas
    ctx.globalAlpha = 0.55;
    elipse(x - 18, y + 92, 5, 3.5, BOCHECHA, null);
    elipse(x + 18, y + 92, 5, 3.5, BOCHECHA, null);
    ctx.globalAlpha = 1;
    // Narinas
    elipse(x - 3, y + 89, 1.4, 1.4, CONTORNO, null);
    elipse(x + 3, y + 89, 1.4, 1.4, CONTORNO, null);

    // Boca
    ctx.strokeStyle = CONTORNO; ctx.lineWidth = 2.5;
    if (assustado) {
      elipse(x, y + 100, 7, 8, "#5a1a10", CONTORNO, 2);
    } else if (estado.temBanana) {
      ctx.beginPath(); ctx.arc(x, y + 95, 8, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    } else {
      elipse(x, y + 100, 3, 3, "#5a1a10", null);
    }

    // Braço com o dedo na boca ("shhh") ou banana nas mãos
    if (!assustado && !estado.temBanana) {
      membro(x - 14, y + 50, x - 38, y + 92, x - 8, y + 104, PELO, CONTORNO);
      elipse(x - 7, y + 104, 7, 6, ROSTO, CONTORNO);
      ctx.strokeStyle = CONTORNO; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(x - 2, y + 103); ctx.lineTo(x - 1, y + 91); ctx.stroke();
      ctx.strokeStyle = ROSTO; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x - 2, y + 103); ctx.lineTo(x - 1, y + 91); ctx.stroke();
    } else if (estado.temBanana && !assustado) {
      ctx.drawImage(img.banana, x - 30, y + 104, 60, 60);
      elipse(x - 16, y + 126, 7, 7, ROSTO, CONTORNO);
      elipse(x + 16, y + 126, 7, 7, ROSTO, CONTORNO);
    } else if (estado.temBanana && assustado) {
      ctx.drawImage(img.banana, x + 40, y + 112, 46, 46);
    }

    // Balão "Aaah!"
    if (assustado) {
      const bx = x + 95, by = y + 60;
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

  function membro(x0, y0, cx, cy, x1, y1, cor, contorno) {
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.strokeStyle = contorno; ctx.lineWidth = 13; ctx.stroke();
    ctx.strokeStyle = cor; ctx.lineWidth = 8; ctx.stroke();
  }

  function elipse(x, y, rx, ry, cor, contorno, lw = 2.5) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (cor) { ctx.fillStyle = cor; ctx.fill(); }
    if (contorno) { ctx.strokeStyle = contorno; ctx.lineWidth = lw; ctx.stroke(); }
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
      else if (estado.tela === "tutorial") { som.clique(); estado.viuTutorial = true; novoJogo(); }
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

  function irParaJogo() {
    som.clique();
    if (estado.viuTutorial) novoJogo();
    else estado.tela = "tutorial";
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
        if (dentro(p, BOTOES.tutorial.pronto)) { som.clique(); estado.viuTutorial = true; novoJogo(); }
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
        if (!acao && e.pointerType !== "mouse") acao = p.y < estado.macacoY + 80 * ESCALA ? "subir" : "descer";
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
