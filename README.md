# Academia Su.Ri.So — App para pais

App (web + instalável no telemóvel) do centro de estudos Academia Su.Ri.So.

## O que faz

**Para os pais**
- 🔔 Notificação no telemóvel quando o filho **entra** e **sai** do centro (com a hora)
- 📝 Notificação quando há uma **nova classificação** + histórico de notas e médias por disciplina
- 📅 Histórico de presenças
- 📣 Avisos gerais do centro (ex.: feriados, reuniões)

**Para a direção / explicadores**
- Lista de alunos com quem está no centro agora
- Registar entrada/saída manualmente, lançar classificações (0–20, %, 1–5)
- Criar alunos e contas dos encarregados (com mensagem pronta para enviar por WhatsApp)
- Enviar avisos a todos os pais

**Quiosque de entrada** (`/quiosque`)
- Um tablet à porta: cada aluno marca o seu **PIN de 4 dígitos** ao chegar e ao sair → os pais são avisados na hora.
- A direção inicia sessão uma vez no tablet e abre o quiosque (botão ⌨️).

## Correr

Requer Node.js 22.13+.

```bash
npm install
npm start          # http://localhost:3000
```

Contas de demonstração (criadas no primeiro arranque):
- Direção: `admin@suriso.pt` / `admin123`
- Pais: `pais@exemplo.pt` / `pais123` (filhos com PIN 1234 e 5678)

Em produção, antes do primeiro arranque:
```bash
ADMIN_EMAIL=direcao@... ADMIN_PASSWORD=... NO_DEMO=1 npm start
```

## Publicar (para as notificações funcionarem nos telemóveis)

As notificações push exigem **HTTPS**. Qualquer alojamento Node com disco persistente serve
(Render, Railway, Fly.io, um VPS com Caddy…). Guardar a pasta `data/` (base de dados SQLite e chaves das notificações)
ou definir `DATA_DIR` para um volume persistente.

Variáveis opcionais: `PORT`, `DATA_DIR`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `TZ` (por defeito Europe/Lisbon).

## Como os pais instalam

- **Android**: abrir o link no Chrome → "Instalar app" → entrar → **Ativar** notificações.
- **iPhone (iOS 16.4+)**: abrir no Safari → Partilhar → **Adicionar ao ecrã principal** → abrir pelo ícone → entrar → Ativar.
