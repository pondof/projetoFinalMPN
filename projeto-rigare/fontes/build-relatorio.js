// Gera o relatório de descoberta de processos da Rigare em .docx.
// Uso: node build-relatorio.js <saida.docx> <img_contato.png> <img_p1.png> <img_p2.png>
// Todas as páginas ficam em retrato: o Pages não aceita seções em paisagem e as converte
// em retrato, espremendo os diagramas. Por isso cada diagrama entra girado 90° (sentido
// anti-horário, com o topo voltado para a margem esquerda) e ocupa a página inteira.
// A rotação usa o sips do macOS.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  AlignmentType, HeadingLevel, WidthType, ShadingType, BorderStyle,
  LevelFormat, Header, Footer, PageNumber, PageBreak, TableLayoutType,
} = require('docx');

const [OUT, IMG_CONTATO, IMG_P1, IMG_P2] = process.argv.slice(2);
const FONT = 'Arial';
const A4 = { width: 11906, height: 16838 };
const PORTRAIT_MARGIN = { top: 1701, left: 1701, right: 1134, bottom: 1134 };
const CW = A4.width - PORTRAIT_MARGIN.left - PORTRAIT_MARGIN.right; // 9071 DXA
// Área para um diagrama girado, em px de 96 dpi: largura útil da página (9071 DXA = 604 px)
// por 22 cm de altura, o que deixa espaço para o título da seção, a legenda e a fonte.
const FIG_MAX_W = Math.floor(CW / 15);
const FIG_MAX_H = 830;
const HEAD_FILL = 'DDE8E0';

// ---------- texto com **negrito**
function runs(text, opts = {}) {
  return text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map(seg =>
    seg.startsWith('**')
      ? new TextRun({ text: seg.slice(2, -2), bold: true, font: FONT, ...opts })
      : new TextRun({ text: seg, font: FONT, ...opts }));
}
const P = (text, o = {}) => new Paragraph({ children: runs(text, o.run), spacing: { after: 120, line: 288 }, alignment: o.align || AlignmentType.JUSTIFIED, ...o.para });
const H1 = t => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: t, font: FONT })] });
const H2 = t => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: t, font: FONT })] });
const bullet = (t, level = 0) => new Paragraph({ numbering: { reference: 'bullets', level }, children: runs(t), spacing: { after: 80, line: 276 }, alignment: AlignmentType.JUSTIFIED });
let numInstance = 0;
function numbered(items) {
  numInstance += 1;
  const inst = numInstance;
  const out = [];
  for (const it of items) {
    if (Array.isArray(it)) {
      for (const sub of it) out.push(new Paragraph({ numbering: { reference: 'steps', level: 1, instance: inst }, children: runs(sub), spacing: { after: 60, line: 276 }, alignment: AlignmentType.JUSTIFIED }));
    } else {
      out.push(new Paragraph({ numbering: { reference: 'steps', level: 0, instance: inst }, children: runs(it), spacing: { after: 80, line: 276 }, alignment: AlignmentType.JUSTIFIED }));
    }
  }
  return out;
}
const caption = t => new Paragraph({ children: runs(t, { size: 18, bold: false }), alignment: AlignmentType.CENTER, spacing: { before: 60, after: 60 }, keepNext: true });
const source = t => new Paragraph({ children: runs(t, { size: 18, italics: true }), alignment: AlignmentType.CENTER, spacing: { after: 200 } });

const border = { style: BorderStyle.SINGLE, size: 4, color: 'A6B4AA' };
const borders = { top: border, bottom: border, left: border, right: border };
function table(headers, rows, widths, total = CW) {
  const sum = widths.reduce((a, b) => a + b, 0);
  const w = widths.map(x => Math.round(x * total / sum));
  w[w.length - 1] += total - w.reduce((a, b) => a + b, 0);
  const cell = (text, i, head) => new TableCell({
    borders, width: { size: w[i], type: WidthType.DXA },
    shading: head ? { fill: HEAD_FILL, type: ShadingType.CLEAR, color: 'auto' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: String(text).split('\n').map(line => new Paragraph({ children: runs(line, { size: 19, bold: head ? true : undefined }), spacing: { after: 40, line: 252 } })),
  });
  return new Table({
    width: { size: total, type: WidthType.DXA }, columnWidths: w, layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: headers.map((h, i) => cell(h, i, true)) }),
      ...rows.map(r => new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, i, false)) })),
    ],
  });
}
const spacer = () => new Paragraph({ children: [], spacing: { after: 120 } });
function image(path, wpx, hpx) {
  return new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 },
    children: [new ImageRun({ type: 'png', data: fs.readFileSync(path), transformation: { width: wpx, height: hpx } })] });
}
function pngSize(path) {
  const b = fs.readFileSync(path);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
function fit(path, maxW, maxH) {
  const { w, h } = pngSize(path);
  const s = Math.min(maxW / w, maxH / h);
  return [Math.round(w * s), Math.round(h * s)];
}
// Gira o PNG 90° no sentido anti-horário (sips -r gira no sentido horário, daí 270).
function rotated(src) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rigare-')), path.basename(src));
  execFileSync('sips', ['-r', '270', src, '--out', out], { stdio: 'ignore' });
  return out;
}

// ---------- cabeçalho e rodapé
const header = () => ({ default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT,
  children: [new TextRun({ text: 'DIM0520 · Descoberta e modelagem de processos: Rigare', font: FONT, size: 16, color: '6B7A70' })] })] }) });
const footer = () => ({ default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
  children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 18, color: '6B7A70' })] })] }) });
const portrait = { page: { size: A4, margin: PORTRAIT_MARGIN } };

// =====================================================================
// CAPA
const cover = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new TextRun({ text: 'UNIVERSIDADE FEDERAL DO RIO GRANDE DO NORTE', font: FONT, bold: true, size: 24 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new TextRun({ text: 'DIM0520 – Modelagem de Processos de Negócio', font: FONT, size: 22 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 2400 }, children: [new TextRun({ text: 'Prof. Eduardo Aranha', font: FONT, size: 22 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: [new TextRun({ text: 'Descoberta e modelagem do processo de pedidos de orçamento da Rigare Soluções em Irrigação', font: FONT, bold: true, size: 36 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 2600 }, children: [new TextRun({ text: 'Relatório do projeto: métodos de descoberta (2ª unidade) e modelagem em BPMN (3ª unidade)', font: FONT, size: 24, color: '3D4A42' })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new TextRun({ text: 'Aluno: [nome completo]', font: FONT, size: 22 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 2200 }, children: [new TextRun({ text: 'Matrícula: [número]', font: FONT, size: 22 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Natal, dezembro de 2026', font: FONT, size: 22 })] }),
];

// =====================================================================
// 1. INTRODUÇÃO
const s1 = [
  H1('1. Introdução'),
  P('A Rigare Soluções em Irrigação é uma empresa de Natal/RN que projeta, vende, instala e mantém sistemas de irrigação. Segundo o site da empresa, ela oferece oito serviços (projetos de irrigação, venda de equipamentos, aluguel de máquinas, montagem, manutenção, consultoria agronômica, topografia e automação) para condomínios e áreas comerciais, produtores rurais, campos esportivos e paredes verdes.'),
  P('O autor prepara para a empresa um projeto de site novo com captação de pedidos de orçamento. Antes de propor mudanças, foi preciso entender como um pedido de orçamento chega à Rigare e o que acontece com ele até virar, ou não, um contrato. Este relatório documenta essa descoberta, feita com os métodos do capítulo 5, e os modelos BPMN resultantes.'),
  P('No ciclo de vida do BPM, o trabalho cobre a descoberta do processo, que produz o modelo AS-IS, e antecipa o redesenho, com um modelo TO-BE da entrada de pedidos pelo site. O TO-BE não é resultado da descoberta em si: ele vem dos documentos do projeto e mostra para onde a descoberta aponta.'),
  caption('Tabela 1 – Processos modelados'),
  table(['Nº', 'Processo', 'Situação', 'Arquivos'], [
    ['1', 'Atendimento a pedido de orçamento', 'AS-IS (como acontece hoje)', 'processo-1-atendimento-orcamento-asis.bpmn e .png'],
    ['2', 'Captação de pedido de orçamento pelo site', 'TO-BE (proposto)', 'processo-2-captacao-orcamento-site-tobe.bpmn e .png'],
  ], [6, 34, 22, 38]),
  spacer(),
  P('**Por que este processo.** Entre os processos da Rigare, o atendimento a pedidos de orçamento foi escolhido por três motivos: é a porta de entrada da receita, é o ponto em que o site interfere no negócio e é o processo sobre o qual havia evidências disponíveis antes da entrevista. Execução de obras, compras e manutenção periódica ficaram fora do escopo.'),
];

// =====================================================================
// 2. CONFIGURAÇÃO
const s2 = [
  H1('2. Configuração da descoberta'),
  P('O capítulo 5 divide a descoberta em quatro tarefas: definir a configuração, reunir informações, conduzir a modelagem e garantir a qualidade do modelo. Esta seção trata da primeira. As seções 3 a 7 tratam das outras três.'),
  caption('Tabela 2 – Papéis na descoberta'),
  table(['Papel', 'Quem', 'Participação'], [
    ['Analista de processos', 'O autor', 'Coleta das informações, análise e modelagem'],
    ['Dono do processo', 'Proprietário da Rigare', 'Valida os modelos e decide sobre as mudanças'],
    ['Especialistas no domínio', 'Proprietário e as pessoas que atendem os pedidos e elaboram os orçamentos', 'Fonte das respostas na entrevista. Nomes e papéis serão confirmados na pergunta 5 do roteiro'],
  ], [24, 36, 40]),
  spacer(),
  P('**Perspectiva.** Os modelos adotam a perspectiva da Rigare, que executa o processo, assim como o exemplo do capítulo adota a do vendedor. O cliente aparece como participante externo, em um pool fechado (caixa-preta), ligado à Rigare por fluxos de mensagem.'),
  P('**Relação com a empresa.** A Rigare é uma empresa familiar, e o proprietário é parente do autor. Isso facilita o acesso, mas aumenta o risco de respostas de cortesia. Por isso o roteiro de entrevista pede casos reais e números, e as frases do entrevistado são anotadas literalmente.'),
  caption('Tabela 3 – Desafios da descoberta previstos para a Rigare'),
  table(['Desafio (cap. 5)', 'Como aparece na Rigare', 'Como foi tratado'], [
    ['Conhecimento fragmentado', 'Quem atende o telefone pode não saber como o orçamento é calculado, e quem calcula pode não saber como o pedido chegou', 'Duas raias separadas no modelo e entrevista com mais de uma pessoa, se houver'],
    ['Pensamento em nível de instância', '“Cada obra é diferente”: um campo de futebol e um pivô central parecem não ter nada em comum', 'Perguntar pelo último pedido real e depois abstrair os passos comuns. O que varia entre os casos ficou em um gateway (visita técnica)'],
    ['Desconhecimento da notação', 'O proprietário não conhece BPMN', 'Validar o modelo lendo o fluxo em linguagem natural (seções 5.4 e 6.4), sem exigir a leitura do diagrama'],
  ], [24, 38, 38]),
  spacer(),
];

// =====================================================================
// 3. MÉTODOS
const s3 = [
  H1('3. Reunir informações: métodos de descoberta'),
  H2('3.1 Escolha dos métodos'),
  P('O capítulo apresenta três famílias de métodos: os baseados em evidências (análise de documentos, observação e descoberta automatizada), os baseados em entrevista e os baseados em workshop. A recomendação é escolher um ou mais, de acordo com o contexto e o orçamento. A Tabela 4 resume a decisão para a Rigare.'),
  caption('Tabela 4 – Métodos de descoberta considerados'),
  table(['Método', 'Situação', 'Justificativa'], [
    ['Análise de documentos', '**Usado**', 'O site, as medições e os documentos do projeto estavam disponíveis sem depender do tempo do proprietário'],
    ['Observação com papel ativo (como cliente)', '**Usado**', 'O analista pode percorrer o caminho do cliente no site sem interferir na rotina da empresa'],
    ['Observação com papel passivo', 'Não usado', 'Exigiria acompanhar a equipe enquanto atende ligações, o que é intrusivo e depende de pedidos chegarem naquele momento. Fica como opção depois da entrevista'],
    ['Descoberta automatizada', 'Não aplicável', 'Não há sistema que registre os pedidos. Eles chegam por telefone, WhatsApp e e-mail, sem identificador do caso, nome da atividade e data e hora, que são os requisitos mínimos de um registro de eventos'],
    ['Entrevista', 'Preparada, ainda não realizada', 'O roteiro está pronto (seção 3.4), mas a reunião com o proprietário não aconteceu até a entrega deste relatório. O roteiro passa a ser o plano de validação das hipóteses'],
    ['Workshop', 'Não usado', 'A empresa é pequena e tem poucos especialistas. Uma reunião de validação com o proprietário e quem atende os pedidos produz o mesmo entendimento compartilhado, com menos custo'],
  ], [26, 18, 56]),
  spacer(),
  P('A combinação escolhida tem um custo conhecido. No quadro de pontos fortes e fracos do capítulo, os métodos baseados em evidências têm objetividade alta, mas riqueza média e retorno lento. Eles mostram com segurança o que o cliente encontra, mas não o que acontece dentro da empresa. Por isso o modelo AS-IS separa o que foi observado do que é hipótese (seção 3.5), e a entrevista entra como o método de maior riqueza para fechar essa lacuna.'),

  H2('3.2 Análise de documentos'),
  P('Os documentos foram reunidos em 4 e 5 de novembro de 2026. Como o capítulo alerta, nenhum deles foi escrito para descrever processos: o site é material comercial de 2016, e os documentos do projeto descrevem um cenário desejado (o “cenário ideal” citado no capítulo). Foi preciso abstrair o que interessa ao processo e anotar as limitações de cada fonte.'),
  caption('Tabela 5 – Documentos analisados'),
  table(['Nº', 'Documento', 'O que forneceu ao modelo', 'Limitação'], [
    ['D1', 'Site rigare.com.br: 12 páginas, entre elas início, serviços, públicos, portfólio, quem somos e contato (04/11/2026)', 'Os oito serviços e os públicos, que definem os tipos de pedido; os canais de contato; um engenheiro agrônomo apresentado como responsável técnico; projetos descritos pela área irrigada e pelos equipamentos, sinal de que o orçamento depende de levantamento da área', 'Conteúdo comercial sem atualização desde 2016; não descreve como o pedido é tratado'],
    ['D2', 'Medições do site: PageSpeed Insights (05/11/2026) e estatísticas do Jetpack', 'O site não tem Google Analytics nem medição de cliques em telefone ou e-mail. Não há dados sobre quantos pedidos ele gera', 'Mede o site, não o atendimento'],
    ['D3', 'Perfil da Empresa no Google (nota 4,7)', 'Segunda porta de entrada do cliente, com telefone e endereço', 'Não se sabe quem controla o perfil nem quantos contatos ele gera'],
    ['D4', 'Plano de melhoria do site e proposta comercial (rascunho)', 'Requisitos do cenário desejado: formulário curto, registro com a página de origem, alerta à equipe, confirmação ao cliente, lembrete de pedido sem resposta e tratamento de falhas', 'Escritos pelo autor e ainda não aprovados pela Rigare'],
    ['D5', 'Protótipo de telas (5 telas de celular)', 'Sequência do cliente no TO-BE: início, página de serviço, formulário com escolha da área, confirmação e aviso recebido pela equipe', 'Protótipo com dados fictícios'],
    ['D6', 'Fluxo do n8n “Rigare – Alerta de novo lead”, exportado em JSON', 'Gatilho por webhook, verificação de nome e WhatsApp, alerta por e-mail e três respostas: sucesso, dados inválidos e falha no alerta. É a base dos eventos de erro do TO-BE', 'Versão de teste, ainda sem banco de dados nem lembrete'],
    ['D7', 'Exemplos de automações (1 página)', 'Lembrete de resposta, que exige marcar o pedido como respondido; origem do pedido; resumo mensal; retorno de proposta', 'Lista de ideias para escolher com o cliente, não um escopo'],
  ], [6, 24, 44, 26]),
  spacer(),
  P('**Achados da análise de documentos:**', { para: { keepNext: true } }),
  bullet('O pedido pode chegar por cinco endereços diferentes: um telefone fixo, dois celulares e dois e-mails (a página inicial mostra atendimento@ e a de contato mostra contato@).'),
  bullet('Nenhum documento registra pedidos. Sem registro, não há como saber quantos pedidos chegam, de onde vêm e quanto tempo esperam.'),
  bullet('Os serviços se dividem entre os que exigem ir ao local (projeto, montagem, automação, topografia e manutenção) e os que podem ser orçados à distância, como a venda de equipamentos. Isso sugeriu o gateway de visita técnica.'),
  bullet('A existência de um responsável técnico separa o papel de quem atende do papel de quem elabora o projeto.'),

  H2('3.3 Observação no papel de cliente'),
  P('Na observação com papel ativo, o analista desempenha um papel no processo. Em 4 de novembro de 2026, o autor fez o papel de alguém que procura irrigação em Natal e quer pedir um orçamento pelo celular. Fez três buscas no Google pelo celular, abriu o site, procurou como pedir orçamento e chegou à página de contato. Cada tela foi registrada em captura no formato de celular. A Tabela 6 mostra o que foi encontrado em cada passo.'),
  caption('Tabela 6 – O caminho do cliente até o pedido de orçamento'),
  table(['Passo', 'O que o cliente encontra', 'Consequência para o processo'], [
    ['1. Busca no Google', 'O site aparece em primeiro lugar nas buscas pelo nome da empresa e por “soluções em irrigação natal rn”, e abaixo do primeiro lugar em “irrigação natal rn”, a busca mais genérica', 'Quem já conhece a empresa a encontra. Quem procura apenas o serviço tem menos chance de chegar a ela'],
    ['2. Primeira tela', 'A frase “O verde traz mais vida para o ambiente”, sem citar serviço, cidade ou botão de orçamento', 'O cliente precisa procurar sozinho o caminho até o contato'],
    ['3. Pedir orçamento', 'Não há formulário nem botão de WhatsApp em nenhuma das páginas', 'O pedido só sai do site por telefone ou e-mail'],
    ['4. Página de contato', 'Telefone fixo e dois celulares sem o nono dígito e sem link de ligação; um e-mail diferente do mostrado no início; nenhuma indicação de qual número tem WhatsApp', 'O cliente copia o número, acrescenta o dígito por conta própria e liga ou escreve'],
    ['5. Depois do contato', 'O site não registra nada', 'A Rigare não sabe quais pedidos vieram do site'],
  ], [18, 46, 36]),
  spacer(),
];
const [cw, ch] = fit(IMG_CONTATO, 210, 470);
const s3b = [
  image(IMG_CONTATO, cw, ch),
  caption('Figura 1 – Página de contato do site atual, no formato de celular'),
  source('Fonte: captura feita pelo autor em 04/11/2026.'),
  P('**Principal consequência para o modelo.** A observação definiu o limite inicial do processo AS-IS. O processo da Rigare só começa quando o contato chega a alguém da empresa. Uma ligação não atendida ou um número digitado errado nunca inicia o processo e não deixa registro. Como essa perda acontece antes do evento de início, ela aparece no modelo como anotação, e não como caminho do fluxo.'),
  P('**Limitações.** O capítulo aponta a limitação do papel ativo: falta visão geral. O analista viu o lado do cliente até o momento do contato, em um único caso, e não viu o que acontece dentro da Rigare depois disso. Essa parte do modelo continua sendo hipótese até a entrevista.'),

  H2('3.4 Entrevista: roteiro preparado'),
  P('O roteiro tem 33 perguntas em seis blocos, para 75 minutos: negócio e clientes; como os orçamentos acontecem hoje; resultado esperado; restrições, decisão e operação; trabalho repetitivo; e uma parte final em que o autor mostra o diagnóstico e o protótipo, deixada para o fim para não induzir as respostas. Ele segue as orientações do capítulo para entrevistas:'),
  bullet('**Parte do evento de início.** A pergunta central é: “Pense no último pedido de orçamento. Como ele chegou? O que aconteceu, passo a passo, até a resposta?”. Partir de um caso real e só depois abstrair também enfrenta o pensamento em nível de instância.'),
  bullet('**Combina perguntas estruturadas e abertas.** As estruturadas confirmam ou derrubam as hipóteses H1 a H9 (seção 3.5). As abertas, como “Quando um cliente escolhe outra empresa, quem é e por quê?”, deixam espaço para o que o analista não previu.'),
  bullet('**Procura exceções.** O capítulo avisa que comportamentos excepcionais tendem a ser esquecidos e recomenda perguntas dirigidas a eles, como “Já perderam um orçamento por demora ou porque o cliente não conseguiu falar com vocês?” e “Qual foi a última vez que essa tarefa atrasou ou se perdeu?”.'),
  bullet('**Prevê iteração.** A conversa é gravada com autorização, e no mesmo dia o entrevistado recebe um resumo para confirmar ou corrigir. O modelo revisado volta ao proprietário antes de ser considerado válido.'),
  P('Para fechar as lacunas do modelo, quatro perguntas foram acrescentadas ao roteiro (A1 a A4). Até a data deste relatório, a entrevista não foi realizada. O Apêndice A relaciona as perguntas a cada hipótese.'),

  H2('3.5 Hipóteses levantadas'),
  P('O capítulo descreve o bom analista como quem formula e testa hipóteses sobre a estrutura do processo. Cada passo interno do modelo AS-IS que não pôde ser observado foi registrado como hipótese, com a evidência que a sustenta e as perguntas que vão testá-la.'),
  caption('Tabela 7 – Hipóteses do modelo AS-IS'),
  table(['ID', 'Hipótese', 'Evidência', 'Perguntas', 'Onde aparece no Processo 1'], [
    ['H1', 'O pedido chega por telefone fixo, celular (inclusive WhatsApp) ou e-mail', 'Canais listados no site (D1 e observação)', '7, 25', 'Evento de início de mensagem'],
    ['H2', 'O pedido é anotado de modo informal (papel, agenda ou conversa no WhatsApp), sem registrar de onde veio', 'Nenhum formulário ou sistema; site sem medição (D2)', '7, 10, 17, 31', 'Tarefa “Anotar dados do pedido” e objeto “Anotação do pedido”'],
    ['H3', 'Quem recebe o pedido não é quem elabora o orçamento', 'Responsável técnico apresentado no site; vários telefones (D1)', '5', 'Raias Atendimento e Equipe técnica'],
    ['H4', 'Serviços no local exigem visita e levantamento antes do orçamento; a venda de equipamentos pode dispensá-los', 'Tipos de serviço e projetos descritos pela área (D1)', '7, A1', 'Gateway “Visita técnica necessária?”'],
    ['H5', 'Não há prazo de validade da proposta nem lembrete para cobrar a resposta', 'Nenhum registro de pedidos; retorno de proposta listado como melhoria (D7)', '12, 30, 32, A2', 'Gateway baseado em eventos e evento de tempo'],
    ['H6', 'O cliente aceita, recusa ou pede ajuste da proposta', 'Prática comum em orçamentos de obra, a confirmar', '7, 9, A3', 'Gateway “Resposta do cliente?” e ciclo de ajuste'],
    ['H7', 'O cliente pode desistir enquanto a proposta é preparada', 'Concorrência na busca (Tabela 6, passo 1)', '6, 12', 'Evento de fronteira de mensagem'],
    ['H8', 'A contratação é formalizada antes da execução', 'Sem evidência direta', '7, A4', 'Tarefa “Formalizar contratação”'],
    ['H9', 'O volume de pedidos e a taxa de conversão são desconhecidos', 'Nenhum registro', '8, 9, 10', 'Não altera o fluxo; é necessária para a análise quantitativa'],
  ], [6, 30, 26, 12, 26]),
  spacer(),
];

// =====================================================================
// 4. MÉTODO DE MODELAGEM
const s4 = [
  H1('4. Conduzir a modelagem'),
  P('A modelagem seguiu os cinco passos do capítulo: (1) identificar os limites do processo; (2) identificar atividades e eventos; (3) identificar os recursos e as transferências entre eles; (4) identificar o fluxo de controle; e (5) identificar elementos adicionais, como objetos de dados, tipos de evento e tratamento de exceções. As seções 5 e 6 apresentam cada processo nessa ordem.'),
  P('**Ferramenta.** Os modelos estão em BPMN 2.0 e foram gerados e conferidos com o bpmn-js, o mesmo motor do bpmn.io e do Camunda Modeler. Os arquivos .bpmn abrem em qualquer um dos dois com o desenho do diagrama.'),
  P('**Convenções de nomes.** Atividades com verbo no infinitivo e substantivo, como “Anotar dados do pedido”; eventos com substantivo e particípio, como “Pedido de orçamento recebido”; gateways com uma pergunta, e os fluxos de saída com a resposta.'),
  P('**Nível de detalhe.** O capítulo lembra que o nível de detalhe depende da finalidade. Aqui a finalidade é entender o processo o suficiente para analisá-lo. Por isso tarefas como “Elaborar projeto e orçamento” não foram decompostas: o cálculo técnico não muda o caminho do pedido.'),
];

// =====================================================================
// 5. PROCESSO 1
const s5a = [
  H1('5. Processo 1 (AS-IS): atendimento a pedido de orçamento'),
  H2('5.1 Limites do processo'),
  caption('Tabela 8 – Limites do Processo 1'),
  table(['Aspecto', 'Definição'], [
    ['Gatilho', 'Pedido de orçamento recebido por telefone, WhatsApp ou e-mail'],
    ['Resultado positivo', 'Serviço contratado'],
    ['Resultados negativos', 'Proposta recusada; pedido perdido sem resposta (prazo vencido); pedido perdido por desistência do cliente'],
    ['Perspectiva', 'Rigare (fornecedor)'],
    ['Entradas', 'Pedido do cliente, falado ou escrito'],
    ['Saídas', 'Proposta e contrato'],
    ['Fora do escopo', 'Execução do serviço, compra de materiais e pós-venda. Contatos que não chegam à empresa (seção 3.3)'],
  ], [25, 75]),
  spacer(),
  H2('5.2 Atividades e eventos'),
  caption('Tabela 9 – Elementos do Processo 1'),
  table(['Elemento', 'Tipo BPMN', 'Raia', 'O que representa'], [
    ['Pedido de orçamento recebido', 'Evento de início de mensagem', 'Atendimento', 'Ligação, conversa de WhatsApp ou e-mail do cliente (H1)'],
    ['Anotar dados do pedido', 'Tarefa', 'Atendimento', 'Registra cliente, contato, serviço desejado, local e tamanho da área. Gera a “Anotação do pedido” (H2)'],
    ['Preparar proposta técnica', 'Subprocesso expandido', 'Equipe técnica', 'Agrupa a preparação técnica, do início ao orçamento pronto'],
    ['Pedido encaminhado', 'Evento de início do subprocesso', 'Equipe técnica', 'Início da preparação'],
    ['Analisar necessidade do cliente', 'Tarefa', 'Equipe técnica', 'Identifica o serviço, o tipo de área e as informações que faltam'],
    ['Visita técnica necessária?', 'Gateway exclusivo', 'Equipe técnica', 'Decide se é preciso ir ao local (H4)'],
    ['Agendar visita técnica', 'Tarefa', 'Equipe técnica', 'Combina a data com o cliente'],
    ['Realizar levantamento da área', 'Tarefa', 'Equipe técnica', 'Visita, medições e topografia quando necessário'],
    ['Elaborar projeto e orçamento', 'Tarefa', 'Equipe técnica', 'Dimensiona o sistema, lista os materiais e calcula o preço'],
    ['Proposta técnica pronta', 'Evento de fim do subprocesso', 'Equipe técnica', 'Fim normal da preparação'],
    ['Desistência do cliente recebida', 'Evento de fronteira de mensagem, interruptivo', 'Equipe técnica', 'O cliente avisa que desistiu durante a preparação (H7)'],
    ['Pedido perdido por desistência', 'Evento de fim', 'Equipe técnica', 'Resultado negativo'],
    ['Enviar proposta ao cliente', 'Tarefa de envio', 'Atendimento', 'Envia a proposta (objeto de dados “Proposta”)'],
    ['(sem rótulo)', 'Gateway baseado em eventos', 'Atendimento', 'Espera o primeiro de dois eventos: a resposta ou o prazo'],
    ['Resposta do cliente recebida', 'Evento intermediário de mensagem (captura)', 'Atendimento', 'O cliente responde à proposta'],
    ['Prazo da proposta vencido', 'Evento intermediário de tempo', 'Atendimento', 'Fim do prazo sem resposta; valor a definir (H5)'],
    ['Pedido perdido sem resposta', 'Evento de fim', 'Atendimento', 'Resultado negativo'],
    ['Resposta do cliente?', 'Gateway exclusivo', 'Atendimento', 'Aceita, pede ajuste ou recusa (H6)'],
    ['Ajustar proposta', 'Tarefa', 'Equipe técnica', 'Revisa escopo ou preço e devolve a proposta para novo envio'],
    ['Formalizar contratação', 'Tarefa', 'Atendimento', 'Envia o contrato ao cliente (H8)'],
    ['Serviço contratado', 'Evento de fim', 'Atendimento', 'Resultado positivo'],
    ['Proposta recusada', 'Evento de fim', 'Atendimento', 'Resultado negativo'],
  ], [27, 24, 15, 34]),
  spacer(),
  P('Além desses elementos, há dois gateways exclusivos de junção, sem rótulo: um reúne os caminhos com e sem visita técnica, e o outro é o ponto de entrada do ciclo de ajuste, antes de “Enviar proposta ao cliente”.'),

  H2('5.3 Recursos e transferências'),
  P('Há dois participantes: o Cliente, em pool fechado, e a Rigare, com duas raias. As raias representam papéis, não pessoas. Numa empresa pequena, a mesma pessoa pode ocupar as duas, o que a hipótese H3 vai esclarecer.'),
  bullet('**Atendimento:** recebe o contato, anota o pedido, envia a proposta, acompanha a resposta e formaliza a contratação.'),
  bullet('**Equipe técnica:** analisa a necessidade, faz a visita quando preciso, elabora o projeto e o orçamento e ajusta a proposta.'),
  P('Transferências entre as raias:', { para: { keepNext: true } }),
  bullet('Do Atendimento para a Equipe técnica: o pedido anotado segue para o subprocesso “Preparar proposta técnica”.'),
  bullet('Da Equipe técnica para o Atendimento: a proposta técnica pronta volta para ser enviada ao cliente.'),
  bullet('Ida e volta no ajuste: quando o cliente pede ajuste, a proposta vai para a Equipe técnica e retorna ao Atendimento para novo envio.'),
  P('Fluxos de mensagem com o cliente: pedido de orçamento, data da visita, desistência, proposta, resposta à proposta e contrato.'),

  H2('5.4 Fluxo do processo'),
  ...numbered([
    'O processo começa quando a Rigare recebe um pedido de orçamento por telefone, WhatsApp ou e-mail.',
    'O Atendimento anota os dados do pedido: quem é o cliente, como contatá-lo, que serviço deseja, onde fica a área e qual o tamanho aproximado. O resultado é a anotação do pedido.',
    'O pedido passa à Equipe técnica, que executa o subprocesso “Preparar proposta técnica”:',
    ['analisa a necessidade do cliente;',
      'decide se é preciso ir ao local. Se sim, agenda a visita com o cliente e realiza o levantamento da área, com topografia quando necessário. Se não, segue direto;',
      'elabora o projeto e o orçamento, e o subprocesso termina com a proposta técnica pronta.'],
    'Se o cliente avisar que desistiu enquanto o subprocesso está em andamento, a preparação é interrompida pelo evento de fronteira “Desistência do cliente recebida”, e o processo termina em “Pedido perdido por desistência”.',
    'Com a proposta pronta, o Atendimento a envia ao cliente.',
    'A Rigare espera o que acontecer primeiro: a resposta do cliente ou o fim do prazo da proposta. Se o prazo vencer sem resposta, o processo termina em “Pedido perdido sem resposta”.',
    'Se a resposta chegar, há três caminhos: recusa, pedido de ajuste ou aceite.',
    'Na recusa, o processo termina em “Proposta recusada”.',
    'No pedido de ajuste, a Equipe técnica ajusta a proposta, e o fluxo volta ao passo 5 para um novo envio. O ciclo se repete até o cliente aceitar, recusar ou deixar o prazo vencer.',
    'No aceite, o Atendimento formaliza a contratação e envia o contrato ao cliente. O processo termina em “Serviço contratado”.',
  ]),

  H2('5.5 Elementos adicionais e justificativa das escolhas'),
  caption('Tabela 10 – Escolhas de modelagem no Processo 1'),
  table(['Elemento', 'Onde', 'Por que foi usado'], [
    ['Evento de início de mensagem', '“Pedido de orçamento recebido”', 'O processo é disparado por uma mensagem que vem de fora, do cliente'],
    ['Subprocesso expandido', '“Preparar proposta técnica”', 'Agrupa a preparação técnica (decomposição do processo) e delimita o trecho em que a desistência interrompe o trabalho'],
    ['Evento de fronteira de mensagem, interruptivo', '“Desistência do cliente recebida”', 'Exceção externa: algo fora do processo exige interromper a atividade em curso. A desistência cancela todo o subprocesso, inclusive uma visita já agendada'],
    ['Gateway baseado em eventos', 'Depois de “Enviar proposta ao cliente”', 'A Rigare não escolhe o caminho: ele depende de qual evento ocorre primeiro, a mensagem do cliente ou o prazo. Um gateway exclusivo comum não representaria essa corrida'],
    ['Evento intermediário de tempo', '“Prazo da proposta vencido”', 'Limita a espera. Sem ele, um pedido sem resposta ficaria aberto para sempre. O valor do prazo depende da entrevista (H5)'],
    ['Ciclo com gateway de junção', 'Antes de “Enviar proposta ao cliente”', 'Representa o retrabalho do ajuste. A junção é o ponto de entrada do ciclo, e o gateway “Resposta do cliente?” é o ponto de saída, depois da atividade de decisão (a resposta do cliente)'],
    ['Objetos de dados', '“Anotação do pedido” e “Proposta”', 'Mostram o que é produzido e consumido. A anotação informal é justamente um dos pontos fracos (H2)'],
    ['Quatro eventos de fim', 'Contratado, recusada, sem resposta, desistência', 'Cada resultado é diferente e interessa à análise. Como não há ramos paralelos, o evento de fim terminal não é necessário'],
    ['Anotações de texto', 'H2, H5, H7 e canais observados', 'Deixam visível no próprio diagrama o que é hipótese e o que foi observado'],
  ], [26, 26, 48]),
  spacer(),
  P('O diagrama completo do Processo 1 está na página seguinte, girado para ocupar a folha inteira, e no arquivo processo-1-atendimento-orcamento-asis.png, em alta resolução.'),
];
const IMG_P1_ROT = rotated(IMG_P1);
const [p1w, p1h] = fit(IMG_P1_ROT, FIG_MAX_W, FIG_MAX_H);
const s5fig = [
  H2('5.6 Diagrama do Processo 1'),
  image(IMG_P1_ROT, p1w, p1h),
  caption('Figura 2 – Processo 1 (AS-IS): atendimento a pedido de orçamento'),
  source('Fonte: elaborado pelo autor (arquivo processo-1-atendimento-orcamento-asis.bpmn).'),
];
const s5b = [
  H2('5.7 Pontos fracos para a análise'),
  P('A descoberta já indica onde o processo atual perde pedidos ou informação. Estes pontos alimentam a etapa de análise e justificam o redesenho da seção 6.'),
  bullet('Pedidos se perdem antes de existir: a tentativa de contato que falha não inicia o processo (seção 3.3).'),
  bullet('Sem o registro da origem (H2), não é possível medir quantos pedidos vêm do site, do Perfil no Google ou de indicação.'),
  bullet('A espera pela resposta não tem lembrete (H5): o pedido pode morrer no prazo sem que ninguém perceba.'),
  bullet('Dois e-mails públicos dividem os pedidos escritos entre duas caixas.'),
  bullet('Não há dados de tempo nem de volume (H9), o que por enquanto impede a análise quantitativa do capítulo 7.'),
];

// =====================================================================
// 6. PROCESSO 2
const s6a = [
  H1('6. Processo 2 (TO-BE): captação de pedido de orçamento pelo site'),
  P('O Processo 2 descreve a entrada de pedidos com o site novo. Ele substitui o trecho inicial do Processo 1, do contato até o pedido chegar à equipe, e devolve o pedido ao Processo 1 no subprocesso “Preparar proposta técnica”. Foi construído a partir dos documentos D4 a D7. WhatsApp e telefone continuam disponíveis em todas as páginas, agora clicáveis, e esses contatos seguem o Processo 1.'),
  H2('6.1 Limites do processo'),
  caption('Tabela 11 – Limites do Processo 2'),
  table(['Aspecto', 'Definição'], [
    ['Gatilho', 'Formulário de orçamento enviado pelo site'],
    ['Resultado positivo', 'Pedido respondido e encaminhado para orçamento, que segue no Processo 1'],
    ['Resultados negativos', 'Correção solicitada ao cliente (dados inválidos); cliente direcionado ao WhatsApp (API sem resposta); pedido descartado com motivo (fora do escopo)'],
    ['Perspectiva', 'Rigare, incluindo os sistemas que ela contrata: site, API de pedidos e n8n'],
    ['Entradas', 'Nome, WhatsApp, e-mail opcional, tipo de área, tamanho aproximado, cidade, mensagem e consentimento, além da página e da campanha de origem'],
    ['Saídas', 'Pedido gravado no banco; alerta ao responsável; confirmação ao cliente; contato da equipe'],
    ['Fora do escopo', 'Contatos diretos por WhatsApp e telefone, que seguem o Processo 1, e o resumo mensal de pedidos'],
  ], [25, 75]),
  spacer(),
  H2('6.2 Atividades e eventos'),
  caption('Tabela 12 – Elementos do Processo 2'),
  table(['Elemento', 'Tipo BPMN', 'Raia', 'O que representa'], [
    ['Pedido enviado pelo formulário', 'Evento de início de mensagem', 'Site e API', 'O cliente envia o formulário'],
    ['Registrar pedido na API', 'Subprocesso expandido', 'Site e API', 'Valida e grava o pedido'],
    ['Validar dados no servidor', 'Tarefa de serviço', 'Site e API', 'Confere campos obrigatórios, formato e proteção contra spam'],
    ['Dados válidos?', 'Gateway exclusivo', 'Site e API', 'Decide entre gravar o pedido e lançar o erro'],
    ['Salvar pedido com origem', 'Tarefa de serviço', 'Site e API', 'Grava o pedido com a página e a campanha de origem no banco de pedidos'],
    ['Dados inválidos (dentro do subprocesso)', 'Evento de fim de erro', 'Site e API', 'Lança o erro que a fronteira do subprocesso captura'],
    ['Dados inválidos (na fronteira)', 'Evento de fronteira de erro', 'Site e API', 'Captura o erro e desvia o fluxo'],
    ['Mostrar erros no formulário', 'Tarefa', 'Site e API', 'Indica os campos a corrigir, sem apagar o que foi digitado'],
    ['Correção solicitada ao cliente', 'Evento de fim de mensagem', 'Site e API', 'Resultado negativo; um novo envio abre nova instância'],
    ['Tempo de resposta esgotado', 'Evento de fronteira de tempo, interruptivo', 'Site e API', 'A API não respondeu no tempo limite'],
    ['Oferecer WhatsApp com mensagem preenchida', 'Tarefa', 'Site e API', 'Mantém os dados e abre o WhatsApp com a mensagem pronta'],
    ['Cliente direcionado ao WhatsApp', 'Evento de fim de mensagem', 'Site e API', 'O pedido passa a seguir o Processo 1'],
    ['Confirmação exibida ao cliente', 'Evento intermediário de mensagem (lançamento)', 'Site e API', 'Confirmação na tela, depois de o pedido ser gravado'],
    ['Enviar alerta ao responsável', 'Tarefa de envio', 'Automação', 'Alerta com nome, contato, área e cidade, por e-mail (e por WhatsApp, se a API oficial for aprovada)'],
    ['Falha no envio do alerta', 'Evento de fronteira de erro', 'Automação', 'O envio do alerta falhou'],
    ['Avisar suporte técnico', 'Tarefa de envio', 'Automação', 'Avisa quem mantém o sistema'],
    ['E-mail informado?', 'Gateway exclusivo', 'Automação', 'O e-mail do cliente é opcional'],
    ['Enviar confirmação por e-mail', 'Tarefa de envio', 'Automação', 'Cópia do pedido para o cliente'],
    ['Responder ao cliente', 'Tarefa de usuário', 'Atendimento', 'Contato por WhatsApp ou telefone; termina quando o responsável marca o pedido como respondido'],
    ['Prazo de resposta vencido', 'Evento de fronteira de tempo, não interruptivo', 'Atendimento', 'Dispara a cada prazo vencido enquanto a tarefa está aberta'],
    ['Enviar lembrete ao responsável', 'Tarefa de envio', 'Automação', 'Lembra o responsável do pedido sem resposta'],
    ['Lembrete enviado', 'Evento de fim', 'Automação', 'Fim do ramo do lembrete; a tarefa continua aberta'],
    ['Pedido dentro do escopo da Rigare?', 'Gateway exclusivo', 'Atendimento', 'Separa pedidos atendíveis dos que não são'],
    ['Registrar motivo do descarte', 'Tarefa', 'Atendimento', 'Guarda o motivo no banco, para a análise'],
    ['Pedido encaminhado para orçamento', 'Evento de fim', 'Atendimento', 'Resultado positivo; continua no Processo 1'],
    ['Pedido descartado', 'Evento de fim', 'Atendimento', 'Resultado negativo'],
  ], [27, 24, 14, 35]),
  spacer(),
  P('Também há dois gateways exclusivos de junção, sem rótulo: um reúne o caminho normal e o caminho de falha do alerta, e o outro reúne os casos com e sem e-mail. O subprocesso tem ainda os eventos “Dados recebidos” (início) e “Pedido registrado” (fim).'),

  H2('6.3 Recursos e transferências'),
  P('Há três participantes. O Cliente e o Suporte técnico aparecem em pools fechados. O suporte é quem mantém o sistema, contratado à parte, e por isso é outra organização. A Rigare tem três raias:'),
  bullet('**Site e API de pedidos:** recebe o formulário, valida, grava e responde ao cliente na tela.'),
  bullet('**Automação (n8n):** envia o alerta, a confirmação por e-mail, o lembrete e o aviso de falha.'),
  bullet('**Atendimento:** responde ao cliente, marca o pedido como respondido e decide o encaminhamento.'),
  P('Transferências:', { para: { keepNext: true } }),
  bullet('Da API para o n8n: depois de gravar o pedido, a API aciona o fluxo de alerta.'),
  bullet('Do n8n para o Atendimento: o alerta leva os dados do pedido ao responsável. Como os dois estão no mesmo pool, essa transferência é um fluxo de sequência entre raias, e não um fluxo de mensagem.'),
  bullet('Do n8n para o Suporte técnico: o aviso de falha é um fluxo de mensagem, porque o suporte é outro participante.'),
  bullet('Do Atendimento para o banco de pedidos: a marcação de “respondido” e o motivo de descarte ficam registrados.'),

  H2('6.4 Fluxo do processo'),
  ...numbered([
    'O cliente envia o formulário e o processo começa.',
    'A API executa o subprocesso “Registrar pedido na API”: valida os dados no servidor e, se estiverem corretos, grava o pedido com a página e a campanha de origem.',
    'Se os dados forem inválidos, o subprocesso lança o erro “Dados inválidos”. O evento de fronteira captura o erro, o site mostra os campos a corrigir e o processo termina. Quando o cliente corrige e envia de novo, começa uma nova instância.',
    'Se a API não responder dentro do tempo limite, o evento de fronteira de tempo interrompe o registro. O site mantém os dados digitados e oferece o WhatsApp com a mensagem já preenchida. A partir daí, o pedido segue o Processo 1.',
    'Com o pedido gravado, o site mostra a confirmação ao cliente.',
    'O n8n envia o alerta ao responsável. Se o envio falhar, o evento de fronteira de erro desvia para “Avisar suporte técnico”. O pedido já está gravado, então nada se perde, e o lembrete do passo 9 continua valendo.',
    'Se o cliente informou e-mail, o n8n envia a confirmação por e-mail. Se não informou, o fluxo segue direto.',
    'O responsável entra em contato com o cliente por WhatsApp ou telefone e marca o pedido como respondido, o que conclui a tarefa “Responder ao cliente”.',
    'Enquanto a tarefa não é concluída, o evento de tempo não interruptivo dispara a cada prazo vencido, e o n8n envia um lembrete ao responsável. O lembrete não cancela a tarefa.',
    'Depois do contato, o responsável decide se o pedido está no escopo da Rigare. Se está, o processo termina em “Pedido encaminhado para orçamento”, e o Processo 1 continua a partir de “Preparar proposta técnica”. Se não está, o motivo é registrado e o pedido é descartado.',
  ]),

  H2('6.5 Elementos adicionais e justificativa das escolhas'),
  caption('Tabela 13 – Escolhas de modelagem no Processo 2'),
  table(['Elemento', 'Onde', 'Por que foi usado'], [
    ['Evento de fim de erro e evento de fronteira de erro com o mesmo rótulo', '“Dados inválidos”, no subprocesso de registro', 'Exceção interna: algo dá errado dentro da atividade. O lançamento e a captura têm o mesmo nome, como pede a regra do capítulo'],
    ['Evento de fronteira de tempo, interruptivo', '“Tempo de resposta esgotado”', 'Exceção de tempo limite: a atividade demora demais e precisa ser interrompida'],
    ['Evento de fronteira de erro em tarefa', '“Falha no envio do alerta”', 'Falha técnica dentro da tarefa. Corresponde à resposta de falha (código 502) do fluxo do n8n (D6)'],
    ['Evento de fronteira de tempo, não interruptivo', '“Prazo de resposta vencido”', 'O lembrete corre em paralelo à tarefa, sem cancelá-la, e se repete enquanto o pedido estiver sem resposta'],
    ['Evento intermediário de lançamento de mensagem', '“Confirmação exibida ao cliente”', 'A atividade só envia uma mensagem e não faz mais nada, caso em que o capítulo recomenda evento em vez de tarefa'],
    ['Tarefas de envio', 'Alerta, confirmação por e-mail, lembrete e aviso ao suporte', 'Montam a mensagem com os dados do pedido antes de enviá-la, o que é mais do que um simples envio'],
    ['Tarefas de serviço e de usuário', 'Validação e gravação (serviço); resposta ao cliente (usuário)', 'Distinguem o que é automático do que depende de uma pessoa'],
    ['Depósito de dados', '“Banco de pedidos”, em duas referências', 'O mesmo banco é usado pela API e pelo Atendimento. A segunda referência evita linhas cruzando o diagrama'],
    ['Pool do Suporte técnico', 'Parte inferior do diagrama', 'O suporte é outra organização, então recebe um fluxo de mensagem'],
  ], [28, 26, 46]),
  spacer(),
  P('O diagrama completo do Processo 2 está na página seguinte, girado para ocupar a folha inteira, e no arquivo processo-2-captacao-orcamento-site-tobe.png, em alta resolução.'),
];
const IMG_P2_ROT = rotated(IMG_P2);
const [p2w, p2h] = fit(IMG_P2_ROT, FIG_MAX_W, FIG_MAX_H);
const s6fig = [
  H2('6.6 Diagrama do Processo 2'),
  image(IMG_P2_ROT, p2w, p2h),
  caption('Figura 3 – Processo 2 (TO-BE): captação de pedido de orçamento pelo site'),
  source('Fonte: elaborado pelo autor (arquivo processo-2-captacao-orcamento-site-tobe.bpmn).'),
];
const s6b = [
  H2('6.7 O que muda em relação ao AS-IS'),
  caption('Tabela 14 – Comparação entre o Processo 1 e o Processo 2'),
  table(['Aspecto', 'AS-IS (Processo 1)', 'TO-BE (Processo 2)'], [
    ['Entrada do pedido', 'Telefone, WhatsApp ou e-mail, copiados do site pelo cliente', 'Formulário no site, além de WhatsApp e telefone clicáveis'],
    ['Registro', 'Anotação informal, sem origem (H2)', 'Gravado no banco com a página e a campanha de origem'],
    ['Aviso à equipe', 'Depende de quem atende', 'Alerta automático por e-mail, e por WhatsApp se aprovado'],
    ['Confirmação ao cliente', 'Nenhuma', 'Na tela e por e-mail, se informado'],
    ['Pedido sem resposta', 'Ninguém percebe', 'Lembrete repetido até o pedido ser marcado como respondido'],
    ['Falhas', 'Uma ligação não atendida não deixa rastro', 'Dados inválidos, API fora do ar e falha no alerta têm tratamento próprio'],
    ['Medição', 'Impossível saber quantos pedidos vieram do site', 'O registro de eventos permite contar pedidos por origem e medir o tempo de resposta'],
  ], [20, 38, 42]),
  spacer(),
  P('O TO-BE ainda não trata o retorno de proposta sem resposta (H5), que continua no Processo 1. Ele aparece na lista de automações (D7) como melhoria possível, a decidir depois da entrevista.'),

  H2('6.8 Registro de eventos para monitoramento'),
  P('A seção 3.1 mostrou que a descoberta automatizada não é possível hoje por falta de registro de eventos. O TO-BE resolve isso: cada pedido gera os dados mínimos que o capítulo exige (identificador do caso, nome da atividade e data e hora), além do recurso e de atributos do caso. Com eles, será possível minerar o processo real e acompanhar o tempo de resposta.'),
  caption('Tabela 15 – Registro de eventos gerado pelo Processo 2'),
  table(['Campo', 'Conteúdo', 'Origem'], [
    ['ID do caso', 'Número do pedido', 'Banco de pedidos'],
    ['Atividade', 'Pedido registrado; alerta enviado; falha no alerta; confirmação enviada; lembrete enviado; pedido respondido; pedido descartado', 'API e n8n'],
    ['Data e hora', 'Momento de cada atividade', 'API e n8n'],
    ['Recurso', 'Site, n8n ou responsável que marcou a resposta', 'API e n8n'],
    ['Atributos do caso', 'Tipo de área, cidade, página e campanha de origem, motivo do descarte', 'Formulário e Atendimento'],
  ], [20, 55, 25]),
  spacer(),
  P('Nome e telefone do cliente não precisam entrar no registro de eventos. O identificador do caso basta, o que segue o princípio de coleta mínima da LGPD.'),
];

// =====================================================================
// 7. QUALIDADE, 8. LIMITAÇÕES, 9. ARQUIVOS, APÊNDICE
const s7 = [
  H1('7. Garantia de qualidade dos modelos'),
  bullet('**Qualidade sintática.** Os dois arquivos foram importados no bpmn-js sem avisos e verificados com o bpmnlint, nas regras recomendadas, sem erros nem avisos. As regras conferem, entre outras coisas, a presença de eventos de início e de fim, os rótulos, gateways que dividem e juntam ao mesmo tempo, junções implícitas em tarefas e elementos desconectados.'),
  bullet('**Qualidade semântica.** Cada elemento tem origem rastreável: um documento (D1 a D7), a observação (Tabela 6) ou uma hipótese (H1 a H9). No Processo 1, o que é hipótese está marcado no próprio diagrama. A validade completa depende da entrevista e de uma rodada de revisão com o proprietário.'),
  bullet('**Qualidade pragmática.** Os modelos seguem as convenções de nomes da seção 4, são lidos da esquerda para a direita, têm uma raia por papel e todos os fluxos de mensagem nomeados. O tamanho é compatível com a finalidade: o Processo 1 tem 8 tarefas, 1 subprocesso, 5 gateways e 10 eventos; o Processo 2 tem 10 tarefas, 1 subprocesso, 5 gateways e 14 eventos.'),

  H1('8. Limitações e próximos passos'),
  bullet('O Processo 1 é um modelo AS-IS hipotético: o fluxo interno foi inferido e ainda não foi confirmado por quem executa o processo.'),
  bullet('O Processo 2 depende de a Rigare aprovar o projeto do site e definir quem responde aos pedidos e em quanto tempo.'),
  P('Próximos passos:', { para: { keepNext: true } }),
  ...numbered([
    'Realizar a entrevista com o roteiro, incluindo as perguntas do Apêndice A, e gravá-la com autorização.',
    'Revisar o Processo 1: confirmar ou descartar cada hipótese, preencher os prazos e ajustar as raias.',
    'Se a equipe tiver visões diferentes do processo, fazer uma reunião curta de validação com todos, no formato de workshop, que o capítulo indica para resolver visões conflitantes.',
    'Coletar os números da hipótese H9 para a análise quantitativa.',
    'Depois da implantação do TO-BE, usar o registro de eventos para comparar o processo real com o modelo.',
  ]),

  H1('9. Arquivos entregues'),
  caption('Tabela 16 – Arquivos do projeto'),
  table(['Arquivo', 'Conteúdo'], [
    ['relatorio-descoberta-rigare.docx', 'Este relatório'],
    ['processo-1-atendimento-orcamento-asis.bpmn', 'Modelo BPMN do Processo 1 (AS-IS)'],
    ['processo-1-atendimento-orcamento-asis.png', 'Imagem do Processo 1'],
    ['processo-2-captacao-orcamento-site-tobe.bpmn', 'Modelo BPMN do Processo 2 (TO-BE)'],
    ['processo-2-captacao-orcamento-site-tobe.png', 'Imagem do Processo 2'],
  ], [50, 50]),
  spacer(),

  new Paragraph({ children: [new PageBreak()] }),
  H1('Apêndice A – Perguntas que validam as hipóteses'),
  P('As perguntas numeradas fazem parte do roteiro de entrevista. As perguntas A1 a A4 foram acrescentadas a partir da modelagem.'),
  caption('Tabela 17 – Perguntas da entrevista por hipótese'),
  table(['Nº', 'Pergunta', 'Hipóteses'], [
    ['5', 'Quantas pessoas trabalham aqui e quem cuida de quê?', 'H3'],
    ['6', 'Quando um cliente escolhe a Rigare, o que ele diz que pesou? Quando escolhe outra empresa, quem é e por quê?', 'H7'],
    ['7', 'Pense no último pedido de orçamento. Como ele chegou? O que aconteceu, passo a passo, até a resposta?', 'H1, H2, H4, H6, H8'],
    ['8', 'Quantos pedidos chegaram no último mês? E num mês bom? Há época do ano mais forte?', 'H9'],
    ['9', 'Desses pedidos, quantos viram contrato? Qual o valor médio de um contrato, por tipo de cliente? Quanto sobra de lucro, em média?', 'H6, H9'],
    ['10', 'Dos clientes do último ano, quantos vieram de indicação? E do Google? Como você sabe?', 'H2, H9'],
    ['12', 'Já perderam um orçamento por demora ou porque o cliente não conseguiu falar com vocês? O que aconteceu?', 'H5, H7'],
    ['17', 'Como vamos saber que funcionou? Quem pode registrar de onde veio cada contrato?', 'H2'],
    ['25', 'Quem vai responder aos leads, em quanto tempo e por qual número de WhatsApp?', 'H1; prazo do TO-BE'],
    ['30', 'Fora a obra, qual tarefa repetitiva toma mais tempo da equipe? Qual foi a última vez que ela atrasou ou se perdeu?', 'H5'],
    ['31', 'Quem faz essa tarefa e por onde ela passa: WhatsApp, e-mail, planilha, papel ou algum sistema? Há dados de clientes nela?', 'H2'],
    ['32', 'Quantas vezes por semana isso acontece e quanto tempo leva?', 'H5, H9'],
    ['A1', 'Em que casos vocês vão ao local antes de orçar? Quem faz a visita?', 'H4'],
    ['A2', 'Por quanto tempo uma proposta vale? Depois de enviada, alguém procura o cliente se ele não responde?', 'H5'],
    ['A3', 'O que acontece quando o cliente pede para mudar a proposta? Quantas vezes isso costuma se repetir?', 'H6'],
    ['A4', 'Como a contratação é formalizada: contrato assinado, aceite por mensagem ou outro meio?', 'H8'],
  ], [8, 72, 20]),
];

// =====================================================================
const doc = new Document({
  creator: 'Autor do relatório',
  title: 'Descoberta e modelagem do processo de pedidos de orçamento da Rigare',
  styles: {
    default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FONT, size: 30, bold: true, color: '1F3A2B' }, paragraph: { spacing: { before: 360, after: 160 }, keepNext: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FONT, size: 25, bold: true, color: '2E5440' }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  numbering: {
    config: [
      { reference: 'bullets', levels: [
        { level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 283 } } } },
        { level: 1, format: LevelFormat.BULLET, text: '–', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1134, hanging: 283 } } } },
      ] },
      { reference: 'steps', levels: [
        { level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 340 } } } },
        { level: 1, format: LevelFormat.LOWER_LETTER, text: '%2)', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1134, hanging: 340 } } } },
      ] },
    ],
  },
  sections: [
    { properties: { ...portrait, titlePage: true }, headers: header(), footers: footer(), children: cover },
    { properties: portrait, headers: header(), footers: footer(), children: [...s1, ...s2, ...s3, ...s3b, ...s4, ...s5a] },
    { properties: portrait, headers: header(), footers: footer(), children: s5fig },
    { properties: portrait, headers: header(), footers: footer(), children: [...s5b, ...s6a] },
    { properties: portrait, headers: header(), footers: footer(), children: s6fig },
    { properties: portrait, headers: header(), footers: footer(), children: [...s6b, ...s7] },
  ],
});

Packer.toBuffer(doc).then(buf => { fs.writeFileSync(OUT, buf); console.log('ok', OUT); });
