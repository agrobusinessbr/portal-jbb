/**
 * Portal do Cliente JBB - servidor (Google Apps Script vinculado à planilha).
 * O portal nunca acessa a Planilha ou o Drive direto: tudo passa por aqui.
 * Permissões mínimas: só esta planilha e só as pastas e arquivos que o próprio portal criou no Drive.
 * As chaves ficam guardadas apenas como código embaralhado (HMAC), nunca em texto.
 */
var ABAS = {
  CLIENTES: ['ID', 'Nome', 'Contato', 'Situação', 'Chave (protegida)'],
  PROCESSOS: ['ID', 'ID Cliente', 'Tipo', 'Número', 'Órgão', 'Município', 'Propriedade', 'Status', 'Visível', 'Conferido em', 'Pasta Drive'],
  'HISTÓRICO': ['ID Processo', 'Data', 'Descrição']
};
var STATUS = ['Em preparação', 'Protocolado', 'Em análise', 'Vistoria agendada', 'Exigência em atendimento', 'Aguardando cliente', 'Concluído', 'Arquivado'];
var LIMITE_MB = 20;

/* ---------- Menu da planilha ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Portal JBB')
    .addItem('1. Instalar portal', 'instalar')
    .addSeparator()
    .addItem('Preparar linhas novas', 'prepararLinhas')
    .addItem('Gerar chave do cliente selecionado', 'gerarChaveSelecionado')
    .addSeparator()
    .addItem('Gerar nova senha da equipe', 'novaSenhaEquipe')
    .addToUi();
}

function instalar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), p = PropertiesService.getScriptProperties();
  ss.setSpreadsheetLocale('pt_BR');
  ss.setSpreadsheetTimeZone('America/Sao_Paulo');
  if (!p.getProperty('SEGREDO')) p.setProperty('SEGREDO', Utilities.getUuid() + Utilities.getUuid());
  if (!p.getProperty('PASTA')) p.setProperty('PASTA', novaPasta_('Portal JBB - Documentos dos clientes'));
  Object.keys(ABAS).forEach(function (nome) {
    if (ss.getSheetByName(nome)) return;
    var a = ss.insertSheet(nome), c = ABAS[nome];
    a.getRange(1, 1, 1, c.length).setValues([c]).setFontWeight('bold').setBackground('#004E1F').setFontColor('#FFFFFF');
    a.setFrozenRows(1);
    if (nome === 'PROCESSOS') {
      lista_(a, 8, STATUS); lista_(a, 9, ['Sim', 'Não']);
      a.getRange('J2:J').setNumberFormat('dd/MM/yyyy');
    }
    if (nome === 'CLIENTES') lista_(a, 4, ['Ativo', 'Inativo']);
    if (nome === 'HISTÓRICO') a.getRange('B2:B').setNumberFormat('dd/MM/yyyy');
  });
  if (!p.getProperty('EQUIPE')) novaSenhaEquipe();
  else SpreadsheetApp.getUi().alert('O portal já está instalado nesta planilha.');
}

function lista_(aba, coluna, itens) {
  aba.getRange(2, coluna, 900, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(itens, true).build());
}

function novaSenhaEquipe() {
  var senha = aleatoria_(15);
  PropertiesService.getScriptProperties().setProperty('EQUIPE', hmac_('equipe:' + limpar_(senha)));
  SpreadsheetApp.getUi().alert('Senha da equipe', 'Guarde agora, ela não será mostrada de novo:\n\n' + senha, SpreadsheetApp.getUi().ButtonSet.OK);
}

function prepararLinhas() {
  trancado_(function () {
    tabela_('CLIENTES').forEach(function (c) {
      if (c.ID || !c.Nome) return;
      c.ID = proximo_('CLIENTES', 'C'); c['Situação'] = c['Situação'] || 'Ativo'; gravar_('CLIENTES', c);
    });
    tabela_('PROCESSOS').forEach(function (p) {
      if (!p['ID Cliente'] || !p.Tipo || (p.ID && p['Pasta Drive'])) return;
      p.ID = p.ID || proximo_('PROCESSOS', 'P');
      p.Status = p.Status || STATUS[0]; p['Visível'] = p['Visível'] || 'Sim';
      p['Pasta Drive'] = p['Pasta Drive'] || criarPasta_(p); gravar_('PROCESSOS', p);
    });
  });
  SpreadsheetApp.getUi().alert('Linhas prontas. Cada processo novo já tem sua pasta no Drive.');
}

function gerarChaveSelecionado() {
  var ui = SpreadsheetApp.getUi(), aba = SpreadsheetApp.getActiveSheet(), linha = aba.getActiveRange().getRow();
  var c = aba.getName() === 'CLIENTES' && tabela_('CLIENTES').filter(function (x) { return x._linha === linha; })[0];
  if (!c || !c.Nome) return ui.alert('Selecione a linha de um cliente na aba CLIENTES.');
  var chave = trancado_(function () {
    if (!c.ID) { c.ID = proximo_('CLIENTES', 'C'); c['Situação'] = c['Situação'] || 'Ativo'; }
    return novaChave_(c);
  });
  ui.alert('Chave de ' + c.Nome, 'Envie ao cliente agora, ela não será mostrada de novo:\n\n' + chave, ui.ButtonSet.OK);
}

/* ---------- Entrada do portal ---------- */
function doGet() { return saida_({ ok: true, portal: 'JBB' }); }

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    var f = Object.prototype.hasOwnProperty.call(ACOES, d.acao) && ACOES[d.acao];
    if (!f) falha_('Ação desconhecida.');
    return saida_({ ok: true, dados: f(d) });
  } catch (x) {
    if (!x.portal) console.error(x);
    return saida_({ ok: false, sessao: !!x.sessao, erro: x.portal ? x.message : 'O sistema não conseguiu responder. Tente de novo em alguns minutos.' });
  }
}

function saida_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function falha_(msg, sessao) { var x = new Error(msg); x.portal = true; x.sessao = sessao; throw x; }

var ACOES = {
  entrar: function (d) {
    var h = hmac_('cliente:' + limpar_(d.chave));
    var c = tabela_('CLIENTES').filter(function (x) { return x['Chave (protegida)'] === h; })[0];
    if (!c || c['Situação'] !== 'Ativo' || !nomeConfere_(d.nome, c.Nome)) {
      Utilities.sleep(700);
      falha_('Nome ou chave não conferem. Confira os dados na mensagem que a JBB enviou.');
    }
    return { token: token_('c', c.ID, h) };
  },
  meus: function (d) {
    var c = sessao_(d.token, 'c');
    return { nome: c.Nome, processos: processos_(function (p) { return p['ID Cliente'] === c.ID && p['Visível'] === 'Sim'; }) };
  },
  documentos: function (d) {
    return arquivos_(permitido_(d)).map(function (f) {
      return { id: f.id, nome: f.name, data: iso_(new Date(f.createdTime)), tamanho: Number(f.size) || 0 };
    });
  },
  baixar: function (d) {
    var f = arquivo_(permitido_(d), d.arquivo);
    if (Number(f.size) > LIMITE_MB * 1048576) falha_('Este arquivo é grande demais para baixar pelo portal. Peça à JBB.');
    var r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(f.id) + '?alt=media', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
    return { nome: f.name, tipo: f.mimeType, base64: Utilities.base64Encode(r.getContent()) };
  },

  equipeEntrar: function (d) {
    var h = hmac_('equipe:' + limpar_(d.senha));
    if (h !== PropertiesService.getScriptProperties().getProperty('EQUIPE')) { Utilities.sleep(1500); falha_('Senha incorreta.'); }
    return { token: token_('e', 'equipe', h) };
  },
  equipeDados: function (d) {
    sessao_(d.token, 'e');
    return {
      planilha: planilha_().getUrl(),
      clientes: tabela_('CLIENTES').filter(function (c) { return c.ID; }).map(function (c) {
        return { id: c.ID, nome: String(c.Nome), contato: String(c.Contato), situacao: c['Situação'], temChave: !!c['Chave (protegida)'] };
      }),
      processos: processos_(function () { return true; })
    };
  },
  salvarCliente: function (d) {
    sessao_(d.token, 'e');
    return trancado_(function () {
      var c = d.id ? achar_('CLIENTES', d.id) : { ID: proximo_('CLIENTES', 'C') };
      c.Nome = texto_(d.nome, 'Informe o nome do cliente.');
      c.Contato = texto_(d.contato); c['Situação'] = d.situacao === 'Inativo' ? 'Inativo' : 'Ativo';
      gravar_('CLIENTES', c);
      return { id: c.ID };
    });
  },
  gerarChave: function (d) {
    sessao_(d.token, 'e');
    return trancado_(function () { return { chave: novaChave_(achar_('CLIENTES', d.id)) }; });
  },
  salvarProcesso: function (d) {
    sessao_(d.token, 'e');
    return trancado_(function () {
      var p = d.id ? achar_('PROCESSOS', d.id) : { ID: proximo_('PROCESSOS', 'P'), 'ID Cliente': achar_('CLIENTES', d.cliente).ID, 'Conferido em': hoje_() };
      p.Tipo = texto_(d.tipo, 'Informe o tipo do processo.');
      p['Número'] = texto_(d.numero); p['Órgão'] = texto_(d.orgao); p['Município'] = texto_(d.municipio); p.Propriedade = texto_(d.propriedade);
      p.Status = status_(d.status); p['Visível'] = d.visivel === 'Não' ? 'Não' : 'Sim';
      if (!p['Pasta Drive']) p['Pasta Drive'] = criarPasta_(p);
      gravar_('PROCESSOS', p);
      return { id: p.ID };
    });
  },
  atualizar: function (d) {
    sessao_(d.token, 'e');
    return trancado_(function () {
      var p = achar_('PROCESSOS', d.processo);
      if (!/^\d{4}-\d\d-\d\d$/.test(d.data) || d.data > iso_(hoje_())) falha_('Informe uma data de hoje ou anterior.');
      var desc = texto_(d.descricao, 'Escreva o que aconteceu no processo.');
      p.Status = status_(d.status); p['Conferido em'] = hoje_();
      gravar_('HISTÓRICO', { 'ID Processo': p.ID, Data: data_(d.data), 'Descrição': desc });
      gravar_('PROCESSOS', p);
      return true;
    });
  },
  conferir: function (d) {
    sessao_(d.token, 'e');
    return trancado_(function () { var p = achar_('PROCESSOS', d.processo); p['Conferido em'] = hoje_(); gravar_('PROCESSOS', p); return true; });
  },
  enviar: function (d) {
    sessao_(d.token, 'e');
    var bytes = Utilities.base64Decode(d.base64);
    if (bytes.length > LIMITE_MB * 1048576) falha_('O arquivo passa de ' + LIMITE_MB + ' MB.');
    var nome = texto_(d.nome, 'Arquivo sem nome.');
    Drive.Files.create({ name: nome, parents: [pasta_(achar_('PROCESSOS', d.processo))] }, Utilities.newBlob(bytes, d.tipo || 'application/octet-stream', nome), { fields: 'id' });
    return true;
  },
  remover: function (d) {
    sessao_(d.token, 'e');
    Drive.Files.update({ trashed: true }, arquivo_(achar_('PROCESSOS', d.processo), d.arquivo).id);
    return true;
  }
};

/* ---------- Segurança ---------- */
function hmac_(v) {
  var s = PropertiesService.getScriptProperties().getProperty('SEGREDO');
  if (!s) falha_('O portal ainda não foi instalado na planilha.');
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(v, s, Utilities.Charset.UTF_8));
}
function limpar_(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function aleatoria_(n) {
  var letras = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', r = '';
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid());
  for (var i = 0; i < n; i++) r += (i && i % 5 === 0 ? '-' : '') + letras[(b[i] + 256) % 256 % letras.length];
  return r;
}
function novaChave_(c) {
  var chave = aleatoria_(10);
  c['Chave (protegida)'] = hmac_('cliente:' + limpar_(chave));
  gravar_('CLIENTES', c);
  return chave;
}
// Sessão de 2 h (cliente) ou 8 h (equipe). Trocar a chave ou inativar o cliente derruba a sessão.
function token_(tipo, id, h) {
  var corpo = [tipo, id, Date.now() + (tipo === 'e' ? 8 : 2) * 3600000].join('|');
  return corpo + '|' + hmac_('sessao:' + corpo + ':' + h);
}
function sessao_(token, tipo) {
  var t = String(token || '').split('|'), fim = 'Sua sessão terminou. Entre de novo.';
  if (t.length !== 4 || (tipo && t[0] !== tipo) || Number(t[2]) < Date.now()) falha_(fim, true);
  var c = null, h;
  if (t[0] === 'e') h = PropertiesService.getScriptProperties().getProperty('EQUIPE');
  else {
    c = tabela_('CLIENTES').filter(function (x) { return x.ID === t[1]; })[0];
    if (!c || c['Situação'] !== 'Ativo') falha_(fim, true);
    h = c['Chave (protegida)'];
  }
  if (!h || hmac_('sessao:' + t.slice(0, 3).join('|') + ':' + h) !== t[3]) falha_(fim, true);
  return t[0] === 'e' ? null : c;
}
// Equipe vê tudo; cliente só os próprios processos visíveis.
function permitido_(d) {
  var c = sessao_(d.token), p = achar_('PROCESSOS', d.processo);
  if (c && (p['ID Cliente'] !== c.ID || p['Visível'] !== 'Sim')) falha_('Registro não encontrado.');
  return p;
}
function palavras_(v) {
  return String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z0-9]+/)
    .filter(function (x) { return x && ['de', 'da', 'do', 'das', 'dos', 'e'].indexOf(x) < 0; });
}
// Aceita nome sem acento ou abreviado, desde que traga ao menos dois nomes do cadastro.
function nomeConfere_(digitado, cadastro) {
  var a = palavras_(digitado), b = palavras_(cadastro);
  a = a.filter(function (x, i) { return a.indexOf(x) === i; });
  return a.length >= Math.min(2, b.length) && a.length > 0 && a.every(function (x) { return b.indexOf(x) >= 0; });
}

/* ---------- Planilha ---------- */
function planilha_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function tabela_(nome) {
  var area = planilha_().getSheetByName(nome).getDataRange(), v = area.getValues(), visto = area.getDisplayValues(), cab = ABAS[nome];
  return v.slice(1).map(function (l, i) {
    var o = { _linha: i + 2 };
    // só as colunas de data usam o valor bruto; o resto é lido como aparece na tela
    cab.forEach(function (c, j) { o[c] = c === 'Data' || c === 'Conferido em' ? l[j] : String(visto[i + 1][j] || '').trim(); });
    return o;
  });
}
function achar_(nome, id) {
  var o = id && tabela_(nome).filter(function (x) { return x.ID === id; })[0];
  return o || falha_('Registro não encontrado.');
}
function gravar_(nome, o) {
  var aba = planilha_().getSheetByName(nome), linha = o._linha;
  if (!linha) {
    // primeira linha livre (listas de opções não contam como conteúdo)
    linha = aba.getLastRow() + 1;
    if (linha > aba.getMaxRows()) aba.insertRowsAfter(aba.getMaxRows(), 50);
  }
  aba.getRange(linha, 1, 1, ABAS[nome].length).setValues([ABAS[nome].map(function (c) {
    var v = o[c] === undefined ? '' : o[c];
    // o apóstrofo impede que texto vire fórmula, data ou número
    return typeof v === 'string' && /^[=+\-@\d]/.test(v) ? "'" + v : v;
  })]);
  SpreadsheetApp.flush();
}
function proximo_(nome, letra) {
  var m = tabela_(nome).reduce(function (a, x) { return Math.max(a, Number(String(x.ID).replace(/\D/g, '')) || 0); }, 0);
  return letra + ('00' + (m + 1)).slice(-Math.max(3, String(m + 1).length));
}
function trancado_(f) {
  var l = LockService.getScriptLock(); l.waitLock(20000);
  try { return f(); } finally { l.releaseLock(); }
}
function texto_(v, obrigatorio) {
  v = String(v || '').trim().slice(0, 2000);
  return v || (obrigatorio ? falha_(obrigatorio) : '');
}
function status_(s) { return STATUS.indexOf(s) >= 0 ? s : falha_('Escolha a situação do processo.'); }
function iso_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, 'America/Sao_Paulo', 'yyyy-MM-dd');
  var m = String(v || '').match(/^(\d\d?)\/(\d\d?)\/(\d{4})/);
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
}
function data_(s) { return Utilities.parseDate(s, 'America/Sao_Paulo', 'yyyy-MM-dd'); }
function hoje_() { return data_(iso_(new Date())); }

function processos_(filtro) {
  var hist = {};
  tabela_('HISTÓRICO').forEach(function (h) {
    if (h['ID Processo'] && h['Descrição']) (hist[h['ID Processo']] = hist[h['ID Processo']] || []).push({ data: iso_(h.Data), descricao: String(h['Descrição']), n: h._linha });
  });
  return tabela_('PROCESSOS').filter(function (p) { return p.ID && filtro(p); }).map(function (p) {
    return {
      id: p.ID, cliente: p['ID Cliente'], tipo: String(p.Tipo), numero: String(p['Número']), orgao: String(p['Órgão']),
      municipio: String(p['Município']), propriedade: String(p.Propriedade), status: p.Status, visivel: p['Visível'],
      conferido: iso_(p['Conferido em']),
      historico: (hist[p.ID] || []).sort(function (a, b) { return a.data === b.data ? b.n - a.n : a.data < b.data ? 1 : -1; })
        .map(function (h) { return { data: h.data, descricao: h.descricao }; })
    };
  });
}

/* ---------- Drive (só o que o portal criou) ---------- */
function novaPasta_(nome, mae) {
  var f = { name: nome, mimeType: 'application/vnd.google-apps.folder' };
  if (mae) f.parents = [mae];
  return Drive.Files.create(f, null, { fields: 'id' }).id;
}
function criarPasta_(p) {
  return novaPasta_(achar_('CLIENTES', p['ID Cliente']).Nome + ' - ' + p.ID + ' - ' + p.Tipo, PropertiesService.getScriptProperties().getProperty('PASTA'));
}
function pasta_(p) { return p['Pasta Drive'] || falha_('Este processo ainda não tem pasta de documentos.'); }
function arquivos_(p) {
  var id = pasta_(p);
  if (!/^[\w-]+$/.test(id)) falha_('A pasta deste processo está incorreta na planilha.');
  return Drive.Files.list({
    q: "'" + id + "' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'",
    orderBy: 'createdTime desc', pageSize: 200, fields: 'files(id,name,mimeType,size,createdTime)'
  }).files || [];
}
// procura só dentro da pasta do processo
function arquivo_(p, id) {
  return arquivos_(p).filter(function (f) { return f.id === id; })[0] || falha_('Documento não encontrado.');
}
