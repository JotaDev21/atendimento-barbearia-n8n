# Inicia o n8n em http://localhost:5678 (Ctrl+C para parar).
# Os dados e as credenciais ficam em $HOME\.n8n, fora deste projeto.
$env:GENERIC_TIMEZONE = "America/Sao_Paulo"
$env:TZ = "America/Sao_Paulo"

# mostra cada download durante a instalacao
$env:npm_config_loglevel = "http"

npx --yes n8n@2.50.8
