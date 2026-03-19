# Como criar um novo subdominio com Cloudflared

Guia simples para quem esta comecando.

Exemplo usado:

- Novo subdominio: `cursos.daratecnologia.com`
- Túnel: `dara-api`
- App local: `http://localhost:3000`

## O que voce vai fazer

1. Criar rota DNS no túnel.
2. Adicionar o hostname no `ingress` do `cloudflared`.
3. Validar a config.
4. Reiniciar o servico.
5. Testar o dominio.

## 1) Descobrir o nome do túnel

```bash
cloudflared tunnel list
```

Procure a coluna `NAME` (exemplo: `dara-api`).

## 2) Criar a rota DNS

```bash
cloudflared tunnel route dns dara-api cursos.daratecnologia.com
```

Se der certo, voce vera algo como:

- `Added CNAME cursos.daratecnologia.com ...`

## 3) Fazer backup do arquivo de config

Use esse comando em **uma linha so**:

```bash
sudo cp /etc/cloudflared/config.yml "/etc/cloudflared/config.yml.bak-$(date +%Y%m%d-%H%M%S)"
```

## 4) Editar o ingress

Abra o arquivo:

```bash
sudo nano /etc/cloudflared/config.yml
```

Adicione a regra do novo subdominio **antes da ultima linha** `http_status:404`.

Exemplo:

```yaml
tunnel: dara-api
credentials-file: /home/gabriel/.cloudflared/198899bb-5199-4988-9d06-f468c0886ba6.json

ingress:
  - hostname: api.daratecnologia.com
    service: http://localhost:3000
  - hostname: cursos.daratecnologia.com
    service: http://localhost:3000
  - hostname: codex.daratecnologia.com
    service: http://localhost:3101
  - service: http_status:404
```

## 5) Validar a configuracao

```bash
sudo cloudflared --config /etc/cloudflared/config.yml tunnel ingress validate
```

Resultado esperado:

- `OK`

## 6) Reiniciar o servico

```bash
sudo systemctl restart cloudflared
sudo systemctl status cloudflared --no-pager
```

Resultado esperado:

- `Active: active (running)`

## 7) Testar se a regra bate e se o dominio responde

```bash
sudo cloudflared --config /etc/cloudflared/config.yml tunnel ingress rule https://cursos.daratecnologia.com
curl -I https://cursos.daratecnologia.com
```

Resultado esperado:

- `Matched rule ... hostname: cursos.daratecnologia.com`
- `curl` com status HTTP (200/301/302/404 da app)

## Erros comuns

1. Quebra de linha no comando
- Sintoma: `Comando 'validate' não encontrado`
- Causa: voce apertou Enter no meio do comando.
- Solucao: rode tudo em uma linha.

2. Rodou `sudo code`
- Sintoma: aviso de super user no VS Code.
- Solucao: use `code /etc/cloudflared/config.yml` sem `sudo`, ou `nano` com `sudo`.

3. Validacao sem `--config`
- Sintoma: valida arquivo errado.
- Solucao: sempre usar:
  - `sudo cloudflared --config /etc/cloudflared/config.yml tunnel ingress validate`

## Template rapido para qualquer novo subdominio

Troque os valores:

```bash
# variaveis
TUNNEL_NAME="dara-api"
HOSTNAME="novo.daratecnologia.com"
SERVICE_URL="http://localhost:3000"

# cria DNS no túnel
cloudflared tunnel route dns "$TUNNEL_NAME" "$HOSTNAME"

# depois: adicionar no /etc/cloudflared/config.yml
# - hostname: novo.daratecnologia.com
#   service: http://localhost:3000

# validar e reiniciar
sudo cloudflared --config /etc/cloudflared/config.yml tunnel ingress validate
sudo systemctl restart cloudflared
```
