# VTRenamer - Logística Inteligente

Este projeto utiliza IA (Google Gemini 3) para automatizar a leitura e renomeação de arquivos PDF de transporte logístico.

## 🚀 Como Executar o Projeto

### 1. Pré-requisitos
Certifique-se de ter instalado em sua máquina:
- [Node.js](https://nodejs.org/) (Versão 20 ou superior recomendada)

### 2. Instalação das Dependências
No terminal, dentro da pasta do projeto, execute:
```bash
npm install
```

### 3. Configuração da Chave de API
Crie um arquivo chamado `.env.local` na raiz do projeto e adicione a sua chave da API Gemini:
```env
GEMINI_API_KEY=SUA_CHAVE_AQUI
```
*Dica: Você pode obter sua chave em [ai.google.dev](https://ai.google.dev/).*

### 4. Execução do App
Para iniciar o servidor de desenvolvimento, execute:
```bash
npm run dev
```
O aplicativo estará disponível em `http://localhost:3000` (ou na porta indicada no seu terminal).

---
**Nota:** Este projeto foi otimizado para navegadores modernos e requer uma chave com faturamento ativo para modelos da série Gemini 3.
