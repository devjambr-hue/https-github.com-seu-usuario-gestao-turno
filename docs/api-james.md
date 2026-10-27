# Chave de API do JAMES

A chave (`jam_…`) substitui o e-mail na porta de entrada e autentica chamadas
HTTP. O banco guarda **apenas o hash SHA-256**: nem o código, nem o bundle, nem
o Supabase expõem a chave em texto.

> A chave em texto existe somente com quem a recebeu. Não comite a chave.

## 1. Entrar no app sem digitar e-mail

Abra o link com a chave uma vez:

```
https://james-gestao-turno.netlify.app/?chave=jam_...
```

O app valida no Supabase, identifica o dono da chave, entra e **remove a chave
da barra de endereços** (para não ficar no histórico nem em print). A
identificação fica no `localStorage` do navegador, como no login por e-mail.

A chave também pode ser digitada no campo da tela de entrada — o campo aceita
e-mail **ou** chave.

## 2. Chamar os dados por HTTP

```bash
curl "https://memwdkhzghbzzymnabsc.supabase.co/functions/v1/james-api" \
  -H "x-api-key: jam_..."
```

Resposta:

```json
{
  "ok": true,
  "owner_email": "jamerson.silva@shopee.com",
  "colaboradores": [
    { "id": "…", "nome": "…", "colaborador": "…", "funcao": "…", "turno": "…", "email": "…", "codigo_alocacao": "…" }
  ],
  "funcoes": [{ "id": "tl", "nome": "Team Leader (TL)", "termos": ["team leader"] }],
  "nomes": { "turno-1": { "conferente": { "adicionados": [], "removidos": [] } } },
  "plano_acao": [],
  "execucao": {}
}
```

Recortes: `?recurso=colaboradores`, `funcoes`, `nomes`, `plano`, `execucao`
(padrão: `tudo`).

A chave também é aceita na query (`?chave=…`) e no header
`Authorization: Bearer jam_…`; o formato recomendado é `x-api-key`.

## 3. Como a validação funciona

| Camada | Onde | O que faz |
|---|---|---|
| Tabela `public.api_keys` | Supabase | guarda `chave_hash`, prefixo, dono, escopo, usos, `revogada` |
| `public.james_validar_chave(chave)` | Postgres (`security definer`) | confere o hash, conta o uso e devolve o e-mail do dono |
| `public.james_dados(chave, recurso)` | Postgres (`security definer`) | devolve os dados do dono da chave |
| `james-api` | Supabase Edge Function | porta HTTP com CORS + `x-api-key` |

Nenhuma das funções é executável por `anon` sem a chave correta; a tabela tem
RLS ligada e **nenhuma policy**, então a chave pública do app (que está no
bundle) não consegue ler os hashes.

## 4. Revogar / criar outra chave

Criar (troque `TEXTO_DA_CHAVE` e gere algo aleatório, com pelo menos 24 bytes):

```sql
insert into public.api_keys (nome, prefixo, chave_hash, owner_email, escopo)
values ('Chave 2', left('TEXTO_DA_CHAVE', 12),
        encode(digest('TEXTO_DA_CHAVE', 'sha256'), 'hex'),
        'jamerson.silva@shopee.com', 'leitura');
```

Revogar (a chave para de funcionar na hora, sem apagar o histórico):

```sql
update public.api_keys set revogada = true where prefixo = 'jam_c744ac0b';
```

Conferir uso:

```sql
select nome, prefixo, usos, ultimo_uso, revogada from public.api_keys;
```

## 5. Limite importante

A chave controla **quem entra e quem lê pela API**, mas o app em si fala direto
com o Supabase usando a chave pública (`anon`). Como as tabelas
`colaboradores` e `user_state` têm policy "allow all for anon", quem tiver essa
chave pública (ela está no bundle) já consegue ler e escrever os dados. Ou
seja: a chave de API é uma credencial de conveniência, não uma barreira de
segurança absoluta. Para virar barreira de verdade seria preciso trocar as
policies por acesso autenticado e passar todas as leituras/escritas pela Edge
Function — mudança maior, que ainda não foi feita.
