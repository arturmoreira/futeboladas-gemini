# ⚽ Futeboladas (PWA)

Aplicação web progressiva (PWA) mobile-first para gerir jogos de futebol entre amigos — fácil de instalar no telemóvel e pensada para correr a **0 €/mês** (Vercel + Supabase Free Tier).

## Funcionalidades

- **Grupos de amigos** com link de convite (`/join/<código>`) e autenticação via **Google** ou **Email (Magic Link)**.
- **Níveis secretos de qualidade (1.0 a 10.0)**: visíveis e editáveis **apenas por administradores** do grupo (protegidos por Row-Level Security no PostgreSQL).
- **Jogadores exclusivos a Guarda-Redes (`🧤 Só GR`)**: considerados obrigatoriamente no sorteio (`0`→0/0, `1`→1/0, `2+`→pelo menos 1 por equipa).
- **Agendamento manual de jogos** com data, hora, local, mínimo/máximo de jogadores e janela de abertura/fecho das confirmações.
- **Lista de espera atómica**: quando o jogo atinge o limite máximo, novos inscritos entram em fila ordenada e sobem automaticamente se alguém desistir (com notificação push).
- **Jogadores convidados** (sem conta) adicionados pelo administrador com nível privado opcional.
- **Gerador de equipas inteligente**: aleatório, equilibrado por nível médio/distribuição, com penalização de histórico recente para evitar repetir sempre as mesmas equipas, opção **Re-sortear** e **troca manual** antes de publicar.
- **Partilha formatada para WhatsApp** (convocatória e equipas, nunca expondo níveis).
- **Resultados finais e estatísticas** (presenças, vitórias, empates, derrotas e % vitórias).
- **Notificações Web Push** gratuitas (VAPID) + endpoint `/api/cron/notifications` para lembretes de abertura e fecho de confirmações.

---

## Configuração Local & Deploy Gratuito (0 €/mês)

### 1. Criar projeto gratuito no Supabase
1. Acede a [supabase.com](https://supabase.com) e cria um projeto gratuito.
2. No **SQL Editor**, cola e executa o ficheiro `supabase/migrations/0001_initial_schema.sql`.
3. Em **Authentication → URL Configuration**, adiciona:
   - Site URL: `https://<tua-app>.vercel.app` (ou `http://localhost:3000` em dev)
   - Redirect URLs: `https://<tua-app>.vercel.app/auth/callback` e `http://localhost:3000/auth/callback`
4. Em **Authentication → Providers**, ativa **Email** (Magic Link) e, se quiseres, **Google** (Client ID/Secret da Google Cloud Console).

### 2. Gerar chaves Web Push (gratuito)
```bash
npx web-push generate-vapid-keys
```

### 3. Configurar variáveis de ambiente
Copia `.env.example` para `.env.local` (ou adiciona na Vercel em *Settings → Environment Variables*):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT` (ex.: `mailto:teu-email@exemplo.pt`)
- `CRON_SECRET` (qualquer string longa aleatória)

### 4. Correr localmente e testes
```bash
pnpm install
pnpm test        # Testes unitários (algoritmo de equipas + WhatsApp)
pnpm typecheck   # Verificação TypeScript
pnpm dev         # http://localhost:3000
```

### 5. Deploy gratuito na Vercel + Lembretes Agendados
1. Faz push do repositório para o GitHub e importa na [vercel.com](https://vercel.com) (plano Hobby gratuito).
2. Para receber lembretes automáticos de **abertura** e **fecho próximo** das confirmações (e manter o Supabase gratuito sempre acordado), cria um cron gratuito a cada 15 minutos no [cron-job.org](https://cron-job.org) apontando para:
   ```
   GET https://<tua-app>.vercel.app/api/cron/notifications
   Header: Authorization: Bearer <CRON_SECRET>
   ```
