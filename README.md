# Snejinka BR | Neve Interativa, Ciclo Solar, Áudio Ambiente e Clima para Windows

**Snejinka** é uma aplicação leve e interativa para Windows que transforma sua área de trabalho com neve, folhas, pétalas, chuva avançada, iluminação solar dinâmica, pássaros interativos, áudio ambiente procedural e física de janelas — mantendo uso mínimo de CPU/GPU e sem interferir nos cliques do usuário.

![Painel de configurações do Snejinka](docs/screenshot.png)

---

## Principais Funcionalidades

- **Design Moderno (Windows 11 / Vidro Fosco) em 5 Abas:**
  - **Clima:** Estação (`Auto`, `Inverno`, `Primavera`, `Verão`, `Outono`), suporte a **Hemisfério Sul (Brasil) / Norte**, **Ciclo Solar Dinâmico** (`Auto` pelo relógio ou fixo em `Amanhecer`, `Dia`, `Pôr do Sol`, `Noite`) com filtro de intensidade, precipitação, tamanho por estação, opacidade (`30%–100%`) e tempestade (chuva, raios e trovões).
  - **Física:** Ferramentas (**Luva** e **Pá**), controle de **Inércia das Janelas**, **Guias que inclinam** com o peso da neve e radar radial de **Vento + Rajadas naturais**.
  - **Eventos:** **Escavadeira articulada** (com modo de despejar pela borda ou formar bolas), árvores nas janelas, **Micro Pássaros Interativos** (`1–8`), **Trenó do Papai Noel**, **Trem de Inverno**, **Yeti Curioso** e **Decoração Interativa Persistente**.
  - **Áudio:** **Mixer de Soundscapes Naturais** (100% procedural via Web Audio API, sem arquivos externos pesados) com botão geral de Mudo e volumes independentes para **Chuva / tempestade**, **Vento / brisa**, **Lareira crepitando** e **Canto sutil de pássaros**.
  - **Sistema:** **Pausa Inteligente** (tela cheia e economia de bateria com fade-out suave do áudio), limpeza da tela, inicialização com o Windows e seletor de idioma (**PT-BR padrão** e **EN**).
- **Física Realista de Inércia (Shake & Drag):**
  - O utilitário nativo em C# calcula velocidade e aceleração das janelas em tempo real. Ao arrastar ou sacudir uma janela rapidamente, a neve acumulada escorrega lateralmente pela borda e se desprende em queda livre.
- **Escavadeira Articulada e Chuva com Respingos:**
  - A retroescavadeira possui esteiras animadas, cabine com farol iluminando a neve, montinho acumulado à frente da lâmina, braço hidráulico e caçamba articulada que **desce, cava a neve de verdade (a caçamba enche), levanta carregada e despeja** em cascata — podendo ser arrastada e posicionada em cima de qualquer guia de janela.
  - Gotas de chuva geram micro-arcos e anéis de respingos ao atingir bordas de janelas e a barra de tarefas.
- **Micro Pássaros nas Janelas e Pastas:**
  - Entram voando pelas bordas, pousam nas janelas, barra de tarefas e **pastas do desktop** como poleiros, dão pulinhos, olham ao redor, bicam a neve e voam assustados se o cursor se aproximar rápido ou se a janela/pasta se mover.
- **Pausa Inteligente e Baixo Consumo:**
  - Detecta janelas em tela cheia (exclusivo ou borderless) no monitor ativo e o modo **Economia de Bateria do Windows**, suspendendo o loop de renderização (`requestAnimationFrame`), o envio de cursor e aplicando *fade-out* no áudio ambiente.
  - Reutilização de partículas e entidades via **Object Pooling**.

---

## Controles e Atalhos

| Ação / Atalho | O que faz |
| :--- | :--- |
| **Mover o mouse** sobre janelas | Varre a neve/folhas/pétalas com a **Luva** ou limpa a borda com a **Pá** |
| **Sacudir / arrastar janela** | Faz a neve acumulada escorregar e se desprender por inércia |
| **`Ctrl` + mover o mouse** na neve | Cria e rola uma bola de neve para aumentá-la |
| **Arrastar bola de neve** | Move ou empilha em outra bola (3 bolas = boneco com cartola e cachecol) |
| **Arrastar / clicar na árvore decorativa** | Reposiciona na área de trabalho (salvo) ou alterna enfeites |
| **Arrastar a retroescavadeira e soltar numa guia** | Posiciona a retroescavadeira sobre a janela para cavar a neve da guia |
| **`Ctrl + Alt + S`** | Pausa ou retoma a simulação (atalho global) |
| **`Ctrl + Alt + C`** | Limpa toda a tela (atalho global) |
| **`Esc`** (com painel aberto) | Fecha o painel de configurações |

---

## Download e Instalação

Os binários para **Windows x64** são compilados automaticamente via **GitHub Actions** (`.github/workflows/build.yml`):

- **Versão Completa (Instalador):** `Snejinka-Setup-*.exe` (instala por usuário sem exigir permissão de Administrador)
- **Versão Portátil:** `Snejinka-Portable-*.exe` (execute direto, sem instalar)

Baixe na página de [Releases do repositório](https://github.com/corefusiion/desktop-snow_br/releases/latest) ou na aba **Actions** do GitHub.

A partir da próxima Release, o workflow também publica um `SHA256SUMS.txt` com os hashes dos binários. Se o antivírus/EDR corporativo sinalizar o executável, consulte [Assinatura Digital, Antivírus e Whitelist](docs/ANTIVIRUS.md) para os procedimentos de exceção e falso positivo.

---

## Executando e Compilando a partir do Código-Fonte

### Pré-requisitos
- **Windows x64**
- **Node.js** (v18+) e **npm**
- **.NET Framework 4.x** (nativo no Windows, usado via `csc.exe` para compilar o helper C#)

```powershell
# 1. Instalar dependências
npm ci

# 2. Compilar o helper nativo em C# (opcional, também compila no primeiro start)
npm run build:helper

# 3. Iniciar a aplicação
npm start

# 4. Gerar instalador e executável portátil na pasta dist/
npm run dist
```

---

## Estrutura do Projeto

```text
desktop-snow_br/
├── .github/workflows/
│   └── build.yml    # Pipeline GitHub Actions para gerar NSIS Setup e Portable (.exe)
├── main.js          # Processo principal Electron: overlays, suspensão de cursor, bandeja, IPC e atalhos
├── preload.js       # Ponte segura (contextBridge) entre main e renderers
├── i18n.js          # Dicionário centralizado de idiomas (PT-BR padrão e EN)
├── soundscape.js    # Motor procedural de áudio ambiente e trovões (Web Audio API)
├── icon.js          # Gerador procedural do ícone PNG da bandeja
├── overlay.html     # Canvas transparente em tela cheia por monitor
├── overlay.js       # Motor de física, ciclo solar, escavadeira articulada, pássaros, eventos e Object Pooling
├── panel.html       # Painel de configurações Windows 11 / vidro fosco em 5 abas
├── panel.js         # Lógica das abas, ciclo solar, mixer de áudio, radar de vento e idioma
├── helper/
│   └── helper.cs    # Helper C# (Win32/DWM/Power): janelas, velocidade/aceleração, tela cheia e bateria
└── build/
    ├── helper.cjs   # Script de compilação do helper C# via csc.exe
    └── icon.png     # Ícone do aplicativo empacotado
```

---

## Transparência e Segurança

- Execução **100% local**, sem conexões de rede ou telemetria.
- O `helper/helper.cs` utiliza apenas APIs padrão do Windows (`user32.dll`, `dwmapi.dll`, `kernel32.dll`) para ler retângulos/movimento de janelas visíveis, tela cheia, status de economia de bateria, tecla `Ctrl` e clique esquerdo durante arraste.
- Nenhuma captura de tela é realizada e o overlay mantém `setIgnoreMouseEvents(true)`, ativando captura apenas sobre bolas de neve, mini escavadeira ou árvore decorativa.
