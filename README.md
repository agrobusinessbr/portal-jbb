# Portal do Cliente JBB Engenharia Ambiental

![Portal do Cliente JBB](thumb.jpg)

Acompanhe seu processo ambiental pelo celular: situação, histórico e documentos em um só lugar.

**Acesse:** https://agrobusinessbr.github.io/portal-jbb/

O cliente entra com nome e chave de acesso e vê a situação, o histórico e os documentos dos seus processos.

- **Cliente:** página inicial
- **Equipe:** página inicial com `#equipe` no fim do endereço

## Modo de demonstração

O portal publicado está ligado à planilha do piloto. Se `API_URL` ficar vazio em `config.js`, ele usa dados fictícios, guardados só no navegador de quem testa.

| Acesso | Dados |
|---|---|
| Cliente | Maria Exemplo da Silva, chave `DEMO-2026` |
| Equipe | senha `equipe-demo` |

## Ligar à Planilha e ao Drive

1. Na conta Google do escritório, crie uma planilha e abra **Extensões > Apps Script**.
2. Cole o conteúdo de `Codigo.gs`. Em **Configurações do projeto**, marque para mostrar o `appsscript.json` e cole o conteúdo do arquivo de mesmo nome. Salve.
3. Recarregue a planilha e clique em **Portal JBB > 1. Instalar portal**. Autorize e guarde a senha da equipe que aparecer.
4. No Apps Script, clique em **Implantar > Nova implantação > App da Web**. Executar como: **Eu**. Quem pode acessar: **Qualquer pessoa**.
5. Copie o endereço que termina em `/exec` para `API_URL` em `config.js`.

## Dia a dia

A equipe pode usar o painel ou a planilha:

- **Cliente novo na planilha:** preencha o nome em CLIENTES, selecione a linha e use **Portal JBB > Gerar chave do cliente selecionado**.
- **Processo novo na planilha:** preencha ID Cliente e Tipo em PROCESSOS e use **Portal JBB > Preparar linhas novas**. A pasta no Drive é criada sozinha.
- **Atualização:** acrescente uma linha em HISTÓRICO com ID do processo, data e descrição.
- **Documento:** envie pelo painel da equipe. O arquivo fica guardado na pasta do processo, mas o que for colocado direto no Drive não aparece no portal.

## Segurança

- O portal só tem permissão para esta planilha e para as pastas e arquivos que ele mesmo cria no Drive. Não enxerga o resto da conta.
- Não compartilhe a planilha nem as pastas por link público. O portal entrega os arquivos sem isso.
- Não coloque dados de clientes, senhas ou chaves neste repositório: ele é público.
- As chaves são aleatórias e guardadas embaralhadas. Se o cliente perder a dele, gere outra.
- Bloquear o cliente ou trocar a chave encerra o acesso na hora.

Fonte Montserrat, licença SIL Open Font License 1.1.
