# Animar uma arte do Planejador

Cadastre a URL HTTPS do workflow em Configurações → Webhooks → Animação
de criativos e clique em Salvar webhooks. O evento creative.animation.requested
é disparado ao clicar em Gerar duas animações no anúncio. O AtendHub usa a
URL cadastrada para a organização e envia o requestId no cabeçalho Idempotency-Key.

O JSON contém requestId, durationSeconds (3), sourceUrl (imagem temporária),
headline (opcional), brandReferences (lista de objetos id e url assinada) e outputs.
As referências vêm do Onboarding do cliente e expiram em cinco minutos. Cada opção tem effect (text-reveal ou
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

## Gerar imagens

Cadastre o workflow em Configurações → Webhooks → Geração de imagens de
criativos. O evento creative.image_generation.requested inclui o briefing,
título, legenda, CTA, proporção, count fixo em 4, brandReferences e
variationReferences. O array outputs sempre contém quatro pares de index e uploadUrl, um para cada
PNG esperado. Baixe as referências assinadas durante a execução, chame
o modelo de imagem configurado no n8n e envie cada PNG ao uploadUrl com
PUT multipart. Responda com {"ok":true} somente após concluir todos os
uploads. O AtendHub aguarda até 105 segundos.

A geração do zero usa a identidade visual disponível e o briefing.
Variar selecionadas envia também as imagens selecionadas da galeria.
Vincular selecionadas mantém até quatro imagens no anúncio, sendo a
primeira selecionada a arte principal do card e da animação.
