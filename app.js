(() => {
  const S = window.SITE || {};
  const mqReduzir = matchMedia("(prefers-reduced-motion: reduce)");
  const reduzir = mqReduzir.matches;
  document.documentElement.classList.toggle("estatico", reduzir || !window.Globo); // sem o mapa, fica a imagem fixa
  const celular = matchMedia("(max-width: 760px)").matches;

  /* ── Rolagem que toca o filme ─────────────────────────────────────────── */
  const cine = document.querySelector(".cine");
  const canvas = cine && cine.querySelector(".cine-canvas");
  if (cine && canvas && window.Globo) {
    const ctx = canvas.getContext("2d");
    const total = 1200; // passos da rolagem; o globo é desenhado em código
    const barra = cine.querySelector(".cine-progresso");
    const momentos = [...cine.querySelectorAll(".momento")];
    let alvo = 0, atual = 0, desenhado = -1;

    const ajustar = () => {
      const area = canvas.clientWidth * canvas.clientHeight || 1;
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(3.2e6 / area))); // teto de pixels para não travar
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      desenhado = -1;
      desenhar(Math.round(atual), true);
    };

    function desenhar(i, forcar) {
      if (i === desenhado && !forcar) return;
      Globo.desenhar(ctx, canvas.width, canvas.height, i / (total - 1));
      desenhado = i;
      canvas.classList.add("pronto");
      atualizarMomentos();
    }

    const progresso = () => {
      const r = cine.getBoundingClientRect();
      const curso = cine.offsetHeight - canvas.clientHeight;
      return Math.min(1, Math.max(0, -r.top / (curso || 1)));
    };

    let ladoAtual = "";
    // A imagem e cada linha compartilham o mesmo relógio, inclusive na volta.
    const faixas = momentos.map(m => ({
      m, de: Number(m.dataset.de || 0), ate: Number(m.dataset.ate || 1), linhas: [...m.children]
    }));
    const suavizar = valor => {
      const x = Math.max(0, Math.min(1, valor));
      return x * x * (3 - 2 * x);
    };
    let ultimoProgresso = -1;
    function atualizarMomentos() {
      if (desenhado < 0 || mqReduzir.matches) return;
      const posicao = desenhado === Math.round(atual) ? atual : desenhado;
      const p = posicao / Math.max(1, total - 1);
      if (ultimoProgresso === p) return;
      ultimoProgresso = p;
      if (barra) barra.style.setProperty("--andamento", p);
      let lado = "esquerda";
      for (const {m, de, ate, linhas} of faixas) {
        const ativo = p >= de && (p < ate || ate === 1);
        m.classList.toggle("ativo", ativo);
        if (!ativo) continue;
        lado = m.dataset.lado || lado;
        const margem = Math.min(0.042, (ate - de) / 4);
        linhas.forEach((linha, i) => {
          const atraso = 0.32 * i / Math.max(1, linhas.length - 1);
          const entrada = de === 0 ? 1 : suavizar(((p - de) / margem - atraso) / 0.68);
          const saida = ate === 1 ? 0 : suavizar(((p - ate + margem) / margem - atraso) / 0.68);
          const leitura = entrada * (1 - saida);
          const estilo = linha.style;
          estilo.setProperty("--leitura", leitura);
          estilo.setProperty("--subida", (1 - entrada - saida) * 0.85 + "em");
          estilo.setProperty("--visivel", leitura > 0.02 ? "visible" : "hidden");
          if (linha.classList.contains("destaque")) {
            estilo.setProperty("--recorte-topo", (saida * 110 - 5) + "%");
            estilo.setProperty("--recorte-base", ((1 - entrada) * 110 - 5) + "%");
          }
        });
      }
      if (lado !== ladoAtual) { cine.dataset.lado = lado; ladoAtual = lado; }
    }

    let raf = 0;
    const quadro = () => {
      alvo = progresso() * (total - 1);
      atual += (alvo - atual) * 0.18; // suaviza: sensação de filme, não de slide
      if (Math.abs(alvo - atual) < 0.05) atual = alvo;
      desenhar(Math.round(atual));
      atualizarMomentos();
      raf = requestAnimationFrame(quadro);
    };

    addEventListener("resize", ajustar);
    function iniciar() {
      cancelAnimationFrame(raf);
      document.documentElement.classList.toggle("estatico", mqReduzir.matches);
      if (mqReduzir.matches) return;
      ajustar();
      raf = requestAnimationFrame(quadro);
    }
    mqReduzir.addEventListener("change", iniciar);
    iniciar();
  }

  /* ── Topo, menu do celular, WhatsApp flutuante ────────────────────────── */
  const topo = document.querySelector(".topo");
  const whats = document.querySelector(".whats");
  const formEl = document.querySelector(".form");
  let formNaTela = false; // o botão flutuante some para não cobrir o "Enviar"
  const aoRolar = () => {
    topo && topo.classList.toggle("rolou", scrollY > 40);
    whats && whats.classList.toggle("visivel", scrollY > (cine ? cine.offsetHeight - innerHeight * 0.5 : innerHeight * 0.6) && !formNaTela);
  };
  if (formEl) new IntersectionObserver(([e]) => { formNaTela = e.isIntersecting; aoRolar(); }).observe(formEl);
  addEventListener("scroll", aoRolar, { passive: true });
  aoRolar();

  const menu = document.querySelector(".menu");
  const menuBotao = document.querySelector(".menu-botao");
  if (menu && menuBotao) {
    const fechar = () => { menu.classList.remove("aberto"); menuBotao.setAttribute("aria-expanded", "false"); menuBotao.textContent = FRASES[window.idioma].menu; };
    menuBotao.addEventListener("click", () => {
      const abrir = !menu.classList.contains("aberto");
      menu.classList.toggle("aberto", abrir);
      menuBotao.setAttribute("aria-expanded", String(abrir));
      menuBotao.textContent = FRASES[window.idioma][abrir ? "fechar" : "menu"];
      if (abrir) topo.classList.add("rolou");
    });
    menu.querySelectorAll("a").forEach((a) => a.addEventListener("click", fechar));
    addEventListener("keydown", (e) => { if (e.key === "Escape") fechar(); });
  }

  /* ── Entrada discreta das seções (uma vez) ────────────────────────────── */
  const alvos = document.querySelectorAll("[data-revelar]");
  if (reduzir || !("IntersectionObserver" in window)) alvos.forEach((el) => el.classList.add("visto"));
  else {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("visto"); io.unobserve(e.target); }
    }), { rootMargin: "0px 0px -12% 0px" });
    alvos.forEach((el) => io.observe(el));
  }
  document.querySelectorAll("[data-ano]").forEach((el) => (el.textContent = new Date().getFullYear()));
})();
