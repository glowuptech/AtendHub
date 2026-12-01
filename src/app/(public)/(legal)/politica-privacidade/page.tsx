import type { Metadata } from "next";

export const metadata: Metadata = { title: "Política de Privacidade" };

export default function PrivacyPage() {
  return (
    <>
      <h1>Política de Privacidade</h1>
      <p>Esta política explica como o AtendHub, operado pela GlowUp, trata dados no painel, nos portais de clientes e nos formulários públicos.</p>

      <h2>Quais dados tratamos e para quê</h2>
      <p>Usamos dados de conta, como nome, e-mail e permissões, para autenticar usuários, administrar acessos e prestar suporte. Também podemos tratar registros técnicos, como endereço IP, informações do navegador e logs, para operar e proteger o serviço.</p>
      <p>Formulários, mensagens e agendamentos podem conter nome, telefone, e-mail, respostas e informações de atendimento. Esses dados são usados para registrar contatos, responder solicitações e organizar agendamentos. Dependendo da configuração do formulário, os contatos informados podem ser registrados mesmo antes da conclusão.</p>

      <h2>Integrações com a Meta</h2>
      <p>Nas contas autorizadas, a Meta Marketing API fornece dados sobre contas de anúncios, campanhas, criativos e métricas de desempenho. O AtendHub usa essas informações para monitoramento, relatórios e planejamento de campanhas. As credenciais da Marketing API são usadas no servidor para acessar as contas vinculadas.</p>
      <p>Quando configurados, o Meta Pixel e a API de Conversões podem enviar à Meta eventos como visualizações, interações e conversões, além de sinais técnicos e, quando aplicável, identificadores para correspondência. E-mails e telefones enviados por essa integração são convertidos em hash. Esses recursos devem ser usados conforme os avisos, as escolhas de privacidade aplicáveis e as regras da Meta.</p>

      <h2>Responsabilidades e bases legais</h2>
      <p>A GlowUp determina as finalidades do tratamento necessário à operação do AtendHub. Quando a plataforma trata dados de atendimento seguindo instruções de um cliente, o cliente pode atuar como controlador e o AtendHub como operador. Conforme o contexto, o tratamento pode se apoiar na execução de contrato, no cumprimento de obrigação legal, no interesse legítimo ou no consentimento, quando aplicável. O responsável pelo formulário deve informar as finalidades e a base legal do atendimento.</p>

      <h2>Compartilhamento, armazenamento e segurança</h2>
      <p>Usamos provedores como Vercel para hospedagem e Supabase para banco de dados e autenticação. Integrações habilitadas pelos clientes podem receber dados necessários para executar o serviço. O processamento pode ocorrer fora do Brasil, conforme a infraestrutura utilizada e os requisitos aplicáveis de transferência internacional.</p>
      <p>O painel usa autenticação e permissões de acesso. Os dados são mantidos pelo tempo necessário às finalidades descritas, considerando obrigações legais, contratuais e a necessidade de exercício de direitos.</p>

      <h2 id="exclusao-de-dados">Seus direitos e como solicitar a exclusão</h2>
      <p>Você pode solicitar confirmação do tratamento, acesso, correção ou exclusão de dados, entre outros direitos aplicáveis da LGPD. Escreva para <a href="mailto:glowup.assessoria@gmail.com">glowup.assessoria@gmail.com</a> com o assunto “Privacidade AtendHub”. Indique o e-mail usado no serviço, o cliente ou formulário relacionado, se souber, e o que deseja solicitar. Evite enviar documentos ou dados sensíveis no primeiro contato.</p>
      <p>A equipe poderá verificar sua identidade e encaminhar a solicitação ao cliente responsável, conforme o caso. Para excluir dados obtidos pela integração da Meta, informe a conta de anúncios ou a organização relacionada, sem enviar tokens ou senhas. A exclusão será avaliada conforme a legislação e as obrigações de retenção aplicáveis.</p>
    </>
  );
}
