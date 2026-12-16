# Projeto final de MPN: processo de pedidos de orçamento da Rigare

Projeto da disciplina DIM0520 – Modelagem de Processos de Negócio (UFRN), de Carlos Alberto de Lima Neto e Guilherme Augusto Pondofe Santana.

O trabalho descobre e modela em BPMN como um pedido de orçamento chega à Rigare Soluções em Irrigação e o que acontece com ele até virar, ou não, um contrato. Há dois modelos: o processo atual (AS-IS) e a captação de pedidos pelo site novo (TO-BE).

## Quem modelou

- Processo 1 (AS-IS): Guilherme Augusto Pondofe Santana
- Processo 2 (TO-BE): Carlos Alberto de Lima Neto

## Arquivos

Tudo está na pasta `projeto-rigare/`.

| Arquivo | Conteúdo |
| --- | --- |
| `relatorio-descoberta-rigare.pdf` | Relatório: métodos de descoberta (2ª unidade) e modelagem em BPMN (3ª unidade) |
| `processo-1-atendimento-orcamento-asis.bpmn` | Processo 1 (AS-IS): atendimento a pedido de orçamento |
| `processo-1-atendimento-orcamento-asis.png` | Imagem do Processo 1 |
| `processo-2-captacao-orcamento-site-tobe.bpmn` | Processo 2 (TO-BE): captação de pedido de orçamento pelo site |
| `processo-2-captacao-orcamento-site-tobe.png` | Imagem do Processo 2 |
| `latex/` | Fonte LaTeX do relatório e as figuras que ele usa |

## Como abrir os modelos

Os arquivos `.bpmn` abrem no [bpmn.io](https://demo.bpmn.io) (basta arrastar o arquivo para a página) ou no Camunda Modeler. As imagens `.png` estão em alta resolução para quem só quer ver os diagramas.

## Como gerar o PDF do relatório

O relatório é escrito em LaTeX e compilado com XeLaTeX. Com o [tectonic](https://tectonic-typesetting.github.io) instalado:

```bash
cd projeto-rigare/latex
tectonic relatorio-descoberta-rigare.tex --outdir ..
```

O PDF sai em `projeto-rigare/relatorio-descoberta-rigare.pdf`. No Overleaf, envie a pasta `latex/` e escolha o compilador XeLaTeX.
