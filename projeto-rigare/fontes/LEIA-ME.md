# Fontes dos modelos e do relatório

Não precisam ser entregues. Para mudar um modelo, o caminho mais simples é abrir o `.bpmn` no https://demo.bpmn.io ou no Camunda Modeler, editar e exportar de novo o `.bpmn` e a imagem.

Para regenerar tudo por script (Python 3 e Node):

```bash
npm install bpmn-js@18 playwright-core docx      # numa pasta de trabalho
python3 p1_asis.py p1_raw.bpmn                   # gera o BPMN com o desenho
node render.js p1_raw.bpmn p1.bpmn p1.svg p1.png 2   # normaliza no bpmn-js e exporta a imagem (usa o Google Chrome)
python3 p2_tobe.py p2_raw.bpmn && node render.js p2_raw.bpmn p2.bpmn p2.svg p2.png 2
node build-relatorio.js relatorio.docx <captura-contato.png> p1.png p2.png
```

`npx bpmnlint arquivo.bpmn`, com um `.bpmnlintrc` contendo `{ "extends": "bpmnlint:recommended" }`, faz a verificação sintática citada na seção 7.
