(() => {
"use strict";
const CFG = window.PORTAL, DEMO = window.DEMO, LUGAR = DEMO ? "jbb-demo" : "jbb";
const $ = (s, e = document) => e.querySelector(s), app = $("#app"), janela = $("#janela");
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// Situações: com quem está a próxima ação e o que significa, em linguagem simples.
const SIT = {
  "Em preparação": ["Com a JBB", "Estamos reunindo os documentos e estudos para dar entrada no órgão ambiental."],
  "Protocolado": ["Com o órgão ambiental", "O pedido já foi entregue. Agora o órgão vai encaminhar para análise."],
  "Em análise": ["Com o órgão ambiental", "Um analista do órgão está avaliando o pedido. A JBB acompanha e avisa se pedirem algo."],
  "Vistoria agendada": ["Com o órgão ambiental", "O órgão vai visitar o local. Veja a data no histórico."],
  "Exigência em atendimento": ["Com a JBB", "O órgão pediu informações complementares e a JBB está preparando a resposta."],
  "Aguardando cliente": ["A próxima etapa é sua", "Precisamos de algo seu para continuar. Veja o pedido no histórico."],
  "Concluído": ["Finalizado", "O processo terminou. Baixe os documentos finais aqui no portal."],
  "Arquivado": ["Encerrado", "Este processo foi encerrado e não terá novas movimentações."]
};
const FIM = ["Concluído", "Arquivado"];
const quem = p => SIT[p.status] || ["", ""];

/* datas */
const dt = s => { const [a, m, d] = s.split("-"); return new Date(a, m - 1, d); };
const hojeISO = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const br = s => s ? dt(s).toLocaleDateString("pt-BR") : "Sem registro";
const dias = s => s ? Math.round((dt(hojeISO()) - dt(s)) / 864e5) : null;
const ha = s => { const n = dias(s); return n === null ? "" : n <= 0 ? "hoje" : n === 1 ? "ontem" : `há ${n} dias`; };
const ult = p => p.historico[0]?.data || "";
const tam = n => !n ? "" : n < 1048576 ? `, ${Math.ceil(n / 1024)} KB` : `, ${(n / 1048576).toFixed(1).replace(".", ",")} MB`;

/* sessão e servidor */
let S = null;
try { S = JSON.parse(sessionStorage.getItem(LUGAR)); } catch (e) {}
const guardar = v => { S = v; try { v ? sessionStorage.setItem(LUGAR, JSON.stringify(v)) : sessionStorage.removeItem(LUGAR); } catch (e) {} };
async function api(acao, d = {}) {
  d = { ...d, acao, token: S?.token };
  if (DEMO) return DEMO.chamar(acao, d);
  let r;
  try {
    // sem cabeçalho extra: o Apps Script não responde a verificações prévias do navegador
    r = await (await fetch(CFG.API_URL, { method: "POST", body: JSON.stringify(d) })).json();
  } catch (e) { throw new Error("Não foi possível conectar. Confira sua internet e tente de novo."); }
  if (!r.ok) throw Object.assign(new Error(r.erro), { sessao: r.sessao });
  return r.dados;
}
let relogio;
const avisar = t => { $("#aviso").textContent = t; clearTimeout(relogio); relogio = setTimeout(() => $("#aviso").textContent = "", 5000); };
function tratar(e) {
  if (e.sessao) { janela.close(); guardar(null); dados = null; rota(); }
  avisar(e.message);
}

/* telas */
let dados = null, sel = null, aba = "processos", filtro = "", vez = 0;
const ehEquipe = () => location.hash === "#equipe";

function telaEntrada() {
  const eq = ehEquipe();
  app.className = "";
  app.innerHTML = `<div class="entrada">
  <section class="capa"><img class="letra" src="letra-b.svg" alt=""><img class="marca" src="logo-clara.svg" alt="JBB Engenharia Ambiental">
    <div class="chamada"><h1>${eq ? "Painel da equipe" : "Veja como está o seu processo"}</h1></div></section>
  <section class="ficha"><form data-f="${eq ? "equipeEntrar" : "entrar"}">
    <h2>${eq ? "Entrar como equipe" : "Portal do cliente"}</h2>
    ${eq ? `<label>Senha da equipe<input name="senha" type="password" autocomplete="current-password" required></label>`
      : `<label>Nome completo<input name="nome" autocomplete="name" required></label>
    <label>Chave de acesso<input name="chave" autocomplete="off" autocapitalize="characters" spellcheck="false" required aria-describedby="dk"></label>
    <p class="dica" id="dk">A chave foi enviada pela JBB. Perdeu a sua? Peça uma nova ao escritório.</p>`}
    <p class="erro" role="alert"></p>
    <button class="b">${eq ? "Entrar" : "Consultar meus processos"}</button>
    ${DEMO ? `<div class="teste">Para testar, use ${eq ? "a senha <b>equipe-demo</b>" : "<b>Maria Exemplo da Silva</b> e a chave <b>DEMO-2026</b>"}.<br><button type="button" class="l" data-a="preencher">Preencher para mim</button></div>` : ""}
    <div class="pe"><a class="l" href="${eq ? "#" : "#equipe"}">${eq ? "Sou cliente" : "Sou da equipe JBB"}</a>${!eq && CFG.WHATSAPP ? `<a class="l" href="https://wa.me/${esc(CFG.WHATSAPP)}" target="_blank" rel="noopener">Falar com ${esc(CFG.CONTATO || "a JBB")}</a>` : ""}</div>
  </form></section></div>`;
}

const topo = nav => `<header class="topo"><div><img src="logo.svg" alt="JBB Engenharia Ambiental"><nav>${nav}<button class="l" data-a="sair">Sair</button></nav></div></header>`;
const linhaTempo = p => p.historico.length ? `<ol class="linha">${p.historico.map(h => `<li><time datetime="${esc(h.data)}">${br(h.data)}</time>${esc(h.descricao)}</li>`).join("")}</ol>` : `<p class="vazio">Nenhuma atualização registrada ainda.</p>`;

function telaCliente() {
  const ps = dados.processos.slice().sort((a, b) => FIM.includes(a.status) - FIM.includes(b.status) || (ult(a) < ult(b) ? 1 : -1));
  const p = ps.find(x => x.id === sel), v = p || ps[0];
  app.className = "";
  app.innerHTML = topo("") + `<main><div class="cab"><h1 tabindex="-1">Olá, ${esc(dados.nome)}</h1></div>
  ${!v ? `<p class="vazio">Ainda não há processos liberados para você. Assim que a JBB cadastrar, eles aparecem aqui.</p>` : `<div class="duas ${p ? "aberto" : ""}">
  <section class="lado"><ul class="lista" aria-label="Seus processos">${ps.map(x => `<li><button data-a="abrir" data-id="${esc(x.id)}" ${x === v ? 'aria-current="true"' : ""}><strong>${esc(x.tipo)}</strong><span>${esc(x.propriedade)}</span><span class="sit ${x.status === "Aguardando cliente" ? "vc" : ""}">${x.status === "Aguardando cliente" ? "Precisa de você" : esc(x.status)}</span><span>${ult(x) ? `Atualizado ${ha(ult(x))}` : "Sem atualizações"}</span></button></li>`).join("")}</ul></section>
  <article class="det"><button class="l voltar" data-a="voltar">Voltar para a lista</button>
    <h2>${esc(v.tipo)}</h2>
    <div class="quadro"><img src="letra-b.svg" alt=""><p class="agora">${v.status === "Aguardando cliente" ? "Precisa de você" : esc(v.status)}</p><p class="quem">${quem(v)[0]}</p><p>${quem(v)[1]}</p></div>
    <dl class="datas"><div><dt>Última atualização</dt><dd>${br(ult(v))}<small>${ha(ult(v))}</small></dd></div>
      ${v.conferido && !FIM.includes(v.status) ? `<div><dt>Conferido pela JBB</dt><dd>${br(v.conferido)}<small>${v.conferido > ult(v) ? "sem novidade desde a última atualização" : ha(v.conferido)}</small></dd></div>` : ""}</dl>
    <section><h2>Histórico</h2>${linhaTempo(v)}</section>
    <section><h2>Documentos</h2><div id="docs"></div></section>
    <section><h2>Dados do processo</h2><dl class="dados">${[["Número", v.numero], ["Órgão", v.orgao], ["Município", v.municipio], ["Propriedade", v.propriedade]].filter(x => x[1]).map(x => `<div><dt>${x[0]}</dt><dd>${esc(x[1])}</dd></div>`).join("")}</dl></section>
    ${CFG.WHATSAPP ? `<p><a class="b v" target="_blank" rel="noopener" href="https://wa.me/${esc(CFG.WHATSAPP)}">Falar com ${esc(CFG.CONTATO || "a JBB")}</a></p>` : ""}
  </article></div>`}</main>`;
  if (v) listarDocs(v.id, false);
}

async function listarDocs(id, eq) {
  const el = $("#docs"), n = ++vez;
  el.innerHTML = `<p class="vazio">Carregando documentos…</p>`;
  try {
    const l = await api("documentos", { processo: id });
    if (n !== vez || !el.isConnected) return;
    el.innerHTML = l.length ? `<ul class="docs">${l.map(d => `<li><div>${esc(d.nome)}<small>${br(d.data)}${tam(d.tamanho)}</small></div><button class="b v" data-a="baixar" data-id="${esc(id)}" data-doc="${esc(d.id)}" aria-label="Baixar ${esc(d.nome)}">Baixar</button>${eq ? `<button class="l" data-a="remover" data-id="${esc(id)}" data-doc="${esc(d.id)}" data-nome="${esc(d.nome)}" aria-label="Remover ${esc(d.nome)}">Remover</button>` : ""}</li>`).join("")}</ul>` : `<p class="vazio">Nenhum documento disponível ainda.</p>`;
  } catch (e) {
    if (n !== vez) return;
    if (e.sessao) return tratar(e);
    el.innerHTML = `<p class="erro">${esc(e.message)}</p>`;
  }
}

const opcoes = (l, v) => l.map(x => `<option${x === v ? " selected" : ""}>${esc(x)}</option>`).join("");
const cli = id => dados.clientes.find(c => c.id === id) || { nome: "Cliente não encontrado" };
const norm = v => String(v).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function telaEquipe() {
  const p = dados.processos.find(x => x.id === sel);
  app.className = "equipe";
  app.innerHTML = topo(["processos", "clientes"].map(x => `<button class="l" data-a="aba" data-id="${x}" ${aba === x ? 'aria-current="page"' : ""}>${x[0].toUpperCase() + x.slice(1)}</button>`).join("") + (dados.planilha ? `<a class="l" href="${esc(dados.planilha)}" target="_blank" rel="noopener">Planilha</a>` : DEMO ? `<button class="l" data-a="reiniciar">Reiniciar teste</button>` : "")) +
  `<main>${p ? fichaProcesso(p) : `<div class="cab"><h1 tabindex="-1">${aba === "processos" ? "Processos" : "Clientes"}</h1><button class="b" data-a="${aba === "processos" ? "novoProcesso" : "novoCliente"}">${aba === "processos" ? "Cadastrar processo" : "Cadastrar cliente"}</button></div>
  <label class="busca">Buscar<input id="busca" type="search" value="${esc(filtro)}" placeholder="${aba === "processos" ? "Cliente, número ou tipo" : "Nome do cliente"}"></label><div id="tabela"></div>`}</main>`;
  p ? listarDocs(p.id, true) : tabela();
}

function tabela() {
  const f = norm(filtro), el = $("#tabela");
  if (aba === "processos") {
    const l = dados.processos.filter(p => norm([p.tipo, p.numero, p.propriedade, cli(p.cliente).nome].join(" ")).includes(f))
      .sort((a, b) => FIM.includes(a.status) - FIM.includes(b.status) || (a.conferido < b.conferido ? -1 : a.conferido > b.conferido ? 1 : 0));
    el.innerHTML = l.length ? `<p class="dica">Os que estão há mais tempo sem conferência aparecem primeiro.</p><table><thead><tr><th>Processo</th><th>Cliente</th><th>Situação</th><th>Última atualização</th><th>Conferido</th></tr></thead><tbody>${l.map(p => `<tr><td><button class="l" data-a="abrir" data-id="${esc(p.id)}">${esc(p.tipo)}</button><small>${esc(p.numero)}${p.visivel === "Sim" ? "" : " (oculto do cliente)"}</small></td><td>${esc(cli(p.cliente).nome)}</td><td>${esc(p.status)}</td><td data-r="Última atualização">${br(ult(p))}</td><td data-r="Conferido"><span class="${!FIM.includes(p.status) && (dias(p.conferido) ?? 99) > 15 ? "tarde" : ""}">${ha(p.conferido) || "nunca"}</span></td></tr>`).join("")}</tbody></table>`
      : `<p class="vazio">${filtro ? "Nenhum processo encontrado com essa busca." : "Cadastre um cliente e depois o primeiro processo dele."}</p>`;
  } else {
    const l = dados.clientes.filter(c => norm(c.nome).includes(f)).sort((a, b) => a.nome.localeCompare(b.nome));
    el.innerHTML = l.length ? `<table><thead><tr><th>Cliente</th><th>Contato</th><th>Processos</th><th>Acesso</th><th></th></tr></thead><tbody>${l.map(c => `<tr><td><button class="l" data-a="editarCliente" data-id="${esc(c.id)}">${esc(c.nome)}</button></td><td>${esc(c.contato)}</td><td data-r="Processos">${dados.processos.filter(p => p.cliente === c.id).length}</td><td data-r="Acesso">${c.situacao !== "Ativo" ? "Bloqueado" : c.temChave ? "Liberado" : "Sem chave"}</td><td><button class="l" data-a="chave" data-id="${esc(c.id)}">${c.temChave ? "Trocar chave" : "Gerar chave"}</button></td></tr>`).join("")}</tbody></table>`
      : `<p class="vazio">${filtro ? "Nenhum cliente encontrado com essa busca." : "Cadastre o primeiro cliente para gerar a chave de acesso."}</p>`;
  }
}

const fichaProcesso = p => `<button class="l" data-a="voltar">Voltar para processos</button>
<div class="cab"><div><h1 tabindex="-1">${esc(p.tipo)}</h1><p>${esc(cli(p.cliente).nome)}${p.numero ? `, processo ${esc(p.numero)}` : ""}</p>${p.visivel === "Sim" ? "" : `<p class="tarde">Oculto do cliente</p>`}</div>
<div class="acoes"><button class="b v" data-a="conferir" data-id="${esc(p.id)}">Conferi hoje, sem novidade</button><button class="b v" data-a="editarProcesso" data-id="${esc(p.id)}">Editar dados</button></div></div>
<div class="painel"><div class="pilha"><section class="caixa"><h2>Registrar atualização</h2><form class="form" data-f="atualizar"><input type="hidden" name="processo" value="${esc(p.id)}">
<label>Data<input type="date" name="data" value="${hojeISO()}" max="${hojeISO()}" required></label><label>Situação<select name="status">${opcoes(Object.keys(SIT), p.status)}</select></label>
<label class="t">O que aconteceu<textarea name="descricao" required maxlength="2000" placeholder="Escreva como se explicasse ao cliente"></textarea></label><p class="erro t" role="alert"></p><button class="b t">Publicar para o cliente</button></form></section>
<section class="caixa"><h2>Documentos</h2><p class="dica">Tudo que estiver aqui pode ser baixado pelo cliente. Envie sempre por este painel: arquivo colocado direto no Drive não aparece no portal.</p><div id="docs"></div><label>Enviar documento, até 20 MB<input type="file" data-envio="${esc(p.id)}"></label></section></div>
<section class="caixa"><h2>Histórico</h2><p class="dica">Conferido pela última vez: ${br(p.conferido)}</p>${linhaTempo(p)}</section></div>`;

/* janelas */
function abrirJanela(html) { janela.innerHTML = html; janela.showModal(); }
const fechar = `<button type="button" class="b v" data-a="fechar">Cancelar</button>`;
const jCliente = (c = {}) => abrirJanela(`<h2 id="janela-titulo">${c.id ? "Editar cliente" : "Cadastrar cliente"}</h2><form class="form" data-f="salvarCliente"><input type="hidden" name="id" value="${esc(c.id)}">
<label class="t">Nome completo ou razão social<input name="nome" value="${esc(c.nome)}" required></label><label>Contato<input name="contato" value="${esc(c.contato)}"></label>
<label>Acesso ao portal<select name="situacao"><option value="Ativo">Liberado</option><option value="Inativo"${c.situacao === "Inativo" ? " selected" : ""}>Bloqueado</option></select></label>
<p class="erro t" role="alert"></p><div class="acoes t"><button class="b">${c.id ? "Salvar" : "Salvar e gerar chave"}</button>${fechar}</div></form>`);
const jProcesso = (p = {}) => abrirJanela(`<h2 id="janela-titulo">${p.id ? "Editar processo" : "Cadastrar processo"}</h2><form class="form" data-f="salvarProcesso"><input type="hidden" name="id" value="${esc(p.id)}">
${p.id ? "" : `<label class="t">Cliente<select name="cliente" required><option value="">Escolha</option>${dados.clientes.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join("")}</select></label>`}
<label class="t">Tipo de processo<input name="tipo" value="${esc(p.tipo)}" required placeholder="Ex.: Licença de operação"></label>
<label>Número<input name="numero" value="${esc(p.numero)}"></label><label>Órgão<input name="orgao" value="${esc(p.orgao)}"></label>
<label>Município<input name="municipio" value="${esc(p.municipio)}"></label><label>Propriedade<input name="propriedade" value="${esc(p.propriedade)}"></label>
<label>Situação<select name="status">${opcoes(Object.keys(SIT), p.status)}</select></label><label>Cliente pode ver<select name="visivel">${opcoes(["Sim", "Não"], p.visivel)}</select></label>
<p class="erro t" role="alert"></p><div class="acoes t"><button class="b">Salvar</button>${fechar}</div></form>`);
const confirmar = (titulo, texto, botao, a, ds) => abrirJanela(`<h2 id="janela-titulo">${titulo}</h2><p>${texto}</p><br><div class="acoes"><button class="b" data-a="${a}" ${Object.entries(ds).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")}>${botao}</button>${fechar}</div>`);
async function gerar(id) {
  const { chave } = await api("gerarChave", { id }), c = cli(id), url = location.href.split("#")[0];
  const msg = `Olá! Agora você acompanha seus processos pelo portal da JBB Engenharia Ambiental.\n\nEndereço: ${url}\nNome: ${c.nome}\nChave de acesso: ${chave}\n\nGuarde esta chave, ela é só sua.`;
  if (janela.open) janela.close();
  abrirJanela(`<h2 id="janela-titulo">Chave de ${esc(c.nome)}</h2><p>Envie agora. Por segurança, ela não será mostrada de novo.</p><p class="chave">${esc(chave)}</p><label>Mensagem pronta para o cliente<textarea id="msg" rows="9" readonly>${esc(msg)}</textarea></label><br><div class="acoes"><button class="b" data-a="copiar">Copiar mensagem</button><button class="b v" data-a="fechar">Fechar</button></div>`);
}

/* ações */
async function carregar() {
  app.innerHTML = `<main><p class="vazio" role="status">Carregando processos…</p></main>`;
  try { dados = await api(S.tipo === "equipe" ? "equipeDados" : "meus"); desenhar(); }
  catch (e) {
    if (e.sessao) return tratar(e);
    app.innerHTML = `<main><p class="erro">${esc(e.message)}</p><br><div class="acoes"><button class="b" data-a="recarregar">Tentar de novo</button><button class="b v" data-a="sair">Sair</button></div></main>`;
  }
}
const recarregar = async () => { dados = await api("equipeDados"); desenhar(); };
const desenhar = () => S.tipo === "equipe" ? telaEquipe() : telaCliente();
const ir = id => { sel = id; desenhar(); scrollTo(0, 0); $("h1")?.focus({ preventScroll: true }); };
function rota() {
  if (S && (S.tipo === "equipe") !== ehEquipe()) { guardar(null); dados = null; }
  sel = null;
  S ? carregar() : telaEntrada();
}

const ACAO = {
  preencher() { const f = $("form"); if (ehEquipe()) f.senha.value = "equipe-demo"; else { f.nome.value = "Maria Exemplo da Silva"; f.chave.value = "DEMO-2026"; } },
  sair() { guardar(null); dados = null; filtro = ""; sel = null; telaEntrada(); },
  recarregar: carregar,
  abrir: d => ir(d.id), voltar: () => ir(null),
  aba(d) { aba = d.id; filtro = ""; ir(null); },
  fechar: () => janela.close(),
  novoCliente: () => jCliente(), editarCliente: d => jCliente(cli(d.id)),
  novoProcesso: () => dados.clientes.length ? jProcesso() : avisar("Cadastre primeiro o cliente."),
  editarProcesso: d => jProcesso(dados.processos.find(p => p.id === d.id)),
  async chave(d) {
    if (cli(d.id).temChave && !d.sim) return confirmar("Trocar a chave?", `A chave atual de ${esc(cli(d.id).nome)} deixa de funcionar.`, "Trocar chave", "chave", { id: d.id, sim: 1 });
    await gerar(d.id); await recarregar();
  },
  async copiar() { const m = $("#msg"); try { await navigator.clipboard.writeText(m.value); avisar("Mensagem copiada."); } catch (e) { m.select(); avisar("Selecione e copie a mensagem."); } },
  async conferir(d) { await api("conferir", { processo: d.id }); await recarregar(); avisar("Conferência registrada. O cliente já vê a data de hoje."); },
  async baixar(d) {
    const r = await api("baixar", { processo: d.id, arquivo: d.doc });
    const a = document.createElement("a"), u = URL.createObjectURL(new Blob([Uint8Array.from(atob(r.base64), c => c.charCodeAt(0))], { type: r.tipo }));
    a.href = u; a.download = r.nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  },
  async remover(d) {
    if (!d.sim) return confirmar("Remover documento?", `${esc(d.nome)} sai do portal${DEMO ? "" : " e vai para a lixeira do Drive"}.`, "Remover", "remover", { id: d.id, doc: d.doc, sim: 1 });
    await api("remover", { processo: d.id, arquivo: d.doc }); janela.close(); listarDocs(d.id, true); avisar("Documento removido.");
  },
  async reiniciar() { DEMO.reiniciar(); await recarregar(); avisar("Dados de teste restaurados."); }
};
const FORM = {
  async entrar(d) { guardar({ tipo: "cliente", ...await api("entrar", d) }); await carregar(); },
  async equipeEntrar(d) { guardar({ tipo: "equipe", ...await api("equipeEntrar", d) }); await carregar(); },
  async salvarCliente(d) { const r = await api("salvarCliente", d); await recarregar(); if (d.id) { janela.close(); avisar("Cliente salvo."); } else { await gerar(r.id); await recarregar(); } },
  async salvarProcesso(d) { const r = await api("salvarProcesso", d); sel = r.id; await recarregar(); janela.close(); avisar("Processo salvo."); },
  async atualizar(d) { await api("atualizar", d); await recarregar(); avisar("Atualização publicada para o cliente."); }
};

document.addEventListener("click", async ev => {
  const b = ev.target.closest("[data-a]"); if (!b) return;
  b.disabled = true;
  try { await ACAO[b.dataset.a]({ ...b.dataset }); } catch (e) { tratar(e); } finally { b.disabled = false; }
});
document.addEventListener("submit", async ev => {
  ev.preventDefault();
  const f = ev.target, b = $("button.b:not([type=button])", f), t = b.textContent, err = $(".erro", f);
  err.textContent = ""; b.disabled = true; b.textContent = "Aguarde…";
  try { await FORM[f.dataset.f](Object.fromEntries(new FormData(f))); }
  catch (e) { e.sessao ? tratar(e) : err.textContent = e.message; }
  finally { b.disabled = false; b.textContent = t; }
});
document.addEventListener("input", ev => { if (ev.target.id === "busca") { filtro = ev.target.value; tabela(); } });
document.addEventListener("change", async ev => {
  const i = ev.target, a = i.files?.[0], processo = i.dataset.envio;
  if (!processo || !a) return;
  if (a.size > 20 * 1048576) { i.value = ""; return avisar("O arquivo passa de 20 MB."); }
  i.disabled = true; avisar("Enviando documento…");
  try {
    const base64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1] || ""); r.onerror = () => no(new Error("Não foi possível ler o arquivo.")); r.readAsDataURL(a); });
    await api("enviar", { processo, nome: a.name, tipo: a.type, base64 });
    avisar("Documento disponível para o cliente."); if (sel === processo) listarDocs(processo, true);
  } catch (e) { tratar(e); } finally { i.disabled = false; i.value = ""; }
});
addEventListener("hashchange", rota);
$("#faixa").hidden = !DEMO;
rota();
})();
