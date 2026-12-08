// Modo de demonstração: imita o servidor com dados fictícios, só neste navegador.
// Não é usado quando API_URL está preenchido em config.js.
if (!window.PORTAL.API_URL) window.DEMO = (() => {
  const dia = n => { const d = new Date(); d.setDate(d.getDate() - n); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const h = (n, descricao) => ({ data: dia(n), descricao });
  const doc = (id, nome, n) => ({ id, nome, data: dia(n), tamanho: 0 });
  const inicial = () => ({
    clientes: [
      { id: "C001", nome: "Maria Exemplo da Silva", contato: "(62) 90000-0001", situacao: "Ativo", chave: "DEMO2026" },
      { id: "C002", nome: "Fazenda Modelo Fictícia Ltda", contato: "(62) 90000-0002", situacao: "Ativo", chave: "MODELO2026" }
    ],
    processos: [
      { id: "P001", cliente: "C001", tipo: "Licença ambiental de irrigação", numero: "0001/2026", orgao: "Órgão estadual", municipio: "Uruaçu, GO", propriedade: "Fazenda Exemplo", status: "Em análise", visivel: "Sim", conferido: dia(1),
        historico: [h(12, "Processo distribuído para o analista do órgão ambiental."), h(31, "Estudos complementares entregues."), h(58, "Processo protocolado no órgão ambiental."), h(80, "Vistoria de campo feita pela equipe da JBB.")],
        docs: [doc("a1", "Protocolo de entrada.pdf", 58), doc("a2", "Relatório de campo.pdf", 78)] },
      { id: "P002", cliente: "C001", tipo: "Outorga de uso da água", numero: "0002/2026", orgao: "Órgão estadual", municipio: "Uruaçu, GO", propriedade: "Fazenda Exemplo", status: "Aguardando cliente", visivel: "Sim", conferido: dia(3),
        historico: [h(3, "Precisamos da matrícula atualizada do imóvel. Envie uma cópia para a JBB."), h(20, "Início do levantamento de documentos.")], docs: [doc("a3", "Lista de documentos.pdf", 20)] },
      { id: "P003", cliente: "C001", tipo: "Cadastro Ambiental Rural", numero: "0003/2025", orgao: "Órgão estadual", municipio: "Niquelândia, GO", propriedade: "Sítio Modelo", status: "Concluído", visivel: "Sim", conferido: dia(95),
        historico: [h(95, "Cadastro aprovado. O recibo está nos documentos."), h(190, "Cadastro enviado para análise.")], docs: [doc("a4", "Recibo do CAR.pdf", 95)] },
      { id: "P004", cliente: "C002", tipo: "Licença de operação", numero: "0004/2026", orgao: "Secretaria municipal", municipio: "Goianésia, GO", propriedade: "Fazenda Modelo", status: "Exigência em atendimento", visivel: "Sim", conferido: dia(24),
        historico: [h(24, "O órgão pediu a complementação do plano de resíduos."), h(70, "Processo protocolado.")], docs: [] }
    ]
  });
  const LUGAR = "portal-jbb-demo";
  let b;
  try { b = JSON.parse(localStorage.getItem(LUGAR)); } catch (e) {}
  b = b || inicial();
  const enviados = {};
  const salvar = () => { try { localStorage.setItem(LUGAR, JSON.stringify(b)); } catch (e) {} };
  const erro = (m, sessao) => { throw Object.assign(new Error(m), { sessao }); };
  const limpa = v => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const palavras = v => String(v || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(x => x && !["de", "da", "do", "das", "dos", "e"].includes(x));
  const proc = d => b.processos.find(p => p.id === d.processo) || erro("Registro não encontrado.");
  const prox = (l, c) => c + String(Math.max(0, ...l.map(x => +x.id.slice(1))) + 1).padStart(3, "0");
  const ver = ({ docs, ...p }) => p;
  const pdf = t => {
    t = t.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/[()\\]/g, "");
    const c = `BT /F1 20 Tf 60 760 Td (${t}) Tj 0 -34 Td /F1 13 Tf (Documento ficticio de demonstracao, sem validade.) Tj ET`;
    const o = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${c.length}>>stream\n${c}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
    let s = "%PDF-1.4\n"; const pos = o.map((x, i) => { const n = s.length; s += `${i + 1} 0 obj\n${x}\nendobj\n`; return n; }), x = s.length;
    return btoa(s + `xref\n0 6\n0000000000 65535 f \n${pos.map(n => String(n).padStart(10, "0") + " 00000 n \n").join("")}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  };
  const A = {
    entrar(d) {
      const c = b.clientes.find(x => x.chave && limpa(x.chave) === limpa(d.chave)), a = [...new Set(palavras(d.nome))], k = c && palavras(c.nome);
      if (!c || c.situacao !== "Ativo" || a.length < Math.min(2, k.length) || !a.every(x => k.includes(x))) erro("Nome ou chave não conferem. Confira os dados na mensagem que a JBB enviou.");
      return { token: c.id };
    },
    meus(d) {
      const c = b.clientes.find(x => x.id === d.token && x.situacao === "Ativo") || erro("Sua sessão terminou. Entre de novo.", true);
      return { nome: c.nome, processos: b.processos.filter(p => p.cliente === c.id && p.visivel === "Sim").map(ver) };
    },
    documentos: d => proc(d).docs,
    baixar(d) {
      const x = proc(d).docs.find(a => a.id === d.arquivo) || erro("Documento não encontrado.");
      return enviados[x.id] || { nome: x.nome.replace(/(\.\w+)?$/, ".pdf"), tipo: "application/pdf", base64: pdf(x.nome) };
    },
    equipeEntrar: d => limpa(d.senha) === "EQUIPEDEMO" ? { token: "equipe" } : erro("Senha incorreta."),
    equipeDados: () => ({ clientes: b.clientes.map(({ chave, ...c }) => ({ ...c, temChave: !!chave })), processos: b.processos.map(ver) }),
    salvarCliente(d) {
      let c = b.clientes.find(x => x.id === d.id);
      if (!c) b.clientes.push(c = { id: prox(b.clientes, "C") });
      Object.assign(c, { nome: d.nome, contato: d.contato, situacao: d.situacao || "Ativo" });
      return { id: c.id };
    },
    gerarChave(d) {
      const l = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", r = [...crypto.getRandomValues(new Uint8Array(10))].map(x => l[x % 31]).join("");
      return { chave: b.clientes.find(x => x.id === d.id).chave = r.slice(0, 5) + "-" + r.slice(5) };
    },
    salvarProcesso(d) {
      let p = b.processos.find(x => x.id === d.id);
      if (!p) b.processos.push(p = { id: prox(b.processos, "P"), cliente: d.cliente, historico: [], docs: [], conferido: dia(0) });
      for (const k of ["tipo", "numero", "orgao", "municipio", "propriedade", "status", "visivel"]) p[k] = d[k];
      return { id: p.id };
    },
    atualizar(d) {
      const p = proc(d);
      if (d.data > dia(0)) erro("Informe uma data de hoje ou anterior.");
      p.historico.unshift({ data: d.data, descricao: d.descricao }); p.historico.sort((x, y) => x.data < y.data ? 1 : x.data > y.data ? -1 : 0);
      p.status = d.status; p.conferido = dia(0);
    },
    conferir(d) { proc(d).conferido = dia(0); },
    enviar(d) { const id = "e" + Date.now(); enviados[id] = { nome: d.nome, tipo: d.tipo, base64: d.base64 }; proc(d).docs.unshift({ id, nome: d.nome, data: dia(0), tamanho: d.base64.length * .75 }); },
    remover(d) { const p = proc(d); p.docs = p.docs.filter(x => x.id !== d.arquivo); }
  };
  return {
    chamar: async (acao, d) => { await new Promise(r => setTimeout(r, 250)); const r = A[acao](d); salvar(); return r === undefined ? true : JSON.parse(JSON.stringify(r)); },
    reiniciar() { b = inicial(); salvar(); }
  };
})();
