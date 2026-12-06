# Criador de Etiquetas EAN-13 Integrado ao Leitor

Módulo dedicado no PontoBase PDV para gerar, validar e imprimir etiquetas com código de barras padrão **EAN-13** de alta legibilidade, conectado diretamente ao leitor de código de barras (USB/Bluetooth) para buscar produtos existentes, cadastrar itens novos na hora e montar filas de impressão em **folha A4** ou **bobina térmica**.

## Revisão e Decisões Confirmadas

> [!IMPORTANT]
> As escolhas abaixo refletem suas respostas e definem o comportamento padrão do novo módulo antes da implementação:

- **Integração com leitor de código de barras**: Bipar um código no campo focado busca o produto no catálogo e já adiciona à fila de impressão; caso o código não exista, abre um cadastro rápido preenchido com o EAN-13 lido para salvar no catálogo e enfileirar etiquetas imediatamente.
- **Formatos de impressão**: Suporte completo a **Folha A4 (grade)** e **Bobina Térmica (rolo)**, selecionáveis direto na barra de configuração de impressão.
- **Conteúdo padrão da etiqueta**: Foco total no **código de barras EAN-13 legível pelo leitor** (barras vetoriais nítidas + os 13 dígitos abaixo). Campos opcionais (nome, preço, variação ou nome da loja) ficam disponíveis como caixas de seleção desmarcadas por padrão caso precise em algum lote específico.
- **Padrão exclusivo EAN-13**: Validação rigorosa de 13 dígitos com cálculo real de dígito verificador módulo 10 (padrão GS1). Produtos antigos com códigos curtos (ex.: `1001`) recebem aviso claro e botão de 1 clique para gerar e salvar um EAN-13 válido no cadastro.

---

## 1. Visão Geral e Conceito

- **O que faz**: Adiciona uma nova aba **Etiquetas** na navegação principal (e um atalho rápido na tabela de **Produtos**), permitindo montar lotes de etiquetas a partir do leitor de código de barras ou busca manual, visualizar o preview exato em tempo real e imprimir em folhas adesivas A4 ou impressoras térmicas de rolo.
- **Quem usa**: Operadores e donos de lojas de roupas, conveniências e varejo geral ao receber mercadorias novas, etiquetar peças sem código de fábrica ou repor etiquetas danificadas.
- **Principal ganho**: Elimina programas externos de etiquetagem e garante que toda etiqueta impressa seja lida instantaneamente pelo mesmo leitor usado na Frente de Caixa do PDV.

---

## 2. Experiência do Usuário e Design Visual

### Fluxos Principais

1. **Bipagem Contínua (Leitor USB/Bluetooth)**:
   - Ao abrir a aba **Etiquetas**, o campo do leitor fica pronto e focado (`F2` retorna o foco a qualquer momento).
   - Ao bipar um código EAN-13 existente: o sistema emite confirmação sonora (se ativada), adiciona o produto à fila de impressão (ou incrementa `+1` cópia se já estiver na fila) e limpa o campo para o próximo bipe.
   - Ao bipar um código EAN-13 não cadastrado: abre um painel de **Cadastro Rápido** já com o EAN-13 validado, permitindo preencher apenas nome, categoria, preço e estoque, salvar no banco local (IndexedDB) e enviar diretamente para a fila de impressão.
2. **Adequação de Produtos sem EAN-13**:
   - Caso um item selecionado do catálogo ainda não tenha um EAN-13 válido (13 dígitos + dígito verificador correto), a fila destaca o alerta e oferece um botão **"Gerar EAN-13"** que cria um código interno válido (prefixo varejo `200`–`299` com dígito verificador GS1) e atualiza o produto automaticamente no catálogo.
3. **Configuração de Impressão e Pré-visualização**:
   - O operador alterna entre **Folha A4 (Grade)** (modelos comuns como `3×10`, `4×11`, `2×7` ou colunas personalizadas) e **Bobina Térmica** (tamanhos como `40×25mm`, `50×30mm`, `60×40mm` e `33×22mm`).
   - Pode ajustar a quantidade de cópias por produto (ou copiar a quantidade atual em estoque com 1 clique), ajustar a largura/altura das barras para leitura ideal e verificar a prévia em escala real antes de clicar em **Imprimir Etiquetas**.
4. **Verificação com Leitor**:
   - Um modo de teste rápido permite bipar a etiqueta recém-impressa para confirmar que o leitor decodifica exatamente o mesmo EAN-13 vinculado ao produto no PDV.

### Identidade Visual e Tema

- **Direção Estética**: Mesma linguagem utilitária, limpa e neutra do PontoBase PDV (`Plus Jakarta Sans` nos títulos, `DM Sans` na interface e `JetBrains Mono` com `tabular-nums` nos códigos EAN-13 e contadores).
- **Paleta e Contraste**: Superfícies neutras (`slate-50`/`white` no modo claro e `slate-950`/`slate-900` no modo escuro) com contraste absoluto preto puro `#000000` sobre branco puro `#FFFFFF` dentro da área de prévia e impressão da etiqueta — indispensável para máxima taxa de leitura óptica pelos leitores laser e CCD.
- **Feedback e Estados**:
  - Estado vazio com chamada direta para bipar o primeiro produto ou selecionar itens do catálogo.
  - Alertas inline claros (cor + texto, nunca apenas cor) para EAN-13 inválido, produto sem código ou dígito verificador corrigido automaticamente quando 12 dígitos forem digitados.

---

## 3. Decisões de Produto e Trade-Offs

- **Gerador Vetorial EAN-13 Nativo em SVG (Padrão GS1 Completo)**
  - *Abordagem escolhida*: Implementar o codificador oficial EAN-13 (tabelas de paridade L/G/R, guardas laterais/centrais de 95 módulos, zona de silêncio — *quiet zone* — obrigatória à esquerda e direita, e cálculo/validação de dígito verificador módulo 10) renderizado em SVG puro com `shapeRendering="crispEdges"`.
  - *Por quê*: Barras vetoriais sem antialiasing garantem leitura imediata por leitores ópticos a laser e 2D em qualquer DPI (tanto em impressoras térmicas de 203 DPI quanto em jato de tinta/laser A4), sem depender de fontes de terceiros ou bibliotecas pesadas e funcionando 100% offline.
  - *Alternativas descartadas*: Fontes TTF de código de barras (frequentemente falham na impressão ou perdem a zona de silêncio) e imagens raster/canvas (ficam borradas ao redimensionar para diferentes etiquetas).

- **Isolamento de Impressão entre Cupom 80mm e Etiquetas**
  - *Abordagem escolhida*: Coordenar o modo de impressão ativo (`cupom` vs. `etiquetas-a4` vs. `etiquetas-termica`) por meio de atributos no documento (`data-print-mode`) e regras dedicadas em `@media print` com quebras de página controladas (`break-inside: avoid` em A4 e `page-break-after: always` por etiqueta na bobina térmica).
  - *Por quê*: Preserva intacta a impressão atual de cupons térmicos 80mm da Frente de Caixa enquanto entrega margens e dimensões corretas tanto para folhas A4 quanto para impressoras de rolo.

- **Persistência Local de Preferências de Etiqueta**
  - *Abordagem escolhida*: Salvar as preferências de formato (A4 ou térmica, preset de tamanho e campos visíveis) junto às configurações locais no IndexedDB.
  - *Por quê*: O operador configura o papel da loja apenas uma vez e o sistema já abre pronto nas próximas sessões offline.

---

## 4. Arquitetura Técnica e Fluxo de Dados *(Referência Técnica)*

### Diagrama de Arquitetura e Componentes

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                             PontoBase PDV                               │
│                  Estado Global + IndexedDB Local Offline                │
│     (Produtos · Configurações · Fila de Etiquetas · Modo Impressão)     │
└───────────────┬─────────────────────────────────────────┬───────────────┘
                │                                         │
                ▼                                         ▼
┌────────────────────────────────────┐    ┌───────────────────────────────┐
│   Aba Etiquetas (LabelCreator)     │    │  Motor EAN-13 & Impressão     │
│                                    │    │                               │
│  ┌──────────────────────────────┐  │    │  ┌─────────────────────────┐  │
│  │ Barra do Leitor (F2 / Enter) │──┼────┼─▶│ Validador & Gerador     │  │
│  │  • Busca SKU exato no catálogo│  │    │  │ EAN-13 (Dígito Mod-10)  │  │
│  │  • Bipe novo -> Cadastro Ráp.│  │    │  └────────────┬────────────┘  │
│  └──────────────┬───────────────┘  │    │               ▼               │
│                 ▼                  │    │  ┌─────────────────────────┐  │
│  ┌──────────────────────────────┐  │    │  │ Renderizador SVG EAN-13 │  │
│  │ Fila de Impressão            │  │    │  │ (95 módulos + quiet zone│  │
│  │  • Quantidade por item       │  │    │  │  + 13 dígitos legíveis) │  │
│  │  • Copiar qtd do estoque     │  │    │  └────────────┬────────────┘  │
│  │  • Corrigir/Gerar EAN-13     │  │    │               ▼               │
│  └──────────────┬───────────────┘  │    │  ┌─────────────────────────┐  │
│                 ▼                  │    │  │ Folha de Impressão      │  │
│  ┌──────────────────────────────┐  │    │  │  • Grade A4 (presets)   │  │
│  │ Painel de Formato & Prévia   │──┼────┼─▶│  • Rolo Térmico (mm)    │  │
│  │  • A4 vs. Bobina Térmica     │  │    │  │  • @media print isolado │  │
│  │  • Campos opcionais (off pad)│  │    │  └─────────────────────────┘  │
│  └──────────────────────────────┘  │    │                               │
└────────────────────────────────────┘    └───────────────────────────────┘
```

### Modelo de Dados e Estado

- **Configuração de Etiquetas (persistida localmente)**:
  - Formato ativo (`a4` | `termica`), modelo de dimensão selecionado (ex.: `a4_3x10`, `a4_4x11`, `a4_2x7`, `term_40x25`, `term_50x30`, `term_60x40`, `term_33x22`), altura das barras e flags opcionais (`mostrarNome`, `mostrarPreco`, `mostrarVariacao`, `mostrarLoja` — todas `false` por padrão para manter apenas o código de barras EAN-13 limpo).
- **Item da Fila de Impressão**:
  - Referência ao `productId` do catálogo e `quantity` (número de cópias a imprimir), sincronizado em tempo real se o SKU ou preço do produto for atualizado.

### Mapeamento Interativo de Estados

- **Entrada do Leitor (`onSubmit` / Enter)**:
  1. Remove espaços e caracteres não numéricos; se vierem 12 dígitos, calcula automaticamente o 13º dígito verificador.
  2. Se o EAN-13 corresponder a um produto existente, adiciona à fila (ou incrementa a quantidade) e toca som de confirmação.
  3. Se for um EAN-13 válido não cadastrado, abre o modal de **Cadastro Rápido** já preenchido com o código; ao salvar, grava o produto no IndexedDB e inclui automaticamente na fila.
  4. Se a leitura não tiver 12/13 dígitos ou o dígito verificador for inválido, exibe alerta orientando o operador (com opção de gerar um EAN-13 válido).
- **Atalho na Aba Produtos**:
  - Cada linha da tabela de Produtos ganha um botão discreto para enviar o item diretamente para a fila da aba **Etiquetas** (e o gerador de SKU do cadastro de produtos passa a emitir códigos EAN-13 válidos com dígito verificador real).
- **Impressão (`window.print()`)**:
  - Ativa o modo de impressão de etiquetas antes de disparar o diálogo nativo do navegador e restaura automaticamente ao encerrar (`afterprint`), garantindo compatibilidade com impressão de cupons na Frente de Caixa e no Histórico.
