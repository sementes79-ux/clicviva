/* Montador do pedido: escreve a mensagem, abre o WhatsApp e manda uma cópia por e-mail. */
(() => {
  const S = window.SITE, form = document.querySelector(".form");
  const previa = document.getElementById("previa"), texto = document.getElementById("previa-texto");
  const status = form.querySelector(".form-status"), campo = form.elements;
  const f = () => FRASES[window.idioma];
  const rotulo = (s) => s.selectedOptions[0].textContent;
  const minuscula = (t) => t.charAt(0).toLowerCase() + t.slice(1);

  function mensagem() {
    const l = [f().m0], por = (k, v) => v && l.push(f()[k].replace("{v}", () => v));
    por("nome", campo.nome.value.trim());
    por("ramo", campo.ramo.value.trim());
    por("pais", rotulo(campo.pais));
    por("objetivo", minuscula(rotulo(campo.objetivo)));
    por("plano", campo.plano.value && rotulo(campo.plano));
    return l.join("\n");
  }
  const atualizar = () => { texto.textContent = mensagem(); };
  const limparErro = (c) => { c.closest(".campo")?.classList.remove("erro"); c.removeAttribute("aria-invalid"); };
  previa.hidden = false;
  atualizar();
  form.addEventListener("input", (e) => { limparErro(e.target); atualizar(); });
  form.addEventListener("change", atualizar);
  document.addEventListener("idioma", () => { status.textContent = ""; atualizar(); });

  document.querySelectorAll("[data-plano]").forEach((a) => a.addEventListener("click", () => {
    campo.plano.value = a.dataset.plano;
    campo.plano.dispatchEvent(new Event("change", { bubbles: true }));
  }));

  function copiaPorEmail() {
    const dados = { nome: campo.nome.value.trim(), whatsapp: campo.telefone.value.trim(), ramo: campo.ramo.value.trim(),
      pais: rotulo(campo.pais), objetivo: rotulo(campo.objetivo), plano: rotulo(campo.plano), idioma: window.idioma };
    const w3 = S.contato.web3formsChave;
    const url = w3 ? "https://api.web3forms.com/submit" : `https://formsubmit.co/ajax/${encodeURIComponent(S.contato.email)}`;
    const corpo = w3 ? { access_key: w3, subject: S.contato.assunto, from_name: S.nome, ...dados }
                     : { _subject: S.contato.assunto, _template: "table", _captcha: "false", ...dados };
    fetch(url, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(corpo) })
      .then((r) => { if (!r.ok) throw new Error(r.status); })
      .catch((e) => console.warn("A cópia por e-mail não foi enviada:", e)); // o WhatsApp é o canal principal
  }

  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    if (campo._honey.value) return;
    let primeiro = null;
    form.querySelectorAll("input[required]").forEach((c) => {
      const ok = c.type === "tel" ? c.value.replace(/\D/g, "").length >= 8 : c.value.trim().length > 1;
      c.closest(".campo").classList.toggle("erro", !ok);
      c.setAttribute("aria-invalid", String(!ok));
      if (!ok && !primeiro) primeiro = c;
    });
    if (primeiro) { status.textContent = f().erro; status.className = "form-status campo--inteiro falha"; primeiro.focus(); return; }
    const url = `https://wa.me/${S.whatsapp.numero}?text=${encodeURIComponent(mensagem())}`;
    const janela = window.open(url, "_blank");
    if (janela) janela.opener = null;
    copiaPorEmail();
    status.className = "form-status campo--inteiro ok";
    if (janela) { status.textContent = f().ok; return; }
    const a = Object.assign(document.createElement("a"), { href: url, target: "_blank", rel: "noopener", textContent: f().abrir });
    status.replaceChildren(f().bloq + " ", a);
  });
})();
