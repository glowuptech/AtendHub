# Animar uma arte do Planejador

Configure no servidor do AtendHub as variáveis N8N_CREATIVE_ANIMATION_WEBHOOK_URL
e N8N_CREATIVE_ANIMATION_WEBHOOK_TOKEN. No n8n, configure o webhook POST para
validar o mesmo token no cabeçalho Authorization Bearer.

O JSON contém requestId, durationSeconds (3), sourceUrl (imagem temporária),
headline (opcional) e outputs. Cada opção tem effect (text-reveal ou
subtle-zoom) e uploadUrl. Use o renderizador para produzir dois MP4 com
o enquadramento da arte original. Aplique o texto como camada. Se ele estiver
vazio, use apenas animação visual.

Envie cada MP4 para seu uploadUrl com PUT multipart. O payload tem o arquivo
no campo vazio e cacheControl com valor 3600, conforme o upload assinado
do Supabase Storage. Responda com {"ok":true} somente depois que os dois
envios retornarem sucesso. O AtendHub aguarda até 45 segundos. Em testes,
configure o workflow para responder com erro se uma renderização falhar.

A API usa o bucket privado do PR #56. Ela gera os caminhos de saída e valida
o pertencimento da imagem ao planejamento. As URLs assinadas são temporárias.
O vídeo escolhido vai para o campo de vídeo do anúncio quando o operador salva
o planejamento. Nenhuma chamada à API de imagem da OpenAI é necessária.
