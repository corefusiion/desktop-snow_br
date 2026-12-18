# Antivírus, Assinatura Digital e Whitelist

Este documento registra por que o **Snejinka** é sinalizado por antivírus/EDR e o que precisa ser feito para a próxima Release sair sem detecção.

> **Situação atual (18/12/2026):** não há certificado de assinatura de código disponível e não há acesso ao console do Trend Micro Apex One. Portanto, **a próxima Release ainda pode ser sinalizada** até que o time de segurança da EMBASA inclua a exceção e/ou um certificado seja obtido. O workflow já está preparado para assinar automaticamente assim que os secrets forem configurados.

---

## 1. Por que o antivírus detecta

O endpoint está com **Trend Micro Apex One** e **Windows Defender** ativos. Os binários atuais são **unsigned** e o helper nativo tem características que disparam heurísticas de keylogger/spyware:

| Fator | Evidência no projeto |
|---|---|
| Binários sem assinatura | `helper/snejinka-helper.exe` está `NotSigned`; app, instalador e portátil também saem sem assinatura. |
| Helper com APIs de monitoramento | `GetAsyncKeyState` (Ctrl e botão esquerdo), `EnumWindows`, UI Automation para ícones do Desktop, `Process.GetProcessById`. |
| Processo oculto e autorrecuperável | `spawn(..., { windowsHide: true })` e reinício do helper a cada 1 s se ele morrer (`main.js`). |
| Compilação em runtime | Se o helper não existir, `main.js` chama `csc.exe` e executa o binário recém-compilado. |
| Portátil NSIS | O alvo `portable` se extrai para `%TEMP%` e executa de lá, padrão clássico de falso positivo. |
| Instalador NSIS | Unsigned, cria atalhos e tem opção de autostart (`app.setLoginItemSettings`). |
| Sem reputação | O helper é recompilado a cada build e o hash muda; não há histórico de reputação. |
| Overlay em tela cheia | Janelas transparentes sempre no topo monitorando cursor. |

### Qual binário costuma ser pego

| Cenário | Binário mais provável |
|---|---|
| `npm start` (desenvolvimento) | `helper/snejinka-helper.exe` ou o `csc.exe` compilando |
| Executar `Snejinka-Portable-*.exe` | O próprio portátil NSIS extraindo no `%TEMP%` |
| Executar `Snejinka-Setup-*.exe` | Instalador NSIS unsigned |
| App já instalado | `snejinka-helper.exe` em `resources\helper` |

---

## 2. Caminho recomendado (ordem de prioridade)

1. **Solicitar exceção/whitelist ao time de segurança da EMBASA (Apex One).**
2. **Obter um certificado de assinatura de código** (OV/EV ou Azure Trusted Signing) e configurar os secrets do GitHub.
3. **Submeter falso positivo** ao Trend Micro e à Microsoft (com aval do time de segurança).
4. **Reduzir heurísticas no código** em uma próxima etapa (ver seção 7).

---

## 3. Solicitar exceção no Apex One (EMBASA)

A exceção no Apex One é feita pelo administrador do console/segurança da informação. Não é possível fazer isso pelo GitHub Actions.

Envie a solicitação com:

- Nome do aplicativo: **Snejinka** (`bg.snejinka.app`)
- Repositório: <https://github.com/corefusiion/desktop-snow_br>
- Release: <https://github.com/corefusiion/desktop-snow_br/releases>
- Processos a liberar: `Snejinka.exe` e `snejinka-helper.exe`
- Caminhos usuais:
  - Instalado por usuário: `%LOCALAPPDATA%\Programs\Snejinka\` (incluindo `resources\helper\snejinka-helper.exe`)
  - Portátil: pasta temporária criada pelo próprio executável em `%TEMP%`
- Hashes SHA-256: anexar o `SHA256SUMS.txt` da Release (ou informar os hashes dos executáveis)
- Nome da detecção exibido no Apex One / notificação
- Justificativa: aplicativo interno de efeito visual de neve na área de trabalho; sem rede, sem captura de tela e sem coleta de dados.

**Importante:** exclusão por hash é temporária, porque cada build gera novos hashes. O ideal é:

- Liberar por **caminho/processo** enquanto não houver assinatura; e
- Após a assinatura, liberar pelo **certificado/publicador** (`SignerCertificate`), que é estável entre versões.

### Hashes da Release v1.2.0 (para solicitar exceção imediatamente)

- `Snejinka-Portable-1.2.0.exe`
  `08a453bf610fc62bc04bfa00537b34df8c4e2f3f44c2a9f104767c132b365dfe`
- `Snejinka-Setup-1.2.0.exe`
  `056a7437a05fd1a1469263167be7786d21526000ce537990cb5a8c27db12fc5a`

A partir da próxima Release, o arquivo `SHA256SUMS.txt` anexado trará também o hash do `snejinka-helper.exe` gerado no CI.

### Modelo de solicitação

```text
Assunto: Exceção no Trend Micro Apex One – Snejinka (aplicativo interno)

Olá, time de Segurança da Informação.

Solicito avaliação e inclusão de exceção no Trend Micro Apex One para o aplicativo
Snejinka (bg.snejinka.app), desenvolvido internamente e publicado em:
https://github.com/corefusiion/desktop-snow_br/releases

O aplicativo cria uma camada visual de neve sobre a área de trabalho do Windows.
Ele não acessa rede, não captura tela e não coleta dados. O helper nativo
(snejinka-helper.exe) apenas consulta janelas visíveis, tela cheia, status de
energia e estado dos botões Ctrl/botão esquerdo para interação do overlay.

Detecção apresentada: <NOME_DA_DETECÇÃO>
Arquivos/processos: Snejinka.exe, snejinka-helper.exe
Caminho instalado: %LOCALAPPDATA%\Programs\Snejinka\
SHA-256: <ANEXAR SHA256SUMS.txt OU INFORMAR HASHES>

Solicito, se possível:
1. Exceção por caminho/processo para a versão atual (sem assinatura); e
2. Orientação para registrar exceção por certificado/publicador após a assinatura
   digital, evitando nova solicitação a cada Release.

Desde já agradeço.
```

---

## 4. Assinatura digital

O workflow `.github/workflows/build.yml` já está preparado para assinar automaticamente quando os secrets existirem:

- `CSC_LINK` — certificado `.pfx`/`.p12` em **base64**, URL ou caminho no runner
- `CSC_KEY_PASSWORD` — senha do certificado

Sem esses secrets, o workflow continua compilando e publicando normalmente, mas **sem assinatura** (e emite um aviso no log em tags `v*`).

### 4.1 Qual certificado usar

- Certificado de **Code Signing** (EKU *Code Signing*), não certificado SSL comum.
- **OV** (Organization Validation) ou **EV** (Extended Validation). EV costuma dar reputação mais rápida no SmartScreen.
- Um e-CNPJ A1 só serve se tiver a extensão de uso **Code Signing**; caso contrário, não será aceito pelo Windows/electron-builder.
- Alternativa gerenciada: **Azure Trusted Signing** (não exige arquivo PFX no repositório; requer adaptar o workflow com a action da Azure).

### 4.2 Configurar no GitHub

1. Gere o base64 do PFX (sem usar área de transferência):

```powershell
[Convert]::ToBase64String(
  [IO.File]::ReadAllBytes('C:\caminho\snejinka-codesign.pfx')
) | Set-Content .\snejinka-cert.b64 -Encoding ascii
```

2. No GitHub: **Settings → Secrets and variables → Actions → New repository secret**
   - Nome: `CSC_LINK` — conteúdo completo do arquivo `snejinka-cert.b64` (uma linha)
   - Nome: `CSC_KEY_PASSWORD` — senha do PFX

3. Proteja o repositório/tags (branch protection em `main`, restrição de quem pode criar tags `v*`) e, se disponível, use **Environments** com aprovação para o job de release.

> **Política corporativa:** se o time de segurança não permitir guardar o PFX em secrets do GitHub, use um runner self-hosted com o certificado instalado ou Azure Trusted Signing. O workflow atual cobre o cenário PFX via `CSC_LINK`.

### 4.3 O que o workflow assina

Com `CSC_LINK` configurado:

1. Compila o helper (`npm run build:helper`).
2. Assina `helper/snejinka-helper.exe` com `signtool` (SHA-256 + timestamp DigiCert).
3. Executa `electron-builder` com `CSC_LINK`, assinando o app, o instalador NSIS e o portátil.
4. Gera `dist/SHA256SUMS.txt` com os hashes dos binários (isso também ocorre em builds sem assinatura).
5. Anexa os executáveis e o `SHA256SUMS.txt` à Release (em tags `v*`).

### 4.4 Testar a assinatura antes da Release

1. Configure os secrets.
2. Rode o workflow manualmente (**Actions → Build Windows → Run workflow**). Isso gera artifacts sem publicar Release.
3. Baixe o artifact e verifique:

```powershell
Get-AuthenticodeSignature .\Snejinka-Setup-1.2.1.exe |
  Format-List Status, StatusMessage, SignerCertificate

Get-AuthenticodeSignature .\dist\win-unpacked\resources\helper\snejinka-helper.exe |
  Format-List Status, StatusMessage, SignerCertificate
```

O esperado é `Status : Valid` e o certificado do publicador correto. Verifique também `dist\SHA256SUMS.txt`.

---

## 5. Submeter falso positivo ao Trend Micro e à Microsoft

Faça isso com aval do time de segurança. O objetivo é remover a detecção heurística nos fornecedores, além da exceção local no Apex One.

- **Trend Micro:** <https://success.trendmicro.com/en-US/contactus/> — abrir caso/contato de suporte e informar falso positivo, anexando (ou informando hashes de) `snejinka-helper.exe`, `Snejinka-Setup-*.exe` e `Snejinka-Portable-*.exe`, além do nome da detecção.
- **Microsoft:** <https://www.microsoft.com/en-us/wdsi/filesubmission> — escolher submissão de arquivo/desenvolvedor e marcar como **incorretamente detectado** (falso positivo).

Enviar sempre o `SHA256SUMS.txt` da Release e a versão exata testada. Não envie binários para serviços externos sem aprovação do time de segurança.

---

## 6. Checklist antes da próxima Release

- [ ] Certificado de Code Signing obtido (OV/EV) **ou** decisão formal de seguir sem assinatura.
- [ ] Secrets `CSC_LINK` e `CSC_KEY_PASSWORD` configurados no GitHub (se houver certificado).
- [ ] `workflow_dispatch` de teste concluído com assinatura; `Get-AuthenticodeSignature` retornando `Valid`.
- [ ] `SHA256SUMS.txt` gerado e conferido.
- [ ] Solicitação de exceção no Apex One enviada/aprovada pelo time de segurança.
- [ ] Falso positivo submetido ao Trend Micro/Microsoft (se aplicável).
- [ ] Tag `v1.2.1` criada e enviada (`git push origin main --tags`).
- [ ] Release conferida no endpoint (sem alerta do Apex One/Defender).

---

## 7. Reduções de heurística recomendadas (não aplicadas nesta etapa)

Estas mudanças de código ajudam a diminuir a taxa de falso positivo, mas **não substituem assinatura + whitelist**:

1. Remover o fallback de compilação em runtime (`csc.exe`) no app empacotado; distribuir o helper já compilado no CI.
2. Adicionar metadados ao helper (`AssemblyInfo.cs` ou `/win32icon` + `/win32manifest`): `CompanyName`, `ProductName`, `FileDescription`, `FileVersion`, `Copyright`.
3. Evitar `GetAsyncKeyState` quando possível e avaliar alternativa à UI Automation para ícones do Desktop.
4. Não reiniciar o helper agressivamente se ele for encerrado pelo antivírus.
5. Distribuir o portátil como `.zip` em vez de NSIS self-extractor, ou assinar o portátil.
6. Atualizar Electron/electron-builder para versões mais recentes.
7. Tornar o autostart claramente opt-in na instalação.
